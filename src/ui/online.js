// Screens for playing together: the list of servers, choosing a side, and the host menu.
import { opt, save } from '../settings.js';
import { FISH_ROOM } from '../sim/herring.js';
const el = (h, p) => {
  const t = document.createElement('template');
  t.innerHTML = h.trim();
  const n = t.content.firstChild;
  p?.append(n);
  return n;
};
const esc = (s) => String(s ?? '').replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);

// ---------------------------------------------------------------- find a server, or make one
export class Lobby {
  constructor(net, snd, maps) {
    this.net = net;
    this.map = opt.map;
    this.n = el(
      `<div class="lob"><section><h3 class="where">Servers on this WiFi</h3><div class="srv"></div><p class="at"></p></section><form><h3>Create a server</h3><label>Your name<input name="who" type="text" maxlength="16" spellcheck="false" autocomplete="off"></label><label>Server name<input name="srv" type="text" maxlength="24" spellcheck="false" autocomplete="off"></label><div class="pick maps">${Object.keys(
        maps,
      )
        .map((m) => `<button type="button" data-v="${m}"><span><b>${maps[m][0]}</b></span></button>`)
        .join('')}</div><label class="fish"><input type="checkbox" name="fish"> Surströmming instead of gas (Udpost 07 host)</label><button class="go" type="submit">Create</button><p class="err atk"></p></form></div>`,
    );
    const f = (this.f = this.n.querySelector('form'));
    f.who.value = opt.name === 'You' ? '' : opt.name;
    f.addEventListener('input', () => {
      this.error('');
      if (f.who.value.trim()) {
        opt.name = f.who.value.trim();
        save();
      }
    });
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!this.named()) return;
      snd.start();
      snd.ui();
      const name = f.srv.value.trim() || `${opt.name}’s server`;
      net.send({ k: 'make', who: opt.name, name: (f.fish.checked?FISH_ROOM:'')+name, map: this.map });
    });
    this.n.addEventListener('click', (e) => {
      const m = e.target.closest('.maps button'),
        j = e.target.closest('[data-join]');
      if (m) {
        this.map = m.dataset.v;
        this.draw();
        snd.tap();
      }
      if (j && this.named()) {
        snd.start();
        snd.ui();
        net.send({ k: 'join', id: +j.dataset.join, who: opt.name });
      }
    });
  }
  named() {
    const f = this.f;
    if (f.who.value.trim()) return true;
    this.error('Write your name first.');
    f.who.focus();
    return false;
  }
  error(t) {
    this.f.querySelector('.err').textContent = t;
  }
  draw(maps = this.names) {
    this.names = maps;
    const { net, n } = this;
    n.querySelectorAll('.maps button').forEach((b) => b.classList.toggle('on', b.dataset.v === this.map));
    const go = this.f.querySelector('.go');
    go.disabled = !net.ok;
    n.querySelector('.where').textContent = net.web ? 'Open servers' : 'Servers on this WiFi';
    n.querySelector('.srv').innerHTML = !net.ok
      ? location.protocol === 'https:'
        ? '<p>No connection. Trying again.</p>'
        : '<p>No connection. Start the game with <code>npm run host</code> to play together.</p>'
      : net.rooms.length
        ? net.rooms
            .map(
              (r) =>
                `<div class="rm"><div><b>${esc(r.name)}</b><small>${maps[r.map]?.[0] || ''}, ${r.phase === 'warmup' ? 'warm-up' : `MR${r.half}, ${r.score}`}. Host: ${esc(r.host)}</small></div><span>${r.n} of ${r.seats}${r.bots ? `<small>${r.bots} bot${r.bots > 1 ? 's' : ''}</small>` : ''}</span><button class="go" data-join="${r.id}" ${r.n >= r.seats ? 'disabled' : ''}>Join</button></div>`,
            )
            .join('')
        : '<p>Nobody has made a server yet. Create one, and it shows up here for everyone.</p>';
    const here = ['localhost', '127.0.0.1'].includes(location.hostname) ? net.at : [location.origin];
    n.querySelector('.at').innerHTML =
      net.ok && here.length
        ? `${net.web ? 'The others open this in their browser' : 'Others on the same WiFi open this in their browser'}:${here.map((a) => `<b>${esc(a)}</b>`).join('')}${net.web ? 'The match runs in the browser of whoever creates the server, so keep that tab open.' : ''}`
        : '';
  }
}

