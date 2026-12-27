import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const base = './harbor/';
const meshes = new Map(), paints = new Map(), loader = new THREE.TextureLoader();
const machining=loader.load(base+'tooling.png');
const patina=loader.load(base+'rusty_metal_sheet_arm_1k.jpg');
for (const t of [machining,patina]) {
  t.channel=1;
  t.flipY=false;
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.anisotropy=4;
}

// Blender stores metallic and surface type in UV0 on the untextured parts.
// One draw per limb, including the enamel, fabric, lights and finger tips.
function enamel(tint) {
  if (paints.has(tint)) return paints.get(tint);
  const m = new THREE.MeshStandardMaterial({vertexColors:true,normalMap:machining, roughnessMap:patina,normalScale:new THREE.Vector2(.15,.15)});
  m.defines.USE_UV = '';
  m.onBeforeCompile = (s) => {
    s.uniforms.teamColor = { value: tint };
    s.fragmentShader = 'uniform vec3 teamColor;\n' + s.fragmentShader
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        float surfaceId = floor(vUv.y * 4.0 + 0.5);
        if (surfaceId == 1.0) diffuseColor.rgb = teamColor;
        if (surfaceId == 2.0) totalEmissiveRadiance += diffuseColor.rgb * 3.8;
      `)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vUv.x;')
      .replace('#include <roughnessmap_fragment>', `
        vec3 metalDetail=texture2D(roughnessMap,vRoughnessMapUv*.41).rgb;
        float scuff=clamp(.24+metalDetail.g*.86,.35,1.);
        float roughnessFactor = mix(.87,.175,sqrt(vUv.x))*scuff;
        if(surfaceId < 1.5 && vUv.x>.15) {
          float wear=smoothstep(.72,.89,metalDetail.g)*smoothstep(.85,1.,metalDetail.r);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.39,.42,.46),wear*.068);
        }
        if(surfaceId < 1.5) diffuseColor.rgb *= mix(.47,1.19,metalDetail.g)*metalDetail.r;
      `)
      .replace('#include <normal_fragment_maps>',THREE.ShaderChunk.normal_fragment_maps.replace(
        'mapN.xy *= normalScale;','mapN.xy *= normalScale * (vUv.x < .1 ? 2.4 : .56);'))
      .replace('#include <opaque_fragment>', `
        // Thin-surface subsurface approximation. Wrap diffuse around the
        // terminator and scatter warm backlight into ears and bare fingers.
        #if NUM_DIR_LIGHTS > 0
          if (surfaceId == 3.0) {
            vec3 L = directionalLights[0].direction;
            float wrap = max(0.0, (dot(normal, L) + .5) / 1.5);
            float scatter = pow(max(dot(geometryViewDir, -normalize(L + .4 * normal)),0.0), 3.0);
            outgoingLight += directionalLights[0].color * diffuseColor.rgb * vec3(1.,.36,.18)
                          * (0.17 * wrap + 0.64 * scatter * clamp(-dot(normal,L),0.,1.));
          }
        #endif
        #include <opaque_fragment>
      `);
  };
  paints.set(tint, m);
  return m;
}
async function steel(id) {
  const [map, normalMap, packed] = await Promise.all(['C','N','RMAO'].map(channel => loader.loadAsync(base + id + '_' + channel + '.jpg')));
  for (const t of [map,normalMap,packed]) {
    t.flipY = false;
    t.wrapS=t.wrapT=THREE.RepeatWrapping;
    t.anisotropy = 4;
  }
  map.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map, normalMap, normalScale: new THREE.Vector2(1,-1), roughnessMap: packed });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', `
      vec3 rma = texture2D(roughnessMap, vRoughnessMapUv).rgb;
      float roughnessFactor = max(.21, rma.r);
      diffuseColor.rgb *= mix(.5,1.,rma.b);
    `).replace('#include <metalnessmap_fragment>', 'float metalnessFactor = rma.g;');
  };
  return m;
}
export async function loadModels() {
  const ids = ['rifle','sniper','smg'];
  const [{scene}, ...metals] = await Promise.all([new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(base+'harbor.glb'), ...ids.map(steel)]);
  scene.traverse((m) => {
    if (!m.isMesh) return;
    m.material = metals[ids.indexOf(m.name.replace(/(World|Far)$/,''))] || null;
    meshes.set(m.name, m);
  });
}
const standard = new THREE.Color(0xf67328);
export function meshFor(id,lod='') {
  return meshes.get(id+lod) || meshes.get(id);
}
export function model(id, tint = standard,lod='') {
  const src = meshFor(id,lod);
  if (!src) throw new Error('Unknown harbor mesh ' + id);
  const mesh = new THREE.Mesh(src.geometry, src.material || enamel(tint));
  mesh.name = id;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.userData = src.userData;
  return mesh;
}
