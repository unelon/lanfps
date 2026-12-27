// Static collision world: rays, boxes and player movement against axis-aligned boxes.
import { buildMap, GW as N, GH as M, CELL as S } from './map.js';
const EPS = 1e-3;

export class World {
  constructor(map = buildMap(), pick = (b) => b.c) {
    this.map = map;
    this.boxes = map.boxes.filter(pick);
    this.cells = Array.from({ length: N * M }, () => []);
    this.stamp = new Int32Array(this.boxes.length);
    this.tick = 0;
    this.boxes.forEach((b, i) => {
      for (let z = Math.max(0, Math.floor(b.z0 / S)); z <= Math.min(M - 1, Math.floor((b.z1 - 1e-6) / S)); z++)
        for (let x = Math.max(0, Math.floor(b.x0 / S)); x <= Math.min(N - 1, Math.floor((b.x1 - 1e-6) / S)); x++) this.cells[z * N + x].push(i);
    });
    this.hit = { t: 0, nx: 0, ny: 0, nz: 0, box: null };
    this.fixed = this.boxes.length; // everything after this was built during a match
    this.spare = [];
  }
  // the cells a box stands in
  _cells(b, f) {
    for (let z = Math.max(0, Math.floor(b.z0 / S)); z <= Math.min(M - 1, Math.floor((b.z1 - 1e-6) / S)); z++)
      for (let x = Math.max(0, Math.floor(b.x0 / S)); x <= Math.min(N - 1, Math.floor((b.x1 - 1e-6) / S)); x++) f(this.cells[z * N + x]);
  }
  // put a box into the world, and take it out again
  add(b) {
    const i = this.spare.length ? this.spare.pop() : this.boxes.length;
    b.at = i;
    this.boxes[i] = b;
    if (i >= this.stamp.length) {
      const s = new Int32Array(this.stamp.length + 256);
      s.set(this.stamp);
      this.stamp = s;
    }
    this._cells(b, (c) => c.push(i));
    return b;
  }
  remove(b) {
    if (this.boxes[b.at] !== b) return;
    this._cells(b, (c) => {
      const k = c.indexOf(b.at);
      if (k >= 0) c.splice(k, 1);
    });
    this.boxes[b.at] = null;
    this.spare.push(b.at);
  }
  // only the map itself is left
  sweep() {
    for (let i = this.fixed; i < this.boxes.length; i++) if (this.boxes[i]) this.remove(this.boxes[i]);
    this.boxes.length = this.fixed;
    this.spare = [];
  }
  // the highest top under a footprint, no higher than y
  under(x0, z0, x1, z1, y, not = null) {
    let top = null;
    this._cells({ x0, z0, x1, z1 }, (c) => {
      for (const i of c) {
        const b = this.boxes[i];
        if (b !== not && x0 < b.x1 && x1 > b.x0 && z0 < b.z1 && z1 > b.z0 && b.y1 <= y && (top === null || b.y1 > top)) top = b.y1;
      }
    });
    return top;
  }

