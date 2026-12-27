// The photo that is stretched around the planet: public/planet.jpg. It is of a real person, so it is not in git.
// Without the file the planet gets the drawn face from portrait.js.
// To use another photo, write down below where the edge of the face, the hair and the shirt are in it, in pixels.
import { rim } from '../sim/maps/planet.js';

const load = (src) =>
  new Promise((done) => {
    const i = new Image();
    i.onload = () => done(i);
    i.onerror = () => done(null);
    i.src = src;
  });
export const photo = await load(`${import.meta.env.BASE_URL}planet.jpg`);

const W = 970, // the size of the photo that these numbers belong to
  H = 1426,
  MIDDLE = [471, 789], // what lies on top of the ball, on the bridge of the nose
  PX = [4.85, 5.1]; // pixels in a metre there, across and down
// around the skin, from the left cheek over the forehead, the right cheek and the chin
const SKIN = [
  [168, 870],
  [186, 720],
  [200, 610],
  [214, 520],
  [245, 440],
  [330, 415],
  [405, 365],
  [480, 322],
  [600, 318],
  [695, 345],
  [750, 410],
  [785, 500],
  [808, 620],
  [822, 740],
  [822, 860],
  [812, 980],
  [775, 1085],
  [700, 1180],
  [625, 1262],
  [550, 1312],
  [450, 1325],
  [365, 1298],
  [298, 1222],
  [240, 1130],
  [198, 1010],
];
// where the picture ends up behind the edge: in the hair above, in the shirt below
const HAIR = [
  [192, 560],
  [184, 470],
  [186, 375],
  [235, 275],
  [330, 200],
  [430, 155],
  [560, 135],
  [680, 160],
  [780, 235],
  [845, 320],
  [875, 420],
  [880, 520],
  [868, 610],
];
const SHIRT = [
  [900, 1090],
  [880, 1230],
  [800, 1330],
  [640, 1405],
  [300, 1390],
  [170, 1310],
  [80, 1200],
  [60, 1090],
];
// how far it is to the edge of the skin in every direction, in metres as they are at the nose
const N = 720,
  reach = (() => {
    const P = SKIN.map(([x, y]) => [(x - MIDDLE[0]) / PX[0], (y - MIDDLE[1]) / PX[1]]),
      raw = Array.from({ length: N }, (_, i) => {
        const a = (i / N) * Math.PI * 2,
          s = Math.sin(a),
          c = Math.cos(a);
        for (let k = 0; k < P.length; k++) {
          const [ax, ay] = P[k],
            [bx, by] = P[(k + 1) % P.length],
            dx = bx - ax,
            dy = by - ay,
            d = s * dy - c * dx,
            t = (ax * dy - ay * dx) / d,
            q = (ax * c - ay * s) / d;
          if (t > 0 && q >= 0 && q <= 1) return t;
        }
        return 80;
      });
    // rounded off, so nothing gets a kink
    return raw.map((_, i) => {
      let sum = 0,
        n = 0;
      for (let k = -20; k <= 20; k++) {
        const w = Math.exp(-((k / 9) ** 2));
        sum += w * raw[(i + k + N) % N];
        n += w;
      }
      return sum / n;
    });
  })();
const far = (a) => {
  const f = ((((a / (Math.PI * 2)) % 1) + 1) % 1) * N,
    i = Math.floor(f);
  return reach[i % N] + (reach[(i + 1) % N] - reach[i % N]) * (f - i);
};
// Which pixel lies at a place on the plan. True to the photo in the middle, and stretched more and more towards the edge
export function pixelAt(u, v) {
  const r = Math.hypot(u, v),
    a = Math.atan2(u, v),
    e = rim(a),
    t = Math.min(r, e),
    k = r > 1e-6 ? (t + (far(a) - e) * (t / e) ** 2.2) / r : 1;
  return [MIDDLE[0] + u * k * PX[0], MIDDLE[1] + v * k * PX[1]];
}
const on = (L, k) => {
  const f = Math.max(0, Math.min(1, k)) * (L.length - 1),
    i = Math.min(L.length - 2, Math.floor(f));
  return [0, 1].map((j) => L[i][j] + (L[i + 1][j] - L[i][j]) * (f - i));
};
// behind the edge: k goes along the hair or the shirt from one side to the other, d is metres from the edge
export function pixelBehind(u, v, shirt, k, d) {
  const from = pixelAt(u, v),
    to = on(shirt ? SHIRT : HAIR, k),
    // out to the end of the hair, and then back and forth over it
    t = ((d - 26) / 26) % 2,
    q = d < 26 ? Math.max(0, d) / 26 : 1 - 0.55 * (t < 1 ? t : 2 - t),
    e = 1 - (1 - q) ** 1.6;
  return [from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e];
}
export const uvOf = ([x, y]) => [x / W, 1 - y / H];

// a picture of the plan from above, for the map in the corner
export function flat(n, half) {
  const s = document.createElement('canvas'),
    c = document.createElement('canvas');
  s.width = W;
  s.height = H;
  c.width = c.height = n;
  const a = s.getContext('2d'),
    b = c.getContext('2d');
  a.drawImage(photo, 0, 0, W, H);
  const from = a.getImageData(0, 0, W, H).data,
    to = b.createImageData(n, n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const u = ((i + 0.5) / n - 0.5) * 2 * half,
        v = ((j + 0.5) / n - 0.5) * 2 * half;
      if (Math.hypot(u, v) > rim(Math.atan2(u, v))) continue;
      const [x, y] = pixelAt(u, v),
        k = (Math.round(y) * W + Math.round(x)) * 4;
      to.data.set([from[k], from[k + 1], from[k + 2], 255], (j * n + i) * 4);
    }
  b.putImageData(to, 0, 0);
  return c;
}
// A piece of the skin itself, evened out. Laid over the ground many times, it gives you something to see right under your feet
export function skin() {
  const n = 128,
    c = document.createElement('canvas');
  c.width = c.height = n;
  const x = c.getContext('2d', { willReadFrequently: true }),
    k = photo.width / W;
  x.drawImage(photo, 400 * k, 1180 * k, 110 * k, 110 * k, 0, 0, n, n);
  const d = x.getImageData(0, 0, n, n),
    l = Float32Array.from({ length: n * n }, (_, i) => d.data[i * 4] * 0.4 + d.data[i * 4 + 1] * 0.5 + d.data[i * 4 + 2] * 0.1);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      let sum = 0,
        m = 0;
      for (let b = Math.max(0, j - 9); b <= Math.min(n - 1, j + 9); b += 3)
        for (let a = Math.max(0, i - 9); a <= Math.min(n - 1, i + 9); a += 3) {
          sum += l[b * n + a];
          m++;
        }
      const g = 128 + (l[j * n + i] - sum / m) * 3.2,
        o = (j * n + i) * 4;
      d.data[o] = d.data[o + 1] = d.data[o + 2] = g;
    }
  x.putImageData(d, 0, 0);
  return c;
}
