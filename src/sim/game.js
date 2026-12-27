// Match rules: rounds, economy, combat, grenades and the bomb. No rendering in here.
import { World } from './world.js';
import { isStench, openTin, stepStench, stenchRadius } from './herring.js';
import { Nav } from './nav.js';
import { W, GEAR, GRENADES, THICK, VORTEX, FART, TRAP, MAYFLY, CANOPY, BARE, SHOVE_MAX, costOf, offer, damage, shieldOf, spreadOf } from './weapons.js';
import { gadgets } from './gadgets.js';
import { ANIMAL, GRAVITY, animals } from './animals.js';
import { GW, GH, facing, sites, spawns, buyZones, inRect, heightOf, zoneName, map } from './map.js';
import { Brain, Council } from './bots.js';

const G = 10, // half of what it was, so everyone jumps twice as high
  JUMP = 6.8,
  FRICTION = 5.4,
  STOP = 2.4,
  ACCEL = 9,
  AIR_ACCEL = 14,
  AIR_CAP = 0.8,
  TALL = 1.8,
  RIDING = 2.35, // how high the top of a rider is
  // holding back (S) in the air pushes you forward: metres a second each second, and the most it gives
  AIR_PUSH = 11,
  AIR_TOP = 11;
export const RULES = {
  half: 12,
  win: 13,
  freeze: 12,
  round: 115,
  fuse: 40,
  end: 10.5,
  plant: 3.2,
  defuse: 10,
  defuseKit: 5,
  defuseFast: 1,
  buyTime: 20,
  start: 800,
  max: 16000,
  otHalf: 3,
  otMoney: 10000,
  mountAt: 5, // seconds into the round
  mountSpeed: 1.5, // with a saddle
  mountBare: 1.1, // and without: then it also stops now and then
  mountEvery: 10,
  mountStop: 1.8,
  mountGuard: 25, // shield on top of the vest
  mountArmour: 100, // the same with horse armour from the shop
};
const LOSS = [1400, 1900, 2400, 2900, 3400];
export const NAMES = [
  'Alex',
  'Ash',
  'Bailey',
  'Blake',
  'Casey',
  'Charlie',
  'Drew',
  'Eden',
  'Finley',
  'Frankie',
  'Harper',
  'Jamie',
  'Jordan',
  'Kai',
  'Lee',
  'Max',
  'Morgan',
  'Quinn',
  'Riley',
  'Robin',
  'Sam',
  'Taylor',
];
// the attackers cut, the defenders lash
const BLADE = { atk: { id: 'knife' }, def: { id: 'baton' } };
export const other = (t) => (t === 'atk' ? 'def' : 'atk');

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// is it one to throw? The rest of slot 4 is put up or flown
const thrown = (id) => W[id].mode === 'grenade';
const dirOf = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];

// The width of a bouncer, as in CS2: about 21 cm across
const HEAD = 0.106;
// where a ray meets a capsule, or Infinity
function capsule(ox, oy, oz, dx, dy, dz, a, b, r) {
  const X = b[0] - a[0],
    Y = b[1] - a[1],
    Z = b[2] - a[2],
    x = ox - a[0],
    y = oy - a[1],
    z = oz - a[2],
    bb = X * X + Y * Y + Z * Z,
    bd = X * dx + Y * dy + Z * dz,
    bo = X * x + Y * y + Z * z,
    d = dx * x + dy * y + dz * z,
    oo = x * x + y * y + z * z,
    A = bb - bd * bd,
    B = bb * d - bo * bd,
    C = bb * oo - bo * bo - r * r * bb;
  if (A > 1e-9) {
    const D = B * B - A * C;
    if (D < 0) return Infinity;
    const t = (-B - Math.sqrt(D)) / A,
      u = bo + t * bd;
    if (u > 0 && u < bb) return t >= 0 ? t : Infinity;
  }
  let best = Infinity;
  for (const e of [a, b]) {
    const q = ox - e[0],
      w = oy - e[1],
      v = oz - e[2],
      m = q * dx + w * dy + v * dz,
      D = m * m - (q * q + w * w + v * v - r * r);
    if (D >= 0) {
      const t = -m - Math.sqrt(D);
      if (t >= 0 && t < best) best = t;
    }
  }
  return best;
}
export class Game {
  constructor({ seed = Date.now(), human = null, side = 'atk', skill = 1, world, nav, online = false, purse = RULES.start } = {}) {
    this.purse = purse; // money at the start and after changing sides
    this.rand = rng(seed);
    this.time = 0;
    this.on = null;
    this.world = world || new World();
    this.nav = nav || new Nav(this.world, [...spawns.atk, ...spawns.def]);
    this.skill = skill;
    map.setup?.(this); // a map may bring rules of its own
    this.sides = [side, other(side)]; // squad 0 is yours
    this.score = [0, 0];
    this.streak = [0, 0];
    this.round = 0;
    this.history = [];
    this.players = [];
    this.insects = [];
    this.shots = [];
    this.items = [];
    this.thrown = [];
    this.clouds = [];
    this.traps = [];
    this.droppings = []; // what the horses leave behind
    this.mountSpots = {}; // where they appear this round
    this.mounts = []; // the ones nobody rides. A rider has the mount's team in p.mount
    this.clearBuilt();
    this.events = [];
    this.drones = [];
    const names = NAMES.slice().sort(() => this.rand() - 0.5);
    this.online = online;
    this.trail = [];
    this.nextId = 0; // online: people and bots come and go
    if (!online)
      for (let i = 0; i < 10; i++) {
        const isMe = i === 0 && human;
        this.enlist(isMe ? human : names[i], i < 5 ? 0 : 1, !!isMe);
      }
    this.me = this.home = human ? this.players[0] : null; // me: the body you steer, home: your own
    for (const p of this.players) {
      this.strip(p);
      if (!p.human) p.brain = new Brain(this, p);
    }
    this.councils = { atk: new Council(this, 'atk'), def: new Council(this, 'def') };
    if (online) this.warmup();
    else this.nextRound();
  }
  enlist(name, squad, human, id = this.nextId++) {
    const p = {
      id,
      name,
      squad,
      human,
      cmd: {},
      r: 0.4,
      h: 1.8,
      crouch: 0,
      k: 0,
      d: 0,
      a: 0,
      hs: 0,
      dealt: 0,
      money: this.purse,
      alive: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      pitch: 0,
      get team() {
        return this._g.sides[this.squad];
      },
      // whose side they fight for right now: the other one while someone controls their mind
      get army() {
        return this.charm ? other(this.team) : this.team;
      },
      _g: this,
      skillOff: this.rand() - 0.5,
    };
    this.players.push(p);
    return p;
  }
  byId(id) {
    return this.players.find((p) => p.id === +id);
  }

  // ---------------------------------------------------------------- people coming and going
  // someone new walks in at once while nobody is fighting for the round, and otherwise waits for the next one
  join(name, squad, human) {
    const p = this.enlist(name, squad, human);
    this.strip(p);
    this.put(p, null);
    p.alive = false;
    p.deadAt = 0;
    if (this.phase === 'warmup') p.money = RULES.max;
    else {
      const m = this.players.filter((q) => q !== p && q.squad === squad);
      p.money = m.length ? Math.max(this.purse, Math.round(m.reduce((a, q) => a + q.money, 0) / m.length / 50) * 50) : this.purse;
    }
    if (!human) {
      p.brain = new Brain(this, p);
      this.councils[p.team].brief(p);
    }
    if (this.phase === 'warmup' || this.phase === 'freeze') this.enter(p);
    return p;
  }
  leave(p) {
    if (p.bomb) this.dropBomb(p);
    if (p.alive) this.getOff(p);
    while (p.body) this.release(p.body);
    for (const q of this.players) if (q.charm?.by === p) this.uncharm(q);
    for (const t of this.turrets.filter((t) => t.by === p)) this.wreck(t);
    if (p.fast && p.alive) this.drop(p, { id: 'fastkit' }, false);
    this.release(p);
    p.alive = false;
    p.hp = 0;
    p.use = null;
    this.players = this.players.filter((q) => q !== p);
    this.traps = this.traps.filter((o) => o.by !== p);
    this.drones = this.drones.filter((o) => o.by !== p);
    if (this.objective.defuser === p) this.objective.defuser = null;
    for (const t in this.councils) {
      const c = this.councils[t];
      c.spots.delete(p.id);
      if (c.fetch === p) c.fetch = null;
      if (c.defuser === p) c.defuser = null;
    }
  }
  // put one player on a free starting place, ready to fight
  enter(p) {
    const busy = this.players.filter((q) => q.alive && q !== p),
      L = spawns[p.team].slice().sort(() => this.rand() - 0.5),
      free = L.find(([x, z]) => !busy.some((q) => Math.hypot(q.x - x, q.z - z) < 1.2)) || L[0];
    this.put(p, free);
    if (this.phase === 'warmup') {
      p.money = RULES.max;
      p.armor = 100;
      p.helm = true;
      if (!p.side) p.side = { id: 'pistol', mag: W.pistol.mag, res: W.pistol.res };
    }
    if (p.brain) {
      p.brain.newRound();
      this.councils[p.team].brief(p);
    }
    if (p.team === 'atk' && this.phase === 'freeze' && !this.players.some((q) => q.bomb) && this.objective.state === 'none') {
      p.bomb = true;
      this.objective = { state: 'carried', by: p };
    }
    this.emit('spawn', { p });
  }
  warmup() {
    for (const p of this.players) this.release(p);
    this.me = this.home;
    this.phase = 'warmup';
    this.phaseEnd = 1e9;
    this.liveAt = this.time;
    this.round = 0;
    this.winner = null;
    this.score = [0, 0];
    this.streak = [0, 0];
    this.history = [];
    this.insects = [];
    this.shots = [];
    this.items = [];
    this.thrown = [];
    this.clouds = [];
    this.traps = [];
    this.drones = [];
    this.mounts = [];
    this.mountSpots = {};
    this.droppings = [];
    this.mountsOut = true; // only in real rounds
    this.clearBuilt();
    this.objective = { state: 'none' };
    for (const t in this.councils) {
      this.councils[t].newRound();
      this.councils[t].go = true;
    }
    for (const p of this.players) {
      p.k = p.d = p.a = p.hs = p.dealt = 0;
      p.alive = false;
      p.bomb = false;
    }
    for (const p of this.players) this.enter(p);
    this.emit('warmup');
  }
  startMatch() {
    this.score = [0, 0];
    this.streak = [0, 0];
    this.history = [];
    for (const p of this.players) {
      p.k = p.d = p.a = p.hs = p.dealt = 0;
      p.money = this.purse;
      p.alive = false;
      p.bomb = false;
      this.strip(p);
    }
    this.emit('match', { n: RULES.half });
    this.nextRound();
  }
  // the fallen may step into a living ally: the bot's mind waits outside until that body dies or the round ends
  canTake(p, h = this.home) {
    return !!(h && !(h.body || h).alive && p?.alive && p.brain && p.squad === h.squad && (this.phase === 'live' || this.phase === 'planted'));
  }
  possess(p, h = this.home) {
    if (!this.canTake(p, h)) return false;
    p.mind = p.brain;
    p.brain = null;
    p.driver = h;
    h.body = p;
    p.inbox = h.inbox;
    p.human = true;
    p.cmd = {};
    p.wasFire = p.wasAlt = true;
    p.useLatch = true;
    p.noDraw = true;
    if (h === this.home) this.me = p;
    this.emit('take', { p, h });
    return true;
  }
  release(p) {
    p.fpv = null;
    this.uncharm(p);
    if (!p.driver) return;
    if (p.alive) this.getOff(p); // bots do not ride
    p.driver.body = null;
    p.inbox = null;
    p.brain = p.mind;
    p.mind = p.driver = null;
    p.human = false;
    p.cmd = {};
    // a bot has no use for what only people can handle
    if (p.prim && W[p.prim.id].people) p.prim = null;
  }
  credit(p) {
    return p.driver || p;
  }
  emit(type, data = {}) {
    data.type = type;
    if (this.on) this.on(data);
  }
  say(p, text) {
    this.emit('say', { p, text });
  }

  strip(p) {
    p.prim = null;
    p.side = { id: 'pistol', mag: W.pistol.mag, res: W.pistol.res };
    p.nades = [];
    p.armor = 0;
    p.helm = false;
    p.kit = false;
    p.saddle = false;
    p.barding = false;
    p.fast = false;
    p.crates = 0;
    p.turrets = 0;
    p.mount = null;
    p.beast = 0;
    p.anti = false;
    p.grav = GRAVITY.high;
  }
  floor(x, z) {
    const h = this.world.ray(x, 2.4, z, 0, -1, 0, 6);
    return h ? 2.41 - h.t : 0.01;
  }
  squadOf(team) {
    return this.sides[0] === team ? 0 : 1;
  }
  alive(team) {
    let n = 0;
    for (const p of this.players) if (p.alive && p.team === team) n++;
    return n;
  }

  nextRound() {
    for (const p of this.players) this.release(p);
    this.me = this.home;
    const R = RULES,
      played = this.score[0] + this.score[1];
    const reg = R.half * 2;
    let swap = false,
      wipe = 0;
    if (played === R.half) {
      swap = true;
      wipe = this.purse;
    } else if (played >= reg && (played - reg) % R.otHalf === 0) {
      swap = (played - reg) % (R.otHalf * 2) !== 0;
      wipe = Math.max(R.otMoney, this.purse);
    }
    if (swap) this.sides.reverse();
    if (wipe) {
      this.streak = [0, 0];
      for (const p of this.players) {
        p.money = wipe;
        p.alive = false;
        this.strip(p);
      }
    }
    this.swapped = swap;
    this.round = played + 1;
    this.phase = 'freeze';
    this.phaseEnd = this.time + R.freeze;
    this.liveAt = 0;
    this.insects.length = 0;
    this.shots.length = this.items.length = this.thrown.length = this.clouds.length = this.traps.length = this.drones.length = 0;
    this.homecoming();
    this.mounts = [];
    this.droppings = [];
    this.mountSpots = { atk: this.pickSpot('atk'), def: this.pickSpot('def') };
    this.mountsOut = false;
    this.clearBuilt();
    this.winner = null;
    const slot = { atk: 0, def: 0 };
    for (const t of ['atk', 'def']) spawns[t].sort(() => this.rand() - 0.5);
    for (const p of this.players) {
      if (!p.alive) this.strip(p);
      const L = spawns[p.team];
      this.put(p, L[slot[p.team]++ % L.length]);
    }
    const atk = this.players.filter((p) => p.team === 'atk'),
      c = atk[Math.floor(this.rand() * atk.length)];
    if (c) c.bomb = true;
    this.objective = c ? { state: 'carried', by: c } : { state: 'none' };
    for (const p of this.players) if (p.brain) p.brain.newRound();
    for (const t in this.councils) this.councils[t].newRound();
    this.emit('round', { n: this.round, swap });
  }

  put(p, at) {
    const [x, z] = at || [p.x, p.z];
    Object.assign(p, {
      alive: true,
      hp: 100,
      x,
      y: at ? this.floor(x, z) : p.y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      ground: true,
      h: 1.8,
      crouch: 0,
      yaw: facing[p.team],
      pitch: 0,
      punchP: 0,
      punchY: 0,
      heat: 0,
      draw: 0,
      zoom: 0,
      next: 0,
      reloadEnd: 0,
      stepAcc: 0,
      blindUntil: 0,
      blindStart: 0,
      slowUntil: 0,
      poisonAt: -9,
      stenchAt: -9,
      use: null,
      fly: null,
      bomb: false,
      fpv: null,
      still: null,
      hurt: {},
      last: 2,
      nadeI: 0,
      wasFire: false,
      wasAlt: false,
      grab: false,
      pull: 1,
      shotAt: -9,
      deadAt: 0,
      fall: null,
      jolt: null,
      stepped: 0,
      wasJump: false,
      swing: null,
      drawAt: 0,
      killsRound: 0,
      mount: ANIMAL[p.mount] ? p.mount : null, // an animal you bought stays
      stopAt: 0,
      dropped: false,
      guard: 0,
      worn: 0,
      buildI: 0,
      safe: null,
    });
    for (const it of [p.prim, p.side])
      if (it && !W[it.id].bill) {
        it.mag = W[it.id].mag;
        it.res = W[it.id].res;
      }
    p.cur = p.prim ? 1 : 2;
  }

