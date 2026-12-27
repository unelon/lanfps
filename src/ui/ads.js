// Annoying adverts. Every two minutes everyone has a 40% chance of one, and it only goes away when you put the face back together.
// Each player's own browser rolls the dice, so a server has nothing to do with it. The match goes on behind it. The products do not exist.
import './ads.css';
import { icon } from '../render/icons.js';
import { card, SHAPE } from '../render/card.js';

export const EVERY = 120, // seconds
  CHANCE = 0.4;
const ADS = [
  ['BANANA PHONE 17', 'Now with 5G. That is five grams of banana!', 'pistol', '#ffe45c', '#ffcf2b'],
  ['TURD-O-MATIC', 'Why make your own? Ours come with free sweetcorn!', 'bomb', '#d8b98c', '#c9a470'],
  ['GRANNY’S GRAPES', 'Old ladies near you are bouncing for them!', 'smg', '#d9b8f0', '#c79de6'],
  ['PINEAPPLE SHAMPOO', 'For the wild look. Ouch included!', 'shotgun', '#ffd98a', '#ffc65c'],
  ['MELON AIRLINES', 'One way only. No seats. No brakes. No regrets!', 'launcher', '#b9e8b0', '#9bdc90'],
  ['DRAGONFRUIT INSURANCE', 'Hit by a sausage? You may be owed one dragonfruit!', 'plasma', '#ffb8da', '#ff9ac9'],
];
const any = (n) => Math.floor(Math.random() * n),
  ACROSS = 3,
  DOWN = 3;
let face = null;

// The face, cut into pieces that lie in the wrong places. Drag one onto another, or click both, and they change places
function puzzle(box, done) {
  face ||= card().toDataURL('image/jpeg', 0.9);
  const n = ACROSS * DOWN,
    L = Array.from({ length: n }, (_, i) => i); // which piece lies where
  while (L.filter((p, i) => p === i).length > 1)
    for (let i = n - 1; i > 0; i--) {
      const j = any(i + 1);
      [L[i], L[j]] = [L[j], L[i]];
    }
  box.innerHTML = `<p>Put the face back together</p><div class="face" style="--w:${ACROSS};--h:${DOWN};--shape:${SHAPE}">${L.map((_, i) => `<b data-i="${i}"></b>`).join('')}</div>`;
  const all = box.querySelector('.face'),
    P = [...all.children];
  let one = null,
    over = false;
  const draw = () =>
    P.forEach((q, i) => {
      const x = L[i] % ACROSS,
        y = Math.floor(L[i] / ACROSS);
      q.dataset.p = L[i];
      q.style.background = `url(${face}) ${(x / (ACROSS - 1)) * 100}% ${(y / (DOWN - 1)) * 100}% / ${ACROSS * 100}% ${DOWN * 100}%`;
      q.classList.toggle('on', i === one);
    });
  const swap = (a, b) => {
    [L[a], L[b]] = [L[b], L[a]];
    one = null;
    if (L.every((p, i) => p === i)) {
      over = true;
      all.classList.add('whole');
      setTimeout(done, 450);
    }
  };
  const at = (e) => {
    const q = document.elementFromPoint(e.clientX, e.clientY)?.closest('#ad .face b');
    return q ? +q.dataset.i : null;
  };
  all.onpointerdown = (e) => {
    const i = at(e);
    if (over || i === null) return;
    if (one !== null && one !== i) swap(one, i);
    else one = i;
    draw();
  };
  all.onpointerup = (e) => {
    const i = at(e);
    if (over || one === null || i === null || i === one) return;
    swap(one, i);
    draw();
  };
  draw();
}

export class Ads {
  // on: { open, shut }
  constructor(root, snd, on) {
    this.on = on;
    this.snd = snd;
    this.clock = 0;
    this.due = this.open = false;
    this.n = document.createElement('div');
    this.n.id = 'ad';
    this.n.className = 'hide';
    root.append(this.n);
  }
  // free: nothing else is in the way right now. An advert that is due waits for that
  tick(dt, free) {
    this.clock += dt;
    if (this.clock >= EVERY) {
      this.clock -= EVERY;
      if (!this.open && Math.random() < CHANCE) this.due = true;
    }
    if (this.due && free && !this.open) this.show();
  }
  show(which = any(ADS.length)) {
    const [name, say, fruit, c1, c2] = ADS[which];
    this.due = false;
    this.open = true;
    this.n.innerHTML = `<div class="paper" style="--c1:${c1};--c2:${c2}"><header><span>Advert. Solve the puzzle to close it</span><button type="button" aria-label="Close">X</button></header><h1>${name}</h1><p class="say">${say}</p>${icon(fruit, 'what')}<div class="puzzle"></div></div>`;
    this.n.classList.remove('hide');
    // of course that does not work
    this.n.querySelector('header button').onclick = () => this.shake();
    puzzle(this.n.querySelector('.puzzle'), () => {
      this.snd.play('buy');
      this.close();
    });
    this.snd.play('ad') || this.jingle();
    this.on.open();
  }
  shake() {
    const p = this.n.querySelector('.puzzle');
    p.classList.remove('no');
    void p.offsetWidth;
    p.classList.add('no');
  }
  close() {
    if (!this.open) return;
    this.open = false;
    this.n.classList.add('hide');
    this.n.innerHTML = '';
    this.on.shut();
  }
  // back in the menu nobody has to finish it
  drop() {
    this.due = false;
    this.clock = 0;
    this.close();
  }
  jingle() {
    const { c, bus } = this.snd;
    if (!c || c.state !== 'running') return;
    [523, 659, 784, 659, 1047, 784, 1047].forEach((f, i) => {
      const o = c.createOscillator(),
        g = c.createGain(),
        t = c.currentTime + i * 0.13;
      o.type = 'square';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.07, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      o.connect(g).connect(bus.fx);
      o.start(t);
      o.stop(t + 0.13);
    });
  }
}
