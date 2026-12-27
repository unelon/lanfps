// The special things: Lasse's head, dollar bills, the shield, beer crates and turrets. All made from plain Three.js shapes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BUILD } from '../sim/weapons.js';
import { makePet } from './pets.js';

const mats = {};
const mat = (color, o = {}) => (mats[color + JSON.stringify(o)] ||= new THREE.MeshLambertMaterial({ color, ...o }));
const cube = new THREE.BoxGeometry(1, 1, 1),
  ball = new THREE.SphereGeometry(1, 20, 14),
  can = new THREE.CylinderGeometry(1, 1, 1, 14);
const put = (g, geo, m, s, p, r = [0, 0, 0]) => {
  const o = new THREE.Mesh(geo, m);
  o.scale.set(...s);
  o.position.set(...p);
  o.rotation.set(...r);
  g.add(o);
  return o;
};

// a big cartoon head that looks towards -z, one metre from ear to ear at size 1
export function lasseHead(size = 1) {
  const g = new THREE.Group(),
    skin = mat(0xeebd98),
    hair = mat(0x6b4526),
    white = mat(0xffffff),
    black = mat(0x1d1f22);
  put(g, ball, skin, [0.43, 0.52, 0.45], [0, 0, 0]);
  put(g, ball, hair, [0.46, 0.36, 0.45], [0, 0.26, 0.09]);
  for (let i = -2; i <= 2; i++) put(g, ball, hair, [0.13, 0.12, 0.15], [i * 0.14, 0.4 - Math.abs(i) * 0.05, -0.27 + Math.abs(i) * 0.04]);
  put(g, ball, hair, [0.33, 0.2, 0.32], [0, -0.35, -0.1]); // beard
  put(g, ball, mat(0x7a1f24), [0.17, 0.12, 0.08], [0, -0.24, -0.39]); // the mouth says "BOOM"
  put(g, cube, white, [0.2, 0.04, 0.05], [0, -0.165, -0.445]);
  put(g, ball, mat(0xe2a07c), [0.075, 0.09, 0.1], [0, -0.03, -0.46]);
  for (const s of [-1, 1]) {
    put(g, ball, skin, [0.07, 0.12, 0.09], [s * 0.44, 0, 0.03]);
    put(g, ball, white, [0.105, 0.115, 0.07], [s * 0.165, 0.1, -0.385]);
    put(g, ball, black, [0.045, 0.055, 0.04], [s * 0.15, 0.1, -0.44]);
    put(g, cube, hair, [0.2, 0.045, 0.05], [s * 0.17, 0.25, -0.41], [0, 0, s * 0.18]);
  }
  g.scale.setScalar(size);
  const all = new THREE.Group();
  all.add(g);
  return all;
}

// the front of a bill, painted here
let paint = null;
function billMat() {
  if (paint) return paint;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 112;
  const x = c.getContext('2d');
  x.fillStyle = '#7fbf7a';
  x.fillRect(0, 0, 256, 112);
  x.strokeStyle = '#1f5b2c';
  x.lineWidth = 7;
  x.strokeRect(8, 8, 240, 96);
  x.lineWidth = 2;
  x.strokeRect(17, 17, 222, 78);
  x.fillStyle = '#d6efcf';
  x.beginPath();
  x.ellipse(128, 56, 36, 34, 0, 0, 7);
  x.fill();
  x.stroke();
  x.fillStyle = '#1f5b2c';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = 'bold 56px Georgia, serif';
  x.fillText('$', 128, 59);
  x.font = 'bold 30px Georgia, serif';
  x.fillText('100', 53, 58);
  x.fillText('100', 203, 58);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return (paint = new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide }));
}
const sheet = new THREE.PlaneGeometry(1, 0.44, 8, 1).rotateX(-Math.PI / 2);
{
  // paper never lies quite flat
  const p = sheet.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, Math.sin(p.getX(i) * 5) * 0.025);
  sheet.computeVertexNormals();
}
export function bill(width) {
  const g = new THREE.Group(),
    m = new THREE.Mesh(sheet, billMat());
  m.scale.setScalar(width);
  g.add(m);
  return g;
}

