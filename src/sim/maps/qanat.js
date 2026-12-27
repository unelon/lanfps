// Qanat: a salt traders' town in the desert, built over a dry water tunnel.
// Attackers come from the west and defenders from the east. A long street runs along the north to A, the tunnel runs along the south to B,
// and the court with the well in the middle opens on both sites. Check it with: node scripts/checkmap.js qanat
import { Kit, toSun, CELL, GW, GH } from '../kit.js';

export const id = 'qanat';
export const name = 'Qanat';
export const about = 'A desert town above a dry water tunnel';
export const sky = 0xe6d3b3;

const LOW = -2.4, // the tunnel
  HIGH = 1.44; // the terrace
// name, [x0, z0, x1, z1] in cells of 2 metres, floor height in metres, floor material, ceiling height
export const carves = [
  ['Camp', [2, 18, 9, 29], 0, 'sand'],
  ['Gate Road', [3, 9, 8, 18], 0, 'sand'],
  ['Caravan Street', [3, 4, 30, 9], 0, 'sand'],
  ['Stables', [14, 9, 19, 12], 0, 'paving', 3.4],
  ['Salt Market', [30, 3, 43, 13], 0, 'paving'],
  ['Arcade', [26, 11, 30, 15], 0, 'paving', 3.4],
  ['Watch Lane', [39, 13, 43, 17], 0, 'sand'],
  ['Citadel', [38, 17, 46, 27], 0, 'paving'],
  ['Citadel Walk', [31, 16, 38, 20], 0, 'paving'],
  ['Well Court', [19, 15, 31, 25], 0, 'paving'],
  ['Spice Lane', [9, 21, 19, 25], 0, 'sand'],
  ['Dye Alley', [20, 25, 24, 31], 0, 'sand'],
  ['Terrace', [27, 25, 31, 31], HIGH, 'paving'],
  ['Dye Works', [19, 31, 35, 41], 0, 'paving'],
  ['Palm Walk', [39, 27, 43, 37], 0, 'sand'],
  ['Palm Walk', [35, 33, 39, 37], 0, 'sand'],
  ['Tunnel Mouth', [4, 29, 8, 34], 0, 'sand'],
  ['Tunnel Mouth', [4, 34, 8, 39], LOW, 'sand'],
  ['Tunnel', [8, 35, 16, 38], LOW, 'sand', 0.8],
  ['Tunnel', [16, 35, 19, 38], LOW, 'sand'],
  ['Dry Shaft', [13, 25, 16, 35], LOW, 'sand'],
];

// From here on everything is in metres. Points are [x, z], or [x, z, height] for places above or below the ground.
export const sites = {
  A: { name: 'Salt Market', x0: 66, z0: 8, x1: 80, z1: 20, center: [73, 14] },
  B: { name: 'Dye Works', x0: 52, z0: 68, x1: 66, z1: 80, center: [59, 74] },
};
export const spawns = {
  atk: [
    [6, 46],
    [6, 42],
    [6, 50],
    [9, 44],
    [9, 48],
    [9, 40],
    [9, 52],
  ],
  def: [
    [84, 45],
    [84, 41],
    [84, 49],
    [81, 43],
    [81, 47],
    [81, 39],
    [81, 51],
  ],
};
export const facing = { atk: -Math.PI / 2, def: Math.PI / 2 };
export const buyZones = { atk: { x0: 4, z0: 36, x1: 18, z1: 58 }, def: { x0: 76, z0: 34, x1: 92, z1: 54 } };
export const sunDir = toSun(-0.55, 0.95, 0.5);

