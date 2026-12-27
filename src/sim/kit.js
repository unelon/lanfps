// Building kit for maps: a plan of 2 m cells is carved out of solid ground, then furnished with boxes.
// GW and GH are the size of the map in cells. A map that needs more room exports its own size.
export const CELL = 2;
export let GW = 48,
  GH = 44;
export const resize = ([w, h] = [48, 44]) => {
  GW = w;
  GH = h;
};
export class Kit {
  constructor(carves, deep = -3) {
    this.carves = carves;
    this.deep = deep;
    this.ladders = [];
    this.boxes = [];
    const open = (this.open = new Int16Array(GW * GH).fill(-1));
    carves.forEach(([, r], i) => {
      for (let z = r[1]; z < r[3]; z++) for (let x = r[0]; x < r[2]; x++) open[z * GW + x] = i;
    });
    this.isOpen = (x, z) => x >= 0 && z >= 0 && x < GW && z < GH && open[z * GW + x] >= 0;
    this.wallH = new Float32Array(GW * GH).fill(7);
    this.wallM = new Array(GW * GH).fill('wall');
  }
  // m: material (see render/scenery.js), c: collides, v: visible, k: 'wood' lets shots through
  box(x0, y0, z0, x1, y1, z1, m, o = {}) {
    const b = { x0, y0, z0, x1, y1, z1, m, c: true, v: true, ...o };
    this.boxes.push(b);
    return b;
  }
  at(cx, cz, y, w, h, d, m, o) {
    return this.box(cx - w / 2, y, cz - d / 2, cx + w / 2, y + h, cz + d / 2, m, o);
  }
  // floors, merged into runs. The seventh field of a carve gives the ground its own side material
  floors(side = 'wall') {
    const { open, box } = this;
    this.carves.forEach(([, , h, mat], i) => {
      const used = new Set();
      for (let z = 0; z < GH; z++)
        for (let x = 0; x < GW; x++) {
          const k = z * GW + x;
          if (open[k] !== i || used.has(k)) continue;
          let x1 = x;
          while (x1 < GW && open[z * GW + x1] === i && !used.has(z * GW + x1) && x1 - x < 14) x1++;
          let z1 = z + 1;
          grow: while (z1 < GH && z1 - z < 14) {
            for (let q = x; q < x1; q++) if (open[z1 * GW + q] !== i || used.has(z1 * GW + q)) break grow;
            z1++;
          }
          for (let a = z; a < z1; a++) for (let q = x; q < x1; q++) used.add(a * GW + q);
          box.call(this, x * 2, this.deep, z * 2, x1 * 2, h, z1 * 2, mat, { side: this.carves[i][5] || side, floor: true });
        }
    });
  }
  style(r, h, m) {
    for (let z = r[1]; z < r[3]; z++)
      for (let x = r[0]; x < r[2]; x++) {
        this.wallH[z * GW + x] = h;
        this.wallM[z * GW + x] = m;
      }
  }
  // solid cells that touch an open one become walls
  walls() {
    const { isOpen, wallH, wallM } = this,
      solid = (this.solid = []);
    for (let z = 0; z < GH; z++)
      for (let x = 0; x < GW; x++) {
        let near = false;
        if (!isOpen(x, z)) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) near ||= isOpen(x + a, z + b);
        solid.push(near);
      }
    const used = new Set();
    for (let z = 0; z < GH; z++)
      for (let x = 0; x < GW; x++) {
        const k = z * GW + x;
        if (!solid[k] || used.has(k)) continue;
        const same = (q) => solid[q] && !used.has(q) && wallH[q] === wallH[k] && wallM[q] === wallM[k];
        let x1 = x;
        while (x1 < GW && same(z * GW + x1) && x1 - x < 14) x1++;
        let z1 = z + 1;
        if (x1 - x === 1) while (z1 < GH && same(z1 * GW + x) && z1 - z < 14) z1++;
        for (let a = z; a < z1; a++) for (let q = x; q < x1; q++) used.add(a * GW + q);
        this.box(x * 2, this.deep, z * 2, x1 * 2, wallH[k], z1 * 2, wallM[k], { wall: true });
      }
  }
  // rises from h0 at the low coordinate to h1 at the high one
  stairs(x0, z0, x1, z1, axis, h0, h1, m) {
    const n = Math.round(Math.abs(h1 - h0) / 0.24),
      len = (axis === 'x' ? x1 - x0 : z1 - z0) / n,
      base = Math.min(h0, h1),
      up = h1 > h0;
    for (let i = 0; i < n; i++) {
      const h = base + 0.24 * (up ? i + 1 : n - i);
      if (axis === 'x') this.box(x0 + i * len, base - 0.2, z0, x0 + (i + 1) * len, h, z1, m);
      else this.box(x0, base - 0.2, z0 + i * len, x1, h, z0 + (i + 1) * len, m);
    }
  }
  // a flat slab with holes in it. holes: [x0, z0, x1, z1]
  plate(x0, z0, x1, z1, y0, y1, m, holes = [], o = {}) {
    const h = holes.find((q) => q[0] < x1 && q[2] > x0 && q[1] < z1 && q[3] > z0);
    if (!h) {
      if (x1 - x0 > 0.01 && z1 - z0 > 0.01) this.box(x0, y0, z0, x1, y1, z1, m, o);
      return;
    }
    const a = Math.max(x0, h[0]),
      b = Math.max(z0, h[1]),
      c = Math.min(x1, h[2]),
      d = Math.min(z1, h[3]);
    this.plate(x0, z0, x1, b, y0, y1, m, holes, o);
    this.plate(x0, d, x1, z1, y0, y1, m, holes, o);
    this.plate(x0, b, a, d, y0, y1, m, holes, o);
    this.plate(c, b, x1, d, y0, y1, m, holes, o);
  }
  // A thin wall along x or z with a skin on each side. gaps: [from, to, top, bottom = y0] along the wall. m0 faces the low side, m1 the high one.
  screen(axis, at, from, to, y0, y1, m0, m1, gaps = [], t = 0.2, t1 = t) {
    const put = (a, b, lo, hi) => {
      if (b - a < 0.01 || hi - lo < 0.01) return;
      for (const [u, v, m] of [
        [at - t, at, m0],
        [at, at + t1, m1],
      ])
        axis === 'x' ? this.box(a, lo, u, b, hi, v, m) : this.box(u, lo, a, v, hi, b, m);
    };
    let p = from;
    for (const [a, b, top, bot = y0] of [...gaps].sort((q, r) => q[0] - r[0])) {
      put(p, a, y0, y1);
      put(a, b, y0, bot);
      put(a, b, top, y1);
      p = b;
    }
    put(p, to, y0, y1);
  }
  // rungs on a wall at x, z that faces nx, nz
  ladder(x, z, nx, nz, y0, y1) {
    this.ladders.push({ x, z, nx, nz, y0, y1 });
  }
  finish() {
    return {
      boxes: this.boxes,
      ladders: this.ladders,
      open: this.open,
      isOpen: this.isOpen,
      carves: this.carves,
      solid: this.solid,
      wallH: this.wallH,
      wallM: this.wallM,
    };
  }
}
export const zonesOf = (carves) => carves.map(([name, r]) => ({ name, x0: r[0] * 2, z0: r[1] * 2, x1: r[2] * 2, z1: r[3] * 2 }));
export const toSun = (x, y, z) => {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
};
