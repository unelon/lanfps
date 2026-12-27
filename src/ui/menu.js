// The settings screen: tabs, sliders, switches, and keys you can give away.
import { opt, save, TABS, ACTIONS, PRESET, DEF, bind, resetKeys, keyName, labelOf } from '../settings.js';
const el = (h) => {
  const t = document.createElement('template');
  t.innerHTML = h.trim();
  return t.content.firstChild;
};
const show = (v, u) => (u === '%' ? Math.round(v * 100) + '%' : u === '°' ? v + '°' : (+v.toFixed(2)).toString());
export function crossStyle(gap) {
  const l = opt.chSize,
    t = opt.chThick,
    a = -t / 2,
    S = opt.chStyle,
    lines =
      S === 'cross' || S === 'dotcross'
        ? [
            [a, -gap - l, t, l],
            [a, gap, t, l],
            [-gap - l, a, l, t],
            [gap, a, l, t],
          ]
        : [];
  return { lines, dot: S === 'dot' || S === 'dotcross' ? Math.max(2, t + 1) : 0, ring: S === 'ring' ? gap + l * 0.6 : 0 };
}
export function drawCross(box, gap) {
  const c = crossStyle(gap),
    I = box.querySelectorAll('i'),
    b = box.querySelector('b');
  box.style.setProperty('--ch', opt.chCol);
  for (let i = 0; i < 4; i++) {
    const q = c.lines[i];
    I[i].style.cssText = q ? `left:${q[0]}px;top:${q[1]}px;width:${q[2]}px;height:${q[3]}px` : 'display:none';
  }
  I[4].style.cssText = c.dot ? `left:${-c.dot / 2}px;top:${-c.dot / 2}px;width:${c.dot}px;height:${c.dot}px;border-radius:50%` : 'display:none';
  b.style.cssText = c.ring ? `width:${c.ring * 2}px;height:${c.ring * 2}px` : 'display:none';
}