// p is where a bot stands, l is where it looks
export const holds = {
  // defenders, before the bomb is planted. M is the middle
  def: {
    A: [
      { p: [83, 9, 1.2], l: [58, 14] },
      { p: [80, 16.5], l: [60, 14] },
      { p: [79.5, 22.5], l: [60, 23] },
      { p: [81, 28], l: [79, 12] },
      { p: [72.6, 24.4], l: [60, 23] },
    ],
    B: [
      { p: [68.5, 77], l: [44, 70] },
      { p: [66.2, 67.5], l: [44, 64] },
      { p: [72, 69.5], l: [50, 72] },
      { p: [67.5, 64.5], l: [48, 66] },
      { p: [80.5, 68], l: [60, 70] },
    ],
    M: [
      { p: [68.6, 33.2], l: [60, 38] },
      { p: [66, 38.8], l: [54, 35] },
      { p: [72, 38], l: [56, 35] },
    ],
  },
  // attackers, once it is planted
  atk: {
    A: [
      { p: [62, 16.8], l: [80, 22] },
      { p: [62.5, 23.5], l: [80, 26] },
      { p: [83, 9, 1.2], l: [82, 28] },
      { p: [63, 7.5], l: [80, 16] },
      { p: [56, 24], l: [72, 23] },
    ],
    B: [
      { p: [40.5, 66], l: [66, 71] },
      { p: [47.4, 66], l: [68, 71] },
      { p: [57, 58, HIGH], l: [58, 74] },
      { p: [41, 79.5], l: [68, 71] },
      { p: [64, 79.5], l: [72, 71] },
    ],
  },
};
// How the five defenders split up. The middle is close to the attackers, so few stand there.
export const plans = [
  ['A', 'A', 'A', 'B', 'B'],
  ['A', 'A', 'B', 'B', 'B'],
  ['A', 'A', 'M', 'B', 'B'],
  ['A', 'A', 'A', 'B', 'B'],
  ['A', 'A', 'B', 'B', 'B'],
];
// Ways to each site: points to pass on the way. The bots choose between the first three. A slow round gathers at the first one.
export const routes = {
  A: [
    {
      name: 'Caravan Street',
      w: [
        [11, 22],
        [34, 14],
        [56, 13],
      ],
    },
    {
      name: 'Arcade',
      w: [
        [32, 46],
        [44, 36],
        [56, 26],
      ],
    },
    {
      name: 'Citadel Walk',
      w: [
        [32, 46],
        [60, 38],
        [70, 36],
        [82, 30],
      ],
    },
  ],
  B: [
    {
      name: 'Tunnel',
      w: [
        [12, 62],
        [20, 73, LOW],
        [40, 73],
      ],
    },
    {
      name: 'Dye Alley',
      w: [
        [32, 46],
        [44, 54],
      ],
    },
    {
      name: 'Terrace',
      w: [
        [32, 46],
        [56, 46],
        [58, 58, HIGH],
      ],
    },
  ],
};
// Where attackers like to land grenades when they go in.
export const lobs = {
  A: [
    [73, 14],
    [80, 16],
    [66, 23],
    [81, 26],
    [63, 9],
  ],
  B: [
    [59, 74],
    [66, 70],
    [64, 79],
    [58, 60, HIGH],
    [50, 66],
  ],
};

