// Everything short-lived: shots in the air, sparks, explosions, clouds, things on the ground and the planted bomb.
import * as THREE from 'three';
import { W, TRAP, BUILD, STORM } from '../sim/weapons.js';
import { makeWeapon, poseUmbrella } from './weapons.js';
import { COLOR } from './people.js';
import { lasseHead, bill, turret, crateShape, crateMat } from './gadgets.js';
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
const CLOUD = {
  fog: [0xb8bec4, 0.93],
  poison: [0x7fc34a, 0.35],
  burn: [0xff7a2a, 0.45],
  slowfield: [0xf2cf7a, 0.22],
  bigfart: [0x8f8a24, 0.36],
  vortex: [0x7a3fe0, 0.4],
};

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
    this.traps = new Map();
    this.drones = new Map();
    this.hum = false;
    this.guns = new Map();
    // where the next crate or turret would go
    this.buildMark = new THREE.Mesh(cube, plain(0x7dff8a, { transparent: true, opacity: 0.35, depthWrite: false }));
    this.buildMark.visible = false;
    this.scene.add(this.buildMark);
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
    for (const m of [this.shots, this.thrown, this.clouds, this.items, this.traps, this.drones, this.guns]) {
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
    this.line(
      at,
      [e.x + e.d[0] * e.len, e.y + e.d[1] * e.len, e.z + e.d[2] * e.len],
      e.w?.rail ? 0xe05bff : 0xffe37a,
      0.04 + 0.05 * e.pow,
      e.w?.rail ? 0.6 : 0.3,
    );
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
  // cloth flies where an umbrella is hit, and all of it when it tears
  block(e) {
    for (const c of [0xf9d13e, 0xf062a4, 0x25b5b0]) this.sparks.add(e.x, e.y, e.z, 2 + Math.min(6, e.n / 20), c, 3, 0.4);
  }
  tear(e) {
    for (const c of [0xe8443a, 0xf58a2c, 0xf9d13e, 0x4fb84c, 0x25b5b0, 0x3a72e0, 0x8a4fd0, 0xf062a4]) this.sparks.add(e.x, e.y, e.z, 12, c, 5, 1, 4);
  }
  // from the clouds to the ground, never twice the same way
  lightning(e) {
    const way = (from, to, bends, thick) => {
      let a = from;
      for (let i = 1; i <= bends; i++) {
        const k = i / bends,
          j = i === bends ? 0 : 1.6,
          b = from.map((v, n) => v + (to[n] - v) * k + (n === 1 ? 0 : (R() - 0.5) * 2 * j));
        this.line(a, b, 0xffffff, thick, 0.55);
        this.line(a, b, 0x6a6cff, thick * 2.6, 0.45);
        if (thick > 0.1 && R() < 0.35) way(b, [b[0] + (R() - 0.5) * 12, Math.max(e.y + 3, b[1] - 9), b[2] + (R() - 0.5) * 12], 4, thick * 0.4);
        a = b;
      }
    };
    way([e.x + (R() - 0.5) * 8, e.y + 48, e.z + (R() - 0.5) * 8], [e.x, e.y, e.z], 11, 0.2);
    this.ring(e.x, e.y + 0.1, e.z, STORM.r, 0xcfe2ff, 0.45);
    this.stage.light(e.x, e.y + 3, e.z, 0xcfe0ff, 900, 60, 0.45);
    this.sparks.add(e.x, e.y + 0.2, e.z, 70, 0xe6f0ff, 12, 0.8);
  }
  clang(e) {
    this.sparks.add(e.x, e.y, e.z, 12, 0xffe08a, 4, 0.3);
  }
  wreck(e) {
    this.sparks.add(e.x, e.y, e.z, 26, e.id === 'crate' ? 0xc8322b : 0x7d8994, 5, 0.7);
    this.sparks.add(e.x, e.y, e.z, 18, e.id === 'crate' ? 0x5a3214 : 0xffb14a, 4, 0.8);
  }
  zapped(e) {
    this.stage.light(e.x, e.y, e.z, 0x8fe8ff, 12, 6, 0.08);
  }
  // crates and turrets
  built(g, dt) {
    const L = g.crates || [];
    if (this.pile !== L || this.pileN !== L.length || this.pileB !== g.built) {
      this.pile = L;
      this.pileN = L.length;
      this.pileB = g.built;
      if (!this.crates || this.crates.instanceMatrix.count < L.length) {
        if (this.crates) {
          this.scene.remove(this.crates);
          this.crates.dispose();
        }
        this.crates = new THREE.InstancedMesh(crateShape(), crateMat, Math.max(64, L.length * 2));
        this.crates.castShadow = this.crates.receiveShadow = true;
        this.crates.frustumCulled = false;
        this.scene.add(this.crates);
      }
      const m = new THREE.Matrix4();
      L.forEach((b, i) => this.crates.setMatrixAt(i, m.makeTranslation((b.x0 + b.x1) / 2, b.y0, (b.z0 + b.z1) / 2)));
      this.crates.count = L.length;
      this.crates.instanceMatrix.needsUpdate = true;
    }
    this.sync(
      this.guns,
      g.turrets || [],
      (t) => t.id,
      (t) => {
        const o = turret(t.side);
        o.traverse((q) => (q.castShadow = true));
        return o;
      },
      (o, t) => {
        o.position.set(t.x, t.y, t.z);
        const h = o.userData.head;
        if (t.foe) {
          const x = t.foe.x - t.x,
            z = t.foe.z - t.z,
            to = Math.atan2(-x, -z) - h.rotation.y;
          h.rotation.y += Math.atan2(Math.sin(to), Math.cos(to)) * Math.min(1, dt * 12);
          h.rotation.x += (Math.atan2(t.foe.y + 1 - t.y - 1, Math.hypot(x, z)) - h.rotation.x) * Math.min(1, dt * 12);
          h.rotation.order = 'YXZ';
        } else h.rotation.y += dt * 0.7;
        o.userData.eye.material.color.set(t.foe ? 0xff3b2a : 0x67f0ff);
      },
    );
  }
  planned(g, p) {
    const id = p?.cur === 6 && g.held(p)?.id,
      s = id && g.spotFor(p, id);
    this.buildMark.visible = !!s;
    if (!s) return;
    const { w, h } = BUILD[id];
    this.buildMark.scale.set(w, h, w);
    this.buildMark.position.set(s.x, s.y + h / 2 + 0.01, s.z);
    this.buildMark.material.color.set(s.ok ? 0x7dff8a : 0xff5a4a);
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
  trap(e) {
    if (e.len) this.line([e.x, e.y, e.z], [e.x + e.nx * e.len, e.y, e.z + e.nz * e.len], 0xffffff, 0.05, 0.12);
    this.boom(e, 6, 0xff7ab8);
    this.sparks.add(e.x + e.nx * 0.2, e.y, e.z + e.nz * 0.2, 60, 0xffd9a0, 14, 0.8);
  }
  mayfly(e) {
    this.boom(e, 4.5, 0x7fe8d6);
    this.sparks.add(e.x, e.y, e.z, 50, 0xffc46a, 13, 0.8);
    this.sparks.add(e.x, e.y, e.z, 16, 0xf4efe2, 7, 1.1);
  }
  // a drone that is hit
  spark(e) {
    this.sparks.add(e.x, e.y, e.z, 18, 0xffd45a, 5, 0.5);
  }
  // a trap on its wall, with its beam. The beam is the colour of the team it belongs to
  makeTrap(o) {
    const { group, lens } = makeWeapon('trap'),
      color = COLOR[o.team],
      beam = new THREE.Mesh(cube, plain(color, { transparent: true, opacity: 0.75, depthWrite: false })),
      dot = new THREE.Mesh(ball, plain(color));
    lens.material.color.copy(color);
    beam.scale.set(0.018, 0.018, o.len);
    beam.position.z = o.len / 2;
    dot.scale.setScalar(0.03);
    dot.position.z = o.len;
    dot.visible = o.len < TRAP.beam;
    const light = new THREE.Group();
    light.add(beam, dot);
    group.add(light);
    group.position.set(o.x, o.y, o.z);
    group.rotation.y = Math.atan2(o.nx, o.nz);
    group.userData = { lens, light };
    return group;
  }
  // shows where the trap in your hand would go. at: from trapSpot in the rules, or null
  plan(at, team) {
    if (this.ghost) {
      this.scene.remove(this.ghost);
      this.ghost.traverse((m) => {
        if (m.isMesh && m.material !== this.ghostSkin) m.material.dispose();
      });
      this.ghost = null;
    }
    if (!at) return;
    const o = (this.ghost = this.makeTrap({ ...at, team }));
    this.ghostSkin ||= plain(0xffffff, { transparent: true, opacity: 0.45, depthWrite: false });
    o.children[0].traverse((m) => {
      if (!m.isMesh) return;
      if (m === o.userData.lens) m.material.dispose();
      m.material = this.ghostSkin;
      m.castShadow = false;
    });
    o.userData.light.children[0].material.opacity = 0.3;
    this.scene.add(o);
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
    if (w.head) return lasseHead(w.orb * 2.1);
    if (w.bill) return bill(0.42);
    if (w.id === 'turretshot') {
      const m = new THREE.Mesh(ball, plain(0x8ff0ff));
      m.scale.setScalar(0.09);
      return m;
    }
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
  // mine: the drone we look out of, which is not drawn
  // builder: the player whose eyes you look through, when they may build
  update(g, dt, eye, mine = null, builder = null) {
    this.built(g, dt);
    this.planned(g, builder);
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
        if (s.w.head) o.children[0].rotation.set(Math.sin(s.dist * 0.5) * 0.3, Math.PI + s.dist * 0.55, Math.sin(s.dist * 0.7) * 0.35); // turns, so everyone sees the face
        if (s.w.bill) {
          // it spins flat like a card, and tips over as it gets slower
          const v = Math.hypot(s.vx, s.vz) / s.w.speed;
          o.rotation.set((1 - v) * 0.9 * Math.sin(s.dist * 1.1), 0, (1 - v) * 1.1 * Math.cos(s.dist * 0.8));
          o.children[0].rotation.y += dt * (6 + 22 * v);
        }
        if (s.w.id === 'turretshot') this.sparks.add(s.x, s.y, s.z, 1, 0x67d8ff, 0.5, 0.3, 0);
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
      (s) => {
        const w = makeWeapon(s.it.id);
        if (w.canopy) poseUmbrella(w, 0); // folded on the ground
        return w.group;
      },
      (o, s) => {
        o.position.set(s.x, s.y + 0.03, s.z);
        o.rotation.set(0, s.yaw || 0, ['bomb', 'bill', 'fastkit'].includes(s.it.id) ? 0 : Math.PI / 2);
      },
    );
    this.sync(
      this.traps,
      g.traps,
      (o) => o,
      (o) => this.makeTrap(o),
      (m, o) => {
        const { lens, light } = m.userData,
          left = o.at - g.time;
        light.visible = left <= 0;
        lens.visible = left <= 0 || left % 0.25 > 0.12;
      },
    );
    this.sync(
      this.drones,
      g.drones,
      (d) => d.id,
      (d) => {
        const w = makeWeapon('mayfly');
        w.eye.material.color.copy(COLOR[d.team]);
        w.group.scale.setScalar(1.35);
        w.group.rotation.order = 'YXZ';
        w.group.userData = w;
        return w.group;
      },
      (o, d) => {
        const s = Math.sin(d.yaw),
          c = Math.cos(d.yaw);
        o.visible = d !== mine;
        o.position.set(d.x, d.y + 0.08, d.z);
        if (d.on) {
          // it leans the way it flies
          o.rotation.set((s * d.vx + c * d.vz) * 0.045, d.yaw, (s * d.vz - c * d.vx) * 0.045);
          for (const b of o.userData.blades) b.rotation.y += dt * 45;
        } else {
          o.rotation.x += dt * 7;
          o.rotation.z += dt * 5;
          this.sparks.add(d.x, d.y + 0.1, d.z, 1, 0x8a8f94, 0.8, 0.7, -1);
        }
        o.userData.eye.visible = !d.on || g.time % 0.4 > 0.08;
      },
    );
    this.humT = (this.humT || 0) - dt;
    this.hum = this.humT <= 0;
    if (this.hum) this.humT = 0.45;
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
        if (c.kind === 'bigfart' && R() < dt * 45) {
          const a = R() * 6.28,
            q = Math.sqrt(R()) * c.r;
          this.sparks.add(c.x + Math.sin(a) * q, c.y - 0.6 + R() * 1.6, c.z + Math.cos(a) * q, 2, R() < 0.5 ? 0xa39a2c : 0x6d7a1c, 1.2, 1.1, -1.2);
        }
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
