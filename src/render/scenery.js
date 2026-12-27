// Draws the map: every box in one colour with a grid on it. Replace this file, or just MATERIALS, to give your maps a look.
import * as THREE from 'three';
import { sites, map as plan } from '../sim/map.js';
import { buildPlanet } from './planet.js';
import { faceWalls, PLAIN } from './walls.js';
import { buildStation } from './station.js';

// the material names used in src/sim/maps
// A material is a colour, or [colour, the name of a picture in PICTURES]. The plain grid is used when no picture is named.
export const MATERIALS = {
  floor: 0x8f959c,
  floor2: 0xa39a86,
  wall: 0xc3c7cc,
  block: 0x7f9aa8,
  stairs: 0xb0a48c,
  crate: 0xb98d57,
  // Qanat
  sand: [0xd9b27c, 'sand'],
  paving: [0xc9ab82, 'slabs'],
  clay: [0xc98a5a, 'plaster'],
  plaster: [0xe9d6b4, 'plaster'],
  brick: [0xb87850, 'bricks'],
  indigo: [0x7d93b5, 'plaster'],
  salt: [0xf3eee4, 'slabs'],
  wood: [0x9c6b3f, 'planks'],
  bark: [0x7a5a3c, 'planks'],
  leaf: [0x5f8a3e, 'plain'],
  cloth: [0xc4472f, 'stripes'],
  cloth2: [0x2f7f86, 'stripes'],
  water: [0x2f6f80, 'plain'],
  dye1: [0x2b4fa0, 'plain'],
  dye2: [0xb8302f, 'plain'],
  dye3: [0xe0a62a, 'plain'],
};
const TILE = 2; // metres that one picture covers

