// The look of the planet: a drawn face around a ball, with hair, ears, a shirt collar and a sky. All of it is made here, in code.
import * as THREE from 'three';
import { R, MID, back } from '../sim/ball.js';
import { EDGE, EYE, height, hairy, open, browLine, mouthLine, props, sunDir } from '../sim/maps/planet.js';
import { bendTo, bendable, uniforms, GLSL } from './bend.js';

const HAIR = 0x2b1c15,
  CLOTH = 0xe9d8c0;
let seed = 11;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
  some = (a, b) => a + rand() * (b - a);

// ------------------------------------------------------------ the drawing. One unit is a metre, 0, 0 is the nose
function drawFace(x) {
  const oval = (u, v, a, b, fill, turn = 0) => {
      x.fillStyle = fill;
      x.beginPath();
      x.ellipse(u, v, a, b, turn, 0, 7);
      x.fill();
    },
    glow = (u, v, r, col, k = 1) => {
      const g = x.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, `rgba(${col})`);
      g.addColorStop(1, `rgba(${col.split(',').slice(0, 3)},0)`);
      x.save();
      x.translate(u, v);
      x.scale(1, k);
      x.fillStyle = g;
      x.beginPath();
      x.arc(0, 0, r, 0, 7);
      x.fill();
      x.restore();
    },
    line = (pts, w, col) => {
      x.strokeStyle = col;
      x.lineWidth = w;
      x.beginPath();
      pts.forEach(([u, v], i) => (i ? x.lineTo(u, v) : x.moveTo(u, v)));
      x.stroke();
    },
    curve = (a, b, c, w, col) => {
      x.strokeStyle = col;
      x.lineWidth = w;
      x.beginPath();
      x.moveTo(...a);
      x.quadraticCurveTo(...b, ...c);
      x.stroke();
    };
  x.lineCap = x.lineJoin = 'round';
  x.fillStyle = '#d99873';
  x.fillRect(-MID, -MID, MID * 2, MID * 2);
  glow(0, -20, 90, '236,178,140,.75');
  glow(-90, 30, 70, '160,84,66,.4', 1.6);
  glow(92, 30, 70, '160,84,66,.4', 1.6);
  // the warm light on one side
  glow(34, -40, 74, '247,126,52,.42', 1.3);
  glow(16, 60, 50, '247,126,52,.22');
  glow(-60, 24, 34, '205,62,58,.5', 0.8);
  glow(60, 24, 34, '214,66,52,.5', 0.8);
  glow(0, 20, 17, '214,82,62,.4');
  // stubble
  glow(0, 104, 64, '88,58,46,.5', 0.75);
  glow(0, 36, 34, '88,58,46,.4', 0.32);
  glow(-74, 70, 34, '88,58,46,.3');
  glow(74, 70, 34, '88,58,46,.3');
  for (let i = 0; i < 12000; i++) {
    const u = some(-105, 105),
      v = some(26, 128),
      lip = Math.abs(u) < 40 && v > 29 && v < mouthLine(u) - 7,
      jaw = Math.hypot(u, v - 14) > 52 && v > 48 && v > mouthLine(u) + 10;
    if (lip || jaw) oval(u, v, some(0.1, 0.24), some(0.2, 0.6), 'rgba(52,32,26,.55)', some(-0.5, 0.5));
  }
  // lines of a wide smile
  for (const s of [-1, 1]) {
    curve([16 * s, 24], [40 * s, 26], [53 * s, 52], 1.6, 'rgba(132,58,44,.55)');
    curve([49 * s, 36], [56 * s, 42], [52 * s, 51], 1.2, 'rgba(110,46,38,.6)');
    for (const k of [-6, 0, 6])
      curve([(58 + Math.abs(k) * 0.3) * s, -12 + k * 0.7], [66 * s, -12 + k], [(75 - Math.abs(k)) * s, -13 + k * 2], 0.7, 'rgba(140,66,50,.55)');
    curve([18 * s, 5], [36 * s, 13], [56 * s, 2], 1, 'rgba(140,66,50,.5)');
  }
  for (const [v, a] of [
    [-50, 34],
    [-56, 28],
  ])
    curve([-a, v], [0, v + 5], [a, v - 1], 0.7, 'rgba(150,76,54,.45)');
  // eyes: brown, glancing to one side
  for (const s of [-1, 1]) {
    const u = EYE.u * s,
      v = EYE.v;
    glow(u, v, 27, '120,50,40,.5', 0.7);
    oval(u, v, EYE.a, EYE.b, '#f3ece2');
    x.save();
    x.beginPath();
    x.ellipse(u, v, EYE.a, EYE.b, 0, 0, 7);
    x.clip();
    for (let i = 0; i < 22; i++) {
      const a = some(0, 6.283),
        c = Math.cos(a),
        d = Math.sin(a),
        e = some(-0.2, 0.2);
      line(
        [
          [u + c * EYE.a, v + d * EYE.b],
          [u + (c + e) * EYE.a * 0.86, v + (d - e) * EYE.b * 0.86],
          [u + c * EYE.a * 0.74, v + d * EYE.b * 0.74],
        ],
        0.16,
        'rgba(196,60,52,.55)',
      );
    }
    const iu = u - 2.6,
      iv = v - 0.6;
    oval(iu, iv, 10.4, 10.4, '#2f1a10');
    oval(iu, iv, 9.6, 9.6, '#6b3d20');
    for (let i = 0; i < 80; i++) {
      const a = some(0, 6.283),
        r = some(6, 9.4);
      line(
        [
          [iu + Math.cos(a) * 4, iv + Math.sin(a) * 4],
          [iu + Math.cos(a) * r, iv + Math.sin(a) * r],
        ],
        0.3,
        i % 2 ? 'rgba(168,104,54,.6)' : 'rgba(58,30,16,.55)',
      );
    }
    oval(iu, iv, 4.6, 4.6, '#0d0807');
    oval(iu + 3.6, iv - 4, 1.9, 1.5, 'rgba(255,250,240,.95)');
    oval(iu - 3, iv + 4, 0.9, 0.7, 'rgba(255,250,240,.6)');
    x.fillStyle = '#ff7a5c';
    x.font = '800 5.4px system-ui, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(s < 0 ? 'A' : 'B', iu, iv + 0.3);
    glow(u, v - EYE.b, EYE.a, '60,24,20,.55', 0.35);
    x.restore();
    x.strokeStyle = '#341a14';
    x.lineWidth = 1.7;
    x.beginPath();
    x.ellipse(u, v, EYE.a + 0.4, EYE.b + 0.4, 0, Math.PI * 1.02, Math.PI * 1.98);
    x.stroke();
    x.strokeStyle = 'rgba(120,54,44,.75)';
    x.lineWidth = 0.8;
    x.beginPath();
    x.ellipse(u, v, EYE.a + 0.4, EYE.b + 0.4, 0, 0, Math.PI);
    x.stroke();
    x.beginPath();
    x.ellipse(u, v - 0.6, EYE.a * 1.2, EYE.b * 1.42, 0, Math.PI * 1.1, Math.PI * 1.9);
    x.stroke();
    // brows
    for (let i = 0; i < 900; i++) {
      const w = some(12, 60),
        t = Math.min(1, (w - 10) / 9, (62 - w) / 16) * 4.6,
        o = some(-1, 1) * t,
        q = browLine(w) + o;
      line(
        [
          [w * s, q + 1],
          [(w + some(1.4, 3.4)) * s, q - some(-0.4, 2.2)],
        ],
        some(0.25, 0.55),
        i % 5 ? 'rgba(43,27,20,.85)' : 'rgba(88,56,38,.8)',
      );
    }
    // nostrils
    glow(8.6 * s, 25, 7, '70,22,18,.6', 0.7);
    oval(8 * s, 26.4, 4.2, 2.1, '#3a1512', -0.25 * s);
  }
  glow(-3, 10, 7, '255,226,200,.55', 2.2);
  // the mouth: closed, from one cheek to the other
  const lips = (from, to, fill) => {
    x.fillStyle = fill;
    x.beginPath();
    for (let u = -44; u <= 44; u++) x.lineTo(u, mouthLine(u) + from * (1 - (u / 45) ** 2) ** 0.6 * (from < -5 ? 1 - 0.24 * Math.exp(-((u / 5) ** 2)) : 1));
    for (let u = 44; u >= -44; u--) x.lineTo(u, mouthLine(u) + to);
    x.fill();
  };
  lips(-6.6, 0, '#bd5f56');
  lips(8, 0, '#d47b70');
  glow(0, 60, 22, '255,190,176,.5', 0.16);
  line(
    Array.from({ length: 95 }, (_, i) => [i - 47, mouthLine(i - 47)]),
    1.1,
    '#5e211d',
  );
  curve([-20, 71], [0, 75], [20, 71], 1.4, 'rgba(110,52,40,.45)');
  for (const p of props) if (p[0] === 'mole') glow(p[1], p[2], p[3] * 1.6, '92,44,32,.7');
}
function canvas(n, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  draw(c.getContext('2d'), n);
  return c;
}
let sheet = null;
const face = () =>
  (sheet ||= canvas(2048, (x, n) => {
    x.setTransform(n / (MID * 2), 0, 0, n / (MID * 2), n / 2, n / 2);
    drawFace(x);
  }));
