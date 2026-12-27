// The browser's side of a match on someone's server.
// You move at once and the server confirms it; everyone else is shown a moment ago, so they glide between two known places.
import { Game } from '../sim/game.js';
import { W, THICK, MAYFLY } from '../sim/weapons.js';
import { facing } from '../sim/map.js';
import { boxOf } from '../sim/gadgets.js';
import { patch, setOwn, openEvent, bits } from './wire.js';
import { Hosting, Guest } from './hosting.js';
const TAU = Math.PI * 2,
  turn = (a, b, k) => {
    let d = (b - a) % TAU;
    if (d > Math.PI) d -= TAU;
    if (d < -Math.PI) d += TAU;
    return a + d * k;
  },
  mix = (a, b, k) => a + (b - a) * k,
  now = () => performance.now() / 1000;

export class Net {
  // on: { list, room, left, no, out, note, state }
  constructor(on) {
    this.on = on;
    this.rooms = [];
    this.at = [];
    this.room = null;
    this.ping = -1;
    this.ok = false;
    this.web = false;
    addEventListener('pagehide', (e) => {
      if (!e.persisted) this.hosting?.close();
    });
  }
  open() {
    if (this.ws && this.ws.readyState < 2) return;
    clearTimeout(this.again);
    const ws = (this.ws = new WebSocket(
      `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/play?game=lan-fps&me=${(this.id ||= 1e6 + Math.floor(Math.random() * 9e15))}`,
    ));
    ws.onopen = () => {
      this.ok = true;
      if (this.hosting) {
        this.site({ k: 'make', again: 1, ...this.hosting.about() });
        this.hosting.back();
      } else if (this.guest) {
        this.site({ k: 'back', id: this.guest.host });
        this.guest.back();
      }
      this.on.list();
    };
    ws.onmessage = ({ data }) => {
      if (data === 'pong') return;
      const m = JSON.parse(data);
      // from the website, which only brings players together
      if (m.k === 'host') {
        this.hosting?.close();
        this.hosting = new Hosting(this, m);
      } else if (m.k === 'peer') this.hosting?.call(m.id, m.who);
      else if (m.k === 'gone') this.hosting?.gone(m.id);
      else if (m.k === 'sig') {
        if (this.hosting) this.hosting.signal(m.from, m.d);
        else if (this.guest?.host === m.from) this.guest.signal(m.d);
      } else if (m.k === 'rel') {
        if (this.hosting) {
          if (this.hosting.people.get(m.from)?.relay) this.hosting.from(m.from, JSON.parse(m.s));
        } else if (this.guest?.host === m.from) this.guest.relayed(m.s);
      } else this.take(m);
    };
    ws.onclose = () => {
      const had = this.room,
        was = this.ok,
        stay = this.hosting || this.guest;
      this.ok = false;
      this.rooms = [];
      clearInterval(this.alive);
      this.alive = 0;
      if (!stay) {
        this.out();
        if (had) this.on.left('The connection was lost');
        else if (was) this.on.list();
      }
      if (this.want || stay) this.again = setTimeout(() => this.open(), 1500);
    };
  }
  take(t) {
    const m = typeof t === 'string' ? JSON.parse(t) : t,
      at = now();
    if (m.t !== undefined && !m.k) {
      this.on.state(m, at);
      return;
    }
    if (m.k === 'list') {
      this.web = !!m.web;
      if (this.web)
        this.alive ||= setInterval(() => {
          if (this.ws?.readyState === 1) this.ws.send('ping');
        }, 30000);
      this.rooms = m.rooms;
      this.at = m.at;
      this.here = m.here;
      this.on.list();
    } else if (m.k === 'room') {
      const first = !this.room;
      this.room = m;
      if (first) this.beat = setInterval(() => this.send({ k: 'ping', t: now(), p: this.ping }), 1500);
      this.on.room(m, first);
    } else if (m.k === 'pong') {
      const r = (at - m.t) * 1000;
      this.ping = this.ping < 0 ? r : this.ping + (r - this.ping) * 0.3;
    } else if (m.k === 'left') this.lost(m.why);
    else this.on[m.k]?.(m);
  }
  part() {
    const b = this.hosting || this.guest;
    this.hosting?.close();
    this.guest?.close();
    this.hosting = this.guest = null;
    if (b) this.site({ k: 'leave' });
  }
  lost(why = 'The connection was lost') {
    const had = this.room || this.hosting || this.guest || !this.web;
    this.part();
    this.out();
    if (had) this.on.left(why);
  }
  out() {
    this.room = null;
    this.ping = -1;
    clearInterval(this.beat);
  }
  site(o) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(o));
  }
  send(o) {
    if (this.web && (o.k === 'make' || o.k === 'join')) {
      this.part();
      if (o.k === 'join') this.guest = new Guest(this, o.id);
      this.site(o);
    } else if (this.hosting) this.hosting.from(1, o);
    else if (this.guest) this.guest.send(JSON.stringify(o));
    else this.site(o);
  }
  leave() {
    this.out();
    if (this.web) {
      this.guest?.send(JSON.stringify({ k: 'leave' }));
      this.part();
    } else this.send({ k: 'leave' });
  }
}

