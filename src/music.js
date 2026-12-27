// The tape in the heaven speaker: five short pieces in the styles of the nineties, run together: piano house, eurodance, breakbeat, G-funk and trance.
// Every tune, bass line and drum pattern was written for this game, note by note, below. Nothing is sampled or copied from a record.
export const RATE = 32000,
  BPM = 128;
const S16 = 60 / BPM / 4, // seconds in a sixteenth
  BAR = 16,
  PART = 8 * BAR; // sixteenths in one piece
export const LENGTH = PART * 5 * S16; // seconds until it starts over
const hz = (n) => 440 * 2 ** ((n - 69) / 12),
  TAU = Math.PI * 2;

// x marks a hit, one letter for each sixteenth
const hits = (s) => [...s].flatMap((c, i) => (c === '.' ? [] : [[i, c === 'x' ? 1 : 0.45]]));

export function compose() {
  const N = Math.round(LENGTH * RATE),
    dry = new Float32Array(N), // drums
    mus = new Float32Array(N), // what gives way to the bass drum
    wet = new Float32Array(N), // what echoes
    pump = new Float32Array(N).fill(1);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  // draw a sound of `len` seconds at a sixteenth. Whatever runs over the end comes in at the start again, so the loop has no seam
  const lay = (to, at, len, f) => {
    const a = Math.round(at * S16 * RATE),
      n = Math.floor(len * RATE);
    for (let i = 0; i < n; i++) to[(a + i) % N] += f(i / RATE, i) * Math.min(1, (n - i) / 200);
  };

  // ------------------------------------------------ the drum machine
  const kick = (at, v = 1) => {
    let p = 0;
    lay(dry, at, 0.32, (t) => {
      p += ((47 + 150 * Math.exp(-t * 38)) / RATE) * TAU;
      return Math.tanh(1.7 * Math.sin(p) * Math.exp(-t * 9)) * 0.85 * v;
    });
    const a = Math.round(at * S16 * RATE);
    for (let i = 0; i < RATE * 0.22; i++) pump[(a + i) % N] = Math.min(pump[(a + i) % N], 0.35 + 0.65 * (i / (RATE * 0.22)));
  };
  const snare = (at, v = 1, tone = 185) =>
    lay(dry, at, 0.2, (t) => (rnd() * 0.42 * Math.exp(-t * 19) + Math.sin(TAU * tone * t) * 0.35 * Math.exp(-t * 30)) * v);
  const clap = (at, v = 1) => {
    let b = 0;
    lay(dry, at, 0.22, (t) => {
      const x = rnd();
      b += (x - b) * 0.35;
      return (x - b) * 0.5 * v * (t < 0.03 ? 1 - ((t * 100) % 1) * 0.8 : Math.exp(-(t - 0.03) * 21));
    });
  };
  const hat = (at, v = 1, len = 0.045) => {
    let b = 0;
    lay(dry, at, len * 4, (t) => {
      const x = rnd(),
        o = x - b;
      b = x;
      return o * 0.13 * v * Math.exp(-t / len);
    });
  };
  const beat = (from, bars, k, s, h, o, S = snare) => {
    for (let b = 0; b < bars; b++) {
      const at = from + b * BAR;
      for (const [i, v] of hits(k)) kick(at + i, v);
      for (const [i, v] of hits(s)) S(at + i, v);
      for (const [i, v] of hits(h)) hat(at + i, v);
      for (const [i, v] of hits(o)) hat(at + i, v * 1.1, 0.13);
    }
  };

  // ------------------------------------------------ the instruments. len in sixteenths
  const voice = (to, at, note, len, v, { wide = 0, cut = 0.3, close = 0, hold = 0.9, saws = 1, square = 0 }) => {
    const f = hz(note),
      ph = Array.from({ length: saws }, (_, i) => (i * 0.37) % 1),
      st = ph.map((_, i) => (f * (1 + (saws > 1 ? (i / (saws - 1) - 0.5) * wide : 0))) / RATE),
      T = len * S16 * hold;
    let a = 0,
      b = 0;
    lay(to, at, T + 0.05, (t) => {
      let x = 0;
      for (let i = 0; i < saws; i++) {
        ph[i] = (ph[i] + st[i]) % 1;
        x += square ? (ph[i] < 0.5 ? 1 : -1) : ph[i] * 2 - 1;
      }
      const c = Math.min(0.9, cut * Math.exp(-t * close) + 0.02);
      a += (x / saws - a) * c;
      b += (a - b) * c;
      return b * v * Math.min(1, t * 250) * (t < T ? 1 : Math.exp(-(t - T) * 90));
    });
  };
  const piano = (at, notes, len, v = 0.16) => {
    for (const n of notes) {
      const f = hz(n);
      lay(wet, at, len * S16 + 0.12, (t) => {
        const e = Math.exp(-t * 4.2) * (t < len * S16 ? 1 : Math.exp(-(t - len * S16) * 30));
        return (
          (Math.sin(TAU * f * t) + 0.6 * Math.sin(TAU * 2 * f * t) * Math.exp(-t * 3) + 0.4 * Math.sin(TAU * 3.01 * f * t) * Math.exp(-t * 7) + 0.25 * Math.sin(TAU * 5.02 * f * t) * Math.exp(-t * 14)) *
          e *
          v
        );
      });
    }
  };
  const sub = (at, note, len, v = 0.42) => {
    const f = hz(note);
    lay(mus, at, len * S16, (t) => Math.tanh(1.5 * Math.sin(TAU * f * t)) * v * Math.min(1, t * 200));
  };
  // a line of [sixteenth, note, length]
  const line = (from, L, f) => {
    for (const [i, n, l] of L) f(from + i, n, l);
  };

  // the four chords, two bars each: A minor 9, F major 7, D minor 7, E minor 7
  const chords = [
      [57, 60, 64, 67, 71],
      [53, 57, 60, 64, 69],
      [50, 57, 60, 65, 69],
      [52, 55, 59, 62, 67],
    ],
    roots = [33, 29, 38, 28];

  // 1. piano house
  let o = 0;
  beat(o, 8, 'x...x...x...x...', '....x.......x...', 'o.o.o.o.o.o.o.oo', '..x...x...x...x.', clap);
  chords.forEach((c, i) => {
    const a = o + i * 32;
    for (const [q, l] of [[0, 2], [3, 2], [6, 3], [11, 2], [14, 2], [17, 2], [20, 3], [25, 2], [27, 4]]) piano(a + q, c.slice(q % 2 ? 1 : 0).map((n) => n + 12), l);
    for (const q of [2, 6, 7, 10, 14, 18, 22, 23, 26, 30]) voice(mus, a + q, roots[i] + (q % 4 === 3 ? 12 : 0), 1.6, 0.5, { cut: 0.2, close: 9, square: 1 });
  });
  // 2. eurodance: a bass between the beats and a loud lead
  o = PART;
  beat(o, 8, 'x...x...x...x...', '....x.......x...', 'oooooooooooooooo', '..x...x...x...x.', clap);
  const riff = [[0, 76, 2], [3, 72, 1], [5, 74, 2], [8, 71, 2], [10, 72, 3], [14, 69, 2], [16, 74, 2], [19, 77, 1], [21, 76, 2], [24, 72, 1], [26, 71, 2], [29, 67, 3]],
    answer = [[0, 69, 2], [3, 72, 1], [5, 77, 2], [8, 76, 2], [10, 74, 2], [13, 72, 3], [16, 71, 3], [19, 67, 1], [21, 71, 2], [24, 74, 2], [27, 76, 2], [30, 79, 2]];
  for (let i = 0; i < 4; i++) {
    const a = o + i * 32;
    line(a, i % 2 ? answer : riff, (q, n, l) => voice(wet, q, n, l, 0.3, { saws: 4, wide: 0.014, cut: 0.42 }));
    for (let q = 2; q < 32; q += 4) voice(mus, a + q, roots[i] + 12, 1.8, 0.62, { cut: 0.25, close: 5, saws: 2, wide: 0.008 });
    voice(mus, a, chords[i][0] + 12, 31, 0.07, { saws: 3, wide: 0.012, cut: 0.16 });
    voice(mus, a, chords[i][2] + 12, 31, 0.07, { saws: 3, wide: 0.012, cut: 0.16 });
  }
  // 3. breakbeat: broken drums, a deep bass and short stabs
  o = PART * 2;
  for (let i = 0; i < 4; i++) {
    const a = o + i * 32;
    beat(a, 1, 'x..x......x..x..', '....x..o.o..x...', 'x.x.x.x.x.x.x.x.', '..............x.');
    beat(a + BAR, 1, 'x.x.......x.....', '....x..o.o.x..xo', 'x.x.xxx.x.x.x.x.', '......x.........');
    for (const [q, l] of [[0, 3], [3, 3], [10, 4], [16, 5], [22, 2], [26, 5]]) sub(a + q, roots[i] + (q === 22 ? 12 : 0) + (roots[i] < 30 ? 12 : 0), l);
    for (const q of [6, 9, 20, 25]) for (const n of chords[i].slice(1, 4)) voice(wet, a + q, n + 12, 1.3, 0.17, { saws: 3, wide: 0.03, cut: 0.6, close: 14 });
  }
  line(o + 64, [[0, 81, 6], [8, 79, 3], [12, 76, 4], [18, 77, 6], [26, 74, 5], [32, 76, 8], [42, 71, 4], [48, 74, 6], [56, 79, 8]], (q, n, l) =>
    voice(wet, q, n, l, 0.15, { saws: 2, wide: 0.006, cut: 0.14, square: 1 }),
  );
  // 4. G-funk: half as fast, with a thin whistle that slides
  o = PART * 3;
  beat(o, 8, 'x.....x...x.....', '........x.......', '..o...o...o...o.', '');
  let was = 81;
  for (let i = 0; i < 4; i++) {
    const a = o + i * 32;
    for (const [q, l, u] of [[0, 5, 0], [6, 2, 0], [8, 3, 12], [13, 3, 7], [16, 5, 0], [23, 2, 12], [26, 2, 10], [28, 3, 7]]) voice(mus, a + q, roots[i] + u + (roots[i] < 30 ? 12 : 0), l, 0.62, { cut: 0.12, close: 3, square: 1 });
    for (const q of [4, 12, 20, 28]) piano(a + q, chords[i].map((n) => n + 12), 2, 0.07);
    line(a, [[[0, 88, 6], [7, 86, 2], [10, 83, 5], [18, 84, 4], [23, 81, 8]], [[0, 84, 5], [6, 81, 2], [9, 86, 6], [17, 88, 3], [21, 84, 9]], [[2, 81, 4], [7, 84, 3], [11, 89, 5], [18, 86, 12]], [[0, 83, 6], [8, 86, 3], [12, 91, 4], [18, 88, 3], [22, 83, 9]]][i], (q, n, l) => {
      const from = was;
      let p = 0;
      was = n;
      lay(wet, q, l * S16, (t) => {
        p += (hz(n + (from - n) * Math.exp(-t * 28)) * (1 + 0.006 * Math.sin(t * 34) * Math.min(1, t * 4))) / RATE;
        return Math.sin(p * TAU) * 0.13 * Math.min(1, t * 60) * Math.min(1, (l * S16 - t) * 40);
      });
    });
  }
  // 5. trance: broken chords that open up, and at the end everything meets
  o = PART * 4;
  beat(o + 32, 6, 'x...x...x...x...', '....x.......x...', 'o.o.o.o.o.o.o.o.', '..x...x...x...x.', clap);
  for (let q = 24; q < 32; q++) snare(o + q, 0.25 + (q - 24) * 0.08, 240);
  for (let i = 0; i < 4; i++) {
    const a = o + i * 32,
      c = chords[i];
    for (let q = 0; q < 32; q++) voice(wet, a + q, c[[0, 2, 4, 1, 3, 2, 4, 3][q % 8]] + 12 + (q % 16 > 11 ? 12 : 0), 0.9, 0.2, { saws: 2, wide: 0.01, cut: 0.1 + ((i * 32 + q) / 128) * 0.45, close: 9 });
    for (const n of c) voice(mus, a, n, 32, 0.075, { saws: 3, wide: 0.016, cut: 0.1 + i * 0.05 });
    if (i) for (let q = 0; q < 32; q++) if (q % 4) voice(mus, a + q, roots[i] + 12, 0.9, 0.42, { cut: 0.16, close: 8, saws: 2, wide: 0.006 });
  }
  line(o + 64, riff, (q, n, l) => voice(wet, q, n, l, 0.17, { saws: 4, wide: 0.014, cut: 0.35 }));
  line(o + 96, answer, (q, n, l) => voice(wet, q, n, l, 0.2, { saws: 4, wide: 0.014, cut: 0.4 }));

  // ------------------------------------------------ the desk: echo, then everything together
  const D = Math.round(3 * S16 * RATE),
    out = new Float32Array(N);
  for (let r = 0; r < 2; r++) for (let i = 0; i < N; i++) out[i] = wet[i] + out[(i - D + N) % N] * 0.32;
  for (let i = 0; i < N; i++) out[i] = dry[i] * 0.9 + (mus[i] + out[i]) * pump[i];
  // all five pieces equally loud, with a short slope between them
  const M = N / 5,
    even = Array.from({ length: 5 }, (_, p) => {
      let s = 0;
      for (let i = p * M; i < (p + 1) * M; i++) s += out[i | 0] ** 2;
      return 0.3 / Math.sqrt(s / M);
    });
  let top = 0,
    v = even[0];
  for (let i = 0; i < N; i++) {
    v += (even[Math.min(4, Math.floor(i / M))] - v) * 0.0008;
    out[i] = Math.tanh(out[i] * v);
    top = Math.max(top, Math.abs(out[i]));
  }
  for (let i = 0; i < N; i++) out[i] *= 0.92 / top;
  return out;
}