// the whole head, small: on the toilet paper and on the map in the corner
let head = null;
export const portrait = () =>
  (head ||= canvas(512, (x, n) => {
    const s = n / (MID * 2.12);
    x.setTransform(s, 0, 0, s, n / 2, n / 2);
    const oval = (u, v, a, b, f) => {
      x.fillStyle = f;
      x.beginPath();
      x.ellipse(u, v, a, b, 0, 0, 7);
      x.fill();
    };
    for (const s of [-1, 1]) {
      oval(118 * s, 0, 15, 30, '#c98261');
      oval(119 * s, 0, 8, 19, '#a95f48');
    }
    oval(0, -16, 121, 116, '#2b1c15');
    x.save();
    x.beginPath();
    for (let a = 0; a < 6.283; a += 0.02) {
      let r = 30;
      while (r < EDGE && open(Math.sin(a) * r, Math.cos(a) * r)) r += 1;
      x.lineTo(Math.sin(a) * r * 0.97, Math.cos(a) * r);
    }
    x.clip();
    x.drawImage(face(), -MID, -MID, MID * 2, MID * 2);
    x.restore();
  }));
let radar = null;
export const planetMap = () =>
  (radar ||= canvas(1056, (x, n) => {
    const s = n / (MID * 2);
    x.fillStyle = '#1b1310';
    x.fillRect(0, 0, n, n);
    x.setTransform(s, 0, 0, s, n / 2, n / 2);
    x.save();
    x.beginPath();
    for (let a = 0; a < 6.283; a += 0.02) {
      let r = 30;
      while (r < EDGE && open(Math.sin(a) * r, Math.cos(a) * r)) r += 0.5;
      x.lineTo(Math.sin(a) * r, Math.cos(a) * r);
    }
    x.clip();
    x.globalAlpha = 0.6;
    x.drawImage(face(), -MID, -MID, MID * 2, MID * 2);
    x.globalAlpha = 1;
    x.fillStyle = 'rgba(20,12,9,.8)';
    for (const [k, u, v, r] of props) if (k !== 'stubble' && k !== 'lash') x.fillRect(u - r, v - r, r * 2, r * 2);
    x.restore();
  }));

