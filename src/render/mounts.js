// The mounts: plain horses with a blanket in the team's colour, and a saddle and armour if the rider bought them. Return your own model from makeMount to replace them.
// The rider's hips are 1.1 metres up (render/people.js), and forward is -z.
import * as THREE from 'three';
import { COLOR } from './people.js';
import { RULES } from '../sim/game.js';
import { facing } from '../sim/map.js';

const cube = new THREE.BoxGeometry(1, 1, 1),
  coat = new THREE.MeshLambertMaterial({ color: 0x8a5a36 }),
  dark = new THREE.MeshLambertMaterial({ color: 0x2f2420 }),
  steel = new THREE.MeshLambertMaterial({ color: 0x8d9aa6 }),
  leather = new THREE.MeshLambertMaterial({ color: 0x5c3219 }),
  dung = new THREE.MeshLambertMaterial({ color: 0x4a3319 }),
  lump = new THREE.SphereGeometry(1, 10, 8);

// pose(stride, k, duck, saddled, halt): stride goes round with every step, k is how fast it runs (0 to 1), duck lowers the head,
// halt: it stands still with its tail up. saddled and armoured show what the rider bought
export function makeMount(team) {
  const group = new THREE.Group(),
    cloth = new THREE.MeshLambertMaterial(),
    part = (to, mat, w, h, l, x, y, z) => {
      const m = new THREE.Mesh(cube, mat);
      m.castShadow = true;
      m.scale.set(w, h, l);
      m.position.set(x, y, z);
      to.add(m);
      return m;
    };
  const trunk = new THREE.Group();
  group.add(trunk);
  part(trunk, coat, 0.44, 0.46, 1.35, 0, 0.83, 0.05);
  part(trunk, cloth, 0.48, 0.3, 0.55, 0, 0.94, 0.02);
  const tail = part(trunk, dark, 0.09, 0.5, 0.09, 0, 0.76, 0.77);
  const saddle = new THREE.Group();
  trunk.add(saddle);
  part(saddle, leather, 0.36, 0.07, 0.5, 0, 1.11, 0.02);
  part(saddle, leather, 0.34, 0.16, 0.07, 0, 1.17, 0.27);
  part(saddle, dark, 0.08, 0.13, 0.07, 0, 1.17, -0.22);
  for (const x of [-0.26, 0.26]) part(saddle, leather, 0.04, 0.4, 0.26, x, 0.92, -0.02);
  const neck = new THREE.Group();
  neck.position.set(0, 0.95, -0.55);
  trunk.add(neck);
  part(neck, coat, 0.2, 0.62, 0.28, 0, 0.24, -0.16).rotation.x = -0.55;
  part(neck, dark, 0.06, 0.6, 0.1, 0, 0.32, -0.02).rotation.x = -0.55;
  part(neck, coat, 0.2, 0.22, 0.48, 0, 0.5, -0.46).rotation.x = -0.35;
  for (const x of [-0.07, 0.07]) part(neck, coat, 0.05, 0.13, 0.05, x, 0.68, -0.3);
  // armour: chest, flanks, neck and brow
  const plates = [
    part(trunk, steel, 0.5, 0.42, 0.2, 0, 0.86, -0.58),
    part(trunk, steel, 0.5, 0.36, 0.42, 0, 0.9, 0.52),
    part(neck, steel, 0.24, 0.4, 0.31, 0, 0.17, -0.12),
    part(neck, steel, 0.22, 0.05, 0.4, 0, 0.62, -0.49),
  ];
  plates[2].rotation.x = -0.55;
  plates[3].rotation.x = -0.35;
  const legs = [
    [-0.15, -0.5, 0],
    [0.15, -0.5, 0.5],
    [-0.15, 0.6, Math.PI + 0.5],
    [0.15, 0.6, Math.PI],
  ].map(([x, z, at]) => {
    const l = new THREE.Group();
    l.position.set(x, 0.66, z);
    part(l, coat, 0.13, 0.54, 0.14, 0, -0.27, 0);
    part(l, dark, 0.15, 0.12, 0.17, 0, -0.6, 0);
    group.add(l);
    return { l, at };
  });
  return {
    group,
    pose(stride, k, duck, saddled = false, halt = false, armoured = false) {
      for (const o of plates) o.visible = armoured;
      saddle.visible = saddled;
      tail.rotation.x = halt ? -1.2 : -0.25;
      tail.position.set(0, halt ? 1.05 : 0.76, halt ? 0.93 : 0.77);
      cloth.color.copy(COLOR[team]);
      for (const { l, at } of legs) l.rotation.x = Math.sin(stride + at) * 0.65 * k;
      trunk.position.y = Math.abs(Math.sin(stride)) * 0.04 * k;
      neck.rotation.x = -duck * 0.75 + Math.sin(stride * 2) * 0.04 * k;
    },
  };
}

