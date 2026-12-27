import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { meshFor } from './models.js';

// Root-space IK targets match the coordinate frame used for head hit tests.
// Clothing blends across the knees and elbows. Armour is mounted separately.
const bind = [
  ['jacket',0,1.18,0],
  ['thigh',-.102,.85,0],['boot',-.102,.424,0],
  ['thigh', .102,.85,0],['boot', .102,.424,0],
  ['sleeve',-.245,1.34,0],['bracer',-.245,1.013,0],
  ['sleeve', .245,1.34,0],['bracer', .245,1.013,0],
];
let levels;
function skin(lod) {
  const segments=bind.map(([name,x,y,z],bone)=>{
    const g=meshFor(name,lod).geometry.toNonIndexed();
    const p=g.attributes.position;
    const joints=new Uint16Array(p.count*4);
    const weights=new Float32Array(p.count*4);
    for(let i=0;i<p.count;i++){
      const child=bone!==0 && bone%2===0;
      const blend=child?.32*THREE.MathUtils.smoothstep(p.getY(i),-.084,.01):0;
      joints[4*i]=bone;
      joints[4*i+1]=child?bone-1:0;
      weights[4*i]=1-blend;
      weights[4*i+1]=blend;
    }
    g.setAttribute('skinIndex',new THREE.BufferAttribute(joints,4));
    g.setAttribute('skinWeight',new THREE.BufferAttribute(weights,4));
    g.translate(x,y,z);
    return g;
  });
  const result=mergeGeometries(segments);
  result.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,.92,0),1.27);
  return result;
}
export function suit(root,material) {
  levels ||= {'':skin(''),World:skin('World'),Far:skin('Far')};
  const mesh=new THREE.SkinnedMesh(levels[''],material);
  mesh.userData.levels=levels;
  mesh.castShadow=mesh.receiveShadow=true;
  const bones=bind.map(([id,x,y,z],i)=>{
    const b=new THREE.Bone();
    b.name=id+i;
    b.position.set(x,y,z);
    mesh.add(b);
    return b;
  });
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.boundingSphere=mesh.geometry.boundingSphere.clone();
  root.add(mesh);
  return {mesh,chest:bones[0],legs:[bones.slice(1,3),bones.slice(3,5)],arms:[bones.slice(5,7),bones.slice(7,9)]};
}
