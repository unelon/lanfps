// Udpost 07: the look of the research station in the rainforest.
import * as THREE from 'three';
import { sites } from '../sim/map.js';
import { forest } from './rainforest.js';
import { terminal } from './terminal.js';
import { atlas } from './atlas.js';
import { rainPools } from './wet.js';
import { opt } from '../settings.js';
import { posters } from './posters.js';

// metres per repeat, tint, roughness multiplier and metalness
const surfaces = {
  floor: ['asphalt_02',3,0x939fa9,.65,0],
  floor2: ['asphalt_02',3,0xbab9b2,.76,0],
  wall: ['concrete_wall_004',3.3,0xcacdd0,.89,0],
  block: ['rusty_metal_sheet',2,0x849cad,.75,.68],
  stairs: ['rusty_metal_sheet',2,0xc5c9cc,.87,.62],
  crate: ['wooden_planks',2,0xf3b573,.88,.03],
};
function boxes(list, TILE, islands) {
  const uv1=[];
  let tile, side;
  const pos = [],
    nor = [],
    uv = [],
    idx = [];
  const face = (n, pts, u, v) => {
    const i = pos.length / 3;
    const [s,t,r,b] = tile[side++].uv;
    const minU=Math.min(...pts.map(p=>p[u])), minV=Math.min(...pts.map(p=>p[v]));
    for (const p of pts) {
      uv1.push(p[u]===minU?s:r,p[v]===minV?t:b);
      pos.push(...p);
      nor.push(...n);
      uv.push(p[u] / TILE, p[v] / TILE);
    }
    idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  for (const entry of list) {
    const {x0,y0,z0,x1,y1,z1}=entry;
    tile=islands.get(entry);
    side=0;
    face(
      [0, 1, 0],
      [
        [x0, y1, z1],
        [x1, y1, z1],
        [x1, y1, z0],
        [x0, y1, z0],
      ],
      0,
      2,
    );
    face(
      [0, -1, 0],
      [
        [x0, y0, z0],
        [x1, y0, z0],
        [x1, y0, z1],
        [x0, y0, z1],
      ],
      0,
      2,
    );
    face(
      [1, 0, 0],
      [
        [x1, y0, z1],
        [x1, y0, z0],
        [x1, y1, z0],
        [x1, y1, z1],
      ],
      2,
      1,
    );
    face(
      [-1, 0, 0],
      [
        [x0, y0, z0],
        [x0, y0, z1],
        [x0, y1, z1],
        [x0, y1, z0],
      ],
      2,
      1,
    );
    face(
      [0, 0, 1],
      [
        [x0, y0, z1],
        [x1, y0, z1],
        [x1, y1, z1],
        [x0, y1, z1],
      ],
      0,
      1,
    );
    face(
      [0, 0, -1],
      [
        [x1, y0, z0],
        [x0, y0, z0],
        [x0, y1, z0],
        [x1, y1, z0],
      ],
      0,
      1,
    );
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('uv1',new THREE.Float32BufferAttribute(uv1,2));
  g.setIndex(idx);
  return g;
}
function surface(kind, maps, lightMap, light, lichen) {
  const [, ,color, roughness, metalness] = surfaces[kind];
  const [map,normalMap,packed]=maps;
  const m=new THREE.MeshStandardMaterial({color,map,normalMap,normalScale:new THREE.Vector2(.74,.74),
    roughness,metalness,roughnessMap:packed,aoMap:packed,lightMap});
  m.onBeforeCompile = shader => {
    shader.uniforms.bounce = light;
    shader.uniforms.lichen = {value:lichen};
    shader.vertexShader = 'varying vec3 pier; varying float upness;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n pier=position; upness=abs(normal.y);');
    shader.fragmentShader = 'varying vec3 pier; varying float upness; uniform float bounce; uniform sampler2D lichen;\n' + shader.fragmentShader
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        vec4 irradianceAtlas = texture2D(lightMap,vLightMapUv);
        vec3 macroTint = texture2D(map, vMapUv.yx*.323 + .19).rgb;
        float grime = 1. - smoothstep(.0,.93,max(0.,pier.y)+macroTint.r*.22);
        diffuseColor.rgb *= clamp(.8+macroTint*.65,.79,1.22);
        diffuseColor.rgb *= 1.-grime*.36*(1.-upness*.38);
        vec3 moss=texture2D(lichen, vMapUv*1.25).rgb;
        float damp=texture2D(lichen,vec2(pier.x+1.1*pier.z,pier.y*.22)*.197).g;
        float runoff=smoothstep(.115,.30,damp+.084*grime);
        diffuseColor.rgb*=1.-runoff*.37*(1.-upness);
        diffuseColor.rgb=mix(diffuseColor.rgb,moss*vec3(.69,.94,.46),
          (1.-upness)*smoothstep(.33,.51,damp+grime*.15+moss.g*.42)*.65);
      `)
      .replace('#include <lights_fragment_maps>',THREE.ShaderChunk.lights_fragment_maps.replace(
        'lightMapTexel.rgb * lightMapIntensity','irradianceAtlas.rgb * irradianceAtlas.rgb * 4.0 * bounce'))
      .replace('#include <opaque_fragment>',`
        outgoingLight *= .42 + .58*irradianceAtlas.a;
        #include <opaque_fragment>
      `);
  };
  return m;
}

// Screen-printed shutter graphics, lit signs at the two exits. Keep the
// masking in texture space so wear stays in place as the player moves.
function expedition(text) {
  const panel=text.startsWith('route'), warm=text==='landing'||text.startsWith('routeA');
  const canvas=document.createElement('canvas');
  canvas.width=1024;
  canvas.height=panel?256:512;
  const c=canvas.getContext('2d');
  const paint=warm?'#ff8b38':'#4de3d5', white='#f9efd6';
  function type(str,x,y,size,width,color=white) {
    c.font=panel||size<60?'bold '+size+'px Arial, sans-serif':'normal '+size+'px Impact, Arial Black, sans-serif';
    c.fillStyle=color;
    c.fillText(str,x,y,width);
  }
  if(panel) {
    c.fillStyle='#13222b';
    c.fillRect(0,0,1024,256);
    c.fillStyle=paint;
    c.fillRect(0,0,220,256);
    type(warm?'A':'B',46,204,205,136,'#14202d');
    type(warm?'RØDDERNE':'GROTTEN',259,175,131,480);
    c.save();
    c.translate(879,128);
    c.scale(warm!==text.endsWith('North')?-1:1,1);
    c.strokeStyle=paint;
    c.lineWidth=28;
    c.beginPath();
    c.moveTo(-92,0);c.lineTo(73,0);
    c.moveTo(6,-71);c.lineTo(79,0);c.lineTo(6,71);
    c.stroke();
    c.restore();
  } else {
    // Landing shuttle / research leaf surrounded by broken orbital arcs.
    c.strokeStyle=paint;
    c.lineWidth=19;
    for(let i=0;i<3;i++){
      const a=i*Math.PI*2/3-.4;
      c.beginPath();c.arc(221,251,181,a,a+1.91);c.stroke();
    }
    c.fillStyle=white;
    if(warm) {
      c.beginPath(); c.moveTo(221,104);c.lineTo(352,324);
      c.lineTo(221,265);c.lineTo(90,324);c.closePath();c.fill();
      c.fillStyle=paint;
      for(let j=0;j<3;j++)c.fillRect(181+j*32,309,15,j===1?73:44);
    } else {
      c.save();c.translate(221,252);
      for(let j=0;j<6;j++){
        c.rotate(Math.PI/3);
        c.beginPath();c.moveTo(0,-18);
        c.quadraticCurveTo(-67,-71,0,-148);c.quadraticCurveTo(69,-71,0,-18);c.fill();
      }
      c.restore();
    }
    type('U D P O S T    /    0 7',471,130,48,497,paint);
    type(warm?'LANDING':'STATION',463,319,197,517);
    type(warm?'SOUTH   /   FLIGHT  DECK':'NORTH   /   FIELD  LAB',474,398,49,496);
    c.globalCompositeOperation='destination-out';
    // Match the horizontal seams of the physical roller door.
    for(let k=0;k<12;k++)c.fillRect(0,8+k*.171*256,1024,5);
    for(let i=0;i<11100;i++)c.fillRect(Math.random()*1024,Math.random()*512,Math.random()*7,Math.random()*3);
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  if(panel)return new THREE.MeshBasicMaterial({map});
  return new THREE.MeshStandardMaterial({map,transparent:true,opacity:.88,depthWrite:false,roughness:.71,
    emissiveMap:map,emissive:0xffffff,emissiveIntensity:.23});
}
function stencil(text, floor) {
  if(text==='landing'||text==='station'||text.startsWith('route'))return expedition(text);
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const c=canvas.getContext('2d');
  const hue=text==='A'?'#ff6026':text==='B'?'#23dbff':'#ffb139';
  c.fillStyle=hue;
  if(floor) {
    c.strokeStyle=hue;
    c.lineWidth=7;
    c.setLineDash([58,6]);
    c.strokeRect(7,7,498,498);
    c.setLineDash([]);
    c.lineWidth=3;
    c.beginPath(); c.arc(256,256,108,0,Math.PI*2); c.stroke();
  } else {
    c.fillRect(23,39,14,422);
    for(let i=0;i<9;i++) c.fillRect(60+i*49,43,38,10);
    c.textAlign='center';
    c.font='800 33px Arial';
    c.fillText('U D P O S T    /    0 7',270,452);
  }
  c.fillStyle=floor?hue:'#ffefd4';
  c.textAlign='center';
  c.font=floor?'900 163px Arial':'900 372px Impact, Arial Black, sans-serif';
  c.fillText(text,265,floor?312:382,417);
  c.globalCompositeOperation='destination-out';
  for(let i=0;i<4300;i++) c.fillRect(Math.random()*512,Math.random()*512,Math.random()*6,Math.random()*2);
  const t=new THREE.CanvasTexture(canvas);
  t.colorSpace=THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({map:t,transparent:true,opacity:floor?.88:.93,depthWrite:false,roughness:.65});
}

export function buildStation(world, scene) {
  const root = new THREE.Group(), by={}, maps={}, decals={};
  const all=world.map.boxes.filter(b=>b.v);
  const islands=atlas(all);
  const loader=new THREE.TextureLoader().setPath('./harbor/');
  const lightMap=loader.load('light.png');
  lightMap.channel=1;
  lightMap.generateMipmaps=false;
  lightMap.minFilter=THREE.LinearFilter;
  const textures=[], light={value:1};
  let disposed=false;
  const levels=new WeakMap();
  function filter(tex) {
    if(!tex.image || disposed) return;
    if(!levels.has(tex)) levels.set(tex,[null,null,tex.image]);
    const sizes=levels.get(tex);
    if(!sizes[opt.textures]) {
      const c=document.createElement('canvas');
      c.width=c.height=256<<opt.textures;
      c.getContext('2d').drawImage(sizes[2],0,0,c.width,c.height);
      sizes[opt.textures]=c;
    }
    if(tex.image!==sizes[opt.textures] || tex.anisotropy!==opt.aniso) {
      tex.dispose();
      tex.image=sizes[opt.textures];
      tex.anisotropy=opt.aniso;
      tex.needsUpdate=true;
    }
  }
  for(const b of all) (by[b.m] ||= []).push(b);
  function surfaceMaps(id) {
    return maps[id] ||= ['diff','nor_gl','arm'].map(channel=>{
      const t=loader.load(id+'_'+channel+'_1k.jpg',filter);
      t.wrapS=t.wrapT=THREE.RepeatWrapping;
      if(channel==='diff') t.colorSpace=THREE.SRGBColorSpace;
      textures.push(t);
      return t;
    });
  }
  for(const kind in by) {
    const [id,size]=surfaces[kind];
    const m=surface(kind,surfaceMaps(id),lightMap,light,surfaceMaps('mossy_rock')[0]);
    const mesh=new THREE.Mesh(boxes(by[kind],size,islands),m);
    mesh.name=kind;
    mesh.receiveShadow=true;
    mesh.castShadow=!kind.startsWith('floor');
    root.add(mesh);
  }
  function stamp(k,x,y,z,yaw,w,h,floor=false) {
    const m=decals[k+floor] ||= stencil(k,floor);
    const o=new THREE.Mesh(new THREE.PlaneGeometry(w,h),m);
    o.position.set(x,y,z);
    if(floor) o.rotation.x=-Math.PI/2;
    else o.rotation.y=yaw;
    root.add(o);
  }
  for(const [k,s] of Object.entries(sites)) stamp(k,s.center[0],.016,s.center[1],0,s.x1-s.x0,s.z1-s.z0,true);
  const lamps=terminal(world.map,root,stamp,maps.rusty_metal_sheet[0]);
  const faces=posters(world.map,root);
  surfaceMaps('bark_brown_02');
  surfaceMaps('rock_face_03');
  const plants=forest(root,world.map,maps);
  const water=rainPools(maps.asphalt_02[1],maps.asphalt_02[2]);
  // Grass and curb fittings are below one pixel in most of the reflection.
  // Leave gameplay meshes and all smoke in both camera passes.
  const fine=root.children.filter(m=>m.userData.small || m.name==='Terminal trim');
  const visible=new Uint8Array(fine.length);
  const reflect=water.onBeforeRender;
  water.onBeforeRender=function(...args) {
    for(let i=0;i<fine.length;i++){
      visible[i]=+fine[i].visible;
      fine[i].visible=false;
    }
    try{reflect.apply(this,args);}
    finally{for(let i=0;i<fine.length;i++)fine[i].visible=!!visible[i];}
  };
  root.add(water);
  scene.add(root);
  root.updateMatrixWorld(true);
  root.traverse(o=>{o.matrixAutoUpdate=false;});
  let elapsed=0;
  const details=root.children.filter(m=>m.name==='Terminal trim');
  function configure() {
    textures.forEach(filter);
    light.value=[3,3.05,3.3][opt.lighting];
    const enabled=opt.scenery>0;
    for(const mesh of details) mesh.visible=enabled;
    for(const d of Object.values(decals)) d.map.anisotropy=opt.aniso;
    const width=[1,384,640,1024][opt.reflections];
    water.getRenderTarget().setSize(width,Math.max(1,Math.round(width*9/16)));
  }
  configure();
  return { configure, lamps, water, lens: 58,
    // The camera behind the menu frames the waterfall through the gap under the root.
    drift(cam,clock) {
      const a=clock*.115;
      cam.position.set(10.47+Math.sin(a)*.78,1.39+.15*Math.sin(a*.7),35.6+.6*Math.cos(a));
      cam.lookAt(21.72,5.85,15.18+.92*Math.sin(a));
    },
    frame(dt,cam,enabled) {
      elapsed+=dt;
      plants.update(elapsed,cam);
      if(opt.scenery) {
        const range=opt.scenery===1?10:24;
        for(const mesh of details) {
          const bounds=mesh.boundingSphere;
          mesh.visible=bounds.center.distanceToSquared(cam.position)<(range+bounds.radius)**2;
        }
      }
      water.material.uniforms.t.value=elapsed;
      water.visible=enabled && !!opt.reflections && cam.position.y>.03 && cam.rotation.x<THREE.MathUtils.degToRad(cam.fov*.5);
    },
    dispose() {
      disposed=true;
      plants.dispose();
      scene.remove(root);
      water.dispose();
      const materials=new Set(),geometries=new Set();
      root.traverse(o=>{
        if(o.geometry)geometries.add(o.geometry);
        if(o.isInstancedMesh) o.dispose();
        if(o.material && o!==water)materials.add(o.material);
      });
      for(const item of [...materials,...geometries])item.dispose();
      for(const tex of [...textures,lightMap,...Object.values(decals).map(m=>m.map),...faces.map(m=>m.map)]) tex.dispose();
    },
  };
}
