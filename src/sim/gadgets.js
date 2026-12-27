// Things people build and carry besides weapons: beer crates, turrets, the shield, mind control, lightning and flying dollar bills.
// These are methods of Game (see the last line of game.js), kept in a file of their own.
import { W, BUILD, STORM } from './weapons.js';
import { GW, GH } from './map.js';

const aim = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
export const boxOf = (id, x, y, z) => {
  const { w, h } = BUILD[id];
  return { x0: x - w / 2, y0: y, z0: z - w / 2, x1: x + w / 2, y1: y + h, z1: z + w / 2, m: id, c: true, built: id };
};

export const gadgets = {
  // ---------------------------------------------------------------- building
  // what someone has left to build with
  stock(p) {
    const L = [];
    if (p.crates > 0) L.push('crate');
    if (p.turrets > 0) L.push('turret');
    return L;
  },
  clearBuilt() {
    this.world.sweep();
    this.crates = [];
    this.turrets = [];
  },
  // Where would it stand? On a grid of half metres, on whatever is under the place you look at
  spotFor(p, id) {
    const { w, h } = BUILD[id],
      e = this.eye(p),
      d = aim(p.yaw, p.pitch),
      hit = this.world.ray(p.x, e, p.z, ...d, 4.5),
      t = hit ? hit.t : 3,
      snap = (v) => Math.round(v * 2) / 2,
      x = snap(p.x + d[0] * t + (hit ? hit.nx * 0.5 : 0)),
      z = snap(p.z + d[2] * t + (hit ? hit.nz * 0.5 : 0)),
      from = e + d[1] * t + 0.02,
      a = w / 2 - 0.01,
      y = this.world.under(x - a, z - a, x + a, z + a, from);
    if (y === null) return null;
    const free =
        !this.world.overlap(x - a, y + 0.01, z - a, x + a, y + h - 0.01, z + a) &&
        !this.players.some((q) => q.alive && Math.abs(q.x - x) < w / 2 + q.r && Math.abs(q.z - z) < w / 2 + q.r && q.y < y + h && q.y + q.h > y),
      b = this.objective;
    return { x, y, z, ok: free && !(b.state === 'planted' && Math.hypot(b.x - x, b.z - z) < 1.1) };
  },
  build(p, id) {
    const s = this.spotFor(p, id);
    if (!s?.ok) return false;
    const box = this.world.add(boxOf(id, s.x, s.y, s.z));
    Object.assign(box, { id: ++this.sid || (this.sid = 1), hp: BUILD[id].hp, by: p, side: p.army });
    if (id === 'crate') {
      p.crates--;
      this.crates = [...this.crates, box];
    } else {
      p.turrets--;
      this.turrets = [...this.turrets, Object.assign(box, { x: s.x, y: s.y, z: s.z, next: this.time + 1, foe: null })];
    }
    p.next = this.time + 0.18;
    this.built = (this.built || 0) + 1;
    this.emit('build', { p, id, x: s.x, y: s.y, z: s.z });
    if (!this.held(p)) this.best(p);
    return true;
  },
  // something hit a wall. If someone built it, it can break
  batter(b, dmg, by) {
    if (!b?.built || b.gone || !(dmg > 0) || (b.built === 'turret' && by && by.army === b.side)) return;
    b.hp -= dmg;
    if (b.hp <= 0) this.wreck(b);
  },
  wreck(b) {
    b.gone = true;
    this.world.remove(b);
    this.crates = this.crates.filter((c) => c !== b);
    this.turrets = this.turrets.filter((c) => c !== b);
    this.built++;
    // a trap on it goes off
    for (const o of this.traps) if (o.x > b.x0 - 0.1 && o.x < b.x1 + 0.1 && o.z > b.z0 - 0.1 && o.z < b.z1 + 0.1 && o.y > b.y0 && o.y < b.y1) o.hit = true;
    this.emit('wreck', { id: b.built, x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, z: (b.z0 + b.z1) / 2 });
    // what stood on it comes down
    for (const c of [...this.crates, ...this.turrets].sort((q, r) => q.y0 - r.y0)) {
      if (c.y0 < b.y0) continue;
      const y = this.world.under(c.x0 + 0.01, c.z0 + 0.01, c.x1 - 0.01, c.z1 - 0.01, c.y0 + 0.02, c);
      if (y === null || y > c.y0 - 0.05) continue;
      const h = c.y1 - c.y0;
      if (this.players.some((q) => q.alive && q.x + q.r > c.x0 && q.x - q.r < c.x1 && q.z + q.r > c.z0 && q.z - q.r < c.z1 && q.y < y + h && q.y + q.h > y))
        continue; // never on top of someone
      c.y0 = y;
      c.y1 = y + h;
      if (c.built === 'turret') c.y = y;
    }
  },
  // a blast reaches what people built as well
  batterNear(x, y, z, r, dmg, by) {
    for (const b of [...this.crates, ...this.turrets]) {
      const d = Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.y0 - y, 0, y - b.y1), Math.max(b.z0 - z, 0, z - b.z1));
      if (d < r) this.batter(b, dmg * (1 - d / r), by);
    }
  },
  stepTurrets() {
    const B = BUILD.turret,
      on = this.phase !== 'freeze';
    for (const t of this.turrets) {
      const y = t.y + B.h + 0.12;
      let best = null,
        near = B.sees;
      if (on)
        for (const q of this.players) {
          if (!q.alive || q.army === t.side) continue;
          const d = Math.hypot(q.x - t.x, q.y + 1 - y, q.z - t.z);
          if (d < near && !this.fogged(t.x, y, t.z, q.x, q.y + 1.1, q.z) && this.world.clear(t.x, y, t.z, q.x, q.y + q.h * 0.65, q.z)) {
            near = d;
            best = q;
          }
        }
      // it needs a moment to notice someone
      if (best && !t.foe) t.next = Math.max(t.next, this.time + 0.5);
      t.foe = best;
      if (!best || this.time < t.next) continue;
      t.next = this.time + B.rate;
      const w = W.turretshot,
        dx = best.x - t.x,
        dy = best.y + best.h * 0.62 - y,
        dz = best.z - t.z,
        l = Math.hypot(dx, dy, dz) || 1,
        v = w.speed / l;
      this.shots.push({
        id: ++this.sid || (this.sid = 1),
        w,
        by: t.by,
        side: t.side,
        x: t.x,
        y,
        z: t.z,
        ox: t.x,
        oy: y,
        oz: t.z,
        vx: dx * v,
        vy: dy * v,
        vz: dz * v,
        dmg: w.dmg,
        dist: 0,
        t: this.time,
        dead: false,
        it: null,
        n: 0,
        lag: 0,
      });
      this.emit('turret', { x: t.x, y, z: t.z });
    }
  },

  // ---------------------------------------------------------------- the shield
  // does q hold a shield towards something that comes along d?
  shieldStops(q, d) {
    if (q.cur !== 1 || q.prim?.id !== 'shield' || q.use || !d) return false;
    const l = Math.hypot(d[0], d[2]);
    return l > 1e-6 && (Math.sin(q.yaw) * d[0] + Math.cos(q.yaw) * d[2]) / l > 0.3;
  },

  // ---------------------------------------------------------------- mind control
  // a line through the air to the first thing in its way
  rail(p, w, x, y, z, d) {
    const h = this.world.ray(x, y, z, ...d, 130),
      wall = h && { t: h.t, b: h.box, nx: h.nx, ny: h.ny, nz: h.nz },
      hit = this.firstPlayer(p, x, y, z, d, wall ? wall.t : 130, 0.05),
      len = hit ? hit.t : wall ? wall.t : 130,
      at = { x: x + d[0] * len, y: y + d[1] * len, z: z + d[2] * len };
    this.emit('beam', { p, w, x, y, z, d, len, pow: 1 });
    if (!hit) {
      if (wall) this.emit('impact', { ...at, nx: wall.nx, ny: wall.ny, nz: wall.nz, m: wall.b.m, w, d });
      if (wall) this.batter(wall.b, 40, p);
    } else if (hit.part === 'pest') this.wound(p, hit.q, w, hit.t, 'pest', 40);
    else if (this.shieldStops(hit.q, d)) this.emit('clang', { q: hit.q, ...at });
    else this.charm(p, hit.q, w.mind);
  },
  // p steers q for a while. p's own body stays where it is
  charm(p, q, secs) {
    const h = this.credit(p);
    if (!h.human || q.charm || p.charm || !q.alive || this.phase === 'freeze' || this.phase === 'end' || this.phase === 'over') return false;
    if (q.fly) this.letGo(q.fly, 'let');
    q.fpv = null;
    const old = { brain: q.brain, mind: q.mind, driver: q.driver, inbox: q.inbox, human: q.human };
    if (q.use) this.emit('useStop', { p: q, kind: q.use.kind });
    if (this.objective.defuser === q) this.objective.defuser = null;
    if (old.inbox) this.hushBox(old.inbox);
    q.charm = { by: p, h, until: this.time + secs, old };
    q.use = null;
    q.brain = null;
    q.mind = null;
    q.driver = h;
    q.inbox = h.inbox;
    q.human = true;
    q.cmd = {};
    q.wasFire = q.wasAlt = q.useLatch = q.noDraw = true;
    q.draw = 0;
    h.body = q;
    if (p !== h) p.inbox = null;
    p.cmd = {};
    p.zoom = p.draw = 0;
    if (h === this.home) this.me = q;
    this.emit('take', { p: q, h, mind: true });
    return true;
  },
  // keys that were on their way when a body changed hands are thrown out
  hushBox(b) {
    if (b.q.length) b.ack = b.q[b.q.length - 1].n;
    b.q.length = 0;
  },
  uncharm(q) {
    const c = q.charm;
    if (!c) return;
    const { by, h, old } = c;
    if (q.fly) this.letGo(q.fly, 'let');
    q.fpv = null;
    q.charm = null;
    Object.assign(q, old);
    if (old.inbox) this.hushBox(old.inbox);
    q.cmd = {};
    q.draw = 0;
    q.wasFire = q.wasAlt = q.useLatch = q.noDraw = true;
    if (q.brain && q.alive) this.getOff(q); // bots do not ride
    if (q.brain) Object.assign(q.brain, { target: null, path: null, throwing: null, hide: null, aimYaw: q.yaw, aimPitch: q.pitch });
    h.body = by === h ? null : by;
    if (by !== h) by.inbox = h.inbox;
    by.cmd = {};
    by.wasFire = by.wasAlt = by.useLatch = by.noDraw = true;
    if (h === this.home) this.me = by;
    this.emit('freed', { p: by, q, h });
  },
  stepCharms() {
    for (const q of this.players) if (q.charm && (this.time >= q.charm.until || !q.charm.by.alive || this.phase === 'end')) this.uncharm(q);
  },

  // ---------------------------------------------------------------- lightning
  // is there nothing but sky above?
  openSky(x, y, z) {
    return !this.world.ray(x, y, z, 0, 1, 0, 60, true);
  },
  stepStorm() {
    if (this.phase === 'freeze' || this.phase === 'end') {
      this.boltAt = 0;
      return;
    }
    if (!this.boltAt) this.boltAt = this.time + STORM.every;
    if (this.time < this.boltAt) return;
    this.boltAt += STORM.every;
    for (let i = 0; i < 80; i++) {
      const x = this.rand() * GW * 2,
        z = this.rand() * GH * 2;
      if (!this.world.map.isOpen(Math.floor(x / 2), Math.floor(z / 2))) continue;
      const roof = this.world.map.carves[this.world.map.open[Math.floor(z / 2) * GW + Math.floor(x / 2)]][4];
      if (roof) continue; // indoors
      const h = this.world.ray(x, 50, z, 0, -1, 0, 80);
      if (h) return this.lightning(x, 50 - h.t, z);
    }
  },
  lightning(x, y, z) {
    this.emit('lightning', { x, y, z });
    for (const q of this.players)
      if (q.alive && Math.hypot(q.x - x, q.z - z) < STORM.r && q.y > y - 3 && this.openSky(q.x, q.y + q.h + 0.05, q.z)) this.hurt(q, null, 999, 'lightning');
  },

  // ---------------------------------------------------------------- dollar bills
  // A bill is thrown a little upwards. While it is quick and spinning the air carries it and it hardly falls;
  // as it slows down it drops more and more, tips over to one side, and in the end it sways down like a leaf.
  flutter(s, dt) {
    const age = this.time - s.t,
      flat = Math.hypot(s.vx, s.vz) || 0.01,
      quick = Math.min(1, flat / s.w.speed),
      tired = 1 - quick;
    s.curl ||= s.id % 2 ? 1 : -1;
    const drag = Math.exp(-dt * (0.5 + 1.1 * tired)),
      side = s.curl * (0.7 + 7 * tired * quick) + Math.cos(age * 6 + s.id) * 6 * Math.max(0, tired - 0.6),
      nx = -s.vz / flat,
      nz = s.vx / flat;
    s.vx = s.vx * drag + nx * side * dt;
    s.vz = s.vz * drag + nz * side * dt;
    s.vy += (-13 * (1 - 0.86 * quick * quick) + Math.sin(age * 9 + s.id) * 5 * tired) * dt;
    s.vy *= Math.exp(-dt * 3.2 * tired);
  },
  // it stays where it ended, for anyone to pick up
  landBill(s, x, y, z) {
    this.items.push({ it: { id: 'bill' }, x, y, z, vx: 0, vy: 0, vz: 0, rest: false, light: true, at: this.time - 0.35, by: null, yaw: s.id * 1.7 });
  },
};
