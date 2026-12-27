// One match with everyone in it, on a server (server/room.js) or in the browser of whoever made it (room.worker.js). It runs the real rules at 64 steps a second and tells the browsers what happened.
import { World } from '../sim/world.js';
import { FISH_ROOM, FISH_ACTIVE } from '../sim/herring.js';
import { Nav } from '../sim/nav.js';
import { Game, RULES, NAMES } from '../sim/game.js';
import { SKILL } from '../sim/bots.js';
import { spawns, useMap, buildMap } from '../sim/map.js';
import { slow, quick, own, shot, nade, drone, packEvent, unbits } from './wire.js';
import { hostDo } from './hostdo.js';
let post = () => {};
const TICK = 1 / 64,
  SIDE = 5,
  send = (to, o) => post({ to, s: typeof o === 'string' ? o : JSON.stringify(o) });

export const room = {
  name: '',
  map: 'planet',
  skill: 1,
  people: new Map(),
  host: 0,
  g: null,
  events: [],
  last: null,
  gone: [],
  gen: 0,
  SIDE,
  RULES,
  SKILL,
  // ---------------------------------------------------------------- the match
  open(map) {
    const old = this.g,
      sides = old?.sides.slice();
    this.map = map;
    this.gen++;
    useMap(map);
    const world = new World(buildMap()),
      nav = new Nav(world, [...spawns.atk, ...spawns.def]);
    const g = (this.g = new Game({ online: true, world, nav, skill: this.skill, side: sides?.[0] || 'atk' }));
    g.herringRoom = !!this.name?.startsWith(FISH_ROOM);
    this.last = { p: new Map(), w: {} };
    this.events = [];
    this.gone = [];
    g.on = (e) => {
      if (e.type !== 'reloaded') this.events.push(packEvent(e));
    };
    if (old)
      for (const p of old.players) {
        const c = this.of(p),
          q = g.join(p.name, p.squad, !!c);
        if (c) this.link(c, q);
      }
    for (const c of this.people.values()) {
      c.ready = false;
      this.tellRoom(c);
    }
    this.info();
  },
  of(p) {
    for (const c of this.people.values()) if (c.p === p) return c;
    return null;
  },
  link(c, p) {
    c.p = p;
    if (p) {
      p.inbox = c.box = { q: [], credit: 0.1, idle: 0, ack: 0 };
      p.ping = c.ping;
    }
  },
  count(team) {
    return this.g.players.filter((p) => p.team === team);
  },
  bots() {
    return this.g.players.filter((p) => p.brain || p.mind);
  },
  // ---------------------------------------------------------------- people
  sit(c, team) {
    const g = this.g;
    if (team === 'watch') {
      if (c.p) {
        g.leave(c.p);
        this.gone.push(c.p.id);
        c.p = null;
        this.tellRoom(c);
        this.settle();
      }
      return;
    }
    if (team === 'auto') {
      const h = (t) => this.count(t).filter((p) => !p.brain && p !== c.p).length,
        a = h('atk'),
        b = h('def'),
        full = (x, y) => this.count(x).length - this.count(y).length;
      team = a !== b ? (a < b ? 'atk' : 'def') : full('atk', 'def') <= 0 ? 'atk' : 'def';
    }
    if ((team !== 'atk' && team !== 'def') || c.p?.team === team) return;
    let L = this.count(team);
    if (L.length >= SIDE) {
      const b = L.find((p) => p.brain && !p.alive) || L.find((p) => p.brain);
      if (!b) {
        send(c.id, { k: 'no', why: 'That side is full' });
        return;
      }
      this.lose(b);
    } // a bot makes room
    const kept = c.p && { k: c.p.k, d: c.p.d, a: c.p.a, hs: c.p.hs, dealt: c.p.dealt, money: c.p.money };
    if (c.p) {
      g.leave(c.p);
      this.gone.push(c.p.id);
    }
    const p = g.join(c.name, g.squadOf(team), true);
    if (kept) Object.assign(p, kept);
    this.link(c, p);
    this.tellRoom(c);
    this.note(`${c.name} joins ${team === 'atk' ? 'the attackers' : 'the defenders'}`);
    this.settle();
  },
  lose(p) {
    this.g.leave(p);
    this.gone.push(p.id);
  },
  addBot(team) {
    const n = (t) => this.count(t).length;
    team ||= n('atk') <= n('def') ? 'atk' : 'def';
    if (n(team) >= SIDE) return null;
    const used = new Set(this.g.players.map((p) => p.name)),
      free = NAMES.filter((x) => !used.has(x));
    return this.g.join(free[Math.floor(Math.random() * free.length)] || 'Bot', this.g.squadOf(team), false);
  },
  // a match needs someone on both sides
  settle() {
    const g = this.g;
    if (g.phase !== 'warmup' && (!this.count('atk').length || !this.count('def').length)) {
      g.warmup();
      this.note('One side is empty. Back to the warm-up');
    }
    this.info();
  },
  start(n) {
    if (n) {
      RULES.half = n;
      RULES.win = n + 1;
    }
    this.g.startMatch();
    for (const c of this.people.values()) this.tellRoom(c);
    this.info();
  },
  warmup() {
    this.g.warmup();
    this.info();
  },
  out(c, lines, bad) {
    send(c.id, { k: 'out', lines: [].concat(lines), bad: !!bad });
  },
  note(t) {
    send(0, { k: 'note', t });
  },
  tellRoom(c) {
    const h = this.people.get(this.host);
    send(c.id, {
      k: 'room',
      name: this.g.herringRoom ? FISH_ACTIVE+this.name.slice(FISH_ROOM.length) : this.name,
      map: this.map,
      host: c.id === this.host,
      hostName: h?.name || '',
      you: c.p ? c.p.id : -1,
      half: RULES.half,
      gen: this.gen,
    });
  },
  kick(c, why) {
    post({ out: c.id, why });
  },
  info() {
    const h = this.people.get(this.host),
      g = this.g;
    post({
      info: {
        map: this.map,
        hostName: h?.name || '',
        play: [...this.people.values()].filter((c) => c.p).length,
        bots: this.bots().length,
        phase: g.phase === 'warmup' ? 'warmup' : 'match',
        half: RULES.half,
        score: g.score.join(' to '),
      },
    });
    if (h)
      send(h.id, {
        k: 'folk',
        me: h.id,
        skill: this.skill,
        map: this.map,
        L: [...this.people.values()].map((c) => ({ c: c.id, n: c.name, p: c.p ? c.p.id : -1 })),
      });
  },
  // ---------------------------------------------------------------- telling the browsers
  world() {
    const g = this.g,
      r = g.objective,
      id = (o) => (o.nid ||= ++this.nid || (this.nid = 1));
    return {
      ph: g.phase,
      pe: Math.round(g.phaseEnd * 1e3) / 1e3,
      la: g.liveAt,
      rd: g.round,
      sc: g.score,
      si: g.sides,
      st: g.streak,
      hi: g.history.map((h) => [h.squad, h.team, h.why]),
      wi: g.winner,
      ri: { ...r, by: r.by ? r.by.id : -1, defuser: r.defuser ? r.defuser.id : -1 },
      it: g.items.map((o) => [
        id(o),
        o.it.id,
        Math.round(o.x * 100) / 100,
        Math.round(o.y * 100) / 100,
        Math.round(o.z * 100) / 100,
        Math.round((o.yaw || 0) * 100) / 100,
      ]),
      dp: g.droppings.map((d) => ['x', 'y', 'z'].map((k) => Math.round(d[k] * 100) / 100)),
      ms: ['atk', 'def'].map((t) => g.mountSpots[t] && ['x', 'y', 'z'].map((k) => Math.round(g.mountSpots[t][k] * 100) / 100)),
      mt: g.mounts.map((m) => [m.team, Math.round(m.x * 100) / 100, Math.round(m.y * 100) / 100, Math.round(m.z * 100) / 100, Math.round(m.yaw * 100) / 100]),
      cl: g.clouds.map((c) => [id(c), c.kind, c.x, c.y, c.z, c.r, c.t0, c.t1, c.by.id]),
      tr: g.traps.map((o) => [id(o), o.x, o.y, o.z, o.nx, o.nz, o.len, o.at, o.team, o.by.id]),
      // what people built: only looked at again when something changed
      cr: g.crates.map((b) => [b.id, b.x0 + 0.5, Math.round(b.y0 * 1000) / 1000, b.z0 + 0.5]),
      tu: g.turrets.map((b) => [b.id, b.x, Math.round(b.y * 1000) / 1000, b.z, b.side, b.foe ? b.foe.id : -1]),
      sp: ['atk', 'def'].map((t) =>
        g.councils[t].recent(1.5).map((s) => [s.q.id, Math.round(s.x * 10) / 10, Math.round(s.z * 10) / 10, Math.round(s.t * 10) / 10]),
      ),
      hz: g.hazards?.pack(),
    };
  },
  tell() {
    const g = this.g,
      L = this.last,
      now = g.time,
      P = {},
      w = {};
    let np = 0,
      nw = 0;
    for (const p of g.players) {
      const s = slow(p, now);
      let was = L.p.get(p.id),
        d = null;
      if (!was) L.p.set(p.id, (was = {}));
      for (const k in s) {
        const v = s[k],
          j = typeof v === 'object' ? JSON.stringify(v) : v;
        if (was[k] !== j) {
          was[k] = j;
          (d ||= {})[k] = v;
        }
      }
      if (d) {
        P[p.id] = d;
        np++;
      }
    }
    const W = this.world();
    for (const k in W) {
      const j = JSON.stringify(W[k]);
      if (L.w[k] !== j) {
        L.w[k] = j;
        w[k] = W[k];
        nw++;
      }
    }
    for (const id of this.gone) L.p.delete(id);
    const base = {
        t: Math.round(now * 1e4) / 1e4,
        f: g.players.filter((p) => p.alive).map(quick),
        s: g.shots.map(shot),
        c: g.thrown.map(nade),
        d: g.drones.map(drone),
      },
      tail = {};
    if (np) tail.p = P;
    if (nw) tail.w = w;
    if (this.gone.length) tail.x = this.gone;
    if (this.events.length) tail.e = this.events;
    const part = JSON.stringify({ ...base, ...tail });
    let all = null;
    for (const c of this.people.values()) {
      if (!c.ready) continue;
      const b = c.p && (c.p.body || c.p),
        m = b ? `,"m":[${b.id},${c.box.ack},${JSON.stringify(own(b))}]` : '';
      if (c.fresh) {
        c.fresh = false;
        all ||= JSON.stringify({ full: 1, ...base, p: Object.fromEntries(g.players.map((p) => [p.id, slow(p, now)])), w: W });
        send(c.id, all.slice(0, -1) + m + '}');
      } else send(c.id, part.slice(0, -1) + m + '}');
    }
    this.events = [];
    this.gone = [];
  },
};

