// The last seconds of the match are always remembered, so a kill can be shown again.
// Tape records what the screen shows, alone and online alike; Show plays a piece of it back on stand-ins, slower at the blow.
import { W } from './sim/weapons.js';
const KEEP = 15,
  TAU = Math.PI * 2;
// what glides between two moments, what jumps, and what is yes or no
const MIX = ['x', 'y', 'z', 'pitch', 'vx', 'vy', 'vz', 'h', 'crouch', 'punchP', 'punchY', 'draw', 'yaw'],
  SET = [
    'hp',
    'armor',
    'guard',
    'zoom',
    'shotAt',
    'reloadStart',
    'reloadEnd',
    'drawAt',
    'deadAt',
    'next',
    'slowUntil',
    'poisonAt',
    'stenchAt',
    'blindStart',
    'blindUntil',
    'landed',
    'heat',
    'cur',
    'nadeI',
    'crates',
    'turrets',
    'buildI',
  ],
  YES = ['alive', 'ground', 'helm', 'heavy', 'bomb', 'kit', 'saddle', 'barding', 'fast'];
const M = MIX.length,
  S = SET.length,
  Y = YES.length,
  N = M + S + Y;
const HEARD = new Set([
  'shot',
  'tracer',
  'bolt',
  'beam',
  'impact',
  'flesh',
  'broke',
  'block',
  'tear',
  'step',
  'land',
  'jump',
  'ride',
  'unride',
  'felled',
  'relieve',
  'reload',
  'dry',
  'deploy',
  'drawBow',
  'swing',
  'caught',
  'stab',
  'lob',
  'bounce',
  'pop',
  'burst',
  'cloud',
  'flare',
  'hop',
  'arm',
  'collapse',
  'absorbed',
  'orbBurst',
  'trapSet',
  'trapOn',
  'trapBlow',
  'droneUp',
  'droneDown',
  'droneBlow',
  'clang',
  'turret',
  'build',
  'wreck',
  'lightning',
  'kill',
]);
for (const k of ['dive', 'crash', 'yell', 'kaboom', 'paper']) HEARD.add(k); // see sim/hazards.js
const gun = (o) => (o ? { id: o.id, mag: o.mag, res: o.res } : null),
  turn = (a, b, k) => {
    let d = (b - a) % TAU;
    if (d > Math.PI) d -= TAU;
    if (d < -Math.PI) d += TAU;
    return a + d * k;
  };
const ray = (p) => [-Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), -Math.cos(p.yaw) * Math.cos(p.pitch)];
const GRENADE = { fire: 1, burn: 1, poison: 1, bouncer: 1, vortex: 1, slowfield: 1, blind: 1, fog: 1, trap: 1, mayfly: 1, fpv: 1 },
  BLAST = { fire: 1, bouncer: 1, vortex: 1, launcher: 1, cluster: 1, bomblet: 1, plasma: 1, lasse: 1, hammer: 1, trap: 1, mayfly: 1, fpv: 1 };

