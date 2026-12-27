// What every weapon and grenade looks like: a few plain boxes for now, drawn from the side in metres, pointing to -z.
// The same model is used in your hands, in other players' hands, on the ground and as a picture in the shop.
// To use a real model, load it (for example with GLTFLoader) and return it from makeWeapon instead.
import * as THREE from 'three';
import { W, CANOPY } from '../sim/weapons.js';
import { SPECIAL } from './gadgets.js';
import { FRUIT, fruit } from './fruit.js';
import { model, meshFor } from './models.js';
import { herring } from './tin.js';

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
  fpv: [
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
  // what you steer the drone with
  pad: [
    [0.24, 0.05, 0.13, 0, 0, 0, 0xf4efe2],
    [0.16, 0.01, 0.09, 0, 0.03, 0, DARK],
    [0.02, 0.04, 0.02, -0.09, 0.04, 0, 0x5fd0c0],
    [0.02, 0.04, 0.02, 0.09, 0.04, 0, 0x5fd0c0],
    [0.008, 0.18, 0.008, 0.1, 0.1, -0.06, DARK],
  ],
  // these are only pictures in the shop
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
  barding: [
    [0.46, 0.2, 0.2, 0, 0, 0, 0x8d9aa6],
    [0.13, 0.26, 0.22, -0.2, -0.05, 0, 0x5a6672],
    [0.13, 0.26, 0.22, 0.2, -0.05, 0, 0x5a6672],
    [0.14, 0.2, 0.2, -0.28, 0.17, 0, 0x8d9aa6],
    [0.22, 0.1, 0.2, -0.36, 0.28, 0, 0x5a6672],
  ],
  saddle: [
    [0.5, 0.07, 0.2, 0, 0, 0, 0x8a5230],
    [0.1, 0.14, 0.2, 0.22, 0.08, 0, 0x8a5230],
    [0.06, 0.1, 0.06, -0.21, 0.08, 0, DARK],
    [0.26, 0.24, 0.22, -0.02, -0.14, 0, 0x5c3219],
    [0.03, 0.2, 0.23, -0.02, -0.26, 0, DARK],
    [0.12, 0.03, 0.23, -0.02, -0.37, 0, GREY],
  ],
};

// four legs of the drone, each with its rotor: [x, z, size]
const ROTORS = [
  [-0.15, -0.1, 0.11],
  [0.15, -0.1, 0.11],
  [-0.12, 0.1, 0.085],
  [0.12, 0.1, 0.085],
];
const cache = {};
const solid = (color) => (cache[color] ||= new THREE.MeshLambertMaterial({ color }));
const cube = new THREE.BoxGeometry(1, 1, 1),
  ball = new THREE.SphereGeometry(0.07, 16, 12);

// A square plate standing on its corner, with a lamp at each corner and a lens in the middle. Its back is towards -z, the wall.
// lens is a mesh of its own, so it can take the colour of its team and blink
function makeTrap(group) {
  const plate = new THREE.Group(),
    box = (x, y, z, px, py, pz, col, to = plate) => {
      const m = new THREE.Mesh(cube, solid(col));
      m.scale.set(x, y, z);
      m.position.set(px, py, pz);
      m.castShadow = true;
      to.add(m);
      return m;
    };
  plate.rotation.z = Math.PI / 4;
  box(0.22, 0.22, 0.03, 0, 0, -0.03, DARK);
  box(0.18, 0.18, 0.05, 0, 0, 0, 0xe9e0cc);
  for (const x of [-1, 1]) for (const y of [-1, 1]) box(0.045, 0.045, 0.06, x * 0.085, y * 0.085, 0, 0x7b4b94);
  box(0.09, 0.09, 0.03, 0, 0, 0.035, DARK);
  const lens = new THREE.Mesh(cube, new THREE.MeshBasicMaterial({ color: W.trap.color }));
  lens.scale.set(0.05, 0.05, 0.03);
  lens.position.z = 0.05;
  plate.add(lens);
  group.add(plate);
  return { id: 'trap', group, lens, muzzle: [0, 0, 0.06] };
}

// ---- the Mayfly
// An insect of a drone: one big glass eye, a rotor in a ring at the end of each wing, and a striped tail that carries the charge.
// eye takes the colour of its team, blades spin
const hoop = new THREE.TorusGeometry(1, 0.09, 6, 20),
  dome = new THREE.SphereGeometry(1, 16, 12),
  blur = new THREE.MeshBasicMaterial({ color: 0xdff5f0, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }),
  disc = new THREE.CircleGeometry(1, 20);
