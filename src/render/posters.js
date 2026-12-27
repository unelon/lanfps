// The face has a job at Udpost 07: framed posters of it on the walls of the station.
import * as THREE from 'three';
import { card, SHAPE } from './card.js';
import { canvas } from './portrait.js';
import { borders } from './terminal.js';

const LINES = ['EMPLOYEE OF THE MONTH', 'HAS SMELLED THE TIN', 'YOUR FRIENDLY PLANET', 'WASH HANDS AFTER RELOADING'];
function sheet(text) {
  const c = canvas(1024, (x, n) => {
    x.fillStyle = '#f3e7c8';
    x.fillRect(0, 0, n, n);
    x.fillStyle = '#c52916';
    x.fillRect(0, 0, n, 120);
    x.fillStyle = '#102e4c';
    x.fillRect(0, 860, n, 164);
    const h = 690,
      w = Math.min(960, h * SHAPE);
    x.drawImage(card(), (n - w) / 2, 145, w, h);
    x.fillStyle = '#ffe9b7';
    x.textAlign = 'center';
    x.font = '900 62px Arial, sans-serif';
    x.fillText('U D P O S T   0 7', n / 2, 84);
    x.font = '900 72px Impact, Arial Black, sans-serif';
    x.fillText(text, n / 2, 968, 960);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.32 });
}
// one on every fifth stretch of wall that has room for it
export function posters(map, root) {
  const mats = LINES.map(sheet),
    pic = new THREE.PlaneGeometry(1.7, 1.7),
    frame = new THREE.BoxGeometry(1.84, 1.84, 0.05),
    wood = new THREE.MeshStandardMaterial({ color: 0x192631, roughness: 0.6, metalness: 0.4 });
  let n = 0;
  borders(map, (x, z, nx, nz, w) => {
    if (w < 6 || n++ % 3) return;
    const o = new THREE.Group(),
      a = new THREE.Mesh(frame, wood),
      b = new THREE.Mesh(pic, mats[Math.floor(n / 3) % mats.length]);
    b.position.z = 0.03;
    o.add(a, b);
    // beside the middle, where the doors, letters and signs are
    const off = w * 0.3;
    o.position.set(x + nx * 0.2 + nz * off, 1.75, z + nz * 0.2 - nx * off);
    o.rotation.y = Math.atan2(nx, nz);
    o.name = 'Poster';
    root.add(o);
  });
  return mats;
}
