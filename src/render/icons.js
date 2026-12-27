// Pictures of everything in the shop, made once from the models.
import * as THREE from 'three';
import { W, GEAR } from '../sim/weapons.js';
import { makeWeapon } from './weapons.js';

const src = {};
export function makeIcons() {
  const canvas = document.createElement('canvas');
  const r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  r.setSize(256, 96, false);
  const scene = new THREE.Scene(),
    cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 20),
    box = new THREE.Box3(),
    size = new THREE.Vector3(),
    mid = new THREE.Vector3();
  const sun = new THREE.DirectionalLight(0xffffff, 2.5);
  sun.position.set(2, 3, 1);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x667788, 2.2), sun);
  for (const id of [...Object.keys(W), ...Object.keys(GEAR)]) {
    const { group } = makeWeapon(id),
      front = id in GEAR || id === 'boomerang' || id === 'bomb';
    group.rotation.set(id === 'swarmbug' ? 0.62 : id === 'boomerang' ? 1.2 : 0, front ? 0.4 : -Math.PI / 2 - 0.25, 0);
    scene.add(group);
    group.updateMatrixWorld(true);
    box.setFromObject(group);
    box.getSize(size);
    box.getCenter(mid);
    const h = Math.max(size.y, size.x * (96 / 256)) * 0.56;
    Object.assign(cam, { left: -h * (256 / 96), right: h * (256 / 96), top: h, bottom: -h });
    cam.position.set(mid.x, mid.y, mid.z + 5);
    cam.updateProjectionMatrix();
    r.render(scene, cam);
    scene.remove(group);
    src[id] = canvas.toDataURL();
  }
  r.dispose();
  r.forceContextLoss();
}
export const icon = (id, cls = 'ic') => `<img class="${cls}" src="${src[id] || ''}" alt="">`;
