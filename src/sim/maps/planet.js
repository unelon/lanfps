// A planet that is a face. The plan is flat, like every map, and sim/ball.js lays it around a ball: the nose is on top, the chin
// is where the attackers start, the forehead is where the defenders start, and a bomb goes on an eyeball.
// Places are written as [across, down] in metres from the nose, and `at` moves them onto the plan.
import { Kit, toSun } from '../kit.js';
import { MID } from '../ball.js';
import { setup as hazards } from '../hazards.js';

export const id = 'planet';
export const name = 'Face Planet';
export const about = 'A huge round face. Mind the beer cans, the sausages and the old ladies';
export const size = [132, 132]; // in cells of 2 metres
export const top = 14; // the highest place anyone can walk
export const gravity = 11; // it pulls towards the middle of the planet, a little weaker than at home
export const EDGE = 124; // where the face ends
export const setup = hazards;

const at = ([u, v, ...h]) => [u + MID, v + MID, ...h],
  cell = (n) => Math.round((n + MID) / 2),
  zone = (name, u0, v0, u1, v1) => [name, [cell(u0), cell(v0), cell(u1), cell(v1)], 0, 'skin'];
export const carves = [
  zone('Cheek', -MID, -MID, MID, MID),
  zone('Forehead', -80, -90, 80, -40),
  zone('Left Brow', -62, -42, -12, -26),
  zone('Right Brow', 12, -42, 62, -26),
  zone('Left Eye', -56, -26, -14, 6),
  zone('Right Eye', 14, -26, 56, 6),
  zone('Nose', -14, -26, 14, 30),
  zone('Moustache', -34, 30, 34, 44),
  zone('Mouth', -46, 38, 46, 62),
  zone('Chin', -36, 62, 36, 124),
];

// ------------------------------------------------------------ the shape of the face
const smooth = (a, b, x) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  },
  bump = (u, v, r) => Math.exp(-(u * u + v * v) / (r * r));
export const EYE = { u: 34, v: -10, a: 19, b: 12.5 };
export const browLine = (u) => -35 + ((Math.abs(u) - 36) / 23) ** 2 * 6;
export const mouthLine = (u) => 54 - (u / 44) ** 2 * 14;
// 1 is the edge of the eyeball
export const eyeAt = (u, v) => Math.hypot((Math.abs(u) - EYE.u) / EYE.a, (v - EYE.v) / EYE.b);
export function height(u, v) {
  const w = Math.abs(u);
  // the nose: a ridge you can walk up from between the eyes, and wings at its foot
  const ridge = 8.6 * smooth(-34, 20, v) * (1 - smooth(20, 28, v)),
    wide = 5 + 9 * smooth(-26, 18, v);
  let h = ridge * (1 - smooth(2.4, wide, w));
  h = Math.max(h, 3.4 * bump(w - 11, v - 19, 5.5));
  // eyeballs with a flat top, and the lids around them
  const e = eyeAt(u, v);
  h = Math.max(h, 1 - smooth(0.76, 1, e));
  h += 0.6 * Math.exp(-(((e - 1.28) / 0.13) ** 2)) * (1 - smooth(14, 8, w));
  // brows
  if (w > 10 && w < 62) h += 1.3 * Math.exp(-(((v - browLine(u)) / 4) ** 2)) * smooth(62, 54, w) * smooth(10, 16, w);
  // lips
  if (w < 46) {
    const m = v - mouthLine(u),
      k = smooth(46, 34, w);
    h += k * (1.4 * Math.exp(-(((m + 4) / 2.7) ** 2)) + 1.8 * Math.exp(-(((m - 4.4) / 2.9) ** 2)));
  }
  h += 2.4 * bump(w - 64, v - 26, 20); // cheeks
  h += 1.2 * bump(u, v - 108, 11); // chin
  return Math.max(0, h);
}
// where hair begins. It hangs lower on one side of the forehead
export function hairy(u, v) {
  if (v > 60) return false;
  const j = Math.sin(u * 0.43) * 1.6 + Math.sin(u * 1.13 + 2) * 0.9,
    fringe = u < -18 ? 19 * smooth(-18, -34, u) * smooth(-92, -66, u) : 0;
  return (u / 111) ** 2 + ((v - 8) / (v < 8 ? 92 - fringe + j : 210)) ** 2 > 1;
}
export const open = (u, v) => Math.hypot(u, v) < EDGE && !hairy(u, v);

