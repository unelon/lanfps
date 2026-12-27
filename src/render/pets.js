// The animals from the shop: a goat, an elephant and a pelican, made from plain shapes. Forward is -z, and the rider sits at the height people.js expects.
import * as THREE from 'three';
import { ANIMAL } from '../sim/animals.js';

const mats = {},
  mat = (c) => (mats[c] ||= new THREE.MeshLambertMaterial({ color: c })),
  cube = new THREE.BoxGeometry(1, 1, 1),
  ball = new THREE.SphereGeometry(1, 18, 12),
  cone = new THREE.ConeGeometry(1, 1, 10);
const put = (to, geo, c, s, p, r) => {
  const m = new THREE.Mesh(geo, mat(c));
  m.scale.set(...s);
  m.position.set(...p);
  if (r) m.rotation.set(...r);
  m.castShadow = true;
  to.add(m);
  return m;
};
const joint = (to, x, y, z) => {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  to.add(g);
  return g;
};
const legs = (g, x, z0, z1, y, make) =>
  [
    [-x, z0, 0],
    [x, z0, Math.PI],
    [-x, z1, Math.PI],
    [x, z1, 0],
  ].map(([a, b, at]) => {
    const l = joint(g, a, y, b);
    make(l);
    return (stride, k) => (l.rotation.x = Math.sin(stride + at) * 0.6 * k);
  });

