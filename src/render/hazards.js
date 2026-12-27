// How the dangers of the planet look and sound: beer cans, sausages, old ladies on jumping balls and toilet paper with the face on it.
// Where they are comes from sim/hazards.js; this only draws it. Everything is made here, in code.
import * as THREE from 'three';
import { DIVE, BACK, flyerAt, ladyAt, rollAt } from '../sim/hazards.js';
import { height, MID } from '../sim/maps/planet.js';
import { portrait } from './portrait.js';
import { FAR } from './planet.js';
import { COLOR } from './people.js';
import { scream } from '../screams.js';

const TAU = Math.PI * 2,
  matte = (color, o) => new THREE.MeshLambertMaterial({ color, ...o }),
  some = (a, b) => a + Math.random() * (b - a);
function paint(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const mesh = (geo, mat, [x, y, z] = [0, 0, 0], [a, b, c] = [1, 1, 1], turn) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(a, b, c);
  if (turn) m.rotation.set(...turn);
  m.castShadow = true;
  return m;
};
let kit = null;
const stuff = () =>
  (kit ||= {
    ball: new THREE.SphereGeometry(1, 24, 16),
    tube: new THREE.CylinderGeometry(1, 1, 1, 24),
    cube: new THREE.BoxGeometry(1, 1, 1),
    tin: matte(0xd4d8dc),
    flame: new THREE.MeshBasicMaterial({ color: 0xffa02e, transparent: true, opacity: 0.85 }),
    label: matte(0xffffff, {
      map: paint(1024, 512, (x, w, h) => {
        const g = x.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#f6cf5a');
        g.addColorStop(1, '#c98a12');
        x.fillStyle = g;
        x.fillRect(0, 0, w, h);
        x.fillStyle = '#8c1f1a';
        x.fillRect(0, h * 0.28, w, h * 0.44);
        x.fillStyle = '#fff3d2';
        x.font = '900 170px system-ui, sans-serif';
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        for (const u of [0.25, 0.75]) x.fillText('BEER', w * u, h * 0.51);
      }),
    }),
    meat: matte(0xb5502f),
    char: matte(0x4b1d12),
    mustard: matte(0xf2c21b),
    skin: matte(0xe8bd9f),
    hair: matte(0xd9d9de),
    mouth: matte(0x5a1518),
    teeth: matte(0xfaf6ea),
    glass: matte(0x20242a),
    shoe: matte(0x3a2a26),
    balls: [0xe4352f, 0x2f7de4, 0x39b54a, 0xf08a1d, 0x9b4bd6].map((c) => matte(c)),
    wool: [0x8f6fb0, 0x5f9a8c, 0xc46a86, 0x6d86b8].map((c) => matte(c)),
    dress: ['#d9a7c0', '#a8c4d9', '#d9cfa0', '#b4d2a8'].map((c) =>
      matte(0xffffff, {
        map: paint(256, 256, (x, w) => {
          x.fillStyle = c;
          x.fillRect(0, 0, w, w);
          for (let i = 0; i < 26; i++) {
            const u = some(14, w - 14),
              v = some(14, w - 14);
            x.fillStyle = i % 2 ? '#fff' : '#c2405e';
            for (let k = 0; k < 5; k++) {
              x.beginPath();
              x.arc(u + Math.sin((k * TAU) / 5) * 8, v + Math.cos((k * TAU) / 5) * 8, 6, 0, 7);
              x.fill();
            }
            x.fillStyle = '#f5d24a';
            x.beginPath();
            x.arc(u, v, 4.5, 0, 7);
            x.fill();
          }
        }),
      }),
    ),
  });