// ------------------------------------------------------------ the places that matter
const box = (u0, v0, u1, v1) => ({ x0: u0 + MID, z0: v0 + MID, x1: u1 + MID, z1: v1 + MID });
export const sites = {
  A: { name: 'the left eye', ...box(-41, -16, -27, -4), center: at([-34, -10, 1]) },
  B: { name: 'the right eye', ...box(27, -16, 41, -4), center: at([34, -10, 1]) },
};
const row = (v, ...U) => U.map((u) => at([u, v]));
export const spawns = {
  atk: [...row(82, -12, -6, 0, 6, 12), ...row(87, -9, -3, 3, 9)],
  def: [...row(-64, -10, -5, 0, 5, 10), ...row(-59, -7, -2, 3, 8)],
};
export const facing = { atk: 0, def: Math.PI };
export const buyZones = { atk: box(-24, 74, 24, 96), def: box(-22, -72, 22, -50) };
export const sunDir = toSun(-0.42, 1, 0.3);

const flip = ([u, v, ...h]) => [-u, v, ...h],
  put = (L) => L.map(({ p, l }) => ({ p: at(p), l: at(l) })),
  east = (L) => L.map(({ p, l }) => ({ p: flip(p), l: flip(l) }));
const guard = [
    { p: [-34, -27], l: [-50, 14] },
    { p: [-56, -18], l: [-56, 20] },
    { p: [-17, -17], l: [-26, 18] },
    { p: [-46, 0], l: [-58, 26] },
    { p: [-24, -2], l: [-22, 26] },
  ],
  keep = [
    { p: [-36, -28], l: [-34, -10] },
    { p: [-58, -14], l: [-36, -10] },
    { p: [-44, 8], l: [-34, -8] },
    { p: [-22, 7], l: [-32, -8] },
    { p: [-18, -24], l: [-30, -12] },
  ];
export const holds = {
  def: {
    A: put(guard),
    B: put(east(guard)),
    M: put([
      { p: [0, -16], l: [0, 14] },
      { p: [-20, 22], l: [-20, 44] },
      { p: [20, 22], l: [20, 44] },
      { p: [0, 33], l: [0, 48] },
    ]),
  },
  atk: { A: put(keep), B: put(east(keep)) },
};
const ways = [
    ['Cheek', [-58, 58], [-60, 14]],
    ['Smile', [-14, 68], [-24, 38], [-26, 12]],
    ['Moustache', [18, 68], [14, 36], [-22, 32]],
  ],
  lob = [
    [-34, -10],
    [-46, -14],
    [-24, -18],
    [-34, -24],
    [-44, 4],
  ];
const way = (f) => ways.map(([name, ...w]) => ({ name, w: w.map((p) => at(f(p))) }));
export const routes = { A: way((p) => p), B: way(flip) };
export const lobs = { A: lob.map(at), B: lob.map((p) => at(flip(p))) };

