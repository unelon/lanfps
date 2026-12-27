// What makes the planet dangerous, and what saves you: beer cans and sausages that dive at the ground, old ladies on jumping balls,
// and toilet paper that rains down and gives an extra life. Also teaches the match that shots fly straight over round ground.
//
// Everything here is written as a path through time (from where, to where, from when, until when), and is never changed once it is
// made, only replaced. So a server only sends something when it begins, every screen moves it by itself, and a replay can show it again.
import { W } from './weapons.js';
import { MID, line, along, clear, carry, toSpeed, sight } from './ball.js';

export const FALL = 4.6, // metres a second for a roll of paper
  HIGH = 27, // how high cans and sausages fly
  DIVE = 1.5, // seconds from the turn to the ground: your chance to run
  LIVES = 2, // the most extra lives you can carry
  BACK = 3; // seconds until an extra life brings you back
const BLAST = 4.6, // metres
  CANS = 6, // in the air at once
  LADIES = 6,
  ROLLS = 60,
  EDGE = 118;
const mix = (a, b, k) => a + (b - a) * k,
  flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// ------------------------------------------------------------ where things are at a moment. The picture uses these too
export function flyerAt(f, t) {
  if (t < f.t1 || !f.dive) {
    const k = (t - f.t0) / (f.t1 - f.t0);
    return { x: mix(f.x0, f.x1, k), y: HIGH + Math.sin(t * 2.4 + f.id) * 0.8, z: mix(f.z0, f.z1, k) };
  }
  const k = Math.min(1, (t - f.t1) / DIVE),
    e = k ** 1.7;
  return { x: mix(f.x1, f.x2, k), y: mix(HIGH, f.y2, e), z: mix(f.z1, f.z2, k) };
}
export function ladyAt(l, t) {
  const k = Math.max(0, Math.min(1, (t - l.t0) / (l.t1 - l.t0)));
  return { x: mix(l.x0, l.x1, k), y: mix(l.y0, l.y1, k) + 4 * l.h * k * (1 - k), z: mix(l.z0, l.z1, k) };
}
export const rollAt = (r, t) => ({ x: r.x, y: r.y + Math.max(0, r.t1 - t) * FALL, z: r.z });

// ------------------------------------------------------------ small numbers for the wire
const n2 = (v) => Math.round(v * 100) / 100;
const FLY = ['id', 'k', 't0', 't1', 'x0', 'z0', 'x1', 'z1', 'dive', 'x2', 'y2', 'z2'],
  LADY = ['id', 'm', 't0', 't1', 'x0', 'y0', 'z0', 'x1', 'y1', 'z1', 'h'],
  ROLL = ['id', 'x', 'y', 'z', 't0', 't1'];
const pack = (K, L) => L.map((o) => K.map((k) => (typeof o[k] === 'number' ? n2(o[k]) : o[k])));
const open = (K, L) => L.map((a) => Object.fromEntries(K.map((k, i) => [k, a[i]])));

