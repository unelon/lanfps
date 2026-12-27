// Everything short-lived: shots in the air, sparks, explosions, clouds, things on the ground and the planted bomb.
import * as THREE from 'three';
import { W } from '../sim/weapons.js';
import { makeWeapon } from './weapons.js';
import { fruitShot } from './fruit.js';

const R = Math.random,
  UP = new THREE.Vector3(0, 0, -1),
  dir = new THREE.Vector3();
let amount = 1;
export const setParticles = (k) => {
  amount = k;
};
const ball = new THREE.SphereGeometry(1, 20, 14),
  cube = new THREE.BoxGeometry(1, 1, 1);
const plain = (color, o = {}) => new THREE.MeshBasicMaterial({ color, ...o });
// colours of the clouds that grenades leave behind
const CLOUD = { fog: [0xb8bec4, 0.93], poison: [0x7fc34a, 0.35], burn: [0xff7a2a, 0.45], slowfield: [0xf2cf7a, 0.22], vortex: [0x7a3fe0, 0.4] };

// many small dots drawn at once
class Sparks {
  constructor(scene, n = 900) {
    this.n = n;
    this.i = 0;
    this.d = Array.from({ length: n }, () => ({ l: 0 }));
    const g = (this.g = new THREE.BufferGeometry());
    this.pos = new Float32Array(n * 3).fill(-99);
    this.col = new Float32Array(n * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const m = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.07, vertexColors: true }));
    m.frustumCulled = false;
    scene.add(m);
  }
  add(x, y, z, n, color, speed, life = 0.5, grav = 9) {
    const c = new THREE.Color(color);
    for (let i = 0; i < n * amount; i++) {
      const k = (this.i = (this.i + 1) % this.n);
      this.d[k] = { x, y, z, vx: (R() - 0.5) * speed, vy: (R() - 0.25) * speed, vz: (R() - 0.5) * speed, l: life * (0.4 + R() * 0.6), grav };
      this.col.set([c.r, c.g, c.b], k * 3);
    }
  }
  clear() {
    for (const p of this.d) p.l = 0;
  }
  update(dt) {
    this.d.forEach((p, i) => {
      if (p.l > 0) {
        p.l -= dt;
        p.vy -= p.grav * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        this.pos.set([p.x, p.l > 0 ? p.y : -99, p.z], i * 3);
      } else this.pos[i * 3 + 1] = -99;
    });
    this.g.attributes.position.needsUpdate = this.g.attributes.color.needsUpdate = true;
  }
}

