// The players: plain figures in their team's colour. Replace Body to use your own models.
// Keep the head where headOf (src/sim/game.js) says it is, because that is where headshots count.
import * as THREE from 'three';
import { makeWeapon, poseUmbrella, opened, GRIP } from './weapons.js';

export const COLOR = { atk: new THREE.Color(0xe8663c), def: new THREE.Color(0x4a90e2) };
const cube = new THREE.BoxGeometry(1, 1, 1),
  ball = new THREE.SphereGeometry(1, 20, 14);
const skin = new THREE.MeshLambertMaterial({ color: 0xe3b48f }),
  dark = new THREE.MeshLambertMaterial({ color: 0x353b42 }),
  steel = new THREE.MeshLambertMaterial({ color: 0x76828d });

export class Body {
  constructor(p, scene) {
    this.p = p;
    this.cloth = new THREE.MeshLambertMaterial();
    const root = (this.root = new THREE.Group()),
      part = (geo, mat) => {
        const m = new THREE.Mesh(geo, mat);
        m.castShadow = true;
        root.add(m);
        return m;
      };
    this.head = part(ball, skin);
    this.head.scale.setScalar(0.125);
    this.visor = part(cube, dark);
    this.visor.scale.set(0.17, 0.05, 0.06);
    this.helm = part(ball, steel);
    this.helm.scale.set(0.145, 0.1, 0.145);
    this.torso = part(cube, this.cloth);
    this.vest = part(cube, steel);
    this.legs = [-1, 1].map(() => part(cube, dark));
    this.arms = [-1, 1].map(() => part(cube, this.cloth));
    this.pack = part(cube, new THREE.MeshLambertMaterial({ color: 0x8f3226 }));
    this.pack.scale.set(0.26, 0.24, 0.12);
    this.hold = new THREE.Group();
    root.add(this.hold);
    this.stride = 0;
    scene.add(root);
    this.tint();
  }
  tint() {
    this.team = this.p.team;
    this.cloth.color.copy(COLOR[this.team]);
  }
  // ready for a new round
  clean() {
    this.sy = undefined;
  }