  held(p) {
    if (p.fly) return { id: 'pad' };
    if (p.cur === 6) {
      const L = this.stock(p);
      return L.length ? { id: L[(p.buildI || 0) % L.length] } : null;
    }
    return p.cur === 1
      ? p.prim
      : p.cur === 2
        ? p.side
        : p.cur === 3
          ? BLADE[p.team]
          : p.cur === 4
            ? p.nades[p.nadeI % p.nades.length]
              ? { id: p.nades[p.nadeI % p.nades.length] }
              : null
            : p.bomb
              ? { id: 'bomb' }
              : null;
  }
  has(p, s) {
    return s === 1 ? !!p.prim : s === 2 ? !!p.side : s === 3 ? true : s === 4 ? p.nades.length > 0 : s === 6 ? this.stock(p).length > 0 : p.bomb;
  }
  select(p, s) {
    if (!p.alive || p.use || p.fly || p.fpv) return;
    if (s === p.cur) {
      if (s === 4 && p.nades.length > 1) {
        // on to the next kind, past the rest of the same
        const n = p.nades.length,
          i = p.nadeI % n;
        let k = 1;
        while (k < n && p.nades[(i + k) % n] === p.nades[i]) k++;
        if (k === n) return;
        p.nadeI = (i + k) % n;
        this.deploy(p);
      }
      if (s === 6 && this.stock(p).length > 1) {
        p.buildI = ((p.buildI || 0) + 1) % 2;
        this.deploy(p);
      }
      return;
    }
    if (!this.has(p, s)) return;
    p.last = p.cur;
    p.cur = s;
    this.deploy(p);
  }
  deploy(p) {
    p.swing = null;
    p.reloadEnd = 0;
    p.draw = 0;
    p.grab = false;
    p.zoom = 0;
    p.heat = 0;
    p.next = this.time + (p.cur === 1 ? 0.55 : 0.38);
    p.drawAt = this.time;
    this.emit('deploy', { p });
  }
  best(p) {
    p.cur = p.prim ? 1 : p.side ? 2 : 3;
    this.deploy(p);
  }

  canBuy(p) {
    if (!p.alive || p.driver || p.fly) return false;
    if (this.phase === 'warmup') return true;
    if (this.phase !== 'freeze' && !(this.phase === 'live' && this.time < this.liveAt + RULES.buyTime)) return false;
    return inRect(buyZones[p.team], p.x, p.z);
  }
  whyNot(p, id) {
    if (p.fpv) return 'Flying the drone';
    if ((id === 'fpv' || id === 'swarmbug') && (this.online || p.brain)) return 'Local players only';
    const w = W[id],
      g = GEAR[id],
      t = (w || g).team;
    if (t && t !== p.team) return t === 'atk' ? 'Attackers only' : 'Defenders only';
    if (id === 'vest' && p.armor >= 100) return 'Already have it';
    if (id === 'helm' && p.armor >= 100 && p.helm) return 'Already have it';
    if (id === 'kit' && (p.kit || p.fast)) return 'Already have it';
    if (id === 'fastkit' && p.fast) return 'Already have it';
    if ((id === 'saddle' || id === 'barding') && p[id]) return 'Already have it';
    if (id === 'antigrav' && p.anti) return 'Already have it';
    if (ANIMAL[id] && p.mount === id && p.beast >= (ANIMAL[id].hp || 0)) return 'Already have it';
    if (w && w.slot === 4) {
      if (w.mode === 'grenade' && p.nades.filter(thrown).length >= 4) return 'No room for more';
      if (p.nades.filter((q) => q === id).length >= w.max) return 'Carrying the most you can';
    }
    if (w && !w.cost) return 'Not for sale';
    if (w && w.slot === 1 && (p.prim?.id === id ? !w.twin : p.prim && p.prim.id === w.twin)) return 'Already have it';
    if (w && w.slot === 2 && p.side?.id === id) return 'Already have it';
    if (p.money < costOf(id, p)) return 'Not enough money';
    return null;
  }
  buy(p, id) {
    if (!this.canBuy(p) || this.whyNot(p, id)) return false;
    p.money -= costOf(id, p);
    const w = W[id];
    if (!w) {
      if (id === 'kit') p.kit = true;
      else if (id === 'fastkit') p.fast = true;
      else if (id === 'saddle') p.saddle = true;
      else if (id === 'antigrav') p.anti = true;
      else if (ANIMAL[id]) this.adopt(p, id);
      else if (id === 'barding') {
        p.barding = true;
        if (p.mount && !ANIMAL[p.mount]) p.guard = this.guardOf(p);
      } else {
        p.armor = 100;
        if (id === 'helm') p.helm = true;
      }
    } else if (w.slot === 4) {
      const n = Math.min(w.pack || 1, w.max - p.nades.filter((q) => q === id).length);
      for (let i = 0; i < n; i++) p.nades.push(id);
    } else if (w.mode === 'build') p[id === 'crate' ? 'crates' : 'turrets']++;
    else {
      const key = w.slot === 1 ? 'prim' : 'side',
        both = offer(id, p);
      // the second one joins the first, which keeps the rounds it had
      if (both !== id) p[key] = { id: both, mag: p[key].mag + w.mag, res: p[key].res + w.res };
      else if (p[key] && (key === 'prim' || p[key].id !== 'pistol')) this.drop(p, p[key]);
      if (both === id) p[key] = { id, mag: w.mag, res: w.res };
      p.cur = w.slot;
      this.deploy(p);
    }
    this.emit('buy', { p, id });
    return true;
  }
  drop(p, it, throwIt = true) {
    const d = dirOf(p.yaw, 0.25),
      s = throwIt ? 4.5 : 1;
    this.items.push({ it, x: p.x, y: p.y + 1, z: p.z, vx: d[0] * s, vy: 2, vz: d[2] * s, rest: false, at: this.time, by: p, yaw: p.yaw });
  }
  dropHeld(p) {
    if (p.fpv) return;
    if (p.cur === 1 && p.prim) {
      this.drop(p, p.prim);
      p.prim = null;
      this.best(p);
    } else if (p.cur === 2 && p.side) {
      this.drop(p, p.side);
      p.side = null;
      this.best(p);
    } else if (p.cur === 5 && p.bomb) {
      this.dropBomb(p);
      this.best(p);
    }
  }
  dropBomb(p) {
    p.bomb = false;
    this.objective = { state: 'dropped' };
    this.drop(p, { id: 'bomb' });
    this.emit('bombDrop', { p });
  }

  // ---------------------------------------------------------------- step
  step(dt) {
    this.time += dt;
    const t = this.time;
    if (this.phase === 'over') {
      for (const p of this.players) if (p.inbox) p.inbox.q.length = 0;
      return;
    }
    for (const k in this.councils) this.councils[k].think(dt);
    for (const p of this.players) if (p.alive && p.brain) p.brain.think(dt);
    this.separate(dt);
    for (const p of this.players) if (p.brain && p.still && t > p.still.next - 0.8) p.brain.fidget();
    for (const p of this.players)
      if (p.inbox) this.stepRemote(p, dt);
      else if (p.alive) this.stepPlayer(p, p.cmd, dt);
    this.stepStill();
    this.stepShots(dt);
    this.stepInsects(dt);
    this.stepThrown(dt);
    this.stepClouds(dt);
    this.stepTraps();
    this.stepDrones(dt);
    this.stepItems(dt);
    this.stepMounts();
    this.stepTurrets();
    this.stepObjective(dt);
    this.stepCharms();
    this.stepStorm();
    this.stepPhase(t);
    if (this.online) {
      this.trail.push({ t, L: this.players.filter((p) => p.alive).map((p) => [p, p.x, p.y, p.z, p.h, p.yaw, p.pitch, p.crouch, p.vx, p.vz]) });
      if (this.trail.length > 26) this.trail.shift();
    }
  }
  // someone on another machine: every bit of time they lived through arrives with the keys they held.
  // Each piece is played once, exactly as they already saw it on their own screen.
  stepRemote(p, dt) {
    const b = p.inbox;
    if ((p.body || p) !== p) {
      // steering someone else right now: the body stands there and waits
      if (p.alive) this.stepPlayer(p, {}, dt);
      return;
    }
    b.credit = Math.min(0.3, b.credit + dt * 1.03);
    let ran = false;
    if (b.q.length > 60) b.q.splice(0, b.q.length - 60);
    while (b.q.length && b.credit >= b.q[0].dt - 1e-4) {
      const c = b.q.shift();
      b.credit -= c.dt;
      b.ack = c.n;
      ran = true;
      if (!p.alive) continue;
      p.lag = Math.max(0, Math.min(0.3, this.time - c.rt));
      if (c.fire || c.alt || p.swing || p.draw || p.fly) this.rewind(p.lag, p, () => this.stepPlayer(p, c, c.dt));
      else this.stepPlayer(p, c, c.dt);
    }
    b.idle = ran ? 0 : b.idle + dt;
    if (b.idle > 0.25 && p.alive) this.stepPlayer(p, p.grab ? { fire: p.wasFire, alt: p.wasAlt } : {}, dt); // a hiccup must not throw what they still hold
  }
  // run something with the foes of p where p saw them, a moment ago.
  // Speeds go back as a difference, so a push from a hit stays
  rewind(lag, p, f) {
    const T = this.trail;
    if (!(lag > 0.004) || T.length < 2) return f();
    const at = this.time - lag;
    let i = T.length - 1;
    while (i > 0 && T[i].t > at) i--;
    const a = T[i],
      b = T[Math.min(i + 1, T.length - 1)],
      k = b.t > a.t ? Math.max(0, Math.min(1, (at - a.t) / (b.t - a.t))) : 0,
      was = [];
    for (const [q, x, y, z, h, yaw, pitch, crouch, vx, vz] of a.L) {
      if (!q.alive || q.army === p.army || Math.hypot(q.x - x, q.y - y, q.z - z) > 4) continue;
      const n = b.L.find((e) => e[0] === q) || [q, x, y, z, h, yaw, pitch, crouch, vx, vz];
      was.push([q, q.x, q.y, q.z, q.h, q.yaw, q.pitch, q.crouch, q.vx - n[8], q.vz - n[9]]);
      q.x = x + (n[1] - x) * k;
      q.y = y + (n[2] - y) * k;
      q.z = z + (n[3] - z) * k;
      q.h = h + (n[4] - h) * k;
      q.yaw = n[5];
      q.pitch = n[6];
      q.crouch = n[7];
      q.vx = n[8];
      q.vz = n[9];
    }
    try {
      f();
    } finally {
      for (const [q, x, y, z, h, yaw, pitch, crouch, vx, vz] of was) Object.assign(q, { x, y, z, h, yaw, pitch, crouch, vx: q.vx + vx, vz: q.vz + vz });
    }
  }
  stepPhase(t) {
    if (this.phase === 'warmup') {
      for (const p of this.players) if (!p.alive && t - p.deadAt > 2.5) this.enter(p);
      if (this.items.length > 24) this.items.splice(0, this.items.length - 24);
      return;
    }
    if (this.phase === 'freeze' && t >= this.phaseEnd) {
      this.phase = 'live';
      this.liveAt = t;
      this.phaseEnd = t + RULES.round;
      this.emit('live');
    } else if (this.phase === 'live' || this.phase === 'planted') {
      const c = this.alive('atk'),
        v = this.alive('def');
      if (!v) this.finish('atk', 'eliminated');
      else if (!c && this.phase === 'live') this.finish('def', 'eliminated');
      else if (this.phase === 'live' && t >= this.phaseEnd) this.finish('def', 'time');
    } else if (this.phase === 'end' && t >= this.phaseEnd) {
      const [a, b] = this.score,
        reg = RULES.half * 2,
        hi = Math.max(a, b),
        lo = Math.min(a, b);
      let done = false;
      if (a + b <= reg) done = hi >= RULES.win;
      else {
        const n = Math.floor((a + b - reg - 1) / (RULES.otHalf * 2));
        done = hi >= RULES.half + n * RULES.otHalf + RULES.otHalf + 1;
      }
      if (done) {
        this.phase = 'over';
        this.emit('over', { won: a > b ? 0 : 1 });
      } else this.nextRound();
    }
  }
  finish(team, why) {
    if (this.phase === 'end') return;
    const w = this.squadOf(team),
      l = 1 - w;
    this.phase = 'end';
    this.endAt = this.time;
    this.phaseEnd = this.time + RULES.end;
    this.winner = team;
    this.why = why;
    this.score[w]++;
    this.history.push({ squad: w, team, why });
    const planted = this.objective.state === 'planted' || this.objective.state === 'done' || this.objective.state === 'defused';
    const loss = LOSS[Math.min(4, this.streak[l])];
    this.streak[l] = Math.min(4, this.streak[l] + 1);
    this.streak[w] = Math.max(0, this.streak[w] - 1);
    for (const p of this.players) {
      if (p.squad === w) this.pay(p, why === 'exploded' || why === 'defused' ? 3500 : 3250);
      else if (why === 'time' && p.team === 'atk' && p.alive)
        continue; // no pay for hiding from the clock
      else this.pay(p, loss + (planted && p.team === 'atk' ? 800 : 0));
    }
    let mvp = null;
    for (const p of this.players) if (p.squad === w && (!mvp || p.killsRound > mvp.killsRound)) mvp = p;
    this.mvp = why === 'exploded' ? this.objective.by : why === 'defused' ? this.objective.defuser : mvp;
    this.emit('end', { team, why, mvp: this.mvp });
  }
  pay(p, n) {
    p.money = Math.min(RULES.max, p.money + n);
  }

  separate(dt) {
    const P = this.players;
    for (let i = 0; i < P.length; i++)
      for (let j = i + 1; j < P.length; j++) {
        const a = P[i],
          b = P[j];
        if (!a.alive || !b.alive || Math.abs(a.y - b.y) > 1.5) continue;
        const dx = b.x - a.x,
          dz = b.z - a.z,
          d = Math.hypot(dx, dz);
        if (d > 0.8) continue;
        const k = (0.8 - d) * 26 * dt,
          nx = d > 0.01 ? dx / d : 1,
          nz = d > 0.01 ? dz / d : 0;
        a.vx -= nx * k;
        a.vz -= nz * k;
        b.vx += nx * k;
        b.vz += nz * k;
      }
  }

