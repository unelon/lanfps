// The heaven speaker: it hangs in the sky over the middle of the map and plays for everyone. Loudest right under it, and only just heard at the edges.
import * as THREE from 'three';
import { GW, GH, map } from './sim/map.js';
import { RATE, BPM } from './music.js';

const FAR = 0.07, // how loud it is at the edge of the map, next to 1 in the middle
  LOUD = 0.42;
export const loudness = (x, z) => {
  const d = Math.hypot(x - GW, z - GH) / Math.max(GW, GH);
  return FAR + (1 - FAR) * Math.max(0, 1 - d) ** 1.7;
};

function look() {
  const g = new THREE.Group(),
    lit = (color) => new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.25 }),
    wood = lit(0x35302c),
    gold = lit(0xf0c14b),
    cone = lit(0x191a1d),
    cap = lit(0x8d99a6),
    white = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xdfeaff, emissiveIntensity: 0.45 }),
    put = (to, geo, m, s, p) => {
      const o = new THREE.Mesh(geo, m);
      o.scale.set(...s);
      o.position.set(...p);
      to.add(o);
      return o;
    },
    box = new THREE.BoxGeometry(1, 1, 1),
    ball = new THREE.SphereGeometry(1, 18, 12),
    ring = new THREE.TorusGeometry(1, 0.09, 8, 32),
    drums = [];
  // four faces, so it plays to every side
  put(g, box, wood, [4.4, 7, 4.4], [0, 0, 0]);
  for (const y of [-3.5, 3.5]) put(g, box, gold, [4.7, 0.25, 4.7], [0, y, 0]);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Group();
    f.rotation.y = (i * Math.PI) / 2;
    g.add(f);
    for (const [y, r] of [
      [-1.35, 1.75],
      [1.95, 1.05],
    ]) {
      put(f, ring, gold, [r, r, 1], [0, y, 2.22]);
      const d = new THREE.Group();
      d.position.set(0, y, 2.2);
      put(d, ball, cone, [r * 0.94, r * 0.94, 0.14], [0, 0, 0]);
      put(d, ball, cap, [r * 0.36, r * 0.36, 0.3], [0, 0, 0.05]);
      f.add(d);
      drums.push(d);
    }
  }
  // the clouds it rests on, a halo and wings
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2,
      r = 3.5 + (i % 2) * 0.7;
    put(g, ball, white, [1 + (i % 4) * 0.16, 0.6 + (i % 3) * 0.16, 1], [Math.sin(a) * r, -3.7 - (i % 3) * 0.25, Math.cos(a) * r]);
  }
  // and one down to those right under it
  const down = new THREE.Group(),
    low = new THREE.Group();
  down.rotation.x = Math.PI / 2;
  down.position.y = -1.45;
  put(down, ring, gold, [1.8, 1.8, 1], [0, 0, 2.24]);
  put(low, ball, cone, [1.7, 1.7, 0.14], [0, 0, 0]);
  put(low, ball, cap, [0.65, 0.65, 0.3], [0, 0, 0.05]);
  down.add(low);
  g.add(down);
  drums.push(low);
  const halo = put(g, ring, new THREE.MeshBasicMaterial({ color: 0xffe27a }), [2.3, 2.3, 2], [0, 5.1, 0]);
  halo.rotation.x = Math.PI / 2;
  const wings = [-1, 1].map((s) => {
    const w = new THREE.Group();
    w.position.set(s * 2.3, 0.6, 0);
    for (let i = 0; i < 6; i++) {
      const o = put(w, ball, white, [2.1 - i * 0.18, 0.42, 0.2], [s * (1.7 - i * 0.12), 1.5 - i * 0.62, 0]);
      o.rotation.z = s * (0.75 - i * 0.2);
    }
    g.add(w);
    return w;
  });
  g.traverse((o) => {
    o.frustumCulled = false;
  });
  return { g, drums, wings, halo };
}

export class Heaven {
  constructor(snd, scene) {
    this.snd = snd;
    Object.assign(this, look());
    scene.add(this.g);
  }
  // the notes are only played into a buffer once, the first time someone starts a match
  load() {
    if (this.asked) return;
    this.asked = true;
    const w = new Worker(new URL('./music.worker.js', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }) => {
      this.tape = data;
      w.terminate();
    };
    w.onerror = () => console.warn('The heaven speaker has no music');
  }
  start(time) {
    const c = this.snd.c;
    if (!this.buf) {
      this.buf = c.createBuffer(1, this.tape.length, RATE);
      this.buf.copyToChannel(this.tape, 0);
      this.tape = null;
    }
    const s = (this.s = c.createBufferSource());
    s.buffer = this.buf;
    s.loop = true;
    this.vol = c.createGain();
    this.vol.gain.value = 0;
    // the panner only says where it comes from. How loud it is, is up to loudness()
    const p = (this.pan = c.createPanner());
    p.panningModel = 'HRTF';
    p.rolloffFactor = 0;
    s.connect(this.vol).connect(p).connect(this.snd.bus.music);
    // everyone on the same server hears the same bar
    s.start(0, Math.max(0, time) % this.buf.duration);
    this.t0 = c.currentTime - (Math.max(0, time) % this.buf.duration);
  }
  // ear: the camera. on: is a match going on?
  // shared: the time comes from a server, so it is the same for everyone
  update(ear, on, time, shared = false) {
    const y = (map.top ?? 6) + (map.top ? 42 : 24);
    this.g.position.set(GW, y, GH);
    this.g.scale.setScalar(map.top ? 1.9 : 1);
    this.g.rotation.y = time * 0.12;
    const c = this.snd.c;
    if (on && c?.state === 'running') {
      this.load();
      if (!this.s && (this.tape || this.buf)) this.start(time);
    }
    let k = 0;
    if (this.s && shared && on) {
      const D = this.buf.duration,
        off = (((time - (c.currentTime - this.t0)) % D) + D * 1.5) % D - D / 2;
      if (Math.abs(off) > 0.35) {
        this.s.stop();
        this.start(time);
      }
    }
    if (this.s) {
      this.now = on ? loudness(ear.x, ear.z) * LOUD : 0;
      this.vol.gain.setTargetAtTime(this.now, c.currentTime, on ? 0.12 : 0.35);
      this.pan.positionX.value = GW;
      this.pan.positionY.value = y;
      this.pan.positionZ.value = GH;
      const b = (((c.currentTime - this.t0) * BPM) / 60) % 1;
      k = on ? Math.exp(-b * 6) : 0;
    }
    for (const d of this.drums) d.position.z = 2.2 + k * 0.22;
    this.wings.forEach((w, i) => (w.rotation.z = Math.sin(time * 2.2) * 0.18 * (i ? 1 : -1)));
    this.halo.position.y = 5.1 + Math.sin(time * 1.4) * 0.2;
  }
}
