// Hangs the face on every wall of a map, whatever the wall is made of. A new map gets it by itself, unless it is in PLAIN.
import * as THREE from 'three';
import { CELL, GW } from '../sim/map.js';
import { card, SHAPE } from './card.js';

export const PLAIN = ['qanat']; // maps that keep their own walls
const TALL = 2.4; // anything this high that you can see is a wall too
export function paper() {
  const map = new THREE.CanvasTexture(card());
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  return new THREE.MeshLambertMaterial({ map, emissiveMap: map, emissive: 0x3a3a3a, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
}
// how many faces fit, across and up, so that they are stretched as little as possible
export function fit(l, h) {
  let best = null;
  for (let up = 1; up <= 5; up++) {
    const n = Math.max(1, Math.round(l / ((h / up) * SHAPE))),
      off = Math.abs(Math.log(l / n / (h / up) / SHAPE)) + up * 0.12;
    if (!best || off < best.off) best = { n, up, off };
  }
  return [best.n, best.up];
}
export function faceWalls(m) {
  const pos = [],
    nor = [],
    uv = [],
    idx = [];
  // a piece of wall from a to b, seen from the side that nx, nz points to
  const hang = (ax, az, bx, bz, y0, y1, nx, nz) => {
    const l = Math.hypot(bx - ax, bz - az),
      h = y1 - y0;
    if (l < 0.4 || h < 0.8) return;
    const [n, up] = fit(l, h),
      i = pos.length / 3;
    pos.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az);
    for (let k = 0; k < 4; k++) nor.push(nx, 0, nz);
    uv.push(0, 0, n, 0, n, up, 0, up);
    idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  for (const b of m.boxes) {
    if (!b.v || b.floor || (b.k === 'wood' && !b.wall)) continue;
    if (!b.wall && b.m !== 'wall' && b.y1 - b.y0 < TALL) continue;
    for (const [nx, nz] of [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ]) {
      // from left to right for someone who looks at it
      const x = nx > 0 ? b.x1 : b.x0,
        z = nz > 0 ? b.z1 : b.z0,
        [ax, az, bx, bz] = nz ? (nz > 0 ? [b.x0, z, b.x1, z] : [b.x1, z, b.x0, z]) : nx > 0 ? [x, b.z1, x, b.z0] : [x, b.z0, x, b.z1];
      if (!b.wall) {
        hang(ax, az, bx, bz, b.y0, b.y1, nx, nz);
        continue;
      }
      // the walls round a map: only where there is room to stand in front, from the ground up
      const l = Math.hypot(bx - ax, bz - az),
        dx = (bx - ax) / l,
        dz = (bz - az) / l;
      let from = 0,
        was = null;
      for (let t = 0; t <= l; t += CELL) {
        const px = ax + dx * (t + CELL / 2) + nx * 0.5,
          pz = az + dz * (t + CELL / 2) + nz * 0.5,
          i = Math.floor(px / CELL),
          j = Math.floor(pz / CELL),
          y = t < l && m.isOpen(i, j) ? m.carves[m.open[j * GW + i]][2] : null;
        if (y === was) continue;
        if (was !== null) hang(ax + dx * from, az + dz * from, ax + dx * t, az + dz * t, was, b.y1, nx, nz);
        from = t;
        was = y;
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const o = new THREE.Mesh(g, paper());
  o.receiveShadow = true;
  return o;
}
