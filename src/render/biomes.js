import * as T from 'three';
import { borders } from './terminal.js';

// The playable floors, ladders, ceiling openings and cover come from the
// unmodified kit. All complete landforms sit beyond it or above roof height.
export function biomes(ctx) {
  const {root,map,tree,cliff,rootWood,finish,water,rock,rand,range,curtains,drape,garden}=ctx;
  const {fern,spray,leaf,lily,crown}=garden;
  const tau=Math.PI*2;
  const crystals=[],prism=new T.Object3D();
  function geode(x,y,z,scale) {
    const hanging=y>6.1;
    for(let i=0;i<8;i++){
      const a=i*2.39,h=range(.43,1.31)*scale;
      prism.rotation.set(range(-.47,.47)+(hanging?Math.PI:0),a,range(-.63,.63),'YXZ');
      prism.scale.set(h*.12,h,h*.12);
      prism.position.set(x+Math.sin(a)*scale*.32,y+(hanging?.21:h*.34),z+Math.cos(a)*scale*.32);
      prism.updateMatrix();
      crystals.push([prism.matrix.clone(),new T.Color(i%5===0?0x885989:0x23b7a9).multiplyScalar(range(.52,1.24))]);
    }
  }
  // B / Grotten. An off-centre skylight, with a folded limestone lip.
  const ceiling=new T.BufferGeometry(),p=[],uv=[],color=[],idx=[];
  const sides=76;
  for(let i=0;i<=10;i++)for(let j=0;j<=sides;j++){
    const t=i*.1,a=j/sides*tau;
    const k=1+.09*Math.sin(5*a+2*t)+.104*Math.cos(12*a+t)+.052*Math.cos(27*a);
    const x=74+Math.cos(a)*(21-16*t)*k-2*t;
    const z=25+Math.sin(a)*(17-13*t)*k+1.6*t;
    const y=7+6.6*Math.sin(t*1.98)+1.08*Math.sin(a*6+t)+.76*Math.sin(a*17+t*5)+range(-.42,.42);
    const light=.56+rand()*.31;
    p.push(x,j===sides?p[(i*(sides+1))*3+1]:Math.max(6.54,y),z);uv.push(x/4,z/4);
    color.push(.49*light,.91*light,light);
    if(i&&j) {
      const n=p.length/3-1;
      idx.push(n-sides-2,n-sides-1,n,n-sides-2,n,n-1);
    }
    if(j!==sides && ((i===8&&j%3===0)||(i===4&&j%2===0))) {
      const size=range(.54,1.62);
      cliff(x,Math.max(6.4,y-size*1.9),z,size*.49,size*2.4,size*.61,true,true);
      if(j%4===0) drape(x,y-1.6,z,range(1.7,4.2));
    }
  }
  ceiling.setAttribute('position',new T.Float32BufferAttribute(p,3));
  ceiling.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  ceiling.setAttribute('color',new T.Float32BufferAttribute(color,3));
  ceiling.setIndex(idx);ceiling.computeVertexNormals();
  const wet=rock.clone();
  wet.side=T.DoubleSide;
  wet.roughness=.54;
  wet.emissive.set(0x062326);
  const cavern=new T.Mesh(ceiling,wet);
  cavern.name='Grotten / skylight';
  cavern.receiveShadow=cavern.castShadow=true;
  root.add(cavern);
  for(let i=0;i<19;i++) {
    const a=i/19*tau;
    const x=74+18*Math.cos(a),z=25+14*Math.sin(a);
    cliff(x,6,z,range(3.4,6),range(7,18),range(3.5,6),false,true);
    if(i%2===0)crown(x,13,z,4.7);
    // Grow the crystals from the lower lip, pointing down into the cavern.
    const index=3*(Math.floor(sides*i/19)+2*(sides+1));
    geode(p[index],p[index+1]-.37,p[index+2],.85);
  }
  for(const z of [16,21,24,28,30,35]) {
    geode(87.98,.02,z,.66);
    fern(87.97,.06,z,.96);
    lily(87.84,.12,z,.88,-1.34);
  }
  for(const [x,z] of [[85,14.31],[80,14.2],[65,14.2],[60.2,22],[60.12,26],[69,37.83],[76,37.9]]) {
    const y=x>=82&&z<20?2.6:0;
    geode(x,y,z,.75);lily(x,y,z,1.02,rand()*tau);
    fern(x,y,z,.78);
  }
  for(const x of [73,76,80,85]) {
    geode(x,5.98,14,.86);
    curtains(x,9,14.17,4.24,4.73);
  }
  water.fall(80,4.05,14.17,1.03,4.12,0,.21);
  water.fall(87.86,4.05,25,1.21,4.12,-1.57,.21);
  water.spray(79.9,.45,14.48,4.26,1.27);
  water.spray(87.55,.56,25.2,4.51,1.53,-1.57);
  const minerals=new T.InstancedMesh(new T.CylinderGeometry(.19,1,1,5),new T.MeshStandardMaterial({
    roughness:.23,metalness:.59,emissive:0x053a3c}),crystals.length);
  crystals.forEach(([m,c],i)=>{minerals.setMatrixAt(i,m);minerals.setColorAt(i,c);});
  minerals.name='Grotten / fluorite';
  root.add(minerals);
  finish();

  // Mid / Kløften. Fractured columns on the solid sides of the north cut.
  for(const [x,z,r,h] of [[43,31,5,21],[42,18,3.8,11],[57,22,3.8,25],[57.8,34,4,17],
    [31,51,4,22],[25,59,5,14],[64.5,54,4.4,17],[54,67,4.4,14],[71,67,4.8,19]]){
    cliff(x,5.94,z,r,h,r*1.19,false,true);
    for(let j=0;j<4;j++) {
      const X=x+Math.sin(j*1.61)*r*.77,Z=z+Math.cos(j*1.61)*r*.87;
      const H=h*range(.47,.86);
      cliff(X,6,Z,r*.53,H,r*.57,false,true);
      crown(X,5.7+H,Z,r*.59);
    }
    tree(x,h+4.4,z,range(3,6),3.7);
    crown(x,h+5.33,z,r);
    curtains(x,8.48,z+r*.67,4,4.7);
  }
  rootWood([[42,22,33],[46,18,34],[51,17,35],[57,22,31]],.91,.54,3);
  curtains(50.7,17,34.8,8,4.7);
  water.fall(45.46,21,37.2,1.43,15.2,.35,.73);
  water.fall(39.1,17,36.3,1.86,10.75,-.16,.83);
  water.spray(43,8,38,12,4);
  finish();

  // Warm western landing pad and red-rooted south grove.
  for(const [x,z,h,w] of [[6,46,24,9],[4,67,17,8],[26,68,16,6],[24,89,20,7],[67,90,22,9],
    [86,88,25,9],[93,50,21,9],[91,69,27,9],[38,67,20,5],[61,64,16,6]]){
    tree(x,0,z,h,w,true);
    const width=x===38?1.14:w*.39;
    cliff(x,-4,z,width,11,w*.5);
  }
  rootWood([[34,6,65],[37,10,69],[46,13,70],[53,15,68],[61,10,65]],1.73,.46,5);
  rootWood([[23,9,89],[31,8.7,85],[34,10.86,82],[35,14.6,78]],1.56,.54,4);
  crown(35,15,78,4.7,true);
  curtains(44,12,70,12,5.3);
  for(let i=0;i<8;i++){
    const x=34+i*3.86;
    if(x>39.4 && x<48.4) continue;
    spray(x,6.12,74.18,1.22,.91);
    fern(x,6.12,74.18,1.36);
  }
  finish();
  // North spawn faces a split gate with a high jungle crown.
  rootWood([[31.5,6.1,12.4],[32,9,10],[35,14,11],[39,17.4,12],[44,18.3,13]],1.9,.72,5);
  tree(37,6,17.4,17,6.31,true);
  tree(59,6,17,14,5.2,true);
  curtains(38,13.4,11.3,5.46,6.42);
  rootWood([[56.5,8,16],[57,11.4,13],[60.5,13,9.3],[65.1,9.1,7.22]],.96,.28,4);
  crown(65,10,7,3.9);
  crown(44,18,13,3.57);
  for(let j=0;j<13;j++){
    const x=range(34,63);
    lily(x,6.09,2.1,1.12,0);
    fern(x,.02,2.1,.69);
  }
  finish();

  // Layer the distant horizon with stone, suspended islands and jungle.
  for(let i=0;i<27;i++){
    const a=i/27*tau;
    const x=48+Math.sin(a)*range(68,86),z=44+Math.cos(a)*range(65,82);
    if(z<0 && x>10 && x<84)continue;
    const r=range(7,16),h=range(19,44);
    cliff(x,-5,z,r,h,r*.91);
    crown(x,h-5,z,r);
    if(i%3===0) tree(x,h-6,z,6,6);
    if(i%4===0) {
      cliff(x,z<0?34:27,z,r*.49,9,r*.55,true);
      crown(x,z<0?43:36,z,r*.51);
    }
  }
  for(const [x,y,z,s] of [[52,32,89,6],[33,36,105,4],[-14,36,44,5],[107,31,55,7],[46,35,-22,4]]){
    cliff(x,y,z,s,9,s,true);
    crown(x,y+9,z,s*.92);
    tree(x,y+8,z,4,s*.51);
    curtains(x,y+6,z-s*.8,s,11);
  }
  finish();
  // Small-scale growth stays against the original wall runs.
  borders(map,(x,z,nx,nz,width)=>{
    if(x<=37 && z<=41)return;
    const place=(u,h,d)=>[x+u*nz+nx*d,h,z-u*nx+nz*d];
    const blue=x>60,angle=Math.atan2(nx,nz);
    for(let j=0;j<width*.68;j++){
      const u=range(-.48,.48)*width;
      fern(...place(u,6.11,.07),range(.48,1.37));
      if(rand()<.34)drape(...place(u,6.14,.28),range(.75,3.61));
      if(rand()<.15)lily(...place(u,6.16,.15),range(.51,.91),angle);
      const base=place(u,.02,.066);
      fern(...base,range(.12,.29));
      if(rand()<.31){
        if(blue)lily(...base,range(.22,.52),angle);
        else spray(...base,range(.34,.59),angle);
      }
    }
    for(let j=0;j<width*.82;j++)leaf(...place(range(-.5,.5)*width,.025,range(.12,2.62)),range(.06,.17),rand()*tau,1.54,true);
  });
  for(const {x,z,nx,nz,w,y} of root.userData.sills){
    if(x<=37 && z<=41)continue;
    for(let i=0;i<w*.83;i++){
      const u=range(-.49,.49)*w;
      fern(x+u*nz,y+.06,z-u*nx,range(.4,.99));
      if(rand()<.32)drape(x+u*nz+nx*.23,y+.04,z-u*nx+nz*.23,range(.86,3.54));
    }
  }
  // Colonies on the door jambs, kept well below head height at the base.
  for(const [x,z,d] of [[54.72,74,1],[42,14,-1]]){
    for(const side of [-1,1]){
      const u=x+side*2.88;
      for(let j=0;j<5;j++)drape(u+range(-.51,.51),6.12,z+d*.32,range(.92,1.96));
      for(let j=0;j<4;j++)fern(u+range(-.62,.62),.03,z+d*.15,range(.37,.69));
      lily(u,.08,z+d*.22,.67,d>0?0:Math.PI);
      spray(u,.03,z+d*.19,.68,1.42);
    }
  }
  finish();
}
