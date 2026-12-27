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
export const mouthLine = (u) => 54 - (u / 40) ** 2 * 7;
// 1 is the edge of the eyeball
export const eyeAt = (u, v) => Math.hypot((Math.abs(u) - EYE.u) / EYE.a, (v - EYE.v) / EYE.b);
export function height(u, v) {
  const w = Math.abs(u);
  // the nose: a ridge you can walk up from between the eyes, and wings at its foot
  const ridge = 8.6 * smooth(-34, 22, v) * (1 - smooth(25, 35, v)),
    wide = 5 + 13 * smooth(-26, 20, v);
  let h = ridge * (1 - smooth(2.4, wide, w));
  h = Math.max(h, 3.4 * bump(w - 15, v - 25, 6));
  // eyeballs with a flat top, and the lids around them
  const e = eyeAt(u, v);
  h = Math.max(h, 1 - smooth(0.76, 1, e));
  h += 0.6 * Math.exp(-(((e - 1.28) / 0.13) ** 2)) * (1 - smooth(14, 8, w));
  // brows
  if (w > 10 && w < 62) h += 2.1 * Math.exp(-(((v - browLine(u)) / 4.2) ** 2)) * smooth(62, 54, w) * smooth(10, 16, w);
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
// how far the face goes in a direction. 0 is towards the chin
export const rim = (a) => {
  const c = Math.cos(a);
  return 1 / Math.hypot(Math.sin(a) / 114, c / (c > 0 ? EDGE - 4 : 80));
};
export const open = (u, v) => Math.hypot(u, v) < rim(Math.atan2(u, v));
export const hairy = (u, v) => v < 62 && !open(u, v);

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
      { p: [0, 41], l: [0, 56] },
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
// Everything that stands on the face. The picture is made from the same list: [kind, u, v, half width, height, turn, ground]
export const props = [];
export function build() {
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
  // Beer crates: shots go through them at half the damage. Nothing else stands on the face, so that you can see it
  for (const s of [-1, 1])
    for (const [u, v, k] of [
      [24, -9, 1],
      [44, -14, 0.8],
      [38, -2, 0.8],
      [48, -24, 1],
      [31, 14, 1],
      [66, 6, 1],
      [52, 34, 1],
      [10, 46, 0.8],
      [22, 74, 1],
      [70, 44, 1],
      [16, -46, 1],
      [34, -52, 1.2],
      [30, 90, 1],
      [6, 70, 0.8],
      [44, 66, 1.2],
      [84, 24, 1.2],
      [80, -12, 1],
      [92, 2, 1],
      [66, -34, 1],
      [58, 74, 1],
      [36, 32, 0.8],
      [56, 18, 0.8],
      [8, -30, 0.8],
      [88, 46, 1],
    ]) {
      if (!free(u * s, v, k)) continue;
      const y = height(u, v);
      props.push(['crate', u * s, v, k, k * 2, 0, y]);
      K.at(u * s + MID, v + MID, y - 0.6, k * 2, k * 2 + 0.6, k * 2, 'crate', { v: false, k: 'wood' });
    }
  return K.finish();
}
export { MID };
