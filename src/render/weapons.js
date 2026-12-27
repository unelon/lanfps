// What every weapon and grenade looks like: a few plain boxes for now, drawn from the side in metres, pointing to -z.
// The same model is used in your hands, in other players' hands, on the ground and as a picture in the shop.
// To use a real model, load it (for example with GLTFLoader) and return it from makeWeapon instead.
import * as THREE from 'three';
import { W } from '../sim/weapons.js';
import { FRUIT, fruit } from './fruit.js';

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
export function makeWeapon(id) {
  const group = new THREE.Group(),
    w = W[id];
  let far = 0;
  if (FRUIT[id]) {
    const { mesh, muzzle } = fruit(id);
    mesh.castShadow = true;
    group.add(mesh);
    return { id, group, muzzle };
  }
  if (w?.mode === 'grenade') {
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