function shield() {
  const g = new THREE.Group(),
    blue = mat(0x5d7288),
    rim = mat(0x3a444f);
  // the hand is at 0; the plate reaches from the shins to above the eyes
  put(g, cube, blue, [0.74, 1.08, 0.05], [0, -0.66, -0.12]);
  put(g, cube, blue, [0.74, 0.12, 0.05], [0, 0.42, -0.12]);
  for (const s of [-1, 1]) {
    put(g, cube, blue, [0.13, 0.5, 0.05], [s * 0.305, 0.12, -0.12]);
    put(g, cube, rim, [0.04, 1.7, 0.08], [s * 0.38, -0.36, -0.12]);
  }
  put(g, cube, mat(0xa9d8ee, { transparent: true, opacity: 0.28 }), [0.49, 0.48, 0.02], [0, 0.12, -0.12]);
  put(g, cube, mat(0xd9a531), [0.5, 0.07, 0.06], [0, -0.55, -0.125]);
  put(g, cube, rim, [0.22, 0.04, 0.06], [0, -0.1, -0.05]);
  return g;
}

function mindgun() {
  const g = new THREE.Group(),
    dark = mat(0x2c2740),
    glow = new THREE.MeshBasicMaterial({ color: 0xe05bff });
  put(g, cube, dark, [0.07, 0.1, 0.5], [0, 0, -0.1]);
  for (const y of [0.045, -0.03]) put(g, cube, mat(0x8d86a8), [0.03, 0.025, 0.75], [0, y, -0.65]);
  for (let i = 0; i < 4; i++) put(g, cube, glow, [0.05, 0.11, 0.02], [0, 0.008, -0.42 - i * 0.16]);
  put(g, cube, dark, [0.04, 0.13, 0.05], [0, -0.1, 0.02]);
  put(g, cube, dark, [0.04, 0.11, 0.2], [0, -0.02, 0.22]);
  // the brain in its jar
  for (const s of [-1, 1]) for (const z of [-0.15, -0.09, -0.03]) put(g, ball, mat(0xf0a0b8), [0.03, 0.035, 0.036], [s * 0.022, 0.095, z]);
  put(g, ball, mat(0xc9b6ff, { transparent: true, opacity: 0.3 }), [0.075, 0.075, 0.12], [0, 0.09, -0.09]);
  return g;
}

// one geometry with its colours in it, so a wall of crates is drawn at once
const tinted = (geo, color, s, p) => {
  const o = geo
      .clone()
      .scale(...s)
      .translate(...p),
    c = new THREE.Color(color),
    n = o.attributes.position.count,
    a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  o.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return o;
};
let crateGeo = null;
export const crateMat = new THREE.MeshLambertMaterial({ vertexColors: true });
export function crateShape() {
  if (crateGeo) return crateGeo;
  const { w, h } = BUILD.crate,
    L = [],
    red = 0xc8322b,
    deep = 0x9c241f,
    r = w / 2 - 0.025,
    neck = new THREE.CylinderGeometry(1, 1, 1, 8);
  L.push(tinted(cube, deep, [w - 0.02, 0.06, w - 0.02], [0, 0.03, 0]));
  for (const s of [-1, 1]) {
    // walls with a hole for the hand, and a strip along the middle
    for (const [y, t] of [
      [h * 0.3, h * 0.56],
      [h - 0.05, 0.1],
    ]) {
      L.push(tinted(cube, red, [w, t, 0.05], [0, y, s * r]), tinted(cube, red, [0.05, t, w], [s * r, y, 0]));
    }
    for (const q of [-1, 1]) {
      L.push(tinted(cube, red, [0.33, 0.2, 0.05], [q * 0.335, h * 0.72, s * r]), tinted(cube, red, [0.05, 0.2, 0.33], [s * r, h * 0.72, q * 0.335]));
    }
    L.push(tinted(cube, 0xf4d35e, [0.52, 0.17, 0.056], [0, h * 0.32, s * r]), tinted(cube, 0xf4d35e, [0.056, 0.17, 0.52], [s * r, h * 0.32, 0]));
  }
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      const x = -0.33 + i * 0.22,
        z = -0.33 + j * 0.22;
      L.push(tinted(neck, 0x5a3214, [0.085, 0.42, 0.085], [x, 0.27, z]), tinted(neck, 0x5a3214, [0.04, 0.2, 0.04], [x, 0.56, z]));
      L.push(tinted(neck, 0xe3bd4a, [0.05, 0.035, 0.05], [x, 0.67, z]));
    }
  return (crateGeo = mergeGeometries(L));
}