// ---------------------------------------------------------------- choose a side
export class Sides {
  constructor(root, pick) {
    this.n = el(
      '<div class="veil hide" id="sides"><div><h2>Choose your team</h2><div class="pick"></div><div class="low"><button class="go alt" data-v="auto">Choose for me</button><button class="go alt" data-v="watch">Watch</button><button class="go alt back">Back</button></div></div></div>',
      root,
    );
    this.open = false;
    this.n.addEventListener('click', (e) => {
      const b = e.target.closest('[data-v]');
      if (b && !b.disabled) pick(b.dataset.v);
      else if (e.target.closest('.back')) pick(null);
    });
  }
  show(on, g, first) {
    this.open = on;
    this.n.classList.toggle('hide', !on);
    if (on) {
      this.n.querySelector('.back').classList.toggle('hide', !!first);
      this.key = null;
      this.draw(g);
    }
  }
  draw(g) {
    const S = (t) => g.players.filter((p) => p.team === t),
      key = g.players.map((p) => p.name + p.team + p.brain).join();
    if (key === this.key) return;
    this.key = key;
    this.n.querySelector('.pick').innerHTML = [
      ['atk', 'Attackers', 'Plant the bomb and guard it'],
      ['def', 'Defenders', 'Stop them, or defuse it'],
    ]
      .map(([t, n, d], i) => {
        const L = S(t),
          full = L.length >= 5 && !L.some((p) => p.brain),
          mine = g.home.team === t && !g.home.ghost;
        return `<button data-v="${t}" class="${mine ? 'on' : ''}" ${full ? 'disabled' : ''}><b class="${t}">${n}</b>${full ? 'This side is full' : d}<span>${Array.from({ length: 5 }, (_, k) => (L[k] ? `<i class="${L[k].brain ? 'bot' : ''}">${esc(L[k].name)}</i>` : '<i class="free">Free</i>')).join('')}</span><kbd>${i + 1}</kbd></button>`;
      })
      .join('');
  }
}

// ---------------------------------------------------------------- what the host decides
const HALVES = [
    [3, 'First to 4'],
    [6, 'First to 7'],
    [12, 'First to 13'],
    [15, 'First to 16'],
  ],
  SKILLS = ['Easy', 'Normal', 'Hard'];
