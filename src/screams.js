// The sounds of the planet, made on the spot: screams, whistles, bangs and boings. No sound files.
// Put a sound of the same name in SOUNDS (src/audio.js) and that one is played instead.
let hiss = null;
const noise = (c) => {
  if (hiss) return hiss;
  hiss = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const d = hiss.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return hiss;
};
const some = (a, b) => a + Math.random() * (b - a);

export function scream(snd, name, at = null, { far = 70, vol = 1 } = {}) {
  if (snd.play(name, at, { far, vol })) return;
  const c = snd.c;
  if (!c || c.state !== 'running') return;
  const t = c.currentTime,
    out = c.createGain();
  out.gain.value = vol;
  if (at) {
    const p = c.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'linear';
    p.refDistance = 2;
    p.maxDistance = far;
    p.positionX.value = at.x;
    p.positionY.value = at.y;
    p.positionZ.value = at.z;
    out.connect(p).connect(snd.bus.fx);
  } else out.connect(snd.bus.fx);
  // a loudness that follows [seconds, value] points
  const loud = (points) => {
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      for (const [s, v] of points) g.gain.linearRampToValueAtTime(Math.max(0.0001, v), t + s);
      return g;
    },
    tone = (type, f, points, end, to = out) => {
      const o = c.createOscillator(),
        g = loud(points);
      o.type = type;
      o.frequency.setValueAtTime(f[0][1], t);
      for (const [s, v] of f) o.frequency.linearRampToValueAtTime(v, t + s);
      o.connect(g).connect(to);
      o.start(t);
      o.stop(t + end);
      return o;
    },
    air = (type, f, q, points, end, to = out) => {
      const s = c.createBufferSource(),
        b = c.createBiquadFilter(),
        g = loud(points);
      s.buffer = noise(c);
      s.loop = true;
      b.type = type;
      b.Q.value = q;
      b.frequency.setValueAtTime(f[0], t);
      b.frequency.exponentialRampToValueAtTime(f[1], t + end);
      s.connect(b).connect(g).connect(to);
      s.start(t, Math.random() * 0.8);
      s.stop(t + end);
    };
  const make = {
    // an old lady: a cracked voice through a wide open mouth
    yell() {
      const len = some(0.8, 1.15),
        f = some(520, 700),
        throat = c.createGain(),
        shake = c.createOscillator(),
        deep = c.createGain();
      const v = tone(
        'sawtooth',
        [
          [0, f * 0.7],
          [0.12, f * 1.25],
          [len * 0.6, f * 1.35],
          [len, f * 0.75],
        ],
        [
          [0.05, 0.5],
          [len * 0.7, 0.42],
          [len, 0],
        ],
        len + 0.05,
        throat,
      );
      shake.frequency.value = some(9, 13);
      deep.gain.value = f * 0.09;
      shake.connect(deep).connect(v.frequency);
      shake.start(t);
      shake.stop(t + len);
      air(
        'bandpass',
        [2400, 1900],
        1,
        [
          [0.05, 0.16],
          [len, 0],
        ],
        len,
        throat,
      );
      for (const [hz, k, q] of [
        [950, 1.1, 5],
        [1500, 0.9, 7],
        [3000, 0.6, 6],
      ]) {
        const b = c.createBiquadFilter(),
          g = c.createGain();
        b.type = 'bandpass';
        b.frequency.value = hz * some(0.94, 1.06);
        b.Q.value = q;
        g.gain.value = k;
        throat.connect(b).connect(g).connect(out);
      }
    },
    dive() {
      tone(
        'sine',
        [
          [0, 2300],
          [1.5, 480],
        ],
        [
          [0.2, 0.1],
          [1.4, 0.3],
          [1.5, 0],
        ],
        1.55,
      );
    },
    crash() {
      air(
        'lowpass',
        [2600, 90],
        0.6,
        [
          [0.01, 1],
          [0.8, 0],
        ],
        0.9,
      );
      tone(
        'sine',
        [
          [0, 130],
          [0.4, 34],
        ],
        [
          [0.01, 0.9],
          [0.5, 0],
        ],
        0.55,
      );
    },
    // an empty can on a hard floor
    clank() {
      for (const f of [830, 1370, 2210, 3140])
        tone(
          'triangle',
          [[0, f * some(0.95, 1.05)]],
          [
            [0.004, 0.14],
            [some(0.2, 0.5), 0],
          ],
          0.55,
        );
    },
    kaboom() {
      make.crash();
      air(
        'bandpass',
        [500, 2600],
        2,
        [
          [0.02, 0.6],
          [0.25, 0],
        ],
        0.3,
      );
    },
    boing() {
      tone(
        'sine',
        [
          [0, 110],
          [0.1, 300],
          [0.24, 170],
        ],
        [
          [0.01, 0.34],
          [0.24, 0],
        ],
        0.26,
      );
    },
    paper() {
      [660, 880, 1320].forEach((f, i) =>
        tone(
          'triangle',
          [[0, f]],
          [
            [i * 0.07 + 0.001, 0.0001],
            [i * 0.07 + 0.01, 0.2],
            [i * 0.07 + 0.22, 0],
          ],
          0.45,
        ),
      );
    },
  };
  make[name]?.();
}