export class Hazards {
  constructor(g) {
    this.g = g;
    this.id = 0;
    this.round = null;
    g.hz = { fly: [], ladies: [], rolls: [] };
  }
  pack() {
    const h = this.g.hz;
    if (this.was !== h) {
      this.was = h;
      this.sent = [pack(FLY, h.fly), pack(LADY, h.ladies), pack(ROLL, h.rolls)];
    }
    return this.sent;
  }
  read(m) {
    if (!m || m === this.got) return;
    this.got = m;
    this.g.hz = { fly: open(FLY, m[0]), ladies: open(LADY, m[1]), rolls: open(ROLL, m[2]) };
  }
  set(o) {
    this.g.hz = { ...this.g.hz, ...o };
  }
  rand(a, b) {
    return a + this.g.rand() * (b - a);
  }
  // the ground at a place, or null outside the face
  ground(x, z) {
    if (Math.hypot(x - MID, z - MID) > EDGE) return null;
    const h = this.g.world.ray(x, 20, z, 0, -1, 0, 24);
    return h && h.box.floor ? 20 - h.t : null;
  }
  spot(x, z, r) {
    for (let i = 0; i < 8; i++) {
      const a = this.rand(0, 6.283),
        d = r * Math.sqrt(this.g.rand()),
        X = x + Math.sin(a) * d,
        Z = z + Math.cos(a) * d,
        y = this.ground(X, Z);
      if (y !== null) return { x: X, y, z: Z };
    }
    return null;
  }
  someone() {
    const L = this.g.players.filter((p) => p.alive);
    return L.length ? L[Math.floor(this.g.rand() * L.length)] : null;
  }
  // can it hurt right now?
  get armed() {
    const p = this.g.phase;
    return p === 'live' || p === 'planted' || p === 'warmup';
  }
  begin() {
    const t = this.g.time,
      ladies = [];
    for (let i = 0; i < LADIES; i++) {
      let s = null;
      for (let k = 0; k < 30 && !s; k++) {
        s = this.spot(MID, MID, EDGE);
        if (s && this.g.players.some((p) => p.alive && flat(p, s) < 38)) s = null;
      }
      if (s) ladies.push({ id: ++this.id, m: 'rest', t0: t, t1: t + this.rand(0.3, 2), x0: s.x, y0: s.y, z0: s.z, x1: s.x, y1: s.y, z1: s.z, h: 0 });
    }
    const rolls = [];
    for (let i = 0; i < 26; i++) {
      const s = this.spot(MID, MID, EDGE);
      if (s) rolls.push({ id: ++this.id, ...s, t0: t, t1: t + this.rand(0, 8) });
    }
    this.set({ fly: [], ladies, rolls });
    this.nextFly = t + 3;
    this.nextRoll = t;
  }
  step(dt) {
    const g = this.g,
      key = `${g.phase === 'warmup'}${g.round}`;
    if (this.round !== key) {
      this.round = key;
      for (const p of g.players) {
        p.again = 0;
        if (g.round <= 1 && g.phase !== 'warmup') p.lives = 0;
      }
      this.begin();
    }
    this.fly();
    this.bounce();
    this.rain();
    this.revive();
  }

  // ---------------------------------------------------------------- beer cans and sausages
  fly() {
    const g = this.g,
      t = g.time;
    let L = g.hz.fly;
    if (t > this.nextFly && L.length < CANS && this.armed) {
      this.nextFly = t + this.rand(1.4, 3);
      const p = this.someone();
      if (p) {
        const a = this.rand(0, 6.283),
          b = a + this.rand(-0.7, 0.7),
          x0 = p.x + Math.sin(a) * 62,
          z0 = p.z + Math.cos(a) * 62,
          x1 = p.x + Math.sin(b) * 17,
          z1 = p.z + Math.cos(b) * 17;
        L = [...L, { id: ++this.id, k: g.rand() < 0.5 ? 'can' : 'sausage', t0: t, t1: t + 3.6, x0, z0, x1, z1, dive: 0, x2: 0, y2: 0, z2: 0 }];
      }
    }
    const out = [];
    for (const f of L) {
      if (t < f.t1) out.push(f);
      else if (!f.dive) {
        // pick someone below, and go for where they are heading
        let q = null,
          near = 34;
        for (const p of g.players) {
          const d = p.alive ? Math.hypot(p.x - f.x1, p.z - f.z1) : 99;
          if (d < near) {
            near = d;
            q = p;
          }
        }
        const s = q ? { x: q.x + q.vx * 0.7, z: q.z + q.vz * 0.7 } : { x: f.x1, z: f.z1 },
          to = this.spot(s.x, s.z, 2.6);
        if (!to || !this.armed) continue;
        const d = { ...f, dive: 1, x2: to.x, y2: to.y, z2: to.z };
        out.push(d);
        g.emit('dive', { k: f.k, id: f.id, x: to.x, y: to.y, z: to.z });
      } else if (t < f.t1 + DIVE) out.push(f);
      else this.crash(f);
    }
    if (out.length !== L.length || out.some((f, i) => f !== g.hz.fly[i])) this.set({ fly: out });
  }
  crash(f) {
    const g = this.g,
      { x2: x, y2: y, z2: z } = f;
    g.emit('crash', { k: f.k, x, y, z });
    if (!this.armed) return;
    for (const p of g.players) {
      if (!p.alive) continue;
      const d = Math.hypot(p.x - x, p.y + 0.6 - y, p.z - z);
      if (d > BLAST || !g.world.clear(x, y + 0.5, z, p.x, p.y + 1.1, p.z)) continue;
      const k = 1 - d / BLAST;
      g.shove(p, [p.x - x, 0, p.z - z], 9 * k, null);
      g.hurt(p, null, Math.round(150 * k), f.k);
    }
  }

