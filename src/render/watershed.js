import * as T from 'three';
import { turbulence } from './particles.js';

export function cascades(root,random,time){
  const shader=new T.ShaderMaterial({
    uniforms:{time,...T.UniformsUtils.clone(T.UniformsLib.fog)},transparent:true,side:T.DoubleSide,
    fog:true,depthWrite:false,forceSinglePass:true,
    vertexShader:`
      uniform float time;
      varying vec2 v;
      #include <fog_pars_vertex>
      void main(){
        v=uv;
        vec3 p=position;
        p.x+=.052*sin(time*.78+position.y*1.6);
        vec4 mvPosition=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      varying vec2 v;
      uniform float time;
      #include <fog_pars_fragment>
      ${turbulence}
      void main(){
        float drop=sqrt(1.02-v.y);
        float thread=eddies(vec3(v.x*16.,drop*4.-time*1.45,.23));
        float jet=noise3(vec3(v.x*55.,drop*9.-time*3.6,.7));
        float density=smoothstep(.22,.62,thread*.74+jet*.26);
        density*=smoothstep(0.,.23,v.y)*smoothstep(0.,.15,min(v.x,1.-v.x));
        vec3 c=mix(vec3(.184,.48,.56),vec3(1.29,1.48,1.69),thread*.69+jet*.42);
        gl_FragColor=vec4(c,density*.78);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  });
  const mist=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{time},
    vertexShader:`varying vec2 v;void main(){v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;uniform float time;
      ${turbulence}
      void main(){
        float n=eddies(vec3(v*3.8-vec2(time*.061,time*.097),.7));
        float fog=(1.-smoothstep(.05,.52,length(v-.5)+.19*(n-.5)))*(.06+.16*n);
        gl_FragColor=vec4(.62,.85,.98,fog);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  function spray(x,y,z,w,h,angle=0) {
    const m=new T.Mesh(new T.PlaneGeometry(w,h),mist);
    m.rotation.y=angle;
    m.position.set(x,y,z);
    m.renderOrder=-5;
    root.add(m);
  }
  function fall(x,y,z,w,h,angle=0,depth=w) {
    const geo=new T.PlaneGeometry(w,h,6,24),p=geo.attributes.position;
    for(let i=0;i<p.count;i++){
      const k=Math.max(0,.5-p.getY(i)/h);
      const dz=depth*(.62*Math.sqrt(k)+.34*k+.13*Math.cos(p.getX(i)*8.));
      p.setXYZ(i,p.getX(i)*(.8+.34*k),p.getY(i),dz);
    }
    const m=new T.Mesh(geo,shader);
    m.rotation.y=angle;
    m.position.set(x,y-h*.5,z);
    m.renderOrder=-6;
    root.add(m);
    for(let i=0;i<3;i++)spray(x+w*(random()-.5)*2,y-h+h*(.07+.22*random()),z+depth*1.21,6*w,h*.41,angle);
  }
  return {fall,spray};
}