// ------------------------------------------------------------ building it
// Everything that grows on the face. The picture is drawn from the same list: [kind, u, v, half width, height, turn]
export const props = [];
export function build() {
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const K = new Kit(carves),
    N = MID * 2;
  // The ground: a pillar for every square metre, joined where neighbours are the same height
  const h = new Float32Array(N * N).fill(-1);
  for (let z = 0; z < N; z++)
    for (let x = 0; x < N; x++) if (open(x + 0.5 - MID, z + 0.5 - MID)) h[z * N + x] = Math.round(height(x + 0.5 - MID, z + 0.5 - MID) * 10) / 10;
  const used = new Uint8Array(N * N),
    kind = (u, v) => (eyeAt(u, v) < 1 ? 'eye' : 'skin');
  for (let z = 0; z < N; z++)
    for (let x = 0; x < N; x++) {
      const k = z * N + x,
        y = h[k];
      if (y < 0 || used[k]) continue;
      let x1 = x,
        z1 = z + 1;
      const same = (i) => h[i] === y && !used[i];
      while (x1 < N && same(z * N + x1) && x1 - x < 14) x1++;
      grow: while (z1 < N && z1 - z < 14) {
        for (let q = x; q < x1; q++) if (!same(z1 * N + q)) break grow;
        z1++;
      }
      for (let a = z; a < z1; a++) for (let q = x; q < x1; q++) used[a * N + q] = 1;
      K.box(x, -3, z, x1, y, z1, kind(x + 0.5 - MID, z + 0.5 - MID), { v: false, floor: true });
    }
  // the edge of the world: hair, and the collar of a shirt under the chin
  for (let z = 0; z < N; z += 2)
    for (let x = 0; x < N; x += 2) {
      const u = x + 1 - MID,
        v = z + 1 - MID;
      let in_ = 0,
        near = 0;
      for (let a = -2; a < 4; a++)
        for (let b = -2; b < 4; b++) {
          const o = h[(z + a) * N + x + b] >= 0 && x + b >= 0 && x + b < N;
          near += o;
          if (a >= 0 && a < 2 && b >= 0 && b < 2) in_ += o;
        }
      if (near && in_ < 4) K.box(x, -3, z, x + 2, 16, z + 2, hairy(u, v) ? 'hair' : 'cloth', { v: false, wall: true });
    }
  // things to hide behind, never on a place somebody needs
  const keepOut = [
      ...spawns.atk,
      ...spawns.def,
      ...Object.values(holds).flatMap((t) => Object.values(t).flatMap((L) => L.map((q) => q.p))),
      ...['A', 'B'].flatMap((s) => [...routes[s].flatMap((r) => r.w), ...lobs[s]]),
    ],
    free = (u, v, r) =>
      open(u - r - 1, v) &&
      open(u + r + 1, v) &&
      open(u, v - r - 1) &&
      !keepOut.some(([x, z]) => Math.hypot(x - u - MID, z - v - MID) < r + 1.5) &&
      !props.some((q) => Math.hypot(q[1] - u, q[2] - v) < q[3] + r + 1);
  props.length = 0;
  const add = (kind, u, v, r, tall, m, o = {}) => {
    if (!free(u, v, r)) return;
    const y = height(u, v);
    props.push([kind, u, v, r, tall, rand() * 6.283, y]);
    if (kind === 'mole') {
      // round enough: two boxes crosswise, and a smaller one on top
      K.at(u + MID, v + MID, y - 0.6, r * 1.9, tall * 0.72 + 0.6, r * 1.3, m, { v: false, ...o });
      K.at(u + MID, v + MID, y - 0.6, r * 1.3, tall * 0.72 + 0.6, r * 1.9, m, { v: false, ...o });
      K.at(u + MID, v + MID, y - 0.6, r * 1.1, tall + 0.6, r * 1.1, m, { v: false, ...o });
    } else K.at(u + MID, v + MID, y - 0.6, r * 2, tall + 0.6, r * 2, m, { v: false, ...o });
  };
  const both = (f) => {
    f(1);
    f(-1);
  };
  // beer crates: shots go through them at half the damage
  both((s) => {
    for (const [u, v, k] of [
      [24, -9, 1],
      [44, -14, 0.8],
      [38, -2, 0.8],
      [48, -24, 1],
      [30, 14, 1],
      [66, 6, 1],
      [52, 34, 1],
      [10, 44, 0.8],
      [22, 74, 1],
      [70, 44, 1],
      [16, -46, 1],
      [30, 90, 1],
    ])
      add('crate', u * s, v, k, k * 2, 'crate', { k: 'wood' });
  });
  // moles, as big as boulders
  for (const [u, v, r, t] of [
    [-6, -44, 2.6, 1.9],
    [27, -52, 2.2, 1.5],
    [48, -58, 1.8, 1.3],
    [-24, 24, 2, 1.7],
    [-74, -4, 2.8, 2.2],
    [76, 16, 2.4, 1.8],
    [62, 58, 2.6, 2],
    [-66, 40, 2.4, 1.7],
    [-88, 28, 3, 2.4],
    [90, 44, 2.6, 2],
    [44, 74, 2.2, 1.6],
    [-42, 76, 2.6, 2.1],
    [92, -14, 3, 2.3],
    [8, 70, 1.8, 1.2],
  ])
    add('mole', u, v, r, t, 'mole');
  // the brows are hedges with gaps in them
  both((s) => {
    for (let u = 15; u < 58; u += 2.1)
      if (Math.floor((u - 15) / 2.1) % 6 !== 4)
        for (const d of [-1.4, 1.2]) add('brow', (u + d * 0.4) * s, browLine(u) + d * 1.3, 0.5, 2.3 + rand() * 0.8, 'hair');
  });
  // lashes
  both((s) => {
    for (let a = -2.7; a < -0.4; a += 0.24)
      add('lash', (EYE.u + Math.cos(a) * EYE.a * 1.3) * s, EYE.v + Math.sin(a) * EYE.b * 1.34, 0.22, 2.2 + rand() * 0.6, 'hair');
  });
  // stubble on the chin, along the jaw and over the lip
  for (let i = 0; i < 520; i++) {
    const u = (rand() - 0.5) * 190,
      v = 28 + rand() * 94,
      lip = Math.abs(u) < 36 && v > 31 && v < mouthLine(u) - 8,
      jaw = Math.hypot(u, v - 20) > 58 && v > 44 && v > mouthLine(u) + 9;
    if (lip || jaw) add('stubble', u, v, 0.24, 1 + rand() * 1.5, 'hair');
  }
  return K.finish();
}
export { MID };
