// The camera, the lights and the picture on screen. Also keeps the game keeping up with the screen.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { Pipeline, sunlight } from './pipeline.js';
import { opt } from '../settings.js';
import { map, sunDir } from '../sim/map.js';
import { pause } from './bend.js';

const SKY = 0x9fb4c8, // for maps that name no sky of their own
  FOREST = 0x85aeb7;
function atmosphere(hdr) {
  // Linear HDR sky with a solar disc aligned with the single shadow caster.
  const sky=new THREE.Mesh(new THREE.SphereGeometry(197,36,22),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,
    uniforms:{dome:{value:hdr},star:{value:sunlight}},
    vertexShader:`
      varying vec3 dir;
      void main(){
        dir=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D dome;
      uniform vec3 star;
      varying vec3 dir;
      void main(){
        vec3 d=normalize(dir);
        vec2 uv=vec2(fract(atan(d.z,d.x)*.15915494+.781),asin(d.y)*.31831+.5);
        vec3 c=texture2D(dome,uv).rgb;
        vec3 zenith=mix(vec3(.58,.78,.85),vec3(.049,.296,.55),smoothstep(.0,.83,d.y));
        c=c*vec3(.25,.37,.52)+zenith*.72;
        float sun=max(0.,dot(d,star));
        c+=vec3(1.,.66,.25)*(.15*pow(sun,15.)+.88*pow(sun,143.)+3.1*pow(sun,1720.)+
          21.*smoothstep(.99982,.99989,sun));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  sky.position.set(48,0,44);
  sky.renderOrder=10;
  return sky;
}

export class Stage {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.autoClear = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(SKY);
    this.clear = new THREE.Fog(SKY, 50, 160);
    this.mist = new THREE.FogExp2(FOREST,.0086);
    this.scene.fog = this.clear;
    this.cam = new THREE.PerspectiveCamera(74, 1, 0.05, 300);
    this.cam.rotation.order = 'YXZ';

    // what you hold is drawn on its own, so it never pokes into walls
    this.hands = new THREE.Scene();
    this.handCam = new THREE.PerspectiveCamera(58, 1, 0.01, 10);
    this.showHands = false;
    for (const s of [this.scene, this.hands]) s.add(new THREE.HemisphereLight(0x9fe5ef, 0xb69b87, s===this.scene?.38:1.04));
    this.fill=this.scene.children.find(light=>light.isHemisphereLight);
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(-1, 2, 1.5);
    this.hands.add(key);
    const rim=new THREE.DirectionalLight(0x84cdff,2.1);
    rim.position.set(1,1,-1.7);
    this.hands.add(rim);

    const sun = this.sun = new THREE.DirectionalLight(0xffde9d,2.38);
    this.scene.add(sun,sun.target);
    this.pipeline=new Pipeline(this);
    this.hands.environmentIntensity=.68;
    this.scene.backgroundIntensity=.52;
    this.scene.backgroundRotation.y=this.scene.environmentRotation.y=1.5;
    this.sky=new HDRLoader().loadAsync('./harbor/industrial_sunset_puresky_2k.hdr').then(hdr=>{
      hdr.mapping=THREE.EquirectangularReflectionMapping;
      const pmrem=new THREE.PMREMGenerator(this.renderer);
      this.probe=pmrem.fromEquirectangular(hdr);
      pmrem.dispose();
      this.scene.environment=this.hands.environment=this.probe.texture;
      this.dome=atmosphere(hdr);
      this.dome.visible=!!this.forest;
      this.scene.add(this.dome);
    }).catch(err=>console.warn('Using ambient fill',err));
    this.handLight=new THREE.PointLight(0xffac58,0,.98);
    this.handLight.position.set(.13,-.055,-.59);
    this.hands.add(this.handLight);
    this.shadowAt=new THREE.Vector3();
    this.shadowAt.y=1;

    // a few lights that explosions and shots borrow for a moment
    this.flashes = Array.from({ length: 4 }, () => {
      const l = new THREE.PointLight(0xffffff, 0, 20);
      l.life = 0;
      this.scene.add(l);
      return l;
    });
    // coloured sheets over the whole picture: hurt, blind, gas and smoke
    this.sheets = {};
    for (const k of ['hurt', 'gas', 'stench','smoke', 'dead', 'blind']) {
      const n = document.createElement('div');
      n.className = `sheet ${k}`;
      canvas.after(n);
      this.sheets[k] = { n, v: 0 };
    }

    this.auto = true;
    this.scale = 1;
    this.ease = 1;
    this.slow = 0;
    this.clock();
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  // the sky, the sun and the air of the map that is being played. Udpost 07 has a forest of its own
  weather() {
    const forest=this.forest=map.id==='udpost',
      sky=forest?FOREST:map.sky ?? SKY;
    this.scene.background=new THREE.Color(sky);
    this.scene.fog=forest?this.mist:this.clear;
    this.scene.fog.color.set(sky);
    this.toSun=forest?sunlight:new THREE.Vector3(...sunDir).normalize();
    this.sun.color.set(forest?0xffde9d:0xfff2dd);
    this.fill.color.set(forest?0x9fe5ef:0xdfeaff);
    this.fill.groundColor.set(forest?0xb69b87:0x6b6257);
    if(this.dome) this.dome.visible=forest;
  }
  // how strongly a sheet covers the picture, 0 to 1
  sheet(k, v) {
    const s = this.sheets[k],
      r = Math.round(Math.max(0, Math.min(1, v)) * 100) / 100;
    if (s.v !== r) s.n.style.opacity = s.v = r;
  }
  light(x, y, z, color, power, reach = 15, life = 0.15) {
    const l = this.flashes.reduce((a, b) => (b.visible && b.life < a.life ? b : a));
    l.position.set(x, y, z);
    l.color.set(color);
    l.distance = reach;
    l.power0 = power;
    l.life = l.life0 = life;
    if(this.cam.position.distanceToSquared(l.position)<2) this.handLight.intensity=.42;
  }
  configure(){
    const s=this.sun.shadow, size=[0,1024,2048,3072][opt.shadows];
    if(s.mapSize.x!==size && s.map) {
      s.map.dispose();
      s.map=null;
    }
    s.mapSize.set(size||512,size||512);
    const extent=opt.shadowRange;
    Object.assign(s.camera,{left:-extent,right:extent,top:extent,bottom:-extent,near:1,far:215});
    s.camera.updateProjectionMatrix();
    s.bias=-.00015;
    s.normalBias=.026;
    s.radius=1.65;
    this.sun.castShadow=this.renderer.shadowMap.enabled=!!opt.shadows;
    this.sun.intensity=!this.forest?2.4:opt.shadows?3.14:1.85;
    this.fill.intensity=this.forest?[.94,.72,.44][opt.lighting]:1.5;
    this.scene.environmentIntensity=this.forest?[.31,.30,.32][opt.lighting]:.2;
    if(!opt.shafts && this.pipeline.uniforms.field.value) {
      this.pipeline.uniforms.field.value.dispose();
      this.pipeline.uniforms.field.value=null;
    }
    this.flashes.forEach((f,i)=>{f.visible=i<[1,2,4][opt.lighting];});
    this.scenery?.configure?.();
    this.resize();
  }
  setMap(world,scenery) {
    this.scenery=scenery;
    this.pipeline.setMap(world,scenery.lamps);
    this.weather();
    this.configure();
  }
  setBright(k) {
    this.renderer.toneMappingExposure = k;
  }

  resize() {
    const w = innerWidth,
      h = innerHeight;
    const limit=opt.resolution?opt.resolution/h:2;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,limit) * this.scale * this.ease);
    this.renderer.setSize(w, h, false);
    this.pipeline.resize(this.renderer.domElement.width,this.renderer.domElement.height);
    for (const c of [this.cam, this.handCam]) {
      c.aspect = w / h;
      c.updateProjectionMatrix();
    }
  }
  // Pictures that come too late pile up, and the mouse feels heavy. So the sharpness gives way until the game keeps up with the screen, whatever its speed.
  // If less sharpness does not help, the screen itself is slower than we thought: then everything goes back.
  pace(dt) {
    if (!this.auto || dt > 0.25 || document.hidden) return;
    this.slow = this.slow * 0.98 + dt * 0.02;
    this.held = (this.held || 0) + dt;
    if (this.held < 2) return;
    const goal = Math.min(0.0205, Math.max(this.goal || 0, 1.18 * (this.beat || 1 / 60)));
    if (this.slow <= goal) {
      this.held = 0;
      return;
    }
    const low = this.slow > 0.0205 ? 0.5 : 0.6;
    this.first ??= this.slow;
    if (this.ease > low + 0.01) {
      this.ease = Math.max(low, this.ease - 0.13);
      this.held = 0;
      this.resize();
    } else if (!this.goal && this.first < 0.0205 && this.slow > this.first * 0.93) {
      this.goal = this.first * 1.1;
      this.ease = 1;
      this.held = 0;
      this.resize();
    }
  }
  // start over after the player changed the sharpness
  fresh() {
    this.ease = 1;
    this.goal = 0;
    this.first = undefined;
    this.resize();
  }
  // how often does this screen show a picture?
  clock() {
    const L = [];
    let was = 0,
      n = 0;
    const f = (t) => {
      if (was && t - was > 3) L.push(t - was);
      was = t;
      if (++n < 45) requestAnimationFrame(f);
      else {
        L.sort((a, b) => a - b);
        this.beat = Math.max(1 / 165, Math.min(1 / 58, L[Math.floor(L.length * 0.2)] / 1000));
      }
    };
    requestAnimationFrame(f);
  }

  render(dt) {
    for (const l of this.flashes) {
      l.life = Math.max(0, l.life - dt);
      l.intensity = l.life > 0 ? l.power0 * (l.life / l.life0) : 0;
    }
    const r = this.renderer;
    // the planet moves its sun by itself
    if(!this.scenery.update) {
      const step=2*opt.shadowRange/this.sun.shadow.mapSize.x;
      this.shadowAt.x=Math.round(this.cam.position.x/step)*step;
      this.shadowAt.z=Math.round(this.cam.position.z/step)*step;
      this.sun.target.position.copy(this.shadowAt);
      this.sun.position.copy(this.shadowAt).addScaledVector(this.toSun,100);
    }
    this.handLight.intensity*=Math.exp(-dt*29);
    this.scenery.frame?.(dt,this.cam,this.pipeline.supported);
    this.pipeline.render(r,this.scene,this.cam,dt);
    if (this.showHands) {
      r.clearDepth();
      pause(true);
      r.render(this.hands, this.handCam);
      pause(false);
    }
  }
}