  // ---------------------------------------------------------------- old ladies on jumping balls
  bounce() {
    const g = this.g,
      t = g.time;
    let changed = false;
    const L = g.hz.ladies.map((l) => {
      const at = ladyAt(l, t);
      if (this.armed && l.m === 'leap')
        for (const p of g.players)
          if (p.alive && flat(p, at) < 0.9 && at.y < p.y + p.h && at.y + 1.9 > p.y) {
            this.explode(p, l, at);
            changed = true;
            return this.stay(l, at, 'rest', 4);
          }
      if (t < l.t1) return l;
      changed = true;
      return this.next(l);
    });
    if (changed) this.set({ ladies: L });
  }
  explode(p, l, at) {
    const g = this.g;
    g.emit('kaboom', { q: p, x: p.x, y: p.y + 0.9, z: p.z });
    p.jolt = { t: g.time, x: (p.x - at.x) / (flat(p, at) || 1), z: (p.z - at.z) / (flat(p, at) || 1), k: 1, head: false };
    g.hurt(p, null, p.hp, 'granny');
  }
  stay(l, at, m, s) {
    const y = this.ground(at.x, at.z) ?? l.y1;
    return { ...l, m, t0: this.g.time, t1: this.g.time + s, x0: at.x, y0: y, z0: at.z, x1: at.x, y1: y, z1: at.z, h: 0 };
  }
  next(l) {
    const g = this.g,
      t = g.time,
      at = { x: l.x1, y: l.y1, z: l.z1 };
    if (l.m === 'leap') return this.stay(l, at, 'rest', this.rand(5, 9)); // out of breath
    let q = null,
      near = 28;
    if (this.armed)
      for (const p of g.players) {
        const d = p.alive ? flat(p, at) : 99;
        if (d < near) {
          near = d;
          q = p;
        }
      }
    if (l.m === 'yell') {
      if (!q || near > 14) return this.stay(l, at, 'rest', 0.3);
      // the jump goes to where you will be, if you do not turn
      const s = 0.45 + near * 0.045,
        to = { x: q.x + q.vx * s * 0.6, z: q.z + q.vz * s * 0.6 },
        d = Math.hypot(to.x - at.x, to.z - at.z) || 1,
        k = Math.min(1, 11 / d),
        x = at.x + (to.x - at.x) * k,
        z = at.z + (to.z - at.z) * k,
        y = this.ground(x, z);
      if (y !== null) return { ...l, m: 'leap', t0: t, t1: t + s, x0: at.x, y0: at.y, z0: at.z, x1: x, y1: y, z1: z, h: 1.7 };
    }
    if (q && near < 8.5 && l.m !== 'rest') {
      g.emit('yell', { id: l.id, x: at.x, y: at.y, z: at.z, n: Math.floor(g.rand() * 100) });
      return this.stay(l, at, 'yell', 0.65);
    }
    // one hop: towards someone, or anywhere
    const way = q ? Math.atan2(q.x - at.x, q.z - at.z) : (l.id * 2.4 + Math.floor(t / 5)) % 6.283;
    for (const a of [0, 0.6, -0.6, 1.3, -1.3, 2.2, -2.2, 3.1]) {
      const far = q ? 2.4 : 1.9,
        w = way + a + this.rand(-0.2, 0.2),
        x = at.x + Math.sin(w) * far,
        z = at.z + Math.cos(w) * far,
        y = this.ground(x, z);
      if (y === null || Math.abs(y - at.y) > 1.6) continue;
      return { ...l, m: 'hop', t0: t, t1: t + 0.62, x0: at.x, y0: at.y, z0: at.z, x1: x, y1: y, z1: z, h: 0.95 };
    }
    return this.stay(l, at, 'hop', 0.6);
  }