function makeMayfly(group) {
  const put = (geo, mat, s, at, to = group) => {
      const m = new THREE.Mesh(geo, mat);
      m.scale.set(...s);
      m.position.set(...at);
      m.castShadow = mat !== blur;
      to.add(m);
      return m;
    },
    TEAL = solid(0x5fd0c0),
    SHELL = solid(0xf4efe2),
    INK = solid(DARK);
  put(dome, SHELL, [0.055, 0.05, 0.09], [0, 0, -0.02]);
  const eye = put(dome, new THREE.MeshBasicMaterial({ color: W.mayfly.color }), [0.036, 0.036, 0.03], [0, 0.004, -0.095]);
  put(dome, INK, [0.046, 0.046, 0.034], [0, 0.004, -0.082]);
  // the tail, thinner and thinner and a little raised
  for (let i = 0; i < 6; i++) {
    const s = 0.036 - i * 0.004;
    put(dome, i % 2 ? INK : solid(0xf2a93b), [s, s, 0.026], [0, 0.004 + i * i * 0.0022, 0.075 + i * 0.034]);
  }
  for (const x of [-1, 1]) put(cube, INK, [0.004, 0.004, 0.09], [x * 0.012, 0.075, 0.3]).rotation.set(-0.5, x * 0.3, 0);
  const blades = ROTORS.map(([x, z, r]) => {
    const l = Math.hypot(x, z),
      arm = put(cube, INK, [0.014, 0.01, l], [x / 2, 0.022, z / 2]);
    arm.rotation.y = Math.atan2(x, z);
    put(hoop, TEAL, [r, r, r], [x, 0.03, z]).rotation.x = Math.PI / 2;
    put(disc, blur, [r * 0.92, r * 0.92, 1], [x, 0.03, z]).rotation.x = -Math.PI / 2;
    const b = new THREE.Group();
    b.position.set(x, 0.032, z);
    put(cube, INK, [r * 1.75, 0.005, 0.014], [0, 0, 0], b);
    put(cube, INK, [0.02, 0.022, 0.02], [0, 0, 0], b);
    group.add(b);
    return b;
  });
  return { id: 'mayfly', group, eye, blades, muzzle: [0, 0, -0.13] };
}

// ---- the umbrella
// Eight panels in eight colours: a cream star in the middle, and round the edge a band in the colour from across the canopy
const PANELS = [0xe8443a, 0xf58a2c, 0xf9d13e, 0x4fb84c, 0x25b5b0, 0x3a72e0, 0x8a4fd0, 0xf062a4],
  CREAM = 0xfff3da,
  DOME = 0.26, // how deep the canopy is
  GRIP = 0.42; // from the hand to the middle of the canopy
export { GRIP };
// a point on the cloth: k from the middle to the edge, a the angle, u across the panel
const cloth = (k, a, u, off = 0) => {
  const r = CANOPY.r * k * (1 - 0.05 * k * k * Math.sin(u * Math.PI));
  return [Math.cos(a) * r, Math.sin(a) * r, DOME * (k * k - 0.55) + off];
};
let canopyGeo, ribGeo;
function sew() {
  const pos = [],
    col = [],
    bones = [],
    n = PANELS.length,
    across = 6,
    rows = [0, 0.14, 0.3, 0.48, 0.66, 0.82, 1],
    c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const A = (u) => ((i + u) / n) * Math.PI * 2 + Math.PI / n;
    for (let j = 0; j < across; j++)
      for (let r = 0; r < rows.length - 1; r++) {
        const u = [j / across, (j + 1) / across],
          mid = Math.abs((u[0] + u[1]) / 2 - 0.5) * 2,
          p = (k, v) => cloth(rows[k], A(v), v);
        c.set(r === rows.length - 2 ? PANELS[(i + 3) % n] : r < (mid < 0.4 ? 2 : 1) ? CREAM : PANELS[i]);
        for (const v of [p(r, u[0]), p(r + 1, u[0]), p(r + 1, u[1]), p(r, u[0]), p(r + 1, u[1]), p(r, u[1])]) {
          pos.push(...v);
          col.push(c.r, c.g, c.b);
        }
      }
    // the rib along the seam, on the inside
    const a = A(0),
      sx = -Math.sin(a) * 0.006,
      sy = Math.cos(a) * 0.006;
    for (let r = 0; r < rows.length - 1; r++) {
      const p = cloth(rows[r], a, 0, 0.008),
        q = cloth(rows[r + 1], a, 0, 0.008),
        P = [
          [p[0] - sx, p[1] - sy, p[2]],
          [p[0] + sx, p[1] + sy, p[2]],
          [q[0] + sx, q[1] + sy, q[2]],
          [q[0] - sx, q[1] - sy, q[2]],
        ];
      for (const k of [0, 1, 2, 0, 2, 3]) bones.push(...P[k]);
    }
  }
  const make = (v) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    return g;
  };
  canopyGeo = make(pos);
  canopyGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  canopyGeo.computeVertexNormals();
  ribGeo = make(bones);
  ribGeo.computeVertexNormals();
}
const bone = new THREE.MeshLambertMaterial({ color: DARK, side: THREE.DoubleSide }),
  hook = new THREE.TorusGeometry(0.045, 0.012, 8, 14, Math.PI);