// ------------------------------------------------------------ surfaces
const texture = (c, repeat) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};
// pores close up, so the ground never looks like a blurred picture
const pores = () =>
  canvas(256, (x, n) => {
    x.fillStyle = '#808080';
    x.fillRect(0, 0, n, n);
    for (let i = 0; i < 1500; i++) {
      const u = some(0, n),
        v = some(0, n),
        r = some(0.8, 4.5),
        k = rand() < 0.55;
      x.fillStyle = k ? `rgba(50,50,50,${some(0.05, 0.28)})` : `rgba(230,230,230,${some(0.05, 0.2)})`;
      for (const a of [-n, 0, n])
        for (const b of [-n, 0, n]) {
          x.beginPath();
          x.ellipse(u + a, v + b, r, r * some(0.6, 1), 0, 0, 7);
          x.fill();
        }
    }
  });
function ground() {
  const N = MID * 2,
    far = EDGE + 8,
    pos = [],
    uv = [],
    idx = [],
    at = new Int32Array((N + 1) * (N + 1)).fill(-1);
  const dot = (i, j) => {
    const k = j * (N + 1) + i;
    if (at[k] < 0) {
      at[k] = pos.length / 3;
      pos.push(i, height(i - MID, j - MID), j);
      uv.push(i / N, 1 - j / N);
    }
    return at[k];
  };
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      if (Math.hypot(i + 0.5 - MID, j + 0.5 - MID) > far) continue;
      const a = dot(i, j),
        b = dot(i + 1, j),
        c = dot(i + 1, j + 1),
        d = dot(i, j + 1);
      idx.push(a, d, c, a, c, b);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const map = texture(face()),
    grain = { value: texture(pores(), true) };
  grain.value.colorSpace = THREE.NoColorSpace;
  const m = new THREE.MeshLambertMaterial({ map });
  m.onBeforeCompile = (s) => {
    bendable(s);
    s.uniforms.uGrain = grain;
    s.fragmentShader = s.fragmentShader
      .replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform sampler2D uGrain;')
      .replace(
        '#include <map_fragment>',
        '#include <map_fragment>\nfloat grain = texture2D( uGrain, vMapUv * 53.0 ).r + texture2D( uGrain, vMapUv.yx * 211.0 ).r;\ndiffuseColor.rgb *= 0.55 + 0.45 * grain;',
      );
  };
  const mesh = new THREE.Mesh(g, m);
  mesh.userData.more = [grain.value];
  return mesh;
}
// what lies behind the face: the back of the head, and the shirt under the chin
function behind() {
  const A = 180,
    B = 56,
    pos = [],
    col = [],
    idx = [],
    c = new THREE.Color();
  for (let i = 0; i <= A; i++) {
    const a = (i / A) * Math.PI * 2,
      s = Math.sin(a),
      k = Math.cos(a); // k is 1 at the chin
    let r0 = 60;
    while (r0 < EDGE && open(s * r0, k * r0)) r0 += 0.5;
    const shirt = k > 0.5;
    for (let j = 0; j <= B; j++) {
      const q = j / B,
        r = r0 - 1 + (Math.PI * R - r0 + 1) * q ** 1.7,
        d = r - r0;
      let h;
      if (shirt && r < 235) h = 5.5 * Math.exp(-(((d - 5) / 4) ** 2)) + 1.4 * Math.min(1, Math.max(0, d / 3)) + Math.sin(a * 60) * 0.25;
      else h = Math.min(1, Math.max(0, d + 1) / 7) * (7.5 + Math.sin(a * 23 + r * 0.05) * 0.9 + Math.sin(a * 57 + 1) * 0.5);
      pos.push(MID + s * r, h, MID + k * r);
      c.set(shirt && r < 235 ? CLOTH : HAIR);
      if (!(shirt && r < 235)) c.multiplyScalar(0.8 + 0.5 * Math.abs(Math.sin(a * 41 + Math.sin(r * 0.03) * 2)));
      else if (d < 2) c.multiplyScalar(0.6);
      col.push(c.r, c.g, c.b);
      if (i < A && j < B) {
        const n = i * (B + 1) + j;
        idx.push(n, n + 1, n + B + 2, n, n + B + 2, n + B + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
}
// one thick hair, a metre high, bent over a little
function strand(bow = 0.35, parts = 5) {
  const g = new THREE.CylinderGeometry(0.12, 1, 1, 6, parts, true);
  g.translate(0, 0.5, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + bow * p.getY(i) ** 2 * 3);
  g.computeVertexNormals();
  return g;
}
function many(geo, mat, list) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)),
    o = new THREE.Object3D();
  o.rotation.order = 'YXZ';
  m.count = list.length;
  list.forEach((q, i) => {
    o.position.set(q.x, q.y, q.z);
    o.rotation.set(q.lean || 0, q.turn || 0, 0);
    o.scale.set(q.r, q.h, q.r);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    if (q.tone) m.setColorAt(i, new THREE.Color(q.tone, q.tone, q.tone));
  });
  return m;
}
const crateFace = () =>
  canvas(256, (x, n) => {
    x.fillStyle = '#d9a520';
    x.fillRect(0, 0, n, n);
    x.fillStyle = '#7a5406';
    for (let i = 0; i < 4; i++) x.fillRect(18 + i * 58, 18, 44, 52);
    x.fillRect(70, 186, 116, 34);
    x.strokeStyle = '#f4cd5c';
    x.lineWidth = 10;
    x.strokeRect(5, 5, n - 10, n - 10);
    x.fillStyle = '#fff4d0';
    x.font = '900 74px system-ui, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText('BEER', n / 2, 132);
  });

// ------------------------------------------------------------ the sky: a thin warm haze at the horizon, and stars above it
function sky() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    uniforms: { ...uniforms, uSun: { value: new THREE.Vector3(...sunDir) }, uUp: { value: 1 } },
    vertexShader: `varying vec3 vDir;\nvoid main() { vDir = position; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4( position, 1.0 ); }`,
    fragmentShader: `${GLSL}
uniform vec3 uSun; uniform float uUp; varying vec3 vDir;
float hash( vec3 p ) { return fract( sin( dot( p, vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 ); }
void main() {
  vec3 d = normalize( vDir ), s = ballTurn( d, uEye.xy, uEye.z, uEye.w ); // s: the same way, but the sky stands still while you walk round
  float limb = asin( uBall.y / ( uBall.y + uUp ) ), up = acos( clamp( -d.y, -1.0, 1.0 ) ) - limb, high = smoothstep( 10.0, 90.0, uUp );
  float haze = exp( -max( up, 0.0 ) * mix( 3.4, 13.0, high ) ), day = 0.55 + 0.45 * dot( s, uSun );
  vec3 c = mix( vec3( 0.012, 0.014, 0.05 ), vec3( 0.16, 0.07, 0.22 ), haze );
  c = mix( c, mix( vec3( 0.4, 0.13, 0.2 ), vec3( 1.0, 0.45, 0.24 ), day ), haze * haze * ( 0.85 - 0.25 * high ) );
  vec3 q = s * 130.0, f = floor( q );
  float h = hash( f );
  if ( h > 0.985 ) c += vec3( 0.9, 0.88, 1.0 ) * smoothstep( 0.42, 0.0, length( fract( q ) - 0.5 ) ) * ( h - 0.985 ) * 110.0 * ( 1.0 - haze );
  float a = acos( clamp( dot( s, uSun ), -1.0, 1.0 ) );
  c += vec3( 1.0, 0.86, 0.6 ) * ( smoothstep( 0.075, 0.06, a ) * 3.0 + 0.35 * exp( -a * 7.0 ) );
  gl_FragColor = vec4( c, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
  const o = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 32), m);
  o.renderOrder = -10;
  return o;
}

// ------------------------------------------------------------ all of it together
export function buildPlanet(world, scene) {
  const root = new THREE.Group(),
    add = (o, cast = true) => {
      o.frustumCulled = false;
      o.castShadow = cast;
      o.receiveShadow = true;
      root.add(o);
      return o;
    };
  seed = 11;
  add(ground());
  add(behind(), false);
  const hair = new THREE.MeshLambertMaterial({ color: HAIR }),
    of = (...k) => props.filter((p) => k.includes(p[0])).map(([, u, v, r, h, turn, y]) => ({ x: u + MID, y: y - 0.2, z: v + MID, r, h: h + 0.2, turn }));
  add(
    many(
      strand(0.12),
      hair,
      of('brow').map((q) => ({ ...q, r: q.r * 0.95, h: q.h * 1.25, lean: 0.12, tone: some(0.8, 1.5) })),
    ),
  );
  add(
    many(
      strand(0.06),
      hair,
      of('lash', 'stubble').map((q) => ({ ...q, tone: some(0.8, 1.6) })),
    ),
  );
  const mole = new THREE.SphereGeometry(1, 24, 12, 0, 7, 0, 1.7);
  add(
    many(
      mole,
      new THREE.MeshLambertMaterial({ color: 0x6e3a28 }),
      of('mole').map((q) => ({ ...q, r: q.r * 1.02, h: q.h * 1.02 })),
    ),
  );
  const crate = new THREE.BoxGeometry(2, 1, 2).translate(0, 0.5, 0);
  add(
    many(
      crate,
      new THREE.MeshLambertMaterial({ map: texture(crateFace()) }),
      of('crate').map((q) => ({ ...q, turn: 0 })),
    ),
  );
  // the wall of hair around the face, combed to one side
  const locks = [];
  for (let i = 0; i < 9000 && locks.length < 1900; i++) {
    const u = some(-125, 125),
      v = some(-128, 62);
    if (Math.hypot(u, v) > 134 || !hairy(u, v)) continue;
    const l = Math.hypot(u, v) || 1;
    if (!open(u * (1 - 9 / l), v * (1 - 9 / l))) continue; // only near the edge
    const front = open(u * (1 - 3 / l), v * (1 - 3 / l));
    locks.push({
      x: u + MID,
      y: -0.5,
      z: v + MID,
      r: some(0.5, 1),
      h: some(9, 14) * (front ? 0.9 : 1.1),
      turn: Math.atan2(-u, -v) - Math.PI / 2 + some(-0.7, 0.7),
      tone: some(0.7, 1.9),
    });
  }
  add(many(strand(0.16, 6), hair, locks));
  // ears
  const lobe = new THREE.SphereGeometry(1, 32, 24);
  for (const s of [-1, 1])
    for (const [r, c, du, y] of [
      [1, 0xc98261, 0, 6],
      [0.66, 0xa25a45, -4.2, 9],
    ]) {
      const e = add(new THREE.Mesh(lobe, new THREE.MeshLambertMaterial({ color: c })), false);
      e.scale.set(7 * r, 17 * r, 23 * r);
      e.position.set(MID + (127 + du) * s, y, MID + 2);
      e.rotation.z = -0.35 * s;
    }
  const dome = sky();
  dome.frustumCulled = false;
  root.add(dome);
  scene.add(root);

  let was = null;
  const sunAt = new THREE.Vector3();
  return {
    // once for every picture, when the camera is in its place
    update(stage) {
      const { cam, sun } = stage,
        S = sun.shadow;
      if (!was) {
        was = {
          stage,
          fog: scene.fog,
          back: scene.background,
          far: cam.far,
          pos: sun.position.clone(),
          to: sun.target.position.clone(),
          size: S.mapSize.x,
          box: S.camera.right,
        };
        scene.fog = null;
        scene.background = null;
        cam.far = 700;
        this.shadow(S, 48, 2048);
      }
      cam.updateProjectionMatrix();
      bendTo(cam);
      // the sun stands still in space, so it moves over the sky when you walk round the planet
      const d = back(cam.position.x, cam.position.z, sunDir);
      sunAt.set(d[0], Math.max(0.24, d[1]), d[2]).normalize();
      const step = 3,
        x = Math.round(cam.position.x / step) * step,
        z = Math.round(cam.position.z / step) * step;
      sun.target.position.set(x, 0, z);
      sun.position.set(x, 0, z).addScaledVector(sunAt, 100);
      dome.position.copy(cam.position);
      dome.material.uniforms.uUp.value = Math.max(0.5, cam.position.y);
    },
    shadow(S, r, n) {
      Object.assign(S.camera, { left: -r, right: r, top: r, bottom: -r });
      S.camera.updateProjectionMatrix();
      S.mapSize.set(n, n);
      S.map?.dispose();
      S.map = null;
    },
    // the camera behind the menu looks at the planet from space
    drift(cam, clock) {
      cam.position.set(MID + Math.sin(clock * 0.21) * 26, 205, MID + 8 + Math.sin(clock * 0.13) * 12);
      // off to the side, so the menu does not cover the face
      cam.up.set(0, 0, -1);
      cam.lookAt(cam.position.x - 142 * Math.min(1, cam.aspect / 1.78), -45, cam.position.z);
      cam.up.set(0, 1, 0);
    },
    dispose() {
      scene.remove(root);
      if (was) {
        const { stage, fog, back, far, pos, to, size, box } = was;
        scene.fog = fog;
        scene.background = back;
        stage.cam.far = far;
        stage.sun.position.copy(pos);
        stage.sun.target.position.copy(to);
        this.shadow(stage.sun.shadow, box, size);
      }
      bendTo(null);
      root.traverse((o) => {
        o.geometry?.dispose();
        o.material?.map?.dispose();
        o.material?.dispose();
        o.userData.more?.forEach((t) => t.dispose());
        o.dispose?.();
      });
    },
  };
}