  // ---------------------------------------------------------------- standing still
  // Two seconds in one place cost 10 health, and every second after that 10 more. Not while the game itself keeps you there:
  // planting, defusing, flying a drone, steering someone else, or on a horse that has stopped
  stepStill() {
    const t = this.time,
      on = this.phase === 'live' || this.phase === 'planted';
    for (const p of this.players) {
      if (!on || !p.alive || p.fpv || p.fly || p.use || this.players.some((o) => o.charm?.by === p) || this.halted(p)) {
        p.still = null;
        continue;
      }
      const a = p.still;
      if (!a || Math.abs(p.x - a.x) > 0.001 || Math.abs(p.y - a.y) > 0.001 || Math.abs(p.z - a.z) > 0.001) p.still = { x: p.x, y: p.y, z: p.z, next: t + 2 };
      else if (t > a.next + 1e-9) {
        a.next += 1;
        this.hurt(p, null, 10, 'idle');
      }
    }
  }
  // ---------------------------------------------------------------- one player
  flyFpv(p, c, dt) {
    const d = p.fpv,
      w = W.fpv;
    const click = c.fire && !p.wasFire;
    p.wasFire = !!c.fire;
    if (!p.alive || !['live', 'planted', 'warmup'].includes(this.phase)) {
      p.fpv = null;
      return;
    }
    const f = c.f || 0,
      s = c.s || 0;
    const forward = dirOf(c.yaw, c.pitch),
      right = dirOf(c.yaw - Math.PI / 2, 0);
    const step = (10 * dt) / Math.max(1, Math.hypot(f, s));
    for (const [i, k] of ['x', 'y', 'z'].entries()) {
      const delta = (forward[i] * f + right[i] * s) * step;
      if (!delta) continue;
      const end = { ...d, [k]: d[k] + delta + Math.sign(delta) * 0.18 };
      if (end.y > 0.15 && end.y < 18 && this.world.clear(d.x, d.y, d.z, end.x, end.y, end.z)) d[k] += delta;
    }
    if (!click) return;
    p.fpv = null;
    this.emit('orbBurst', { x: d.x, y: d.y, z: d.z, w, d: forward });
    this.noise(d, 40, 'shot', p.army);
    this.batterNear(d.x, d.y, d.z, w.blast, w.dmg, p);
    for (const q of this.players) {
      if (!q.alive || q.army === p.army) continue;
      const y = q.y + q.h / 2;
      if (Math.hypot(q.x - d.x, y - d.y, q.z - d.z) <= w.blast && this.world.clear(d.x, d.y, d.z, q.x, y, q.z)) this.hurt(q, p, w.dmg, 'fpv');
    }
    this.best(p);
  }
  stepPlayer(p, c, dt) {
    if (p.fpv) {
      this.walk(p, { f: 0, s: 0, yaw: p.yaw, pitch: p.pitch }, dt);
      this.flyFpv(p, c, dt);
      return;
    }
    if (p.fly) return this.pilot(p, c, dt);
    this.carry(p, c, dt);
    if (c.fly)
      p.wasFire = p.wasAlt = true; // still holding the keys that flew it
    else if (p.alive) this.act(p, c, dt);
  }
  // Moves what the keys move: your feet, or the drone while you fly one. True when the drone hits something hard.
  // c.fly: these keys were meant for a drone, which may be gone by now
  carry(p, c, dt) {
    const d = p.fly;
    this.walk(p, d ? { duck: d.duck } : c.fly ? {} : c, dt);
    return !!d && this.steerDrone(d, c, dt);
  }
  walk(p, c, dt) {
    const t = this.time,
      frozen = this.phase === 'freeze';
    if (c.yaw !== undefined) {
      p.yaw = c.yaw;
      p.pitch = Math.max(-1.54, Math.min(1.54, c.pitch));
    }
    const it = this.held(p),
      w = it ? W[it.id] : W.knife;
    // crouch
    const beast = ANIMAL[p.mount],
      ox = p.x,
      oz = p.z;
    let air = this.flying(p);
    const wantC = (!!c.duck && !air) || (p.use && p.use.kind === 'plant');
    const nc = Math.max(0, Math.min(1, p.crouch + (wantC ? 1 : -1) * dt * 7));
    const tall = beast ? beast.tall : p.mount ? RIDING : TALL,
      nh = Math.max(p.h - dt * 4, Math.min(p.h + dt * 4, tall - 0.55 * nc)); // getting on and off takes a moment
    if (nh <= p.h || !this.world.body(p, p.x, p.y + 0.005, p.z, nh)) {
      p.crouch = nc;
      p.h = nh;
    } else p.crouch = Math.max(0, Math.min(1, (tall - p.h) / 0.55));

    // movement
    let f = c.f || 0,
      s = c.s || 0;
    const l = Math.hypot(f, s);
    if (l > 1) {
      f /= l;
      s /= l;
    }
    const halt = this.halted(p);
    if (frozen || p.use || halt) {
      f = s = 0;
    }
    let max = w.move * (p.zoom ? 0.55 : 1) * (p.draw > 0.1 && w.mode === 'bow' ? 0.72 : 1);
    if (beast) max *= beast.speed;
    else if (p.mount) max *= p.saddle ? RULES.mountSpeed : RULES.mountBare;
    if (c.walk && p.crouch < 0.5) max *= 0.5;
    max *= 1 - 0.66 * p.crouch;
    if (t < p.slowUntil) max *= 0.8;
    const thick = this.inSlowField(p.x, p.y + 0.9, p.z);
    if (thick) max *= THICK.walk;
    const sy = Math.sin(p.yaw),
      cy = Math.cos(p.yaw);
    // air accelerate: jump and hold back, and you shoot forward
    if (f < 0 && !p.ground && !p.brain && !p.rung && !air) {
      const v = -sy * p.vx - cy * p.vz,
        a = Math.max(0, Math.min(AIR_TOP - v, AIR_PUSH * -f * dt));
      p.vx -= sy * a;
      p.vz -= cy * a;
      f = 0;
    }
    let wx = -sy * f + cy * s,
      wz = -cy * f - sy * s;
    const wl = Math.hypot(wx, wz),
      wish = Math.min(1, wl) * max;
    if (wl > 0) {
      wx /= wl;
      wz /= wl;
    }
    const jump = c.jump && !frozen && !p.use && !halt;
    if (!frozen && this.climb(p, c, wx, wz, wl, jump, dt)) return;
    if (jump && p.ground && !p.wasJump) {
      p.vy = JUMP;
      p.ground = false;
      this.emit('jump', { p });
    }
    p.wasJump = !!c.jump && !c.jumpBuffer;
    air = this.flying(p);
    if (p.ground || air) {
      const sp = Math.hypot(p.vx, p.vz);
      if (sp > 0) {
        const n = Math.max(0, sp - Math.max(sp, STOP) * FRICTION * dt) / sp;
        p.vx *= n;
        p.vz *= n;
      }
      const add = wish - (p.vx * wx + p.vz * wz);
      if (add > 0) {
        const a = Math.min(add, ACCEL * dt * max);
        p.vx += a * wx;
        p.vz += a * wz;
      }
    } else {
      const add = Math.min(wish, AIR_CAP) - (p.vx * wx + p.vz * wz);
      if (add > 0) {
        const a = Math.min(add, AIR_ACCEL * dt * wish);
        p.vx += a * wx;
        p.vz += a * wz;
      }
    }
    // the vortex drags its owner's enemies in
    for (const k of this.clouds)
      if (k.kind === 'vortex' && (k.side || k.by.team) !== p.army && !frozen) {
        const dx = k.x - p.x,
          dy = k.y - p.y - 0.9,
          dz = k.z - p.z,
          D = Math.hypot(dx, dy, dz);
        if (D < VORTEX.r && D > 0.35 && this.world.clear(k.x, k.y, k.z, p.x, p.y + 1, p.z)) {
          const a = VORTEX.pull * (1.15 - D / VORTEX.r) * dt;
          p.vx += (dx / D) * a;
          p.vz += (dz / D) * a;
          if (!p.ground) p.vy += (dy / D) * a;
        }
      }
    // the big fart lets nobody in, not even its owner
    if (!frozen)
      for (const k of this.clouds)
        if (k.kind === 'bigfart') {
          const dx = p.x - k.x,
            dz = p.z - k.z,
            flat = Math.hypot(dx, dz),
            D = Math.hypot(flat, p.y + 0.9 - k.y),
            r = FART.r * Math.min(1, (t - k.t0) / 0.25);
          if (D > r) continue;
          const nx = flat > 0.05 ? dx / flat : -sy,
            nz = flat > 0.05 ? dz / flat : -cy,
            short = FART.out * Math.min(1, (r - D) / 0.8) - (p.vx * nx + p.vz * nz);
          if (short > 0) {
            const a = short * Math.min(1, dt * 22);
            p.vx += nx * a;
            p.vz += nz * a;
          }
        }
    if (air) this.flap(p, c, max, dt);
    else p.vy -= (map.gravity ?? G) * this.weight(p) * dt * (thick && !p.ground ? 0.35 : 1);
    p.landed = 0;
    this.world.move(p, dt);
    this.fence(p, ox, oz, map.top);
    // whoever climbs out of the map and falls comes back to where they last stood
    if (p.ground) p.safe = [p.x, p.y, p.z];
    else if (p.y < -9) {
      [p.x, p.y, p.z] = p.safe || [p.x, 1, p.z];
      p.vx = p.vy = p.vz = 0;
    }
    const sp = Math.hypot(p.vx, p.vz);
    if (p.landed > 4) {
      this.emit('land', { p, v: p.landed });
      this.noise(p, 14, 'step');
      if (p.landed > 13) this.hurt(p, null, Math.floor((p.landed - 13) * 14), 'fall');
    }
    if (p.ground && sp > 3.4) {
      p.stepAcc += sp * dt;
      if (p.stepAcc > 2.05) {
        p.stepAcc = 0;
        this.emit('step', { p });
        this.noise(p, 17, 'step');
      }
    }
    if (!p.alive) return;
    p.heat = Math.max(0, p.heat - dt * (t - p.shotAt > 0.18 ? 22 : 2));
    const rec = Math.exp(-dt * (t - p.shotAt > 0.12 ? 9 : 2.2));
    p.punchP *= rec;
    p.punchY *= rec;
  }
  // Hands and feet on the rungs: towards the wall is up, or down if you look down. Backwards is down. Jump lets go.
  climb(p, c, wx, wz, wl, jump, dt) {
    const L = this.world.map.ladders?.find((l) => {
      const d = (p.x - l.x) * l.nx + (p.z - l.z) * l.nz;
      return d > -0.05 && d < 0.75 && Math.abs((p.x - l.x) * l.nz - (p.z - l.z) * l.nx) < 0.6 && p.y > l.y0 - 0.1 && p.y < l.y1 + 0.04;
    });
    p.rung = 0;
    if (!L || p.use || p.mount || p.offAt > this.time) return false;
    const into = -(wx * L.nx + wz * L.nz) * Math.min(1, wl);
    let up = c.climb || (into > 0.25 ? (p.pitch > -0.65 ? into : -into) : into < -0.25 ? into : 0);
    if (p.ground && up <= 0) return false;
    if (p.ground && !c.climb && into < 0.5) return false;
    if (jump && !p.wasJump) {
      p.vx = L.nx * 3.2;
      p.vz = L.nz * 3.2;
      p.vy = 2.5;
      p.offAt = this.time + 0.35;
      p.wasJump = true;
      p.ground = false;
      return false;
    }
    p.wasJump = !!c.jump;
    p.rung = Math.max(0.01, (p.y - L.y0) / (L.y1 - L.y0));
    p.ground = false;
    const v = (c.walk || p.crouch > 0.5 ? 1.5 : 3.3) * up,
      side = wx * L.nz - wz * L.nx,
      gap = (p.x - L.x) * L.nx + (p.z - L.z) * L.nz - p.r,
      pull = up > 0 && p.y > L.y1 - 0.3 ? 2.2 : gap > 0.06 ? 1.2 : 0;
    p.vx = L.nz * side * 1.4 - L.nx * pull;
    p.vz = -L.nx * side * 1.4 - L.nz * pull;
    p.vy = v;
    p.landed = 0;
    this.world.move(p, dt);
    p.stepAcc += Math.abs(v) * dt;
    if (p.stepAcc > 1) {
      p.stepAcc = 0;
      this.emit('step', { p, rung: true });
      if (!c.walk) this.noise(p, 14, 'step');
    }
    p.heat = Math.max(0, p.heat - dt * 8);
    const rec = Math.exp(-dt * 6);
    p.punchP *= rec;
    p.punchY *= rec;
    return true;
  }
  // everything the hands do
  act(p, c, dt) {
    const t = this.time,
      frozen = this.phase === 'freeze',
      it = this.held(p),
      w = it ? W[it.id] : W.knife;
    if (frozen) {
      if (c.reload) this.reload(p);
      p.grab = !!(c.fire || c.alt) && (p.grab || !(p.wasFire || p.wasAlt));
      p.wasFire = c.fire;
      p.wasAlt = c.alt;
      p.draw = 0;
      this.doneReload(p);
      return;
    }
    if (w.mode === 'fpv') {
      if (c.fire && !p.wasFire && !p.use && t >= p.next && !this.online && this.phase !== 'end') {
        p.still = null;
        p.fpv = { x: p.x, y: this.eye(p), z: p.z, hp: 50 };
        p.prim = null;
        p.cur = p.side ? 2 : 3;
        p.zoom = 0;
      }
      p.wasFire = !!c.fire;
      return;
    }
    this.useAction(p, c, dt);
    if (p.use) {
      p.wasFire = c.fire;
      p.grab = false;
      return;
    }
    this.doneReload(p);
    if (c.reload) {
      if (p.draw > 0) {
        p.draw = 0;
        p.noDraw = true;
        p.grab = false;
      } else this.reload(p);
    }
    const held = this.held(p);
    if (!held) {
      this.best(p);
      return;
    }
    if (held.cool > p.next) p.next = held.cool; // a cooling weapon keeps cooling, also after changing weapon
    const ready = t >= p.next && !p.reloadEnd,
      click = c.fire && !p.wasFire,
      alt = c.alt && !p.wasAlt;
    if (!c.fire) p.noDraw = false;
    if (w.zoom && alt && ready) {
      p.zoom = (p.zoom + 1) % (w.zoom.length + 1);
      this.emit('zoom', { p });
    }
    if (w.mode === 'bow') {
      if (c.fire && ready && held.mag > 0 && !p.noDraw) {
        if (!p.draw) this.emit('drawBow', { p });
        p.draw = Math.min(1, p.draw + dt / w.draw);
      } else if (p.draw > 0) {
        if (p.draw > 0.25 && !p.noDraw) this.fire(p, held, w);
        p.draw = 0;
      }
      if (!held.mag && held.res > 0 && t >= p.next) {
        held.mag = 1;
        held.res--;
      }
    } else if (w.mode === 'melee') {
      if (p.swing && t >= p.swing.at) {
        const h = p.swing.heavy;
        p.swing = null;
        w.sweep ? this.smash(p, w, h) : this.stab(p, w, h);
      } else if ((c.fire || c.alt) && ready) {
        const h = !c.fire;
        if (!w.wind) this.stab(p, w, h);
        else {
          p.swing = { at: t + (h ? w.heavyWind : w.wind), heavy: h };
          p.next = t + (h ? w.heavyRate : w.rate);
          p.shotAt = t;
          p.heavy = h;
          if (w.lunge && p.ground && this.phase !== 'freeze') {
            p.vx -= Math.sin(p.yaw) * w.lunge;
            p.vz -= Math.cos(p.yaw) * w.lunge;
          }
          this.emit('swing', { p, w, heavy: h });
        }
      }
    } else if (w.mode === 'grenade' || w.mode === 'throw') {
      // hold to wait with it in the hand, let go to throw. Right lobs short, both together in between
      const nade = w.mode === 'grenade',
        want = !nade || (c.fire && !c.alt) ? 1 : c.fire ? 0.72 : 0.45;
      if (click || (nade && alt)) p.grab = true;
      if (p.grab && (c.fire || (nade && c.alt))) {
        if (t >= p.next && (nade || held.mag > 0)) {
          if (!p.draw) {
            p.pull = want;
            this.emit('pull', { p });
          } else p.pull += Math.max(-dt * 3, Math.min(dt * 3, want - p.pull));
          p.draw = Math.min(1, p.draw + dt / 0.2);
        }
      } else {
        const go = p.grab && p.draw > 0;
        p.grab = false;
        if (go) nade ? this.lob(p, held.id, p.pull) : this.fire(p, held, w);
        p.draw = 0;
      }
    } else if (w.mode === 'trap') {
      if (click && ready) this.setTrap(p);
    } else if (w.mode === 'drone') {
      if (click && ready) this.launch(p);
    } else if (w.mode === 'shield') {
      if (c.fire && ready) {
        p.next = t + w.rate;
        p.shotAt = t;
        p.heavy = false;
        this.smash(p, w, false);
      }
      /* handled by useAction */
    } else if (w.mode === 'bomb' || w.mode === 'guard') {
      /* the bomb is handled by useAction, and a shield only shields */
    } else if (w.mode === 'build') {
      if (c.fire && ready) this.build(p, held.id);
    } else if ((w.mode === 'auto' ? c.fire : click) && ready) {
      if (held.mag > 0) this.fire(p, held, w);
      else {
        this.emit('dry', { p });
        this.reload(p);
        p.next = t + 0.3;
      }
    }
    p.wasFire = c.fire;
    p.wasAlt = c.alt;
  }
  reload(p) {
    const it = this.held(p);
    if (!it) return;
    const w = W[it.id];
    if (!w.reload || p.reloadEnd || it.mag >= w.mag || !it.res || this.time < p.next - 0.2) return;
    p.reloadStart = this.time;
    p.reloadEnd = this.time + w.reload;
    p.zoom = 0;
    this.emit('reload', { p, w });
    this.noise(p, 9, 'reload');
  }
  doneReload(p) {
    if (!p.reloadEnd || this.time < p.reloadEnd) return;
    const it = this.held(p),
      w = W[it.id],
      n = Math.min(w.mag - it.mag, it.res);
    it.mag += n;
    it.res -= n;
    p.reloadEnd = 0;
    this.emit('reloaded', { p });
  }
  eye(p) {
    return p.y + p.h - 0.17;
  }

  fire(p, it, w) {
    const t = this.time;
    it.mag--;
    p.next = t + w.rate + (w.cool ? w.cool * p.draw : 0);
    if (w.pair) {
      // the other hand is ready as soon as its own last shot, the one before this, is long enough ago
      p.next = Math.max(t + w.pair, (it.at ?? -9) + w.rate);
      it.at = t;
    }
    p.shotAt = t;
    if (w.cool) it.cool = p.next;
    const pow = w.mode === 'bow' ? 0.3 + 0.7 * p.draw : 1,
      e = this.eye(p);
    const sp = spreadOf(w, p);
    for (let i = 0; i < (w.pellets || 1); i++) {
      const a = this.rand() * 6.283,
        r = Math.sqrt(this.rand()) * sp;
      const d = dirOf(p.yaw + p.punchY + Math.cos(a) * r, p.pitch + p.punchP + Math.sin(a) * r);
      if (w.id === 'swarmbug') {
        const heading = dirOf(p.yaw + Math.cos(a) * r, 0);
        this.insects.push({
          by: p,
          side: p.army,
          x: p.x,
          y: p.y + 0.005,
          z: p.z,
          dir: heading,
          hp: 10,
          seed: this.rand() * 6.28,
          r: 0.105,
          h: 0.13,
          vy: 0,
          ground: p.ground,
          launchEnd: t + 0.15,
          seekAt: t + 0.15,
          biteAt: t,
          expires: t + 12,
          insect: true,
        });
      } else if (w.beam) this.beam(p, w, p.x, e, p.z, d, w.dmg * pow, pow);
      else if (w.rail) this.rail(p, w, p.x, e, p.z, d);
      else if (w.speed)
        this.shots.push({
          id: ++this.sid || (this.sid = 1),
          w,
          by: p,
          x: p.x,
          y: e,
          z: p.z,
          ox: p.x,
          oy: e,
          oz: p.z,
          vx: d[0] * w.speed * pow,
          vy: d[1] * w.speed * pow + (w.bill ? 1.7 : 0),
          vz: d[2] * w.speed * pow,
          dmg: w.dmg * pow,
          side: p.army,
          dist: 0,
          t,
          dead: false,
          it,
          n: 0,
          lag: p.lag || 0,
        });
      else this.hitscan(p, w, p.x, e, p.z, d);
    }
    // recoil climbs, then swings from side to side
    p.heat = Math.min(18, p.heat + 1);
    const deg = Math.PI / 180,
      n = p.heat,
      k = p.crouch > 0.5 ? 0.8 : 1;
    const auto = w.mode === 'auto';
    p.punchP += w.kick[0] * deg * k * (auto ? (n < 9 ? 1 : 0.32) : 1);
    p.punchY +=
      w.kick[1] * deg * k * (auto ? (n < 4 ? 0.3 * (this.rand() - 0.5) : Math.sin(n * 0.62) * 1.5 + (this.rand() - 0.5) * 0.5) : (this.rand() - 0.5) * 2);
    if (w.zoom && !(w.pair && p.next - t < w.rate / 2)) p.zoom = 0;
    this.emit('shot', { p, w, pow, hand: w.pair ? it.mag % 2 : undefined });
    this.noise(p, w.quiet || 60, 'shot');
    if (w.mode === 'throw' && !it.mag) {
      p.side = null;
      this.best(p);
      return;
    }
    if (!it.mag && w.reload && it.res) {
      p.next = t;
      this.reload(p);
      p.next = t + w.rate;
    }
  }

