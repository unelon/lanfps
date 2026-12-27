// What you hold yourself, in the corner of the screen: sway, kick, reload, swing and draw.
import * as THREE from 'three';
import { W } from '../sim/weapons.js';
import { makeWeapon, poseUmbrella, opened } from './weapons.js';

const skin = new THREE.MeshLambertMaterial({ color: 0xe3b48f }),
  cube = new THREE.BoxGeometry(1, 1, 1);

export class Hands {
  constructor(scene) {
    this.root = new THREE.Group();
    scene.add(this.root);
    this.all = {};
    this.current = null;
    this.kick = 0;
    this.swayX = this.swayY = 0;
    this.walk = 0;
  }
  get(id) {
    if (this.all[id]) return this.all[id];
    const w = makeWeapon(id);
    const hand = (x, to = w.group) => {
      const m = new THREE.Mesh(cube, skin);
      m.scale.set(0.05, 0.06, 0.09);
      m.position.set(x, id === 'trap' ? -0.17 : -0.06, 0.03);
      to.add(m);
    };
    if (id === 'dual') {
      hand(-0.08);
      hand(0.08);
    } else if (w.sides) for (const s of w.sides) hand(0, s);
    else if (id !== 'shield') hand(0);
    // you can see through your own umbrella
    if (w.fabric) {
      w.fabric.transparent = true;
      w.fabric.opacity = 0.62;
    }
    w.shotAt = [-9, -9];
    w.group.visible = false;
    this.root.add(w.group);
    return (this.all[id] = w);
  }
  // hand: which one of a pair fired, 0 for the left
  shot(w, hand, t) {
    if (hand !== undefined) {
      this.get(w.id).shotAt[hand] = t;
      return;
    }
    this.kick = Math.min(1, this.kick + Math.min(1, 0.25 + w.kick[0] * 0.18));
  }
  // the canopy gives way when something hits it
  blocked(n) {
    this.kick = Math.min(1.4, this.kick + 0.25 + n / 160);
  }
  // Each rifle of a pair moves by itself: it kicks, tips up while its bolt goes back and forth, and they reload one after the other
  pair(p, w, t) {
    this.current.sides.forEach((o, i) => {
      const out = i ? 1 : -1,
        since = t - this.current.shotAt[i],
        fired = since >= 0 && since < w.rate,
        kick = fired ? Math.exp(-since * 9) : 0,
        bolt = fired && since > 0.2 ? Math.sin(((since - 0.2) / (w.rate - 0.2)) * Math.PI) ** 2 : 0;
      let down = 0;
      if (p.reloadEnd > t) {
        const k = ((t - p.reloadStart) / (p.reloadEnd - p.reloadStart)) * 2 - i;
        if (k > 0 && k < 1) down = Math.sin(k * Math.PI);
      }
      o.position.set(out * 0.23, -down * 0.2 - bolt * 0.03, kick * 0.12 + bolt * 0.05);
      o.rotation.set(kick * 0.22 + bolt * 0.3 - down * 0.6, out * 0.05, -out * (bolt * 0.25 + down * 0.35));
    });
  }
  // dx, dy: how far you looked since the last picture
  update(g, p, dt, dx, dy) {
    const it = g.held(p),
      id = it?.id;
    if (this.current?.id !== id) {
      if (this.current) this.current.group.visible = false;
      this.current = id ? this.get(id) : null;
      if (this.current) this.current.group.visible = true;
    }
    if (!this.current) return;
    const w = W[id],
      t = g.time,
      o = this.current.group,
      melee = w.mode === 'melee';
    this.kick *= Math.exp(-dt * 11);
    const ease = Math.min(1, dt * 12);
    this.swayX += (Math.max(-0.05, Math.min(0.05, dx * 0.5)) - this.swayX) * ease;
    this.swayY += (Math.max(-0.05, Math.min(0.05, dy * 0.5)) - this.swayY) * ease;
    const speed = p.ground ? Math.hypot(p.vx, p.vz) : 0;
    this.walk += speed * dt * 1.7;
    const bob = Math.min(1, speed / 6) * 0.008;

    let x = 0.2,
      y = -0.2,
      z = -0.45,
      rx = 0,
      ry = 0.04,
      rz = 0;
    if (id === 'dual') x = 0.02;
    if (this.current.sides) x = 0;
    if (w.mode === 'trap') {
      z = -0.85;
      rx = 0.15;
      ry = -0.25;
    }
    // the drone sits on your palm with its rotors running
    if (w.mode === 'drone') {
      x = 0.24;
      y = -0.27;
      z = -0.85;
      rx = 0.2;
      for (const b of this.current.blades) b.rotation.y += dt * 30;
    }
    if (w.mode === 'shield') {
      const since = t - p.shotAt;
      x = 0;
      y = -0.55;
      z = -0.38;
      ry = 0;
      if (since >= 0 && since < 0.32) z -= Math.sin((since / 0.32) * Math.PI) * 0.22;
      poseUmbrella(this.current, opened(g, p), it.mag);
    }
    if (melee || w.mode === 'throw' || w.mode === 'grenade') {
      x = 0.24;
      rx = 0.35;
    }
    if (w.mode === 'bow' && !w.beam) {
      x = 0.12;
      rz = -0.3;
      z -= 0.12;
    }
    if (id === 'shield') {
      x = 0;
      y = -0.14;
      z = -0.95;
      ry = 0;
    }
    if (id === 'lasse') {
      x = 0.27;
      y = -0.27;
      z = -0.6;
    }
    if (w.mode === 'build') {
      x = 0.3;
      y = -0.3;
      z = -0.75;
    }
    // taking it out, putting in a new magazine, and planting or defusing: down and up again
    const out = Math.min(1, Math.max(0, (t - p.drawAt) / 0.28));
    y -= (1 - out) ** 2 * 0.3;
    if (this.current.sides) this.pair(p, w, t);
    else if (p.reloadEnd > t) {
      const k = (t - p.reloadStart) / (p.reloadEnd - p.reloadStart),
        s = Math.sin(Math.min(1, Math.max(0, k)) * Math.PI);
      y -= s * 0.13;
      rx -= s * 0.5;
      rz += s * 0.4;
    }
    if (p.use) {
      y -= 0.16;
      rx -= 0.5;
    }
    // a swing: across for a light blow, from above for a heavy one
    if (melee) {
      const since = t - p.shotAt,
        len = p.heavy ? 0.42 : 0.28;
      if (since >= 0 && since < len) {
        const s = Math.sin((since / len) * Math.PI);
        if (p.heavy) {
          rx -= s * 1.3;
          z -= s * 0.2;
        } else {
          ry += s * 1.1;
          x -= s * 0.22;
          z -= s * 0.14;
        }
      }
    }
    const d = p.draw || 0;
    if (w.mode === 'bow') {
      z += d * 0.08;
      x -= d * 0.03;
    }
    if (w.mode === 'throw' || w.mode === 'grenade') {
      z += d * 0.14;
      y += d * 0.1;
      rx += d * 0.5;
    }
    o.position.set(x + this.swayX + Math.sin(this.walk) * bob, y - this.swayY + Math.abs(Math.cos(this.walk)) * bob, z + this.kick * 0.07);
    o.rotation.set(rx + this.kick * 0.16, ry + this.swayX, rz);
  }
}