  update(g, dt, hide) {
    const p = this.p,
      root = this.root;
    root.visible = !hide && (p.alive || p.deadAt > 0) && !p.ghost;
    if (!root.visible) return;
    if (this.team !== p.team) this.tint();
    // stairs are climbed smoothly
    this.sy = this.sy === undefined || Math.abs(this.sy - p.y) > 1.2 || !p.ground ? p.y : this.sy + (p.y - this.sy) * Math.min(1, dt * 16);
    root.position.set(p.x, this.sy, p.z);
    root.rotation.set(0, p.yaw, 0);

    const down = p.alive ? 0 : Math.min(1, (g.time - p.deadAt) / 0.45),
      h = p.h,
      hip = h * 0.47,
      top = h - 0.36;
    const fwd = -Math.sin(p.yaw) * p.vx - Math.cos(p.yaw) * p.vz,
      speed = Math.hypot(p.vx, p.vz);
    this.stride += speed * dt * 2.6;

    // the head, from the very same numbers that decide a headshot
    const H = g.headOf(p),
      to = (v) => {
        const dx = v[0] - p.x,
          dz = v[2] - p.z,
          s = Math.sin(p.yaw),
          c = Math.cos(p.yaw);
        return [c * dx - s * dz, v[1] - p.y, s * dx + c * dz];
      };
    const a = to(H.b);
    this.head.position.set(...a);
    // a pilot wears goggles
    const air = !!p.fly;
    this.visor.scale.set(air ? 0.21 : 0.17, air ? 0.1 : 0.05, air ? 0.11 : 0.06);
    this.visor.position.set(a[0], a[1] + 0.01, a[2] - 0.105);
    this.helm.position.set(a[0], a[1] + 0.05, a[2]);
    this.helm.visible = !!p.helm;
    const lean = a[2] * 0.5;
    this.torso.scale.set(0.42, top - hip + 0.1, 0.24);
    this.torso.position.set(0, (top + hip) / 2 + 0.02, lean);
    this.vest.scale.set(0.46, (top - hip) * 0.7, 0.29);
    this.vest.position.set(0, (top + hip) / 2 + 0.05, lean);
    this.vest.visible = p.armor > 0;
    this.pack.position.set(0, (top + hip) / 2 + 0.06, lean + 0.2);
    this.pack.visible = !!p.bomb;
    this.legs.forEach((l, i) => {
      const s = Math.sin(this.stride + i * Math.PI) * Math.min(1, speed / 4) * (p.ground ? 1 : 0.4) * Math.sign(fwd || 1);
      l.scale.set(0.15, hip, 0.17);
      l.position.set(i ? 0.11 : -0.11, hip / 2, s * hip * 0.3 + lean * 0.3);
      l.rotation.x = -s * 0.6;
      // astride: a leg down each side of the mount
      if (p.mount) {
        l.scale.set(0.15, 0.72, 0.17);
        l.position.set(i ? 0.31 : -0.31, hip - 0.3, -0.06);
        l.rotation.x = 0.2;
      }
    });

    // what they hold
    const it = p.alive ? g.held(p) : null;
    if ((it?.id || null) !== this.id) {
      this.id = it?.id || null;
      this.hold.clear();
      this.cur = it ? makeWeapon(it.id) : null;
      if (this.cur) this.hold.add(this.cur.group);
    }
    const since = g.time - p.shotAt,
      melee = this.id && ['knife', 'baton', 'hammer'].includes(this.id),
      kick = since >= 0 && since < 0.25 ? 1 - since / 0.25 : 0;
    const hy = top - 0.1,
      busy = p.reloadEnd || p.use ? 0.5 : 0;
    const pair = !!this.cur?.sides;
    this.hold.position.set(pair ? 0 : 0.13, hy, -0.38 + lean + (melee ? -kick * 0.35 : kick * 0.06) + (p.draw || 0) * 0.05);
    this.hold.rotation.set(p.pitch - busy + (melee ? -kick * 0.8 : 0), 0, 0);
    // an umbrella is held where canopyOf (src/sim/game.js) says it stops shots
    const brolly = !!this.cur?.canopy;
    if (brolly) {
      const C = g.canopyOf(p),
        [x, y, z] = to(C.at),
        tip = Math.asin(C.n[1]),
        back = GRIP - (since >= 0 && since < 0.32 ? Math.sin((since / 0.32) * Math.PI) * 0.22 : 0);
      this.hold.position.set(x, y - Math.sin(tip) * back, z + Math.cos(tip) * back);
      this.hold.rotation.set(tip, 0, 0);
      poseUmbrella(this.cur, p.use ? 0 : opened(g, p), it.mag);
    }
    if (this.id === 'shield') {
      this.hold.position.set(0, hy, -0.42 + lean);
      this.hold.rotation.set(0, 0, 0);
    }
    this.arms.forEach((m, i) => {
      const sx = i ? 0.25 : -0.25,
        hx = brolly ? (i ? 0.03 : -0.03) : pair ? (i ? 0.2 : -0.2) : i ? 0.15 : 0.05,
        hz = this.hold.position.z - (i || pair ? 0 : brolly ? -0.06 : 0.12),
        dx = hx - sx,
        dy = brolly ? this.hold.position.y - hy : -0.02,
        dz = hz - lean,
        l = Math.hypot(dx, dy, dz);
      m.scale.set(0.1, 0.1, l);
      m.position.set(sx + dx / 2, hy + dy / 2, lean + dz / 2);
      m.rotation.set(brolly ? -Math.asin(dy / l) : 0, Math.atan2(dx, dz), 0, 'YXZ');
    });

    // falling over, away from the blow
    if (down) {
      const f = p.fall,
        k = 1 - (1 - down) ** 2;
      if (f) {
        root.position.x += f.x * f.d * k;
        root.position.z += f.z * f.d * k;
      }
      const side = f ? Math.sign(-Math.sin(p.yaw) * f.x - Math.cos(p.yaw) * f.z) || 1 : 1;
      root.rotation.order = 'YXZ';
      root.rotation.x = -side * k * 1.5;
      root.position.y += k * 0.15;
    } else if (p.jolt) {
      const t = g.time - p.jolt.t;
      if (t >= 0 && t < 0.25) root.position.y += Math.sin((t / 0.25) * Math.PI) * p.jolt.k * 0.05;
    }
  }
}
