// Every weapon is a fruit or a turd. All of them are made here, in code, in metres, pointing to -z like the plain ones in weapons.js.
// A weapon is built once as a single mesh with its colours in the corners of the triangles, and then copied.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const { sin, cos, abs, min, max, PI, hypot, floor } = Math,
  TAU = PI * 2,
  V = (x, y, z) => new THREE.Vector3(x, y, z),
  smooth = (a, b, x) => {
    const t = max(0, min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
let seed = 5;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const C = (hex) => new THREE.Color(hex),
  mix = (a, b, k) => a.clone().lerp(b, max(0, min(1, k)));

// ------------------------------------------------------------ tools
// colour: one colour, or a function of the place
function paint(g, colour) {
  g.deleteAttribute('uv');
  const p = g.attributes.position,
    c = new Float32Array(p.count * 3),
    f = typeof colour === 'function' ? colour : () => colour,
    v = V();
  for (let i = 0; i < p.count; i++) f(v.fromBufferAttribute(p, i)).toArray(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
const put = (g, [x, y, z] = [0, 0, 0], [a, b, c] = [0, 0, 0]) =>
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(a, b, c)).setPosition(x, y, z));
// a ball pulled into shape. bend changes each point of a ball with radius 1
function blob([rx, ry, rz], colour, bend, n = 28) {
  let g = new THREE.SphereGeometry(1, n, floor(n * 0.7));
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g.rotateX(-PI / 2); // the poles point forwards and backwards
  g = mergeVertices(g, 1e-4);
  const p = g.attributes.position,
    v = V();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    if (bend) bend(v);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  paint(g, colour);
  g.scale(rx, ry, rz);
  g.computeVertexNormals();
  return g;
}
// something long that follows a line. thick(t, angle) and colour(t, angle) go from one end, 0, to the other, 1
function rope(points, thick, colour, along = 40, around = 14) {
  const line = new THREE.CatmullRomCurve3(points.map((p) => V(...p))),
    { normals, binormals } = line.computeFrenetFrames(along, false),
    pos = [],
    col = [],
    idx = [];
  for (let i = 0; i <= along; i++) {
    const t = i / along,
      c = line.getPointAt(t);
    for (let j = 0; j < around; j++) {
      const a = (j / around) * TAU,
        r = thick(t, a);
      pos.push(
        ...c
          .clone()
          .addScaledVector(normals[i], cos(a) * r)
          .addScaledVector(binormals[i], sin(a) * r)
          .toArray(),
      );
      col.push(...colour(t, a).toArray());
      if (i < along) {
        const k = i * around + j,
          l = i * around + ((j + 1) % around);
        idx.push(k, l, k + around, l, l + around, k + around);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const ends = (t, k = 0.1, p = 0.5) => max(0.02, min(1, t / k, (1 - t) / k)) ** p;
const leaf = (at, turn, l, w, col, curl = 0.3) => {
  const g = blob(
    [w, 0.004, l],
    col,
    (v) => {
      v.x *= 1 - abs(v.z) * 0.35;
      v.z = (v.z + 1) / -2;
      v.y += curl * 60 * v.z * v.z * l * 2;
    },
    10,
  );
  return put(g, at, turn);
};
// the dark hole shots come out of
const hole = (r, z, y = 0, col = 0x17110d) => put(paint(new THREE.SphereGeometry(r, 16, 10).scale(1, 1, 0.35), C(col)), [0, y, z]);
// small things spread evenly over a shape: place(k from 0 to 1, angle) gives [x, y, z]
const spread = (n, make, place) => Array.from({ length: n }, (_, i) => put(make(i), place((i + 0.5) / n, i * 2.39996)));

// ------------------------------------------------------------ colours
const YELLOW = C(0xffd21f),
  GREEN = C(0x5c9a2b),
  LEAF = C(0x3f8a2e),
  BROWN = C(0x4a2a12),
  BLACK = C(0x1c1512),
  DUNG = C(0x6b3d17),
  DARKDUNG = C(0x3f210b),
  WHITE = C(0xfff6e4),
  CORN = C(0xf2c12e);

// ------------------------------------------------------------ turds
const dung = (t, a = 0) => mix(DUNG, DARKDUNG, 0.45 + 0.45 * sin(t * 37 + sin(a * 2 + t * 9) * 1.5) * cos(a * 3 + t * 21));
const lumps = (t, a) => 1 + 0.09 * sin(t * 43) + 0.07 * sin(a * 3 + t * 31) + 0.05 * sin(a * 5 - t * 57);
const turd = (points, r, { point = 0.2, along = 60 } = {}) =>
  rope(
    points,
    (t, a) => r * lumps(t, a) * min(1, t / 0.05 + 0.02) ** 0.5 * min(1, (1 - t) / point + 0.02) ** 0.6,
    (t, a) => dung(t, a),
    along,
    16,
  );
// sweetcorn, of course
const corn = (L) => L.map((p) => put(paint(new THREE.SphereGeometry(0.011, 8, 6).scale(1, 0.8, 1.3), CORN), p));
// a pile with a tip on top
function pile(r, h, rings = 2.6) {
  const n = 40,
    pts = Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n,
        a = t * rings * TAU,
        q = r * (1 - t) ** 0.8 * 0.72;
      return [sin(a) * q, h * t, cos(a) * q];
    });
  return rope(
    pts,
    (t, a) => r * 0.42 * (1 - 0.72 * t) * lumps(t, a) * min(1, t / 0.03 + 0.05) ** 0.5 * min(1, (1 - t) / 0.12 + 0.02) ** 0.8,
    (t, a) => dung(t, a),
    130,
    14,
  );
}

// ------------------------------------------------------------ fruits
function banana(points, r, ripe = 1) {
  const skin = ripe ? YELLOW : C(0x8fb52e);
  return rope(
    points,
    (t, a) => r * (0.3 + 0.7 * ends(t, 0.24, 0.8)) * (t < 0.012 || t > 0.988 ? 0.3 : 1) * (1 + 0.055 * cos(a * 5)),
    (t, a) => {
      const tip = max(smooth(0.07, 0.015, t), smooth(0.95, 0.985, t)),
        spots = ripe && sin(t * 71 + a * 3) * sin(a * 7 - t * 33) > 0.86 ? 0.55 : 0;
      return mix(mix(skin, GREEN, 0.5 * smooth(0.2, 0.05, t) + 0.12 * smooth(0.7, 1, cos(a * 5))), BROWN, max(tip, spots));
    },
    44,
    20,
  );
}
const strawberry = (x) => {
  const L = [
    blob(
      [0.055, 0.058, 0.12],
      (p) => mix(C(0xe0182d), C(0xff5a48), 0.5 + 0.5 * sin(p.y * 3)),
      (v) => {
        const k = 1 - 0.62 * smooth(0.3, -1, v.z);
        v.x *= k;
        v.y *= k;
      },
    ),
    ...spread(
      46,
      () => paint(new THREE.SphereGeometry(0.0045, 6, 5), CORN),
      (k, a) => {
        const z = 0.8 - 1.65 * k,
          r = Math.sqrt(1 - z * z) * (1 - 0.62 * smooth(0.3, -1, z)) * 1.01;
        return [cos(a) * r * 0.055, sin(a) * r * 0.058, z * 0.12];
      },
    ),
    ...Array.from({ length: 7 }, (_, i) => put(leaf([0, 0.012, 0], [0.5, 0, 0], 0.07, 0.017, LEAF, 0.1), [0, 0, 0.112], [0, 0, (i / 7) * TAU])),
    rope(
      [
        [0, 0, 0.11],
        [0, 0.01, 0.14],
        [0, 0.03, 0.16],
      ],
      () => 0.006,
      () => LEAF,
      6,
      6,
    ),
    hole(0.016, -0.114),
  ];
  return L.map((g) => put(g, [x, 0.02, -0.08]));
};
const pear = () => [
  blob(
    [0.075, 0.08, 0.17],
    (p) => mix(mix(C(0xb9c93a), C(0xd9b63a), 0.5 + 0.5 * p.x), C(0xc8602e), 0.6 * smooth(0.2, 0.9, p.x + p.y * 0.4)),
    (v) => {
      const k = 1 - 0.56 * smooth(0.25, -0.55, v.z);
      v.x *= k;
      v.y *= k;
    },
  ),
  rope(
    [
      [0, 0, -0.16],
      [0, 0.012, -0.195],
      [0.008, 0.03, -0.22],
    ],
    () => 0.008,
    () => BROWN,
    6,
    7,
  ),
  leaf([0, 0.02, -0.17], [0.5, -0.9, 0], 0.09, 0.024, LEAF),
];
const chilli = () => [
  rope(
    [
      [0, -0.06, 0.05],
      [0, 0.0, 0.01],
      [0, 0.028, -0.08],
      [0, 0.022, -0.2],
      [0, 0.04, -0.31],
    ],
    (t) => 0.034 * min(1, t / 0.1 + 0.2) ** 0.6 * (1 - t) ** 0.55 + 0.002,
    (t, a) => mix(C(0xd3131b), C(0xff4a2a), 0.5 + 0.5 * cos(a)),
  ),
  rope(
    [
      [0, -0.055, 0.045],
      [0, -0.09, 0.075],
      [0, -0.14, 0.07],
    ],
    (t) => 0.02 * (1 - t * 0.65),
    () => GREEN,
    10,
    8,
  ),
];
const pineapple = () => {
  const skin = (p) => {
    const a = Math.atan2(p.y, p.x) * 4,
      z = p.z * 13,
      d = abs(sin(a + z)) * abs(sin(a - z));
    return mix(C(0x7c5212), mix(C(0xe8a21c), C(0xf6c944), d), smooth(0.02, 0.4, d));
  };
  const L = [
    blob(
      [0.1, 0.1, 0.23],
      skin,
      (v) => {
        const a = Math.atan2(v.y, v.x) * 4,
          z = v.z * 13,
          d = abs(sin(a + z)) * abs(sin(a - z)),
          k = (1 + 0.09 * smooth(0.1, 0.8, d)) * (1 + 0.12 * (1 - v.z * v.z));
        v.x *= k;
        v.y *= k;
      },
      96,
    ),
  ];
  // the crown is the barrel
  for (let ring = 0; ring < 4; ring++)
    for (let i = 0; i < 8; i++)
      L.push(
        put(
          leaf([0, 0.018 + 0.004 * ring, 0], [0.75 - ring * 0.17, 0, 0], 0.13 + ring * 0.025, 0.017, mix(LEAF, C(0x9cc25a), rand() * 0.6), 0.12),
          [0, 0, -0.2 - ring * 0.012],
          [0, 0, ((i + ring * 0.5) / 8) * TAU],
        ),
      );
  L.push(hole(0.028, -0.245));
  return L.map((g) => put(g, [0, 0.045, -0.12]));
};
const round = (r, col, n = 12) => blob([r, r, r], (p) => mix(C(col), WHITE, 0.16 * smooth(0.3, 1, p.y)), null, n);
const grapes = () => [
  ...spread(
    52,
    (i) => round(0.03 + rand() * 0.006, [0x6a2a86, 0x7d3a9c, 0x54206e][i % 3]),
    (k, a) => {
      const r = 0.085 * (1 - k) ** 0.55 * (0.75 + 0.25 * min(1, k * 8)) + 0.004;
      return [cos(a) * r, 0.045 + sin(a) * r * 0.85, 0.06 - 0.42 * k];
    },
  ),
  round(0.028, 0x7d3a9c),
  rope(
    [
      [0, 0.05, 0.04],
      [0, 0.07, 0.1],
      [0, 0.05, 0.16],
      [0, -0.01, 0.2],
    ],
    () => 0.009,
    () => BROWN,
    12,
    7,
  ),
  leaf([0, 0.075, 0.09], [0.3, 1.1, 0], 0.11, 0.045, LEAF),
  hole(0.014, -0.375, 0.045),
];
const greenBananas = () => [
  ...[-1, 0, 1].map((i) =>
    banana(
      [
        [i * 0.022, 0.01, 0.2],
        [i * 0.046, 0.02 - abs(i) * 0.01, 0.06],
        [i * 0.056, 0.055, -0.2],
        [i * 0.05, 0.12 - abs(i) * 0.02, -0.46 + abs(i) * 0.04],
      ],
      0.038,
      0,
    ),
  ),
  blob([0.045, 0.03, 0.05], BROWN, null, 12).translate(0, 0.012, 0.21),
];
// the rifle: a log with a curl for a stock
const turdRifle = () => [
  turd(
    [
      [0, -0.1, 0.24],
      [0, -0.03, 0.27],
      [0, 0.03, 0.2],
      [0, 0.02, 0.05],
      [0, 0.03, -0.18],
      [0, 0.02, -0.4],
      [0, 0.03, -0.56],
    ],
    0.05,
    { point: 0.1, along: 90 },
  ),
  turd(
    [
      [0, -0.01, -0.02],
      [0, -0.09, 0.0],
      [0, -0.16, 0.03],
    ],
    0.032,
  ),
  turd(
    [
      [0, -0.01, -0.17],
      [0, -0.1, -0.2],
      [0, -0.17, -0.26],
    ],
    0.036,
  ),
  ...corn([
    [0.044, 0.04, -0.1],
    [-0.045, 0.045, -0.24],
    [0.036, 0.062, -0.33],
    [-0.03, 0.068, 0.06],
    [0.047, 0.03, 0.14],
  ]),
  hole(0.017, -0.56, 0.03),
];
const berry = (r, l, col, n) => [
  blob([r * 0.9, r * 0.9, l], C(col).multiplyScalar(0.6), null, 16),
  ...spread(
    n,
    () => round(r * 0.27, col, 9),
    (k, a) => {
      const z = 0.95 - 1.9 * k,
        q = Math.sqrt(1 - z * z) * r;
      return [cos(a) * q, sin(a) * q, z * l];
    },
  ),
];
const raspberry = () =>
  [
    ...berry(0.085, 0.19, 0xd21f4f, 110),
    ...Array.from({ length: 6 }, (_, i) => put(leaf([0, 0.02, 0], [0.7, 0, 0], 0.08, 0.018, LEAF, 0.1), [0, 0, 0.17], [0, 0, (i / 6) * TAU])),
    hole(0.03, -0.195),
  ].map((g) => put(g, [0, 0.045, -0.1]));
const blueberry = (r) => [
  blob(
    [r, r, r],
    (p) => mix(C(0x2f4f9e), C(0x9cc4ee), 0.35 + 0.4 * p.y),
    (v) => {
      if (v.z < -0.8) v.z = -0.8 + (-0.8 - v.z) * 1.2;
    },
    20,
  ),
  ...Array.from({ length: 5 }, (_, i) =>
    put(
      blob([r * 0.12, r * 0.25, r * 0.08], C(0x22356e), null, 8),
      [sin((i / 5) * TAU) * r * 0.42, cos((i / 5) * TAU) * r * 0.42, -r * 0.86],
      [0, 0, (-i / 5) * TAU],
    ),
  ),
];
// a row of blueberries on a frosty twig, smaller and smaller
const blueberries = () => {
  const L = [
    rope(
      [
        [0, -0.05, 0.27],
        [0, 0.0, 0.2],
        [0, 0.02, 0],
        [0, 0.03, -0.62],
      ],
      (t) => 0.014 * (1 - t * 0.4),
      () => C(0x7fa7a0),
      20,
      8,
    ),
  ];
  let z = 0.14;
  for (const r of [0.075, 0.07, 0.064, 0.057, 0.05, 0.043, 0.036]) {
    L.push(...blueberry(r).map((g) => put(g, [0, 0.025, z])));
    z -= r * 1.62;
  }
  L.push(leaf([0, 0.05, 0.2], [0.4, 0.8, 0], 0.09, 0.028, C(0x9fd0c0)), leaf([0, 0.05, 0.2], [0.4, -0.8, 0], 0.09, 0.028, C(0x9fd0c0)));
  return L;
};
const lime = (r, col = 0x7fb82e) =>
  blob(
    [r, r, r * 1.25],
    (p) => mix(C(col), C(0xc9e05a), 0.3 + 0.3 * sin(p.x * 9) * sin(p.y * 11)),
    (v) => {
      const k = smooth(0.8, 1, abs(v.z));
      v.x *= 1 - 0.25 * k;
      v.y *= 1 - 0.25 * k;
      v.z *= 1 + 0.12 * k;
    },
    20,
  );
// very long and nearly straight, with a lime to look through
const sniper = () => [
  banana(
    [
      [0, -0.07, 0.3],
      [0, 0.0, 0.16],
      [0, 0.025, -0.1],
      [0, 0.03, -0.45],
      [0, 0.045, -0.82],
    ],
    0.043,
  ),
  put(lime(0.034), [0, 0.105, -0.1]),
  put(lime(0.034), [0, 0.105, -0.19]),
  rope(
    [
      [0, 0.05, -0.145],
      [0, 0.1, -0.145],
    ],
    () => 0.01,
    () => BROWN,
    4,
    8,
  ),
  hole(0.011, -0.822, 0.045),
];
const cord = (h, z, col = WHITE) =>
  rope(
    [
      [0, h, z],
      [0, 0, z + 0.012],
      [0, -h, z],
    ],
    () => 0.0028,
    () => col,
    4,
    6,
  );
const arrow = (l = 0.62) =>
  turd(
    [
      [0, 0, 0.14],
      [0, 0.003, -0.1],
      [0, 0, 0.14 - l],
    ],
    0.013,
    { point: 0.12, along: 40 },
  );
const bananaBow = () => [
  banana(
    [
      [0, 0.38, 0.11],
      [0, 0.24, 0.0],
      [0, 0, -0.06],
      [0, -0.24, 0.0],
      [0, -0.38, 0.11],
    ],
    0.034,
  ),
  cord(0.36, 0.1),
  arrow(),
];
// a slice of watermelon is a bow already
const melonBow = () => [
  rope(
    [
      [0, 0.58, 0.15],
      [0, 0.36, 0.0],
      [0, 0, -0.08],
      [0, -0.36, 0.0],
      [0, -0.58, 0.15],
    ],
    (t, a) => 0.036 * ends(t, 0.3, 0.8) * (abs(cos(a)) > 0.7 ? 1.25 : 0.8),
    (t, a) => {
      const k = cos(a);
      return k > 0.55 || k < -0.55 ? (k > 0 ? (sin(t * 60) > 0.2 ? C(0x1f6b2c) : C(0x63b04a)) : C(0xe8364a)) : WHITE;
    },
    60,
    16,
  ),
  cord(0.56, 0.14),
  arrow(0.7),
];
const turdBoomerang = () =>
  [
    turd(
      [
        [-0.2, 0, 0.06],
        [-0.1, 0, -0.05],
        [0, 0, -0.14],
        [0.1, 0, -0.05],
        [0.2, 0, 0.06],
      ],
      0.034,
      { point: 0.08, along: 70 },
    ),
    ...corn([
      [0.06, 0.035, -0.09],
      [-0.08, 0.033, -0.07],
      [0.14, 0.032, 0.0],
      [-0.01, 0.036, -0.135],
    ]),
  ].map((g) => put(g, [0, 0, -0.06]));
const lemon = (r = 0.085) =>
  blob(
    [r, r, r * 1.75],
    (p) => mix(C(0xffe02a), C(0xf2b90f), 0.4 + 0.4 * sin(p.x * 23) * sin(p.y * 19) * sin(p.z * 21)),
    (v) => {
      const k = smooth(0.72, 0.98, abs(v.z));
      v.x *= 1 - 0.3 * k;
      v.y *= 1 - 0.3 * k;
      v.z *= 1 + 0.16 * k;
    },
    40,
  );
const lemonGun = () => [
  put(lemon(), [0, 0.04, -0.06]),
  put(lemon(0.055), [0, 0.04, -0.27]),
  put(lemon(0.036), [0, 0.04, -0.4]),
  leaf([0, 0.09, 0.06], [0.5, 0.7, 0], 0.09, 0.028, LEAF),
  hole(0.012, -0.472, 0.04),
];
// half an orange, cut side forwards, like a loudspeaker
const orangeHorn = () => {
  const r = 0.135,
    rings = new THREE.RingGeometry(0.001, r * 0.985, 80, 10);
  rings.rotateY(PI);
  paint(rings, (p) => {
    const q = hypot(p.x, p.y) / r,
      a = ((Math.atan2(p.y, p.x) / TAU) * 10 + 10) % 1;
    return q > 0.9 || q < 0.09 || abs(a - 0.5) > 0.44 ? WHITE : mix(C(0xff9a1f), C(0xffc04a), q);
  });
  return [
    blob(
      [r, r, r * 1.25],
      (p) => mix(C(0xf58a12), C(0xffa62b), 0.5 + 0.5 * sin(p.x * 40) * sin(p.y * 43)),
      (v) => {
        v.z = max(0, v.z);
      },
      40,
    ),
    rings,
    put(blob([0.07, 0.07, 0.07], C(0xf58a12), null, 20), [0, 0, 0.2]),
    leaf([0, 0.06, 0.2], [0.5, 0.6, 0], 0.09, 0.03, LEAF),
  ].map((g) => put(g, [0, 0.04, -0.32]));
};
const dragonfruit = (r = 0.09, l = 0.2) => [
  blob([r, r, l], (p) => mix(C(0xe5267f), C(0xff6fae), 0.5 + 0.5 * p.y), null, 28),
  ...spread(
    26,
    () =>
      rope(
        [
          [0, 0, 0.02],
          [0, 0.012, -0.03],
          [0, 0.04, -0.075],
        ],
        (t) => 0.016 * (1 - t) + 0.001,
        (t) => mix(C(0xe5267f), C(0x9fdc4a), t * 1.4),
        8,
        7,
      ),
    () => [0, 0, 0],
  ).map((g, i) => {
    const k = (i + 0.5) / 26,
      z = 0.9 - 1.8 * k,
      a = i * 2.39996,
      q = Math.sqrt(1 - z * z) * r * 0.97;
    return put(put(g, [0, q, z * l]), [0, 0, 0], [0, 0, a]);
  }),
];
const dragonGun = () => [...dragonfruit(0.08, 0.2), hole(0.03, -0.198)].map((g) => put(g, [0, 0.045, -0.12]));
const starfruit = () => [
  rope(
    [
      [0, 0.03, 0.22],
      [0, 0.03, -0.1],
      [0, 0.03, -0.62],
    ],
    (t, a) => 0.075 * ends(t, 0.28, 0.7) * (0.42 + 0.58 * abs(cos(a * 2.5)) ** 1.6),
    (t, a) => mix(C(0xf7d63a), C(0xa8c23a), 0.75 * abs(cos(a * 2.5)) ** 8),
    40,
    50,
  ),
  rope(
    [
      [0, 0.03, 0.2],
      [0, 0.03, 0.26],
    ],
    () => 0.008,
    () => BROWN,
    4,
    7,
  ),
  hole(0.016, -0.612, 0.03),
];
// a pile lying on its side, tip backwards. It shoots pieces of itself
const pileGun = () => [
  put(pile(0.15, 0.24, 2.6), [0, 0.05, -0.36], [PI / 2, 0, 0]),
  turd(
    [
      [0, 0.05, -0.18],
      [0, 0.03, 0],
      [0, 0, 0.12],
      [0, -0.08, 0.15],
    ],
    0.04,
  ),
  hole(0.06, -0.42, 0.05),
  ...corn([
    [0.09, 0.14, -0.31],
    [-0.1, 0.11, -0.3],
    [0.02, 0.15, -0.25],
  ]),
];
const rind = (p) => {
  const a = Math.atan2(p.y, p.x) * 7 + sin(p.z * 14) * 0.7 + sin(p.z * 31) * 0.35;
  return mix(C(0x1c5a26), C(0x7cc457), smooth(-0.1, 0.5, sin(a)));
};
const melon = (r, l) => blob([r, r, l], rind, null, 56);
const melonGun = () => {
  const r = 0.115,
    cut = -0.62,
    q = Math.sqrt(1 - 0.75 ** 2) * r,
    flesh = new THREE.RingGeometry(0.001, q, 48, 8);
  flesh.rotateY(PI);
  paint(flesh, (p) => {
    const k = hypot(p.x, p.y) / q;
    return k > 0.93 ? C(0x3f8a3a) : k > 0.82 ? WHITE : k < 0.5 ? BLACK : C(0xe8364a);
  });
  return [
    blob(
      [r, r, 0.5],
      rind,
      (v) => {
        v.z = max(-0.75, v.z);
      },
      56,
    ),
    put(flesh, [0, 0, -0.377]),
    ...Array.from({ length: 9 }, (_, i) =>
      put(paint(new THREE.SphereGeometry(0.006, 6, 5).scale(0.6, 1, 0.5), BLACK), [sin((i / 9) * TAU) * q * 0.66, cos((i / 9) * TAU) * q * 0.66, -0.378]),
    ),
    rope(
      [
        [0, 0, 0.49],
        [0, 0.02, 0.53],
        [0.02, 0.0, 0.56],
      ],
      () => 0.01,
      () => BROWN,
      6,
      7,
    ),
  ].map((g) => put(g, [0, 0.055, cut * 0.4]));
};
// a slice of watermelon, sharp end forwards, held by the peel
const melonKnife = () => {
  const s = new THREE.Shape();
  s.moveTo(0, -0.3);
  s.lineTo(0.075, 0.0);
  s.quadraticCurveTo(0, 0.05, -0.075, 0.0);
  const slice = (z0, k, col, deep) => {
    const g = new THREE.ExtrudeGeometry(s, { depth: deep, bevelEnabled: false, curveSegments: 20 });
    g.translate(0, 0, -deep / 2);
    g.scale(k, k, 1);
    g.translate(0, z0, 0);
    g.rotateY(PI / 2);
    g.rotateX(PI / 2);
    return paint(g.index ? g.toNonIndexed() : g, col);
  };
  const g = [
    slice(
      0,
      1,
      (p) => {
        const back = p.z;
        return back > -0.004 ? C(0x2a7a34) : C(0xe8364a);
      },
      0.03,
    ),
  ];
  // peel: a green edge with white inside it
  const edge = (r, z, col) =>
    rope(
      [
        [0, 0.078, z - 0.006],
        [0, 0.04, z + 0.02],
        [0, 0, z + 0.03],
        [0, -0.04, z + 0.02],
        [0, -0.078, z - 0.006],
      ],
      () => r,
      () => col,
      20,
      10,
    );
  g.push(edge(0.019, 0.004, C(0x2a7a34)), edge(0.017, -0.016, WHITE));
  for (const [y, z] of [
    [0.02, -0.08],
    [-0.022, -0.07],
    [0.0, -0.14],
    [0.012, -0.2],
    [-0.04, -0.045],
    [0.042, -0.04],
  ])
    g.push(put(paint(new THREE.SphereGeometry(0.007, 8, 6).scale(2.4, 0.7, 1.2), BLACK), [0, y, z]));
  return g;
};
const turdBaton = () => [
  turd(
    [
      [0, 0, 0.13],
      [0, 0.004, 0],
      [0, -0.004, -0.2],
      [0, 0.006, -0.46],
    ],
    0.03,
    { point: 0.1, along: 80 },
  ),
  ...corn([
    [0.024, 0.014, -0.13],
    [-0.022, 0.018, -0.25],
    [0.01, 0.03, -0.35],
  ]),
];
const melonHammer = () => [
  turd(
    [
      [0, 0, 0.17],
      [0, 0.004, -0.1],
      [0, -0.004, -0.35],
      [0, 0, -0.66],
    ],
    0.026,
    { point: 0.06, along: 80 },
  ),
  put(melon(0.12, 0.19), [0, 0, -0.65], [PI / 2, 0, 0]),
];
const turdSpear = () => [
  turd(
    [
      [0, 0, 0.32],
      [0, 0.004, 0],
      [0, -0.003, -0.35],
      [0, 0, -0.74],
    ],
    0.023,
    { point: 0.28, along: 100 },
  ),
  ...corn([
    [0.018, 0.01, -0.1],
    [-0.017, 0.012, 0.1],
    [0.012, 0.017, -0.3],
  ]),
];

// ------------------------------------------------------------ grenades: as big as a fist
const stalk = (y) =>
  rope(
    [
      [0, y - 0.02, 0],
      [0.004, y + 0.012, 0],
      [0.014, y + 0.034, 0],
    ],
    () => 0.006,
    () => BROWN,
    6,
    6,
  );
const upright = (g) => put(g, [0, 0, 0], [PI / 2, 0, 0]);
const dimple = (v) => {
  const k = smooth(0.35, 0, hypot(v.x, v.y));
  v.z *= 1 - 0.28 * k;
};
const apple = () => [
  upright(blob([0.072, 0.072, 0.066], (p) => mix(C(0xd01c22), C(0xf5a02f), 0.75 * smooth(0.2, 1, sin(p.x * 3 + 1) * abs(p.z))), dimple)),
  stalk(0.056),
  leaf([0.004, 0.066, 0], [0.3, -1.4, 0], 0.055, 0.017, LEAF),
];
const smallPile = () => [
  put(pile(0.066, 0.145), [0, -0.05, 0]),
  ...corn([
    [0.025, -0.03, 0.058],
    [-0.046, -0.035, 0.042],
    [-0.01, 0.01, 0.045],
  ]),
];
const orange = () => [
  upright(blob([0.07, 0.07, 0.068], (p) => mix(C(0xf58a12), C(0xffab33), 0.5 + 0.5 * sin(p.x * 40) * sin(p.y * 43) * sin(p.z * 41)), null, 36)),
  put(blob([0.014, 0.005, 0.014], LEAF, null, 8), [0, 0.068, 0]),
  leaf([0, 0.068, 0], [0.3, 1, 0], 0.05, 0.017, LEAF),
];
const peach = () => [
  upright(
    blob(
      [0.07, 0.07, 0.066],
      (p) => mix(C(0xffc27a), C(0xef6a4a), smooth(-0.2, 1, p.x)),
      (v) => {
        dimple(v);
        v.y *= 1 - 0.13 * smooth(0.2, 0, abs(v.x)) * smooth(0, 0.6, v.y);
      },
      36,
    ),
  ),
  leaf([0, 0.056, 0], [0.3, 0.6, 0], 0.06, 0.02, LEAF),
];
const plum = () => [
  upright(
    blob(
      [0.062, 0.062, 0.074],
      (p) => mix(C(0x5a2a8a), C(0x9a6ad0), 0.3 + 0.35 * p.z),
      (v) => {
        dimple(v);
        v.y *= 1 - 0.1 * smooth(0.2, 0, abs(v.x)) * smooth(0, 0.6, v.y);
      },
      32,
    ),
  ),
  stalk(0.062),
];
const coconut = () => [
  blob(
    [0.074, 0.074, 0.074],
    (p) => mix(C(0x5b3a20), C(0x9a7146), 0.5 + 0.5 * sin(p.x * 31 + p.y * 9) * sin(p.z * 37 + p.y * 5)),
    (v) => v.multiplyScalar(1 + 0.02 * sin(v.x * 25 + v.z * 19)),
    36,
  ),
  ...[0, 1, 2].map((i) => put(paint(new THREE.SphereGeometry(0.012, 10, 8), BLACK), [sin((i / 3) * TAU) * 0.024, 0.064, cos((i / 3) * TAU) * 0.024])),
];
const GRENADES = {
  blind: () => [put(lemon(0.052), [0, 0, 0], [1.25, 0, 0])],
  fire: apple,
  poison: smallPile,
  bouncer: orange,
  slowfield: peach,
  vortex: plum,
  fog: coconut,
};

export const FRUIT = {
  knife: melonKnife,
  baton: turdBaton,
  hammer: melonHammer,
  pistol: () => [
    banana(
      [
        [0, -0.13, 0.06],
        [0, -0.055, 0.045],
        [0, 0.015, -0.015],
        [0, 0.035, -0.12],
        [0, 0.022, -0.25],
      ],
      0.034,
    ),
    hole(0.01, -0.25, 0.022),
  ],
  dual: () => [...strawberry(-0.08), ...strawberry(0.08)],
  bolter: () => pear().map((g) => put(g, [0, 0.03, -0.06])),
  dart: chilli,
  javelin: turdSpear,
  shotgun: pineapple,
  smg: grapes,
  carbine: greenBananas,
  rifle: turdRifle,
  cryo: blueberries,
  sniper,
  shortbow: bananaBow,
  longbow: melonBow,
  boomerang: turdBoomerang,
  arc: lemonGun,
  swarm: raspberry,
  sonic: orangeHorn,
  plasma: dragonGun,
  charge: starfruit,
  cluster: pileGun,
  launcher: melonGun,
  bomb: () => [
    put(pile(0.17, 0.24), [0, 0.02, 0]),
    ...corn([
      [0.13, 0.05, 0.05],
      [-0.1, 0.09, 0.07],
      [0.04, 0.15, 0.07],
      [-0.06, 0.05, -0.13],
    ]),
  ],
  ...GRENADES,
};
// what flies out of them
const SHOTS = {
  rocket: () => [melon(0.085, 0.16)],
  falls: () => [
    turd(
      [
        [0, 0, 0.1],
        [0, 0.012, 0],
        [0, 0, -0.12],
      ],
      0.045,
    ),
  ],
  orb: () => dragonfruit(0.13, 0.14),
  seek: () => berry(0.035, 0.05, 0xd21f4f, 26),
  slow: () => blueberry(0.045),
  arrow: () => [arrow()],
};
const made = {},
  gloss = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 38, specular: 0x3a3a3a }),
  lit = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 38, specular: 0x3a3a3a, emissive: 0x4a4038 });
function build(key, parts, mat) {
  if (!made[key]) {
    seed = 5;
    const L = parts().map((g) => {
      const q = g.index ? g.toNonIndexed() : g;
      q.deleteAttribute('uv');
      return q;
    });
    made[key] = mergeGeometries(L);
    made[key].computeBoundingBox();
  }
  return new THREE.Mesh(made[key], mat);
}
// the weapon as one mesh, and where its shots come out
export function fruit(id) {
  const m = build(id, FRUIT[id], gloss),
    b = m.geometry.boundingBox;
  return { mesh: m, muzzle: [0, 0.03, b.min.z] };
}
export function fruitShot(w) {
  const k = w.orb ? 'orb' : w.rocket ? 'rocket' : w.falls ? 'falls' : w.seek ? 'seek' : w.slow ? 'slow' : w.mode === 'bow' && !w.beam ? 'arrow' : null;
  return k && !w.head && !w.bill ? build('shot.' + k, SHOTS[k], lit) : null;
}