  // ray against a player: returns {t, part} or null
  // Where the head really is: the same lean, crouch and tilt as the drawn body (render/people.js). A capsule from a to b.
  headOf(q) {
    const c = q.crouch || 0,
      sy = Math.sin(q.yaw),
      cy = Math.cos(q.yaw),
      kneel = q.use?.kind === 'plant' ? 1 : 0,
      pit = q.pitch || 0,
      lean = 0.1 + (-sy * (q.vx || 0) - cy * (q.vz || 0)) * 0.018 + c * 0.16 + kneel * 0.5 - pit * 0.3,
      tilt = pit * 0.75 + (q.use?.kind === 'defuse' ? -0.55 : kneel ? -0.7 : 0);
    const f = 0.47 * Math.sin(lean) - c * 0.05,
      y = q.y + q.h - 0.79 - kneel * 0.12 + 0.47 * Math.cos(lean),
      s = Math.sin(tilt),
      k = Math.cos(tilt),
      at = (u, o) => {
        const w = f - s * u + k * o;
        return [q.x - sy * w, y + k * u + s * o, q.z - cy * w];
      };
    return { a: at(0.095, 0.008), b: at(0.135, 0.004), neck: at(-0.03, 0), r: HEAD };
  }
  rayPlayer(q, ox, oy, oz, dx, dy, dz, max, fat = 0) {
    const cyl = (r, y0, y1) => {
      const a = dx * dx + dz * dz,
        X = ox - q.x,
        Z = oz - q.z;
      let t;
      if (a < 1e-6) {
        if (X * X + Z * Z > r * r) return null;
        t = dy > 0 ? y0 - oy : oy - y1;
      } else {
        const b = X * dx + Z * dz,
          c = X * X + Z * Z - r * r,
          D = b * b - a * c;
        if (D < 0) return null;
        t = (-b - Math.sqrt(D)) / a;
        const te = (-b + Math.sqrt(D)) / a;
        const y = oy + dy * t;
        if (y > y1 || y < y0) {
          if (Math.abs(dy) < 1e-6) return null;
          const tc = ((y > y1 ? y1 : y0) - oy) / dy;
          if (tc < t || tc > te) return null;
          t = tc;
        }
      }
      return t >= 0 && t < max ? t : null;
    };
    let best = null;
    const h = q.h;
    // The head is as wide as a bouncer, whatever model you put on it. Fat shots only help against the body: brushing past the head is not a headshot.
    const H = this.headOf(q),
      c0 = capsule(ox, oy, oz, dx, dy, dz, H.a, H.b, H.r),
      near = capsule(ox, oy, oz, dx, dy, dz, H.a, H.b, H.r + fat),
      nk = capsule(ox, oy, oz, dx, dy, dz, H.neck, H.a, 0.07 + fat);
    if (near < max) best = { t: near, part: c0 < Infinity ? 'head' : 'chest' }; // the middle of the shot decides, even if its edge touches first
    if (nk < max && (!best || nk < best.t) && c0 === Infinity) best = { t: nk, part: 'chest' };
    const an = this.rayAnimal(q, ox, oy, oz, dx, dy, dz, max, fat, cyl);
    if (an && (!best || an.t < best.t)) best = an;
    const b1 = cyl(0.27 + fat, q.y + h * 0.47, q.y + h - 0.36);
    if (b1 !== null && (!best || b1 < best.t)) {
      const y = oy + dy * b1;
      best = { t: b1, part: y > q.y + h * 0.6 ? 'chest' : 'belly' };
    }
    const l1 = cyl(0.22 + fat, q.y, q.y + h * 0.47);
    if (l1 !== null && (!best || l1 < best.t)) best = { t: l1, part: 'legs' };
    // an umbrella in the way
    if (this.shielded(q)) {
      const { at, n } = this.canopyOf(q),
        k = dx * n[0] + dy * n[1] + dz * n[2];
      if (k < -0.05) {
        const t = ((at[0] - ox) * n[0] + (at[1] - oy) * n[1] + (at[2] - oz) * n[2]) / k;
        if (t >= 0 && t < max && (!best || t < best.t) && Math.hypot(ox + dx * t - at[0], oy + dy * t - at[1], oz + dz * t - at[2]) < CANOPY.r + fat)
          best = { t, part: 'shield' };
      }
    }
    return best;
  }
  // ---------------------------------------------------------------- the umbrella
  shielded(q) {
    return q.cur === 2 && !!q.side && W[q.side.id].mode === 'shield' && q.alive && !q.use && this.time >= q.drawAt + W[q.side.id].open;
  }
  // the middle of the canopy and the way it faces. The drawn one (render/people.js) uses this too
  canopyOf(q) {
    const n = dirOf(q.yaw, Math.max(-CANOPY.tilt, Math.min(CANOPY.tilt, q.pitch))),
      o = CANOPY.out;
    return { at: [q.x + n[0] * o, q.y + q.h - CANOPY.down + n[1] * o, q.z + n[2] * o], n };
  }
  // is the umbrella of q between them and this place? For what has a width of its own: waves, blasts and swings
  guards(q, x, y, z) {
    if (!this.shielded(q)) return false;
    const { n } = this.canopyOf(q),
      dx = x - q.x,
      dy = y - (q.y + q.h - CANOPY.down),
      dz = z - q.z;
    return (dx * n[0] + dy * n[1] + dz * n[2]) / (Math.hypot(dx, dy, dz) || 1) > 0.5;
  }
  // the canopy takes the blow
  block(p, q, w, n, x, y, z, d) {
    const it = q.side;
    if (this.phase === 'over') return;
    n = Math.ceil(n);
    it.mag = Math.max(0, it.mag - n);
    this.shove(q, d, (w.push || 4) * 0.3 * Math.min(1, n / (w.dmg || n)), null);
    this.emit('block', { x, y, z, d, q, p, w, n });
    if (q.brain) q.brain.wasHit(p, w.id);
    if (it.mag) return;
    q.side = null;
    this.emit('tear', { q, p, x, y, z });
    this.best(q);
  }
  // a blast at x, y, z that would do n: the canopy takes most of it. Returns how much is left for the one behind it
  soak(q, by, n, x, y, z, w) {
    if (q === by || n <= 0 || !this.guards(q, x, y, z)) return 1;
    const l = Math.hypot(q.x - x, q.z - z) || 1,
      { at } = this.canopyOf(q);
    this.block(by, q, w, n * (1 - CANOPY.thin), ...at, [(q.x - x) / l, 0, (q.z - z) / l]);
    return CANOPY.thin;
  }
  // cockroaches and FPV drones that side can shoot at
  *airTargets(side) {
    for (const q of this.players) if (q.alive && q.army !== side && q.fpv) yield q.fpv;
    for (const a of this.insects) if (a.hp > 0 && a.side !== side) yield a;
  }
  stepInsects(dt) {
    if (!this.insects.length) return;
    if (!['live', 'planted', 'warmup'].includes(this.phase)) {
      this.insects.length = 0;
      return;
    }
    const now = this.time;
    for (const a of this.insects) {
      if (a.hp <= 0 || now >= a.expires || a.y < -8) {
        a.hp = 0;
        continue;
      }
      if (now >= a.seekAt || (a.target && !a.target.alive)) {
        a.seekAt = now + 0.38 + a.seed * 0.02;
        a.target = null;
        a.path = [];
        let best = 32;
        for (const q of this.players) {
          if (!q.alive || q.army === a.side) continue;
          const dist = Math.hypot(q.x - a.x, q.y - a.y, q.z - a.z);
          if (dist < best) {
            best = dist;
            a.target = q;
          }
        }
        const q = a.target;
        if (q && (now < a.detour || Math.abs(q.y - a.y) > 0.42 || !this.world.clear(a.x, a.y + 0.08, a.z, q.x, q.y + 0.08, q.z))) {
          a.path = this.nav.path(a, q) || [];
          if (a.path.length > 1) a.path.shift();
        }
      }
      const q = a.target;
      let speed = 5.8;
      if (q) {
        while (a.path.length && Math.hypot(a.path[0].x - a.x, a.path[0].z - a.z) < 0.24) a.path.shift();
        const dest = a.path[0] || q;
        const dx = dest.x - a.x,
          dz = dest.z - a.z,
          len = Math.hypot(dx, dz);
        if (len > 0.001) a.dir = [dx / len, 0, dz / len];
        speed = Math.min(speed, len / Math.max(0.001, dt));
        if (Math.hypot(q.x - a.x, q.z - a.z) < 0.57 && Math.abs(q.y - a.y) < 0.32 && this.world.clear(a.x, a.y + 0.08, a.z, q.x, q.y + 0.12, q.z)) {
          speed = 0;
          if (a.ground && now >= a.biteAt) {
            this.hurt(q, a.by, W.swarmbug.dmg, 'swarmbug');
            a.biteAt = now + 0.5;
          }
        }
      } else if (now < a.launchEnd) speed = 12;
      a.vx = a.dir[0] * speed;
      a.vz = a.dir[2] * speed;
      a.vy -= 24 * dt;
      const { x, z } = a;
      this.world.move(a, dt, 0.46);
      // caught on a corner: take the way people walk
      a.jam = speed > 1 && Math.hypot(a.x - x, a.z - z) < speed * dt * 0.2 ? (a.jam || 0) + dt : 0;
      if (a.jam > 0.15) {
        a.jam = 0;
        a.detour = now + 2;
        a.seekAt = now;
      }
    }
    this.insects = this.insects.filter((a) => a.hp > 0);
  }
  pestHit(side, ox, oy, oz, d, max, fat = 0, gone = null) {
    let hit = null;
    for (const a of this.airTargets(side)) {
      if (gone?.has(a)) continue;
      const x = a.x - ox,
        y = a.y + (a.insect ? 0.065 : 0) - oy,
        z = a.z - oz;
      const along = x * d[0] + y * d[1] + z * d[2];
      const disc = ((a.insect ? 0.19 : 0.28) + fat) ** 2 - (x * x + y * y + z * z - along * along);
      if (disc < 0 || along < 0) continue;
      const t = Math.max(0, along - Math.sqrt(disc));
      if (t < max) {
        max = t;
        hit = { t, q: a, part: 'pest' };
      }
    }
    return hit;
  }
  firstPlayer(p, ox, oy, oz, d, max, fat, gone) {
    let hit = null;
    for (const q of this.players) {
      if (!q.alive || q === p || q.army === (this.shotSide || p.army)) continue;
      const dx = q.x - ox,
        dz = q.z - oz,
        along = dx * d[0] + (q.y + 0.9 - oy) * d[1] + dz * d[2];
      if (along < -1.5 || along > max + 1.5) continue;
      const h = this.rayPlayer(q, ox, oy, oz, d[0], d[1], d[2], hit ? hit.t : max, fat);
      if (h) hit = { ...h, q };
    }
    return this.pestHit(this.shotSide || p.army, ox, oy, oz, d, hit ? hit.t : max, fat, gone) || hit;
  }
  hitscan(p, w, x, y, z, d) {
    if (w.zap) return this.zap(p, w, x, y, z, d);
    let left = 120,
      dmg = w.dmg,
      trav = 0,
      skip = null;
    for (let i = 0; i < 3; i++) {
      const h = this.world.ray(x, y, z, d[0], d[1], d[2], left, false, skip),
        wall = h ? { t: h.t, b: h.box, nx: h.nx, ny: h.ny, nz: h.nz } : null;
      const hit = this.firstPlayer(p, x, y, z, d, wall ? wall.t : left, 0);
      const end = hit ? hit.t : wall ? wall.t : left;
      this.prick(p, x, y, z, d, end);
      if (i === 0) this.emit('tracer', { p, w, x, y, z, d, len: end });
      if (hit) {
        this.wound(p, hit.q, w, trav + hit.t, hit.part, dmg, x + d[0] * hit.t, y + d[1] * hit.t, z + d[2] * hit.t, d);
        return;
      }
      if (!wall) return;
      this.emit('impact', { x: x + d[0] * wall.t, y: y + d[1] * wall.t, z: z + d[2] * wall.t, nx: wall.nx, ny: wall.ny, nz: wall.nz, m: wall.b.m, w });
      this.batter(wall.b, dmg, p);
      if (wall.b.k !== 'wood') return;
      const k = wall.t + 0.01;
      x += d[0] * k;
      y += d[1] * k;
      z += d[2] * k;
      trav += k;
      left -= k;
      dmg *= 0.5;
      skip = wall.b;
    }
  }
  // a beam: at once, and through everyone in the line. Wood takes half of it.
  beam(p, w, x, y, z, d, dmg, pow) {
    const X = x,
      Y = y,
      Z = z,
      gone = new Set();
    let left = 130,
      trav = 0,
      skip = null;
    for (let i = 0; i < 9; i++) {
      const h = this.world.ray(x, y, z, d[0], d[1], d[2], left, false, skip),
        max = h ? h.t : left;
      let hit = this.pestHit(p.army, x, y, z, d, max, 0.03, gone);
      for (const q of this.players) {
        if (!q.alive || q === p || q.army === p.army || gone.has(q)) continue;
        const r = this.rayPlayer(q, x, y, z, d[0], d[1], d[2], hit ? hit.t : max, 0.03);
        if (r) hit = { ...r, q };
      }
      this.prick(p, x, y, z, d, max);
      if (hit) {
        gone.add(hit.q);
        if (hit.part === 'shield') {
          this.wound(p, hit.q, w, trav + hit.t, 'shield', dmg, x + d[0] * hit.t, y + d[1] * hit.t, z + d[2] * hit.t, d);
          trav += hit.t;
          break;
        }
        const stop = this.shieldStops(hit.q, d);
        this.wound(p, hit.q, w, trav + hit.t, hit.part, dmg, x + d[0] * hit.t, y + d[1] * hit.t, z + d[2] * hit.t, d);
        if (stop) {
          trav += hit.t;
          break;
        }
        dmg *= 0.8;
        continue;
      }
      trav += max;
      if (!h) break;
      x += d[0] * max;
      y += d[1] * max;
      z += d[2] * max;
      this.emit('impact', { x, y, z, nx: h.nx, ny: h.ny, nz: h.nz, m: h.box.m, w, d });
      this.batter(h.box, dmg, p);
      if (h.box.k !== 'wood' || skip) break;
      skip = h.box;
      dmg *= 0.5;
      left -= max;
      x += d[0] * 0.01;
      y += d[1] * 0.01;
      z += d[2] * 0.01;
    }
    this.emit('beam', { p, w, x: X, y: Y, z: Z, d, len: trav, pow });
  }
  // electricity: straight to the first foe, then on to the next one near by
  zap(p, w, x, y, z, d) {
    const h = this.world.ray(x, y, z, d[0], d[1], d[2], w.reach),
      wall = h?.box,
      max = h ? h.t : w.reach,
      hit = this.firstPlayer(p, x, y, z, d, max, w.fat),
      end = hit ? hit.t : max,
      at = [x + d[0] * end, y + d[1] * end, z + d[2] * end],
      path = [at];
    this.prick(p, x, y, z, d, end);
    if (hit && this.shieldStops(hit.q, d)) this.wound(p, hit.q, w, hit.t, hit.part, w.dmg, ...at, d);
    else if (hit) {
      this.wound(p, hit.q, w, hit.t, hit.part, w.dmg, ...at, d);
      let next = null,
        nd = w.chain.r;
      for (const q of this.players) {
        if (!q.alive || q === hit.q || q === p || q.army === p.army) continue;
        const k = Math.hypot(q.x - at[0], q.y + 1.1 - at[1], q.z - at[2]);
        if (k < nd && this.world.clear(...at, q.x, q.y + 1.2, q.z)) {
          nd = k;
          next = q;
        }
      }
      if (next) {
        const to = [next.x, next.y + next.h * 0.65, next.z],
          e = to.map((v, i) => (v - at[i]) / (nd || 1));
        path.push(to);
        this.wound(p, next, w, hit.t + nd, this.guards(next, ...at) ? 'shield' : 'chest', w.dmg * w.chain.k, ...to, e);
      }
    } else if (h) {
      this.emit('impact', { x: at[0], y: at[1], z: at[2], nx: h.nx, ny: h.ny, nz: h.nz, m: h.box.m, w, d });
      this.batter(wall, w.dmg, p);
    }
    this.emit('bolt', { p, w, x, y, z, path });
  }
  wound(p, q, w, dist, part, base, x, y, z, d) {
    if (part === 'shield') return this.block(p, q, w, base * Math.pow(w.fall ?? 1, dist / 12.7), x, y, z, d);
    if (w.flat && part !== 'head' && part !== 'trunk') part = 'chest';
    if (part === 'pest') {
      if (q.insect) {
        q.hp = Math.max(0, q.hp - Math.max(1, Math.round(base * Math.pow(w.fall ?? 1, dist / 12.7))));
        return;
      }
      const owner = this.players.find((o) => o.fpv === q);
      if (!owner) return;
      q.hp = Math.max(0, q.hp - Math.max(1, Math.round(base * Math.pow(w.fall ?? 1, dist / 12.7))));
      if (!q.hp) {
        owner.fpv = null;
        owner.still = null;
        this.best(owner);
        this.emit('hop', { x: q.x, y: q.y, z: q.z, n: 1, by: p });
      }
      return;
    }
    const r = damage(w, dist, part, q, base);
    if (w.slow && !this.shieldStops(q, d)) q.slowUntil = this.time + 0.8;
    // spent pellets and half-drawn arrows shove less
    this.strike(p, q, w, r, part, x, y, z, d, w.push * Math.min(1, base / w.dmg) * Math.pow(w.fall ?? 1, dist / 12.7));
  }
  strike(p, q, w, r, part, x, y, z, d, push, more = {}) {
    if (this.shieldStops(q, d)) {
      this.emit('clang', { q, x, y, z });
      return;
    }
    this.shove(q, d, push * (r.covered ? 1 : BARE), part);
    this.emit('flesh', {
      x,
      y,
      z,
      d,
      part,
      q,
      p,
      w,
      n: Math.min(r.hp, q.hp + (q.beast || 0)),
      raw: Math.round(r.hp),
      vest: r.covered,
      helm: part === 'head' && r.covered,
      kills: r.hp >= q.hp + (q.beast || 0),
      ...more,
    });
    this.hurt(q, p, r.hp, w.as || w.id, part, r.armor);
  }
  // knock someone along the line of the hit; the feet's own friction stops them again
  shove(q, d, n, part) {
    if (q.shoveAt !== this.time) {
      q.shoveAt = this.time;
      q.shoved = 0;
    }
    n = Math.min(n, SHOVE_MAX - q.shoved);
    if (n <= 0) return;
    q.shoved += n;
    const l = Math.hypot(d[0], d[2]) || 1,
      nx = d[0] / l,
      nz = d[2] / l;
    q.vx += nx * n;
    q.vz += nz * n;
    if (q.shoved > 5 && q.ground && this.phase !== 'freeze') {
      q.vy = Math.max(q.vy, 1.7);
      q.ground = false;
    }
    if (q.shoved > 2.5) {
      q.draw *= 0.5;
      if (q.zoom) q.zoom = 0;
    }
    q.jolt = { t: this.time, x: nx, z: nz, k: Math.min(1, 0.22 + q.shoved / 7), head: part === 'head' };
  }
  hurt(q, p, n, how, part = null, armor = 0) {
    if (!q.alive || n <= 0 || this.phase === 'over') return;
    if (p && this.phase === 'end' && this.time > this.endAt + 2.2) return; // everyone is watching the replay by now
    if (q.beast > 0) {
      n = this.tank(q, p, n, how, part);
      if (n <= 0) return;
    }
    n = Math.min(n, q.hp);
    q.hp -= n;
    const vest = q.armor,
      soft = Math.min(q.guard || 0, armor); // the mount's shield goes first
    q.guard = (q.guard || 0) - soft;
    q.worn = (q.worn || 0) + soft;
    q.armor = Math.max(0, q.armor - (armor - soft));
    if (!q.armor) {
      q.helm = false;
      if (vest > 0) this.emit('broke', { q });
    }
    if (p && p !== q) {
      this.credit(p).dealt += n;
      q.hurt[p.id] = (q.hurt[p.id] || 0) + n;
    }
    if (p && how !== 'poison' && how !== 'burn') {
      q.punchP += (part === 'head' ? 0.06 : 0.018) + (q.jolt?.t === this.time ? q.jolt.k * 0.045 : 0);
    }
    this.emit('hurt', { q, p, n, how, part });
    if (q.brain) q.brain.wasHit(p, how);
    if (q.hp <= 0) this.kill(q, p, how, part);
  }
  kill(q, p, how, part) {
    // whoever steered them is thrown out, and whoever they steered is free
    const at = this.credit(q) !== q && q.charm ? q : this.players.find((o) => o.charm?.by === q);
    if (at) this.uncharm(at);
    q.fpv = null;
    q.alive = false;
    q.mount = null; // it dies with its rider
    q.beast = 0;
    q.guard = 0;
    q.h = Math.min(q.h, TALL);
    q.deadAt = this.time;
    q.d++;
    q.use = null;
    q.zoom = 0;
    q.draw = 0;
    let assist = null,
      best = 40;
    for (const id in q.hurt)
      if (+id !== p?.id && q.hurt[id] > best) {
        best = q.hurt[id];
        const o = this.byId(id);
        assist = o ? this.credit(o) : null;
      }
    if (assist) assist.a++;
    if (p && p !== q) {
      const c = this.credit(p);
      c.k++;
      c.killsRound++;
      if (part === 'head') c.hs++;
      this.pay(c, W[how]?.reward ?? 300);
    }
    // thrown back by the blow, but never through a wall
    const j = q.jolt && this.time - q.jolt.t < 0.02 ? q.jolt : null;
    if (j) {
      const far = 0.25 + j.k * 1.5,
        h = this.world.ray(q.x, q.y + 0.5, q.z, j.x, 0, j.z, far + 0.5);
      q.fall = { x: j.x, z: j.z, d: Math.max(0, h ? h.t - 0.5 : far), k: j.k };
    }
    if (q.bomb) this.dropBomb(q);
    if (this.phase !== 'warmup') {
      if (q.prim) this.drop(q, q.prim, false);
      else if (q.side && q.side.id !== 'pistol') this.drop(q, q.side, false);
      q.prim = null;
      if (q.fast) this.drop(q, { id: 'fastkit' }, false);
      q.fast = false;
    }
    for (const t in this.councils) this.councils[t].death(q, p);
    this.emit('kill', { q, p, how, part, assist });
    if (q.fly) this.letGo(q.fly, 'dead');
    this.release(q);
  }

