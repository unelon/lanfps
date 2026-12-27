// Everything short-lived: shots in the air, sparks, explosions, clouds, things on the ground and the planted bomb.
import * as THREE from 'three';
import { W } from '../sim/weapons.js';
import { makeWeapon } from './weapons.js';
import { Particles, turbulence } from './particles.js';
import { isStench, skinId, stenchRadius } from '../sim/herring.js';

const R = Math.random,
  UP = new THREE.Vector3(0, 0, -1),
  dir = new THREE.Vector3();
const cloudShell=new THREE.SphereGeometry(1,64,40);
const ball = new THREE.SphereGeometry(1, 20, 14),
  cube = new THREE.BoxGeometry(1, 1, 1);
const plain = (color, o = {}) => new THREE.MeshBasicMaterial({ color, ...o });
// colours of the clouds that grenades leave behind
const CLOUD = { fog: [0xb8bec4, 0.93], poison: [0x7fc34a, 0.35], burn: [0xff7a2a, 0.45], slowfield: [0xf2cf7a, 0.22], vortex: [0x7a3fe0, 0.4] };

// The cloud's shape and density are identical across graphics presets.
// Only the thin outer shell is turbulent. The core stays opaque.
function smoke(fish,thin) {
  const m=new THREE.ShaderMaterial({
    transparent:true,depthWrite:!thin,side:THREE.DoubleSide,
    uniforms:{age:{value:0},fade:{value:1},fish:{value:fish}},
    vertexShader:`
      uniform float age;
      varying vec3 local,ray;
      ${turbulence}
      void main(){
        vec3 wind=vec3(age*.082,age*.26,age*.057);
        float billow=eddies(position*4.8-wind);
        local=position*(.876+.263*billow);
        vec4 mv=modelViewMatrix*vec4(local,1.);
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
    this.beat = 0;
    this.inFog = 0;
    const bomb = (this.bomb = makeWeapon('bomb').group);
    this.lamp = new THREE.Mesh(ball, plain(0xff2a1a));
    this.lamp.scale.setScalar(0.03);
    this.lamp.position.y = 0.1;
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
    for (const m of [this.shots, this.thrown, this.clouds, this.items]) {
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
    this.sparks.impact(e);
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
  update(g, dt, eye) {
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
      (s) => makeWeapon(skinId(g,s.it.id),'Far').group,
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
    this.sparks.update(dt,this.stage.cam);
  }
}
