// A drawing of the face, made in code. It is on the toilet paper, and on the planet when there is no photo (see photo.js).
// One unit is a metre, 0, 0 is the nose.
import { MID } from '../sim/ball.js';
import { EYE, rim, browLine, mouthLine } from '../sim/maps/planet.js';

let seed = 11;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
  some = (a, b) => a + rand() * (b - a);
// ------------------------------------------------------------ the drawing. One unit is a metre, 0, 0 is the nose
function drawFace(x) {
  const oval = (u, v, a, b, fill, turn = 0) => {
      x.fillStyle = fill;
      x.beginPath();
      x.ellipse(u, v, a, b, turn, 0, 7);
      x.fill();
    },
    glow = (u, v, r, col, k = 1) => {
      const g = x.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, `rgba(${col})`);
      g.addColorStop(1, `rgba(${col.split(',').slice(0, 3)},0)`);
      x.save();
      x.translate(u, v);
      x.scale(1, k);
      x.fillStyle = g;
      x.beginPath();
      x.arc(0, 0, r, 0, 7);
      x.fill();
      x.restore();
    },
    line = (pts, w, col) => {
      x.strokeStyle = col;
      x.lineWidth = w;
      x.beginPath();
      pts.forEach(([u, v], i) => (i ? x.lineTo(u, v) : x.moveTo(u, v)));
      x.stroke();
    },
    curve = (a, b, c, w, col) => {
      x.strokeStyle = col;
      x.lineWidth = w;
      x.beginPath();
      x.moveTo(...a);
      x.quadraticCurveTo(...b, ...c);
      x.stroke();
    };
  x.lineCap = x.lineJoin = 'round';
  x.fillStyle = '#d99873';
  x.fillRect(-MID, -MID, MID * 2, MID * 2);
  glow(0, -20, 90, '236,178,140,.75');
  glow(-90, 30, 70, '160,84,66,.4', 1.6);
  glow(92, 30, 70, '160,84,66,.4', 1.6);
  // the warm light on one side
  glow(34, -40, 74, '247,126,52,.42', 1.3);
  glow(16, 60, 50, '247,126,52,.22');
  glow(-60, 24, 34, '205,62,58,.5', 0.8);
  glow(60, 24, 34, '214,66,52,.5', 0.8);
  glow(0, 20, 17, '214,82,62,.4');
  // stubble
  glow(0, 104, 64, '88,58,46,.5', 0.75);
  glow(0, 36, 34, '88,58,46,.4', 0.32);
  glow(-74, 70, 34, '88,58,46,.3');
  glow(74, 70, 34, '88,58,46,.3');
  for (let i = 0; i < 12000; i++) {
    const u = some(-105, 105),
      v = some(26, 128),
      lip = Math.abs(u) < 40 && v > 29 && v < mouthLine(u) - 7,
      jaw = Math.hypot(u, v - 14) > 52 && v > 48 && v > mouthLine(u) + 10;
    if (lip || jaw) oval(u, v, some(0.1, 0.24), some(0.2, 0.6), 'rgba(52,32,26,.55)', some(-0.5, 0.5));
  }
  // lines of a wide smile
  for (const s of [-1, 1]) {
    curve([16 * s, 24], [40 * s, 26], [53 * s, 52], 1.6, 'rgba(132,58,44,.55)');
    curve([49 * s, 36], [56 * s, 42], [52 * s, 51], 1.2, 'rgba(110,46,38,.6)');
    for (const k of [-6, 0, 6])
      curve([(58 + Math.abs(k) * 0.3) * s, -12 + k * 0.7], [66 * s, -12 + k], [(75 - Math.abs(k)) * s, -13 + k * 2], 0.7, 'rgba(140,66,50,.55)');
    curve([18 * s, 5], [36 * s, 13], [56 * s, 2], 1, 'rgba(140,66,50,.5)');
  }
  for (const [v, a] of [
    [-50, 34],
    [-56, 28],
  ])
    curve([-a, v], [0, v + 5], [a, v - 1], 0.7, 'rgba(150,76,54,.45)');
  // eyes: brown, glancing to one side
  for (const s of [-1, 1]) {
    const u = EYE.u * s,
      v = EYE.v;
    glow(u, v, 27, '120,50,40,.5', 0.7);
    oval(u, v, EYE.a, EYE.b, '#f3ece2');
    x.save();
    x.beginPath();
    x.ellipse(u, v, EYE.a, EYE.b, 0, 0, 7);
    x.clip();
    for (let i = 0; i < 22; i++) {
      const a = some(0, 6.283),
        c = Math.cos(a),
        d = Math.sin(a),
        e = some(-0.2, 0.2);
      line(
        [
          [u + c * EYE.a, v + d * EYE.b],
          [u + (c + e) * EYE.a * 0.86, v + (d - e) * EYE.b * 0.86],
          [u + c * EYE.a * 0.74, v + d * EYE.b * 0.74],
        ],
        0.16,
        'rgba(196,60,52,.55)',
      );
    }
    const iu = u - 2.6,
      iv = v - 0.6;
    oval(iu, iv, 10.4, 10.4, '#2f1a10');
    oval(iu, iv, 9.6, 9.6, '#6b3d20');
    for (let i = 0; i < 80; i++) {
      const a = some(0, 6.283),
        r = some(6, 9.4);
      line(
        [
          [iu + Math.cos(a) * 4, iv + Math.sin(a) * 4],
          [iu + Math.cos(a) * r, iv + Math.sin(a) * r],
        ],
        0.3,
        i % 2 ? 'rgba(168,104,54,.6)' : 'rgba(58,30,16,.55)',
      );
    }
    oval(iu, iv, 4.6, 4.6, '#0d0807');
    oval(iu + 3.6, iv - 4, 1.9, 1.5, 'rgba(255,250,240,.95)');
    oval(iu - 3, iv + 4, 0.9, 0.7, 'rgba(255,250,240,.6)');
    glow(u, v - EYE.b, EYE.a, '60,24,20,.55', 0.35);
    x.restore();
    x.strokeStyle = '#341a14';
    x.lineWidth = 1.7;
    x.beginPath();
    x.ellipse(u, v, EYE.a + 0.4, EYE.b + 0.4, 0, Math.PI * 1.02, Math.PI * 1.98);
    x.stroke();
    x.strokeStyle = 'rgba(120,54,44,.75)';
    x.lineWidth = 0.8;
    x.beginPath();
    x.ellipse(u, v, EYE.a + 0.4, EYE.b + 0.4, 0, 0, Math.PI);
    x.stroke();
    x.beginPath();
    x.ellipse(u, v - 0.6, EYE.a * 1.2, EYE.b * 1.42, 0, Math.PI * 1.1, Math.PI * 1.9);
    x.stroke();
    // brows
    for (let i = 0; i < 900; i++) {
      const w = some(12, 60),
        t = Math.min(1, (w - 10) / 9, (62 - w) / 16) * 4.6,
        o = some(-1, 1) * t,
        q = browLine(w) + o;
      line(
        [
          [w * s, q + 1],
          [(w + some(1.4, 3.4)) * s, q - some(-0.4, 2.2)],
        ],
        some(0.25, 0.55),
        i % 5 ? 'rgba(43,27,20,.85)' : 'rgba(88,56,38,.8)',
      );
    }
    // nostrils
    glow(8.6 * s, 25, 7, '70,22,18,.6', 0.7);
    oval(8 * s, 26.4, 4.2, 2.1, '#3a1512', -0.25 * s);
  }
  glow(-3, 10, 7, '255,226,200,.55', 2.2);
  // the mouth: closed, from one cheek to the other
  const lips = (from, to, fill) => {
    x.fillStyle = fill;
    x.beginPath();
    for (let u = -44; u <= 44; u++) x.lineTo(u, mouthLine(u) + from * (1 - (u / 45) ** 2) ** 0.6 * (from < -5 ? 1 - 0.24 * Math.exp(-((u / 5) ** 2)) : 1));
    for (let u = 44; u >= -44; u--) x.lineTo(u, mouthLine(u) + to);
    x.fill();
  };
  lips(-6.6, 0, '#bd5f56');
  lips(8, 0, '#d47b70');
  glow(0, 60, 22, '255,190,176,.5', 0.16);
  line(
    Array.from({ length: 95 }, (_, i) => [i - 47, mouthLine(i - 47)]),
    1.1,
    '#5e211d',
  );
  curve([-20, 71], [0, 75], [20, 71], 1.4, 'rgba(110,52,40,.45)');
}
export function canvas(n, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  draw(c.getContext('2d'), n);
  return c;
}
let sheet = null;
export const face = () =>
  (sheet ||= canvas(2048, (x, n) => {
    x.setTransform(n / (MID * 2), 0, 0, n / (MID * 2), n / 2, n / 2);
    drawFace(x);
  }));
// the whole head, small: on the toilet paper and on the map in the corner
let head = null;
export const portrait = () =>
  (head ||= canvas(512, (x, n) => {
    const s = n / (MID * 2.12);
    x.setTransform(s, 0, 0, s, n / 2, n / 2);
    const oval = (u, v, a, b, f) => {
      x.fillStyle = f;
      x.beginPath();
      x.ellipse(u, v, a, b, 0, 0, 7);
      x.fill();
    };
    for (const s of [-1, 1]) {
      oval(118 * s, 0, 15, 30, '#c98261');
      oval(119 * s, 0, 8, 19, '#a95f48');
    }
    oval(0, -16, 121, 116, '#2b1c15');
    x.save();
    x.beginPath();
    for (let a = 0; a < 6.283; a += 0.02) {
      const r = rim(a);
      x.lineTo(Math.sin(a) * r * 0.97, Math.cos(a) * r);
    }
    x.clip();
    x.drawImage(face(), -MID, -MID, MID * 2, MID * 2);
    x.restore();
  }));
