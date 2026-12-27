import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { opt } from '../settings.js';

export const sunlight = new THREE.Vector3(.93,.66,-.369).normalize();

// Static visibility and lamp scattering, sampled in world space by the
// half/quarter resolution volume pass. The GPU never steps through map boxes.
function volume(world,lamps) {
  const w=192,h=176,d=24;
  const data = new Uint8Array(w*h*d*4);
  for(let k=0;k<d;k++) for(let j=0;j<h;j++) for(let i=0;i<w;i++){
    const idx=4*((k*h+j)*w+i), y=k*.5+.25;
    data[idx+1]=y>6 || !world.ray(i*.5+.25,y,j*.5+.25,sunlight.x,sunlight.y,sunlight.z,11,true) ? 255:0;
  }
  for(const l of lamps) for(let k=0;k<l.y*2;k++) {
    const depth=l.y-k*.5-.25, r=.58+depth*.46;
    for(let i=Math.max(0,Math.floor(l.x*2-6));i<Math.min(w,l.x*2+6);i++)
      for(let j=Math.max(0,Math.floor(l.z*2-6));j<Math.min(h,l.z*2+6);j++){
        const dx=i*.5+.25-l.x,dz=j*.5+.25-l.z;
        if(dx*l.nx+dz*l.nz<-.36) continue;
        const fade=Math.max(0,1-(dx*dx+dz*dz)/(r*r));
        data[4*((k*h+j)*w+i)+(l.color.r>1?0:2)]=255*fade/(1+depth*.52);
      }
  }
  const tex=new THREE.Data3DTexture(data,w,h,d);
  tex.minFilter=tex.magFilter=THREE.LinearFilter;
  tex.needsUpdate=true;
  return tex;
}
const vertexShader=`
varying vec2 v;
void main(){v=uv; gl_Position=vec4(position.xy,0.,1.);}`;
const common=`
varying vec2 v;
uniform sampler2D hdr, depth;
uniform vec2 pixel;
uniform float zNear, zFar;
float distanceAt(vec2 uv) {
  return zNear*zFar/(zFar-textureLod(depth,uv,0.).r*(zFar-zNear));
}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
`;
const scatter=common+`
uniform highp sampler3D field;
uniform vec3 sun, eye;
uniform mat4 invProjection, eyeToWorld;
uniform int steps;
uniform bool bloom;
void main() {
  vec3 fx=vec3(0.);
  if(bloom) {
    for(int i=0;i<4;i++){
      vec2 uv=v+vec2(float(i%2)-.5,float(i/2)-.5)*pixel*1.9;
      vec3 c=texture2D(hdr,uv).rgb;
      fx+=min(vec3(6.),max(vec3(0.),c-.91))*.09;
    }
  }
  if(steps>0) {
    vec4 farPlane=invProjection*vec4(v*2.-1.,1.,1.);
    vec3 dir=mat3(eyeToWorld)*(farPlane.xyz/-farPlane.z);
    float len=min(42.,distanceAt(v)*length(dir));
    dir=normalize(dir);
    float stride=len/float(steps);
    float phase=pow(max(0.,dot(dir,sun)),14.);
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    vec3 integral=vec3(0.);
    for(int i=0;i<24;i++) {
      if(i>=steps)break;
      vec3 p=eye+dir*(float(i)+jitter)*stride;
      if(p.y>12.) break;
      vec3 f=textureLod(field,p.xzy/vec3(96.,88.,12.),0.).rgb;
      integral+=vec3(1.,.59,.23)*f.g*(.00036+.0043*phase)
              +vec3(1.,.305,.047)*f.r*.092+vec3(.054,.56,1.)*f.b*.068;
    }
    fx+=integral*stride;
    // Sample open sky towards the sun. Tree silhouettes interrupt the
    // shaft, reducing it to broken light along the edge of the canopy.
    vec3 ray=transpose(mat3(eyeToWorld))*sun;
    if(ray.z<-.25 && phase>.002) {
      vec2 disk=vec2(.5)+ray.xy/(-2.*ray.z*vec2(invProjection[0][0],invProjection[1][1]));
      float rays=0.;
      for(int j=0;j<16;j++) {
        vec2 uv=mix(v,disk,(float(j)+jitter)*.061);
        float z=distanceAt(uv);
        rays+=smoothstep(64.,185.,z);
      }
      fx+=vec3(.024,.014,.004)*phase*rays*smoothstep(3.,16.,len);
    }
  }
  gl_FragColor=vec4(fx,1.);
}`;
const finish=common+`
uniform sampler2D haze;
uniform bool fxaa, ao, useHaze, grade;
uniform vec4 shock;
vec3 resolve(vec2 uv){
  vec3 c=texture2D(hdr,uv).rgb;
  vec3 n=texture2D(hdr,uv+vec2(0.,pixel.y)).rgb;
  vec3 s=texture2D(hdr,uv-vec2(0.,pixel.y)).rgb;
  vec3 e=texture2D(hdr,uv+vec2(pixel.x,0.)).rgb;
  vec3 w=texture2D(hdr,uv-vec2(pixel.x,0.)).rgb;
  vec3 avg=(n+s+e+w)*.25;
  float lo=min(min(lum(n),lum(s)),min(lum(e),lum(w)));
  float hi=max(max(lum(n),lum(s)),max(lum(e),lum(w)));
  vec3 result=max(c+clamp((c-avg)*.22,vec3(-.019),vec3(.05)),0.);
  if(fxaa && hi-lo>max(.04,.18*hi)){
    vec2 dir=vec2(lum(s)-lum(n),lum(e)-lum(w));
    dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+.02),-5.,5.)*pixel;
    vec3 a=.5*(textureLod(hdr,uv+dir/6.,0.).rgb+textureLod(hdr,uv-dir/6.,0.).rgb);
    vec3 b=.5*a+.25*(textureLod(hdr,uv+dir*.5,0.).rgb+textureLod(hdr,uv-dir*.5,0.).rgb);
    result=mix(c,lum(b)<lo||lum(b)>hi?a:b,.74);
  }
  return result;
}
float occlusion(vec2 uv){
  float z=distanceAt(uv);
  if(z>38.) return 1.;
  vec2 radius=pixel*clamp(.19/(pixel.y*z),2.,24.);
  float sum=0.;
  // Reject silhouettes and smooth slopes by pairing opposite depth samples.
  for(int i=0;i<4;i++){
    float angle=float(i)*2.39996;
    vec2 stepUV=vec2(cos(angle),sin(angle))*radius*(.29+float(i)*.21);
    float a=z-distanceAt(uv+stepUV),b=z-distanceAt(uv-stepUV);
    sum+=smoothstep(.012,.19,a+b)*(1.-smoothstep(.25,1.3,max(abs(a),abs(b))));
  }
  return 1.-sum*.105;
}
void main() {
  vec2 uv=v;
  if(shock.w>0.){
    vec2 p=v-shock.xy;
    float ring=length(p*vec2(pixel.y/pixel.x,1.))-shock.z;
    uv+=p*exp(-ring*ring*680.)*shock.w;
  }
  vec3 c=resolve(uv);
  if(ao) c*=occlusion(uv);
  if(useHaze){
    vec3 glow=texture2D(haze,uv).rgb*.25;
    for(int i=0;i<8;i++){
      float a=float(i)*2.4;
      glow+=texture2D(haze,uv+vec2(cos(a),sin(a))*pixel*(float(i)*1.17+1.6)).rgb*.09375;
    }
    c+=glow;
  }
  if(grade){
    c*=mix(vec3(.94,1.01,1.06),vec3(1.035,1.,.956),smoothstep(.08,1.4,lum(c)));
    c*=1.-.21*dot(v-.5,v-.5);
  }
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export class Pipeline {
  constructor(stage) {
    const cam=stage.cam, r=stage.renderer;
    this.supported=r.extensions.has('EXT_color_buffer_float');
    this.target=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthTexture:new THREE.DepthTexture(1,1)});
    this.small=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:false});
    const params={hdr:this.target.texture, depth:this.target.depthTexture, haze:this.small.texture,
      pixel:new THREE.Vector2(),eye:cam.position,invProjection:cam.projectionMatrixInverse,
      eyeToWorld:cam.matrixWorld,field:null,sun:sunlight,zNear:cam.near,zFar:cam.far,
      fxaa:false,grade:false,useHaze:false,steps:0,bloom:false,ao:false,shock:new THREE.Vector4(0,0,0,0)};
    const uniforms=this.uniforms=Object.fromEntries(Object.entries(params).map(([k,value])=>[k,{value}]));
    const pass=fragmentShader=>new FullScreenQuad(new THREE.ShaderMaterial({
      vertexShader,fragmentShader,uniforms,depthTest:false,depthWrite:false,
    }));
    this.scatter=pass(scatter);
    this.finish=pass(finish);
    this.center=new THREE.Vector3();
    this.projected=new THREE.Vector3();
  }
  setMap(world, lamps) {
    this.uniforms.field.value?.dispose();
    this.uniforms.field.value=null;
    this.world=world;
    // the shafts of light and the colours belong to the forest: other maps have no lamps
    this.lamps=lamps;
    this.uniforms.grade.value=!!lamps;
  }
  resize(w,h){
    const u=this.uniforms;
    const shafts=this.lamps?opt.shafts:0;
    this.active=this.supported && !!(opt.aa || opt.ao || shafts || opt.bloom);
    const samples=opt.aa===2?4:0;
    if(this.target.samples!==samples) this.target.dispose();
    this.target.samples=samples;
    this.target.setSize(this.active?w:1,this.active?h:1);
    const k=shafts===2?3:4;
    this.small.setSize(Math.ceil(w/k),Math.ceil(h/k));
    u.pixel.value.set(1/w,1/h);
    u.bloom.value=!!opt.bloom;
    u.steps.value=[0,12,24][shafts];
    u.useHaze.value=!!(shafts||opt.bloom);
    u.fxaa.value=opt.aa===1;
    u.ao.value=!!opt.ao;
  }
  burst(e) {
    this.center.set(e.x,e.y,e.z);
    this.heat=.26;
  }
  render(r,scene,cam,dt) {
    const u=this.uniforms;
    u.zNear.value=cam.near;
    u.zFar.value=cam.far;
    if(this.active) r.setRenderTarget(this.target);
    r.clear();
    r.render(scene,cam);
    if(!this.active) return;
    if(u.useHaze.value){
      if(this.lamps&&opt.shafts&&!u.field.value) u.field.value=volume(this.world,this.lamps);
      r.setRenderTarget(this.small);
      this.scatter.render(r);
    }
    this.heat=Math.max(0,(this.heat||0)-dt);
    const shock=u.shock.value;
    shock.w=0;
    if(this.heat>0) {
      const p=this.projected.copy(this.center).project(cam);
      if(Math.abs(p.z)<1) shock.set(.5+.5*p.x,.5+.5*p.y,(.26-this.heat)*1.6,this.heat*.16);
    }
    r.setRenderTarget(null);
    this.finish.render(r);
  }
}
