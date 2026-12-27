import * as THREE from 'three';

const ivory = 0xf1dfbf, beam = 0x293d49, steel = 0x576a75, coal = 0x192631, rust = 0xc64824, yellow = 0xf3a122;
const orange = new THREE.Color(6,1.35,.17), ice = new THREE.Color(.23,4.35,4.48);
const sides = [-1,1];
const v = new THREE.Vector3(), up = new THREE.Vector3(0,1,0);

// Repeated details are collected in a few instanced draw calls. The visible
// wall runs come from the playable grid, including concave corners.
export function borders(map, visit) {
  for (const flip of [false,true]) for (const s of sides) {
    const open = (x,z) => flip ? map.isOpen(z,x) : map.isOpen(x,z);
    for(let z=0;z<(flip?48:44);z++) {
      const wall = x => open(x,z) && !open(x,z-s);
      for(let x=0;x<(flip?44:48);x++) {
        if (!wall(x)) continue;
        const start=x;
        while(wall(x+1)) x++;
        const mid=start+x+1, fixed=2*z+(s===1?0:2);
        visit(flip?fixed:mid, flip?mid:fixed, flip?s:0, flip?0:s, 2*(x-start+1));
      }
    }
  }
}

export function terminal(map,root,stamp,weather) {
  let seed=8125;
  const detail=()=> (seed=seed*16807%2147483647)/2147483647;
  let rand = 14215;
  const dice = () => (rand = (rand * 16807) % 2147483647) / 2147483647;
  const batches = { box: [], tube: [], lit: [], glass: [], trim: [] };
  const transform = new THREE.Object3D();
  const add = (kind,color,w,h,d,x,y,z,yaw=0) => {
    transform.position.set(x,y,z);
    transform.scale.set(w,h,d);
    transform.rotation.set(0,yaw,0);
    transform.updateMatrix();
    batches[kind].push([transform.matrix.clone(),new THREE.Color(color)]);
  };
  const box = (...args) => add('box',...args);
  const lit = (...args) => add('lit',...args);
  function bar(a,b,width,color=beam,kind='tube') {
    v.subVectors(b,a);
    transform.position.lerpVectors(a,b,.5);
    transform.scale.set(width,v.length(),width);
    transform.quaternion.setFromUnitVectors(up,v.normalize());
    transform.updateMatrix();
    batches[kind].push([transform.matrix.clone(),new THREE.Color(color)]);
  }
  const point = (x,y,z) => new THREE.Vector3(x,y,z);
  const lamps = [];
  root.userData.sills=[];
  const glow = (x,y,z,color,nx,nz) => {
    lamps.push({x,y,z,color,nx,nz});
    lit(color,Math.abs(nz)*1.38+.12,.105,Math.abs(nx)*1.38+.12,x,y,z);
  };
  borders(map, (x,z,nx,nz,w) => {
    const yaw = Math.atan2(nx,nz);
    const local = (u,h,d) => point(x+u*nz+nx*d,h,z-u*nx+nz*d);
    const slab = (c,u,h,d,W,H,D,k='box') => {
      const at = local(u,h,d);
      add(k,c,W,H,D,at.x,h,at.z,yaw);
    };
    const blue = x > 55;
    const paint = blue ? 0x14798a : 0xa84b2a;
    const bays = Math.ceil(w/5);
    slab(beam,0,.24,.03,w,.48,.075);
    slab(paint,0,.51,.04,w,.08,.09);
    slab(steel,0,5.96,.04,w+.03,.17,.29);
    slab(coal,0,4.36,.035,w,.14,.12);
    if(w>=6){
      slab(paint,0,4.59,.05,w,.26,.1);
      const c = local(0,0,.51);
      box(0xe4c692,Math.abs(nz)*w+.078,.006,Math.abs(nx)*w+.078,c.x,.012,c.z);
    }
    for (let j=0;j<=bays;j++) {
      const u=(j/bays-.5)*w;
      slab(beam,u,3,.038,.115,6,.12);
      if (j%3===0) {
        slab(yellow,u,.68,.06,.17,1.29,.155);
        for(let i=0;i<3;i++) slab(coal,u,.3+.35*i,.068,.18,.145,.16);
      }
    }
    if(w<4) return;
    // Small fittings stay inside the depth of the corner trim and never
    // span a playable opening. This RNG is independent of the bake layout.
    const trim=(c,u,y,d,W,H,D)=>slab(c,u,y,d,W,H,D,'trim');
    if(w>=6){
      const u=-w*.5+.67;
      trim(coal,u,.014,.28,.96,.008,.28);
      for(let i=0;i<14;i++) trim(steel,u-.45+i*.07,.02,.28,.032,.006,.26);
      const tuft=local(w*.5-1.11,0,.15);
      for(let i=0;i<32;i++){
        const dx=(detail()-.5)*1.16,dz=detail()*.21;
        if(i<10) {
          const a=local(-u+dx*.22,0,.11+dz);
          bar(a,point(a.x+(detail()-.5)*.11,.05+.114*detail(),a.z+(detail()-.5)*.12),
              .014,detail()>.5?0x757532:0x515f33,'trim');
        } else {
          const size=.01+detail()*.052;
          add('trim',detail()>.5?0x635c51:0x403933,size,size*.37,size*.56,
            tuft.x+nz*dx+nx*dz,.017,tuft.z-nx*dx+nz*dz,detail()*6.28);
        }
      }
    }
    if(w>=8 && detail()<.78) {
      const u=-w*.5+1.25,y=3.36;
      slab(steel,u,y,.064,1.3,.77,.166);
      slab(coal,u-.11,y,.153,.92,.57,.031);
      for(let i=0;i<8;i++) trim(steel,u-.11,y-.24+i*.068,.171,.9,.025,.033);
      trim(yellow,u+.47,y+.19,.151,.16,.098,.012);
      trim(coal,u+.47,y+.19,.162,.055,.046,.017);
      for(const s of sides) {
        trim(beam,u+.52*s,y-.39,.09,.062,.1,.167);
        trim(coal,u+.59*s,y+.31,.154,.034,.034,.014);
        trim(coal,u+.59*s,y-.31,.154,.034,.034,.014);
      }
      trim(beam,u-.43,1.51,.059,.046,2.95,.054);
      trim(steel,u-.43,1.27,.09,.35,.51,.099);
      trim(coal,u-.43,1.34,.145,.2,.13,.025);
      trim(yellow,u-.43,1.35,.161,.12,.038,.015);
    }
    if(w>=8 && dice()<.76) {
      // Recessed roll doors and steel guides on solid wall runs.
      const offset = w>=13 ? -w*.26 : 0;
      if((x===62&&z===74)||(x===42&&z===14)){
        const landing=z===74;
        const at=local(offset,1.57,.171);
        stamp(landing?'landing':'station',at.x,at.y,at.z,yaw,3.54,2);
        for(const s of sides) {
          const u=offset+2.08*s;
          slab(coal,u,2.08,.208,.18,4,.098);
          slab(landing?orange:ice,u,2.6,.263,.056,2.47,.014,'lit');
          for(let j=0;j<5;j++)slab(landing?yellow:0x399c9b,u,.27+j*.209,.264,.17,.11,.015);
        }
      }
      slab(coal,offset,2.1,.07,4.32,4.2,.11);
      slab(steel,offset,2.02,.13,4,4,.028);
      for(let i=0;i<23;i++) slab(beam,offset,.12+i*.171,.152,4,.025,.02);
      for(const s of sides) slab(paint,offset+s*2.08,2.08,.146,.1,4.16,.093);
      slab(coal,offset,4.07,.2,4.41,.2,.39);
      slab(yellow,offset,.122,.16,4,.07,.022);
      for(const s of sides){
        for(let i=0;i<4;i++) trim(steel,offset+s*2.08,.41+i,.203,.13,.15,.033);
        trim(coal,offset+s*1.76,.81,.175,.21,.091,.022);
        trim(steel,offset+s*1.76,.81,.19,.16,.03,.027);
        trim(coal,offset+s*.91,3.01,.176,1.26,.47,.03);
        slab(0x688594,offset+s*.91,3.01,.194,1.16,.378,.02,'glass');
        trim(beam,offset+s*.91,3.01,.208,.025,.38,.023);
      }
      trim(coal,offset+2.42,1.37,.092,.218,.36,.19);
      trim(yellow,offset+2.42,1.375,.195,.179,.31,.033);
      for(const s of sides) trim(s>0?0xaf341c:coal,offset+2.42,1.375+s*.067,.218,.074,.073,.028);
    }
    if(w>=10){
      for(const height of [5.06,5.34]){
        bar(local(-w/2,height,.18),local(w/2,height,.18),.154,height>5.2 ? steel : paint);
        for(let u=-w/2+.24;u<w/2;u+=2.9) slab(coal,u,height,.175,.064,.175,.19);
      }
      const u = w*.5-.38;
      bar(local(u,.3,.2),local(u,5.33,.2),.178,steel);
    }
    const count=Math.max(1,Math.floor(w/9));
    for(let i=0;i<count;i++){
      const u=((i+.5)/count-.5)*w;
      slab(coal,u,4.26,.23,1.76,.18,.54);
      const p=local(u,4.148,.392);
      const cool=x<36 && z<39?false:x>60 && z<39?true:(i%2===0)===blue;
      glow(p.x,p.y,p.z,cool?ice:orange,nx,nz);
    }
    // Container cladding, steel ribs and translucent clerestory panes.
    if(w>=7 && dice()<.82) {
      const roof = 2.1+dice()*1.29;
      root.userData.sills.push({x,z,y:6+roof,nx,nz,w});
      const cladding = [0x344c5a,0x236772,0x813422,0x53656e][Math.floor(dice()*4)];
      slab(cladding,0,6+roof/2,-.92,w,roof,1.84);
      slab(beam,0,6+roof,-.91,w+.25,.2,2.19);
      for(let u=-w/2+.12;u<w/2;u+=.48) slab(steel,u,6+roof/2,.016,.051,roof,.087);
      if(dice()<.8) {
        slab(coal,0,7.19,.084,w-.6,1.29,.11);
        const n=Math.floor(w/1.26);
        for(let j=0;j<n;j++){
          const u=(j-(n-1)*.5)*(w-.62)/n;
          const c=dice()<.62 ? 0x183744 : dice()<.6 ? 0xf7a64b : 0x86dced;
          slab(c,u,7.19,.152,(w-.62)/n-.08,1.1,.03,c===0x183744?'glass':'lit');
          slab(coal,u,7.17,.179,(w-.62)/n,.047,.03);
          trim(beam,u,7.19,.175,.037,1.09,.025);
          if(c!==0x183744){
            const h=.07+detail()*.41;
            slab(beam,u,7.75-h*.5,.169,(w-.62)/n-.08,h,.024);
          }
        }
      }
    } else if (w>5) {
      for (const y of [6.45,7]) slab(steel,0,y,-.12,w,.052,.052);
      for (let u=-w/2;u<=w/2;u+=2) slab(beam,u,6.52,-.12,.07,1.09,.075);
    }
    if(w>=12 && !(x===42&&z===14)) {
      const p=local(x===30&&z===74?3.2:w*.29,2.45,.012);
      const site=x<=36&&z<39?'A':x>=60&&z<39?'B':'07';
      stamp(site,p.x,p.y,p.z,yaw,3.3,2.94);
    }
  });
  // From north the A exit is on the right, from south it is on the left.
  for(const [x,z,id] of [[37.98,74,'A'],[50.2,74,'A'],[59.6,74,'B'],[37.95,14,'A'],[46.06,14,'B'],[58,14,'B']]){
    const north=z===14, dir=north?-1:1, y=3.58;
    box(coal,3.23,.94,.18,x,y,z+dir*.14);
    box(steel,3.28,.071,.29,x,y+.469,z+dir*.146);
    stamp('route'+id+(north?'North':''),x,y,z+dir*.234,north?Math.PI:0,3.04,.76);
    for(const s of sides)box(steel,.094,.19,.05,x+s*1.578,y,z+dir*.22);
  }
  // Tie-down rails, reinforced corner straps and inspection markings.
  for(const b of map.boxes) {
    if(b.m!=='crate' && b.m!=='block') continue;
    const x=(b.x0+b.x1)*.5, z=(b.z0+b.z1)*.5;
    const w=b.x1-b.x0, d=b.z1-b.z0, h=b.y1, crate=b.m==='crate';
    for (const s of sides) {
      for (const t of sides) {
        const y=t>0?h-.088:.088;
        box(beam,w+.052,.139,.054,x,y,z+s*d/2);
        box(beam,.054,.139,d+.052,x+s*w/2,y,z);
        box(coal,.119,h+.036,.119,x+s*(w/2-.032),h/2,z+t*(d/2-.032));
        box(yellow,.131,.148,.131,x+s*(w/2-.032),h-.089,z+t*(d/2-.032));
        if(crate) {
          box(steel,.052,h,.024,x+t*w*.295,h/2,z+s*(d/2+.007));
          box(steel,.024,h,.052,x+s*(w/2+.007),h/2,z+t*d*.295);
          box(steel,.052,.024,d,x+t*w*.295,h,z);
        }
      }
      if(crate) {
        box(ivory,.32,.187,.029,x,h*.67,z+s*d*.5);
        for(let j=0;j<7;j++) box(coal,.01+dice()*.018,.082,.032,x-.1+j*.032,h*.67,z+s*d*.5);
      } else {
        for(let j=0;j<w-.1;j+=.32) box(steel,.073,h-.4,.054,x-w*.5+j+.075,h*.5,z+s*d*.5);
        lit(ice,1.3,.047,.055,x,h-.18,z+s*d*.5);
        for(let j=0;j<d-.1;j+=.32) box(steel,.054,h-.4,.073,x+s*w/2,h*.5,z-d*.5+j+.075);
        for(const t of sides){
          const xx=x+s*(w/2+.043),zz=z+t*d*.284;
          add('trim',steel,.048,h-.23,.052,xx,h/2,zz);
          for(let j=0;j<3;j++) add('trim',coal,.058,.081,.099,xx,h*(.2+.3*j),zz);
          add('trim',yellow,.075,.078,.31,xx,h*.33,zz-t*.133);
        }
        box(ivory,.017,.312,.52,x+s*(w/2+.052),h*.69,z);
        for(let i=0;i<9;i++) add('trim',coal,.022,.14,.013+detail()*.032,x+s*(w/2+.056),h*.69,z-.18+i*.045);
      }
    }
  }
  for(const l of map.ladders) {
    const x=l.x+l.nx*.1,z=l.z+l.nz*.1;
    for(const s of sides) {
      const px=x+l.nz*s*.36,pz=z+l.nx*s*.36;
      bar(point(px,l.y0,pz),point(px,l.y1+.06,pz),.071,yellow);
    }
    for(let y=l.y0+.24;y<l.y1;y+=.29)
      bar(point(x-l.nz*.36,y,z-l.nx*.36),point(x+l.nz*.36,y,z+l.nx*.36),.041,steel);
  }

  for(const [x,z,x1,z1,y] of [[60,26,86,35,10],[36,57,60,54,10],[36,45,59,43,9],
      [10,61,20,55,9],[76,54,86,63,10],[32,86,52,74,10],[48,14,60,2,10]]) {
    for(const [xx,zz] of [[x,z],[x1,z1]]) bar(point(xx,5.65,zz),point(xx,y+.46,zz),.11);
    for(const j of [0,1,2]){
      const cable = t => point(x+(x1-x)*t,y+j*.16-(1+j*.26)*Math.sin(Math.PI*t),z+(z1-z)*t);
      for(let i=0;i<12;i++) bar(cable(i/12),cable((i+1)/12),.027,coal);
    }
  }
  // Research access gantries. Decks and trusses stay above the two cuts.
  for(const [x0,x1,z,y] of [[45,59,35.8,9.3],[35.8,51,63.9,8.2],[32,65,13.4,9.7]]){
    const w=x1-x0,x=(x0+x1)*.5;
    box(coal,w,.41,2.4,x,y,z);
    for(const s of [-1,1]){
      const zz=z+s*1.14;
      box(steel,w,.17,.22,x,y-.3,zz);
      box(0xc76926,w,.13,.19,x,y+.31,zz);
      for(const h of [.72,1.31])box(steel,w,.047,.051,x,y+h,zz);
      const n=Math.ceil(w/1.15);
      for(let j=0;j<n;j++){
        const X=x0+j*w/n;
        box(steel,.054,1.35,.055,X,y+.67,zz);
        bar(point(X,j%2?y-.3:y+.24,zz),point(X+w/n,j%2?y+.24:y-.3,zz),.083,beam,'box');
      }
    }
    for(let i=0;i<3;i++){
      bar(point(x0,y-.51,z-.67+i*.67),point(x1,y-.51,z-.67+i*.67),.39,i===0?0xa04920:steel);
      lit(i===1?orange:ice,1.74,.067,.112,x+(i-1)*3.2,y-.74,z);
    }
  }
  // Paint and runoff follow world coordinates on the rolled steel. UVs
  // are independent of instance dimensions, including the long shutters.
  const metal=new THREE.MeshStandardMaterial({roughness:.48,metalness:.45});
  if(weather) metal.onBeforeCompile=shader=>{
    shader.uniforms.pitting={value:weather};
    shader.vertexShader='varying vec3 yard;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nyard=(instanceMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader='varying vec3 yard; uniform sampler2D pitting;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 st=vec2(yard.x+yard.z,yard.y+.04*yard.x);
        vec3 chips=texture2D(pitting,st*.477).rgb;
        float runoff=texture2D(pitting,st*vec2(.21,.036)).g;
        diffuseColor.rgb*=clamp(.24+chips.g*.94+runoff*.29,.37,1.28)*mix(.48,1.,smoothstep(.0,1.13,yard.y));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.29,.085,.025),.49*smoothstep(.72,.96,chips.r-chips.g*.51));
      `);
  };
  for(const [kind,batch] of Object.entries(batches)){
    const geo=kind==='tube'?new THREE.CylinderGeometry(.5,.5,1,8):new THREE.BoxGeometry(1,1,1);
    const material=kind==='lit'?new THREE.MeshBasicMaterial():
      kind==='glass'?new THREE.MeshStandardMaterial({roughness:.117,metalness:.83,envMapIntensity:2}):
      kind==='box'?metal:new THREE.MeshStandardMaterial({roughness:.43,metalness:.43});
    const chunks=new Map();
    for(const entry of batch){
      const p=entry[0].elements;
      const tile=kind==='trim'?Math.floor(p[12]/20)+8*Math.floor(p[14]/18):0;
      if(!chunks.has(tile))chunks.set(tile,[]);
      chunks.get(tile).push(entry);
    }
    for(const group of chunks.values()){
      const mesh=new THREE.InstancedMesh(geo,material,group.length);
      group.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);});
      mesh.receiveShadow = mesh.castShadow = kind==='box'||kind==='tube';
      mesh.name='Terminal '+kind;
      if(kind==='trim')mesh.computeBoundingSphere();
      root.add(mesh);
    }
  }
  return lamps;
}