export class Settings {
  // apply(key) is called after every change
  constructor(root, apply, snd) {
    this.apply = apply;
    this.snd = snd;
    this.tab = 0;
    const n = (this.n = el('<div class="set"><nav></nav><div class="rows"></div></div>'));
    root.append(n);
    n.addEventListener('click', (e) => {
      const t = e.target,
        tab = t.closest('[data-tab]'),
        pick = t.closest('[data-v]'),
        flip = t.closest('.flip'),
        key = t.closest('[data-key]'),
        act = t.closest('[data-act]');
      if (tab) {
        this.tab = +tab.dataset.tab;
        this.draw();
        this.snd.tap();
      } else if (pick) {
        const k = pick.closest('.rw').dataset.k,
          v = pick.dataset.v;
        this.set(k, isNaN(+v) || v === '' ? v : +v);
        this.snd.tap();
      } else if (flip) {
        const k = flip.closest('.rw').dataset.k;
        this.set(k, opt[k] ? 0 : 1);
        this.snd.tap();
      } else if (key) this.wait(key);
      else if (act) {
        this.snd.tap();
        if (act.dataset.act === 'wheelJump') {
          for (const [slot, code] of ['Space','WheelUp','WheelDown'].entries()) bind('jump',slot,code);
          this.note = 'Jump uses Space and both wheel directions. Each input can have one action.';
          this.apply('keys');
        } else if (act.dataset.act === 'keys') {
          resetKeys();
          this.note = 'All keys are back where they were.';
          this.apply('keys');
        } else if (act.dataset.act === 'all') {
          const T = TABS[this.tab][1];
          for (const [k] of T)
            if (k in DEF) {
              opt[k] = DEF[k];
            }
          if (this.tab === 0) Object.assign(opt, PRESET[DEF.quality]);
          save();
          for (const [k] of T) if (k in DEF) this.apply(k);
        } else if (act.dataset.act === 'full') {
          document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {});
        }
        this.draw(true);
      }
    });
    n.addEventListener('input', (e) => {
      const r = e.target.closest('.rw');
      if (!r) return;
      const k = r.dataset.k;
      if (e.target.type === 'range') {
        this.set(k, +e.target.value, true);
        const o = r.querySelector('output');
        if (o) o.textContent = show(opt[k], e.target.dataset.u);
        else r.querySelector('input[type=number]').value=opt[k].toFixed(3);
        fill(e.target);
      } else if(e.target.type==='number' && k==='zsens'){
        if(!e.target.value || !e.target.validity.valid)return;
        this.set(k,e.target.valueAsNumber,true);
        const range=r.querySelector('input[type=range]');
        range.value=opt[k];
        fill(range);
      } else if (e.target.type === 'text') {
        opt.name = e.target.value.replace(/[<>&]/g, '').slice(0, 16) || 'You';
        save();
        this.apply('name');
      }
      this.cross();
    });
    n.addEventListener('focusout',e=>{
      if(e.target.type==='number') e.target.value=opt.zsens.toFixed(3);
    });
    n.addEventListener('pointerover', (e) => {
      if (e.target.closest('button') && e.target !== this.over) {
        this.over = e.target;
        this.snd.hover();
      }
    });
    this.catch = (e) => {
      if (!this.at) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.type === 'keyup' || e.type === 'mouseup' || e.type === 'click' || e.type === 'contextmenu') return;
      const c = e.type === 'mousedown' ? 'Mouse' + e.button : e.type === 'wheel' ? (e.deltaY > 0 ? 'WheelDown' : 'WheelUp') : e.code;
      const [id, slot] = this.at;
      if (c !== 'Escape') {
        const from = bind(id, slot, c === 'Backspace' || c === 'Delete' ? '' : c);
        this.note = from ? `${keyName(c)} moved from “${labelOf(from)}” to “${labelOf(id)}”.` : '';
        this.lost = from;
        this.apply('keys');
      }
      this.stop();
    };
    this.draw();
  }
  get waiting() {
    return !!this.at;
  }
  wait(b) {
    this.at = [b.dataset.key, +b.dataset.slot];
    for (const t of ['keydown', 'keyup', 'mousedown', 'mouseup', 'wheel', 'contextmenu']) addEventListener(t, this.catch, { capture: true, passive: false });
    b.textContent = 'Press a key';
    b.classList.add('wait');
  }
  stop() {
    for (const t of ['keydown', 'wheel', 'mousedown']) removeEventListener(t, this.catch, { capture: true });
    setTimeout(() => {
      for (const t of ['keyup', 'mouseup', 'contextmenu']) removeEventListener(t, this.catch, { capture: true });
      this.at = null;
    }, 160);
    this.draw(true);
  }
  set(k, v, quiet) {
    opt[k] = v;
    if (k === 'quality' && PRESET[v]) {
      Object.assign(opt, PRESET[v]);
    } else if (k in PRESET.high) {
      opt.quality = Object.keys(PRESET).find((p) => Object.entries(PRESET[p]).every(([a, b]) => opt[a] === b)) || 'custom';
      if (quiet) this.n.querySelectorAll('[data-k=quality] [data-v]').forEach((b) => b.classList.toggle('on', b.dataset.v === opt.quality));
    }
    save();
    this.apply(k);
    if (!quiet) this.draw(true);
  }
  cross() {
    const b = this.n.querySelector('.chbox');
    if (b) drawCross(b.firstChild, opt.chGap + 2);
  }
  draw(stay) {
    const R = this.n.lastChild,
      top = R.scrollTop;
    this.n.firstChild.innerHTML = TABS.map((t, i) => `<button data-tab="${i}" class="${i === this.tab ? 'on' : ''}">${t[0]}</button>`).join('');
    R.innerHTML =
      TABS[this.tab][1]
        .map(([k, label, kind, ...a]) => {
          const row = (h, c = '') => `<div class="rw ${c}" data-k="${k}"><span>${label}</span>${h}</div>`;
          if(kind==='ratio')return row(
            `<div class="sl"><input type="range" aria-label="${label}" min="${a[0]}" max="${a[1]}" step="${a[2]}" value="${opt[k]}"><input type="number" aria-label="Exact zoom sensitivity ratio" min="${a[0]}" max="${a[1]}" step="${a[2]}" value="${opt[k].toFixed(3)}"></div>`);
          if (kind === 'range')
            return row(
              `<div class="sl"><input type="range" aria-label="${label}" min="${a[0]}" max="${a[1]}" step="${a[2]}" value="${opt[k]}" data-u="${a[3]}"><output>${show(opt[k], a[3])}</output></div>`,
            );
          if (kind === 'flip')
            return row(`<button class="flip ${opt[k] ? 'on' : ''}" role="switch" aria-checked="${!!opt[k]}" aria-label="${label}"><i></i></button>`);
          if (kind === 'pick')
            return row(
              `<div class="opts">${a[0]
                .map(([v, t]) => `<button data-v="${v}" class="${opt[k] == v ? 'on' : ''}">${t}</button>`)
                .join('')}</div>`,
            );
          if (kind === 'swatch')
            return row(
              `<div class="opts sw">${a[0].map((v) => `<button data-v="${v}" aria-label="${v}" class="${opt[k] === v ? 'on' : ''}" style="background:${v}"></button>`).join('')}</div>`,
            );
          if (kind === 'text') return row(`<input type="text" maxlength="16" spellcheck="false" aria-label="${label}" value="${opt.name.replace(/"/g, '')}">`);
          if (kind === 'act') return row('<div class="opts"><button data-act="full">Switch</button></div>');
          if (kind === 'cross') return '<div class="chbox"><div class="cr"><i></i><i></i><i></i><i></i><i></i><b></b></div></div>';
          if (kind === 'keys')
            return (
              `<p class="note">${this.note || 'Click a binding to change it. Backspace clears it. Escape cancels.'}</p>
              <button class="lnk" data-act="wheelJump">Jump with Space + Wheel up + Wheel down</button>
              <div class="bindings"><b>Primary</b><b>Alternate 1</b><b>Alternate 2</b></div>` +
              ACTIONS.map(
                ([g, L]) =>
                  `<h3>${g}</h3>` +
                  L.map(
                    ([id, t]) =>
                      `<div class="rw ky ${this.lost === id && !opt.keys[id].some((c) => c) ? 'lost' : ''}"><span>${t}</span><div>${[0, 1, 2].map((s) => `<button aria-label="${t}, binding ${s+1}" data-key="${id}" data-slot="${s}">${keyName(opt.keys[id][s]) || '&nbsp;'}</button>`).join('')}</div></div>`,
                  ).join(''),
              ).join('')
            );
          return '';
        })
        .join('') +
      `<div class="rw end"><span></span>${this.tab === 1 ? '<button class="lnk" data-act="keys">Reset the keys</button>' : ''}<button class="lnk" data-act="all">Reset this page</button></div>`;
    R.querySelectorAll('input[type=range]').forEach(fill);
    this.cross();
    if (stay) R.scrollTop = top;
  }
}
const fill = (i) => i.style.setProperty('--p', ((i.value - i.min) / (i.max - i.min)) * 100 + '%');