export class Mirror extends Game {
  constructor({ world, nav, net }) {
    super({ online: true, world, nav });
    this.net = net;
    this.you = -1;
    this.inbox = [];
    this.snaps = [];
    this.wait = [];
    this.sent = [];
    this.seq = 0;
    this.off = null;
    this.late = 0.02;
    this.delay = 0.07;
    this.raw = {};
    this.flip = 0;
    this.things = new Map();
    this.slip = { x: 0, y: 0, z: 0 };
    this.live = false;
    const g = (this.nobody = this.enlist('', 0, true, -1));
    this.players = [];
    this.strip(g);
    this.put(g, null);
    g.alive = false;
    g.ghost = true;
    g.raw = 0;
    this.me = this.home = g;
  }
  // ---------------------------------------------------------------- what the server says
  take1(m, at) {
    this.inbox.push(m);
    const o = m.t - at;
    if (at - (this.since ?? -9) > 2) {
      this.since = at;
      this.b0 = this.b1 ?? o;
      this.b1 = o;
    }
    this.b1 = Math.max(this.b1, o);
    this.offset = Math.max(this.b0, this.b1);
    this.late = Math.max(this.late * 0.997, this.offset - o);
    if (this.inbox.length > 400) this.drain();
  }
  drain() {
    const L = this.inbox;
    if (!L.length) return;
    this.inbox = [];
    const skip = L.length > 40;
    for (const m of L) this.apply(m, skip && m !== L[L.length - 1]);
  }
  apply(m, quiet) {
    let roster = false;
    const id = (i) => this.byId(i);
    if (m.full) {
      const keep = new Set(Object.keys(m.p).map(Number));
      if (this.players.some((p) => !keep.has(p.id))) {
        this.players = this.players.filter((p) => keep.has(p.id));
        roster = true;
      }
      this.snaps = [];
      this.live = true;
    }
    if (!this.live) return;
    if (m.x) {
      this.players = this.players.filter((p) => !m.x.includes(p.id));
      roster = true;
    }
    if (m.p) {
      for (const k in m.p)
        if (!id(k)) {
          const p = this.enlist(m.p[k].n || '', 0, true, +k);
          this.strip(p);
          this.put(p, null);
          p.alive = false;
          roster = true;
        }
      for (const k in m.p) {
        const p = id(k),
          was = p.alive;
        patch(p, m.p[k], id);
        if (was && !p.alive) this.settle(p);
      }
    }
    if (m.w) Object.assign(this.raw, m.w);
    const home = id(this.you) || this.nobody,
      moved = home !== this.home;
    this.home = home;
    const flip = home === this.nobody ? 0 : home.raw;
    if (m.w || m.p || roster || flip !== this.flip) {
      this.flip = flip;
      this.lay();
    }
    const body = m.m ? id(m.m[0]) || home : home,
      other = body !== this.me;
    if (other) body.cmd = {}; // keys from the last time you were in there
    this.me = body;
    home.body = body === home ? null : body;
    // places
    const f = new Map();
    for (const q of m.f) f.set(q[0], q);
    this.snaps.push({ t: m.t, f });
    while (this.snaps.length > 40) this.snaps.shift();
    this.fly(m);
    if (m.m && body.alive) this.confirm(body, m.m[1], m.m[2], other || moved);
    if (roster) this.emit('roster');
    if (moved) {
      body.yaw = facing[body.team];
      this.emit('home');
    }
    if (m.e)
      for (const e of m.e) {
        const gone = ['p', 'q', 'h'].some((k) => e[k] && typeof e[k] === 'object' && !id(e[k].p));
        if (gone) continue;
        openEvent(e, id);
        if (quiet && !['round', 'warmup', 'spawn', 'take', 'freed', 'match', 'over', 'live'].includes(e.type)) continue;
        if (e.p === this.me && (e.type === 'step' || e.type === 'jump' || e.type === 'land')) continue;
        if (e.type === 'over' && this.flip) e.won = 1 - e.won;
        if (e.type === 'round') for (const p of this.players) p.yaw = facing[p.team];
        if (e.type === 'spawn') e.p.yaw = facing[e.p.team];
        if (e.type === 'round' || e.type === 'warmup' || (e.type === 'spawn' && e.p === this.me)) {
          this.wait = [];
          this.slip = { x: 0, y: 0, z: 0 };
        }
        this.emit(e.type, e);
      }
  }
  // the server counts sides its own way; on screen your side always comes first
  lay() {
    const r = this.raw,
      F = this.flip,
      two = (a) => (F ? [a[1], a[0]] : a.slice()),
      id = (i) => this.byId(i);
    if (!r.si) return;
    this.sides = two(r.si);
    this.score = two(r.sc);
    this.streak = two(r.st);
    this.history = r.hi.map(([q, team, why]) => ({ squad: q ^ F, team, why }));
    this.phase = r.ph;
    this.phaseEnd = r.pe;
    this.liveAt = r.la;
    this.round = r.rd;
    this.winner = r.wi;
    for (const p of this.players) p.squad = (p.raw || 0) ^ F;
    this.objective = { ...r.ri, by: id(r.ri.by), defuser: id(r.ri.defuser) };
    const same = (k, make) => {
      let o = this.things.get(k);
      if (!o) this.things.set(k, (o = make()));
      o.seen = r;
      return o;
    };
    this.items = r.it.map(([n, w, x, y, z, yaw]) =>
      Object.assign(
        same('i' + n, () => ({ it: { id: w } })),
        { x, y, z, yaw },
      ),
    );
    this.droppings = (r.dp || []).map(([x, y, z]) => ({ x, y, z }));
    this.mountSpots = {};
    ['atk', 'def'].forEach((t, i) => {
      const s = r.ms?.[i];
      if (s) this.mountSpots[t] = { x: s[0], y: s[1], z: s[2] };
    });
    this.mounts = (r.mt || []).map(([team, x, y, z, yaw]) => ({ team, x, y, z, yaw }));
    this.raise(r);
    this.clouds = r.cl.map(([n, kind, x, y, z, rad, t0, t1, by]) => same('c' + n, () => ({ kind, x, y, z, r: rad, t0, t1, by: id(by) || this.nobody })));
    this.traps = r.tr.map(([n, x, y, z, nx, nz, len, at, team, by]) => same('t' + n, () => ({ x, y, z, nx, nz, len, at, team, by: id(by) || this.nobody })));
    if (this.things.size > 200)
      for (const [k, o] of this.things) if (!this.items.includes(o) && !this.clouds.includes(o) && !this.traps.includes(o)) this.things.delete(k);
    this.hazards?.read(r.hz);
    r.sp.forEach((L, i) => {
      const s = this.councils[i ? 'def' : 'atk'].spots;
      s.clear();
      for (const [n, x, z, t] of L) s.set(n, { x, z, t });
    });
  }
  // crates and turrets stand in the world here too, so you bump into them at once
  raise(r) {
    if (this.stood === r.cr && this.armed === r.tu) return;
    const key = JSON.stringify([r.cr, r.tu.map((t) => t.slice(0, 5))]);
    this.stood = r.cr;
    this.armed = r.tu;
    if (key !== this.builtKey) {
      this.builtKey = key;
      this.clearBuilt();
      const put = (kind, id, x, y, z, more) => this.world.add(Object.assign(boxOf(kind, x, y, z), { id, ...more }));
      this.crates = r.cr.map(([id, x, y, z]) => put('crate', id, x, y, z));
      this.turrets = r.tu.map(([id, x, y, z, side]) => put('turret', id, x, y, z, { x, y, z, side }));
      this.built = (this.built || 0) + 1;
    }
    r.tu.forEach((t, i) => (this.turrets[i].foe = this.byId(t[5]) || null));
  }
  fly(m) {
    const by = (i) => this.byId(i) || this.nobody,
      old = new Map(this.shots.map((s) => [s.id, s]));
    this.shots = m.s.map(([id, w, p, x, y, z, vx, vy, vz, t, dist]) =>
      Object.assign(old.get(id) || { id, w: W[w], by: by(p), t }, { bx: x, by0: y, bz: z, x, y, z, vx, vy, vz, bvy: vy, bt: m.t, dist, d0: dist }),
    );
    const cans = new Map(this.thrown.map((s) => [s.fid, s]));
    this.thrown = m.c.map(([fid, id, p, x, y, z, vx, vy, vz, fuse]) =>
      Object.assign(cans.get(fid) || { fid, id, by: by(p) }, { bx: x, by0: y, bz: z, x, y, z, vx, vy, vz, bt: m.t, fuse }),
    );
    const air = new Map(this.drones.map((d) => [d.id, d]));
    for (const p of this.players) p.fly = null;
    this.drones = m.d.map(([id, p, on, x, y, z, vx, vy, vz, yaw, pitch, t0, end, duck]) => {
      const was = air.get(id),
        d = was || { id, by: by(p), team: by(p).team, t0, r: MAYFLY.size, h: MAYFLY.tall, size: MAYFLY.fat, yaw, pitch };
      // sx, sy, sz: where it was on screen; ty, tp: where its camera turns to
      Object.assign(
        d,
        { sx: was ? d.x : x, sy: was ? d.y : y, sz: was ? d.z : z },
        { bx: x, by0: y, bz: z, x, y, z, vx, vy, vz, ty: yaw, tp: pitch, bt: m.t, on: !!on, end, duck: !!duck },
      );
      if (on) d.by.fly = d;
      return d;
    });
  }
  // the server has played your keys up to number ack: start from there and play the rest again
  confirm(p, ack, state, fresh) {
    const x = p.x,
      y = p.y,
      z = p.z,
      land = p.landed,
      up = p.stepped,
      yaw = p.yaw,
      pitch = p.pitch,
      d = p.fly;
    if (this.puppet(p)) {
      this.wait = [];
      this.slip.x = this.slip.y = this.slip.z = 0;
      return;
    }
    if (fresh) this.wait = [];
    setOwn(p, state);
    this.wait = this.wait.filter((c) => c.n > ack);
    this.hush = true;
    for (const c of this.wait) this.carry(p, c, c.dt);
    this.hush = false;
    p.landed = land;
    p.stepped = up;
    if (!fresh) {
      p.yaw = yaw;
      p.pitch = pitch;
    }
    // the picture follows your feet, or the drone you fly
    const s = this.slip,
      dx = d ? d.sx - d.x : x - p.x,
      dy = d ? d.sy - d.y : y - p.y,
      dz = d ? d.sz - d.z : z - p.z,
      other = this.flown !== d;
    this.flown = d;
    if (fresh || other || Math.hypot(dx, dy, dz) > 1.6) s.x = s.y = s.z = 0;
    else {
      s.x += dx;
      s.y += dy;
      s.z += dz;
      this.miss = Math.max((this.miss || 0) * 0.98, Math.hypot(dx, dy, dz));
    }
  }
  // is someone else steering this body, although it is yours?
  puppet(p) {
    return !!p.charm && p.charm.h !== this.home;
  }
  settle(p) {
    p.h = Math.min(p.h, 1.8); // no longer riding
    const s = this.snaps[this.snaps.length - 1]?.f.get(p.id);
    if (s && p !== this.me) {
      p.x = s[1];
      p.y = s[2];
      p.z = s[3];
    }
  }