  stab(p, w, heavy) {
    const t = this.time;
    p.next = t + (heavy ? w.heavyRate : w.rate);
    p.shotAt = t;
    p.heavy = heavy;
    this.emit('stab', { p, heavy, baton: w.id === 'baton', far: w.range });
    const e = this.eye(p),
      d = dirOf(p.yaw, p.pitch),
      wall = this.world.ray(p.x, e, p.z, ...d, w.range),
      max = wall ? wall.t : w.range;
    const imp = wall && { x: p.x + d[0] * wall.t, y: e + d[1] * wall.t, z: p.z + d[2] * wall.t, nx: wall.nx, ny: wall.ny, nz: wall.nz, m: wall.box.m, w };
    const h = this.firstPlayer(p, p.x, e, p.z, d, max, 0.14);
    this.prick(p, p.x, e, p.z, d, h ? h.t : max);
    if (h?.part === 'pest') this.wound(p, h.q, w, h.t, h.part, heavy ? w.heavy : w.dmg);
    else if (h?.part === 'shield') this.block(p, h.q, w, heavy ? w.heavy : w.dmg, p.x + d[0] * h.t, e + d[1] * h.t, p.z + d[2] * h.t, d);
    else if (h) {
      const back = Math.cos(p.yaw - h.q.yaw) > 0.55;
      const r = damage(w, 0, 'chest', h.q, (heavy ? w.heavy : w.dmg) * (back ? 2.4 : 1));
      this.strike(p, h.q, w, r, 'chest', p.x + d[0] * h.t, e + d[1] * h.t, p.z + d[2] * h.t, d, w.push * (heavy ? 2 : 1), { blade: true });
    } else if (imp) {
      this.emit('impact', imp);
      this.batter(wall.box, heavy ? w.heavy : w.dmg, p);
    }
  }