  // ---------------------------------------------------------------- toilet paper
  rain() {
    const g = this.g,
      t = g.time;
    let L = g.hz.rolls;
    if (t > this.nextRoll && L.length < ROLLS) {
      this.nextRoll = t + 0.28;
      // mostly where people are, so that you see it rain
      const p = g.rand() < 0.75 ? this.someone() : null,
        s = p ? this.spot(p.x, p.z, 34) : this.spot(MID, MID, EDGE);
      if (s) L = [...L, { id: ++this.id, ...s, t0: t, t1: t + 32 / FALL }];
    }
    const keep = L.filter((r) => {
      if (t > r.t1 + 9) return false;
      const y = rollAt(r, t).y;
      for (const p of g.players)
        if (
          p.alive &&
          (p.lives || 0) < (p.brain ? 1 : LIVES) &&
          (!p.brain || r.id % 3 === 0) &&
          Math.abs(p.x - r.x) < 1.1 &&
          Math.abs(p.z - r.z) < 1.1 &&
          y < p.y + 2.2 &&
          y > p.y - 1
        ) {
          p.lives = (p.lives || 0) + 1;
          g.emit('paper', { p, x: r.x, y, z: r.z, n: p.lives });
          return false;
        }
      return true;
    });
    if (L !== g.hz.rolls || keep.length !== L.length) this.set({ rolls: keep });
  }
  // an extra life: a moment after the fall you are back at your own start, with what you carried
  revive() {
    const g = this.g;
    for (const p of g.players) {
      if (!p.again) continue;
      if (p.alive || (g.phase !== 'live' && g.phase !== 'planted')) {
        p.again = 0;
        continue;
      }
      if (g.time < p.again) continue;
      p.again = 0;
      if (p.body) g.release(p.body);
      Object.assign(p, p.kept);
      const hurt = p.killsRound;
      g.enter(p);
      p.killsRound = hurt;
      g.emit('again', { p });
    }
  }
}

