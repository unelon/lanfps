// The look of the planet: a photo of a face, stretched around a ball (see photo.js), and the sky around it.
import * as THREE from 'three';
import { R, MID, back } from '../sim/ball.js';
import { EDGE, height, rim, props, sunDir } from '../sim/maps/planet.js';
import { photo, pixelAt, pixelBehind, uvOf, flat, skin } from './photo.js';
import { canvas, face } from './portrait.js';
import { paper } from './walls.js';
import { SHAPE } from './card.js';
import { bendTo, bendable, uniforms, GLSL } from './bend.js';

const HAIR = 0x2b1c15,
  CLOTH = 0xe9d8c0;
export const FAR = 90; // from this high up it is a face, not a place to play

let radar = null;
export const planetMap = () =>
  (radar ||= canvas(1056, (x, n) => {
    const s = n / (MID * 2);
    x.fillStyle = '#1b1310';
    x.fillRect(0, 0, n, n);
    x.setTransform(s, 0, 0, s, n / 2, n / 2);
    x.beginPath();
    for (let a = 0; a < 6.283; a += 0.02) x.lineTo(Math.sin(a) * rim(a), Math.cos(a) * rim(a));
    x.clip();
    x.globalAlpha = 0.7;
    x.drawImage(photo ? flat(528, MID) : face(), -MID, -MID, MID * 2, MID * 2);
    x.globalAlpha = 1;
    x.fillStyle = 'rgba(20,12,9,.8)';
    for (const [, u, v, r] of props) x.fillRect(u - r, v - r, r * 2, r * 2);
  }));

// ------------------------------------------------------------ surfaces
const texture = (c, repeat) => {
  const t = new THREE.Texture(c);
  t.needsUpdate = true;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};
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
      uv.push(...(photo ? uvOf(pixelAt(i - MID, j - MID)) : [i / N, 1 - j / N]));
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
  const m = new THREE.MeshLambertMaterial(look(texture(photo || face()))),
    mesh = new THREE.Mesh(g, m);
  if (!photo) return mesh;
  // the skin of the photo again, close up
  const grain = { value: texture(skin(), true) };
  grain.value.colorSpace = THREE.NoColorSpace;
  g.setAttribute('place', new THREE.Float32BufferAttribute(pos, 3));
  m.onBeforeCompile = (s) => {
    bendable(s);
    s.uniforms.uGrain = grain;
    s.vertexShader = s.vertexShader
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvPlace = place.xz;')
      .replace('void main() {', 'attribute vec3 place;\nvarying vec2 vPlace;\nvoid main() {');
    s.fragmentShader = s.fragmentShader
      .replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform sampler2D uGrain;\nvarying vec2 vPlace;')
      .replace(
        '#include <map_fragment>',
        '#include <map_fragment>\ndiffuseColor.rgb *= 0.4 + 0.6 * ( texture2D( uGrain, vPlace * 0.23 ).r + texture2D( uGrain, vPlace.yx * 0.71 ).r );',
      );
  };
  mesh.userData.more = [grain.value];
  return mesh;
}
// what lies behind the face: his hair all the way round, and his shirt under the chin
// a photo has its own light in it already, so it glows a little and the sun does less
function look(map) {
  return photo ? { map, color: 0xb4c0c8, emissiveMap: map, emissive: 0x4c5660 } : { map };
}
const SEAM = 0.8; // where the shirt meets the hair, to both sides of the chin
const full = (k) => {
  const t = Math.max(0, Math.min(1, k));
  return t * t * (3 - 2 * t);
};
function behind(shirt) {
  const A = 160,
    B = 90,
    pos = [],
    uv = [],
    idx = [];
  for (let i = 0; i <= A; i++) {
    const k = i / A,
      a = shirt ? SEAM - k * 2 * SEAM : -SEAM - k * (Math.PI * 2 - 2 * SEAM),
      s = Math.sin(a),
      c = Math.cos(a),
      r0 = rim(a);
    for (let j = 0; j <= B; j++) {
      const q = j / B,
        r = r0 - 1 + (Math.PI * R - r0 + 1) * q ** 1.9,
        d = Math.max(0, r - r0),
        // the collar is a fold, the hair is a wall that falls away at the seam
        h = shirt
          ? 5.5 * Math.exp(-(((d - 5) / 4) ** 2)) + 1.4 * Math.min(1, d / 3)
          : Math.min(1, (d + 0.3) / 7) * (7 + Math.sin(a * 23 + r * 0.05) * 0.7 + Math.sin(a * 57) * 0.4) + 19 * full(d / 36) * full(0.75 - c);
      pos.push(MID + s * r, j ? h : -0.5, MID + c * r);
      uv.push(...uvOf(pixelBehind(s * r, c * r, shirt, k, d)));
      if (i < A && j < B) {
        const n = i * (B + 1) + j;
        idx.push(n, n + 1, n + B + 2, n, n + B + 2, n + B + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, ...(photo ? look(texture(photo)) : { color: shirt ? CLOTH : HAIR }) }));
}
// the wall round the edge of the world, with the face on it again and again
function fence(h = 7) {
  const N = 720,
    pos = [],
    uv = [],
    idx = [];
  let way = 0,
    was = null;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2, // to the right for someone inside
      r = rim(-a) + 0.4,
      u = Math.sin(-a) * r,
      v = Math.cos(a) * r,
      y = height(u, v);
    if (was) way += Math.hypot(u - was[0], v - was[1]);
    was = [u, v];
    pos.push(u + MID, y - 0.2, v + MID, u + MID, y + h, v + MID);
    uv.push(way, 0, way, 1);
    if (i < N) idx.push(i * 2, i * 2 + 2, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 1);
  }
  const n = Math.round(way / (h * SHAPE)) / way;
  for (let i = 0; i < uv.length; i += 2) uv[i] *= n;
  const g = new THREE.BufferGeometry(),
    m = paper();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return new THREE.Mesh(g, m);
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
  add(ground());
  add(behind(true), false);
  add(behind(false), false);
  const wall = add(fence(), false);
  const crates = new THREE.InstancedMesh(
      new THREE.BoxGeometry(2, 1, 2).translate(0, 0.5, 0),
      new THREE.MeshLambertMaterial({ map: texture(crateFace()) }),
      Math.max(1, props.length),
    ),
    o = new THREE.Matrix4();
  props.forEach(([, u, v, r, h, , y], i) => crates.setMatrixAt(i, o.makeScale(r, h + 0.2, r).setPosition(u + MID, y - 0.2, v + MID)));
  add(crates);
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
      crates.visible = wall.visible = cam.position.y < FAR; // nothing but the face, from space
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
