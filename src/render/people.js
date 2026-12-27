// The same joint rig is used for play, spectators and replays.
import * as THREE from 'three';
import { makeWeapon, poseUmbrella, opened, GRIP } from './weapons.js';
import { VIEW } from './bend.js';
import { model, meshFor } from './models.js';
import { opt } from '../settings.js';
import { suit } from './rig.js';
import { skinId } from '../sim/herring.js';

export const COLOR = { atk: new THREE.Color(0xe8663c), def: new THREE.Color(0x4a90e2) };
const downAxis = new THREE.Vector3(0,-1,0), line = new THREE.Vector3();
const a = new THREE.Vector3(), b = new THREE.Vector3(), joint = new THREE.Vector3();
const axis = new THREE.Vector3(), bend = new THREE.Vector3();

const contact=new THREE.Mesh(
  new THREE.PlaneGeometry(1.09,.93),
  new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`${VIEW}
      varying vec2 v;
      void main(){v=uv-.5;gl_Position=projectionMatrix*viewOf(position);}`,
    fragmentShader:`varying vec2 v;
      void main(){
        vec2 p=v-vec2(.13,.07),q=v+vec2(.13,.07);
        float foot=max(exp(-52.*dot(p,p)),exp(-52.*dot(q,q)));
        gl_FragColor=vec4(.008,.009,.012,.51*foot+.23*exp(-19.*dot(v,v)));
        #include <colorspace_fragment>
      }`
  })
);
contact.rotation.x=-Math.PI*.5;
contact.position.y=.019;

const goggles=new THREE.Mesh(new THREE.BoxGeometry(.21,.1,.11),new THREE.MeshLambertMaterial({color:0x353b42}));

function link(mesh, from, to, length) {
  line.subVectors(to, from);
  mesh.position.copy(from);
  mesh.scale.y = line.length() / length;
  mesh.quaternion.setFromUnitVectors(downAxis, line.normalize());
}

// The knee bends forward, the elbow bends out and down. Endpoints stay on the
// ground and grip even as the distance between hip and ankle changes.
function limb(pair, length, pole) {
  axis.subVectors(b,a);
  const half = axis.length() / 2;
  axis.normalize();
  pole.addScaledVector(axis,-pole.dot(axis)).normalize();
  joint.lerpVectors(a,b,.5).addScaledVector(pole,Math.sqrt(Math.max(.001,length*length-half*half)));
  link(pair[0],a,joint,length);
  link(pair[1],joint,b,length);
}