// a square with a thin line around it, so you can judge distance
function grid() {
  const c = document.createElement('canvas'),
    n = (c.width = c.height = 256),
    x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.fillRect(0, 0, n, n);
  x.fillStyle = '#ececec';
  x.fillRect(0, 0, n / 2, n / 2);
  x.fillRect(n / 2, n / 2, n / 2, n / 2);
  x.strokeStyle = '#c4c4c4';
  x.lineWidth = 4;
  x.strokeRect(0, 0, n, n);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
// Greys that the colour of a material is multiplied with. Each repeats, and covers TILE metres
const PICTURES = {
  plain() {},
  sand(x, n, r) {
    for (let i = 0; i < 2600; i++) {
      x.fillStyle = r() < 0.5 ? 'rgba(90,60,30,.12)' : 'rgba(255,255,255,.35)';
      x.fillRect(r() * n, r() * n, 2, 2);
    }
  },
  plaster(x, n, r) {
    PICTURES.sand(x, n, r);
    for (let i = 0; i < 9; i++) {
      x.fillStyle = `rgba(110,80,50,${0.02 + r() * 0.03})`;
      x.fillRect(r() * (n - 120), r() * (n - 80), 40 + r() * 80, 20 + r() * 60);
    }
  },
  slabs(x, n, r) {
    for (let a = 0; a < 2; a++)
      for (let b = 0; b < 2; b++) {
        const g = 226 + Math.floor(r() * 29);
        x.fillStyle = `rgb(${g},${g},${g})`;
        x.fillRect((a * n) / 2, (b * n) / 2, n / 2, n / 2);
        x.strokeStyle = 'rgba(90,70,50,.45)';
        x.lineWidth = 3;
        x.strokeRect((a * n) / 2, (b * n) / 2, n / 2, n / 2);
      }
    PICTURES.sand(x, n, r);
  },
  bricks(x, n, r) {
    const h = n / 8,
      w = n / 4;
    x.fillStyle = '#b9ab9c';
    x.fillRect(0, 0, n, n);
    for (let j = 0; j < 8; j++)
      for (let i = 0; i < 4; i++) {
        const g = 215 + Math.floor(r() * 40);
        x.fillStyle = `rgb(${g},${g},${g})`;
        // every second row is moved half a brick, and the one that sticks out comes back in on the other side
        const at = i * w + (j % 2 ? w / 2 : 0);
        for (const o of [0, -n]) x.fillRect(at + o + 2, j * h + 2, w - 4, h - 4);
      }
  },
  planks(x, n, r) {
    for (let i = 0; i < 8; i++) {
      const g = 200 + Math.floor(r() * 55);
      x.fillStyle = `rgb(${g},${g},${g})`;
      x.fillRect(0, (i * n) / 8, n, n / 8);
      x.fillStyle = 'rgba(40,25,10,.55)';
      x.fillRect(0, (i * n) / 8, n, 3);
    }
  },
  stripes(x, n) {
    x.fillStyle = '#cfc6b4';
    for (let i = 0; i < 4; i++) x.fillRect((i * n) / 4, 0, n / 10, n);
  },
};
function picture(name) {
  const c = document.createElement('canvas'),
    n = (c.width = c.height = 256),
    x = c.getContext('2d');
  let s = 7;
  x.fillStyle = '#fff';
  x.fillRect(0, 0, n, n);
  PICTURES[name](x, n, () => (s = (s * 16807) % 2147483647) / 2147483647);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
// all boxes of one material as a single mesh, with the grid lined up across the whole map
function boxes(list) {
  const pos = [],
    nor = [],
    uv = [],
    idx = [];
  const face = (n, pts, u, v) => {
    const i = pos.length / 3;
    for (const p of pts) {
      pos.push(...p);
      nor.push(...n);
      uv.push(p[u] / TILE, p[v] / TILE);
    }
    idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  for (const { x0, y0, z0, x1, y1, z1 } of list) {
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
  g.setIndex(idx);
  return g;
}
// the letter of a bomb site, painted on the ground
function sign(letter, s) {
  const c = document.createElement('canvas'),
    n = (c.width = c.height = 256),
    x = c.getContext('2d');
  x.strokeStyle = x.fillStyle = '#d8462f';
  x.lineWidth = 6;
  x.strokeRect(3, 3, n - 6, n - 6);
  x.font = '700 150px system-ui, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(letter, n / 2, n / 2 + 8);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(s.x1 - s.x0, s.z1 - s.z0),
    new THREE.MeshLambertMaterial({ map: t, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set((s.x0 + s.x1) / 2, (s.center[2] || 0) + 0.01, (s.z0 + s.z1) / 2);
  return m;
}

export function buildScenery(world, scene) {
  if (plan.id === 'planet') return buildPlanet(world, scene);
  if (plan.id === 'udpost') return buildStation(world, scene);
  const root = new THREE.Group(),
    pics = {},
    by = {};
  for (const b of world.map.boxes) if (b.v) (by[b.m] ||= []).push(b);
  for (const m in by) {
    const [color, name] = [MATERIALS[m] ?? 0xff00ff].flat(),
      map = (pics[name || 'grid'] ||= name ? picture(name) : grid());
    const mesh = new THREE.Mesh(boxes(by[m]), new THREE.MeshLambertMaterial({ color, map }));
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  }
  if (!PLAIN.includes(plan.id)) root.add(faceWalls(world.map));
  for (const k in sites) root.add(sign(k, sites[k]));
  const steel = new THREE.MeshLambertMaterial({ color: 0x3f474f });
  const bar = (w, h, d, x, y, z) => {
    const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), steel);
    q.position.set(x, y, z);
    q.castShadow = true;
    root.add(q);
  };
  for (const l of world.map.ladders) {
    const x = l.x + l.nx * 0.1,
      z = l.z + l.nz * 0.1,
      along = Math.abs(l.nz) > 0.5,
      h = l.y1 - l.y0;
    for (const s of [-0.3, 0.3]) bar(0.06, h + 0.1, 0.06, x + (along ? s : 0), l.y0 + h / 2, z + (along ? 0 : s));
    for (let y = l.y0 + 0.25; y < l.y1; y += 0.3) bar(along ? 0.6 : 0.04, 0.04, along ? 0.04 : 0.6, x, y, z);
  }
  scene.add(root);
  return {
    dispose() {
      scene.remove(root);
      root.traverse((o) => {
        o.geometry?.dispose();
        o.material?.map?.dispose();
        o.material?.dispose();
      });
    },
  };
}