// they fly nose first, towards -z
function makeCan() {
  const k = stuff(),
    g = new THREE.Group(),
    lie = [Math.PI / 2, 0, 0];
  g.add(mesh(k.tube, k.label, [0, 0, 0], [0.52, 1.5, 0.52], lie));
  for (const s of [-1, 1]) {
    g.add(mesh(new THREE.CylinderGeometry(0.43, 0.52, 0.16, 24), k.tin, [0, 0, 0.83 * s], [1, 1, 1], [(Math.PI / 2) * s, 0, 0]));
    g.add(mesh(new THREE.TorusGeometry(0.43, 0.035, 8, 24), k.tin, [0, 0, 0.91 * s]));
  }
  g.add(mesh(k.ball, k.glass, [0, 0.08, -0.92], [0.16, 0.09, 0.02]));
  g.add(mesh(k.cube, k.tin, [0, -0.1, -0.94], [0.12, 0.26, 0.03]));
  return g;
}
function makeSausage() {
  const k = stuff(),
    g = new THREE.Group(),
    r = 2.1,
    arc = 1.15,
    at = (a, lift = 0) => [0, Math.cos(a) * (r + lift) - r, Math.sin(a) * (r + lift)];
  const body = mesh(new THREE.TorusGeometry(r, 0.36, 16, 28, arc), k.meat, [0, -r, 0]);
  body.rotation.set(0, Math.PI / 2, 0, 'YXZ');
  body.rotation.z = Math.PI / 2 - arc / 2;
  g.add(body);
  for (const s of [-1, 1]) {
    g.add(mesh(k.ball, k.meat, at((arc / 2) * s), [0.36, 0.36, 0.36]));
    g.add(mesh(k.ball, k.char, at((arc / 2 + 0.17) * s), [0.09, 0.09, 0.12]));
  }
  for (const a of [-0.36, -0.12, 0.12, 0.36])
    for (const s of [-1, 1]) g.add(mesh(k.ball, k.char, [0.3 * s, ...at(a, -0.02).slice(1)], [0.09, 0.26, 0.05], [0.4, 0, 0]));
  const zig = new THREE.CatmullRomCurve3(
    Array.from({ length: 15 }, (_, i) => new THREE.Vector3(i % 2 ? 0.15 : -0.15, ...at(-0.5 + (i / 14) * 1, 0.33).slice(1))),
  );
  g.add(mesh(new THREE.TubeGeometry(zig, 60, 0.05, 6), k.mustard));
  return g;
}
// An old lady on a jumping ball. She looks towards +z
function makeLady(id) {
  const k = stuff(),
    g = new THREE.Group(),
    up = new THREE.Group(),
    wool = k.wool[id % 4],
    dress = k.dress[(id >> 1) % 4];
  const ball = mesh(k.ball, k.balls[id % 5], [0, 0.55, 0], [0.55, 0.55, 0.55]);
  g.add(ball, up);
  // the two horns of the ball, and the hands that let go of them when she leaps
  for (const s of [-1, 1]) up.add(mesh(k.tube, k.balls[id % 5], [0.13 * s, 1.08, 0.34], [0.045, 0.26, 0.045], [0.35, 0, -0.35 * s]));
  up.add(mesh(new THREE.CylinderGeometry(0.2, 0.44, 0.62, 20), dress, [0, 1.2, -0.04]));
  up.add(mesh(k.ball, wool, [0, 1.58, -0.04], [0.27, 0.31, 0.22]));
  for (const s of [-1, 1]) {
    up.add(mesh(k.ball, dress, [0.24 * s, 1.02, 0.2], [0.15, 0.13, 0.3]));
    up.add(mesh(k.tube, k.skin, [0.38 * s, 0.74, 0.4], [0.055, 0.5, 0.055], [-0.25, 0, 0.12 * s]));
    up.add(mesh(k.ball, k.shoe, [0.41 * s, 0.48, 0.42], [0.08, 0.07, 0.15]));
    up.add(mesh(k.ball, k.skin, [0.2 * s, 2.03, 0.02], [0.035, 0.06, 0.04])); // ears
    up.add(mesh(new THREE.TorusGeometry(0.066, 0.012, 6, 18), k.glass, [0.08 * s, 2.08, 0.19]));
    up.add(mesh(k.ball, k.teeth, [0.08 * s, 2.08, 0.165], [0.05, 0.045, 0.025]));
    up.add(mesh(k.ball, k.glass, [0.08 * s, 2.08, 0.186], [0.018, 0.018, 0.01]));
    up.add(mesh(k.cube, k.hair, [0.085 * s, 2.165, 0.185], [0.1, 0.02, 0.02], [0, 0, 0.38 * s])); // cross eyebrows
  }
  up.add(mesh(k.ball, k.skin, [0, 2.03, 0], [0.2, 0.25, 0.2]));
  up.add(mesh(k.ball, k.skin, [0, 2.02, 0.215], [0.034, 0.05, 0.045]));
  // curls and a bun
  for (let i = 0; i < 22; i++) {
    const a = (i / 11) * TAU,
      h = i < 11 ? 0.1 : 0.2,
      r = i < 11 ? 0.2 : 0.13;
    if (i < 11 && Math.cos(a) > 0.6) continue;
    up.add(mesh(k.ball, k.hair, [Math.sin(a) * r, 2.05 + h, Math.cos(a) * r - 0.03], [0.085, 0.08, 0.085]));
  }
  up.add(mesh(k.ball, k.hair, [0, 2.34, -0.08], [0.12, 0.1, 0.12]));
  const mouth = mesh(k.ball, k.mouth, [0, 1.92, 0.175], [0.075, 0.03, 0.04]),
    arms = [-1, 1].map((s) => {
      const a = new THREE.Group();
      a.position.set(0.24 * s, 1.72, 0);
      a.add(mesh(k.tube, wool, [0, -0.24, 0], [0.07, 0.48, 0.07]), mesh(k.ball, k.skin, [0, -0.53, 0], [0.075, 0.09, 0.075]));
      up.add(a);
      return a;
    });
  // the handbag goes round and round when she is angry
  const bag = new THREE.Group();
  bag.position.y = -0.55;
  bag.add(mesh(new THREE.TorusGeometry(0.11, 0.014, 6, 16), k.shoe, [0, -0.1, 0]), mesh(k.cube, k.shoe, [0, -0.3, 0], [0.3, 0.22, 0.1]));
  arms[1].add(bag);
  up.add(mouth);
  return { g, up, ball, mouth, arms };
}
const WORDS = [
  'AAAAAARGH!',
  'COME HERE!',
  'YOUNG MAN!',
  'EEEEEEK!',
  'GET OFF HIS FACE!',
  'WHERE IS YOUR HAT?',
  'TOO LOUD!',
  'GIVE ME A HUG!',
  'YOU LOOK SO THIN!',
];
const bubble = (text) =>
  paint(768, 224, (x, w, h) => {
    x.font = '900 72px system-ui, sans-serif';
    const l = Math.min(w - 12, x.measureText(text).width + 70);
    x.fillStyle = '#fff';
    x.strokeStyle = '#1c1512';
    x.lineWidth = 8;
    x.beginPath();
    x.roundRect((w - l) / 2, 8, l, 146, 50);
    x.moveTo(w / 2 - 26, 152);
    x.lineTo(w / 2, 214);
    x.lineTo(w / 2 + 34, 152);
    x.fill();
    x.stroke();
    x.fillRect(w / 2 - 20, 142, 46, 14);
    x.fillStyle = '#b3201a';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(text, w / 2, 84, w - 50);
  });

