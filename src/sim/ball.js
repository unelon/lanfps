// A round world for rules that think the ground is flat.
// The match is played on a flat plan. Here is how that plan lies on a ball: distances from the middle of the plan are kept,
// and heights point away from the centre of the ball. The picture (render/bend.js) uses exactly the same sums, so what you aim at is what you hit.
export const R = 100, // metres from the centre of the planet to the ground
  MID = 132; // the middle of the plan, in x and in z

const len = Math.hypot;
// a place on the plan, in space. The middle of the plan is at the top of the ball
export function toSpace(x, y, z) {
  const u = x - MID,
    v = z - MID,
    d = len(u, v),
    a = d / R,
    k = d > 1e-6 ? Math.sin(a) / d : 1 / R;
  return [(R + y) * k * u, (R + y) * Math.cos(a), (R + y) * k * v];
}
export function toPlan(X, Y, Z) {
  const h = len(X, Z),
    r = len(h, Y),
    k = h > 1e-9 ? (Math.atan2(h, Y) * R) / h : R / r;
  return [MID + X * k, r - R, MID + Z * k];
}
// a direction as someone standing at x, z sees it, turned into a direction in space, and back
export function out(x, z, [a, b, c]) {
  const u = x - MID,
    v = z - MID,
    d = len(u, v);
  if (d < 1e-6) return [a, b, c];
  const ex = u / d,
    ez = v / d,
    s = Math.sin(d / R),
    k = Math.cos(d / R),
    f = a * ex + c * ez,
    g = f * k + b * s - f;
  return [a + g * ex, b * k - f * s, c + g * ez];
}
export function back(x, z, [a, b, c]) {
  const u = x - MID,
    v = z - MID,
    d = len(u, v);
  if (d < 1e-6) return [a, b, c];
  const ex = u / d,
    ez = v / d,
    s = Math.sin(d / R),
    k = Math.cos(d / R),
    f = a * ex + c * ez,
    g = f * k - b * s - f;
  return [a + g * ex, b * k + f * s, c + g * ez];
}
// how fast something moves over the plan when it really moves with speed v, and back
function stretch(x, y, z, [a, b, c], undo) {
  const u = x - MID,
    v = z - MID,
    d = len(u, v),
    lift = R / (R + y);
  let k = d > 1e-6 ? d / R / Math.sin(d / R) : 1,
    l = lift;
  if (undo) {
    k = 1 / k;
    l = 1 / l;
  }
  if (d < 1e-6) return [a * l, b, c * l];
  const ex = u / d,
    ez = v / d,
    f = a * ex + c * ez;
  return [(f * ex + (a - f * ex) * k) * l, b, (f * ez + (c - f * ez) * k) * l];
}
export const toSpeed = (x, y, z, v) => stretch(x, y, z, v, false);
// the same straight flight, seen from a little farther on
export function carry(x, y, z, X, Y, Z, v) {
  return stretch(X, Y, Z, back(X, Z, out(x, z, stretch(x, y, z, v, true))), false);
}
// where to look from one place to see another: [yaw, pitch]
export function sight(x, y, z, X, Y, Z) {
  const a = toSpace(x, y, z),
    b = toSpace(X, Y, Z),
    d = back(x, z, [b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
  return [Math.atan2(-d[0], -d[2]), Math.atan2(d[1], len(d[0], d[2]))];
}
// A straight line through space, from x, y, z in direction d. at(t) is a place on the plan after t metres
export function line(x, y, z, d) {
  const o = toSpace(x, y, z),
    D = out(x, z, d);
  return (t) => toPlan(o[0] + D[0] * t, o[1] + D[1] * t, o[2] + D[2] * t);
}
const STEP = 5; // metres: on pieces this short, the plan is as good as straight
// goes along a straight line piece by piece. f(place, direction, length, metres so far) stops it by returning something
export function along(at, from, to, f) {
  let p = at(from);
  for (let t = from; t < to - 1e-6;) {
    const n = Math.min(to, t + STEP),
      q = at(n),
      dx = q[0] - p[0],
      dy = q[1] - p[1],
      dz = q[2] - p[2],
      l = len(dx, dy, dz) || 1e-6,
      r = f(p, [dx / l, dy / l, dz / l], l, t, (n - t) / l);
    if (r) return r;
    p = q;
    t = n;
  }
  return null;
}
// can two places see each other? The ball itself is often in the way
export function clear(world, straight, ax, ay, az, bx, by, bz) {
  if (Math.abs(ax - bx) + Math.abs(az - bz) < 4) return straight.call(world, ax, ay, az, bx, by, bz);
  const a = toSpace(ax, ay, az),
    b = toSpace(bx, by, bz),
    d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    l = len(...d),
    t = Math.max(0, Math.min(1, -(a[0] * d[0] + a[1] * d[1] + a[2] * d[2]) / (l * l)));
  if (len(a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t) < R - 0.05) return false;
  const n = Math.ceil(l / STEP);
  let p = [ax, ay, az];
  for (let i = 1; i <= n; i++) {
    const q = i === n ? [bx, by, bz] : toPlan(a[0] + (d[0] * i) / n, a[1] + (d[1] * i) / n, a[2] + (d[2] * i) / n);
    if (!straight.call(world, ...p, ...q)) return false;
    p = q;
  }
  return true;
}