// ------------------------------------------------------------ what the planet changes in a match. See setup in game.js
export function setup(g) {
  const hazards = (g.hazards = new Hazards(g)),
    base = {};
  for (const k of ['stepObjective', 'separate', 'fire', 'stepShot', 'stepTurrets', 'zap', 'kill', 'alive']) base[k] = g[k];

  // straight lines over round ground
  if (!g.world.round) {
    const straight = g.world.clear;
    g.world.round = true;
    g.world.clear = function (...a) {
      return clear(this, straight, ...a);
    };
  }
  g.sight = sight;
  g.fire = function (p, it, w) {
    const n = this.shots.length;
    base.fire.call(this, p, it, w);
    for (let i = n; i < this.shots.length; i++) {
      const s = this.shots[i];
      [s.vx, s.vy, s.vz] = toSpeed(s.x, s.y, s.z, [s.vx, s.vy, s.vz]);
    }
  };
  g.stepShot = function (s, dt) {
    // half of the turn before the step and half after it, or fast shots would drift
    const { x, y, z } = s,
      h = dt / 2;
    [s.vx, s.vy, s.vz] = carry(x, y, z, x + s.vx * h, y + s.vy * h, z + s.vz * h, [s.vx, s.vy, s.vz]);
    base.stepShot.call(this, s, dt);
    if (!s.dead) [s.vx, s.vy, s.vz] = carry((x + s.x) / 2, (y + s.y) / 2, (z + s.z) / 2, s.x, s.y, s.z, [s.vx, s.vy, s.vz]);
  };
  // a turret aims over the curve too
  g.stepTurrets = function () {
    const n = this.shots.length;
    base.stepTurrets.call(this);
    for (let i = n; i < this.shots.length; i++) {
      const s = this.shots[i],
        q = this.turrets.find((t) => t.x === s.x && t.z === s.z)?.foe;
      if (!q) continue;
      const [yaw, pitch] = sight(s.x, s.y, s.z, q.x, q.y + q.h * 0.62, q.z),
        v = W.turretshot.speed,
        f = Math.cos(pitch) * v;
      [s.vx, s.vy, s.vz] = toSpeed(s.x, s.y, s.z, [-Math.sin(yaw) * f, Math.sin(pitch) * v, -Math.cos(yaw) * f]);
    }
  };
  // where a straight line first meets a wall or a foe, after `from` metres. prick: traps and drones on the way are hit too
  const trace = function (p, at, from, max, skip, gone, fat, prick) {
    return along(at, from, max, (o, d, l, t, k) => {
      const h = this.world.ray(...o, ...d, l, false, skip),
        wall = h && { t: h.t, b: h.box, nx: h.nx, ny: h.ny, nz: h.nz },
        was = gone && this.players;
      if (gone) this.players = was.filter((q) => !gone.has(q));
      const hit = this.firstPlayer(p, ...o, d, wall ? wall.t : l, fat, gone);
      if (gone) this.players = was;
      const e = hit || wall;
      if (prick) this.prick(p, ...o, d, e ? e.t : l);
      return e && { hit, wall: hit ? null : wall, d, t: t + e.t * k, x: o[0] + d[0] * e.t, y: o[1] + d[1] * e.t, z: o[2] + d[2] * e.t };
    });
  };
  // from here to there as one line on the screen
  const chord = (x, y, z, [X, Y, Z]) => {
    const l = Math.hypot(X - x, Y - y, Z - z) || 1e-6;
    return { d: [(X - x) / l, (Y - y) / l, (Z - z) / l], len: l };
  };
  g.hitscan = function (p, w, x, y, z, d) {
    if (w.zap) return this.zap(p, w, x, y, z, d);
    const at = line(x, y, z, d);
    let dmg = w.dmg,
      from = 0,
      skip = null;
    for (let i = 0; i < 3; i++) {
      const e = trace.call(this, p, at, from, 120, skip, null, 0, true);
      if (i === 0) this.emit('tracer', { p, w, x, y, z, ...chord(x, y, z, e ? [e.x, e.y, e.z] : at(120)) });
      if (!e) return;
      if (e.hit) return this.wound(p, e.hit.q, w, e.t, e.hit.part, dmg, e.x, e.y, e.z, e.d);
      const b = e.wall;
      this.emit('impact', { x: e.x, y: e.y, z: e.z, nx: b.nx, ny: b.ny, nz: b.nz, m: b.b.m, w });
      this.batter(b.b, dmg, p);
      if (b.b.k !== 'wood') return;
      from = e.t + 0.01;
      dmg *= 0.5;
      skip = b.b;
    }
  };
  g.beam = function (p, w, x, y, z, d, dmg, pow) {
    const at = line(x, y, z, d),
      gone = new Set();
    let from = 0,
      skip = null,
      end = at(130);
    for (let i = 0; i < 9; i++) {
      const e = trace.call(this, p, at, from, 130, skip, gone, 0.03, true);
      if (!e) break;
      if (e.hit) {
        const stop = e.hit.part === 'shield' || this.shieldStops(e.hit.q, e.d);
        gone.add(e.hit.q);
        this.wound(p, e.hit.q, w, e.t, e.hit.part, dmg, e.x, e.y, e.z, e.d);
        if (stop) {
          end = [e.x, e.y, e.z];
          break;
        }
        dmg *= 0.8;
        from = e.t;
        continue;
      }
      const b = e.wall;
      this.emit('impact', { x: e.x, y: e.y, z: e.z, nx: b.nx, ny: b.ny, nz: b.nz, m: b.b.m, w, d: e.d });
      this.batter(b.b, dmg, p);
      if (b.b.k !== 'wood' || skip) {
        end = [e.x, e.y, e.z];
        break;
      }
      skip = b.b;
      dmg *= 0.5;
      from = e.t + 0.01;
    }
    this.emit('beam', { p, w, x, y, z, ...chord(x, y, z, end), pow });
  };
  g.rail = function (p, w, x, y, z, d) {
    const at = line(x, y, z, d),
      e = trace.call(this, p, at, 0, 130, null, null, 0.05);
    this.emit('beam', { p, w, x, y, z, ...chord(x, y, z, e ? [e.x, e.y, e.z] : at(130)), pow: 1 });
    if (!e) return;
    const { x: X, y: Y, z: Z } = e;
    if (e.wall) {
      const b = e.wall;
      this.emit('impact', { x: X, y: Y, z: Z, nx: b.nx, ny: b.ny, nz: b.nz, m: b.b.m, w, d: e.d });
      this.batter(b.b, 40, p);
    } else if (e.hit.part === 'pest') this.wound(p, e.hit.q, w, e.t, 'pest', 40);
    else if (this.shieldStops(e.hit.q, e.d)) this.emit('clang', { q: e.hit.q, x: X, y: Y, z: Z });
    else this.charm(p, e.hit.q, w.mind);
  };
  g.zap = function (p, w, x, y, z, d) {
    const at = line(x, y, z, d),
      e = trace.call(this, p, at, 0, w.reach, null, null, w.fat),
      c = chord(x, y, z, e ? [e.x, e.y, e.z] : at(w.reach)),
      W = this.world,
      ray = W.ray,
      first = this.firstPlayer;
    // the rules ask once for a wall and once for a foe: both answers are known already
    W.ray = () => {
      W.ray = ray;
      return e?.wall ? { t: c.len, box: e.wall.b, nx: e.wall.nx, ny: e.wall.ny, nz: e.wall.nz } : null;
    };
    this.firstPlayer = () => {
      this.firstPlayer = first;
      return e?.hit ? { ...e.hit, t: c.len } : null;
    };
    try {
      return base.zap.call(this, p, e ? w : { ...w, reach: c.len }, x, y, z, c.d);
    } finally {
      W.ray = ray;
      this.firstPlayer = first;
    }
  };

  // only the side that runs the match gets here: a browser on a server just looks at what it is told
  g.stepObjective = function (dt) {
    base.stepObjective.call(this, dt);
    hazards.step(dt);
  };
  // after the bots have thought and before anyone moves: get out of the way of what comes down
  g.separate = function (dt) {
    base.separate.call(this, dt);
    const t = this.time;
    for (const p of this.players) {
      const b = p.brain;
      if (!b || !p.alive || p.use || !b.sk) continue;
      let from = null;
      for (const f of this.hz.fly) if (f.dive && t > f.t1 + 0.35 && Math.hypot(p.x - f.x2, p.z - f.z2) < BLAST) from = { id: f.id, x: f.x2, z: f.z2 };
      for (const l of this.hz.ladies) {
        // sideways while she screams, then away from where she comes down
        if (l.m === 'leap' && Math.hypot(p.x - l.x1, p.z - l.z1) < 3) from = { id: l.id + l.t0, x: l.x1, z: l.z1 };
        else if (l.m === 'yell' && flat(p, { x: l.x0, z: l.z0 }) < 9) {
          const k = p.id % 2 ? 1 : -1;
          from = { id: l.id + l.t0, x: p.x + (p.z - l.z0) * k, z: p.z - (p.x - l.x0) * k };
        }
      }
      if (!from) continue;
      const D = (b.dodged ||= new Map());
      if (!D.has(from.id)) {
        if (D.size > 40) D.clear();
        D.set(from.id, this.rand() < 0.45 + b.sk.wit * 0.5);
      }
      if (!D.get(from.id)) continue;
      const dx = p.x - from.x,
        dz = p.z - from.z,
        n = Math.hypot(dx, dz) || 1;
      b.go(dx / n, dz / n, p.cmd);
      p.cmd.duck = p.cmd.walk = false;
    }
  };

  // extra lives: the fall counts, but the team is not beaten while someone is on the way back
  g.kill = function (q, p, how, part) {
    const saved = q.lives > 0 && !q.driver && (this.phase === 'live' || this.phase === 'planted');
    if (saved) {
      q.lives--;
      q.again = this.time + BACK;
      q.kept = { prim: q.prim, side: q.side, nades: q.nades, kit: q.kit, fast: q.fast };
      q.fast = false;
      q.prim = null;
      q.side = { id: 'pistol', mag: 0, res: 0 };
    }
    base.kill.call(this, q, p, how, part);
    if (saved) this.emit('saved', { p: q, n: q.lives });
  };
  g.alive = function (team) {
    let n = base.alive.call(this, team);
    for (const p of this.players) if (p.again && !p.alive && p.team === team) n++;
    return n;
  };
}
