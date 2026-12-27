import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

// One clipped mirror pass covers every pool. A low frequency water mask is
// independent of the underlying tile size, with a much finer layer of wind ripples.
export function rainPools(normal, packed) {
  const shader = {
    uniforms: {
      ...Reflector.ReflectorShader.uniforms,
      asphalt: { value: null }, cracks: { value: null }, t: { value: 0 },
    },
    vertexShader: `
      uniform mat4 textureMatrix;
      varying vec4 projected;
      varying vec3 world;
      void main() {
        projected = textureMatrix * vec4(position,1.);
        world = (modelMatrix * vec4(position,1.)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      uniform sampler2D tDiffuse, asphalt, cracks;
      uniform float t;
      varying vec4 projected;
      varying vec3 world;
      float hash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx)*.1031);
        p3 += dot(p3, p3.yzx+33.33);
        return fract((p3.x+p3.y)*p3.z);
      }
      float noise(vec2 p) {
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec2 p = world.xz;
        vec2 uv = projected.xy/projected.w;
        vec3 view = cameraPosition-world;
        float d = length(view);
        float edge = 1.-clamp(view.y/d,0.,1.);
        float low = .54*noise(p*vec2(.4,.58))+.29*noise(p*1.67)+.17*noise(p*5.7);
        float grit = texture2D(cracks,p/3.).r;
        float pool = smoothstep(.379,.555, low + (grit-.91)*.32);
        // Water from the north spillway winds into the floor drain.
        float channel=abs(p.x-80.+1.08*sin((p.y-14.)*.61)-.17*sin(p.y*1.29));
        float flow=(1.-smoothstep(.24,1.13,channel+low*.28))*
          smoothstep(13.9,14.4,p.y)*(1.-smoothstep(24.,30.,p.y));
        pool=max(pool,flow);
        vec2 rut = texture2D(asphalt,p/3.).xy-.5;
        vec2 wave = texture2D(asphalt,p*.24+vec2(.018*t,.011*t)).yx-.5;
        wave+=flow*.78*(texture2D(asphalt,p*.81-vec2(.01,t*.35)).xy-.5);
        vec2 grid = p*1.4;
        float seed = hash(floor(grid));
        vec2 delta = fract(grid)-.5;
        float age = fract(t*.72+seed*9.);
        float radius = length(delta);
        float splash = sin((radius-age*.46)*70.) * (1.-age) * (1.-smoothstep(.0,.09,abs(radius-age*.46)));
        uv += (rut*mix(.15,.024,pool)+wave*.015 + delta*splash*.035)*vec2(.7,1.)/(1.+d*.075);
        vec3 reflected = texture2D(tDiffuse,clamp(uv,.001,.999)).rgb;
        float alpha = (.068+.711*pool)*(.13+.87*pow(edge,1.9))*(1.-smoothstep(29.,64.,d));
        gl_FragColor = vec4(reflected*vec3(.69,.85,.96)+vec3(.012,.139,.135)*flow,max(alpha,.52*flow));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  };
  const water = new Reflector(new THREE.PlaneGeometry(96,88),{
    textureWidth: 768, textureHeight: 432, multisample: 0, clipBias: .0001, shader,
  });
  const mat = water.material;
  mat.uniforms.asphalt.value = normal;
  mat.uniforms.cracks.value = packed;
  mat.transparent = true;
  mat.depthWrite = false;
  water.rotation.x = -Math.PI / 2;
  water.position.set(48,.006,44);
  water.renderOrder = -3;
  water.name = 'Rain pools';
  return water;
}
