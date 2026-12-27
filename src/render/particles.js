import * as THREE from 'three';
import { opt } from '../settings.js';
import { VIEW } from './bend.js';

const rnd=Math.random;
const scratch=new THREE.Object3D(), tint=new THREE.Color(), forward=new THREE.Vector3(0,0,1);
const capacity=1536;
export const turbulence=`
float random3(vec3 p){
  p=fract(p*.1031);p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float noise3(vec3 p) {
  vec3 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
  return mix(mix(mix(random3(i),random3(i+vec3(1,0,0)),u.x),
                 mix(random3(i+vec3(0,1,0)),random3(i+vec3(1,1,0)),u.x),u.y),
             mix(mix(random3(i+vec3(0,0,1)),random3(i+vec3(1,0,1)),u.x),
                 mix(random3(i+vec3(0,1,1)),random3(i+1.),u.x),u.y),u.z);
}
float eddies(vec3 p){
  return noise3(p)*.58+noise3(2.07*p+3.1)*.27+noise3(p*4.22)*.15;
}`;

// One draw for ballistic streaks, fragments, muzzle fire and soft puffs.
// Only emitters write attributes. Lifetime, wind and gravity run on the GPU.
export class Particles {
  constructor(scene) {
    const g=new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1,1));
    this.i=0;
    this.time=1;
    this.limit=0;
    g.instanceCount=capacity;
    const attr=(name)=>{
      const a=new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name,a);
      return a;
    };
    this.origin=attr('origin');
    this.speed=attr('speed');
    this.rgba=attr('rgba');
    this.style=attr('style');
    const uniforms={t:{value:0}};
    this.cloud=new THREE.Mesh(g,new THREE.ShaderMaterial({
      uniforms,transparent:true,depthWrite:false,
      vertexShader:`
        ${VIEW}
        uniform float t;
        attribute vec4 origin,speed,rgba,style;
        varying vec4 colorLife;
        varying vec3 local;
        flat varying float kind;
        void main(){
          float age=t-origin.w;
          if(age<0. || age>=speed.w) {gl_Position=vec4(2.,2.,2.,1.);return;}
          float f=age/speed.w;
          kind=style.x;
          local=vec3(uv*2.-1.,f*1.6+origin.x);
          vec3 pos=origin.xyz+speed.xyz*age;
          pos.y-=.5*style.z*age*age;
          vec4 mv=viewOf(pos);
          vec2 shape=position.xy*style.y;
          if(kind<.5){
            vec2 dir=(mat3(modelViewMatrix)*vec3(speed.x,speed.y-style.z*age,speed.z)).xy;
            float len=length(dir);
            vec2 axis=dir/max(.001,len);
            shape=axis*position.y*(style.y+min(.3,len*.021)) + vec2(-axis.y,axis.x)*shape.x;
          } else {
            float a=style.w+age*(kind==4.?18.:.91);
            shape=mat2(cos(a),sin(a),-sin(a),cos(a))*shape;
            if(kind==1. || kind==3.) shape*=.35+f*1.6;
          }
          mv.xy+=shape;
          gl_Position=projectionMatrix*mv;
          colorLife=vec4(rgba.rgb,rgba.a*(1.-f)*(1.-f*.3));
        }`,
      fragmentShader:`
        varying vec4 colorLife;
        varying vec3 local;
        flat varying float kind;
        ${turbulence}
        void main(){
          float r=length(local.xy);
          vec4 c=colorLife;
          if(kind==0.) {
            c.rgb*=4.;
            c.a*=max(0.,1.-r*r);
          } else if(kind==1. || kind==3.) {
            if(r>1.) discard;
            float n=eddies(local*2.7);
            c.a*=(1.-smoothstep(.15,.91,r+(n-.5)*.57))*min(1.,n*1.83);
            if(kind==3.) c.rgb*=vec3(5.,.53+n*1.4,.23)*pow(n*1.94,3.8);
            else c.rgb*=.64+n*.7;
          } else if(kind==2.) {
            float rays=abs(cos(atan(local.x,local.y)*4.));
            c.a*=(exp(-r*r*5.)+.96*pow(rays,18.)*max(0.,1.-r));
            c.rgb*=vec3(8.,4.,1.);
          } else if(kind==4.) {
            if(abs(local.x)>.17||abs(local.y)>.94) discard;
          } else if (kind==6.) {
            c.rgb*=3.4;
            c.a*=(.24*exp(-r*r*5.)+.88*exp(-r*r*69.))*(.68+.32*cos(local.z*17.));
          } else c.a*=max(0.,1.-r*r);
          gl_FragColor=c;
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    }));
    this.cloud.frustumCulled=false;
    this.cloud.visible=false;
    this.cloud.renderOrder=1;
    scene.add(this.cloud);
    this.cases=new THREE.InstancedMesh(new THREE.CylinderGeometry(.006,.006,.031,7),
      new THREE.MeshStandardMaterial({color:0xe9a947,metalness:.78,roughness:.27}),48);
    this.decals=new THREE.InstancedMesh(new THREE.CircleGeometry(1,10),
      new THREE.MeshBasicMaterial({color:0x140f0b,transparent:true,opacity:.84,depthWrite:false,
        polygonOffset:true,polygonOffsetFactor:-2}),192);
    this.shells=Array.from({length:48},()=>({p:new THREE.Vector3(),v:new THREE.Vector3(),life:0}));
    this.mark=this.shell=0;
    for(const o of [this.cases,this.decals]){
      o.count=0;o.frustumCulled=false;o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(o);
    }
  }
  emit(x,y,z,vx,vy,vz,color,size,life,kind,gravity=0,alpha=1) {
    const i=this.i;
    this.i=(i+1)%capacity;
    this.limit=Math.max(this.limit,this.time+life);
    tint.set(color);
    this.origin.setXYZW(i,x,y,z,this.time);
    this.speed.setXYZW(i,vx,vy,vz,life);
    this.rgba.setXYZW(i,tint.r,tint.g,tint.b,alpha);
    this.style.setXYZW(i,kind,size,gravity,rnd()*6.28);
    this.dirty=true;
  }
  add(x,y,z,n,color,speed,life=.5,gravity=9) {
    for(let i=0;i<n*opt.fxk;i++)
      this.emit(x,y,z,(rnd()-.5)*speed,(rnd()-.23)*speed,(rnd()-.5)*speed,color,.012+rnd()*.021,life*(.48+rnd()*.5),0,gravity);
  }
  muzzle(x,y,z,player,id) {
    this.emit(x,y,z,0,0,0,0xffdb8a,.39,.066,2);
    this.emit(x,y,z,.17,.36,-.09,0xb4bdc4,.268,.49,1,0,.26);
    if(!player || !['pistol','dual','smg','shotgun','rifle','carbine','sniper'].includes(id))return;
    const s=this.shells[this.shell++%this.shells.length], c=Math.cos(player.yaw), d=Math.sin(player.yaw);
    s.p.set(x+d*.25,y,z+c*.25);
    s.v.set(c*2.35+d,.8+rnd()*1.6,-d*2.35+c);
    s.life=1.84;
  }
  impact(e){
    const metal=e.m==='block'||e.m==='stairs'||e.m==='metal', wood=e.m==='crate',glass=e.m==='glass';
    const {nx,ny,nz}=e;
    if(!Number.isFinite(nx+ny+nz)) return;
    const x=e.x+nx*.036, y=e.y+ny*.036, z=e.z+nz*.036;
    const col=wood?0xce9354:metal?0xffbe64:glass?0xcffaff:0xc9c3b4;
    for(let i=0;i<(metal?18:9)*opt.fxk;i++){
      const v=1+rnd()*(metal?8:3);
      this.emit(x,y,z,(nx+rnd()-.5)*v,(ny+rnd()-.26)*v,(nz+rnd()-.5)*v,col,
        metal?.018:wood?.132:.061,.18+rnd()*.31,metal?0:4,9);
    }
    if(!glass) this.emit(x,y,z,nx*.4,ny*.4+.26,nz*.4,col,metal?.29:.74,.62,1,0,metal?.14:.51);
    if(metal&&e.d){
      const dot=2*(nx*e.d[0]+ny*e.d[1]+nz*e.d[2]);
      this.emit(x,y,z,13*(e.d[0]-nx*dot),13*(e.d[1]-ny*dot),13*(e.d[2]-nz*dot),0xffcf61,.024,.18,0,9);
    }
    scratch.position.set(e.x+nx*.009,e.y+ny*.009,e.z+nz*.009);
    scratch.quaternion.setFromUnitVectors(forward,tintNormal.set(nx,ny,nz));
    scratch.scale.set(.041,.032+rnd()*.015,1);
    scratch.updateMatrix();
    this.decals.setMatrixAt(this.mark++%192,scratch.matrix);
    this.decals.count=Math.min(this.mark,192);
    this.decals.instanceMatrix.needsUpdate=true;
  }
  blast(e,r,color) {
    const {x,y,z}=e;
    this.add(x,y,z,92,color,19,.91);
    this.emit(x,y+.22,z,0,0,0,0xffdea1,r*.69,.117,2);
    for(let i=0;i<24*opt.fxk;i++){
      const dx=(rnd()-.5)*r,dy=rnd()*r,dz=(rnd()-.5)*r;
      this.emit(x+dx*.22,y+.21+dy*.14,z+dz*.22,dx*2.6,dy*2,dz*2.6,color,r*.84,.27+rnd()*.31,3);
      this.emit(x+dx*.52,y+.27+dy*.15,z+dz*.52,dx*.42+.35,.61+dy*.31,dz*.42,0x443938,r*.75,.82+rnd(),1,-.38,.32);
    }
  }
  clear(){
    this.speed.array.fill(0);
    this.dirty=true;
    this.mark=this.decals.count=this.limit=0;
    this.shells.forEach(s=>s.life=0);
  }
  // forest: dust and fireflies drift in the air
  update(dt,cam,forest=true){
    this.time+=dt;
    const p=cam.position;
    if(forest && opt.scenery>0 && rnd()<dt*29*opt.fxk)
      this.emit(p.x+rnd()*12-6,p.y+rnd()*4-2,p.z+rnd()*12-6,.21+.12*Math.sin(this.time),-.081,.16,0xffde9f,.014,3.8,5,0,.64);
    if(forest && opt.scenery && rnd()<dt*17*opt.fxk) {
      const col=rnd()<.48?0x67ffcd:0xffbb60;
      this.emit(p.x+rnd()*17-8.5,p.y+4*rnd()-1,p.z+rnd()*17-8.5,
        .21+.2*Math.sin(this.time),.14+rnd()*.23,.16,col,.063+rnd()*.065,4.1,6,-.015,.75);
    }
    this.cloud.visible=this.time<this.limit;
    this.cloud.material.uniforms.t.value=this.time;
    if(this.dirty) {
      this.origin.needsUpdate=this.speed.needsUpdate=this.rgba.needsUpdate=this.style.needsUpdate=true;
      this.dirty=false;
    }
    this.cases.count=0;
    for(const s of this.shells){
      if(s.life<=0)continue;
      s.life-=dt;
      s.v.y-=12*dt;
      s.p.addScaledVector(s.v,dt);
      if(s.p.y<.011){s.p.y=.011;s.v.y*=-.29;s.v.x*=.63;s.v.z*=.63;}
      scratch.position.copy(s.p);
      scratch.rotation.set(s.p.y<.02?1.57:s.life*24,s.life*7,0);
      scratch.scale.setScalar(1);
      scratch.updateMatrix();
      this.cases.setMatrixAt(this.cases.count++,scratch.matrix);
    }
    if(this.cases.count) this.cases.instanceMatrix.needsUpdate=true;
  }
}
const tintNormal=new THREE.Vector3();