export function build() {
  const K = new Kit(carves);
  K.floors();
  // each part of town has its own walls
  K.style([0, 0, GW, GH], 6, 'clay');
  K.style([0, 0, 29, 10], 5, 'clay');
  K.style([29, 0, GW, 15], 6.5, 'plaster');
  K.style([18, 14, 32, 25], 5.5, 'plaster');
  K.style([37, 15, GW, 28], 8, 'brick');
  K.style([18, 30, 37, GH], 6, 'indigo');
  K.style([0, 29, 18, GH], 4.5, 'brick');
  K.walls();
  for (const [, r, , , roof] of carves) if (roof) K.box(r[0] * 2, roof, r[1] * 2, r[2] * 2, 5, r[3] * 2, 'brick');

  // things to look at that nothing can touch
  const look = { c: false, deco: true };
  const cloth = (x0, z0, x1, z1, y, m = 'cloth') => K.box(x0, y, z0, x1, y + 0.06, z1, m, look);
  // battlements on the citadel, and low edges on the rest of the roofs
  for (let z = 0; z < GH; z++)
    for (let x = 0; x < GW; x++) {
      const k = z * GW + x;
      if (!K.solid[k]) continue;
      const tall = K.wallH[k] === 8;
      if (tall) for (const d of [0.1, 1.1]) K.box(x * CELL + d, 8, z * CELL + d, x * CELL + d + 0.8, 8.8, z * CELL + d + 0.8, 'brick', look);
      else if ((x * 7 + z * 5) % 11 === 0)
        K.box(x * CELL + 0.2, K.wallH[k], z * CELL + 0.2, x * CELL + 1.8, K.wallH[k] + 1.1, z * CELL + 1.8, K.wallM[k], look);
    }

  // ---- ways up and down
  K.stairs(8, 68, 16, 73, 'z', 0, LOW, 'paving'); // Tunnel Mouth
  K.stairs(33, 70, 38, 76, 'x', LOW, 0, 'paving'); // out of the tunnel into the Dye Works
  K.stairs(26, 50, 32, 55.5, 'z', 0, LOW, 'paving'); // Dry Shaft
  K.stairs(54, 47, 62, 50, 'z', 0, HIGH, 'paving'); // up to the Terrace
  K.stairs(54, 62, 57, 65, 'z', HIGH, 0, 'paving'); // and down to the Dye Works
  K.box(57, HIGH, 61.6, 62, HIGH + 0.9, 62, 'plaster'); // its railing

  // ---- cover. Shots pass through k: 'wood' at half the damage
  const crate = (x, z, s = 1.6, y = 0) => K.at(x, z, y, s, s, s, 'wood', { k: 'wood' });
  const salt = (x, z, w, d, h = 1.1, y = 0) => K.at(x, z, y, w, h, d, 'salt');
  const palm = (x, z, y = 0) => {
    K.at(x, z, y, 0.5, 5.2, 0.5, 'bark');
    for (const [w, d, h] of [
      [4.2, 0.6, 5.2],
      [0.6, 4.2, 5.25],
      [2.6, 2.6, 5.4],
    ])
      K.at(x, z, y + h, w, 0.12, d, 'leaf', look);
  };

  // Camp and Gate Road
  crate(16.8, 38);
  crate(16.8, 55);
  palm(5.2, 37.2);
  palm(5.2, 56.6);
  crate(14.8, 27, 2);
  // Caravan Street: cover on alternate sides, with one clear line down it
  salt(22, 16.4, 1.4, 3, 2.4);
  crate(31, 9.2, 2);
  crate(42, 16.8, 2);
  crate(42, 16.8, 1.2, 2);
  salt(50, 9.4, 3, 1.2);
  crate(36.8, 22.8, 1.8);
  cloth(18, 8, 21, 18, 4.2);
  cloth(36, 8, 39, 18, 4.3, 'cloth2');
  cloth(52, 8, 55, 18, 4.2);
  // Salt Market
  K.box(80, 0, 6, 86, 1.2, 12, 'brick');
  salt(80.3, 9, 0.6, 6, 0.95, 1.2); // a parapet
  K.stairs(82, 12, 86, 14.4, 'z', 1.2, 0, 'paving');
  salt(66, 10.5, 2, 2, 1.8);
  salt(75.5, 18.5, 3, 1.4, 1.1);
  salt(71, 9, 2.6, 1.2, 1.1);
  salt(70.8, 24.2, 1, 2.4);
  salt(77.4, 23.4, 1, 2.4);
  salt(60.9, 9.6, 1.4, 3.2, 2.6); // narrows the way in from the street
  crate(68.6, 20.6, 1.8);
  crate(78.6, 14.6, 1.6);
  crate(61.2, 20.6, 1.8);
  cloth(63, 6, 69, 10, 3.4, 'cloth2');
  cloth(72, 6, 78, 9.6, 3.6);
  palm(84.6, 24.6);
  // Citadel
  salt(77.6, 42.2, 1.2, 4, 2.4);
  crate(90.6, 52.4);
  crate(78.2, 52.4, 1.8);
  crate(84.8, 32, 1.4);
  // Well Court
  salt(50, 40, 3.6, 3.6);
  K.at(50, 40, 1.1, 2.6, 0.02, 2.6, 'water', look);
  for (const x of [48.4, 51.6]) for (const z of [38.4, 41.6]) K.at(x, z, 1.1, 0.24, 2.1, 0.24, 'bark');
  cloth(47.8, 37.8, 52.2, 42.2, 3.2, 'cloth2');
  salt(41.5, 46, 1, 4, 2.4); // breaks the view out of Spice Lane
  salt(43, 39.6, 3, 1, 2.2);
  salt(59.4, 41.6, 1, 3, 2.2);
  crate(46, 32.2, 2);
  crate(51.4, 47.6, 1.8);
  crate(67, 33.2, 1.6);
  crate(29.6, 43.2, 1.5);
  palm(39.6, 31.6);
  cloth(20, 42, 23, 50, 3.8, 'cloth2');
  cloth(33, 42, 36, 50, 3.9);
  // Dye Alley and Terrace
  crate(46.8, 56.4, 1.8);
  cloth(40, 53, 48, 56, 3.6);
  cloth(40, 58, 48, 60.6, 3.8, 'cloth2');
  crate(61, 55.4, 1.4, HIGH);
  // Dye Works: vats of colour to hide behind
  const vat = (x, z, m) => {
    K.at(x, z, 0, 2.6, 1.1, 2.6, 'brick');
    K.at(x, z, 1.1, 2, 0.02, 2, m, look);
  };
  vat(45, 70, 'dye1');
  vat(50, 70, 'dye2');
  vat(60, 77.4, 'dye1');
  vat(49.4, 78.4, 'dye3');
  salt(64.2, 70.6, 1.2, 3, 1.8);
  crate(42.4, 78, 1.8);
  crate(67.8, 80, 1.8);
  crate(39.2, 64.6, 1.6);
  crate(57.8, 71.6, 1.6);
  cloth(62, 62, 65, 82, 4.4);
  // Palm Walk
  palm(84.6, 60);
  palm(79.4, 64.6);
  crate(84.8, 66.8, 1.8);
  crate(73.4, 67.2, 1.6);
  salt(70.6, 72.6, 1, 2.6);
  // Tunnel
  crate(15, 63.4, 1.6);
  crate(22.4, 71, 1.5, LOW);
  crate(30.8, 63, 1.5, LOW);
  return K.finish();
}