const MAKE = {
  goat(g) {
    const coat = 0xe9e4d8,
      horn = 0x6f5a41,
      dark = 0x3a332d;
    put(g, ball, coat, [0.29, 0.32, 0.68], [0, 0.8, 0.05]);
    put(g, cube, 0x9c2f3f, [0.5, 0.06, 0.5], [0, 1.09, 0.02]);
    put(g, cone, coat, [0.07, 0.22, 0.07], [0, 1.08, 0.7], [0.7, 0, 0]);
    const n = joint(g, 0, 0.95, -0.5);
    put(n, cube, coat, [0.18, 0.5, 0.2], [0, 0.2, -0.1], [-0.4, 0, 0]);
    put(n, ball, coat, [0.13, 0.14, 0.24], [0, 0.47, -0.3], [0.25, 0, 0]);
    put(n, ball, 0xc9a99a, [0.07, 0.06, 0.06], [0, 0.41, -0.52]);
    put(n, cone, 0xcfc8b8, [0.06, 0.26, 0.06], [0, 0.26, -0.44], [Math.PI, 0, 0]);
    for (const s of [-1, 1]) {
      put(n, cone, horn, [0.045, 0.3, 0.045], [s * 0.07, 0.69, -0.2], [0.5, 0, 0]);
      put(n, cone, horn, [0.03, 0.2, 0.03], [s * 0.075, 0.8, -0.04], [1.3, 0, 0]);
      put(n, ball, coat, [0.12, 0.035, 0.05], [s * 0.19, 0.5, -0.2], [0, 0, -s * 0.4]);
      put(n, ball, 0xd8b341, [0.03, 0.03, 0.03], [s * 0.115, 0.52, -0.36]);
      put(n, ball, dark, [0.015, 0.012, 0.024], [s * 0.138, 0.52, -0.37]);
    }
    const L = legs(g, 0.15, -0.36, 0.45, 0.62, (l) => {
      put(l, cube, coat, [0.09, 0.5, 0.1], [0, -0.25, 0]);
      put(l, cube, dark, [0.11, 0.1, 0.13], [0, -0.57, -0.01]);
    });
    return (st, k, duck) => {
      for (const l of L) l(st, k);
      n.rotation.x = -duck * 0.7 + Math.sin(st * 2) * 0.08 * k;
    };
  },
  // the head is where ANIMAL.elephant.head says it is, because hits count double there
  elephant(g) {
    const grey = 0x8b8f98,
      deep = 0x757984,
      H = ANIMAL.elephant.head;
    put(g, ball, grey, [0.58, 0.55, 0.92], [0, 0.98, 0.12]);
    put(g, cube, 0x2f62b8, [0.86, 0.08, 0.72], [0, 1.45, 0.02]);
    put(g, cube, 0xe5b53a, [0.9, 0.05, 0.12], [0, 1.45, -0.34]);
    put(g, cube, 0xe5b53a, [0.9, 0.05, 0.12], [0, 1.45, 0.38]);
    const tail = joint(g, 0, 1.15, 1);
    put(tail, cube, deep, [0.05, 0.55, 0.05], [0, -0.27, 0.05]);
    const n = joint(g, 0, H.up, -H.out);
    put(n, ball, grey, [0.38, 0.4, 0.4], [0, 0, 0]);
    put(n, ball, grey, [0.3, 0.2, 0.26], [0, 0.24, 0.02]);
    const ears = [-1, 1].map((s) => {
      const e = joint(n, s * 0.32, 0.08, 0.14);
      put(e, ball, deep, [0.36, 0.42, 0.05], [s * 0.3, -0.04, 0]);
      put(e, ball, 0xc79a9a, [0.27, 0.32, 0.045], [s * 0.3, -0.04, -0.018]);
      put(n, ball, 0xffffff, [0.055, 0.055, 0.04], [s * 0.2, 0.08, -0.33]);
      put(n, ball, 0x1d1f22, [0.028, 0.03, 0.03], [s * 0.21, 0.08, -0.36]);
      put(n, cone, 0xf4efdf, [0.05, 0.5, 0.05], [s * 0.18, -0.28, -0.46], [-2.0, 0, 0]);
      return [e, s];
    });
    const trunk = [];
    let at = joint(n, 0, -0.08, -0.36);
    for (let i = 0; i < 5; i++) {
      put(at, ball, i % 2 ? deep : grey, [0.15 - i * 0.017, 0.17, 0.15 - i * 0.017], [0, -0.12, 0]);
      trunk.push(at);
      at = joint(at, 0, -0.22, 0);
    }
    const L = legs(g, 0.32, -0.42, 0.62, 0.72, (l) => {
      put(l, cube, grey, [0.28, 0.66, 0.3], [0, -0.3, 0]);
      put(l, cube, 0xd9d2c2, [0.3, 0.09, 0.33], [0, -0.67, -0.01]);
    });
    return (st, k, duck, air, t) => {
      for (const l of L) l(st * 0.75, k * 0.8);
      for (const [e, s] of ears) e.rotation.y = s * (0.35 + Math.sin(t * 2.6) * 0.22);
      trunk.forEach((o, i) => {
        o.rotation.x = -0.12 + Math.sin(t * 1.7 + i * 0.6) * 0.13;
        o.rotation.z = Math.sin(t * 1.1 + i * 0.5) * 0.08;
      });
      tail.rotation.z = Math.sin(t * 3) * 0.35;
    };
  },
  pelican(g) {
    const white = 0xf6f4ee,
      beak = 0xf0a13a,
      pouch = 0xf5c451,
      tip = 0x33363b;
    put(g, ball, white, [0.36, 0.36, 0.7], [0, 0.78, 0.08]);
    put(g, cone, white, [0.24, 0.5, 0.09], [0, 0.8, 0.86], [Math.PI / 2, 0, 0]);
    put(g, cube, 0x2a8a86, [0.52, 0.06, 0.42], [0, 1.1, 0.04]);
    const n = joint(g, 0, 0.95, -0.5);
    put(n, ball, white, [0.12, 0.3, 0.13], [0, 0.12, -0.08], [-0.45, 0, 0]);
    put(n, ball, white, [0.15, 0.16, 0.18], [0, 0.4, -0.22]);
    put(n, cone, beak, [0.085, 0.75, 0.05], [0, 0.38, -0.72], [-Math.PI / 2, 0, 0]);
    const bag = put(n, ball, pouch, [0.075, 0.15, 0.3], [0, 0.26, -0.6]);
    for (const s of [-1, 1]) {
      put(n, ball, 0xf3b9a0, [0.03, 0.06, 0.07], [s * 0.13, 0.43, -0.3]);
      put(n, ball, 0x1d1f22, [0.02, 0.025, 0.025], [s * 0.155, 0.44, -0.31]);
    }
    const wings = [-1, 1].map((s) => {
      const a = joint(g, s * 0.3, 0.98, -0.05);
      put(a, cube, white, [0.85, 0.06, 0.6], [s * 0.42, 0, 0]);
      const b = joint(a, s * 0.84, 0, 0);
      put(b, cube, white, [0.55, 0.05, 0.5], [s * 0.27, 0, 0.03]);
      put(b, cube, tip, [0.35, 0.045, 0.42], [s * 0.7, 0, 0.07]);
      return { a, b, s };
    });
    const feet = [-1, 1].map((s) => {
      const l = joint(g, s * 0.14, 0.5, 0.1);
      put(l, cube, beak, [0.05, 0.48, 0.05], [0, -0.22, 0]);
      put(l, cube, beak, [0.2, 0.04, 0.26], [0, -0.47, -0.07]);
      return [l, s];
    });
    let open = 0;
    return (st, k, duck, air, t, dt) => {
      open += ((air ? 1 : 0) - open) * Math.min(1, dt * 7);
      for (const { a, b, s } of wings) {
        const f = Math.sin(t * 9) * 0.42 * open;
        a.rotation.z = s * (f + 0.12 * open - (1 - open) * 1.35);
        b.rotation.z = s * (f * 0.8 - (1 - open) * 0.25);
        b.visible = open > 0.15;
      }
      for (const [l, s] of feet) l.rotation.x = air ? 1.25 : Math.sin(st + (s > 0 ? Math.PI : 0)) * 0.6 * k;
      bag.scale.y = 0.15 + Math.sin(t * 5) * 0.015;
      n.rotation.x = air ? -0.25 : Math.sin(st * 2) * 0.07 * k;
    };
  },
};
export function makePet(kind) {
  const group = new THREE.Group(),
    pose = MAKE[kind](group);
  return { kind, group, pose, stride: 0 };
}