export class Tape {
  constructor() {
    this.clear();
  }
  clear() {
    this.frames = [];
    this.events = [];
    this.kills = [];
    this.best = null;
  }
  // once for every picture
  record(g) {
    const t = g.time,
      L = this.frames,
      last = L[L.length - 1];
    if (last && t < last.t) {
      this.clear();
      return;
    }
    if (last && t - last.t < 0.008) return;
    const P = g.players,
      n = new Float64Array(P.length * N),
      o = new Array(P.length);
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      let k = i * N;
      for (const f of MIX) n[k++] = p[f] || 0;
      for (const f of SET) n[k++] = p[f] || 0;
      for (const f of YES) n[k++] = p[f] ? 1 : 0;
      o[i] = {
        prim: gun(p.prim),
        side: gun(p.side),
        nades: p.nades.slice(),
        use: p.use ? { ...p.use } : null,
        jolt: p.jolt,
        fall: p.fall,
        poisonKind: p.poisonKind,
        mount: p.mount,
      };
    }
    L.push({
      t,
      who: P.slice(),
      n,
      o,
      shots: g.shots.map((s) => ({ id: s.id, w: s.w, by: s.by, x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz, dist: s.dist, t: s.t })),
      thrown: g.thrown.map((s) => ({ fid: s.fid, id: s.id, by: s.by, x: s.x, y: s.y, z: s.z, fuse: s.fuse })),
      clouds: g.clouds.slice(),
      traps: g.traps.slice(),
      drones: g.drones.map((d) => ({ ...d })),
      items: g.items.slice(),
      mounts: g.mounts.slice(),
      droppings: g.droppings.slice(),
      crates: g.crates,
      turrets: g.turrets,
      objective: g.objective,
      hz: g.hz,
    });
    if (this.best && !this.best.clip && t > this.best.t + 1.3) this.best.clip = this.cut(this.best.from, t);
    let i = 0;
    while (L[i].t < t - KEEP - 1) i++;
    if (i > 60) L.splice(0, i);
    i = 0;
    while (i < this.events.length && this.events[i].t < t - KEEP - 1) i++;
    if (i > 60) this.events.splice(0, i);
  }
  cut(a, b) {
    return { frames: this.frames.filter((f) => f.t >= a - 0.1 && f.t <= b), events: this.events.filter((e) => e.t >= a && e.t <= b) };
  }
  note(e, g) {
    if (!HEARD.has(e.type)) return;
    const t = g.time;
    this.events.push({ t, e: { ...e } });
    if (e.type === 'flesh') this.blow = { ...e, t };
    if (e.type !== 'kill') return;
    const k = { t, p: e.p, q: e.q, how: e.how, part: e.part };
    this.last = k;
    if (!e.p || e.p === e.q || e.p.team === e.q.team) return;
    this.weigh(k, g);
    if (g.phase === 'warmup' || g.phase === 'freeze') return;
    this.kills.push(k);
    // a run of kills by the same hand counts as one deed
    const run = [k];
    for (let i = this.kills.length - 2; i >= 0; i--) {
      const o = this.kills[i];
      if (o.p !== k.p) continue;
      if (run[0].t - o.t > 4.5 || t - o.t > 9) break;
      run.unshift(o);
    }
    const n = run.length,
      one = run.filter((o) => t - o.t < 0.15).length,
      score =
        Math.max(...run.map((o) => o.score)) +
        run.reduce((a, o) => a + o.score, 0) * 0.25 +
        (n > 1 ? 12 * (n - 1) + 5 * (n - 1) ** 2 : 0) +
        (one > 1 ? 14 * (one - 1) : 0);
    if (!this.best || score > this.best.score) this.best = { score, run, p: k.p, t, from: run[0].t - 2.4, title: this.title(run, one) };
  }
  // how good was it? Skill first, then force
  weigh(k, g) {
    const { p, q } = k,
      b = this.blow && this.blow.q === q && this.blow.t === k.t ? this.blow : null,
      direct = !GRENADE[k.how] && !b?.splash;
    k.d = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
    k.n = b ? b.raw || b.n : 0;
    k.hp = p.alive ? p.hp : 0;
    k.flick = direct ? this.flick(p, k.t) : 0;
    k.air = p.alive && !p.ground && direct;
    k.blast = !!BLAST[k.how];
    k.head = k.part === 'head';
    k.blind = p.blindUntil > k.t + 0.3;
    k.raw = (k.how === 'sniper' || k.how === 'snipers') && !p.zoom && !this.zoomed(p, Math.min(k.t, p.shotAt) - 0.015);
    k.near = k.how === 'knife' || k.how === 'baton';
    k.axe = k.how === 'javelin';
    const bomb = q.bomb || g.objective?.defuser === q || (g.objective?.by === q && g.phase !== 'planted');
    k.score =
      10 +
      (k.head ? 12 : 0) +
      Math.min(30, Math.max(0, k.flick - 22) * 0.4) * (k.head ? 1.4 : 1) +
      (direct && !k.near ? Math.min(14, k.d / 3.5) : 0) +
      Math.min(10, k.n / 16) +
      (k.blast ? 7 : 0) +
      (k.fall = q.fall?.k || q.jolt?.k || 0) * 4 +
      (k.air ? 9 : 0) +
      (k.blind ? 12 : 0) +
      (k.raw ? 12 : 0) +
      (k.near ? 14 : 0) +
      (k.axe ? 12 : 0) +
      (k.hp > 0 && k.hp <= 20 ? 8 : 0) +
      (!k.hp ? 7 : 0) +
      (bomb ? 6 : 0) +
      (p.human ? 3 : 0);
  }
  at(p, t) {
    for (let i = this.frames.length - 1; i >= 0; i--) {
      const f = this.frames[i];
      if (f.t > t) continue;
      const j = f.who.indexOf(p);
      return j < 0 ? null : { f, k: j * N, n: f.n };
    }
    return null;
  }
  zoomed(p, t) {
    const a = this.at(p, t - 0.03);
    return a ? a.n[a.k + M + SET.indexOf('zoom')] > 0 : false;
  }
  // degrees the aim swung in the third of a second before the shot
  flick(p, t) {
    const s = Math.min(t, p.shotAt || t);
    if (t - s > 1.2) return 0;
    const end = this.at(p, s + 0.001);
    if (!end) return 0;
    const v = (a) => ray({ yaw: a.n[a.k + 12], pitch: a.n[a.k + 3] }),
      z = v(end);
    let far = 0;
    for (let b = 0.04; b <= 0.34; b += 0.03) {
      const a = this.at(p, s - b);
      if (!a || !a.n[a.k + M + S]) break;
      const u = v(a);
      far = Math.max(far, (Math.acos(Math.max(-1, Math.min(1, u[0] * z[0] + u[1] * z[1] + u[2] * z[2]))) * 180) / Math.PI);
    }
    return far;
  }
  title(run, one) {
    const n = run.length,
      k = run.reduce((a, o) => (o.score > a.score ? o : a)),
      H = k.head ? 'headshot' : 'kill';
    if (n >= 5) return 'All five';
    if (one > 1) return one > 2 ? `${['', '', '', 'Three', 'Four'][one] || one} with one blow` : 'Two with one blow';
    if (n > 1) return ['', '', 'Double kill', 'Triple kill', 'Four in a row'][n];
    if (k.blind) return `Blind ${H}`;
    if (k.flick > 32) return `${k.flick > 75 ? 'Wild flick' : 'Flick'} ${H}`;
    if (k.raw) return `No-scope ${H}`;
    if (k.air) return `Mid-air ${H}`;
    if (!k.hp) return 'From beyond the grave';
    if (k.how === 'baton') return 'Up close';
    if (k.near) return 'Up close';
    if (k.head && k.d > 22) return 'Long headshot';
    if (k.d > 34) return 'Long shot';
    if (k.hp <= 20) return `Saved by ${k.hp} health`;
    return k.head ? 'Headshot' : 'Clean kill';
  }
}

