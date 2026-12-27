// The camera, the lights and the picture on screen. Also keeps the game keeping up with the screen.
import * as THREE from 'three';
import { map, sunDir, GW, GH } from '../sim/map.js';
import { pause } from './bend.js';

const SKY = 0x9fb4c8; // for maps that name no sky of their own

export class Stage {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.autoClear = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(SKY);
    this.scene.fog = new THREE.Fog(SKY, 50, 160);
    this.cam = new THREE.PerspectiveCamera(74, 1, 0.05, 300);
    this.cam.rotation.order = 'YXZ';

    // what you hold is drawn on its own, so it never pokes into walls
    this.hands = new THREE.Scene();
    this.handCam = new THREE.PerspectiveCamera(58, 1, 0.01, 10);
    this.showHands = false;
    for (const s of [this.scene, this.hands]) s.add(new THREE.HemisphereLight(0xdfeaff, 0x6b6257, 1.7));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(-1, 2, 1.5);
    this.hands.add(key);

    const sun = (this.sun = new THREE.DirectionalLight(0xfff2dd, 2.4));
    this.weather();
    Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 220 });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.05;
    this.scene.add(sun, sun.target);

    // a few lights that explosions and shots borrow for a moment
    this.flashes = Array.from({ length: 4 }, () => {
      const l = new THREE.PointLight(0xffffff, 0, 20);
      l.life = 0;
      this.scene.add(l);
      return l;
    });
    // coloured sheets over the whole picture: hurt, blind, gas and smoke
    this.sheets = {};
    for (const k of ['hurt', 'gas', 'smoke', 'dead', 'blind']) {
      const n = document.createElement('div');
      n.className = `sheet ${k}`;
      canvas.after(n);
      this.sheets[k] = { n, v: 0 };
    }

    this.auto = true;
    this.scale = 1;
    this.ease = 1;
    this.slow = 0;
    this.clock();
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  // the sky and the sun of the map that is being played
  weather() {
    const sky = map.sky ?? SKY;
    this.scene.background.set(sky);
    this.scene.fog.color.set(sky);
    this.sun.position.set(GW + sunDir[0] * 100, sunDir[1] * 100, GH + sunDir[2] * 100);
    this.sun.target.position.set(GW, 0, GH);
  }
  // how strongly a sheet covers the picture, 0 to 1
  sheet(k, v) {
    const s = this.sheets[k],
      r = Math.round(Math.max(0, Math.min(1, v)) * 100) / 100;
    if (s.v !== r) s.n.style.opacity = s.v = r;
  }
  light(x, y, z, color, power, reach = 15, life = 0.15) {
    const l = this.flashes.reduce((a, b) => (b.life < a.life ? b : a));
    l.position.set(x, y, z);
    l.color.set(color);
    l.distance = reach;
    l.power0 = power;
    l.life = l.life0 = life;
  }
  setShadow(on) {
    this.renderer.shadowMap.enabled = this.sun.castShadow = !!on;
    this.scene.traverse((o) => {
      if (o.material) o.material.needsUpdate = true;
    });
  }
  setBright(k) {
    this.renderer.toneMappingExposure = k;
  }

  resize() {
    const w = innerWidth,
      h = innerHeight;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * this.scale * this.ease);
    this.renderer.setSize(w, h, false);
    for (const c of [this.cam, this.handCam]) {
      c.aspect = w / h;
      c.updateProjectionMatrix();
    }
  }
  // Pictures that come too late pile up, and the mouse feels heavy. So the sharpness gives way until the game keeps up with the screen, whatever its speed.
  // If less sharpness does not help, the screen itself is slower than we thought: then everything goes back.
  pace(dt) {
    if (!this.auto || dt > 0.25 || document.hidden) return;
    this.slow = this.slow * 0.98 + dt * 0.02;
    this.held = (this.held || 0) + dt;
    if (this.held < 2) return;
    const goal = Math.min(0.0205, Math.max(this.goal || 0, 1.18 * (this.beat || 1 / 60)));
    if (this.slow <= goal) {
      this.held = 0;
      return;
    }
    const low = this.slow > 0.0205 ? 0.5 : 0.6;
    this.first ??= this.slow;
    if (this.ease > low + 0.01) {
      this.ease = Math.max(low, this.ease - 0.13);
      this.held = 0;
      this.resize();
    } else if (!this.goal && this.first < 0.0205 && this.slow > this.first * 0.93) {
      this.goal = this.first * 1.1;
      this.ease = 1;
      this.held = 0;
      this.resize();
    }
  }
  // start over after the player changed the sharpness
  fresh() {
    this.ease = 1;
    this.goal = 0;
    this.first = undefined;
    this.resize();
  }
  // how often does this screen show a picture?
  clock() {
    const L = [];
    let was = 0,
      n = 0;
    const f = (t) => {
      if (was && t - was > 3) L.push(t - was);
      was = t;
      if (++n < 45) requestAnimationFrame(f);
      else {
        L.sort((a, b) => a - b);
        this.beat = Math.max(1 / 165, Math.min(1 / 58, L[Math.floor(L.length * 0.2)] / 1000));
      }
    };
    requestAnimationFrame(f);
  }

  render(dt) {
    for (const l of this.flashes) {
      l.life = Math.max(0, l.life - dt);
      l.intensity = l.life > 0 ? l.power0 * (l.life / l.life0) : 0;
    }
    const r = this.renderer;
    r.clear();
    r.render(this.scene, this.cam);
    if (this.showHands) {
      r.clearDepth();
      pause(true);
      r.render(this.hands, this.handCam);
      pause(false);
    }
  }
}
