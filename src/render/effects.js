// Everything short-lived: shots in the air, sparks, explosions, clouds, things on the ground and the planted bomb.
import * as THREE from 'three';
import { W, TRAP, BUILD, STORM } from '../sim/weapons.js';
import { makeWeapon, poseUmbrella } from './weapons.js';
import { COLOR } from './people.js';
import { lasseHead, bill, turret, crateShape, crateMat } from './gadgets.js';
import { fruitShot } from './fruit.js';
import { Particles, turbulence } from './particles.js';
import { isStench, skinId, stenchRadius } from '../sim/herring.js';
import { VIEW } from './bend.js';

const R = Math.random,
  UP = new THREE.Vector3(0, 0, -1),
  dir = new THREE.Vector3();
const cloudShell=new THREE.SphereGeometry(1,64,40);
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

// The cloud's shape and density are identical across graphics presets.
// Only the thin outer shell is turbulent. The core stays opaque.
function smoke(fish,thin) {
  const m=new THREE.ShaderMaterial({
    transparent:true,depthWrite:!thin,side:THREE.DoubleSide,
    uniforms:{age:{value:0},fade:{value:1},fish:{value:fish}},
    vertexShader:`
      uniform float age;
      varying vec3 local,ray;
      ${VIEW}
      ${turbulence}
      void main(){
        vec3 wind=vec3(age*.082,age*.26,age*.057);
        float billow=eddies(position*4.8-wind);
        local=position*(.876+.263*billow);
        vec4 mv=viewOf(local);
        ray=local-(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      uniform float age,fade;
      uniform bool fish;
      varying vec3 local,ray;
      ${turbulence}
      void main(){
        vec3 direction=normalize(ray);
        float depth=dot(local,-direction);
        vec3 p=local*4.8-vec3(age*.082,age*.26,age*.057);
        vec3 curl=vec3(noise3(p+1.),noise3(p*1.41),noise3(p*2.7));
        // Combine a few samples behind the moving surface. Carry the
        // broad billows and smaller, faster eddies into the shaded side.
        vec3 q=p+curl*.72;
        float n=.46*eddies(q)+.32*noise3(q+direction*.48)+.22*noise3(q*3.1+direction*.76);
        n+=.088*(noise3(q*9.8)-.5);
        float coverage=smoothstep(.04,.44,abs(depth)+.64*(n-.53));
        float opacity=fade*coverage;
        if(opacity<.012) discard;
        vec3 low=fish?vec3(.036,.105,.009):vec3(.101,.119,.149);
        vec3 high=fish?vec3(.49,.81,.106):vec3(.58,.615,.69);
        float lit=smoothstep(.09,.95,n+.22*local.y+.13*local.x);
        vec3 tint=mix(low,high,lit*lit);
        gl_FragColor=vec4(tint,opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  m.forceSinglePass=true;
  return m;
}
// Bound the number of idle meshes. Keeping their materials alive also
// keeps the WebGL programs for streaks, shock waves and smoke resident.
const caches=new Map();
function borrow(key,make) {
  if(!caches.has(key)) caches.set(key,[]);
  const pool=caches.get(key);
  if(pool.length) return pool.pop();
  const o=make();
  o.userData.cache=pool;
  return o;
}
function release(o) {
  o.removeFromParent();
  const pool=o.userData.cache;
  if(pool && pool.length<20) {
    pool.push(o);
    return;
  }
  if (o.isMesh && (o.geometry===ball || o.geometry===cube || o.geometry===cloudShell)) o.material.dispose();
  if (o.userData.rocket) o.children[0].material.dispose();
}

export class Effects {
  constructor(stage) {
    this.stage = stage;
    this.scene = stage.scene;
    this.sparks = new Particles(this.scene);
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
    this.stage.pipeline.heat=0;
    for(const light of this.stage.flashes) light.life=0;
    this.stage.handLight.intensity=0;
    for (const f of this.fading) release(f.o);
    this.fading = [];
    for (const m of [this.shots, this.thrown, this.clouds, this.items, this.traps, this.drones, this.guns]) {
      for (const o of m.values()) release(o);
      m.clear();
    }
  }
  // something that fades away: grow is how much bigger it gets
  fade(o, life, grow = 0) {
    if(this.fading.length>=96) release(this.fading.shift().o);
    o.material.transparent = true;
    o.material.depthWrite = false;
    this.scene.add(o);
    this.fading.push({ o, life, t: life, s: o.scale.clone(), grow, a: o.material.opacity });
  }
  line(a, b, color, thick = 0.02, life = 0.08) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (l < 0.05) return;
    const m=borrow('tracer',()=>new THREE.Mesh(cube,plain(0xffffff)));
    m.material.color.set(color);
    m.material.opacity=.8;
    m.scale.set(thick, thick, l);
    m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    m.lookAt(b[0], b[1], b[2]);
    this.fade(m, life);
  }
  makeShock() {
    const material=plain(0xffffff,{opacity:.24,depthWrite:false,blending:THREE.AdditiveBlending});
    material.onBeforeCompile=s=>{
      s.vertexShader='varying float edgeGlow;\n'+s.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        edgeGlow=pow(1.-abs(dot(normalize(normalMatrix*normal),normalize(-mvPosition.xyz))),2.2);
      `);
      s.fragmentShader='varying float edgeGlow;\n'+s.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a*=edgeGlow;\n#include <opaque_fragment>');
    };
    return new THREE.Mesh(ball,material);
  }
  ring(x, y, z, r, color, life = 0.35) {
    const m=borrow('shock',()=>this.makeShock());
    m.material.color.set(color);
    m.material.opacity=.24;
    m.position.set(x, y, z);
    m.scale.setScalar(r * 0.3);
    this.fade(m, life, 2.4);
  }
  boom(e, r, color) {
    this.ring(e.x, e.y, e.z, r, color);
    this.stage.light(e.x, e.y + 0.5, e.z, color, 90, r * 5, 0.3);
    this.stage.pipeline.burst(e);
    this.sparks.blast(e,Math.min(7,r),color);
  }

  // ------------------------------------------------ what happens in the match, see happen() in main.js
  flash(at,p,id) {
    this.stage.light(...at,0xffd9a0,8,7,.068);
    this.sparks.muzzle(...at,p,id);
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
    this.sparks.impact(e);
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
    if(!list.length && !map.size) return;
    const seen = this.seen ||= new Set();
    seen.clear();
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
        release(o);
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
      g.userData.rocket=m.isMesh;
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
      (s) => borrow('shot-'+s.w.id,()=>this.makeShot(s)),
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
      (s) => {
        const id=skinId(g,s.id);
        const mesh=borrow('toss-'+id,()=>makeWeapon(id).group);
        mesh.rotation.x=0;
        return mesh;
      },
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
        const w = makeWeapon(skinId(g, s.it.id), 'Far');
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
          gas=c.kind==='fog'||c.kind==='poison',
          m = borrow(isStench(c)?'fish':c.kind,()=>new THREE.Mesh(gas?cloudShell:ball,gas?smoke(isStench(c),c.kind==='poison'&&!isStench(c)):
            plain(color,{transparent:true,opacity,depthWrite:false,side:THREE.DoubleSide})));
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
        if (c.kind === 'bigfart' && R() < dt * 45) {
          const a = R() * 6.28,
            q = Math.sqrt(R()) * c.r;
          this.sparks.add(c.x + Math.sin(a) * q, c.y - 0.6 + R() * 1.6, c.z + Math.cos(a) * q, 2, R() < 0.5 ? 0xa39a2c : 0x6d7a1c, 1.2, 1.1, -1.2);
        }
        if (isStench(c)) {
          const size=stenchRadius(c,g.time)+.001;
          o.scale.set(size,size/1.58,size);
          o.position.y=c.y+1.18;
        }
        const fade=Math.min(1,Math.max(0,left/.7));
        if(o.material.isShaderMaterial) {
          o.material.uniforms.age.value=age;
          o.material.uniforms.fade.value=fade*(c.kind==='poison'&&!isStench(c)?.43:1);
        } else o.material.opacity=o.userData.a*fade;
        if (c.kind === 'burn' && R() < dt * 30)
          this.sparks.add(c.x + (R() - 0.5) * c.r * 1.6, c.y + 0.1, c.z + (R() - 0.5) * c.r * 1.6, 2, 0xffa03a, 1.4, 0.7, -2);
      },
    );
    // how deep in smoke the camera is
    this.inFog = this.inStench = 0;
    if (eye)
      for (const c of g.clouds)
        if(isStench(c)) {
          const depth=Math.hypot(eye.x-c.x,(eye.y-c.y-1.18)*1.58,eye.z-c.z);
          if(depth>c.r || !g.world.clear(c.x,c.y+.48,c.z,eye.x,eye.y,eye.z)) continue;
          this.inStench=Math.max(this.inStench,THREE.MathUtils.clamp((stenchRadius(c,g.time)-depth)*1.6,0,1));
        } else if (c.kind === 'fog') {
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
        release(f.o);
      }
    }
    if(this.fading.length) this.fading = this.fading.filter((f) => f.t > 0);
    this.sparks.update(dt,this.stage.cam,!!this.stage.forest);
  }
}