export function hear({ k, id, name, m }) {
  const c = room.people.get(id),
    g = room.g;
  if (k === 'in') {
    let n = name,
      i = 2;
    const used = new Set([...room.people.values()].map((q) => q.name.toLowerCase()));
    while (used.has(n.toLowerCase())) n = `${name.slice(0, 13)} ${i++}`;
    const q = { id, name: n, p: null, box: null, ready: false, ping: -1 };
    room.people.set(id, q);
    if (!room.people.has(room.host)) room.host = id;
    room.tellRoom(q);
    room.info();
    return;
  }
  if (!c) return;
  if (k === 'out') {
    room.people.delete(id);
    if (c.p) room.lose(c.p);
    if (room.host === id) {
      room.host = room.people.keys().next().value || 0;
      const h = room.people.get(room.host);
      for (const q of room.people.values()) room.tellRoom(q);
      if (h) room.note(`${h.name} runs the server now`);
    }
    if (room.people.size) room.note(`${c.name} has left`);
    room.settle();
    return;
  }
  const p = c.p,
    b = p && (p.body || p);
  switch (m.k) {
    case 'c':
      if (!p || !Array.isArray(m.c)) return;
      for (const [n, dt, f, s, u, yaw, pitch, rt] of m.c) {
        if (![n, dt, f, s, u, yaw, pitch, rt].every(Number.isFinite) || dt < 0 || dt > 0.06 || c.box.q.length > 90) continue;
        c.box.q.push(unbits(u, { n, dt, f, s, yaw, pitch, rt }));
      }
      return;
    case 'ready':
      c.ready = c.fresh = true;
      return;
    case 'team':
      room.sit(c, m.v);
      return;
    case 'do':
      if (c.id === room.host && typeof m.a === 'string') hostDo(room, c, m);
      return;
    case 'ping':
      send(id, { k: 'pong', t: m.t });
      if (Number.isFinite(m.p)) {
        c.ping = Math.max(0, Math.min(999, Math.round(m.p)));
        if (p) p.ping = c.ping;
      }
      return;
  }
  if (!b?.alive) {
    if (m.k === 'take' && p) {
      const q = g.byId(m.id);
      if (q) {
        g.possess(q, p);
      }
    }
    return;
  }
  if (b.charm && b.charm.h !== p) return; // someone else moves your hands right now
  if (m.k === 'sel' && [1, 2, 3, 4, 5, 6].includes(m.s)) g.select(b, m.s);
  else if (m.k === 'buy' && typeof m.id === 'string') {
    try {
      g.buy(b, m.id);
    } catch {
      /* no such thing */
    }
  } else if (m.k === 'grav') g.setGrav(b, m.v);
  else if (m.k === 'drop') g.dropHeld(b);
}

export function begin(tell, { name, map }) {
  post = tell;
  room.name = name;
  room.map = map;
  room.open(map);
  let last = performance.now(),
    debt = 0,
    n = 0,
    overAt = 0;
  setInterval(() => {
    const now = performance.now();
    debt = Math.min(0.25, debt + (now - last) / 1000);
    last = now;
    while (debt >= TICK) {
      debt -= TICK;
      const g = room.g,
        was = g.phase;
      try {
        g.step(TICK);
      } catch (e) {
        console.error('step', e);
        room.note('Something broke in the match. Back to the warm-up');
        g.warmup();
      }
      if (g.phase !== was && (g.phase === 'over' || was === 'over' || g.phase === 'end')) room.info();
      if (g.phase === 'over') {
        overAt += TICK;
        if (overAt > 14) {
          overAt = 0;
          room.warmup();
        }
      } else overAt = 0;
      if (++n % 2 === 0 || room.events.length) room.tell();
    }
  }, 4);
}
