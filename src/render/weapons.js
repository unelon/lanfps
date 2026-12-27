// One shared armory for the shop, first person, pickups and other players.
import * as THREE from 'three';
import { W } from '../sim/weapons.js';
import { model } from './models.js';
import { herring } from './tin.js';

const paint = {};
const gear = { helm: 'helmet', vest: 'plate', kit: 'kit', bomblet: 'grenade' };
export function makeWeapon(id, lod='World') {
  if(id==='herring') return herring(lod);
  const group = new THREE.Group();
  const grenade = W[id]?.mode === 'grenade';
  const base = grenade ? 'grenade' : id === 'dual' ? 'pistol' : gear[id] || id;
  const color = grenade ? (paint[id] ||= new THREE.Color(W[id].color)) : undefined;
  const body = model(base, color,lod);
  group.add(body);
  const pistol = ['pistol','bolter','dart'].includes(base);
  const rifle = ['carbine','cryo','shotgun'].includes(base);
  const slide=pistol ? body : null;
  if(pistol) group.add(model(base+'Frame'));
  const magazine = pistol || rifle ? model(pistol?'smallMag':'magazine',undefined,lod) : null;
  if(magazine) group.add(magazine);
  const bolt=!lod && ['rifle','carbine','smg','cryo','shotgun','sniper'].includes(id)?model('bolt'):null;
  if(bolt) group.add(bolt);
  const muzzle = [...(body.userData.muzzle || [0,0,0])];
  if (['smg','sniper','rifle'].includes(id)) {
    group.add(model(id+'Mod'));
    muzzle[2] -= .064;
  }
  if (id === 'dual') {
    body.position.x = -.105;
    for (const o of group.children) o.position.x=-.105;
    for(const piece of ['pistol','pistolFrame','smallMag']) {
      const second=model(piece,undefined,lod);
      second.position.x=muzzle[0]=.105;
      group.add(second);
    }
  }
  return { id, group, muzzle, slide, magazine, bolt, body };
}
