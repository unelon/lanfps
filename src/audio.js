import { MADE } from './beatbox.js';
// Every sound in the game is played by name: a file in public/sounds that is named here, or one made by code (beatbox.js).
// A name with a dot falls back to the part before it: 'shot.rifle' uses 'shot' until it has a sound of its own.
//   export const SOUNDS = { shot: 'shot.mp3', 'shot.rifle': ['rifle1.mp3', 'rifle2.mp3'], step: 'step.mp3' };
export const SOUNDS = {
  hurt: ['av-1.mp3','av-2.mp3','av-3.mp3'],
  jump: 'jump.mp3',
  bombRiser: 'bombe-riser.mp3',
};
/* The names the game plays. A part in <> is optional detail.
  Weapons   shot.<weapon>  swing.<weapon>  reload.<weapon>  deploy.<weapon>  dry  draw.<weapon>  pull  throw  zoom  whizz  caught  pickup
  Hits      impact.<material>  flesh.<head|vest|body>  hit.<head|body>  kill.<head|body>  hurt  death  broke  block  tear
  Moving    step.<material>  land  jump  mount  ride  unride  relieve  felled
  Grenades  bounce  pop.<grenade>  burst.<weapon|fire|bouncer|vortex>  arm  cloud.<kind>  flare  ring
  Traps     trap.set  trap.on  burst.trap
  Drone     drone.up  drone.hum  drone.down  burst.mayfly
  Special   lightning  build.<crate|turret>  wreck.<crate|turret>  shot.turretshot  clang
  Bomb      plant  defuse  planted  bombRiser  defused  beep  explode
  Match     countdown  go  win  lose  takeover  radio
  Menus     hover  tap  click  page  buy  refuse                                                             */

export class Sound {
  constructor() {
    this.vol = 0.7;
    this.mix = { fx: 1, music: 1 };
    this.files = new Map();
    this.playing = new Set();
  }
  // browsers allow sound only after a click
  start() {
    if (this.c) {
      if (this.c.state === 'suspended') this.c.resume();
      return;
    }
    const c = (this.c = new AudioContext());
    this.master = c.createGain();
    this.master.gain.value = this.vol;
    this.master.connect(c.destination);
    this.bus = {};
    for (const k in this.mix) {
      this.bus[k] = c.createGain();
      this.bus[k].gain.value = this.mix[k];
      this.bus[k].connect(this.master);
    }
    for (const f of new Set(Object.values(SOUNDS).flat())) this.load(f);
  }
  async load(f) {
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}sounds/${f}`);
      this.files.set(f, await this.c.decodeAudioData(await r.arrayBuffer()));
    } catch (e) {
      console.warn(`Sound ${f}:`, e.message);
    }
  }
  // a sound that code makes, kept after the first time
  made(name) {
    if (!MADE[name]) return null;
    let b = this.files.get('made ' + name);
    if (!b) {
      const d = MADE[name](this.c.sampleRate);
      b = this.c.createBuffer(1, d.length, this.c.sampleRate);
      b.copyToChannel(d, 0);
      this.files.set('made ' + name, b);
    }
    return b;
  }
  setVol(v) {
    this.vol = v;
    if (this.c) this.master.gain.value = v;
  }
  setMix(k, v) {
    this.mix[k] = v;
    if (this.c) this.bus[k].gain.value = v;
  }

  // at: a player or a place {x, y, z}; leave it out for sounds in your own head. far: how many metres it carries
  play(name, at = null, { vol = 1, rate = 1, far = 60, bus = 'fx', loop = false, offset = 0 } = {}) {
    if (!this.c || this.c.state !== 'running') return null;
    const clip = SOUNDS[name] ?? SOUNDS[name.split('.')[0]];
    let key = Array.isArray(clip) ? clip[Math.floor(Math.random() * clip.length)] : clip;
    if (name === 'hurt') {
      // Multiple shotgun pellets in one frame should produce one voice.
      if (this.c.currentTime - (this.lastHurt ?? -1) < 0.145) return null;
      const next = Math.floor(Math.random() * 2) + 1;
      this.pain = this.pain === undefined ? Math.floor(Math.random() * 3) : (this.pain + next) % 3;
      key = clip[this.pain];
    }
    const buffer = this.files.get(key) || this.made(name);
    if (!buffer) return null;
    const s = this.c.createBufferSource(),
      g = this.c.createGain();
    s.buffer = buffer;
    s.loop = loop;
    s.playbackRate.value = rate;
    g.gain.value = vol;
    s.connect(g);
    if (at) {
      const p = this.c.createPanner();
      p.panningModel = 'HRTF';
      p.distanceModel = 'linear';
      p.refDistance = 2;
      p.maxDistance = far;
      p.positionX.value = at.x;
      p.positionY.value = at.y + (at.h ? 1.2 : 0);
      p.positionZ.value = at.z;
      g.connect(p);
      p.connect(this.bus[bus]);
    } else g.connect(this.bus[bus]);
    s.start(0, offset);
    if(name==='hurt')this.lastHurt=this.c.currentTime;
    this.playing.add(s);
    s.onended = () => this.playing.delete(s);
    return s;
  }
  // The uncut track hits at 40s and rings out after detonation. Follow the
  // live planting timestamp, including late joins, delayed decoding and pauses.
  syncBomb(bomb, time) {
    const active = bomb?.state === 'planted' || bomb?.state === 'done';
    const elapsed = active ? time - bomb.t0 : -1;
    const track = this.riser;
    if (!active && !track) return;
    const buffer = this.files.get(SOUNDS.bombRiser);
    const ready = this.c?.state === 'running' && elapsed >= 0 && elapsed < buffer?.duration;
    if (track) {
      // Ignore normal frame/audio quantum jitter. A long stalled frame can
      // leave the free-running audio clock ahead of the local simulation.
      if (ready && track.t0 === bomb.t0 && Math.abs(this.c.currentTime - track.start - elapsed) < .06) return;
      track.source.stop();
      this.riser = null;
    }
    if (!ready) return;
    const start = this.c.currentTime - elapsed;
    const source = this.play('bombRiser', null, { bus: 'music', offset: elapsed });
    if (source) this.riser = { source, start, t0: bomb.t0 };
  }
  // where your ears are
  listen(x, y, z, yaw) {
    const l = this.c?.listener;
    if (!l?.positionX) return;
    l.positionX.value = x;
    l.positionY.value = y;
    l.positionZ.value = z;
    l.forwardX.value = -Math.sin(yaw);
    l.forwardZ.value = -Math.cos(yaw);
  }
  // a sound that goes on until it is stopped, such as planting the bomb
  hold(name, at) {
    this.release();
    this.held = this.play(name, at);
  }
  release() {
    try {
      this.held?.stop();
    } catch {
      /* already over */
    }
    this.held = null;
  }

  // the menus use these
  hover() {
    this.play('hover');
  }
  tap() {
    this.play('tap');
  }
  ui() {
    this.play('click');
  }
  page() {
    this.play('page');
  }
}
