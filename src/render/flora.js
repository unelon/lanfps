import * as T from 'three';
import { opt } from '../settings.js';

// Build branch silhouettes once. Cards are clustered in overlapping layers
// in the crowns. The fronds and flowers nearest the player are solid meshes.
function branchMap(rand){
  const c=document.createElement('canvas');
  c.width=c.height=512;
  const g=c.getContext('2d');
  for(let i=0;i<38;i++){
    const a=rand()*6.28,rad=100+rand()*125,X=256+Math.cos(a)*rad,Y=256+Math.sin(a)*rad;
    g.strokeStyle='#514c2a';g.lineWidth=2;
    g.beginPath();g.moveTo(256,256);g.lineTo(X,Y);g.stroke();
    for(let j=0;j<52;j++){
      const k=rand()*.65+.35;
      const light=(.54+k*.36)*(.52+rand()*.48);
      g.fillStyle='rgb('+[232,255,190].map(n=>Math.floor(n*light)).join(',')+')';
      g.beginPath();
      g.ellipse(256+(X-256)*k+rand()*64-32,256+(Y-256)*k+rand()*64-32,
        rand()*11+6,3+rand()*6,a+rand()*3-1.5,0,Math.PI*2);
      g.fill();
    }
  }
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  return map;
}
function sheet(W,H,vertex) {
  const pos=[],uv=[],tri=[],colors=[];
  for(let j=0;j<=H;j++)for(let i=0;i<=W;i++){
    const u=i/W,t=j/H, [x,y,z,shade=1]=vertex(2*u-1,t);
    pos.push(x,y,z);uv.push(u,t);colors.push(shade,shade,shade);
    const k=j*(W+1)+i;
    if(i&&j)tri.push(k-W-2,k-W-1,k,k-W-2,k,k-1);
  }
  const result=new T.BufferGeometry();
  result.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  result.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  result.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  result.setIndex(tri);result.computeVertexNormals();
  return result;
}
function frond(){
  // Pairs of serrated pinnae and one central rachis, in one instance.
  const p=[],uv=[],indices=[];
  function tip(x,y,z){p.push(x,y,z);uv.push(.5+x,y);}
  for(let i=0;i<13;i++){
    const f=i/13,h=.07+.89*f,d=.37*h*h;
    for(const s of [-1,1]){
      const k=p.length/3, width=.19*Math.sin(Math.PI*(.17+.8*f))**.61;
      tip(0,h,d);tip(width*s*.65,h+.006,d+.032);
      tip(width*s,h+.093,d+.077);tip(width*s*.46,h+.062,d+.017);tip(0,h+.016,d+.004);
      indices.push(k,k+1,k+3,k+1,k+2,k+3,k,k+3,k+4);
    }
    const k=p.length/3;
    tip(-.01,h-.08,d-.054*h);tip(.01,h-.08,d-.054*h);tip(.006,h+.012,d);tip(-.006,h+.012,d);
    indices.push(k,k+1,k+2,k,k+2,k+3);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);geo.computeVertexNormals();
  return geo;
}
function livingMaterial(kind,clock,rand) {
  const bloom=kind==='calyx', crown=kind==='bough',fan=kind==='leaf';
  const m=new T.MeshStandardMaterial({roughness:bloom?.256:crown?.85:.46,metalness:bloom?.11:.01,
    side:T.DoubleSide, vertexColors:kind!=='fern',map:crown?branchMap(rand):null,
    alphaTest:crown?.39:0,transparent:bloom,opacity:bloom?.89:1,depthWrite:!bloom});
  m.forceSinglePass=true;
  m.customProgramCacheKey=()=>kind;
  m.onBeforeCompile=s=>{
    s.uniforms.season=clock;
    s.vertexShader='uniform float season; varying vec2 vein; varying vec3 vWind;\n'+s.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vein=uv;
        vWind=instanceMatrix[3].xyz;
        float air=sin(vWind.x*.68+season*1.25+vWind.z*.56)+.4*sin(vWind.z+season*2.7+uv.y);
        transformed.x+=.023*air*uv.y*uv.y;
        transformed.z+=.012*air*uv.y;
      `);
    s.fragmentShader='varying vec2 vein; varying vec3 vWind;\n'+s.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        float edge=abs(vein.x*2.-1.);
        float height=vein.y;
        float rib=0.;
        ${fan?`
          float fiber=fract((height-edge*.21+edge*edge*.079)*16.);
          rib=(1.-smoothstep(.005,.032,edge))+.38*(1.-smoothstep(.04,.11,fiber));
          diffuseColor.rgb*=vec3(1.+rib,1.+rib*.73,1.+rib*.31)*(.81+.24*edge+.09*sin(fiber*6.28));
        `:''}
        ${bloom?`
          float line=abs(fract(vein.x*31.+.21*sin(height*7.+vein.x*9.))-.5);
          rib=.66*(1.-smoothstep(.014,.064,line))+.22*(1.-smoothstep(.09,.24,line));
          float edgeGlow=smoothstep(.954,1.,height);
          totalEmissiveRadiance+=vec3( .028,.76,.61)*(1.22*pow(1.-height,3.)+rib*.43)
             +vec3(.69,.35,.25)*edgeGlow;
          diffuseColor.a*=.76+.18*(1.-height)+.06*rib;
          float nodule=fract(sin(dot(floor(vein*vec2(71.,57.)),vec2(12.99,76.54)))*4731.);
          totalEmissiveRadiance+=smoothstep(.988,1.,nodule)*vec3(.5,1.3,1.);
        `:''}
      `)
      .replace('#include <opaque_fragment>',`
        #if NUM_DIR_LIGHTS > 0
          vec3 toSun=directionalLights[0].direction;
          float backlight=pow(max(0.,dot(-geometryViewDir,toSun)),3.)*.84;
          outgoingLight += diffuseColor.rgb*(vec3(.081,.128,.09)+
            vec3(1.27,1.,.38)*backlight*(.34+abs(dot(normal,toSun))));
        #endif
        #include <opaque_fragment>
      `);
  };
  return m;
}