  // Nearest hit along a ray, or null. The returned object is reused between calls.
  ray(ox, oy, oz, dx, dy, dz, max, any = false, skip = null) {
    const tk = ++this.tick,
      h = this.hit;
    let cx = Math.floor(ox / S),
      cz = Math.floor(oz / S);
    const sx = dx > 0 ? 1 : -1,
      sz = dz > 0 ? 1 : -1;
    const ix = Math.abs(dx) < 1e-9 ? 1e9 : 1 / dx,
      iy = Math.abs(dy) < 1e-9 ? 1e9 : 1 / dy,
      iz = Math.abs(dz) < 1e-9 ? 1e9 : 1 / dz;
    let tx = Math.abs(dx) < 1e-9 ? Infinity : ((cx + (sx > 0 ? 1 : 0)) * S - ox) * ix;
    let tz = Math.abs(dz) < 1e-9 ? Infinity : ((cz + (sz > 0 ? 1 : 0)) * S - oz) * iz;
    const ddx = Math.abs(S * ix),
      ddz = Math.abs(S * iz);
    let best = max,
      bi = -1,
      bax = 0,
      t = 0;
    while (t <= best) {
      if (cx < 0 || cz < 0 || cx >= N || cz >= M) break;
      const list = this.cells[cz * N + cx];
      for (let q = 0; q < list.length; q++) {
        const i = list[q];
        if (this.stamp[i] === tk) continue;
        this.stamp[i] = tk;
        const b = this.boxes[i];
        if (b === skip) continue;
        let t0 = (b.x0 - ox) * ix,
          t1 = (b.x1 - ox) * ix,
          lo,
          hi,
          ax = 0;
        if (t0 > t1) {
          lo = t1;
          hi = t0;
        } else {
          lo = t0;
          hi = t1;
        }
        t0 = (b.y0 - oy) * iy;
        t1 = (b.y1 - oy) * iy;
        if (t0 > t1) {
          const s = t0;
          t0 = t1;
          t1 = s;
        }
        if (t0 > lo) {
          lo = t0;
          ax = 1;
        }
        if (t1 < hi) hi = t1;
        t0 = (b.z0 - oz) * iz;
        t1 = (b.z1 - oz) * iz;
        if (t0 > t1) {
          const s = t0;
          t0 = t1;
          t1 = s;
        }
        if (t0 > lo) {
          lo = t0;
          ax = 2;
        }
        if (t1 < hi) hi = t1;
        if (hi < lo || lo < 0 || lo >= best) continue;
        best = lo;
        bi = i;
        bax = ax;
        if (any) {
          h.t = lo;
          h.box = b;
          return h;
        }
      }
      if (tx < tz) {
        t = tx;
        tx += ddx;
        cx += sx;
      } else {
        t = tz;
        tz += ddz;
        cz += sz;
      }
    }
    if (bi < 0) return null;
    h.t = best;
    h.box = this.boxes[bi];
    h.nx = h.ny = h.nz = 0;
    if (bax === 0) h.nx = -Math.sign(dx);
    else if (bax === 1) h.ny = -Math.sign(dy);
    else h.nz = -Math.sign(dz);
    return h;
  }
  // Is the straight line between two points clear?
  clear(ax, ay, az, bx, by, bz) {
    const dx = bx - ax,
      dy = by - ay,
      dz = bz - az,
      l = Math.hypot(dx, dy, dz);
    if (l < 1e-4) return true;
    return !this.ray(ax, ay, az, dx / l, dy / l, dz / l, l - 0.01, true);
  }
  overlap(x0, y0, z0, x1, y1, z1) {
    const a = Math.max(0, Math.floor(x0 / S)),
      b = Math.min(N - 1, Math.floor(x1 / S));
    const c = Math.max(0, Math.floor(z0 / S)),
      d = Math.min(M - 1, Math.floor(z1 / S));
    for (let z = c; z <= d; z++)
      for (let x = a; x <= b; x++) {
        const list = this.cells[z * N + x];
        for (let q = 0; q < list.length; q++) {
          const o = this.boxes[list[q]];
          if (x0 < o.x1 && x1 > o.x0 && y0 < o.y1 && y1 > o.y0 && z0 < o.z1 && z1 > o.z0) return o;
        }
      }
    return null;
  }
  solidAt(x, y, z) {
    return this.overlap(x - 1e-4, y - 1e-4, z - 1e-4, x + 1e-4, y + 1e-4, z + 1e-4);
  }
  body(p, x, y, z, h) {
    const r = p.r;
    return this.overlap(x - r, y, z - r, x + r, y + h, z + r);
  }

  _axis(p, ax, d) {
    if (!d) return false;
    const n = { x: p.x, y: p.y, z: p.z };
    n[ax] += d;
    let hit = false;
    for (let i = 0; i < 4; i++) {
      const o = this.body(p, n.x, n.y, n.z, p.h);
      if (!o) break;
      hit = true;
      if (ax === 'x') n.x = d > 0 ? o.x0 - p.r - EPS : o.x1 + p.r + EPS;
      else if (ax === 'z') n.z = d > 0 ? o.z0 - p.r - EPS : o.z1 + p.r + EPS;
      else n.y = d > 0 ? o.y0 - p.h - EPS : o.y1 + EPS;
    }
    if (hit && this.body(p, n.x, n.y, n.z, p.h)) return true;
    p[ax] = n[ax];
    return hit;
  }
  // Move a body {x,y,z,vx,vy,vz,r,h,ground} for dt seconds with sliding and step-up.
  move(p, dt, step = 0.46) {
    const dist = Math.max(Math.abs(p.vx), Math.abs(p.vy), Math.abs(p.vz)) * dt;
    const n = Math.min(12, Math.max(1, Math.ceil(dist / 0.25))),
      s = dt / n;
    p.stepped = 0;
    for (let i = 0; i < n; i++) {
      const ox = p.x,
        oy = p.y,
        oz = p.z;
      let hx = this._axis(p, 'x', p.vx * s),
        hz = this._axis(p, 'z', p.vz * s);
      if ((hx || hz) && p.ground) {
        const ax = p.x,
          az = p.z;
        p.x = ox;
        p.z = oz;
        if (!this.body(p, ox, oy + step, oz, p.h)) {
          p.y = oy + step;
          const sx = this._axis(p, 'x', p.vx * s),
            sz = this._axis(p, 'z', p.vz * s);
          this._axis(p, 'y', -step - 0.01);
          const gain = Math.hypot(p.x - ox, p.z - oz),
            flat = Math.hypot(ax - ox, az - oz);
          if (gain > flat + 1e-4) {
            p.stepped += p.y - oy;
            hx = sx;
            hz = sz;
          } else {
            p.x = ax;
            p.y = oy;
            p.z = az;
          }
        } else {
          p.x = ax;
          p.z = az;
        }
      }
      if (hx) p.vx = 0;
      if (hz) p.vz = 0;
      const hy = this._axis(p, 'y', p.vy * s);
      const was = p.ground;
      if (hy) {
        if (p.vy <= 0) {
          p.landed = !was ? -p.vy : 0;
          p.ground = true;
        }
        p.vy = 0;
      } else p.ground = false;
      // stay glued when walking down stairs
      if (was && !p.ground && p.vy <= 0) {
        const y = p.y;
        if (this._axis(p, 'y', -step)) {
          p.stepped += p.y - y;
          p.ground = true;
          p.vy = 0;
        } else p.y = y;
      }
    }
  }
}