export class Effects {
  constructor(stage) {
    this.stage = stage;
    this.scene = stage.scene;
    this.sparks = new Sparks(this.scene);
    this.fading = [];
    this.shots = new Map();
    this.thrown = new Map();
    this.clouds = new Map();
    this.items = new Map();
    this.beat = 0;
    this.inFog = 0;
    const bomb = (this.bomb = makeWeapon('bomb').group);
    this.lamp = new THREE.Mesh(ball, plain(0xff2a1a));
    this.lamp.scale.setScalar(0.03);
    this.lamp.position.y = 0.29; // on the tip
    bomb.add(this.lamp);
    bomb.visible = false;
    this.scene.add(bomb);
  }
  clear() {
    this.sparks.clear();
    for (const f of this.fading) this.scene.remove(f.o);
    this.fading = [];
    for (const m of [this.shots, this.thrown, this.clouds, this.items]) {
      for (const o of m.values()) this.scene.remove(o);
      m.clear();
    }
  }
  // something that fades away: grow is how much bigger it gets
  fade(o, life, grow = 0) {
    o.material.transparent = true;
    this.scene.add(o);
    this.fading.push({ o, life, t: life, s: o.scale.clone(), grow, a: o.material.opacity });
  }
  line(a, b, color, thick = 0.02, life = 0.08) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (l < 0.05) return;
    const m = new THREE.Mesh(cube, plain(color, { opacity: 0.8 }));
    m.scale.set(thick, thick, l);
    m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    m.lookAt(b[0], b[1], b[2]);
    this.fade(m, life);
  }
  ring(x, y, z, r, color, life = 0.35) {
    const m = new THREE.Mesh(ball, plain(color, { opacity: 0.55, depthWrite: false }));
    m.position.set(x, y, z);
    m.scale.setScalar(r * 0.3);
    this.fade(m, life, 2.4);
  }
  boom(e, r, color) {
    this.ring(e.x, e.y, e.z, r, color);
    this.stage.light(e.x, e.y + 0.5, e.z, color, 90, r * 5, 0.3);
    this.sparks.add(e.x, e.y, e.z, 40, color, 9, 0.7);
  }

  // ------------------------------------------------ what happens in the match, see happen() in main.js
  flash(at) {
    this.stage.light(...at, 0xffd9a0, 14, 7, 0.06);
    const m = new THREE.Mesh(ball, plain(0xffe2a8, { opacity: 0.8 }));
    m.position.set(...at);
    m.scale.setScalar(0.05);
    this.fade(m, 0.05);
  }
  trail(e, at) {
    this.line(at, [e.x + e.d[0] * e.len, e.y + e.d[1] * e.len, e.z + e.d[2] * e.len], 0xfff1c9, 0.012, 0.06);
  }
  beam(e, at) {
    this.line(at, [e.x + e.d[0] * e.len, e.y + e.d[1] * e.len, e.z + e.d[2] * e.len], 0xffe37a, 0.04 + 0.05 * e.pow, 0.3);
  }
  bolt(e, at) {
    let a = at;
    for (const b of e.path) {
      this.line(a, b, 0xa99bff, 0.03, 0.14);
      a = b;
    }
  }
  impact(e) {
    this.sparks.add(e.x + e.nx * 0.03, e.y + e.ny * 0.03, e.z + e.nz * 0.03, 5, 0xd9d2c5, 2.5, 0.35);
  }
  flesh(e) {
    this.sparks.add(e.x, e.y, e.z, e.kills ? 22 : 10, e.vest ? 0xbfc9d4 : 0xc23a2e, 3.4, 0.5);
  }
  burst(e) {
    this.boom(e, e.w.blast, e.w.rocket ? 0xffa347 : 0xff7a4a);
  }
  // grenades
  hop(e) {
    this.boom(e, 3, 0xffc23a);
  }
  pop(e) {
    this.sparks.add(e.x, e.y, e.z, 12, W[e.id].color, 4, 0.4);
  }
  fire(e) {
    this.boom(e, 5, 0xff6a1e);
  }
  flare(e) {
    this.stage.light(e.x, e.y, e.z, 0xffffff, 400, 40, 0.3);
    this.ring(e.x, e.y, e.z, 3, 0xffffff, 0.25);
  }
  collapse(e) {
    this.boom(e, 4, 0x9a5cff);
  }
  absorbed(e) {
    this.sparks.add(e.x, e.y, e.z, 6, 0x9a5cff, 2, 0.25);
  }
  explode(e) {
    this.boom(e, 20, 0xffa040);
    this.sparks.add(e.x, e.y + 1, e.z, 200, 0xffb060, 26, 1.6);
  }

  // one object on screen for each thing in the list
  sync(map, list, key, make, place) {
    const seen = new Set();
    for (const s of list) {
      const k = key(s);
      seen.add(k);
      let o = map.get(k);
      if (!o) {
        o = make(s);
        map.set(k, o);
        this.scene.add(o);
      }
      place(o, s);
    }
    for (const [k, o] of map)
      if (!seen.has(k)) {
        this.scene.remove(o);
        map.delete(k);
      }
  }
  makeShot({ w }) {
    const f = fruitShot(w);
    if (f) return new THREE.Group().add(f);
    if (w.orb) {
      const m = new THREE.Mesh(ball, plain(0xff7a3a));
      m.scale.setScalar(w.orb * 0.8);
      return m;
    }
    if (w.wave) {
      const m = new THREE.Mesh(cube, plain(0x7fe0d8, { transparent: true, opacity: 0.6 }));
      return m;
    }
    if (w.back || w.rocket || w.falls || w.id === 'javelin') {
      const g = new THREE.Group(),
        m = w.back || w.id === 'javelin' ? makeWeapon(w.id).group : new THREE.Mesh(cube, plain(0x4a5058));
      if (m.isMesh) m.scale.set(0.12, 0.12, w.rocket ? 0.45 : 0.16);
      g.add(m);
      return g;
    }
    const m = new THREE.Mesh(cube, plain(w.slow ? 0x9fe4ff : w.seek ? 0xffd45a : 0xfff0b8));
    m.scale.set(0.03, 0.03, w.seek ? 0.08 : 0.35);
    return m;
  }
  update(g, dt, eye) {
    this.sync(
      this.shots,
      g.shots,
      (s) => s.id,
      (s) => this.makeShot(s),
      (o, s) => {
        o.position.set(s.x, s.y, s.z);
        o.quaternion.setFromUnitVectors(UP, dir.set(s.vx, s.vy, s.vz).normalize());
        if (s.w.wave) {
          const k = s.w.wave;
          o.scale.set((k.r0 + (k.r1 - k.r0) * Math.min(1, s.dist / k.len)) * 2, 0.5, 0.08);
        }
        if (s.w.back) o.children[0].rotation.y += dt * 25;
        if (s.w.rocket) this.sparks.add(s.x, s.y, s.z, 1, 0xcfcfcf, 0.8, 0.6, 0);
      },
    );
    this.sync(
      this.thrown,
      g.thrown,
      (s) => s.fid,
      (s) => makeWeapon(s.id).group,
      (o, s) => {
        o.position.set(s.x, s.y, s.z);
        o.rotation.x += dt * 9;
      },
    );
    this.sync(
      this.items,
      g.items,
      (o) => o,
      (s) => makeWeapon(s.it.id).group,
      (o, s) => {
        o.position.set(s.x, s.y + 0.03, s.z);
        o.rotation.set(0, s.yaw || 0, s.it.id === 'bomb' ? 0 : Math.PI / 2);
      },
    );
    this.sync(
      this.clouds,
      g.clouds,
      (c) => c,
      (c) => {
        const [color, opacity] = CLOUD[c.kind],
          m = new THREE.Mesh(ball, plain(color, { transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
        m.renderOrder = 2;
        m.userData.a = opacity;
        return m;
      },
      (o, c) => {
        const age = g.time - c.t0,
          left = c.t1 - g.time,
          k = Math.min(1, age / 0.5) * Math.min(1, Math.max(0, left / 0.5)),
          flat = c.kind === 'burn' ? 0.12 : c.kind === 'fog' || c.kind === 'poison' ? 0.75 : 1,
          r = c.kind === 'vortex' ? 0.9 + Math.sin(age * 20) * 0.1 : c.r;
        o.position.set(c.x, c.y + (c.kind === 'fog' || c.kind === 'poison' ? 1 : 0.05), c.z);
        o.scale.set(r * k + 0.01, r * flat * k + 0.01, r * k + 0.01);
        o.material.opacity = o.userData.a * Math.min(1, Math.max(0, left / 0.7));
        if (c.kind === 'burn' && R() < dt * 30)
          this.sparks.add(c.x + (R() - 0.5) * c.r * 1.6, c.y + 0.1, c.z + (R() - 0.5) * c.r * 1.6, 2, 0xffa03a, 1.4, 0.7, -2);
      },
    );
    // how deep in smoke the camera is
    this.inFog = 0;
    if (eye)
      for (const c of g.clouds)
        if (c.kind === 'fog') {
          const d = Math.hypot(eye.x - c.x, (eye.y - c.y - 1) / 0.75, eye.z - c.z) / c.r;
          this.inFog = Math.max(this.inFog, Math.min(1, (1 - d) * 4) * Math.min(1, (g.time - c.t0) / 0.5) * Math.min(1, Math.max(0, (c.t1 - g.time) / 0.7)));
        }

    // the planted bomb blinks and beeps faster and faster
    const b = g.objective;
    this.beat = 0;
    this.bomb.visible = b.state === 'planted' || (b.state === 'defused' && b.x !== undefined);
    if (this.bomb.visible) {
      this.bomb.position.set(b.x, b.y + 0.05, b.z);
      this.bomb.rotation.y = b.yaw || 0;
      const k = Math.max(0, Math.min(1, (g.time - b.t0) / (b.end - b.t0))),
        every = 1 - 0.85 * k;
      this.blink = (this.blink || 0) + dt;
      if (b.state === 'planted' && this.blink > every) {
        this.blink = 0;
        this.beat = 0.01 + k;
      }
      this.lamp.visible = b.state === 'planted' && this.blink < 0.1;
      this.lamp.material.color.set(0xff2a1a);
    }
    for (const f of this.fading) {
      f.t -= dt;
      const k = Math.max(0, f.t / f.life);
      f.o.material.opacity = f.a * k;
      if (f.grow) f.o.scale.copy(f.s).multiplyScalar(1 + f.grow * (1 - k));
      if (f.t <= 0) {
        this.scene.remove(f.o);
        f.o.material.dispose();
      }
    }
    this.fading = this.fading.filter((f) => f.t > 0);
    this.sparks.update(dt);
  }
}