// userData.head turns towards whoever it shoots at
export function turret(side = 'def') {
  const g = new THREE.Group(),
    dark = mat(0x343b43),
    steel = mat(0x7d8994),
    team = mat(side === 'atk' ? 0xe8663c : 0x4a90e2);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    put(g, cube, dark, [0.09, 0.07, 0.42], [Math.sin(a) * 0.2, 0.05, Math.cos(a) * 0.2], [0, a, 0]);
  }
  put(g, can, steel, [0.09, 0.7, 0.09], [0, 0.38, 0]);
  put(g, can, dark, [0.17, 0.08, 0.17], [0, 0.72, 0]);
  const head = new THREE.Group();
  head.position.y = 0.94;
  put(head, cube, team, [0.42, 0.3, 0.44], [0, 0, 0]);
  put(head, cube, dark, [0.3, 0.08, 0.3], [0, 0.18, 0]);
  for (const s of [-1, 1]) {
    put(head, can, steel, [0.075, 0.5, 0.075], [s * 0.27, 0, -0.08], [Math.PI / 2, 0, 0]);
    put(head, can, dark, [0.05, 0.02, 0.05], [s * 0.27, 0, -0.335], [Math.PI / 2, 0, 0]);
  }
  const eye = put(head, ball, new THREE.MeshBasicMaterial({ color: 0x67f0ff }), [0.06, 0.06, 0.04], [0, 0.02, -0.225]);
  g.add(head);
  Object.assign(g.userData, { head, eye });
  return g;
}

// what makeWeapon asks for, by name
export const SPECIAL = {
  goat: () => makePet('goat').group,
  elephant: () => makePet('elephant').group,
  pelican() {
    const p = makePet('pelican');
    p.pose(0, 0, 0, true, 0.1, 1); // with its wings out
    return p.group;
  },
  antigrav() {
    const g = new THREE.Group(),
      dark = mat(0x2d3440),
      glow = new THREE.MeshBasicMaterial({ color: 0x6fe7ff }),
      ring = new THREE.TorusGeometry(1, 0.13, 8, 28);
    put(g, cube, dark, [0.3, 0.34, 0.12], [0, 0, 0]);
    for (const s of [-1, 1]) put(g, can, mat(0x8d99a6), [0.055, 0.32, 0.055], [s * 0.19, 0, 0]);
    put(g, ring, glow, [0.1, 0.1, 0.1], [0, 0.02, 0.07]);
    put(g, ball, glow, [0.045, 0.045, 0.045], [0, 0.02, 0.07]);
    for (const s of [-1, 1]) put(g, ball, glow, [0.05, 0.08, 0.05], [s * 0.19, -0.22, 0]);
    return g;
  },
  lasse() {
    const g = new THREE.Group(),
      m = mat(0x4c5a72);
    put(g, can, m, [0.06, 0.5, 0.06], [0, 0, -0.22], [Math.PI / 2, 0, 0]);
    put(g, can, mat(0xe0b23c), [0.08, 0.05, 0.08], [0, 0, -0.45], [Math.PI / 2, 0, 0]);
    put(g, cube, mat(0x33383e), [0.04, 0.14, 0.05], [0, -0.12, 0.02]);
    const h = lasseHead(0.2);
    h.position.set(0, 0.05, -0.55);
    h.rotation.y = Math.PI - 0.25; // it looks back at whoever holds it
    g.add(h);
    return g;
  },
  dollars() {
    const g = new THREE.Group();
    for (let i = -2; i <= 2; i++) {
      const b = bill(0.26);
      b.children[0].rotation.y = Math.PI / 2;
      b.position.set(i * 0.035, 0.01 + i * 0.004, -0.12);
      b.rotation.set(0.5, -i * 0.22, -i * 0.12, 'YXZ');
      g.add(b);
    }
    return g;
  },
  bill: () => bill(0.95),
  mindgun,
  shield,
  crate() {
    const g = new THREE.Group(),
      m = new THREE.Mesh(crateShape(), crateMat);
    m.scale.setScalar(0.32);
    m.position.set(0, -0.12, -0.2);
    g.add(m);
    return g;
  },
  turret() {
    const g = new THREE.Group(),
      m = turret();
    m.scale.setScalar(0.34);
    m.position.set(0, -0.2, -0.2);
    g.add(m);
    return g;
  },
  fastkit() {
    const g = new THREE.Group(),
      gold = mat(0xe8b52e);
    put(g, cube, gold, [0.32, 0.21, 0.13], [0, 0, 0]);
    put(g, cube, mat(0x8a6410), [0.14, 0.03, 0.04], [0, 0.13, 0]);
    put(g, cube, mat(0xffffff), [0.1, 0.03, 0.14], [0, 0, 0]);
    put(g, cube, mat(0xffffff), [0.03, 0.1, 0.14], [0, 0, 0]);
    return g;
  },
};