// canopy is a group of its own, so it can fold. fabric belongs to this one umbrella, so you can see through your own
function makeUmbrella(group) {
  if (!canopyGeo) sew();
  const canopy = new THREE.Group(),
    fabric = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    box = (x, y, z, px, py, pz, col) => {
      const m = new THREE.Mesh(cube, solid(col));
      m.scale.set(x, y, z);
      m.position.set(px, py, pz);
      group.add(m);
    };
  canopy.add(new THREE.Mesh(canopyGeo, fabric), new THREE.Mesh(ribGeo, bone));
  canopy.position.z = -GRIP;
  group.add(canopy);
  const tip = GRIP + DOME * 0.55;
  box(0.016, 0.016, tip + 0.12, 0, 0, 0.12 - (tip + 0.12) / 2, 0xd5dbe0);
  box(0.022, 0.022, 0.07, 0, 0, -tip - 0.035, DARK);
  box(0.034, 0.034, 0.12, 0, 0, 0.06, WOOD);
  const h = new THREE.Mesh(hook, solid(WOOD));
  h.position.set(0, -0.045, 0.12);
  h.rotation.set(0, Math.PI / 2, 0);
  h.rotation.order = 'YXZ';
  h.rotation.z = -Math.PI / 2;
  group.add(h);
  // the tears that show how much it has taken
  const holes = Array.from({ length: 12 }, (_, i) => {
    const m = new THREE.Mesh(ball, solid(0x1d2024)),
      a = i * 2.4 + 0.5,
      k = 0.28 + ((i * 7) % 12) * 0.052;
    m.position.set(...cloth(k, a, 0.5));
    m.scale.set(0.34 + (i % 3) * 0.12, 0.3, 0.16);
    m.rotation.z = a;
    m.visible = false;
    canopy.add(m);
    return m;
  });
  group.traverse((o) => {
    o.castShadow = true;
  });
  return { id: 'umbrella', group, canopy, fabric, holes, muzzle: [0, 0, -tip - 0.07] };
}
// k: how far it is open, 0 to 1. left: what the canopy can still take
export function poseUmbrella(w, k, left = W.umbrella.mag) {
  const s = 0.1 + 0.9 * k;
  w.canopy.scale.set(s, s, 2.1 - 1.1 * k);
  const n = Math.ceil((1 - left / W.umbrella.mag) * w.holes.length);
  w.holes.forEach((m, i) => {
    m.visible = i < n && k > 0.5;
  });
}
export const opened = (g, p) => {
  const k = Math.min(1, Math.max(0, (g.time - p.drawAt) / W.umbrella.open));
  return 1 - (1 - k) ** 3;
};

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
// ---- the steel ones, made in Blender (art/harbor.py)
const paint = {};
const gear = { helm: 'helmet', vest: 'plate', kit: 'kit', bomblet: 'grenade' };
function steel(id, lod) {
  const group = new THREE.Group();
  const grenade = W[id]?.mode === 'grenade';
  const base = grenade ? 'grenade' : id === 'dual' ? 'pistol' : gear[id] || id;
  const color = grenade ? (paint[id] ||= new THREE.Color(W[id].color)) : undefined;
  const body = model(base, color,lod);
  group.add(body);
  const pistol = ['pistol','bolter','dart'].includes(base);
  const rifle = ['carbine','cryo','shotgun'].includes(base);
  const slide=pistol ? body : null;
  if(pistol) group.add(model(base+'Frame'));
  const magazine = pistol || rifle ? model(pistol?'smallMag':'magazine',undefined,lod) : null;
  if(magazine) group.add(magazine);
  const bolt=!lod && ['rifle','carbine','smg','cryo','shotgun','sniper'].includes(id)?model('bolt'):null;
  if(bolt) group.add(bolt);
  const muzzle = [...(body.userData.muzzle || [0,0,0])];
  if (['smg','sniper','rifle'].includes(id)) {
    group.add(model(id+'Mod'));
    muzzle[2] -= .064;
  }
  if (id === 'dual') {
    body.position.x = -.105;
    for (const o of group.children) o.position.x=-.105;
    for(const piece of ['pistol','pistolFrame','smallMag']) {
      const second=model(piece,undefined,lod);
      second.position.x=muzzle[0]=.105;
      group.add(second);
    }
  }
  return { id, group, muzzle, slide, magazine, bolt, body };
}
// Every gun is steel and fruit at once: the fruit sits on the steel one.
// How: [size, x, y, z, turned over x, y, z]. z counts from the middle of the gun
const ON = {
  pistol: [0.55, 0, 0.055, -0.02],
  dual: [0.6, 0, 0.055, -0.03],
  dart: [0.6, 0, 0.06, -0.03],
  bolter: [0.55, 0, 0.055, -0.02],
  sniper: [0.55, 0, 0.12, -0.02],
  charge: [0.6, 0, 0.13, -0.02],
  shortbow: [1, 0.012, 0, 0],
  longbow: [1, 0.012, 0, 0],
  javelin: [0.9, 0, 0.028, 0.02],
  boomerang: [0.9, 0, 0.03, 0],
  knife: [0.75, 0, 0.03, -0.02],
  baton: [0.8, 0, 0.035, -0.06],
  hammer: [0.9, 0, 0.05, 0],
  bomb: [0.8, 0, 0.05, 0],
};
function both(id, lod) {
  const w = steel(id, lod),
    { mesh } = fruit(id),
    [k, x, y, z, a = 0, b = 0, c = 0] = ON[id] || ON[W[id]?.mode] || [0.6, 0, 0.09, -0.06];
  mesh.castShadow = true;
  mesh.scale.setScalar(k);
  mesh.position.set(x, y, z);
  mesh.rotation.set(a, b, c);
  w.group.add(mesh);
  w.fruit = mesh;
  return w;
}
// one of these in each hand
const PAIRS = { snipers: 'sniper' };
// { group, muzzle }: muzzle is where shots seem to come out
// A pair also has sides, the left and the right one, and muzzles to match
// lod: '' for your own hands, 'World' for other players, 'Far' for things a long way off
export function makeWeapon(id, lod = 'World') {
  if (id === 'herring') return herring(lod);
  if (PAIRS[id]) {
    const group = new THREE.Group(),
      two = [-0.2, 0.2].map((x) => {
        const one = makeWeapon(PAIRS[id], lod);
        one.group.position.x = x;
        group.add(one.group);
        return one;
      });
    return { id, group, sides: two.map((o) => o.group), muzzles: two.map((o) => o.muzzle), muzzle: two[1].muzzle, hand: 1 };
  }
  const group = new THREE.Group(),
    w = W[id];
  if (id === 'trap') return makeTrap(group);
  if (id === 'umbrella') return makeUmbrella(group);
  if (id === 'mayfly') return makeMayfly(group);
  let far = 0;
  const own = gear[id] || (w?.mode === 'grenade' ? 'grenade' : id === 'dual' ? 'pistol' : id);
  if (meshFor(own)) return FRUIT[id] ? both(id, lod) : steel(id, lod);
  if (FRUIT[id]) {
    const { mesh, muzzle } = fruit(id);
    mesh.castShadow = true;
    group.add(mesh);
    return { id, group, muzzle };
  }

  if (id === 'swarmbug') {
    giantRoach(group);
    far = -0.59;
  } else if (w?.mode === 'grenade') {
    group.add(new THREE.Mesh(ball, solid(w.color)));
    const cap = new THREE.Mesh(cube, solid(DARK));
    cap.scale.set(0.04, 0.05, 0.04);
    cap.position.y = 0.08;
    group.add(cap);
  } else if (SPECIAL[id]) {
    const m = SPECIAL[id]();
    group.add(m);
    far = new THREE.Box3().setFromObject(m).min.z;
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
