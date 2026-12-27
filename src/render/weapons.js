// What every weapon and grenade looks like: a few plain boxes for now, drawn from the side in metres, pointing to -z.
// The same model is used in your hands, in other players' hands, on the ground and as a picture in the shop.
// To use a real model, load it (for example with GLTFLoader) and return it from makeWeapon instead.
import * as THREE from 'three';
import { W } from '../sim/weapons.js';

const DARK = 0x33383e,
  GREY = 0x6c757d,
  WOOD = 0x8a6540;
// [width, height, length, x, y, z, colour]
const gun = (len, col, h = 0.07, more = []) => [
  [0.045, h, len * 0.55, 0, 0, -len * 0.2, col],
  [0.025, 0.025, len * 0.5, 0, 0.012, -len * 0.7, DARK],
  [0.035, 0.12, 0.045, 0, -0.08, 0.02, DARK],
  ...more,
];
const long = (len, col, h, more = []) => gun(len, col, h, [[0.035, 0.09, 0.2, 0, -0.02, 0.17, col], [0.03, 0.14, 0.05, 0, -0.1, -len * 0.28, DARK], ...more]);
const bow = (h, col) => [
  [0.03, 0.2, 0.04, 0, 0, 0, DARK],
  [0.02, h, 0.03, 0, h / 2, 0.05, col],
  [0.02, h, 0.03, 0, -h / 2, 0.05, col],
  [0.006, h * 1.9, 0.006, 0, 0, 0.1, 0xffffff],
  [0.012, 0.012, 0.6, 0, 0, -0.15, WOOD],
];
const tube = (len, r, col) => [
  [r, r, len, 0, 0, -len * 0.25, col],
  [r * 1.25, r * 1.25, 0.06, 0, 0, -len * 0.74, DARK],
  [0.035, 0.13, 0.045, 0, -r * 0.5 - 0.05, 0.02, DARK],
];
export const SHAPES = {
  drone: [
    [0.17, 0.07, 0.22, 0, 0, 0, DARK],
    [0.13, 0.035, 0.15, 0, 0.05, 0, 0xff842a],
    [0.07, 0.045, 0.04, 0, 0, -0.12, 0x39e6ed],
    ...[-1, 1].flatMap((a) =>
      [-1, 1].flatMap((b) => [
        [0.18, 0.022, 0.035, a * 0.11, 0, b * 0.09, GREY],
        [0.055, 0.055, 0.055, a * 0.2, 0.02, b * 0.09, DARK],
        [0.16, 0.009, 0.023, a * 0.2, 0.055, b * 0.09, 0xff842a],
        [0.023, 0.009, 0.16, a * 0.2, 0.055, b * 0.09, DARK],
      ]),
    ),
  ],
  knife: [
    [0.03, 0.035, 0.11, 0, 0, 0.02, DARK],
    [0.01, 0.035, 0.2, 0, 0, -0.13, 0xd5dbe0],
  ],
  baton: [
    [0.035, 0.035, 0.16, 0, 0, 0.03, DARK],
    [0.025, 0.025, 0.42, 0, 0, -0.26, 0x4d6d9a],
  ],
  hammer: [
    [0.035, 0.035, 0.8, 0, 0, -0.25, WOOD],
    [0.13, 0.26, 0.13, 0, 0, -0.65, GREY],
  ],
  pistol: gun(0.26, GREY),
  dual: [...gun(0.26, GREY).map((b) => [b[0], b[1], b[2], -0.08, ...b.slice(4)]), ...gun(0.26, GREY).map((b) => [b[0], b[1], b[2], 0.08, ...b.slice(4)])],
  bolter: gun(0.3, 0x5e8fc7, 0.09),
  dart: gun(0.28, 0x4e8f6b, 0.05),
  javelin: [
    [0.02, 0.02, 0.9, 0, 0, -0.15, WOOD],
    [0.03, 0.03, 0.14, 0, 0, -0.66, 0xd5dbe0],
  ],
  shotgun: long(0.7, WOOD, 0.08),
  smg: long(0.45, 0x55606b, 0.09),
  carbine: long(0.62, 0x5f7f68, 0.08),
  rifle: long(0.72, 0x9a6b3f, 0.085),
  cryo: long(0.7, 0x6bb7d9, 0.09),
  sniper: long(0.98, 0x4c5a4a, 0.08, [[0.04, 0.04, 0.2, 0, 0.075, -0.12, DARK]]),
  shortbow: bow(0.38, 0xa9804e),
  longbow: bow(0.58, 0x6f4a2c),
  boomerang: [
    [0.34, 0.02, 0.05, 0, 0, -0.1, 0xe0b23c],
    [0.05, 0.02, 0.34, 0, 0, -0.1, 0xe0b23c],
  ],
  arc: tube(0.5, 0.09, 0x7d6bd6),
  swarm: tube(0.42, 0.12, 0xd6a93b),
  sonic: tube(0.5, 0.14, 0x3fa7a0),
  plasma: tube(0.6, 0.12, 0xd6603b),
  charge: tube(0.9, 0.08, 0xe8d36a),
  cluster: tube(0.62, 0.15, 0x8b5aa8),
  launcher: tube(1, 0.15, 0x5b6b4a),
  bomb: [
    [0.22, 0.1, 0.16, 0, 0, 0, 0x8f3226],
    [0.12, 0.03, 0.08, 0, 0.06, 0, DARK],
  ],
  // these two are only pictures in the shop
  vest: [
    [0.4, 0.46, 0.2, 0, 0, 0, 0x5a6672],
    [0.1, 0.12, 0.2, -0.13, 0.28, 0, 0x5a6672],
    [0.1, 0.12, 0.2, 0.13, 0.28, 0, 0x5a6672],
  ],
  helm: [
    [0.4, 0.4, 0.2, 0, -0.1, 0, 0x5a6672],
    [0.24, 0.16, 0.24, 0, 0.25, 0, 0x8d9aa6],
  ],
  kit: [
    [0.3, 0.2, 0.12, 0, 0, 0, 0x3f77b8],
    [0.1, 0.03, 0.13, 0, 0, 0, 0xffffff],
    [0.03, 0.1, 0.13, 0, 0, 0, 0xffffff],
  ],
};

