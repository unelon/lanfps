// Udpost 07. All positions are in metres, with Y up. The generator uses a
// separate seed so that building a forest never advances a simulation RNG.
import * as T from 'three';
import { borders } from './terminal.js';
import { biomes } from './biomes.js';
import { flora } from './flora.js';
import { cascades } from './watershed.js';

const tau=Math.PI*2;
const vector=p=>new T.Vector3(...p);
export function forest(root,map,sets) {
  let seed=17198;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  const range=(a,b)=>a+(b-a)*rand();
  const clock={value:0};

  function material(name,color,roughness,strength) {
    const [map,normalMap,packed]=sets[name];
    return new T.MeshStandardMaterial({map,color,roughness,metalness:.035,roughnessMap:packed,
      vertexColors:true,normalMap,normalScale:new T.Vector2(strength,strength),aoMap:packed});
  }
  const bark=material('bark_brown_02',0xd1a379,.77,1.18);
  const rock=material('rock_face_03',0x879697,.78,1.12);
  // Retain ridges in shadow, with pale lichen along the grain.
  bark.onBeforeCompile=s=>{
    s.uniforms.scree={value:sets.mossy_rock[0]};
    s.fragmentShader='uniform sampler2D scree;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 patchColor=texture2D(scree,vMapUv*vec2(.72,.31)).rgb;
      float moss=smoothstep(.22,.485,patchColor.g);
      diffuseColor.rgb=mix(diffuseColor.rgb,patchColor*vec3(.75,1.,.51),moss*.71);
      totalEmissiveRadiance+=diffuseColor.rgb*vec3(.22,.188,.107);
    `);
  };
  const vine=new T.MeshStandardMaterial({color:0x445125,roughness:.79,vertexColors:true});
  // Static organic surfaces share indexed buffers within each region.
  const surfaces=new Map();
  function batch(mat,shade=true) {
    const key=mat.id+'-'+shade;
    if(!surfaces.has(key)) surfaces.set(key,{mat,shade,p:[],c:[],uv:[],idx:[]});
    return surfaces.get(key);
  }
  function finish(){
    for(const {mat,shade,p,c,uv,idx} of surfaces.values()) {
      if(!p.length)continue;
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
      geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      geo.setAttribute('color',new T.Float32BufferAttribute(c,3));
      geo.setIndex(idx);geo.computeVertexNormals();geo.computeBoundingSphere();
      const mesh=new T.Mesh(geo,mat);
      mesh.name='Forest / '+(mat===bark?'Heartwood':mat===rock?'Basalt':'Lianas');
      mesh.receiveShadow=mesh.castShadow=shade;
      root.add(mesh);
    }
    surfaces.clear();
  }
  // Parallel transport keeps the grain flowing around bends. Smaller
  // helical strands are swept over the same curve as the parent root.
  function rootWood(points,w0,w1,ribs=0,mat=bark,shade=true) {
    const curve=new T.CatmullRomCurve3(points.map(vector)),len=curve.getLength();
    const N=Math.max(shade?6:3,Math.ceil(len/(w0>.75?.53:1.04)));
    const shape=curve.computeFrenetFrames(N,false),centers=curve.getSpacedPoints(N);
    const offset=rand()*tau;
    for(let n=0;n<=ribs;n++){
      const group=batch(mat,shade);
      const K=n?7:w0>1?20:w0>.23?9:4,phi=offset+tau*n/(ribs||1);
      const u=Math.max(1,Math.round(w0*2.7));
      for(let i=0;i<=N;i++) {
        const f=i/N, z=f*len, p=centers[i],a=shape.normals[i],b=shape.binormals[i];
        const radius=(w0*(1-f)+w1*f)*(1+.09*Math.sin(z*.94+offset)+.06*Math.sin(z*1.76));
        const angle=phi+.28*Math.sin(f*5+offset)+.7*f;
        const x=n?radius*.917*Math.cos(angle):0,y=n?radius*.917*Math.sin(angle):0;
        for(let j=0;j<=K;j++){
          const t=j/K*tau;
          const rad=radius*(n?.135+.056*Math.sin(z*.48+phi):1+.07*Math.sin(t*7+z*.37)+.067*Math.cos(t*4+offset+z*.3));
          const v=p.clone().addScaledVector(a,x+rad*Math.cos(t)).addScaledVector(b,y+rad*Math.sin(t));
          const top=(v.y-p.y)/radius;
          const light=1.29+.14*top+.16*Math.cos(t*4);
          group.p.push(v.x,v.y,v.z);
          group.c.push(light,light*(top>.56?1.39:1),light*(top>.56?.58:1));
          group.uv.push(j/K*(n?1:u),z/(n?1.57:2.4));
          if(i&&j) {
            const k=group.p.length/3-1;
            group.idx.push(k-K-2,k-K-1,k,k-K-2,k,k-1);
          }
        }
      }
    }
  }
  // Eroded volcanic columns. Each ridge follows the full height of the
  // formation. The final rings fold inward to make a moss-covered summit.
  function cliff(x,y,z,rx,h,rz,floating=false,near=false) {
    const K=near?24:17, seed=rand()*17, N=near?14:10;
    const ridges=Array.from({length:K},()=>range(.76,1.18));
    const top=Array.from({length:K},()=>range(-.054,.054));
    const batchRock=batch(rock,near);
    const first=batchRock.p.length/3;
    for(let i=0;i<=N;i++){
      const f=i/N,slope=floating?Math.pow(f,.68)*1.25:1.17-.37*f;
      for(let j=0;j<=K;j++){
        const a=j/K*tau,k=j%K;
        const r=(i===N?.002:i===0&&near&&!floating?.39:slope)*ridges[k]*(1+.057*Math.cos(21*f+a*4+seed)+.063*Math.sin(13*f+seed));
        const px=x+rx*(Math.cos(a)*r+.091*Math.sin(5*f+seed));
        const pz=z+rz*(Math.sin(a)*r+.042*Math.cos(4*f+seed));
        const py=y+h*(Math.min(1,f*1.066)+top[k]*f+(i===N?.01:0));
        batchRock.p.push(px,py,pz);
        const value=(.52+ridges[k]*.3)*range(.69,1.16);
        const green=(i>N-2 || (i>N-4 && ridges[k]<.92));
        batchRock.c.push(value*(green?.41:.87),value*(green?.87:1),value*(green?.19:1.07));
        batchRock.uv.push(j/K*Math.ceil(rx*1.18),f*h*.17);
        if(!i && j>1 && j<K) batchRock.idx.push(first,first+j-1,first+j);
        if(i&&j){
          const q=batchRock.p.length/3-1;
          batchRock.idx.push(q-K-2,q,q-K-1,q-K-2,q-1,q);
        }
      }
    }
  }
  const garden=flora(root,rand,clock);
  const {crown,fern,spray,leaf,lily,canopy}=garden;
  const water=cascades(root,rand,clock);
  function drape(x,y,z,drop,leaves=true) {
    const dx=range(-.24,.24),dz=range(-.21,.21),r=range(.024,.065);
    const end=[x+dx,y-drop,z+dz];
    rootWood([[x,y+.04,z],[x-dx*.4,y-drop*.34,z+dz*.4],end],r,.008,0,vine,false);
    if(leaves)for(let t=0;t<1;t+=.183/drop) {
      const len=range(.25,.55)*(1-t*.54);
      leaf(x+dx*t*t,y-t*drop,z+dz*t,len,t*31+dz*4,range(1.63,2.52));
    }
  }
  function curtains(x,y,z,span,drop) {
    for(let i=0;i<span*1.4;i++){
      const k=rand();
      drape(x+(k-.5)*span,y+Math.sin(k*3.1)*.52,z+range(-.42,.42),range(.24,drop),i%4!==1);
    }
  }
  function tree(x,y,z,h,w,near=false) {
    const p=[x+w*.37,y+h*.63,z+w*.33];
    rootWood([[x,y,z],[x-w*.25,y+h*.34,z],p,[x,y+h,z]],w*.16,w*.021,near?4:0,bark,near);
    for(let i=0;i<6;i++) {
      const a=i/6*tau+rand()*.6,dx=Math.sin(a)*w,dz=Math.cos(a)*w;
      const head=[x+dx*.74,y+h*range(.86,1.14),z+dz*.74];
      rootWood([p,[x+dx*.43,y+h*.82,z+dz*.43],head],w*.082,.075,0,bark,near);
      crown(...head,w*range(.42,.71),near);
    }
    crown(x,y+h*1.1,z,w*.64,near);
  }
  // North ridge framed by the opening into Link A.
  for(const [x,z,r,h] of [[-21,-16,11,43],[2,-41,12,31],[16,-56,9,47],[27,-51,9,31],
    [39,-50,13,39],[49,-53,7,48],[58,-49,7,36],[72,-61,14,55],[85,-38,12,29]]){
    cliff(x,-4,z,r,h,r*.87);
    for(let j=0;j<6;j++){
      const a=j*2.4;
      cliff(x+Math.cos(a)*r*.85,-5,z+r*.74*Math.sin(a),r*.48,h*range(.52,.98),r*.54);
      crown(x+Math.cos(a)*r*.48,h-6,z+Math.sin(a)*r*.52,r*.61);
    }
    tree(x,h-5,z,range(4,8),r*.53);
  }
  for(const [x,z,w,y] of [[21,-26,5,39],[69,-39,8,50],[-27,20,7,34]]) {
    cliff(x,y,z,w,w*1.42,w*.83,true);
    crown(x,y+w*1.42,z,w);
    tree(x,y+w*1.38,z,w*.9,w*.56);
  }
  finish();
  // A – Rødderne. The trunk and buttresses are outside the west boundary.
  // Above the roofs a continuous arch connects the two sides of the yard.
  tree(3.2,0,20,24,10.4,true);
  tree(39.8,0,22,21,8.5,true);
  tree(12,0,-3,20,8.6);
  rootWood([[4,-1,22],[5.3,5.7,20],[9,9.6,20],[15,12.7,19],[20,15.2,18],[26,14.8,18],[32,13.2,19],[37,12.4,22],[42.44,13.23,25.07]],
    2.56,1.21,11);
  rootWood([[5.1,1,25],[6.9,6.2,24],[9.1,8.4,22],[11,10.4,19],[14,11.7,17],[17.6,14.2,18.36],[19.9,15.2,18.1]],
    1.22,.37,4);
  rootWood([[3,4,27],[6.4,7.8,27],[9.6,10.8,26],[13,13.3,24],[17,14.6,22],[19.4,15.6,18]],1.54,.35,5);
  rootWood([[42.44,13.23,25],[40.6,12.3,24.3],[36.3,10.8,23.1],[34.8,8.4,22.9]],
    1.06,.38,4);
  rootWood([[39,12.6,23.9],[38.1,14.6,22.8],[36.8,18,24],[36.2,21.5,26]],.77,.16,2);
  for(let i=0;i<9;i++){
    const t=i/8;
    const x=8+25*t,y=9.6+4.82*Math.sin(t*2.52)+t,z=18.8+1.6*Math.cos(4*t);
    crown(x,y+2.35,z,range(2.2,4.2),true);
    fern(x,y+.41,z+1.98,range(.82,1.64));
    curtains(x,y-1.11,z+1.54,3.54,range(2.35,5.25));
  }
  for(let i=0;i<11;i++) {
    const x=range(15,35),z=range(-26,-6);
    tree(x,-2,z,range(11,19),range(3,6));
  }
  cliff(58,-1,-38,10.5,36,9.1);
  cliff(69,-2,-41,6.4,41,7.9);
  cliff(52,-1,-33,6.2,27,6.1);
  cliff(64,-3,-35,7,30,6);
  for(let i=0;i<13;i++)crown(57+range(-6,6),34,-36+range(-4,6),range(2,4));
  for(let i=0;i<12;i++)crown(60+range(-9,12),11,-28+range(-6,5),range(3,5));
  water.fall(58.5,33.9,-28,3.65,32,-.5);
  water.fall(60.2,32.7,-28,1.9,30,-.51);
  water.fall(44.6,34,-38,2.8,32);
  water.fall(44.2,32,-37,1.28,27);
  water.fall(26,23,-35,1.41,23);
  water.spray(56,15,-22,27,9,-.51);
  water.spray(61,14,-24,24,7,-.51);
  for(let i=0;i<9;i++)drape(35.2+rand(),11.98,22+rand(),range(2,4.8));
  finish();
  // Curbs, margins and roof gardens. The map grid owns all route widths.
  borders(map,(x,z,nx,nz,width)=>{
    if(x>37 || z>41) return;
    const theta=Math.atan2(nx,nz);
    const place=(u,h,d)=>[x+u*nz+nx*d,h,z-u*nx+nz*d];
    for(let i=0;i<width*.94;i++){
      const u=range(-.48,.48)*width;
      const pos=place(u,6.12,range(-.24,.22));
      fern(...pos,range(.55,1.32));
      if(rand()<.52)drape(...place(u,6.17,.23),range(.64,3.98));
      if(rand()<.095)lily(...pos,range(.36,.88),theta);
      const base=place(u,.03,.075);
      fern(...base,range(.12,.27));
      if(rand()<.27)spray(...base,range(.13,.41),theta);
    }
    for(let j=0;j<width*1.48;j++){
      const p=place(range(-.5,.5)*width,.024,range(.18,2.86));
      leaf(...p,range(.055,.19),rand()*tau,1.54,true);
    }
  });
  for(const [x,y,z,scale] of [[8.08,.015,31,.91],[8.07,.02,35.6,1.21],[8.02,.04,24,.81],
    [8.14,1.21,17,.83],[10.5,1.21,14.16,.54],[34,.01,14.12,.91],[35.8,.02,29.3,.77],
    [11,5.93,14.17,1.06],[14,6.1,14.12,.84],[8.08,6.1,27.5,1.31]]){
    fern(x,y,z,scale);
    lily(x,y,z,scale*.76,range(.4,2));
    spray(x,y,z,scale,rand()*tau);
  }
  // Gardens on the upper sills follow the generated roof lines.
  for(const sill of root.userData.sills) {
    if(sill.x>37 || sill.z>41)continue;
    const {x,z,y,nx,nz,w}=sill;
    for(let i=0;i<w*1.72;i++) {
      const along=range(-.49,.49)*w;
      const X=x+along*nz,Z=z-along*nx;
      fern(X,y+.03,Z,range(.41,1.09));
      if(rand()<.52)drape(X+.22*nx,y+.04,Z+.22*nz,range(.62,2.77));
    }
  }
  for(const z of [34.1,33.6,32.9,31.8,30.4,26.4,21.9]){
    fern(8,.01,z,1.3);
    fern(8.13,.14,z+.27,.83);
    spray(8.15,.06,z,1.14,.86);
    lily(8.24,.035,z,1.09,1.1);
  }
  for(let j=0;j<32;j++){
    const pos=[8.19,range(.015,.36),range(32.83,34.61)];
    leaf(...pos,range(.74,1.57),range(.81,2.1),range(.19,.62));
    if(j%6===0)spray(...pos,1.25,1.56);
  }
  for(let j=0;j<1250;j++){
    const x=range(8,36),z=range(14,38);
    if(rand()>.36 && Math.sin(x*.87+z*.55)<.32)continue;
    leaf(x,.025,z,range(.06,.22),rand()*tau,1.54,true);
  }
  finish();
  biomes({root,map,tree,cliff,rootWood,finish,water,rock,rand,range,curtains,drape,garden});
  garden.finish();
  return {dispose:garden.dispose,update(time,cam){
    clock.value=time;
    garden.update(cam);
  }};
}
