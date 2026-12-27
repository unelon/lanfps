// Lays the flat plan of a match around a ball, on the graphics card, with the same sums as sim/ball.js.
// Everything keeps its flat place in the scene. Only while it is drawn it is moved to where it is on the ball, as seen from the camera.
// It works for every material by itself, so models and effects never have to know. Turned off, nothing changes.
import * as THREE from 'three';
import { R, MID, toSpace, back } from '../sim/ball.js';

const U = { uBall: { value: new THREE.Vector3(MID, R, 0) }, uEye: { value: new THREE.Vector4(1, 0, 0, 1) }, uFoot: { value: new THREE.Vector3() } };
export const uniforms = U;
export const GLSL = /* glsl */ `
uniform vec3 uBall; // the middle of the plan, the radius, on or off
uniform vec4 uEye; // which way and how far round the ball the camera is
uniform vec3 uFoot; // the ground under the camera
vec3 ballTurn(vec3 d, vec2 e, float s, float c) {
  float f = dot(d.xz, e), g = f * c + d.y * s - f;
  return vec3(d.x + g * e.x, d.y * c - f * s, d.z + g * e.y);
}
vec3 ballPlace(vec3 p) {
  vec2 q = p.xz - uBall.x;
  float d = length(q), a = d / uBall.y, k = d > 1e-3 ? sin(a) / d : 1.0 / uBall.y, h = uBall.y + p.y;
  vec3 w = vec3(h * k * q.x, h * cos(a), h * k * q.y) - uBall.y * vec3(uEye.x * uEye.z, uEye.w, uEye.y * uEye.z);
  return ballTurn(w, uEye.xy, -uEye.z, uEye.w) + uFoot;
}
vec3 ballNormal(vec3 n, vec3 p) {
  vec2 q = p.xz - uBall.x;
  float d = length(q), a = d / uBall.y;
  vec2 e = d > 1e-3 ? q / d : vec2(1.0, 0.0);
  return ballTurn(ballTurn(n, e, sin(a), cos(a)), uEye.xy, -uEye.z, uEye.w);
}
`;
const C = THREE.ShaderChunk,
  on = 'uBall.z > 0.5 && isPerspectiveMatrix( projectionMatrix )', // the camera of the shadows sees the flat world
  put = (o, k, a, b) => {
    if (!o[k].includes(a)) throw new Error(`three.js has changed: ${k}`);
    o[k] = o[k].replace(a, b);
  };
C.project_vertex = C.project_vertex.replace(/\r/g, '');
put(
  C,
  'project_vertex',
  'mvPosition = modelViewMatrix * mvPosition;',
  `if ( ${on} ) mvPosition = viewMatrix * vec4( ballPlace( ( modelMatrix * mvPosition ).xyz ), 1.0 );
else mvPosition = modelViewMatrix * mvPosition;`,
);
C.defaultnormal_vertex += `
if ( ${on} ) {
  vec4 ballAt = vec4( position, 1.0 );
  #ifdef USE_INSTANCING
    ballAt = instanceMatrix * ballAt;
  #endif
  vec3 ballN = ( vec4( transformedNormal, 0.0 ) * viewMatrix ).xyz;
  transformedNormal = ( viewMatrix * vec4( ballNormal( ballN, ( modelMatrix * ballAt ).xyz ), 0.0 ) ).xyz;
}
`;
C.common += `\n#ifdef BALL\n${GLSL}\n#endif\n`;
put(
  THREE.ShaderLib.sprite,
  'vertexShader',
  'vec4 mvPosition = modelViewMatrix[ 3 ];',
  `vec4 mvPosition = ${on} ? viewMatrix * vec4( ballPlace( modelMatrix[ 3 ].xyz ), 1.0 ) : modelViewMatrix[ 3 ];`,
);
// for shaders that are written by hand: viewOf(place on the plan) instead of modelViewMatrix * place
export const VIEW = `${GLSL}
vec4 viewOf(vec3 p) {
  return uBall.z > 0.5 && projectionMatrix[2][3] == -1.0 ? viewMatrix * vec4(ballPlace((modelMatrix * vec4(p, 1.0)).xyz), 1.0) : modelViewMatrix * vec4(p, 1.0);
}
`;
export function bendable(shader) {
  if (shader.vertexShader.startsWith('#define BALL')) return;
  Object.assign(shader.uniforms, U);
  shader.vertexShader = '#define BALL\n' + shader.vertexShader;
}
// Every material bends, also one that sets an onBeforeCompile of its own
const M = THREE.Material.prototype,
  own = new WeakMap(),
  bends = new WeakMap();
Object.defineProperty(M, 'onBeforeCompile', {
  configurable: true,
  get() {
    return bends.get(this) || bendable;
  },
  set(f) {
    own.set(this, f);
    bends.set(this, function (shader, renderer) {
      bendable(shader);
      f.call(this, shader, renderer);
    });
  },
});
M.customProgramCacheKey = function () {
  return String(own.get(this) || '');
};

let active = false,
  eye = [MID, MID],
  foot = toSpace(MID, 0, MID);
// tell where the camera is. null turns the bending off
export function bendTo(cam) {
  active = !!cam;
  U.uBall.value.z = active ? 1 : 0;
  if (!active) return;
  const { x, z } = cam.position,
    u = x - MID,
    v = z - MID,
    d = Math.hypot(u, v);
  eye = [x, z];
  foot = toSpace(x, 0, z);
  if (d < 1e-5) U.uEye.value.set(1, 0, 0, 1);
  else U.uEye.value.set(u / d, v / d, Math.sin(d / R), Math.cos(d / R));
  U.uFoot.value.set(x, 0, z);
}
// for things that are drawn on their own, such as your hands
export const pause = (yes) => {
  U.uBall.value.z = active && !yes ? 1 : 0;
};
// where a place on the plan is on the screen's side of things
export function bent(x, y, z) {
  if (!active) return [x, y, z];
  const p = toSpace(x, y, z),
    d = back(eye[0], eye[1], [p[0] - foot[0], p[1] - foot[1], p[2] - foot[2]]);
  return [d[0] + eye[0], d[1], d[2] + eye[1]];
}
// a mark for a place behind the horizon is lifted until it can be seen
export function lifted(x, y, z) {
  if (!active) return y;
  const a = toSpace(x, 0, z),
    k = (a[0] * foot[0] + a[1] * foot[1] + a[2] * foot[2]) / (R * R); // the cosine of how far round it is
  return Math.max(y, R * (1 / Math.max(0.12, k) - 1) + 3);
}
// things are left out when they are off the screen. That has to be judged where they are drawn
const ball = new THREE.Sphere(),
  F = THREE.Frustum.prototype,
  seen = F.intersectsObject,
  sprite = F.intersectsSprite;
F.intersectsObject = function (o) {
  if (seen.call(this, o)) return true;
  if (!active) return false;
  const g = o.geometry;
  if (!g) return false;
  if (!g.boundingSphere) g.computeBoundingSphere();
  ball.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
  ball.center.set(...bent(ball.center.x, ball.center.y, ball.center.z));
  ball.radius = ball.radius * 1.2 + 0.3;
  return this.intersectsSphere(ball);
};
F.intersectsSprite = function (o) {
  return active || sprite.call(this, o);
};