const cache = {};
const solid = (color) => (cache[color] ||= new THREE.MeshLambertMaterial({ color }));
const cube = new THREE.BoxGeometry(1, 1, 1),
  ball = new THREE.SphereGeometry(0.07, 16, 12);

// { group, muzzle }: muzzle is where shots seem to come out
const roachShell = new THREE.SphereGeometry(1, 24, 16);
const roachRod = new THREE.CylinderGeometry(0.65, 1, 1, 7);
const roachUp = new THREE.Vector3(0, 1, 0);
function giantRoach(group) {
  function oval(color, x, y, z, w, h, l) {
    const m = new THREE.Mesh(roachShell, solid(color));
    m.position.set(x, y, z);
    m.scale.set(w, h, l);
    group.add(m);
    return m;
  }
  function joint(a, b, r, color) {
    const v = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
    const m = new THREE.Mesh(roachRod, solid(color));
    m.position.set(...a).addScaledVector(v, 0.5);
    m.scale.set(r, v.length(), r);
    m.quaternion.setFromUnitVectors(roachUp, v.normalize());
    group.add(m);
  }
  const dark = 0x29120e,
    amber = 0xe59646,
    copper = 0x803218;
  oval(dark, 0, 0, -0.13, 0.135, 0.076, 0.295);
  for (let i = 0; i < 6; i++) oval(i % 2 ? 0x61210e : 0x492015, 0, -0.008, 0.109 - i * 0.058, 0.093 + 0.042 * Math.sin(i * 0.56), 0.073, 0.065);
  oval(amber, 0, 0.024, -0.337, 0.133, 0.081, 0.128);
  oval(0x411910, 0, 0.034, -0.334, 0.12, 0.082, 0.118);
  oval(dark, 0, 0, -0.452, 0.09, 0.064, 0.088);
  for (const s of [-1, 1]) {
    oval(copper, 0.059 * s, 0.048, -0.062, 0.065, 0.054, 0.23).rotation.y = -0.036 * s;
    oval(0xb35423, 0.033 * s, 0.091, -0.078, 0.006, 0.007, 0.152);
    oval(amber, 0.085 * s, 0.055, -0.338, 0.019, 0.04, 0.069);
    oval(0x110909, 0.073 * s, 0.025, -0.481, 0.031, 0.036, 0.041);
    oval(0xffb745, 0.078 * s, 0.052, -0.491, 0.012, 0.012, 0.014);
    joint([0.03 * s, -0.018, -0.494], [0.06 * s, -0.047, -0.57], 0.017, copper);
    joint([0.06 * s, -0.047, -0.57], [0.019 * s, -0.029, -0.592], 0.01, dark);
    let prev = [s * 0.04, 0.035, -0.501];
    for (let i = 1; i <= 12; i++) {
      const t = i / 12,
        tip = [s * (0.04 + 0.22 * t + 0.035 * Math.sin(t * 4)), 0.035 + 0.108 * Math.sin(t * 2.7), -0.501 - 0.4 * t];
      joint(prev, tip, 0.007 - 0.0045 * t, i % 3 ? dark : amber);
      prev = tip;
    }
    for (let i = -1; i <= 1; i++) {
      const z = -0.172 + 0.162 * i,
        knee = [s * (0.206 + 0.022 * i), 0.012, z + i * 0.068],
        foot = [s * 0.273, -0.089, z + i * 0.162];
      joint([s * 0.085, -0.022, z], knee, 0.024, copper);
      oval(amber, ...knee, 0.016, 0.015, 0.016);
      joint(knee, foot, 0.014, dark);
      joint(foot, [s * 0.312, -0.094, foot[2] - 0.042], 0.008, copper);
    }
    joint([s * 0.046, 0, 0.126], [s * 0.08, 0.024, 0.214], 0.011, dark);
  }
}
export function makeWeapon(id) {
  const group = new THREE.Group(),
    w = W[id];
  let far = 0;
  if (id === 'swarmbug') {
    giantRoach(group);
    far = -0.59;
  } else if (w?.mode === 'grenade') {
    group.add(new THREE.Mesh(ball, solid(w.color)));
    const cap = new THREE.Mesh(cube, solid(DARK));
    cap.scale.set(0.04, 0.05, 0.04);
    cap.position.y = 0.08;
    group.add(cap);
  } else
    for (const [x, y, z, px, py, pz, col] of SHAPES[id] || SHAPES.pistol) {
      const m = new THREE.Mesh(cube, solid(col));
      m.scale.set(x, y, z);
      m.position.set(px, py, pz);
      group.add(m);
      far = Math.min(far, pz - z / 2);
    }
  group.traverse((o) => {
    o.castShadow = true;
  });
  return { id, group, muzzle: [0, 0.01, far] };
}