export class Wild {
  constructor(stage, fx, hud, snd) {
    Object.assign(this, { stage, fx, hud, snd });
    this.root = new THREE.Group();
    this.fly = new Map();
    this.ladies = new Map();
    this.rings = new Map();
    this.bits = [];
    this.gone = new Map();
    this.t = 0;
    this.dummy = new THREE.Object3D();
    this.on = false;
  }
  // made the first time somebody lands on the planet
  make() {
    this.made = true;
    const face = paint(1024, 512, (x, w, h) => {
      x.fillStyle = '#fffdf8';
      x.fillRect(0, 0, w, h);
      x.fillStyle = 'rgba(160,150,140,.35)';
      for (let i = 0; i < 700; i++) x.fillRect(Math.random() * w, Math.random() * h, 3, 3);
      for (const u of [0.25, 0.75]) x.drawImage(portrait(), w * u - 225, 31, 450, 450);
    });
    const side = matte(0xffffff, { map: face, emissive: 0x40382f, side: THREE.DoubleSide }),
      end = matte(0xf4f0e8, { emissive: 0x302a24 }),
      paper = matte(0xfffaf0, { emissive: 0x40382f, side: THREE.DoubleSide }),
      core = matte(0x9a7348);
    const roll = new THREE.CylinderGeometry(0.46, 0.46, 0.78, 28, 1, true),
      caps = new THREE.CylinderGeometry(0.455, 0.455, 0.77, 24),
      hole = new THREE.CylinderGeometry(0.17, 0.17, 0.785, 16),
      tail = new THREE.PlaneGeometry(0.78, 0.9, 1, 6);
    // the loose end of the paper, waving
    tail.rotateZ(Math.PI / 2);
    const p = tail.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i) + 0.45;
      p.setXYZ(i, 0.46 + Math.sin(a * 5) * 0.09 * a, p.getY(i), a);
    }
    tail.computeVertexNormals();
    this.rolls = [
      [roll, side],
      [caps, end],
      [hole, core],
      [tail, paper],
    ].map(([g, m]) => {
      const o = new THREE.InstancedMesh(g, m, 90);
      o.frustumCulled = false;
      o.castShadow = true;
      this.root.add(o);
      return o;
    });
    this.words = WORDS.map((w) => new THREE.SpriteMaterial({ map: bubble(w), toneMapped: false }));
    const box = (this.box = document.createElement('div'));
    box.id = 'lives';
    box.className = 'sh hide';
    const pic = document.createElement('canvas');
    pic.width = pic.height = 128;
    const x = pic.getContext('2d');
    x.fillStyle = '#fffdf8';
    x.beginPath();
    x.roundRect(8, 6, 112, 116, 22);
    x.fill();
    x.drawImage(portrait(), 14, 14, 100, 100);
    this.pic = pic.toDataURL();
    this.hud.game.append(box);
  }
  ground(x, z) {
    return height(x - MID, z - MID);
  }
  // a round spot that follows the ground
  ring(f) {
    const N = 40,
      circle = (r0, r1, mat) => {
        const pos = [],
          idx = [];
        for (let i = 0; i <= N; i++)
          for (const r of [r0, r1]) {
            const x = f.x2 + Math.sin((i / N) * TAU) * r,
              z = f.z2 + Math.cos((i / N) * TAU) * r;
            pos.push(x, this.ground(x, z) + 0.14, z);
          }
        for (let i = 0; i < N; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setIndex(idx);
        const m = new THREE.Mesh(g, mat);
        m.frustumCulled = false;
        this.root.add(m);
        return m;
      },
      red = (opacity) =>
        new THREE.MeshBasicMaterial({ color: 0xff2a14, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    return [circle(3.75, 4.3, red(0.9)), circle(0.01, 3.7, red(0.2))];
  }
  sound(name, at, o) {
    scream(this.snd, name, at, o);
  }
  // something that flies apart
  burst(x, y, z, n, speed, make) {
    for (let i = 0; i < n; i++) {
      const o = make(i);
      o.position.set(x + some(-0.2, 0.2), y + some(-0.4, 0.5), z + some(-0.2, 0.2));
      this.root.add(o);
      this.bits.push({ o, vx: some(-1, 1) * speed, vy: some(0.4, 1.3) * speed, vz: some(-1, 1) * speed, a: some(-9, 9), b: some(-9, 9), t: some(1.6, 2.8) });
    }
  }
  // the same events as happen() in main.js. live: not a replay
  happen(e, live, view) {
    if (!this.on) return;
    const { hud, fx } = this,
      k = stuff();
    switch (e.type) {
      case 'dive':
        this.sound('dive', e);
        break;
      case 'crash': {
        const can = e.k === 'can',
          d = view ? Math.hypot(view.x - e.x, view.z - e.z) : 99;
        this.sound('crash', e, { far: 90 });
        if (can) this.sound('clank', e);
        fx.boom({ x: e.x, y: e.y + 0.3, z: e.z }, 3.4, can ? 0xffc23d : 0xff6a2a);
        fx.sparks.add(e.x, e.y + 0.4, e.z, 60, can ? 0xfff6df : 0xc4562f, 8, 1);
        this.burst(e.x, e.y + 0.5, e.z, 7, 5, () => mesh(can ? k.cube : k.tube, can ? k.tin : k.meat, [0, 0, 0], can ? [0.4, 0.05, 0.3] : [0.2, 0.22, 0.2]));
        return Math.max(0, 0.05 * (1 - d / 22));
      }
      case 'yell': {
        this.sound('yell', { x: e.x, y: e.y + 2, z: e.z }, { far: 60 });
        const l = this.ladies.get(e.id);
        if (l) {
          l.say.material = this.words[e.n % this.words.length];
          l.until = this.t + 1.9;
        }
        break;
      }
      case 'kaboom': {
        const p = e.q,
          cloth = matte(COLOR[p.team].getHex());
        this.gone.set(p.id, this.t);
        this.sound('kaboom', p === view ? null : e, { far: 90 });
        fx.boom(e, 3.6, 0xff8a2a);
        fx.sparks.add(e.x, e.y, e.z, 90, 0xffe08a, 11, 1.1);
        this.burst(e.x, e.y, e.z, 16, 6.5, (i) =>
          i === 0
            ? mesh(k.ball, k.skin, [0, 0, 0], [0.14, 0.16, 0.14])
            : mesh(k.cube, i % 3 ? cloth : k.glass, [0, 0, 0], [some(0.08, 0.2), some(0.08, 0.3), some(0.08, 0.2)]),
        );
        return p === view ? 0.06 : 0;
      }
      case 'paper':
        this.sound('paper', e.p === view ? null : e, { far: 25, vol: 0.7 });
        fx.sparks.add(e.x, e.y + 0.4, e.z, 24, 0xffffff, 4, 0.8);
        if (live && e.p === hud.me) hud.banner('Extra life', e.n > 1 ? `You carry ${e.n}` : 'You come back once if you die', 1.8);
        break;
      case 'saved':
        if (live && e.p === hud.me) hud.banner('Saved by toilet paper', `You are back in ${BACK} seconds`, 2.8);
        break;
    }
    return 0;
  }
  keep(map, L, make, drop) {
    const ids = new Set(L.map((o) => o.id));
    for (const [id, o] of map)
      if (!ids.has(id)) {
        drop(o);
        map.delete(id);
      }
    for (const o of L) if (!map.has(o.id)) map.set(o.id, make(o));
  }
  update(g, dt, bodies) {
    const hz = g?.hz;
    if (!!hz !== this.on) {
      this.on = !!hz;
      if (hz && !this.made) this.make();
      if (hz) this.stage.scene.add(this.root);
      else {
        this.stage.scene.remove(this.root);
        this.box?.classList.add('hide');
      }
    }
    if (!hz) return;
    this.t += dt;
    const t = g.time,
      cam = this.stage.cam.position,
      k = stuff(),
      off = (o) => this.root.remove(o);
    this.root.visible = cam.y < FAR;

    // ---- cans and sausages
    this.keep(
      this.fly,
      hz.fly,
      (f) => {
        const o = f.k === 'can' ? makeCan() : makeSausage(),
          fire = mesh(new THREE.ConeGeometry(0.3, 1.5, 12, 1, true), k.flame, [0, 0, 1.7], [1, 1, 1], [Math.PI / 2, 0, 0]);
        fire.castShadow = false;
        o.scale.setScalar(1.25);
        o.add(fire);
        o.fire = fire;
        this.root.add(o);
        return o;
      },
      off,
    );
    for (const f of hz.fly) {
      const o = this.fly.get(f.id),
        a = flyerAt(f, t),
        b = flyerAt(f, t + 0.04);
      o.position.set(a.x, a.y, a.z);
      if (Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > 1e-3) o.lookAt(2 * a.x - b.x, 2 * a.y - b.y, 2 * a.z - b.z);
      o.rotateZ(t * (f.dive ? 9 : 1.5));
      o.fire.scale.set(1, (f.dive ? 1.3 : 0.5) + Math.random() * 0.35, 1);
      if (f.dive && Math.random() < 0.7) this.fx.sparks.add(a.x, a.y, a.z, 2, 0xffb14a, 2, 0.6, 0);
    }
    this.keep(
      this.rings,
      hz.fly.filter((f) => f.dive),
      (f) => this.ring(f),
      (L) =>
        L.forEach((m) => {
          off(m);
          m.geometry.dispose();
          m.material.dispose();
        }),
    );
    for (const f of hz.fly) {
      const r = this.rings.get(f.id);
      if (!r) continue;
      const q = Math.max(0, Math.min(1, (t - f.t1) / DIVE));
      r[0].material.opacity = 0.45 + 0.5 * Math.abs(Math.sin(q * q * 18));
      r[1].material.opacity = 0.08 + 0.4 * q;
    }

    // ---- old ladies
    this.keep(
      this.ladies,
      hz.ladies,
      (l) => {
        const o = makeLady(l.id);
        o.say = new THREE.Sprite(this.words[0]);
        o.say.scale.set(3.4, 1, 1);
        o.say.visible = false;
        o.until = 0;
        o.yaw = l.id;
        this.root.add(o.g, o.say);
        return o;
      },
      (o) => {
        off(o.g);
        off(o.say);
      },
    );
    for (const l of hz.ladies) {
      const o = this.ladies.get(l.id),
        a = ladyAt(l, t),
        q = Math.max(0, Math.min(1, (t - l.t0) / Math.max(0.01, l.t1 - l.t0))),
        moves = Math.hypot(l.x1 - l.x0, l.z1 - l.z0) > 0.1;
      let want = o.yaw;
      if (moves) want = Math.atan2(l.x1 - l.x0, l.z1 - l.z0);
      else if (l.m === 'yell') {
        let near = 20;
        for (const p of g.players) {
          const d = p.alive ? Math.hypot(p.x - a.x, p.z - a.z) : 99;
          if (d < near) {
            near = d;
            want = Math.atan2(p.x - a.x, p.z - a.z);
          }
        }
      }
      o.yaw += Math.atan2(Math.sin(want - o.yaw), Math.cos(want - o.yaw)) * Math.min(1, dt * 12);
      o.g.position.set(a.x, a.y, a.z);
      o.g.rotation.y = o.yaw;
      // the ball gives way when it lands
      const press = moves
        ? Math.max(0, 1 - Math.min(q, 1 - q) * 9) * 0.28
        : l.m === 'yell'
          ? 0.1 + Math.abs(Math.sin(t * 16)) * 0.14
          : 0.06 + Math.sin(t * 2.4 + l.id) * 0.03;
      o.ball.scale.set(0.55 * (1 + press * 0.5), 0.55 * (1 - press), 0.55 * (1 + press * 0.5));
      o.ball.position.y = 0.55 * (1 - press);
      o.up.position.y = -1.1 * press;
      const mad = l.m === 'yell' || l.m === 'leap';
      o.up.rotation.x = l.m === 'leap' ? 0.35 : mad ? -0.12 : 0;
      o.mouth.scale.y = mad ? 0.075 + Math.abs(Math.sin(t * 24)) * 0.03 : 0.018 + Math.abs(Math.sin(t * 3 + l.id)) * 0.014;
      if (mad) {
        o.arms[0].rotation.set(-2.6 + Math.sin(t * 21) * 0.4, 0, -0.35);
        o.arms[1].rotation.set(t * 15, 0, 0.35);
      } else {
        o.arms[0].rotation.set(-0.75, 0, 0.25);
        o.arms[1].rotation.set(-0.75, 0, -0.25);
      }
      if (moves && o.hop !== l.t0) {
        o.hop = l.t0;
        if (Math.hypot(cam.x - a.x, cam.z - a.z) < 22) this.sound('boing', a, { far: 22, vol: 0.5 });
      }
      o.say.visible = this.t < o.until;
      o.say.position.set(a.x, a.y + 3.15, a.z);
    }

    // ---- toilet paper
    const d = this.dummy,
      n = Math.min(90, hz.rolls.length);
    for (let i = 0; i < n; i++) {
      const r = hz.rolls[i],
        a = rollAt(r, t),
        air = t < r.t1;
      d.position.set(a.x, a.y + 0.55 + (air ? 0 : Math.sin(t * 2.5 + r.id) * 0.08), a.z);
      d.rotation.set(air ? Math.sin(t * 2 + r.id) * 0.5 : 0, t * (air ? 2.4 : 1.1) + r.id, air ? Math.cos(t * 1.7 + r.id) * 0.5 : 0);
      // it shrinks away at the end
      d.scale.setScalar(Math.max(0.01, Math.min(1, (r.t1 + 9 - t) / 0.8)));
      d.updateMatrix();
      for (const m of this.rolls) m.setMatrixAt(i, d.matrix);
    }
    for (const m of this.rolls) {
      m.count = n;
      m.instanceMatrix.needsUpdate = true;
    }

    // ---- pieces
    this.bits = this.bits.filter((b) => {
      b.t -= dt;
      b.vy -= 11 * dt;
      const p = b.o.position,
        low = this.ground(p.x, p.z) + 0.08;
      p.x += b.vx * dt;
      p.y += b.vy * dt;
      p.z += b.vz * dt;
      if (p.y < low) {
        p.y = low;
        b.vy = Math.abs(b.vy) * 0.4;
        b.vx *= 0.6;
        b.vz *= 0.6;
        b.a *= 0.6;
        b.b *= 0.6;
      }
      b.o.rotation.x += b.a * dt;
      b.o.rotation.y += b.b * dt;
      if (b.t < 0.3) b.o.scale.multiplyScalar(0.85);
      if (b.t <= 0) off(b.o);
      return b.t > 0;
    });
    // nothing is left of someone who exploded
    for (const b of bodies) {
      const at = this.gone.get(b.p.id);
      if (at === undefined) continue;
      if (b.p.alive && this.t - at > 0.4) this.gone.delete(b.p.id);
      else b.root.visible = false;
    }

    // ---- extra lives, over your money
    const lives = this.hud.me?.lives || 0;
    if (this.shown !== lives) {
      this.shown = lives;
      this.box.innerHTML = `<img src="${this.pic}" alt="">`.repeat(lives) + `<span>${lives === 1 ? 'extra life' : 'extra lives'}</span>`;
    }
    this.box.classList.toggle('hide', !lives);
  }
}
