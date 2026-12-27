// Walk graph sampled from the collision world, with A* on top.
import { GW, GH, map } from './map.js';
import { Cover } from './cover.js';
let W, H;
const R = 0.42,
  TALL = 1.8;

export class Nav {
  constructor(world, seeds) {
    this.world = world;
    W = GW * 2;
    H = GH * 2;
    const cols = Array.from({ length: W * H }, () => []);
    const nodes = [];
    for (let z = 0; z < H; z++)
      for (let x = 0; x < W; x++) {
        const px = x + 0.5,
          pz = z + 0.5,
          tops = new Set();
        const list = world.cells[(z >> 1) * GW + (x >> 1)];
        for (const i of list) {
          const b = world.boxes[i];
          if (px + 0.2 > b.x0 && px - 0.2 < b.x1 && pz + 0.2 > b.z0 && pz - 0.2 < b.z1 && b.y1 < (map.top ?? 4)) tops.add(Math.round(b.y1 * 1000) / 1000);
        }
        for (const y of tops) {
          if (world.overlap(px - R, y + 0.3, pz - R, px + R, y + TALL, pz + R)) continue;
          if (world.overlap(px - 0.1, y + 0.01, pz - 0.1, px + 0.1, y + 0.3, pz + 0.1)) continue;
          const n = { i: nodes.length, x: px, y, z: pz, e: [], c: [] };
          nodes.push(n);
          cols[z * W + x].push(n);
        }
      }
    const link = (a, cx, cz, dx, dz) => {
      if (cx < 0 || cz < 0 || cx >= W || cz >= H) return;
      for (const b of cols[cz * W + cx]) {
        const dy = b.y - a.y;
        if (dy > 0.5 || dy < -2.6) continue;
        const top = Math.max(a.y, b.y),
          mx = (a.x + b.x) / 2,
          mz = (a.z + b.z) / 2;
        if (world.overlap(mx - R, top + 0.35, mz - R, mx + R, top + TALL, mz + R)) continue;
        if (dy < -0.6 && world.overlap(b.x - 0.1, b.y + 0.1, b.z - 0.1, b.x + 0.1, a.y + 1.5, b.z + 0.1)) continue; // a floor in between
        if (dx && dz) {
          const s1 = cols[(a.z - 0.5) << 0 === cz ? 0 : (a.z - 0.5) * W + cx],
            s2 = cols[cz * W + (a.x - 0.5)];
          if (!s1?.some((n) => Math.abs(n.y - a.y) < 0.6) || !s2?.some((n) => Math.abs(n.y - a.y) < 0.6)) continue;
        }
        a.e.push(b.i);
        a.c.push(Math.hypot(dx, dz) + (dy < -0.6 ? 4 : 0));
      }
    };
    for (const n of nodes) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (dx || dz) link(n, n.x - 0.5 + dx, n.z - 0.5 + dz, dx, dz);
    this.nodes = nodes;
    this.cols = cols;
    // ladders join two floors
    for (const l of world.map.ladders || []) {
      const at = (k, y) => cols[Math.floor(l.z + l.nz * k) * W + Math.floor(l.x + l.nx * k)].find((n) => Math.abs(n.y - y) < 0.3),
        a = at(0.5, l.y0),
        b = at(-0.5, l.y1);
      if (!a || !b) {
        this.broken = l;
        continue;
      }
      a.e.push(b.i);
      a.c.push(22);
      b.e.push(a.i);
      b.c.push(24);
    }
    // keep only what can be reached from the spawns
    const ok = new Uint8Array(nodes.length),
      q = [];
    for (const [x, z] of seeds) {
      const n = this.near(x, 0, z);
      if (n && !ok[n.i]) {
        ok[n.i] = 1;
        q.push(n.i);
      }
    }
    while (q.length)
      for (const j of nodes[q.pop()].e)
        if (!ok[j]) {
          ok[j] = 1;
          q.push(j);
        }
    this.ok = ok;
    for (let i = 0; i < cols.length; i++) cols[i] = cols[i].filter((n) => ok[n.i]);
    // hug walls less
    this.pen = new Float32Array(nodes.length);
    for (const n of nodes) this.pen[n.i] = Math.max(0, 8 - n.e.length) * 0.13;
    const L = nodes.length;
    this.g = new Float32Array(L);
    this.f = new Float32Array(L);
    this.from = new Int32Array(L);
    this.seen = new Int32Array(L);
    this.done = new Int32Array(L);
    this.run = 0;
    this.heap = new Int32Array(L * 4);
    this.cover = new Cover(this);
  }
  // the ground under a point on the plan, whatever its height
  ground(x, z, y) {
    if (y !== undefined || map.levels) return this.near(x, y ?? 0, z);
    const c = this.cols[Math.floor(z) * W + Math.floor(x)];
    return c?.length ? c.reduce((a, b) => (b.y < a.y ? b : a)) : this.near(x, 0, z);
  }
  near(x, y, z) {
    let best = null,
      bd = 1e9;
    const cx = Math.floor(x),
      cz = Math.floor(z);
    for (let r = 0; r <= 4; r++) {
      for (let a = -r; a <= r; a++)
        for (let b = -r; b <= r; b++) {
          if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
          const X = cx + b,
            Z = cz + a;
          if (X < 0 || Z < 0 || X >= W || Z >= H) continue;
          for (const n of this.cols[Z * W + X]) {
            const d = Math.hypot(n.x - x, n.z - z) + Math.abs(n.y - y) * 2.2;
            if (d < bd) {
              bd = d;
              best = n;
            }
          }
        }
      if (best && r >= 1 && bd < r + 1) break;
    }
    return best;
  }
  // salt gives each bot its own taste in routes. foes: open ground in front of them costs extra
  path(a, b, salt = 0, spice = 0, foes = null) {
    const s = this.near(a.x, a.y, a.z),
      e = this.near(b.x, b.y ?? 0, b.z);
    if (!s || !e) return null;
    const { nodes, g, f, from, seen, done, heap, pen } = this,
      run = ++this.run;
    let n = 0;
    const push = (i) => {
      let c = n++;
      while (c > 0) {
        const p = (c - 1) >> 1;
        if (f[heap[p]] <= f[i]) break;
        heap[c] = heap[p];
        c = p;
      }
      heap[c] = i;
    };
    const pop = () => {
      const top = heap[0],
        last = heap[--n];
      let c = 0;
      for (;;) {
        let k = c * 2 + 1;
        if (k >= n) break;
        if (k + 1 < n && f[heap[k + 1]] < f[heap[k]]) k++;
        if (f[heap[k]] >= f[last]) break;
        heap[c] = heap[k];
        c = k;
      }
      heap[c] = last;
      return top;
    };
    g[s.i] = 0;
    f[s.i] = 0;
    from[s.i] = -1;
    seen[s.i] = run;
    push(s.i);
    while (n) {
      const i = pop();
      if (done[i] === run) continue;
      done[i] = run;
      if (i === e.i) {
        const out = [];
        for (let k = i; k >= 0; k = from[k]) out.push(nodes[k]);
        return out.reverse();
      }
      const nd = nodes[i];
      for (let q = 0; q < nd.e.length; q++) {
        const j = nd.e[q];
        if (done[j] === run) continue;
        const o = nodes[j];
        let c = nd.c[q] + pen[j];
        if (spice) c += spice * (0.5 + 0.5 * Math.sin(o.x * 0.31 + salt * 7.1) * Math.sin(o.z * 0.27 + salt * 3.3));
        if (foes)
          for (const t of foes) {
            const dx = t.x - o.x,
              dz = t.z - o.z,
              d = Math.hypot(dx, dz);
            if (d < 20) c += (this.cover.side(j, dx, dz) ? 0.3 : 2.2) * (1 - d / 22);
          }
        const v = g[i] + c;
        if (seen[j] === run && v >= g[j]) continue;
        seen[j] = run;
        g[j] = v;
        from[j] = i;
        f[j] = v + Math.hypot(o.x - e.x, o.z - e.z);
        if (n < heap.length) push(j);
      }
    }
    return null;
  }
  // Can you walk straight from a to b?
  straight(a, b) {
    const d = Math.hypot(b.x - a.x, b.z - a.z),
      n = Math.ceil(d / 0.4);
    let y = a.y;
    const sx = ((b.z - a.z) / (d || 1)) * 0.3,
      sz = (-(b.x - a.x) / (d || 1)) * 0.3;
    for (let i = 1; i <= n; i++) {
      const t = i / n,
        x = a.x + (b.x - a.x) * t,
        z = a.z + (b.z - a.z) * t;
      let ny = null;
      for (const s of [-1, 1]) {
        const c = this.cols[Math.floor(z + sz * s) * W + Math.floor(x + sx * s)];
        if (!c) return false;
        const m = c.find((o) => Math.abs(o.y - y) < 0.55);
        if (!m) return false;
        ny = m.y;
      }
      y = ny;
    }
    return Math.abs(y - b.y) < 0.6;
  }
}
