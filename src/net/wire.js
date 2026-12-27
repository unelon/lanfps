// What travels between a match and the people in it. The server packs, the browser unpacks.
// Places are sent all the time; everything else only when it changes.
import { W } from '../sim/weapons.js';
const r3 = (v) => Math.round(v * 1000) / 1000,
  r4 = (v) => Math.round(v * 1e4) / 1e4,
  gun = (o) => (o ? [o.id, o.mag, o.res] : 0);
export const KEYS = { duck: 1, walk: 2, jump: 4, fire: 8, alt: 16, reload: 32, use: 64, fly: 128 };
export const bits = (c) => {
  let n = 0;
  for (const k in KEYS) if (c[k]) n |= KEYS[k];
  return n;
};
export const unbits = (n, c = {}) => {
  for (const k in KEYS) c[k] = !!(n & KEYS[k]);
  return c;
};

// the slow side of a player: what they carry and how they are
export const slow = (p, t) => ({
  n: p.name,
  q: p.squad,
  hu: +p.human,
  b: +!!p.brain,
  al: +p.alive,
  hp: p.hp,
  ar: p.armor,
  mt: p.mount || 0,
  be: p.beast || 0,
  ag: +!!p.anti,
  gv: p.grav,
  gu: p.guard || 0,
  st: r3(p.stopAt || 0),
  he: +p.helm,
  cx: +p.kit,
  sa: +p.saddle,
  ba: +p.barding,
  fk: +!!p.fast,
  bc: p.crates,
  tu: p.turrets,
  bi: p.buildI || 0,
  cm: p.charm ? [r3(p.charm.until), p.charm.h.id] : 0,
  pr: gun(p.prim),
  sd: gun(p.side),
  po: p.nades,
  cu: p.cur,
  la: p.last,
  pi: p.nadeI,
  mo: p.money,
  li: p.lives || 0,
  k: p.k,
  d: p.d,
  a: p.a,
  hs: p.hs,
  de: Math.round(p.dealt),
  ch: +p.bomb,
  zo: p.zoom,
  nx: r3(p.next),
  rs: r3(p.reloadStart || 0),
  re: r3(p.reloadEnd),
  sh: r3(p.shotAt),
  hv: +!!p.heavy,
  da: r3(p.drawAt),
  dd: r3(p.deadAt),
  sl: r3(p.slowUntil),
  pa: r3(p.poisonAt),
  pk: p.poisonKind || 0,
  bs: r3(p.blindStart),
  bu: r3(p.blindUntil),
  jo: p.jolt ? { t: r3(p.jolt.t), x: r3(p.jolt.x), z: r3(p.jolt.z), k: r3(p.jolt.k), head: p.jolt.head } : 0,
  fa: p.fall ? { x: r3(p.fall.x), z: r3(p.fall.z), d: r3(p.fall.d), k: r3(p.fall.k) } : 0,
  us: p.use ? { kind: p.use.kind, t0: Math.round((t - p.use.t) * 10) / 10, len: p.use.len } : 0,
  dr: p.driver ? p.driver.id : -1,
  pg: p.ping ?? -1,
});
const undo = {
  n: 'name',
  q: 'raw',
  hp: 'hp',
  ar: 'armor',
  mt: 'mount',
  be: 'beast',
  gv: 'grav',
  gu: 'guard',
  st: 'stopAt',
  cu: 'cur',
  la: 'last',
  pi: 'nadeI',
  po: 'nades',
  mo: 'money',
  li: 'lives',
  k: 'k',
  d: 'd',
  a: 'a',
  hs: 'hs',
  de: 'dealt',
  zo: 'zoom',
  nx: 'next',
  rs: 'reloadStart',
  re: 'reloadEnd',
  sh: 'shotAt',
  da: 'drawAt',
  dd: 'deadAt',
  sl: 'slowUntil',
  pa: 'poisonAt',
  pk: 'poisonKind',
  bs: 'blindStart',
  bu: 'blindUntil',
  pg: 'ping',
  bc: 'crates',
  tu: 'turrets',
  bi: 'buildI',
};
const yes = { hu: 'human', b: 'brain', al: 'alive', he: 'helm', cx: 'kit', fk: 'fast', ag: 'anti', sa: 'saddle', ba: 'barding', ch: 'bomb', hv: 'heavy' };
export function patch(p, d, byId) {
  for (const k in d) {
    const v = d[k];
    if (undo[k]) p[undo[k]] = v;
    else if (yes[k]) p[yes[k]] = !!v;
    else if (k === 'pr') p.prim = v ? { id: v[0], mag: v[1], res: v[2] } : null;
    else if (k === 'sd') p.side = v ? { id: v[0], mag: v[1], res: v[2] } : null;
    else if (k === 'jo') p.jolt = v || null;
    else if (k === 'fa') p.fall = v || null;
    else if (k === 'us') p.use = v ? { ...v, t: 0 } : null;
    else if (k === 'cm') p.charm = v ? { until: v[0], h: byId(v[1]) } : null;
    else if (k === 'dr') p.driver = v < 0 ? null : byId(v);
  }
}
// the quick side: where they are and where they look
export const quick = (p) => [
  p.id,
  r3(p.x),
  r3(p.y),
  r3(p.z),
  r3(p.yaw),
  r3(p.pitch),
  r3(p.vx),
  r3(p.vz),
  r3(p.h),
  r3(p.crouch),
  +p.ground,
  r4(p.punchP),
  r4(p.punchY),
  r3(p.draw),
];
// a drone, as its pilot needs it
const AIR = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw', 'pitch'];
export const own = (p) => [
  p.x,
  p.y,
  p.z,
  p.vx,
  p.vy,
  p.vz,
  p.h,
  p.crouch,
  +p.ground,
  +p.wasJump,
  p.punchP,
  p.punchY,
  p.heat,
  p.stepAcc,
  ...(p.fly ? AIR.map((k) => p.fly[k]) : []),
];
export function setOwn(p, m) {
  [p.x, p.y, p.z, p.vx, p.vy, p.vz, p.h, p.crouch] = m;
  p.ground = !!m[8];
  p.wasJump = !!m[9];
  p.punchP = m[10];
  p.punchY = m[11];
  p.heat = m[12];
  p.stepAcc = m[13];
  if (p.fly && m.length > 14) {
    AIR.forEach((k, i) => (p.fly[k] = m[14 + i]));
    p.fly.stop = false;
  }
}
export const shot = (s) => [s.id, s.w.id, s.by.id, r3(s.x), r3(s.y), r3(s.z), r3(s.vx), r3(s.vy), r3(s.vz), r3(s.t), r3(s.dist)];
export const nade = (s) => [s.fid, s.id, s.by.id, r3(s.x), r3(s.y), r3(s.z), r3(s.vx), r3(s.vy), r3(s.vz), r3(s.fuse || 0)];
export const drone = (d) => [
  d.id,
  d.by.id,
  +d.on,
  r3(d.x),
  r3(d.y),
  r3(d.z),
  r3(d.vx),
  r3(d.vy),
  r3(d.vz),
  r3(d.yaw),
  r3(d.pitch),
  r3(d.t0),
  r3(d.end),
  +d.duck,
];

// things that happen: people become their number, weapons their name
export function packEvent(e) {
  const o = {};
  for (const k in e) {
    const v = e[k];
    if (v === undefined) continue;
    if (v && v._g) o[k] = { p: v.id };
    else if (k === 'w' && v?.id) o[k] = v.id;
    else if (typeof v === 'number') o[k] = r4(v);
    else if (Array.isArray(v)) o[k] = v.map((x) => (typeof x === 'number' ? r4(x) : Array.isArray(x) ? x.map(r4) : x));
    else if (v === null || typeof v !== 'object') o[k] = v;
  }
  return o;
}
export function openEvent(o, byId) {
  for (const k in o) {
    const v = o[k];
    if (k === 'w') o[k] = W[v];
    else if (v && typeof v === 'object' && 'p' in v) o[k] = byId(v.p);
  }
  return o;
}