export function flora(root,rand,clock){
  const tau=Math.PI*2, temp=new T.Object3D();
  const blade=(x,t)=>{
    const w=.265*Math.pow(Math.sin(Math.PI*Math.pow(t,.77)),.68);
    return [x*w,t,.38*t*t+.076*Math.abs(x)*w*4+.029*Math.sin(16*t+x)*x,.39+.72*t];
  };
  const leafGeo=sheet(4,7,blade);
  const petal=(x,t)=>{
    const a=x*1.38, r=.041+.66*t**1.85;
    return [Math.sin(a)*r,t*(1-.18*x*x+.033*Math.sin(a*14.)),(.56-Math.cos(a))*r+.21*t*t,.51+.49*t];
  };
  const petalGeo=sheet(26,6,petal);
  const simpler={leaf:sheet(2,3,blade),calyx:sheet(9,3,petal)};
  const geo={leaf:leafGeo,calyx:petalGeo,fern:frond(),
    bough:sheet(2,2,(x,t)=>[x*.5,t-.5,.22*x*x+.06*t,.29+t*.94])};
  const mats=Object.fromEntries(Object.keys(geo).map(k=>[k,livingMaterial(k,clock,rand)]));
  const groups=new Map(), meshed=[];
  function plant(kind,x,y,z,yaw,pitch,roll,sx,sy,color,layer=0){
    temp.rotation.set(pitch,yaw,roll,'YXZ');
    temp.position.set(x,y,z);temp.scale.set(sx,sy,sy);
    temp.updateMatrix();
    const tile=layer===2?'':Math.floor(x/17)+'-'+Math.floor(z/18);
    const key=kind+'_'+layer+'_'+tile;
    if(!groups.has(key))groups.set(key,{kind,layer,instances:[]});
    groups.get(key).instances.push([temp.matrix.clone(),new T.Color(color).multiplyScalar(.73+rand()*.48)]);
  }
  const pick=arr=>arr[Math.floor(rand()*arr.length)];
  const greens=[0x476621,0x597024,0x326541,0x508531,0x1b522e,0x20503d,0x73962d];
  function leaf(x,y,z,size,yaw,angle,dry=false) {
    plant('leaf',x,y,z,yaw,angle-(dry?.33:.03),dry?0:(rand()-.5)*.81,size*(.72+rand()*.51),size,
      dry?pick([0x84451c,0x855631,0x9d8b3a,0x63521e,0xd18d37]):pick(greens),dry?1:0);
  }
  function fern(x,y,z,size) {
    const n=size>.51?11:6;
    for(let j=0;j<n;j++){
      const a=j*2.396+z;
      const s=size*(.52+rand()*.59);
      if(j%4===0)plant('fern',x,y,z,a,.23+1.12*rand(),.32*rand(),s,s,pick(greens),1);
      else leaf(x,y,z,s,a,.27+rand()*1.34);
    }
  }
  function lily(x,y,z,s,yaw){
    for(let i=0;i<3;i++){
      const h=s*(.48+rand()*.78);
      const a=yaw+(i-1.5)*.93;
      plant('calyx',x,y,z,a,rand()*.58,(rand()-.5)*.63,h*.81,h,i%2?0x24584f:0x48447a);
    }
  }
  function spray(x,y,z,size,yaw) {
    for(let j=0;j<2;j++){
      const h=size*(.74+.45*rand()),angle=yaw+j*1.72;
      leaf(x,y,z,h,angle,.27);
      for(let i=0;i<11;i++){
        const s=(1-i*.061)*h*.29;
        plant('leaf',x+Math.sin(angle)*h*.24,y+h*(.37+.059*i),z+Math.cos(angle)*h*.24,
          angle+i*2.4,.63,0,s*.76,s,i>7?0xf27d39:0xc6342a,1);
      }
    }
  }
  function crown(x,y,z,s,near=false) {
    const count=near?32:14;
    for(let i=0;i<count;i++){
      const a=i*2.4,r=Math.sqrt(rand())*s,w=s*(.65+rand()*.69);
      plant('bough',x+Math.sin(a)*r,y+s*(.41+rand()*.28)-r*.49,z+Math.cos(a)*r,
        a,(rand()-.5)*2.87,rand()*2,w,w*.69,pick(greens),near?0:2);
    }
  }
  function finish() {
    for(const {kind,layer,instances} of groups.values()){
      const mesh=new T.InstancedMesh(geo[kind],mats[kind],instances.length);
      mesh.name='Flora / '+kind;
      mesh.castShadow=(kind==='bough'&&layer!==2)||kind==='leaf'&&layer===0;
      mesh.receiveShadow=layer!==2;
      if(layer===1 || kind==='fern') mesh.userData.small=true;
      if(kind==='calyx')mesh.renderOrder=1;
      instances.forEach(([transform,tint],i)=>{mesh.setMatrixAt(i,transform);mesh.setColorAt(i,tint);});
      mesh.computeBoundingSphere();
      root.add(mesh);meshed.push({mesh,layer,kind,count:mesh.count});
    }
    groups.clear();
  }
  function update(cam) {
    for(const {mesh,layer,kind,count} of meshed){
      if(layer===2||kind==='bough'){
        mesh.count=Math.ceil(count*[.48,.71,1][opt.scenery]);
        continue;
      }
      const b=mesh.boundingSphere;
      const distance=Math.max(0,b.center.distanceTo(cam.position)-b.radius);
      mesh.visible=distance<(layer===1?[4,11,18][opt.scenery]:[16,28,40][opt.scenery]);
      if(!mesh.visible)continue;
      // Conservative bounds are used for visibility. Use the actual tile
      // centre for LOD, so that neighbouring cells do not all stay at LOD 0.
      const close=b.center.distanceToSquared(cam.position)<[75,158,271][opt.scenery];
      if(simpler[kind])mesh.geometry=close?geo[kind]:simpler[kind];
      if(kind==='leaf')mesh.castShadow=close&&layer===0;
      mesh.count=Math.ceil(count*(layer===1?[.34,.66,1][opt.scenery]:close?1:[.46,.69,.86][opt.scenery]));
    }
  }
  return {finish,update,crown,leaf,fern,lily,spray,dispose(){
    mats.bough.map.dispose();
    for(const layout of Object.values({...geo,low:simpler.leaf,bud:simpler.calyx}))layout.dispose();
  }};
}