// the mark on the ground where a mount is about to appear: the disc fills up until it does
const flat = (geo) => geo.rotateX(-Math.PI / 2),
  ring = flat(new THREE.RingGeometry(1.05, 1.25, 48)),
  disc = flat(new THREE.CircleGeometry(1.05, 48)),
  arrow = flat(new THREE.CircleGeometry(0.3, 3, Math.PI / 2));
export function makeMark(team) {
  const group = new THREE.Group(),
    mats = [],
    part = (geo, opacity, y) => {
      const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false }),
        m = new THREE.Mesh(geo, mat);
      m.position.y = y;
      mats.push(mat);
      group.add(m);
      return m;
    };
  part(ring, 0.9, 0.03);
  part(disc, 0.18, 0.02);
  const fill = part(disc, 0.45, 0.025),
    tip = part(arrow, 0.95, 0.035);
  return {
    group,
    // k: from 0 when the round starts to 1 when the mount is there
    pose(k, time) {
      for (const m of mats) m.color.copy(COLOR[team]);
      fill.scale.setScalar(Math.max(0.001, k));
      tip.scale.setScalar(1 + Math.sin(time * 5) * 0.15);
    },
  };
}

export function makeDropping() {
  const group = new THREE.Group();
  for (const [x, y, z, r] of [
    [-0.09, 0.07, 0.03, 0.09],
    [0.09, 0.07, 0.05, 0.09],
    [0, 0.07, -0.09, 0.09],
    [0.01, 0.18, 0, 0.08],
  ]) {
    const m = new THREE.Mesh(lump, dung);
    m.scale.setScalar(r);
    m.position.set(x, y, z);
    m.castShadow = true;
    group.add(m);
  }
  return group;
}

// draws both teams' mounts, ridden or not, and the marks where they appear
export class Mounts {
  constructor(scene) {
    this.scene = scene;
    this.piles = [];
    this.all = ['atk', 'def'].map((team) => {
      const m = { team, stride: 0, rider: null, ...makeMount(team) };
      m.group.visible = false;
      scene.add(m.group);
      m.mark = makeMark(team);
      m.mark.group.visible = false;
      scene.add(m.mark.group);
      return m;
    });
  }
  // hide: the player whose eyes we look through
  update(g, dt, hide) {
    while (this.piles.length < g.droppings.length) {
      const d = makeDropping();
      this.piles.push(d);
      this.scene.add(d);
    }
    this.piles.forEach((d, i) => {
      const at = g.droppings[i];
      d.visible = !!at;
      if (at) d.position.set(at.x, at.y, at.z);
    });
    for (const m of this.all) {
      const spot = g.spotOf(m.team);
      m.mark.group.visible = !!spot;
      if (spot) {
        m.mark.group.position.set(spot.x, spot.y, spot.z);
        m.mark.group.rotation.y = facing[m.team];
        m.mark.pose(g.phase === 'live' ? Math.min(1, (g.time - g.liveAt) / RULES.mountAt) : 0, g.time);
      }
      const { group } = m,
        p = g.players.find((q) => q.alive && q.mount === m.team),
        free = !p && g.mounts.find((o) => o.team === m.team);
      if (p) {
        if (m.rider !== p) m.sy = undefined;
        m.rider = p;
        const k = Math.min(1, Math.hypot(p.vx, p.vz) / 5),
          s = (p === g.me && g.slip) || { x: 0, y: 0, z: 0 };
        m.stride += Math.hypot(p.vx, p.vz) * dt * 1.9;
        m.sy = m.sy === undefined || Math.abs(m.sy - p.y) > 1.2 || !p.ground ? p.y : m.sy + (p.y - m.sy) * Math.min(1, dt * 16);
        group.visible = !(p === hide && p.zoom);
        group.position.set(p.x + s.x, m.sy + s.y, p.z + s.z);
        group.rotation.set(0, p.yaw, 0);
        m.pose(m.stride, p.ground ? k : 0.5, p.crouch || 0, !!p.saddle, g.halted(p), !!p.barding);
      } else if (free) {
        m.rider = null;
        group.visible = true;
        group.position.set(free.x, free.y, free.z);
        group.rotation.set(0, free.yaw, 0);
        m.pose(0, 0, 0);
      } else if (m.rider && !m.rider.alive && m.rider.deadAt > 0 && g.players.includes(m.rider)) {
        // falls over with its rider and stays there
        const q = m.rider,
          k = 1 - (1 - Math.max(0, Math.min(1, (g.time - q.deadAt) / 0.5))) ** 2;
        group.visible = true;
        group.position.y = m.sy + k * 0.2;
        group.rotation.set(0, group.rotation.y, k * 1.5);
        m.pose(0, 0, 0);
      } else {
        m.rider = null;
        group.visible = false;
      }
    }
  }
}