  // a hammer does not aim: everyone in front of it is struck
  smash(p, w, heavy) {
    const e = this.eye(p) - 0.25,
      d = dirOf(p.yaw, p.pitch),
      ray = this.world.ray(p.x, e, p.z, ...d, w.range),
      wall = ray && { t: ray.t, nx: ray.nx, ny: ray.ny, nz: ray.nz, box: ray.box },
      struck = wall?.box;
    let n = 0;
    this.prick(p, p.x, e, p.z, d, wall ? wall.t : w.range, 0.3);
    for (const q of this.players) {
      if (!q.alive || q === p || q.army === p.army) continue;
      const dx = q.x - p.x,
        dy = Math.max(q.y, Math.min(q.y + q.h, e + d[1])) - e,
        dz = q.z - p.z,
        l = Math.hypot(dx, dy, dz) || 0.01,
        flat = Math.hypot(dx, dz) || 0.01;
      if (
        l - 0.27 > w.range ||
        (dx * d[0] + dz * d[2]) / flat / (Math.hypot(d[0], d[2]) || 1) < (heavy ? 0.86 : 1 - w.sweep) ||
        !this.world.clear(p.x, e, p.z, q.x, q.y + q.h * 0.65, q.z)
      )
        continue;
      const out = [dx / flat, 0.1, dz / flat];
      if (this.guards(q, p.x, e, p.z)) {
        n++;
        this.block(p, q, w, heavy ? w.heavy : w.dmg, ...this.canopyOf(q).at, out);
        continue;
      }
      const r = damage(w, 0, 'chest', q, heavy ? w.heavy : w.dmg);
      n++;
      this.strike(p, q, w, r, 'chest', q.x - out[0] * 0.3, q.y + q.h * 0.68, q.z - out[2] * 0.3, out, w.push * (heavy ? 1.3 : 1), { blade: true, blunt: true });
    }
    this.emit('stab', { p, heavy, w });
    this.noise(p, 20, 'shot');
    if (wall) this.batter(struck, heavy ? w.heavy : w.dmg, p);
    if (!n && wall)
      this.emit('impact', { x: p.x + d[0] * wall.t, y: e + d[1] * wall.t, z: p.z + d[2] * wall.t, nx: wall.nx, ny: wall.ny, nz: wall.nz, m: wall.box.m, w, d });
    else if (heavy && !n) {
      const g = this.world.ray(p.x + d[0] * 1.5, e, p.z + d[2] * 1.5, 0, -1, 0, 3);
      if (g) this.emit('impact', { x: p.x + d[0] * 1.5, y: e - g.t, z: p.z + d[2] * 1.5, nx: 0, ny: 1, nz: 0, m: g.box.m, w, d });
    }
  }
  // a disc: springs off walls, cuts one foe a throw, and comes home
  stepDisc(s, dt) {
    const w = s.w,
      home = s.by,
      free = () => {
        s.dead = true;
        s.it.mag = Math.min(w.mag, s.it.mag + 1);
      };
    if (!home.alive) return free();
    if (!s.back && this.time - s.t > 1.5) s.back = this.time;
    if (s.back) {
      const dx = home.x - s.x,
        dy = home.y + home.h * 0.72 - s.y,
        dz = home.z - s.z,
        l = Math.hypot(dx, dy, dz),
        v = w.speed * Math.min(1.5, 0.7 + (this.time - s.back) * 1.4) * dt;
      if (l < 0.7 || l < v) {
        free();
        if (this.held(home) === s.it) this.emit('caught', { p: home });
        return;
      }
      s.vx = (dx / l) * w.speed;
      s.vy = (dy / l) * w.speed;
      s.vz = (dz / l) * w.speed;
      s.x += (dx / l) * v;
      s.y += (dy / l) * v;
      s.z += (dz / l) * v;
      return;
    }
    let left = w.speed * dt;
    for (let i = 0; i < 3 && left > 0 && !s.back; i++) {
      const v = Math.hypot(s.vx, s.vy, s.vz),
        d = [s.vx / v, s.vy / v, s.vz / v],
        h = this.world.ray(s.x, s.y, s.z, ...d, left),
        go = h ? Math.max(0, h.t - 0.04) : left,
        hit = this.firstPlayer(s.by, s.x, s.y, s.z, d, go, 0.16);
      this.prick(s.by, s.x, s.y, s.z, d, hit ? hit.t : go, 0.1);
      if (hit) {
        s.x += d[0] * hit.t;
        s.y += d[1] * hit.t;
        s.z += d[2] * hit.t;
        this.wound(s.by, hit.q, w, 0, hit.part, s.dmg, s.x, s.y, s.z, d);
        s.back = this.time;
        return;
      }
      s.x += d[0] * go;
      s.y += d[1] * go;
      s.z += d[2] * go;
      left -= go;
      if (!h) return;
      this.emit('impact', { x: s.x, y: s.y, z: s.z, nx: h.nx, ny: h.ny, nz: h.nz, m: h.box.m, w, d });
      this.batter(h.box, s.dmg, s.by);
      if (++s.n > w.back) {
        s.back = this.time;
        return;
      }
      if (h.nx) s.vx *= -1;
      if (h.ny) s.vy *= -1;
      if (h.nz) s.vz *= -1;
    }
  }
  // ---------------------------------------------------------------- things in flight
  stepShots(dt) {
    for (const s of this.shots)
      if (!s.dead) {
        const slow = this.clouds.length && this.thickAt(s, dt);
        if (s.dead) continue;
        this.shotSide = s.side;
        if (slow) {
          this.stepShot(s, dt * THICK.air);
          continue;
        }
        if (s.lag) this.rewind(s.lag, s.by, () => this.stepShot(s, dt));
        else this.stepShot(s, dt);
      }
    this.shotSide = null;
    if (this.shots.length) this.shots = this.shots.filter((s) => !s.dead);
  }
  inSlowField(x, y, z) {
    for (const c of this.clouds)
      if (c.kind === 'slowfield' && Math.hypot(x - c.x, y - c.y, z - c.z) < c.r * Math.min(1, (this.time - c.t0) / 0.25)) return true;
    return false;
  }
  // is this shot in slow time? The vortex eats what comes too close.
  thickAt(s) {
    for (const c of this.clouds)
      if (c.kind === 'vortex' && !s.w.beam) {
        const D = Math.hypot(s.x - c.x, s.y - c.y, s.z - c.z);
        if (D < 0.95) {
          s.dead = true;
          if (s.w.back) s.it.mag = Math.min(s.w.mag, s.it.mag + 1);
          this.emit('absorbed', { x: s.x, y: s.y, z: s.z, w: s.w });
          return false;
        }
      }
    return this.inSlowField(s.x, s.y, s.z);
  }
  // a wave: wider and wider, through everyone, until a wall stops it
  stepWave(s, dt) {
    const w = s.w,
      k = w.wave,
      v = Math.hypot(s.vx, s.vy, s.vz),
      d = [s.vx / v, s.vy / v, s.vz / v],
      left = v * dt,
      ray = this.world.ray(s.x, s.y, s.z, ...d, left),
      wallBox = ray?.box,
      h = ray && { t: ray.t, nx: ray.nx, ny: ray.ny, nz: ray.nz, box: wallBox },
      go = h ? Math.max(0, h.t - 0.02) : left,
      r = k.r0 + (k.r1 - k.r0) * Math.min(1, s.dist / k.len),
      hit = (s.hit ||= new Set());
    this.prick(s.by, s.x, s.y, s.z, d, go, r);
    s.x += d[0] * go;
    s.y += d[1] * go;
    s.z += d[2] * go;
    s.dist += go;
    const f = Math.max(0.25, 1 - 0.72 * (s.dist / k.len) ** 1.4),
      fl = Math.hypot(d[0], d[2]) || 1;
    for (const q of this.players) {
      if (!q.alive || q === s.by || q.army === s.side || hit.has(q.id)) continue;
      const dx = q.x - s.x,
        dz = q.z - s.z,
        along = (dx * d[0] + dz * d[2]) / fl,
        side = (dx * -d[2] + dz * d[0]) / fl;
      if (Math.abs(along) > 0.55 + go || Math.abs(side) > r + 0.25 || s.y < q.y - 0.7 || s.y > q.y + q.h + 0.7) continue;
      if (!this.world.clear(s.x, s.y, s.z, q.x, q.y + q.h * 0.6, q.z)) continue;
      hit.add(q.id);
      this.wound(s.by, q, w, 0, this.guards(q, s.ox, s.oy, s.oz) ? 'shield' : 'chest', s.dmg * f, q.x - d[0] * 0.25, q.y + q.h * 0.65, q.z - d[2] * 0.25, d);
    }
    for (const c of this.clouds) if (c.kind === 'fog' && Math.hypot(c.x - s.x, c.z - s.z) < c.r * 0.7) c.t1 = Math.min(c.t1, this.time + 0.7);
    for (const o of this.thrown)
      if (!o.fuse && o.side !== s.side && Math.hypot(o.x - s.x, o.y - s.y, o.z - s.z) < r + 0.6) {
        const u = 17;
        o.vx = d[0] * u;
        o.vy = d[1] * u + 4;
        o.vz = d[2] * u;
        o.by = s.by;
        o.side = s.side;
      }
    if (h) {
      s.dead = true;
      this.batter(wallBox, s.dmg * f, s.by);
      this.emit('impact', { x: s.x, y: s.y, z: s.z, nx: h.nx, ny: h.ny, nz: h.nz, m: h.box.m, w, d });
    } else if (s.dist > k.len) s.dead = true;
  }
  // homing shots: turn towards the nearest foe they can see
  steer(s, dt) {
    const k = s.w.seek,
      v = Math.hypot(s.vx, s.vy, s.vz);
    let best = null,
      near = k.r;
    if (s.dist < 1.2) return;
    for (const q of this.players) {
      if (!q.alive || q === s.by || q.army === s.side) continue;
      const dx = q.x - s.x,
        dy = q.y + q.h * 0.62 - s.y,
        dz = q.z - s.z,
        D = Math.hypot(dx, dy, dz);
      if (D < near && D > 0.1 && (dx * s.vx + dy * s.vy + dz * s.vz) / D / v > k.cone && this.world.clear(s.x, s.y, s.z, q.x, q.y + q.h * 0.62, q.z)) {
        near = D;
        best = [dx / D, dy / D, dz / D];
      }
    }
    const f = this.time * 9 + s.id * 2.1,
      a = best || [s.vx / v, s.vy / v + Math.sin(f) * 0.1, s.vz / v],
      n = Math.min(1, k.turn * dt * (best ? 1.6 : 0.6));
    let x = s.vx / v + (a[0] - s.vx / v) * n + Math.cos(f) * 0.012,
      y = s.vy / v + (a[1] - s.vy / v) * n + Math.sin(f * 1.3) * 0.012,
      z = s.vz / v + (a[2] - s.vz / v) * n + Math.sin(f) * 0.012;
    const l = Math.hypot(x, y, z) || 1;
    s.vx = (x / l) * v;
    s.vy = (y / l) * v;
    s.vz = (z / l) * v;
  }
  stepShot(s, dt) {
    s.ox = s.x;
    s.oy = s.y;
    s.oz = s.z;
    if (s.w.orb) return this.stepOrb(s, dt);
    if (s.w.back) return this.stepDisc(s, dt);
    if (s.w.wave) return this.stepWave(s, dt);
    if (s.w.seek) {
      this.steer(s, dt);
      if (this.time - s.t > 3.2) {
        s.dead = true;
        return;
      }
    }
    if (s.w.bill) this.flutter(s, dt);
    s.vy -= (s.w.grav || 0) * dt;
    const v = Math.hypot(s.vx, s.vy, s.vz),
      d = [s.vx / v, s.vy / v, s.vz / v];
    let left = v * dt;
    const h = this.world.ray(s.x, s.y, s.z, d[0], d[1], d[2], left, false, s.skip);
    const wall = h && { t: h.t, b: h.box, nx: h.nx, ny: h.ny, nz: h.nz };
    const hit = this.firstPlayer(s.by, s.x, s.y, s.z, d, wall ? wall.t : left, s.w.bill ? 0.06 : s.w.bolt ? 0.03 : 0.025);
    this.prick(s.by, s.x, s.y, s.z, d, hit ? hit.t : wall ? wall.t : left);
    if (hit) {
      s.dead = true;
      s.x += d[0] * hit.t;
      s.y += d[1] * hit.t;
      s.z += d[2] * hit.t;
      this.wound(s.by, hit.q, s.w, s.dist + hit.t, s.w.seek && hit.part === 'head' ? 'chest' : hit.part, s.dmg, s.x, s.y, s.z, d);
      if (s.w.rocket || s.w.falls) this.burstOrb(s, d, null, hit.part === 'pest' ? null : hit.q);
      if (s.w.bill) this.landBill(s, s.x - d[0] * 0.3, s.y, s.z - d[2] * 0.3);
    } else if (wall && (s.w.rocket || s.w.falls)) {
      s.x += d[0] * wall.t;
      s.y += d[1] * wall.t;
      s.z += d[2] * wall.t;
      this.burstOrb(s, d, wall, null);
      this.batter(wall.b, s.dmg, s.by);
    } else if (wall) {
      const m = { x: s.x + d[0] * wall.t, y: s.y + d[1] * wall.t, z: s.z + d[2] * wall.t, nx: wall.nx, ny: wall.ny, nz: wall.nz, m: wall.b.m, w: s.w, d };
      if (wall.b.k === 'wood' && (s.w.bolt || s.w.saw) && !s.skip) {
        s.skip = wall.b;
        s.dmg *= 0.5;
        this.emit('impact', m);
        this.batter(wall.b, s.dmg, s.by);
      } else {
        s.dead = true;
        s.x = m.x;
        s.y = m.y;
        s.z = m.z;
        this.emit('impact', m);
        this.batter(wall.b, s.dmg, s.by);
        if (s.w.bill) this.landBill(s, m.x + m.nx * 0.12, m.y + Math.max(0.03, m.ny * 0.1), m.z + m.nz * 0.12);
        if (s.w.id === 'javelin')
          this.items.push({
            it: { id: 'javelin', mag: 1, res: 0 },
            x: m.x + m.nx * 0.15,
            y: m.y + m.ny * 0.1,
            z: m.z + m.nz * 0.15,
            vx: 0,
            vy: 0,
            vz: 0,
            rest: false,
            at: this.time,
            by: null,
            yaw: s.by.yaw,
          });
      }
    }
    if (!s.dead) {
      s.x += d[0] * left;
      s.y += d[1] * left;
      s.z += d[2] * left;
      s.dist += left;
      if (s.dist > 160 || s.x < 0 || s.z < 0 || s.x > GW * 2 || s.z > GH * 2) s.dead = true;
    }
  }
  // a sphere: slow, wide, and it bursts on the first thing it meets
  stepOrb(s, dt) {
    s.vy -= (s.w.grav || 0) * dt;
    const w = s.w,
      v = Math.hypot(s.vx, s.vy, s.vz),
      d = [s.vx / v, s.vy / v, s.vz / v],
      left = v * dt;
    const ray = this.world.ray(s.x, s.y, s.z, d[0], d[1], d[2], left + w.orb * 0.6, false, null),
      h = ray && { t: ray.t, b: ray.box, nx: ray.nx, ny: ray.ny, nz: ray.nz },
      go = h ? Math.max(0, h.t - w.orb * 0.6) : left;
    s.x += d[0] * go;
    s.y += d[1] * go;
    s.z += d[2] * go;
    s.dist += go;
    let hit = null,
      near = w.orb + 0.27;
    for (const q of this.players) {
      if (!q.alive || q === s.by || q.army === s.side || s.y < q.y - w.orb * 0.6 || s.y > q.y + q.h + w.orb * 0.6) continue;
      const k = Math.hypot(q.x - s.x, q.z - s.z);
      if (k < near) {
        near = k;
        hit = q;
      }
    }
    if (hit) {
      // only the heart of the sphere can strike a head
      const r = this.rayPlayer(hit, s.x - d[0] * 0.5, s.y - d[1] * 0.5, s.z - d[2] * 0.5, d[0], d[1], d[2], 2.2, 0.02),
        up = (s.y - hit.y) / hit.h,
        part = this.guards(hit, s.x - d[0], s.y - d[1], s.z - d[2])
          ? 'shield'
          : r?.part === 'head'
            ? 'head'
            : up > 0.6
              ? 'chest'
              : up > 0.42
                ? 'belly'
                : 'legs';
      this.wound(s.by, hit, w, s.dist, part, s.dmg, s.x, s.y, s.z, d);
      this.burstOrb(s, d, null, hit);
    } else if (h) {
      this.burstOrb(s, d, h, null);
      this.batter(h.b, s.dmg, s.by);
    } else if (s.dist > 110 || s.x < 0 || s.z < 0 || s.x > GW * 2 || s.z > GH * 2) s.dead = true;
  }
  burstOrb(s, d, wall, struck) {
    const w = s.w,
      x = s.x - d[0] * 0.1,
      y = s.y - d[1] * 0.1,
      z = s.z - d[2] * 0.1;
    s.dead = true;
    this.emit('orbBurst', { x: s.x, y: s.y, z: s.z, d, w, m: wall?.b.m, nx: wall?.nx, ny: wall?.ny, nz: wall?.nz });
    if (w.splits)
      for (let i = 0; i < w.splits; i++) {
        const a = ((i + this.rand() * 0.6) / w.splits) * 6.283,
          u = W.bomblet.speed * (0.55 + this.rand() * 0.5),
          nx = wall?.nx || 0,
          ny = wall?.ny || 0,
          nz = wall?.nz || 0;
        this.shots.push({
          id: ++this.sid,
          w: W.bomblet,
          by: s.by,
          x: x + nx * 0.2,
          y: y + 0.15 + ny * 0.1,
          z: z + nz * 0.2,
          ox: x,
          oy: y,
          oz: z,
          vx: Math.cos(a) * u + nx * 3,
          vy: 5.2 + this.rand() * 2.6,
          vz: Math.sin(a) * u + nz * 3,
          dmg: W.bomblet.dmg,
          side: s.side,
          dist: 0,
          t: this.time,
          dead: false,
          it: s.it,
          n: 0,
          lag: 0,
        });
      }
    this.jar(s.by, x, y, z, w.blast);
    this.batterNear(x, y, z, w.blast, w.splash, s.by);
    for (const q of this.players) {
      if (!q.alive || q === struck || (q.army === s.side && q !== s.by)) continue;
      const cy = Math.max(q.y, Math.min(q.y + q.h, y)),
        dd = Math.max(0, Math.hypot(q.x - x, cy - y, q.z - z) - 0.27);
      if (dd > w.blast) continue;
      if (!this.world.clear(x, y, z, q.x, q.y + q.h * 0.6, q.z) && !this.world.clear(x, y, z, q.x, q.y + q.h - 0.15, q.z)) continue;
      const k = 1 - dd / w.blast,
        own = q === s.by,
        raw = w.splash * (0.25 + 0.75 * k) * (own ? 0.5 : 1),
        thin = this.soak(q, s.by, raw, x, y, z, w),
        r = damage(w, 0, 'chest', q, raw * thin),
        l = Math.hypot(q.x - x, q.z - z) || 1,
        out = [(q.x - x) / l, 0, (q.z - z) / l];
      if (own) {
        this.shove(q, out, (w.rocket ? 5 : 2.5) * k, null);
        if (w.rocket && this.phase !== 'freeze') {
          q.vy = Math.max(q.vy, 9.5 * k);
          q.ground = false;
        }
        this.hurt(q, q, r.hp, w.as || w.id, null, r.armor);
      } else
        this.strike(s.by, q, w, r, 'chest', q.x - out[0] * 0.25, cy > q.y + 1 ? cy : q.y + 1, q.z - out[2] * 0.25, out, w.push * 0.7 * k * thin, {
          splash: true,
        });
    }
  }
  lob(p, id, pow) {
    const d = dirOf(p.yaw, Math.min(1.5, p.pitch + 0.12)),
      e = this.eye(p),
      v = 20 * pow;
    p.nades.splice(p.nades.indexOf(id), 1);
    p.shotAt = this.time;
    this.thrown.push({
      fid: ++this.sid || (this.sid = 1),
      id,
      by: p,
      side: p.army,
      x: p.x,
      y: e,
      z: p.z,
      vx: d[0] * v + p.vx * 0.8,
      vy: d[1] * v,
      vz: d[2] * v + p.vz * 0.8,
      t: this.time,
    });
    this.emit('lob', { p, id });
    p.nadeI = Math.max(0, p.nades.findIndex(thrown));
    p.next = this.time + 0.45;
    if (!p.nades.some(thrown) || p.brain) {
      p.cur = p.prim ? 1 : p.side ? 2 : 3;
      p.drawAt = this.time + 0.25;
      p.next = this.time + 0.7;
    }
  }
  stepThrown(step) {
    for (const s of this.thrown) {
      if (s.fuse) {
        if (this.time >= s.fuse) {
          s.dead = true;
          if (s.id === 'vortex') this.open(s);
          else this.flare(s);
        }
        continue;
      }
      const dt = this.inSlowField(s.x, s.y, s.z) ? step * THICK.air : step;
      s.vy -= 15 * dt;
      const v = Math.hypot(s.vx, s.vy, s.vz);
      const h = this.world.ray(s.x - (s.vx / v) * 0.03, s.y - (s.vy / v) * 0.03, s.z - (s.vz / v) * 0.03, s.vx / v, s.vy / v, s.vz / v, v * dt + 0.05); // looks a hair behind and ahead, so nothing slips through a face it is just touching
      if (!h) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
        if (s.y < -9) s.dead = true;
        continue;
      }
      {
        const back = h.t - 0.05,
          X = s.x + (s.vx / v) * back,
          Y = s.y + (s.vy / v) * back,
          Z = s.z + (s.vz / v) * back,
          nx = h.nx * 0.08,
          ny = h.ny * 0.08,
          nz = h.nz * 0.08;
        if (!this.world.solidAt(X, Y, Z)) {
          const free = !this.world.solidAt(X + nx, Y + ny, Z + nz);
          s.x = X + (free ? nx : 0);
          s.y = Y + (free ? ny : 0);
          s.z = Z + (free ? nz : 0);
        }
      }
      // walls and ceilings only turn a grenade away; it takes a floor to set it off
      if (h.ny < 0.5 && (s.hops = (s.hops || 0) + 1) < 14) {
        const into = s.vx * h.nx + s.vy * h.ny + s.vz * h.nz,
          k = 1.5 * into;
        s.vx = (s.vx - k * h.nx) * 0.8;
        s.vy = (s.vy - k * h.ny) * (h.ny < -0.5 ? 0.8 : 0.92);
        s.vz = (s.vz - k * h.nz) * 0.8;
        if (into < -1) {
          this.emit('bounce', { x: s.x, y: s.y, z: s.z, id: s.id, n: Math.min(1, -into / 16) });
          this.noise(s, 14, 'glass', s.by.team);
        }
        continue;
      }
      if (s.id === 'bouncer' && this.skip(s, h)) continue;
      if (s.id === 'vortex') {
        s.fuse = this.time + 0.4;
        s.y += 0.75 - Math.max(0, h.ny) * 0.0;
        this.emit('arm', { x: s.x, y: s.y, z: s.z });
        this.noise(s, 26, 'glass', s.by.team);
        continue;
      }
      this.emit('pop', { x: s.x, y: s.y, z: s.z, id: s.id });
      this.noise(s, 26, 'glass', s.by.team);
      if (s.id === 'blind') {
        s.fuse = this.time + 0.32;
        s.y += 0.25;
        continue;
      }
      s.dead = true;
      // settle clouds on the ground below
      const g = this.world.ray(s.x, s.y, s.z, 0, -1, 0, 8),
        gy = g ? s.y - g.t : s.y;
      if (s.id === 'slowfield') {
        this.clouds.push({ kind: 'slowfield', x: s.x, y: gy + 0.9, z: s.z, r: 4.3, t0: this.time, t1: this.time + 7, by: s.by, acc: {} });
        this.emit('cloud', { kind: 'slowfield', x: s.x, y: gy + 0.9, z: s.z });
      } else if (s.id === 'bigfart') {
        this.clouds.push({ kind: 'bigfart', x: s.x, y: gy + 0.9, z: s.z, r: FART.r, t0: this.time, t1: this.time + 7, by: s.by, acc: {} });
        this.emit('cloud', { kind: 'bigfart', x: s.x, y: gy + 0.9, z: s.z });
      } else if (s.id === 'fire') {
        this.jar(s.by, s.x, s.y + 0.1, s.z, 5.2);
        this.batterNear(s.x, s.y, s.z, 5.2, 120, s.by);
        for (const q of this.players) {
          if (!q.alive || (q.army === s.side && q !== s.by)) continue;
          const dd = Math.hypot(q.x - s.x, q.y + 0.9 - s.y, q.z - s.z);
          if (dd > 5.2 || !(this.world.clear(s.x, s.y + 0.1, s.z, q.x, q.y + 1.1, q.z) || this.world.clear(s.x, s.y + 0.1, s.z, q.x, q.y + 1.6, q.z))) continue;
          if (this.shieldStops(q, [q.x - s.x, 0, q.z - s.z])) {
            this.emit('clang', { q, x: q.x, y: q.y + 1, z: q.z });
            continue;
          }
          const raw = 96 * (1 - (dd / 5.2) ** 1.6),
            thin = this.soak(q, s.by, raw, s.x, s.y, s.z, W.fire),
            n = raw * thin,
            arm = shieldOf(q) > 0;
          this.shove(q, [q.x - s.x, 0, q.z - s.z], 10.5 * (1 - dd / 5.2) * thin * (arm ? 1 : 1.4), null);
          this.hurt(q, s.by, Math.floor(n * (arm ? 0.6 : 1)), 'fire', null, arm ? Math.ceil(n * 0.2) : 0);
        }
        this.clouds.push({ kind: 'burn', x: s.x, y: gy, z: s.z, r: 2.3, t0: this.time, t1: this.time + 4.5, by: s.by, side: s.side, acc: {} });
        this.emit('burst', { x: s.x, y: s.y, z: s.z });
      } else if (s.id === 'herring' || (this.herringRoom && s.id === 'poison')) {
        openTin(this,s,gy);
      } else if (s.id === 'poison') {
        this.clouds.push({ kind: 'poison', x: s.x, y: gy, z: s.z, r: 3.7, t0: this.time, t1: this.time + 8, by: s.by, side: s.side, acc: {} });
        this.emit('cloud', { kind: 'poison', x: s.x, y: gy, z: s.z });
      } else {
        this.clouds.push({ kind: 'fog', x: s.x, y: gy, z: s.z, r: 3.9, t0: this.time, t1: this.time + 16, by: s.by, acc: {} });
        this.emit('cloud', { kind: 'fog', x: s.x, y: gy, z: s.z });
      }
    }
    this.thrown = this.thrown.filter((s) => !s.dead);
  }
  // everyone near a blast that is not a friend of whoever set it off
  blast(x, y, z, r, dmg, by, how, push, side = by.army) {
    this.batterNear(x, y, z, r, dmg, by);
    this.jar(by, x, y + 0.1, z, r);
    for (const q of this.players) {
      if (!q.alive || (q.army === side && q !== by)) continue;
      const D = Math.hypot(q.x - x, q.y + 0.9 - y, q.z - z);
      if (D > r || !(this.world.clear(x, y + 0.1, z, q.x, q.y + 1.1, q.z) || this.world.clear(x, y + 0.1, z, q.x, q.y + 1.6, q.z))) continue;
      if (this.shieldStops(q, [q.x - x, 0, q.z - z])) {
        this.emit('clang', { q, x: q.x, y: q.y + 1, z: q.z });
        continue;
      }
      const raw = dmg * (1 - (D / r) ** 1.7) * (q === by ? 0.5 : 1),
        thin = this.soak(q, by, raw, x, y, z, W[how]),
        n = raw * thin,
        arm = shieldOf(q) > 0;
      this.shove(q, [q.x - x, 0, q.z - z], push * (1 - D / r) * thin * (arm ? 1 : 1.4), null);
      this.hurt(q, by, Math.floor(n * (arm ? 0.64 : 1)), how, null, arm ? Math.ceil(n * 0.2) : 0);
    }
  }
  // the bouncer laughs each time it lands. True while it still has a bounce in it.
  skip(s, h) {
    s.n = (s.n || 0) + 1;
    this.emit('hop', { x: s.x, y: s.y, z: s.z, n: s.n, by: s.by });
    this.noise(s, 40, 'shot', s.by.team);
    this.blast(s.x, s.y + 0.1, s.z, 3.5, 58, s.by, 'bouncer', 7.5, s.side);
    if (s.n >= 3) {
      s.dead = true;
      return true;
    }
    if (h.nx) s.vx *= -0.75;
    if (h.nz) s.vz *= -0.75;
    s.vx *= 0.62;
    s.vz *= 0.62;
    s.vy = h.ny > 0.5 ? 6.4 : h.ny < -0.5 ? -1 : Math.max(s.vy * 0.5, 2);
    return true;
  }
  // ---------------------------------------------------------------- traps on the walls
  // where a trap would sit if p put it up now, and how far its beam would reach. Null if there is no good wall
  trapSpot(p) {
    const w = this.world,
      e = this.eye(p),
      d = dirOf(p.yaw, p.pitch),
      h = w.ray(p.x, e, p.z, ...d, TRAP.reach);
    if (!h || h.ny) return null;
    const { nx, nz } = h,
      x = p.x + d[0] * h.t + nx * 0.05,
      y = e + d[1] * h.t,
      z = p.z + d[2] * h.t + nz * 0.05,
      k = TRAP.size;
    // wall behind the whole box, and nothing in front of it
    for (const [a, b] of [
      [k, 0],
      [-k, 0],
      [0, k],
      [0, -k],
    ])
      if (!w.solidAt(x - nx * 0.07 - nz * a, y + b, z - nz * 0.07 + nx * a)) return null;
    const ax = Math.abs(nz) * k + 0.03,
      az = Math.abs(nx) * k + 0.03;
    if (w.overlap(x - ax, y - k, z - az, x + ax, y + k, z + az)) return null;
    if (this.traps.some((o) => Math.hypot(o.x - x, o.y - y, o.z - z) < k * 2.4)) return null;
    const far = w.ray(x, y, z, nx, 0, nz, TRAP.beam),
      len = far ? far.t : TRAP.beam;
    return len < 1 ? null : { x, y, z, nx, nz, len };
  }
  setTrap(p) {
    const at = this.trapSpot(p);
    if (!at) {
      this.emit('dry', { p });
      p.next = this.time + 0.3;
      return;
    }
    p.nades.splice(p.nades.indexOf('trap'), 1);
    const mine = this.traps.filter((o) => o.by === p);
    if (mine.length >= TRAP.most) this.traps = this.traps.filter((o) => o !== mine[0]);
    this.traps.push({ ...at, by: p, team: p.army, at: this.time + TRAP.arm, on: false, hit: false });
    this.emit('trapSet', { p, x: at.x, y: at.y, z: at.z });
    this.noise(p, 12, 'glass');
    p.nadeI = Math.max(0, p.nades.indexOf('trap'));
    p.next = this.time + 0.6;
    if (!p.nades.includes('trap') || p.brain) {
      p.cur = p.prim ? 1 : p.side ? 2 : 3;
      this.deploy(p);
    } else p.drawAt = this.time;
  }
  // a shot along this line sets off the enemy traps it touches, and brings down their drones.
  // That happens in stepTraps and stepDrones, when everyone is where they really are
  prick(by, x, y, z, d, len, fat = 0) {
    for (const o of this.drones.length ? [...this.traps, ...this.drones] : this.traps) {
      if (o.team === by.army) continue;
      const X = o.x - x,
        Y = o.y - y,
        Z = o.z - z,
        t = Math.max(0, Math.min(len, X * d[0] + Y * d[1] + Z * d[2]));
      if (Math.hypot(X - d[0] * t, Y - d[1] * t, Z - d[2] * t) < (o.size || TRAP.size) + fat) o.hit = true;
    }
  }
  // and so does a blast near by
  jar(by, x, y, z, r) {
    for (const o of this.traps)
      if (o.team !== by.army && Math.hypot(o.x - x, o.y - y, o.z - z) < r * 0.8 && this.world.clear(x, y, z, o.x + o.nx * 0.05, o.y, o.z + o.nz * 0.05))
        o.hit = true;
    for (const o of this.drones)
      if (o.team !== by.army && Math.hypot(o.x - x, o.y - y, o.z - z) < r * 0.8 && this.world.clear(x, y, z, o.x, o.y, o.z)) o.hit = true;
  }
  stepTraps() {
    if (!this.traps.length) return;
    for (const o of this.traps) {
      if (!o.on && this.time >= o.at) {
        o.on = true;
        this.emit('trapOn', { x: o.x, y: o.y, z: o.z });
      }
      if (o.on && !o.hit)
        o.hit = this.players.some(
          (q) =>
            q.alive &&
            q.army !== o.team &&
            Math.abs(q.y + 0.9 - o.y) < 2 &&
            Math.hypot(q.x - o.x, q.z - o.z) < o.len + 1 &&
            this.rayPlayer(q, o.x, o.y, o.z, o.nx, 0, o.nz, o.len, 0.02),
        );
    }
    const go = this.traps.filter((o) => o.hit);
    if (!go.length) return;
    this.traps = this.traps.filter((o) => !o.hit);
    for (const o of go) {
      const x = o.x + o.nx * 0.1,
        z = o.z + o.nz * 0.1;
      this.emit('trapBlow', { x, y: o.y, z, nx: o.nx, nz: o.nz, len: o.on ? o.len : 0, team: o.team });
      this.noise({ x, y: o.y, z }, 45, 'shot', o.team);
      this.blast(x, o.y, z, TRAP.r, TRAP.dmg, o.by, 'trap', TRAP.push, o.team);
    }
  }
  // ---------------------------------------------------------------- the drone
  // where a drone would start if p let it go now. Null if there is no room for it
  launchSpot(p) {
    const e = this.eye(p) - 0.05,
      k = MAYFLY.size + 0.02,
      dx = -Math.sin(p.yaw),
      dz = -Math.cos(p.yaw);
    for (const f of [0.7, 0.3, 0]) {
      const x = p.x + dx * f,
        z = p.z + dz * f;
      if (!this.world.overlap(x - k, e - 0.02, z - k, x + k, e + MAYFLY.tall + 0.02, z + k) && this.world.clear(p.x, e + 0.05, p.z, x, e + 0.05, z))
        return { x, y: e, z };
    }
    return null;
  }
  launch(p) {
    const at = p.ground && this.launchSpot(p);
    if (!at) {
      this.emit('dry', { p });
      p.next = this.time + 0.3;
      return;
    }
    p.nades.splice(p.nades.indexOf('mayfly'), 1);
    p.nadeI = 0;
    p.zoom = p.draw = 0;
    p.shotAt = this.time;
    // r and h make it a body for World. duck: the pilot stays as low as they were
    const d = {
      id: ++this.sid || (this.sid = 1),
      by: p,
      team: p.army,
      on: true,
      ...at,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: p.yaw,
      pitch: p.pitch,
      r: MAYFLY.size,
      h: MAYFLY.tall,
      size: MAYFLY.fat,
      duck: p.crouch > 0.5,
      t0: this.time,
      end: this.time + MAYFLY.life,
      hit: false,
    };
    p.fly = d;
    this.drones.push(d);
    this.emit('droneUp', { p, x: d.x, y: d.y, z: d.z });
    this.noise(p, 16, 'glass');
  }
  // One bit of flying. Forward is where you look, up and down too. True when it hits something hard.
  // Both the server and the pilot's own screen run this, so it only touches the drone
  steerDrone(d, c, dt) {
    if (d.stop) return true;
    if (c.yaw !== undefined) {
      d.yaw = c.yaw;
      d.pitch = Math.max(-1.54, Math.min(1.54, c.pitch));
    }
    const f = c.f || 0,
      s = c.s || 0,
      v = dirOf(d.yaw, d.pitch);
    let x = v[0] * f + Math.cos(d.yaw) * s,
      y = v[1] * f + (c.jump ? 0.7 : 0) - (c.duck ? 0.7 : 0),
      z = v[2] * f - Math.sin(d.yaw) * s;
    const l = Math.max(1, Math.hypot(x, y, z)) / (c.walk ? MAYFLY.slow : MAYFLY.speed),
      k = 1 - Math.exp(-dt * MAYFLY.grip);
    d.vx += (x / l - d.vx) * k;
    d.vy += (y / l - d.vy) * k;
    d.vz += (z / l - d.vz) * k;
    if (d.y > MAYFLY.top && d.vy > 0) d.vy = 0;
    return (d.stop = this.glideOn(d, this.inSlowField(d.x, d.y, d.z) ? dt * THICK.walk : dt, MAYFLY.crash));
  }
  // moves a drone through the world. A touch harder than most is a crash; a softer one just stops it that way
  glideOn(d, dt, most) {
    const n = Math.max(1, Math.ceil((Math.max(Math.abs(d.vx), Math.abs(d.vy), Math.abs(d.vz)) * dt) / 0.15));
    for (let i = 0; i < n; i++)
      for (const [ax, u] of [
        ['x', 'vx'],
        ['y', 'vy'],
        ['z', 'vz'],
      ])
        if (this.world._axis(d, ax, (d[u] * dt) / n)) {
          if (Math.abs(d[u]) > most) return true;
          d[u] = 0;
        }
    return false;
  }
  // The pilot stands still and only the drone moves. Click sets it off, right click lets go of it
  pilot(p, c, dt) {
    const d = p.fly,
      hit = this.carry(p, c, dt),
      click = c.fire && !p.wasFire && this.time > d.t0 + 0.4,
      alt = c.alt && !p.wasAlt;
    p.wasFire = c.fire;
    p.wasAlt = c.alt;
    if (!d.on) return; // the pilot died just now
    if (hit || click || this.bumps(d)) this.burstDrone(d);
    else if (alt) this.letGo(d, 'let');
  }
  // is there a foe in its way?
  bumps(d) {
    return this.players.some((q) => q.alive && q.army !== d.team && d.y < q.y + q.h + 0.1 && d.y + d.h > q.y && Math.hypot(q.x - d.x, q.z - d.z) < 0.27 + d.r);
  }
  // Nobody flies it any more, so it falls. why: 'shot', 'empty', 'let' or 'dead'
  letGo(d, why) {
    const p = d.by;
    if (!d.on) return;
    d.on = false;
    d.stop = false;
    p.fly = null;
    if (why) this.emit('droneDown', { p, why, x: d.x, y: d.y, z: d.z });
    if (p.alive) this.best(p);
  }
  burstDrone(d) {
    this.drones = this.drones.filter((o) => o !== d);
    this.emit('droneBlow', { p: d.by, x: d.x, y: d.y, z: d.z });
    this.letGo(d);
    this.noise(d, 45, 'shot');
    this.blast(d.x, d.y, d.z, MAYFLY.r, MAYFLY.dmg, d.by, 'mayfly', MAYFLY.push, d.team);
  }
  stepDrones(dt) {
    for (const d of this.drones.slice()) {
      if (d.on) {
        if (d.hit) this.letGo(d, 'shot');
        else if (this.time >= d.end) this.letGo(d, 'empty');
        else if (this.time > (d.hum || 0)) {
          d.hum = this.time + 0.7;
          this.noise(d, 13, 'step');
        }
        continue;
      }
      d.vy -= MAYFLY.fall * dt;
      if (this.glideOn(d, this.inSlowField(d.x, d.y, d.z) ? dt * THICK.walk : dt, 0) || this.bumps(d) || d.y < -9) this.burstDrone(d);
    }
  }
  open(s) {
    this.clouds.push({ kind: 'vortex', x: s.x, y: s.y, z: s.z, r: VORTEX.r, t0: this.time, t1: this.time + 2.1, by: s.by, side: s.side, acc: {} });
    this.emit('cloud', { kind: 'vortex', x: s.x, y: s.y, z: s.z });
  }
  flare(s) {
    this.emit('flare', { x: s.x, y: s.y, z: s.z });
    for (const q of this.players) {
      if (!q.alive) continue;
      const o = q.fly || q, // a pilot sees through the drone
        e = q.fly ? o.y + 0.1 : this.eye(q),
        dx = s.x - o.x,
        dy = s.y - e,
        dz = s.z - o.z,
        d = Math.hypot(dx, dy, dz);
      if (d > 32 || this.fogged(o.x, e, o.z, s.x, s.y, s.z) || !this.world.clear(s.x, s.y, s.z, o.x, e, o.z)) continue;
      const f = dirOf(o.yaw, o.pitch),
        dot = (f[0] * dx + f[1] * dy + f[2] * dz) / (d || 1);
      const look = dot > 0.6 ? 1 : dot > 0.1 ? 0.6 : 0.22,
        near = Math.max(0.25, 1 - d / 34);
      const n = 3.6 * look * near;
      if (n < 0.3) continue;
      q.blindStart = this.time;
      q.blindUntil = Math.max(q.blindUntil, this.time + n);
      q.blindBy = s.by;
      this.emit('blinded', { q, n });
      if (q.brain) q.brain.blinded(n);
    }
  }
  stepClouds(dt) {
    for (const c of this.clouds) {
      if (isStench(c)) {
        stepStench(this,c);
        continue;
      }
      if (c.kind === 'vortex' && this.time >= c.t1 - dt * 0.5 && !c.shut) {
        c.shut = true;
        c.t1 = this.time;
        this.emit('collapse', { x: c.x, y: c.y, z: c.z });
        this.noise(c, 45, 'shot', c.by.team);
        this.blast(c.x, c.y, c.z, VORTEX.bang, VORTEX.dmg, c.by, 'vortex', 9, c.side);
        continue;
      }
      if (c.kind === 'fog' || c.kind === 'slowfield' || c.kind === 'bigfart' || c.kind === 'vortex') continue;
      const grow = Math.min(1, (this.time - c.t0) / 0.7),
        poison = c.kind === 'poison';
      for (const q of this.players) {
        if (!q.alive || (q.army === c.side && q !== c.by)) continue;
        if (Math.hypot(q.x - c.x, q.z - c.z) > c.r * grow || q.y - c.y > (poison ? 2.6 : 1.2) || q.y - c.y < -2) {
          c.acc[q.id] = Math.max(0, (c.acc[q.id] || 0) - dt);
          continue;
        }
        const was = c.acc[q.id] || 0,
          now = (c.acc[q.id] = was + dt);
        if (Math.floor(was / 0.25) === Math.floor(now / 0.25)) continue;
        q.poisonAt = this.time;
        q.poisonKind = c.kind;
        this.hurt(q, c.by, poison ? Math.round(3 + Math.min(5, now * 1.4)) : 6, poison ? 'poison' : 'burn');
      }
    }
    this.clouds = this.clouds.filter((c) => this.time < c.t1);
  }
  // does smoke or gas hide the line between two points?
  fogged(ax, ay, az, bx, by, bz) {
    for (const c of this.clouds) {
      if (c.kind !== 'fog' && c.kind !== 'poison') continue;
      const age = this.time - c.t0;
      if (age < 0.5) continue;
      const r = isStench(c) ? stenchRadius(c,this.time)*.92 : c.kind === 'fog' ? c.r * 0.88 : c.r * 0.45,
        cy = c.y + 1.3;
      const dx = bx - ax,
        dy = by - ay,
        dz = bz - az,
        L = dx * dx + dy * dy + dz * dz;
      const t = Math.max(0, Math.min(1, ((c.x - ax) * dx + (cy - ay) * dy + (c.z - az) * dz) / (L || 1)));
      if (Math.hypot(ax + dx * t - c.x, (ay + dy * t - cy) * 1.2, az + dz * t - c.z) < r) return true;
    }
    return false;
  }
  // which way to look from one place to see another: [yaw, pitch]
  sight(x, y, z, X, Y, Z) {
    return [Math.atan2(x - X, z - Z), Math.atan2(Y - y, Math.hypot(X - x, Z - z))];
  }
  sees(p, q) {
    const e = this.eye(p);
    if (this.fogged(p.x, e, p.z, q.x, q.y + q.h * 0.8, q.z)) return null;
    if (this.world.clear(p.x, e, p.z, q.x, q.y + q.h * 0.68, q.z)) return 'body';
    if (this.world.clear(p.x, e, p.z, q.x, q.y + q.h - 0.13, q.z)) return 'head';
    return null;
  }
  noise(src, r, kind, team = src.team) {
    // a floor in between swallows most of it
    for (const p of this.players)
      if (p.alive && p.brain && p.team !== team && Math.hypot(p.x - src.x, p.z - src.z) + (Math.abs(p.y - (src.y || 0)) > 3.7 ? 10 : 0) < r)
        p.brain.hear(src, kind);
  }

  stepItems(dt) {
    for (const o of this.items) {
      if (!o.rest) {
        o.vy -= (o.light ? 3 : 15) * dt;
        const v = Math.hypot(o.vx, o.vy, o.vz) || 1e-6;
        const h = this.world.ray(o.x, o.y, o.z, o.vx / v, o.vy / v, o.vz / v, v * dt + 0.05);
        if (!h) {
          o.x += o.vx * dt;
          o.y += o.vy * dt;
          o.z += o.vz * dt;
          if (o.y < -9) o.rest = true;
        } else if (h.ny > 0.5) {
          o.y += (o.vy / v) * h.t + 0.04;
          o.rest = true;
        } else {
          if (h.nx) o.vx *= -0.3;
          if (h.nz) o.vz *= -0.3;
          if (h.ny) o.vy = 0;
        }
      }
      if (this.time - o.at < 0.6) continue;
      for (const p of this.players) {
        if (!p.alive || Math.hypot(p.x - o.x, p.z - o.z) > 1 || Math.abs(p.y - o.y) > 1.4) continue;
        if (this.take(p, o)) {
          o.gone = true;
          break;
        }
      }
    }
    if (this.items.some((o) => o.gone)) this.items = this.items.filter((o) => !o.gone);
  }
  take(p, o) {
    const id = o.it.id,
      w = W[id];
    if (id === 'bomb') {
      if (p.team !== 'atk') return false;
      p.bomb = true;
      this.objective = { state: 'carried', by: p };
      this.emit('bombTake', { p });
      return true;
    }
    if (id === 'bill') {
      this.pay(this.credit(p), 100);
      this.emit('pickup', { p, id });
      return true;
    }
    if (id === 'fastkit') {
      if (p.team !== 'def' || p.fast) return false;
      p.fast = true;
      this.emit('pickup', { p, id });
      return true;
    }
    if (p.brain && w.people) return false;
    if (id === 'javelin' && p.side?.id === 'javelin') {
      if (p.side.mag >= w.mag) return false;
      p.side.mag = Math.min(w.mag, p.side.mag + o.it.mag);
      this.emit('pickup', { p, id });
      return true;
    }
    const key = w.slot === 1 ? 'prim' : 'side';
    if (p[key]) return false;
    p[key] = o.it;
    this.emit('pickup', { p, id });
    if (w.slot === 1 && !p.use) {
      p.cur = 1;
      this.deploy(p);
    }
    return true;
  }
  swapItem(p) {
    // pick up what you are looking at
    let best = null,
      bd = 0.9;
    const f = dirOf(p.yaw, p.pitch),
      e = this.eye(p);
    for (const o of this.items) {
      const dx = o.x - p.x,
        dy = o.y - e,
        dz = o.z - p.z,
        d = Math.hypot(dx, dy, dz);
      if (d > 2.6 || !W[o.it.id]?.slot || o.it.id === 'bomb') continue;
      const c = (dx * f[0] + dy * f[1] + dz * f[2]) / d;
      if (c > bd) {
        bd = c;
        best = o;
      }
    }
    if (!best) return false;
    const w = W[best.it.id],
      key = w.slot === 1 ? 'prim' : 'side',
      old = p[key];
    p[key] = null;
    if (this.take(p, best)) {
      best.gone = true;
      if (old) this.drop(p, old);
      p.cur = w.slot;
      this.deploy(p);
    } else p[key] = old;
    return true;
  }

  // ---------------------------------------------------------------- mounts
  // a free place in the team's own area, away from where people start and from the last one
  pickSpot(team) {
    const b = buyZones[team],
      was = this.mountSpots[team],
      y0 = this.floor(...spawns[team][0]),
      room = 1.3;
    for (let i = 0; i < 200; i++) {
      const x = b.x0 + room + this.rand() * (b.x1 - b.x0 - room * 2),
        z = b.z0 + room + this.rand() * (b.z1 - b.z0 - room * 2),
        y = this.floor(x, z);
      if (Math.abs(y - y0) > 0.3 || this.world.overlap(x - room, y + 0.1, z - room, x + room, y + RIDING, z + room)) continue;
      if (spawns[team].some(([sx, sz]) => Math.hypot(sx - x, sz - z) < 1.6)) continue;
      if (was && Math.hypot(was.x - x, was.z - z) < 5) continue;
      return { x, y, z };
    }
    const [x, z] = spawns[team][0];
    return { x, y: y0, z };
  }
  // the place to mark on the ground while the mount is on its way
  spotOf(team) {
    const soon = this.phase === 'freeze' || (this.phase === 'live' && this.time < this.liveAt + RULES.mountAt + 0.5);
    return (soon && !this.mounts.some((m) => m.team === team) && !this.players.some((p) => p.mount === team) && this.mountSpots[team]) || null;
  }
  // the horse stands still for a moment. Your own screen works this out too, so it must only depend on p and the time
  halted(p) {
    return !!p.mount && !ANIMAL[p.mount] && !p.saddle && this.time >= p.stopAt && this.time < p.stopAt + RULES.mountStop;
  }
  // One for each team, a moment into the round. It has no health: it dies with whoever rides it.
  stepMounts() {
    for (const p of this.players) {
      if (!p.alive || !p.mount || ANIMAL[p.mount]) continue;
      const into = this.time - p.stopAt;
      if (into > 0.8 && !p.dropped) {
        p.dropped = true;
        if (!p.saddle) this.relieve(p);
      }
      if (into >= RULES.mountStop) {
        p.stopAt += RULES.mountEvery;
        p.dropped = false;
      }
    }
    if (this.mountsOut || this.phase !== 'live' || this.time < this.liveAt + RULES.mountAt) return;
    this.mountsOut = true;
    for (const team of ['atk', 'def']) {
      this.mounts.push({ team, ...this.mountSpots[team], yaw: facing[team], worn: 0, left: RULES.mountEvery, dropped: false });
    }
    this.emit('mounts');
  }
  // behind the horse, or right under it when there is a wall
  relieve(p) {
    let x = p.x + Math.sin(p.yaw) * 1.05,
      z = p.z + Math.cos(p.yaw) * 1.05;
    if (!this.world.clear(p.x, p.y + 1, p.z, x, p.y + 1, z)) {
      x = p.x;
      z = p.z;
    }
    const h = this.world.ray(x, p.y + 0.9, z, 0, -1, 0, 30);
    this.droppings.push({ x, y: h ? p.y + 0.9 - h.t : p.y, z });
    this.emit('relieve', { p });
  }
  // the free mount within reach, if any
  mountNear(p) {
    if (!p.alive || p.mount || !p.human) return null;
    let best = null,
      bd = 2.2;
    for (const m of this.mounts) {
      const d = Math.hypot(m.x - p.x, m.z - p.z);
      if (d < bd && Math.abs(m.y - p.y) < 1.2 && this.world.clear(p.x, p.y + 1, p.z, m.x, m.y + 1, m.z)) {
        bd = d;
        best = m;
      }
    }
    return best;
  }
  // The mount remembers what its shield has taken, so nobody gets a fresh one by getting off and on again
  guardOf(p) {
    return Math.max(0, (p.barding ? RULES.mountArmour : RULES.mountGuard) - p.worn);
  }
  getOn(p) {
    const m = this.mountNear(p);
    if (!m) return false;
    this.mounts = this.mounts.filter((o) => o !== m);
    p.mount = m.team;
    p.worn = m.worn;
    p.beast = m.beast || 0;
    p.keeper = m.owner;
    p.guard = ANIMAL[m.team] ? 0 : this.guardOf(p);
    p.stopAt = this.time + m.left; // getting off and on again does not start it over
    p.dropped = m.dropped;
    this.emit('ride', { p });
    return true;
  }
  // it stays beside you, as worn as it is, for anyone to take
  getOff(p) {
    if (!p.mount) return;
    const sx = Math.cos(p.yaw),
      sz = -Math.sin(p.yaw);
    let at = null;
    for (const k of [-1.1, 1.1, 0]) {
      const x = p.x + sx * k,
        z = p.z + sz * k;
      if (k && (this.world.body(p, x, p.y + 0.5, z, 1.2) || !this.world.clear(p.x, p.y + 1, p.z, x, p.y + 1, z))) continue;
      const h = this.world.ray(x, p.y + 0.6, z, 0, -1, 0, 30),
        y = h ? p.y + 0.61 - h.t : p.y;
      if (k && p.ground && Math.abs(y - p.y) > 0.6) continue;
      at = { x, y, z };
      break;
    }
    this.mounts.push({ team: p.mount, ...at, yaw: p.yaw, worn: p.worn, beast: p.beast, owner: p.keeper, left: p.stopAt - this.time, dropped: p.dropped });
    p.mount = null;
    p.guard = 0;
    p.beast = 0;
    this.emit('unride', { p });
  }

  // ---------------------------------------------------------------- the bomb
  siteAt(p) {
    for (const k in sites) if (inRect(sites[k], p.x, p.z) && Math.abs(p.y - heightOf(sites[k])) < 0.3) return k;
    return null;
  }
  // riding: would they be able to, once they get off?
  canPlant(p, riding = false) {
    return this.phase === 'live' && !p.mount === !riding && p.bomb && p.ground && this.siteAt(p);
  }
  defuseTime(p) {
    return p.fast ? RULES.defuseFast : p.kit ? RULES.defuseKit : RULES.defuse;
  }
  canDefuse(p, riding = false) {
    const r = this.objective;
    return (
      this.phase === 'planted' &&
      !p.mount === !riding &&
      p.team === 'def' &&
      r.state === 'planted' &&
      p.ground &&
      Math.hypot(p.x - r.x, p.z - r.z) < 2.1 &&
      Math.abs(p.y - r.y) < 1.2 &&
      (!r.defuser || r.defuser === p || !r.defuser.use)
    );
  }
  useAction(p, c, dt) {
    const on = c.use || (p.cur === 5 && c.fire);
    if (p.use) {
      const u = p.use;
      if (!on || (u.kind === 'defuse' && !this.canDefuse(p)) || (u.kind === 'plant' && this.phase !== 'live')) {
        this.emit('useStop', { p, kind: u.kind });
        if (this.objective.defuser === p) this.objective.defuser = null;
        p.use = null;
        p.next = this.time + 0.35;
        p.drawAt = this.time;
        return;
      }
      u.t += dt;
      p.vx *= 0.8;
      p.vz *= 0.8;
      if (u.t < u.len) return;
      p.use = null;
      p.drawAt = this.time;
      if (u.kind === 'plant') {
        p.bomb = false;
        if (p.cur === 5) this.best(p);
        this.objective = { state: 'planted', x: u.x, y: u.y, z: u.z, site: u.site, by: p, t0: this.time, end: this.time + RULES.fuse, yaw: u.yaw };
        this.phase = 'planted';
        this.pay(p, 300);
        this.emit('planted', { p, site: u.site });
      } else {
        this.objective.state = 'defused';
        this.objective.defuser = p;
        this.pay(p, 300);
        this.emit('defused', { p });
        this.finish('def', 'defused');
      }
      return;
    }
    // keep holding the key to go on and plant or defuse
    if (p.mount && c.use && !p.useLatch) {
      this.getOff(p);
      p.useLatch = true;
      return;
    }
    if (!on || p.useLatch) {
      if (!c.use) p.useLatch = false;
      if (!on) return;
    }
    if (this.canPlant(p)) {
      const d = dirOf(p.yaw, 0),
        s = sites[this.siteAt(p)];
      const x = Math.max(s.x0 + 0.5, Math.min(s.x1 - 0.5, p.x + d[0] * 0.9)),
        z = Math.max(s.z0 + 0.5, Math.min(s.z1 - 0.5, p.z + d[2] * 0.9));
      p.use = { kind: 'plant', t: 0, len: RULES.plant, x, y: p.y, z, site: this.siteAt(p), yaw: p.yaw };
      p.zoom = 0;
      p.draw = 0;
      p.reloadEnd = 0;
      this.emit('useStart', { p, kind: 'plant' });
      this.noise(p, 15, 'plant');
    } else if (this.canDefuse(p)) {
      p.use = { kind: 'defuse', t: 0, len: this.defuseTime(p) };
      this.objective.defuser = p;
      p.zoom = 0;
      p.draw = 0;
      p.reloadEnd = 0;
      this.emit('useStart', { p, kind: 'defuse' });
      this.noise(p, 26, 'defuse');
    } else if (c.use && !p.useLatch) {
      p.useLatch = true;
      if (p.human && !this.swapItem(p)) this.getOn(p);
    }
  }
  stepObjective() {
    const r = this.objective;
    if (r.state === 'carried' && r.by && !r.by.alive) this.objective = { state: 'dropped' };
    if (r.state !== 'planted' || this.time < r.end) return;
    r.state = 'done';
    this.emit('explode', { x: r.x, y: r.y, z: r.z });
    for (const q of this.players) {
      if (!q.alive) continue;
      const d = Math.hypot(q.x - r.x, q.y - r.y, q.z - r.z);
      const n = 420 * Math.max(0, 1 - d / 26) ** 2;
      if (n > 1) this.hurt(q, null, Math.floor(n * (shieldOf(q) > 0 ? 0.75 : 1)), 'bomb');
    }
    if (this.phase === 'planted') this.finish('atk', 'exploded');
  }
  place(p) {
    return zoneName(p.x, p.z, p.y);
  }
}
Object.assign(Game.prototype, gadgets, animals);
export { dirOf, GRENADES };