export class Show {
  // kind: 'death' or 'best'. room: seconds it may last
  constructor(kind, clip, run, g, world, title, room = 9) {
    this.kind = kind;
    this.run = run;
    this.title = title;
    this.world = world;
    this.F = clip.frames;
    this.E = clip.events;
    this.i = this.e = 0;
    this.age = 0;
    this.key = run[run.length - 1];
    const end = this.F[this.F.length - 1].t;
    let first = kind === 'death' ? 2.3 : 2,
      lead = 1.3,
      L;
    const slow = 0.3,
      held = 0.42;
    for (;;) {
      L = [];
      run.forEach((k, i) => {
        const a = Math.max(this.F[0].t, k.t - (i ? lead : first)),
          b = Math.min(end, k.t + (k === this.key ? 0.95 : 0.5)),
          o = L[L.length - 1];
        if (o && a <= o.b + 0.25) {
          o.b = Math.max(o.b, b);
          o.k = k;
        } else L.push({ a, b, k });
      });
      const long = L.reduce((s, q) => s + q.b - q.a, 0) + held / slow - held;
      if (long <= room || (run.length < 2 && first < 0.8)) break;
      if (first > 1.1) first -= 0.2;
      else if (lead > 0.8) lead -= 0.2;
      else if (run.length > 1) run = run.slice(1);
      else first -= 0.2;
    }
    this.parts = L;
    this.slow = [this.key.t - 0.2, this.key.t - 0.2 + held, slow];
    this.long = L.reduce((s, q) => s + q.b - q.a, 0) + held / slow - held;
    // the same match at another moment: all its rules, its own people
    const G = (this.g = Object.create(g));
    this.dolls = new Map();
    const doll = (p) => {
      const o = Object.create(p);
      Object.defineProperty(o, 'team', { value: p.team, writable: true });
      Object.defineProperty(o, 'real', { value: p });
      o.cmd = {};
      o.alive = false;
      o.deadAt = 0;
      o.brain = null;
      this.dolls.set(p, o);
      return o;
    };
    G.players = g.players.map(doll);
    for (const f of this.F) for (const p of f.who) if (!this.dolls.has(p)) doll(p);
    G.shots = [];
    G.thrown = [];
    G.drones = [];
    G.emit = () => {};
    this.part(0);
  }
  part(n) {
    const q = this.parts[n];
    if (!q) return false;
    this.n = n;
    this.time = q.a;
    while (this.i < this.F.length - 2 && this.F[this.i + 1].t <= q.a) this.i++;
    while (this.e < this.E.length && this.E[this.e].t <= q.a) this.e++;
    this.seek();
    this.look(q.k);
    this.air = null;
    this.sy = undefined;
    this.cutAt = this.age;
    return true;
  }
  of(p) {
    return this.dolls.get(p) || p;
  }
  // through the killer's eyes when they saw it happen, otherwise from beside the fallen
  look(k) {
    const f = this.F.reduce((a, b) => (Math.abs(b.t - k.t) < Math.abs(a.t - k.t) ? b : a)),
      spot = (p) => {
        const j = f.who.indexOf(p) * N;
        return j < 0 ? null : { x: f.n[j], y: f.n[j + 1], z: f.n[j + 2], yaw: f.n[j + 12], pitch: f.n[j + 3], alive: f.n[j + M + S] };
      },
      a = spot(k.p),
      b = spot(k.q);
    this.eyes = null;
    // a drone that was flown into someone is seen from its own camera
    if (k.how === 'mayfly' && this.F.some((o) => o.t > k.t - 0.12 && o.t <= k.t + 0.01 && o.drones.some((d) => d.on && d.by === k.p))) {
      this.eyes = this.of(k.p);
      return;
    }
    if (!b) {
      this.eyes = this.of(k.p);
      return;
    }
    const d = a ? Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) || 1 : 0,
      r = a && ray(a),
      sees =
        a &&
        (r[0] * (b.x - a.x) + r[1] * (b.y - a.y) + r[2] * (b.z - a.z)) / d > (GRENADE[k.how] ? 0.82 : 0.5) &&
        (!GRENADE[k.how] || this.world.clear(a.x, a.y + 1.6, a.z, b.x, b.y + 1.2, b.z));
    if (a?.alive && sees) {
      this.eyes = this.of(k.p);
      return;
    }
    let best = null,
      far = -1;
    const from = a ? Math.atan2(a.x - b.x, a.z - b.z) : 0;
    for (let i = 0; i < 12; i++) {
      const w = from + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.5236 + 0.6,
        dx = Math.sin(w),
        dz = Math.cos(w),
        l = Math.hypot(1, 0.32),
        h = this.world.ray(b.x, b.y + 1.25, b.z, dx / l, 0.32 / l, dz / l, 4.6),
        t = h ? h.t - 0.3 : 4.3;
      if (t > far + 0.15) {
        far = t;
        best = [b.x + (dx / l) * t, b.y + 1.25 + (0.32 / l) * t, b.z + (dz / l) * t];
      }
    }
    this.stand = best;
    this.seen = this.of(k.q);
  }
  // returns how much time passed in there; play gets everything that is heard and seen on the way
  step(dt, play) {
    this.age += dt;
    const [a, b, k] = this.slow,
      was = this.time;
    let left = dt,
      t = was;
    if (t < a) {
      const u = Math.min(left, a - t);
      t += u;
      left -= u;
    }
    if (left > 0 && t >= a && t < b) {
      const u = Math.min(left, (b - t) / k);
      t += u * k;
      left -= u;
    }
    if (left > 0) t += left;
    this.time = t;
    if (t >= this.parts[this.n].b) {
      if (!this.part(this.n + 1)) {
        this.over = true;
        this.time = this.parts[this.n].b;
        this.seek();
      }
      return dt;
    }
    while (this.i < this.F.length - 2 && this.F[this.i + 1].t <= t) this.i++;
    this.seek();
    while (this.e < this.E.length && this.E[this.e].t <= t) {
      const o = { ...this.E[this.e++].e };
      for (const n of ['p', 'q', 'by', 'assist']) if (this.dolls.has(o[n])) o[n] = this.dolls.get(o[n]);
      if (o.d) o.d = [...o.d];
      if (o.path) o.path = o.path.map((v) => [...v]);
      play(o);
    }
    return t - was;
  }
  seek() {
    const A = this.F[this.i],
      B = this.F[this.i + 1] || A,
      k = B.t > A.t ? Math.max(0, Math.min(1, (this.time - A.t) / (B.t - A.t))) : 0,
      G = this.g,
      a = A.n,
      b = B.n;
    G.time = this.time;
    for (const p of G.players)
      if (!A.who.includes(p.real)) {
        p.alive = false;
        p.deadAt = 0;
      }
    A.who.forEach((r, j) => {
      const p = this.dolls.get(r),
        q = B.who.indexOf(r) * N,
        c = j * N,
        o = A.o[j],
        far = q < 0 || Math.hypot(b[q] - a[c], b[q + 1] - a[c + 1], b[q + 2] - a[c + 2]) > 2.5,
        d = far ? c : q,
        m = far ? a : b;
      for (let f = 0; f < M - 1; f++) p[MIX[f]] = a[c + f] + (m[d + f] - a[c + f]) * k;
      p.yaw = turn(a[c + M - 1], m[d + M - 1], k);
      for (let f = 0; f < S; f++) p[SET[f]] = a[c + M + f];
      for (let f = 0; f < Y; f++) p[YES[f]] = !!a[c + M + S + f];
      p.prim = o.prim;
      p.side = o.side;
      p.nades = o.nades;
      p.use = o.use;
      p.jolt = o.jolt;
      p.fall = o.fall;
      p.poisonKind = o.poisonKind;
      p.mount = o.mount;
      p.stepped = 0;
    });
    const glide = (L, R, id) =>
      L.map((s) => {
        const n = R.find((o) => o[id] === s[id]);
        return n ? { ...s, x: s.x + (n.x - s.x) * k, y: s.y + (n.y - s.y) * k, z: s.z + (n.z - s.z) * k, dist: s.dist + (n.dist - s.dist) * k } : s;
      });
    G.shots = glide(A.shots, B.shots, 'id');
    G.thrown = glide(A.thrown, B.thrown, 'fid');
    G.clouds = A.clouds.filter((c) => c.t0 <= this.time + 0.02);
    G.items = A.items;
    G.traps = A.traps;
    G.drones = glide(A.drones, B.drones, 'id');
    for (const p of G.players) p.fly = G.drones.find((d) => d.on && d.by === p.real) || null;
    G.mounts = A.mounts;
    G.droppings = A.droppings;
    G.crates = A.crates;
    G.turrets = A.turrets;
    G.hz = A.hz;
    const r = (G.objective = { ...A.objective });
    if (r.by) r.by = this.of(r.by);
    if (r.defuser) r.defuser = this.of(r.defuser);
  }
}
