// Animals from the shop. They are mounts like the horses (see "mounts" in game.js), with p.mount set to their name instead of a team.
// Unlike the horses they are yours from the moment you pay, and they stay with you as long as you live.
// speed: next to running. tall: how high the top of the rider is. hp: what it takes before the rider can be hurt
export const ANIMAL = {
  goat: { speed: 1.3, tall: 2.35 },
  elephant: { speed: 1.5, tall: 2.85, hp: 300, head: { out: 1.05, up: 1.5, r: 0.4 }, body: { r: 0.6, h: 1.35 } },
  pelican: { speed: 1, tall: 2.35, fly: true },
};
// the anti-gravity kit: 700 is how things are, 100 is almost floating
export const GRAVITY = { low: 100, high: 700, step: 100 };
const ROOM = 11; // how far above the highest place on the map anyone gets

export const animals = {
  flying: (p) => !p.ground && !!ANIMAL[p.mount]?.fly,
  // what buying one does
  adopt(p, id) {
    if (p.mount && p.mount !== id) this.getOff(p);
    p.mount = id;
    p.guard = 0;
    p.beast = ANIMAL[id].hp || 0;
    p.keeper = p;
    this.emit('ride', { p });
  },
  // a new round: whoever got off to plant or defuse, and lived, has their animal back
  homecoming() {
    for (const { team, owner, beast } of this.mounts)
      if (ANIMAL[team] && owner?.alive && !ANIMAL[owner.mount]) Object.assign(owner, { mount: team, beast, keeper: owner });
  },
  // the elephant takes everything until it falls. Returns what is left for the rider
  tank(q, p, n, how, part) {
    const k = Math.min(q.beast, n);
    q.beast -= k;
    if (p && p !== q) this.credit(p).dealt += k;
    if (!q.beast) {
      this.emit('felled', { q, kind: q.mount, x: q.x, y: q.y, z: q.z, yaw: q.yaw });
      q.mount = null;
    }
    if (k === n) {
      this.emit('hurt', { q, p, n: k, how, part });
      if (q.brain) q.brain.wasHit(p, how);
    }
    return n - k;
  },
  // does a line meet the elephant? The head counts double
  rayAnimal(q, ox, oy, oz, dx, dy, dz, max, fat, cyl) {
    const A = ANIMAL[q.mount];
    if (!A?.head || !(q.beast > 0)) return null;
    const { out, up, r } = A.head,
      x = q.x - Math.sin(q.yaw) * out - ox,
      y = q.y + up - oy,
      z = q.z - Math.cos(q.yaw) * out - oz,
      b = x * dx + y * dy + z * dz,
      D = b * b - (x * x + y * y + z * z) + (r + fat) ** 2;
    let best = null;
    const t = b - Math.sqrt(Math.max(0, D));
    if (D >= 0 && t >= 0 && t < max) best = { t, part: 'trunk' };
    const c = cyl(A.body.r + fat, q.y, q.y + A.body.h);
    if (c !== null && (!best || c < best.t)) best = { t: c, part: 'beast' };
    return best;
  },
  // how strongly the ground pulls at p
  weight: (p) => (p.anti ? p.grav / GRAVITY.high : 1),
  setGrav(p, v) {
    if (!p.anti || !Number.isFinite(v)) return;
    const was = p.grav;
    p.grav = Math.max(GRAVITY.low, Math.min(GRAVITY.high, Math.round(v / GRAVITY.step) * GRAVITY.step));
    if (p.grav !== was) this.emit('grav', { p });
  },
  // wings: jump is up, crouch is down, and without either it stays at the same height
  flap(p, c, max, dt) {
    const want = this.phase === 'freeze' ? 0 : ((c.jump ? 1 : 0) - (c.duck ? 1 : 0)) * max * 0.75;
    p.vy += (want - p.vy) * Math.min(1, dt * 7);
  },
  // nobody leaves the map through the air
  fence(p, ox, oz, top = 6) {
    if (p.ground) return;
    if (p.y > top + ROOM) {
      p.y = top + ROOM;
      p.vy = Math.min(0, p.vy);
    }
    const floor = (x, z) => this.world.under(x - 0.3, z - 0.3, x + 0.3, z + 0.3, p.y + 0.6) !== null;
    if ((p.x !== ox || p.z !== oz) && !floor(p.x, p.z) && floor(ox, oz)) {
      p.x = ox;
      p.z = oz;
      p.vx = p.vz = 0;
    }
  },
};
