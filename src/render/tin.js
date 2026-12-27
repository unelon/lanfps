import * as THREE from 'three';
import { model } from './models.js';

let wrap;
function label(){
  const c=document.createElement('canvas');
  c.width=1536; c.height=320;
  const g=c.getContext('2d');
  g.fillStyle='#ffbe25';
  g.fillRect(0,0,c.width,c.height);
  g.fillStyle='#c52916';
  g.fillRect(0,0,c.width,39);
  g.fillRect(0,271,c.width,49);
  g.fillStyle='#102e4c';
  g.fillRect(0,131,c.width,117);
  for(const x of [0,768]){
    g.textAlign='center';
    g.font='900 26px Arial';
    g.fillStyle='#ffe9b7';
    g.fillText('U D P O S T   0 7    •    S V E R I G E',x+384,29);
    g.font='900 65px Impact, Arial Black, sans-serif';
    g.fillText('SURSTRÖMMING',x+384,214,534);
    g.font='900 24px Arial';
    g.fillText('FERMENTERAD SILL    /    400 G',x+384,304);
    g.fillStyle='#123954';
    g.beginPath();
    g.ellipse(x+383,86,109,32,0,0,2*Math.PI);
    g.fill();
    g.beginPath(); g.moveTo(x+303,86);g.lineTo(x+236,53);g.lineTo(x+236,119);g.fill();
    g.fillStyle='#ffd451';g.beginPath();g.arc(x+451,80,7,0,2*Math.PI);g.fill();
    g.fillStyle='#123954';g.fillRect(x+530,55,34,65);g.fillRect(x+515,71,64,33);
  }
  const map=new THREE.CanvasTexture(c);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=8;
  return new THREE.Mesh(new THREE.CylinderGeometry(.0743,.0743,.092,48,1,true),
    new THREE.MeshStandardMaterial({map,metalness:.18,roughness:.37}));
}
export function herring(lod){
  const group=new THREE.Group(),body=model('tin',undefined,lod);
  wrap ||= label();
  wrap.rotation.y=-Math.PI*.5;
  group.add(body,wrap.clone());
  return {id:'herring',group,body,muzzle:[0,0,0]};
}
