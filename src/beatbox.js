// Sounds made by code instead of files. Each one fills a list of samples between -1 and 1.
// A bass drum made with the mouth: a "B" that pops off the lips, a pitch that falls fast, and a little breath behind it.
export function kick(rate) {
  const n = Math.floor(rate * 0.34),
    out = new Float32Array(n);
  let turn = 0,
    low = 0,
    mid = 0,
    was = 0,
    top = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate,
      noise = Math.random() * 2 - 1,
      hz = 52 + 190 * Math.exp(-t * 34);
    turn += (hz / rate) * Math.PI * 2;
    low += (noise - low) * 0.11; // the lips
    mid += (noise - mid) * 0.05;
    const breath = mid - was * 0.96; // the air after them
    was = mid;
    // the hollow of the mouth gives the voice behind the note, an "uh"
    const voice = Math.sin(turn) + 0.35 * Math.sin(turn * 2 + 0.4) + 0.2 * Math.sin(turn * 3) * Math.exp(-t * 20);
    const v = Math.tanh(2.1 * voice * Math.exp(-t * 11)) * 0.8 + low * 2.4 * Math.exp(-t * 75) + breath * 1.6 * Math.exp(-t * 16);
    out[i] = v * Math.min(1, t * 900) * Math.min(1, (n - i) / (rate * 0.03));
    top = Math.max(top, Math.abs(out[i]));
  }
  for (let i = 0; i < n; i++) out[i] *= 0.95 / top;
  return out;
}
export const MADE = { 'burst.lasse': kick };