// draws every animal, with or without a rider
export class Pets {
  constructor(scene) {
    this.scene = scene;
    this.all = new Map();
    this.fallen = [];
  }
  clear() {
    for (const m of [...this.all.values(), ...this.fallen]) this.scene.remove(m.group);
    this.all.clear();
    this.fallen = [];
  }
  get(key, kind) {
    let m = this.all.get(key);
    if (m && m.kind !== kind) {
      this.scene.remove(m.group);
      m = null;
    }
    if (!m) {
      this.all.set(key, (m = makePet(kind)));
      this.scene.add(m.group);
    }
    m.seen = true;
    return m;
  }
  // it tips over and lies there for a moment
  fall(e) {
    const m = makePet(e.kind);
    m.group.position.set(e.x, e.y, e.z);
    m.group.rotation.y = e.yaw;
    m.t = 0;
    m.pose(0, 0, 0, false, 0, 0);
    this.scene.add(m.group);
    this.fallen.push(m);
  }
  update(g, dt, hide) {
    for (const m of this.all.values()) m.seen = false;
    for (const p of g.players) {
      if (!p.alive || !ANIMAL[p.mount]) continue;
      const m = this.get(p.id, p.mount),
        v = Math.hypot(p.vx, p.vz),
        s = (p === g.me && g.slip) || { x: 0, y: 0, z: 0 },
        air = g.flying(p);
      m.stride += v * dt * 1.9;
      m.sy = m.sy === undefined || Math.abs(m.sy - p.y) > 1.2 || !p.ground ? p.y : m.sy + (p.y - m.sy) * Math.min(1, dt * 16);
      m.group.visible = !(p === hide && p.zoom);
      m.group.position.set(p.x + s.x, m.sy + s.y, p.z + s.z);
      m.group.rotation.set(0, p.yaw, 0);
      m.pose(m.stride, Math.min(1, v / 5) * (p.ground ? 1 : 0.4), p.crouch || 0, air, g.time, dt);
    }
    for (const o of g.mounts) {
      if (!ANIMAL[o.team]) continue;
      const m = this.get(`${o.team} ${o.x} ${o.z}`, o.team);
      m.group.visible = true;
      m.group.position.set(o.x, o.y, o.z);
      m.group.rotation.set(0, o.yaw, 0);
      m.pose(0, 0, 0, false, g.time, dt);
    }
    for (const [k, m] of this.all)
      if (!m.seen) {
        const p = g.players.find((q) => q.id === k),
          at = m.group.position;
        if (p && !p.alive) this.fall({ kind: m.kind, x: at.x, y: at.y, z: at.z, yaw: m.group.rotation.y }); // it dies with its rider
        this.scene.remove(m.group);
        this.all.delete(k);
      }
    for (const m of this.fallen) {
      m.t += dt;
      m.group.rotation.z = (1 - (1 - Math.min(1, m.t / 0.6)) ** 2) * 1.5;
      m.group.position.y -= m.t > 3.5 ? dt * 0.9 : 0;
      if (m.t > 5) this.scene.remove(m.group);
    }
    this.fallen = this.fallen.filter((m) => m.t <= 5);
  }
}