export class Body {
  constructor(p, scene) {
    this.p = p;
    const root = this.root = new THREE.Group();
    const part = (id) => {
      const o = model(id, COLOR[p.team]);
      root.add(o);
      return o;
    };
    this.head = part('raider');
    this.helm = part('helmet');
    const rig = suit(root,this.head.material);
    this.skin=rig.mesh;
    this.torso=rig.chest;
    this.vest = part('plate');
    this.legs=rig.legs;
    this.arms=rig.arms;
    this.pack = part('bomb');
    this.hold = new THREE.Group();
    this.contact=contact.clone();
    this.goggles=goggles.clone();
    root.add(this.hold,this.contact,this.goggles);
    this.stride = 0;
    scene.add(root);
    this.tint();
  }
  tint() {
    this.team = this.p.team;
    const tint = COLOR[this.team];
    const head = model(this.team === 'atk' ? 'raider' : 'warden',tint);
    this.head.geometry = head.geometry;
    for (const m of [this.head,this.skin,this.helm,this.vest]) m.material = head.material;
    this.lod=null;
  }
  dispose() {
    this.skin.skeleton.dispose();
    this.root.removeFromParent();
  }
  clean() {
    this.sy = undefined;
  }
  update(g, dt, hide, camera) {
    const p = this.p, root = this.root;
    root.visible = !hide && (p.alive || p.deadAt > 0) && !p.ghost;
    if (!root.visible) return;
    this.contact.visible=p.alive && !!p.ground && !p.mount;
    if (this.team !== p.team) this.tint();
    this.sy = this.sy === undefined || Math.abs(this.sy-p.y)>1.2 || !p.ground ? p.y : this.sy+(p.y-this.sy)*Math.min(1,dt*16);
    root.position.set(p.x,this.sy,p.z);
    root.rotation.set(0,p.yaw,0,'YXZ');
    const down = p.alive ? 0 : Math.min(1,(g.time-p.deadAt)/.45);
    const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
    const speed = Math.hypot(p.vx,p.vz);
    const forward = -sin*p.vx-cos*p.vz, right = cos*p.vx-sin*p.vz;
    this.stride += speed*dt*2.6;
    const H = g.headOf(p);
    const dx = H.b[0]-p.x, dz = H.b[2]-p.z;
    this.head.position.set(cos*dx-sin*dz,H.b[1]-p.y,sin*dx+cos*dz);
    this.head.rotation.x = Math.asin(THREE.MathUtils.clamp((sin*(H.b[0]-H.a[0])+cos*(H.b[2]-H.a[2]))/.04,-1,1));
    this.helm.position.copy(this.head.position);
    this.helm.quaternion.copy(this.head.quaternion);
    this.helm.visible = !!p.helm;
    // a pilot wears goggles
    this.goggles.visible=!!(p.fly||p.fpv);
    this.goggles.position.copy(this.head.position);
    this.goggles.position.y+=.01;
    this.goggles.position.z-=.105;
    const distance=root.position.distanceTo(camera.position)*Math.tan(camera.fov*Math.PI/360);
    const lod=distance>[8,14,24][opt.models]?'Far':distance>[3,6,12][opt.models]?'World':'';
    if(this.lod!==lod){
      this.lod=lod;
      this.head.geometry=meshFor(this.team==='atk'?'raider':'warden',lod).geometry;
      this.vest.geometry=meshFor('plate',lod).geometry;
      this.skin.geometry=this.skin.userData.levels[lod];
    }
    const lean = this.head.position.z * .54;
    const hy = this.head.position.y-.28, hip = Math.max(.39,hy-.49);
    const step=Math.sin(this.stride);
    if(p.ground&&this.air) this.impact=.05;
    this.impact=(this.impact||0)*Math.exp(-dt*14);
    this.air=!p.ground;
    this.torso.position.set(0,hy-.165+Math.sin(g.time*2.7)*.004+Math.abs(step)*speed*.002-this.impact,lean);
    this.torso.rotation.set(Math.atan2(lean,.28),step*speed*.017,-right*.016);
    this.vest.position.copy(this.torso.position);
    this.vest.quaternion.copy(this.torso.quaternion);
    this.vest.visible = p.armor>0;
    this.pack.position.set(0,hy-.12,lean+.237);
    this.pack.rotation.x = this.torso.rotation.x+Math.PI*.5;
    this.pack.visible = !!p.bomb;
    for (let i=0;i<2;i++) {
      const s = i*2-1;
      const phase = this.stride+i*Math.PI;
      const stride = Math.sin(phase)*.046;
      const lift = p.ground ? Math.max(0,Math.cos(phase))*Math.min(.13,speed*.027) : (i?.26:.09);
      a.set(s*.102,hip,0);
      b.set(s*.14+right*stride,.035+lift,s*.07-forward*stride+(p.crouch||0)*.09);
      // astride: a leg down each side of the mount
      if(p.mount) {
        a.x=s*.16;
        b.set(s*.33,hip-.64,-.02);
      }
      limb(this.legs[i],.426,p.mount?bend.set(s*.9,0,-1):bend.set(s*.24,0,-1));
    }
    const it = p.alive ? g.held(p) : null;
    const weaponLOD=lod==='Far'?'Far':'World';
    if ((it?.id || null)!==this.id || weaponLOD!==this.weaponLOD) {
      this.weaponLOD=weaponLOD;
      this.id = it?.id || null;
      this.hold.clear();
      this.cur = it ? makeWeapon(skinId(g,it.id),weaponLOD) : null;
      if (this.cur) this.hold.add(this.cur.group);
    }
    const since = g.time-p.shotAt;
    const kick = since>=0 && since<.25 ? 1-since/.25 : 0;
    const melee = ['knife','baton','hammer'].includes(this.id);
    const reload = p.reloadEnd>g.time?Math.sin(Math.PI*THREE.MathUtils.clamp((g.time-p.reloadStart)/(p.reloadEnd-p.reloadStart),0,1)):0;
    const pitch = p.pitch - (p.use ? .5 : .31*reload)-this.impact;
    const reach = .365+(melee?kick*.26:-kick*.055)-(p.draw||0)*.05;
    this.hold.position.set(this.id==='dual'?0:.111,hy+Math.sin(pitch)*reach,lean-Math.cos(pitch)*reach);
    this.hold.rotation.set(pitch+kick*.08,0,-.55*reload);
    if(this.cur?.magazine) this.cur.magazine.position.y=-.17*reload**4;
    const pair=!!this.cur?.sides;
    if(pair) this.hold.position.x=0;
    // an umbrella is held where canopyOf (src/sim/game.js) says it stops shots
    const brolly=!!this.cur?.canopy;
    if(brolly) {
      const C=g.canopyOf(p),ux=C.at[0]-p.x,uz=C.at[2]-p.z,tip=Math.asin(C.n[1]),
        back=GRIP-(since>=0&&since<.32?Math.sin(since/.32*Math.PI)*.22:0);
      this.hold.position.set(cos*ux-sin*uz,C.at[1]-p.y-Math.sin(tip)*back,sin*ux+cos*uz+Math.cos(tip)*back);
      this.hold.rotation.set(tip,0,0);
      poseUmbrella(this.cur,p.use?0:opened(g,p),it.mag);
    }
    if(this.id==='shield') {
      this.hold.position.set(0,hy,lean-.42);
      this.hold.rotation.set(0,0,0);
    }
    for(let i=0;i<2;i++) {
      const s=i*2-1;
      a.set(s*.245,hy,lean);
      b.set(this.id==='dual'?s*.105:i?.012:-.046,-.057,i||this.id==='dual'?0:Math.max(-.25,(this.cur?.muzzle[2]||0)*.35));
      if(brolly) b.set(s*.015,0,i?.04:-.04);
      else if(pair) b.set(s*.2,-.057,0);
      else if(this.id==='shield') b.set(s*.15,-.05,.06);
      if(!i) b.y-=.205*reload**4;
      b.applyQuaternion(this.hold.quaternion).add(this.hold.position);
      limb(this.arms[i],.327,bend.set(s*.52,-1,.29));
    }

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