  // ---------------------------------------------------------------- every frame
  step(dt) {
    this.time += dt;
    if (this.offset !== undefined) {
      const to = now() + this.offset,
        d = to - this.time;
      this.time += Math.abs(d) > 0.25 ? d : d * Math.min(1, dt * 4);
      const want = Math.max(0.045, Math.min(0.2, 0.036 + this.late * 1.15));
      this.delay += (want - this.delay) * Math.min(1, dt * (want > this.delay ? 6 : 0.7));
    }
    this.drain();
    const p = this.me,
      s = this.slip,
      k = Math.exp(-dt * 14);
    s.x *= k;
    s.y *= k;
    s.z *= k;
    if (p.alive && this.live && this.phase !== 'over' && !this.puppet(p)) {
      const c = { ...p.cmd, n: ++this.seq, dt };
      if (this.wait.length < 160) {
        this.carry(p, c, dt);
        this.wait.push(c);
        this.sent.push([c.n, dt, c.f || 0, c.s || 0, bits(c), p.yaw, p.pitch, this.time - this.delay]);
      }
    }
    this.glide(dt);
  }
  flush() {
    if (this.sent.length) {
      this.net.send({ k: 'c', c: this.sent });
      this.sent = [];
    }
  }
  glide(dt) {
    const S = this.snaps,
      T = this.time - this.delay;
    if (!S.length) return;
    while (S.length > 2 && S[1].t <= T) S.shift();
    const a = S[0],
      b = S[1] || a,
      k = b.t > a.t ? Math.max(0, Math.min(1.25, (T - a.t) / (b.t - a.t))) : 1,
      last = S[S.length - 1].f;
    for (const p of this.players) {
      if (p.use) p.use.t = Math.max(0, this.time - p.use.t0);
      if (!p.alive) continue;
      if (p === this.me && !this.puppet(p)) {
        const n = last.get(p.id);
        if (n) p.draw = n[13] ? p.draw + (n[13] - p.draw) * Math.min(1, dt * 28) : 0;
        continue;
      }
      const v = b.f.get(p.id) || a.f.get(p.id) || last.get(p.id),
        u = a.f.get(p.id) || v;
      if (!v) continue;
      const j = Math.hypot(v[1] - u[1], v[2] - u[2], v[3] - u[3]) > 2.5 ? 1 : k;
      p.x = mix(u[1], v[1], j);
      p.y = mix(u[2], v[2], j);
      p.z = mix(u[3], v[3], j);
      p.yaw = turn(u[4], v[4], j);
      p.pitch = mix(u[5], v[5], j);
      p.vx = v[6];
      p.vz = v[7];
      p.h = mix(u[8], v[8], j);
      p.crouch = Math.max(0, Math.min(1, mix(u[9], v[9], j)));
      p.ground = !!v[10];
      p.punchP = mix(u[11], v[11], j);
      p.punchY = mix(u[12], v[12], j);
      p.draw = Math.max(0, mix(u[13], v[13], v[13] ? j : 1));
    }
    for (const s of this.shots) {
      const g = s.w.grav || 0;
      this.ahead(s, g);
      s.vy = s.bvy - g * Math.max(0, Math.min(0.12, this.time - s.bt));
      s.dist = s.d0 + Math.hypot(s.x - s.bx, s.y - s.by0, s.z - s.bz);
    }
    for (const s of this.thrown) if (!s.fuse) this.ahead(s, 15);
    for (const d of this.drones) {
      if (d === this.me.fly) continue;
      this.ahead(d, d.on ? 0 : MAYFLY.fall);
      d.yaw = turn(d.yaw, d.ty, Math.min(1, dt * 20));
      d.pitch += (d.tp - d.pitch) * Math.min(1, dt * 20);
    }
  }
  // things in the air are drawn where they are now, but never through a wall
  ahead(s, g) {
    const u = Math.max(0, Math.min(0.12, this.time - s.bt)) * (this.inSlowField(s.bx, s.by0, s.bz) ? THICK.air : 1),
      dx = s.vx * u,
      dy = (s.bvy ?? s.vy) * u - (g * u * u) / 2,
      dz = s.vz * u,
      l = Math.hypot(dx, dy, dz);
    if (l < 1e-4) {
      s.x = s.bx;
      s.y = s.by0;
      s.z = s.bz;
      return;
    }
    const h = this.world.ray(s.bx, s.by0, s.bz, dx / l, dy / l, dz / l, l),
      k = h ? Math.max(0, h.t - 0.05) / l : 1;
    s.x = s.bx + dx * k;
    s.y = s.by0 + dy * k;
    s.z = s.bz + dz * k;
  }

  // ---------------------------------------------------------------- what you ask for
  emit(type, data = {}) {
    if (!this.hush) super.emit(type, data);
  }
  hurt() {
    /* the server decides */
  }
  noise() {
    /* the bots listen on the server */
  }
  canTake(p) {
    return this.home !== this.nobody && super.canTake(p);
  }
  select(p, s) {
    if (p.alive && !p.use && !this.puppet(p)) this.net.send({ k: 'sel', s });
  }
  buy(p, id) {
    if (!this.canBuy(p) || this.whyNot(p, id)) return false;
    this.net.send({ k: 'buy', id });
    return true;
  }
  setGrav(p, v) {
    if (p.anti && !this.puppet(p)) this.net.send({ k: 'grav', v });
  }
  dropHeld() {
    this.net.send({ k: 'drop' });
  }
  possess(p) {
    if (this.canTake(p)) this.net.send({ k: 'take', id: p.id });
    return false;
  }
  team(v) {
    this.net.send({ k: 'team', v });
  }
}