export class HostMenu {
  constructor(root, maps, act, closed) {
    this.maps = maps;
    this.open = false;
    this.half = 12;
    this.folk = null;
    this.sure = '';
    this.n = el(
      '<div class="veil hide" id="host"><div class="pane"><header><h2>Host menu</h2><button class="go alt" data-shut="1">Done</button></header><div class="in"></div><p class="say" role="status"></p></div></div>',
      root,
    );
    this.n.addEventListener('click', (e) => {
      if (e.target === this.n || e.target.closest('[data-shut]')) return closed();
      const b = e.target.closest('[data-a]');
      if (!b || b.disabled) return;
      const { a, v, c, p, n, ask } = b.dataset;
      if (a === 'half') {
        this.half = +n;
        this.draw(this.g);
        return;
      }
      if (ask && this.sure !== b.dataset.key) {
        this.sure = b.dataset.key;
        clearTimeout(this.calm);
        this.calm = setTimeout(() => {
          this.sure = '';
          this.draw(this.g);
        }, 3500);
        this.draw(this.g);
        return;
      }
      this.sure = '';
      act({ k: 'do', a, ...(v && { v }), ...(c && { c: +c }), ...(p && { p: +p }), ...(a === 'start' ? { n: this.half } : n && { n: +n }) });
      this.draw(this.g);
    });
  }
  show(on, g) {
    this.open = on;
    this.n.classList.toggle('hide', !on);
    this.sure = '';
    if (on) {
      this.key = null;
      this.say('');
      this.draw(g);
      this.n.querySelector('[data-a=start]')?.focus();
    }
  }
  say(t, bad) {
    const p = this.n.querySelector('.say');
    p.textContent = t;
    p.classList.toggle('atk', !!bad);
  }
  draw(g) {
    this.g = g;
    const F = this.folk;
    if (!g?.home || !F) return;
    const S = (t) => g.players.filter((p) => p.team === t),
      warm = g.phase === 'warmup',
      who = (p) => F.L.find((c) => c.p === p.id),
      empty = ['atk', 'def'].filter((t) => !S(t).length);
    const key = [g.players.map((p) => p.id + p.name + p.team + p.brain), JSON.stringify(F), warm, this.half, this.sure, g.you].join('|');
    if (key === this.key) return;
    this.key = key;
    const btn = (key, text, data, cls = '', off) =>
      `<button data-key="${key}" class="${cls}" ${Object.entries(data)
        .map(([k, v]) => `data-${k}="${esc(v)}"`)
        .join(' ')} ${off ? 'disabled' : ''}>${text}</button>`;
    const ask = (key, text, sure, data) => btn(key, this.sure === key ? sure : text, { ...data, ask: 1 }, this.sure === key ? 'sure' : '');
    const man = (c, team) => {
      const me = c.c === F.me,
        o = team === 'atk' ? 'def' : 'atk';
      return `<li><b>${esc(c.n)}</b>${me ? '<small>You, the host</small>' : ''}<span>${team ? btn('m' + c.c, 'Switch side', { a: 'move', c: c.c, v: o }) : btn('mc' + c.c, 'To attackers', { a: 'move', c: c.c, v: 'atk' }) + btn('mv' + c.c, 'To defenders', { a: 'move', c: c.c, v: 'def' })}${me ? '' : ask('h' + c.c, 'Make host', 'Hand over?', { a: 'host', c: c.c }) + ask('k' + c.c, 'Kick', 'Kick now?', { a: 'kick', c: c.c })}</span></li>`;
    };
    const row = (p) => {
        const c = who(p);
        return c
          ? man(c, p.team)
          : `<li><b class="bot">${esc(p.name)}</b><small>Bot</small><span>${btn('b' + p.id, 'Remove', { a: 'lose', p: p.id })}</span></li>`;
      },
      watch = F.L.filter((c) => c.p < 0);
    const at = document.activeElement?.dataset?.key,
      inn = this.n.querySelector('.in'),
      top = inn.scrollTop;
    inn.innerHTML = `<section class="run"><div>${btn('start', warm ? 'Start match' : 'Restart match', { a: 'start' }, 'go', empty.length)}${btn('warm', 'Back to warm-up', { a: 'warmup' }, 'go alt', warm)}</div><p>${empty.length ? `The ${empty[0] === 'atk' ? 'attackers' : 'defenders'} have nobody yet. Add a bot or a player to start.` : warm ? 'You are in warm-up.' : `Match on, ${g.score.join(' to ')}.`}</p></section>
      <section class="set3"><div><h3>Length</h3><div class="opts">${HALVES.map(([n, t]) => btn('n' + n, t, { a: 'half', n }, n === this.half ? 'on' : '')).join('')}</div></div><div><h3>Map</h3><div class="opts">${Object.keys(
        this.maps,
      )
        .map((m) => btn('map' + m, this.maps[m][0], { a: 'map', v: m }, m === F.map ? 'on' : ''))
        .join(
          '',
        )}</div></div><div><h3>Bot skill</h3><div class="opts">${SKILLS.map((t, i) => btn('s' + i, t, { a: 'skill', n: i }, i === F.skill ? 'on' : '')).join('')}</div></div></section>
      <section class="teams">${[
        ['atk', 'Attackers'],
        ['def', 'Defenders'],
      ]
        .map(([t, n]) => {
          const L = S(t);
          return `<div><h3 class="${t}">${n}<small>${L.length} of 5</small></h3><ul>${L.map(row).join('')}</ul>${btn('add' + t, 'Add bot', { a: 'add', v: t }, 'lnk', L.length >= 5)}</div>`;
        })
        .join('')}</section>
      ${watch.length ? `<section><h3>Watching</h3><ul>${watch.map((c) => man(c, '')).join('')}</ul></section>` : ''}
      <section class="opts all">${btn('fill', 'Fill with bots', { a: 'fill' }, '', S('atk').length + S('def').length >= 10)}${btn('kill', 'Kill all bots', { a: 'kill' }, '', !g.players.some((p) => p.brain))}${btn('clear', 'Remove all bots', { a: 'clear' }, '', !g.players.some((p) => p.brain))}</section>`;
    inn.scrollTop = top;
    if (at) inn.querySelector(`[data-key="${at}"]`)?.focus();
  }
}
