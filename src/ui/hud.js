// Everything drawn over the world: status, shop, scoreboard, messages.
import { W, GEAR, SHOP, GRENADES, MAYFLY, costOf, offer, spreadOf } from '../sim/weapons.js';
import { RULES } from '../sim/game.js';
import { skinId } from '../sim/herring.js';
import { sites, bridges, map, GW, GH } from '../sim/map.js';
import { bent, lifted } from '../render/bend.js';
import { planetMap } from '../render/planet.js';
import { icon } from '../render/icons.js';
import { opt, K } from '../settings.js';
import { drawCross } from './menu.js';
export const TEAM = { atk: 'Attackers', def: 'Defenders' };
const el = (h, p) => {
  const t = document.createElement('template');
  t.innerHTML = h.trim();
  const n = t.content.firstChild;
  p.append(n);
  return n;
};
const esc = (s) => s.replace(/[<&]/g, (c) => (c === '<' ? '&lt;' : '&amp;'));
const HOW = {
  idle: 'standing still',
  bomb: 'the bomb',
  fall: 'a fall',
  fire: 'Fire Grenade',
  burn: 'burning ground',
  poison: 'Gas Grenade',
  host: 'the host',
  lightning: 'lightning',
};
Object.assign(HOW, { can: 'a diving beer can', sausage: 'a diving sausage', granny: 'an old lady on a jumping ball' });

export class Hud {
  constructor(root) {
    this.root = root;
    const g = (this.game = el('<div id="hud" class="hide"></div>', root)),
      q = {};
    this.q = q;
    const add = (k, h) => (q[k] = el(h, g));
    add('scope', '<div id="scope" class="hide"></div>');
    add('cross', '<div id="cross" class="cr"><i></i><i></i><i></i><i></i><i></i><b></b></div>');
    add('dark', '<div id="dark"><u></u></div>');
    add('tags', '<div id="tags"></div>');
    add('hit', '<div id="hit"></div>');
    add(
      'top',
      '<div id="top"><div class="pips"></div><div class="sc"></div><div id="clock"></div><div class="sc"></div><div class="pips"></div><div id="mount"></div></div>',
    );
    add('radar', '<canvas id="radar" width="416" height="416"></canvas>');
    add('place', '<div id="place" class="sh"></div>');
    add('money', '<div id="money" class="sh"></div>');
    add(
      'life',
      '<div id="life" class="sh"><div class="stat"><b></b><small>Health</small><i><u></u></i></div><div class="stat"><b></b><small></small><i><u></u></i></div></div>',
    );
    add('arm', '<div id="arm" class="sh"><div class="n"></div><div class="a"></div></div>');
    add('slots', '<div id="slots" class="sh"></div>');
    add('feed', '<div id="feed"></div>');
    add('say', '<div id="say" class="sh"></div>');
    add('banner', '<div id="banner" class="sh"><h1></h1><p></p></div>');
    add('work', '<div id="work" class="sh hide"></div>');
    add('air', '<div id="air" class="sh hide"><i></i><i></i><i></i><i></i><div><p></p><div class="bar"><u></u></div></div></div>');
    add('tip', '<div id="tip" class="sh"></div>');
    add('fps', '<div id="fps" class="sh hide"></div>');
    add('spec', '<div id="spec" class="sh hide"></div>');
    add('film', '<div id="film" class="hide"></div>');
    add('shop', '<div id="shop" class="pane hide"></div>');
    add('board', '<div id="board" class="pane hide"></div>');
    this.dirs = [];
    this.cat = -1;
    this.cache = {};
    q.shop.addEventListener('click', (e) => {
      const b = e.target.closest('.it');
      if (b) this.onBuy(b.dataset.id);
    });
    q.shop.addEventListener('mouseover', (e) => {
      const b = e.target.closest('.it');
      if (b) this.about(b.dataset.id);
    });
    q.shop.addEventListener('focusin', (e) => {
      const b = e.target.closest('.it');
      if (b) this.about(b.dataset.id);
    });
  }
  set(n, k, v, prop = 'textContent') {
    const c = this.cache;
    if (c[k] === v) return;
    c[k] = v;
    n[prop] = v;
  }
  begin(g, me) {
    for (const n of this.game.querySelectorAll('.dmg')) n.remove();
    this.lastHit = null;
    this.g = g;
    this.me = me;
    this.game.classList.remove('hide');
    this.q.feed.innerHTML = this.q.say.innerHTML = '';
    this.cache = {};
    this.drawMap();
    this.shop(false);
  }
  // a map with floors above each other (levels) has a drawing of each floor
  plan(y) {
    const m = this.g.world.map,
      s = 8,
      c = document.createElement('canvas');
    c.width = GW * 2 * s;
    c.height = GH * 2 * s;
    const x = c.getContext('2d'),
      R = (r) => x.fillRect(r[0] * 2 * s, r[1] * 2 * s, (r[2] - r[0]) * 2 * s, (r[3] - r[1]) * 2 * s);
    for (const k of m.carves)
      if (k[2] === y) {
        x.fillStyle = k[4] ? (y < -2 ? '#4a4038' : '#4a4256') : '#3a4048';
        R(k[1]);
      }
    for (const b of m.boxes)
      if (!b.wall && !b.floor && !b.deco && b.c && b.y0 < y + 1.3 && b.y1 > y + 0.5) {
        x.fillStyle = b.y1 > y + 2.2 ? '#17151d' : '#2b2933';
        x.fillRect(b.x0 * s, b.z0 * s, (b.x1 - b.x0) * s, (b.z1 - b.z0) * s);
      }
    x.fillStyle = '#e8c46a';
    for (const l of m.ladders) x.fillRect((l.x + l.nx * 0.5 - 0.5) * s, (l.z - 0.5) * s, s, s);
    for (const k in sites) {
      const t = sites[k];
      if (Math.abs((t.center[2] || 0) - y) > 1) continue;
      x.fillStyle = 'rgba(255,90,60,.22)';
      x.fillRect(t.x0 * s, t.z0 * s, (t.x1 - t.x0) * s, (t.z1 - t.z0) * s);
    }
    return c;
  }
  drawMap() {
    if (map.id === 'planet') {
      this.maps = null;
      this.map = planetMap();
      this.ms = 4;
      return;
    }
    if (map.levels) {
      this.maps = map.levels.map((y) => this.plan(y));
      this.map = this.maps[0];
      this.ms = 8;
      return;
    }
    this.maps = null;
    const m = this.g.world.map,
      c = document.createElement('canvas'),
      s = 8;
    c.width = GW * 2 * s;
    c.height = GH * 2 * s;
    const x = c.getContext('2d');
    for (let j = 0; j < GH; j++)
      for (let i = 0; i < GW; i++) {
        if (!m.isOpen(i, j)) continue;
        const k = m.carves[m.open[j * GW + i]],
          h = k[2];
        x.fillStyle = h < -1 ? '#17334f' : k[4] ? '#3c3a48' : h > 1 ? '#6d6a78' : '#55535f';
        x.fillRect(i * 2 * s, j * 2 * s, 2 * s + 1, 2 * s + 1);
      }
    for (const b of m.boxes)
      if (!b.wall && !b.deco && b.c && b.y1 < 3.2 && b.y0 >= -0.45 && b.y1 > 0.5 && b.y0 < 1.3 && b.y1 !== 1.2) {
        x.fillStyle = '#2b2933';
        x.fillRect(b.x0 * s, b.z0 * s, (b.x1 - b.x0) * s, (b.z1 - b.z0) * s);
      }
    for (const b of bridges || []) {
      x.fillStyle = '#6a6572';
      x.fillRect(b[0] * s, b[1] * s, b[2] * s, b[3] * s);
    }
    for (const k in sites) {
      const t = sites[k];
      x.fillStyle = 'rgba(255,90,60,.2)';
      x.fillRect(t.x0 * s, t.z0 * s, (t.x1 - t.x0) * s, (t.z1 - t.z0) * s);
    }
    this.map = c;
    this.ms = s;
  }
  // v: who you look at. From inside a drone, the drone is the middle
  radar(who) {
    const v = who.fly || who,
      g = this.g,
      c = this.q.radar,
      x = c.getContext('2d'),
      n = 416,
      z = 4.1 * opt.radarK,
      team = this.me.team;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, n, n);
    x.save();
    x.beginPath();
    x.arc(208, 208, 206, 0, 7);
    x.clip();
    x.fillStyle = 'rgba(8,10,18,.82)';
    x.fillRect(0, 0, n, n);
    x.translate(208, 208);
    const ry = opt.radarTurn ? v.yaw : 0;
    x.rotate(ry);
    x.scale(z, z);
    x.translate(-v.x, -v.z);
    const low = v.y < -2.2,
      deep = (y) => this.maps && y < -2.2 !== low;
    if (this.maps) this.map = this.maps[low ? 1 : 0];
    x.drawImage(this.map, 0, 0, GW * 2, GH * 2);
    const put = (px, pz, f) => {
      let dx = px - v.x,
        dz = pz - v.z;
      const d = Math.hypot(dx, dz),
        m = 193 / z;
      if (d > m) {
        dx *= m / d;
        dz *= m / d;
      }
      x.save();
      x.translate(v.x + dx, v.z + dz);
      f();
      x.restore();
    };
    const label = (t, col) => {
      x.rotate(-ry);
      x.scale(1 / opt.radarK, 1 / opt.radarK);
      x.fillStyle = col;
      x.font = '700 8px system-ui, sans-serif';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(t, 0, 0);
    };
    for (const k in sites) {
      const h = sites[k].center[2] || 0;
      put(sites[k].center[0], sites[k].center[1] + (map.levels ? (h < -2 ? 3.4 : -3.4) : 0), () => {
        if (deep(h)) x.globalAlpha = 0.4;
        label(k, '#ffb49a');
      });
    }
    const C = { atk: getComputedStyle(this.root).getPropertyValue('--atk'), def: getComputedStyle(this.root).getPropertyValue('--def') },
      col = C[team];
    for (const p of g.players) {
      if (!p.alive || p === v) continue;
      if (p.team === team)
        put(p.x, p.z, () => {
          if (p === who) {
            x.strokeStyle = '#fff';
            x.lineWidth = 0.6;
            x.beginPath();
            x.arc(0, 0, 3.6, 0, 7);
            x.stroke();
          }
          if (deep(p.y)) x.globalAlpha = 0.4;
          x.rotate(-p.yaw);
          x.fillStyle = p.bomb ? '#ffd27a' : col;
          x.beginPath();
          x.moveTo(0, -2.6);
          x.lineTo(1.6, 1.6);
          x.lineTo(-1.6, 1.6);
          x.fill();
        });
      else {
        const s = g.councils[team].spots.get(p.id);
        if (s && g.time - s.t < 1.5)
          put(s.x, s.z, () => {
            x.fillStyle = C[team === 'atk' ? 'def' : 'atk'];
            x.beginPath();
            x.arc(0, 0, 1.5, 0, 7);
            x.fill();
          });
      }
    }
    const r = g.objective;
    if (r.state === 'planted')
      put(r.x, r.z, () => {
        const k = 1.8 + Math.sin(g.time * 8) * 0.7;
        x.strokeStyle = '#ff3a20';
        x.lineWidth = 0.8;
        x.beginPath();
        x.arc(0, 0, k, 0, 7);
        x.stroke();
      });
    else if (r.state === 'dropped' && team === 'atk') {
      const o = g.items.find((i) => i.it.id === 'bomb');
      if (o)
        put(o.x, o.z, () => {
          x.fillStyle = '#ffd27a';
          x.fillRect(-1.3, -1.3, 2.6, 2.6);
        });
    }
    x.restore();
    x.save();
    x.translate(208, 208);
    if (!opt.radarTurn) x.rotate(-v.yaw);
    x.fillStyle = '#fff';
    x.beginPath();
    x.moveTo(0, -11);
    x.lineTo(7, 8);
    x.lineTo(0, 4);
    x.lineTo(-7, 8);
    x.fill();
    x.restore();
  }

  // names over allies, and marks for the bomb and the two sites
  tags(v, cam) {
    const g = this.g,
      L = (this.pool ||= []),
      W2 = innerWidth / 2,
      H2 = innerHeight / 2;
    let n = 0;
    const e = cam.matrixWorldInverse.elements,
      P = cam.projectionMatrix.elements;
    const put = (x, y, z, html, cls, edge) => {
      [x, y, z] = bent(x, edge ? lifted(x, y, z) : y, z);
      let cx = e[0] * x + e[4] * y + e[8] * z + e[12],
        cy = e[1] * x + e[5] * y + e[9] * z + e[13];
      const cz = e[2] * x + e[6] * y + e[10] * z + e[14];
      let sx = (P[0] * cx) / -cz,
        sy = (P[5] * cy) / -cz;
      if (cz > -0.2) {
        if (!edge) return;
        const l = Math.hypot(cx, cy) || 1;
        sx = (cx / l) * 2;
        sy = -0.8;
      }
      if (edge) {
        const k = Math.max(Math.abs(sx) / 0.9, Math.abs(sy) / 0.78, 1);
        sx /= k;
        sy /= k;
      } else if (Math.abs(sx) > 1.05 || Math.abs(sy) > 1.05) return;
      let t = L[n];
      if (!t) {
        t = L[n] = { n: el('<div class="tag"></div>', this.q.tags) };
      }
      n++;
      if (t.h !== html) t.n.innerHTML = t.h = html;
      if (t.c !== cls) t.n.className = t.c = cls;
      t.n.style.transform = `translate(${(sx * W2 + W2).toFixed(1)}px,${(H2 - sy * H2).toFixed(1)}px)`;
      t.n.style.display = '';
    };
    if (opt.tags && !v.zoom)
      for (const p of g.players)
        if (p.alive && (p !== v || v.fly) && p.team === this.me.team) {
          const o = v.fly || v,
            d = p === v ? 0 : Math.hypot(p.x - o.x, p.z - o.z);
          put(
            p.x,
            p.y + p.h + 0.32,
            p.z,
            `${d < 26 ? `<b>${p === this.me ? 'You' : esc(p.name)}</b>` : ''}<u></u>`,
            `tag ${p.team}${p.bomb ? ' ch' : ''}${d > 26 ? ' far' : ''}`,
          );
        }
    const r = g.objective,
      m = (x, y, z, t, c) => put(x, y, z, `<em>${t}</em><small>${Math.round(Math.hypot(x - v.x, z - v.z))} m</small>`, 'tag mark ' + c, true);
    if (r.state === 'planted') m(r.x, r.y + 1.1, r.z, 'Bomb', 'atk');
    else if (r.state === 'dropped' && this.me.team === 'atk') {
      const o = g.items.find((i) => i.it.id === 'bomb');
      if (o) m(o.x, o.y + 0.6, o.z, 'Bomb', 'ch');
    } else if ((v.bomb && g.phase === 'live') || g.phase === 'freeze')
      for (const k in sites) m(sites[k].center[0], 2.6 + (sites[k].center[2] || 0), sites[k].center[1], k, 'site');
    for (let i = n; i < L.length; i++) L[i].n.style.display = 'none';
  }
  update(v, dt, cam) {
    this.game.classList.toggle('ghost', v === this.me && !!v.ghost);
    if (!v.ghost) this.tags(v, cam);
    const fov = cam.fov,
      g = this.g,
      me = this.me,
      q = this.q,
      t = g.time,
      S = (a, b, c, d) => this.set(a, b, c, d);
    const L = me.team,
      R = L === 'atk' ? 'def' : 'atk',
      T = q.top.children;
    S(T[1], 's0', g.score[0]);
    S(T[3], 's1', g.score[1]);
    S(T[1], 'c0', 'sc ' + L, 'className');
    S(T[3], 'c1', 'sc ' + R, 'className');
    for (const [n, sq, tm] of [
      [T[0], 0, L],
      [T[4], 1, R],
    ]) {
      S(n, 'pc' + sq, 'pips ' + tm, 'className');
      S(
        n,
        'pp' + sq,
        g.players
          .filter((p) => p.squad === sq)
          .map((p) => `<s class="${p.alive ? '' : 'dead'} ${p === me ? 'me' : ''}">${esc(p.name[0])}</s>`)
          .join(''),
        'innerHTML',
      );
    }
    const planted = g.phase === 'planted',
      left = g.phase === 'over' ? 0 : Math.max(0, planted ? 0 : g.phaseEnd - t),
      s = Math.ceil(left);
    const ck = q.top.children[2];
    S(
      ck,
      'ck',
      g.phase === 'warmup'
        ? '∞<small>Warm-up</small>'
        : planted
          ? 'Bomb<small>Planted</small>'
          : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}<small>${g.phase === 'freeze' ? 'Buy time' : g.phase === 'live' ? 'Round ' + g.round : 'Round over'}</small>`,
      'innerHTML',
    );
    S(ck, 'cc', planted ? 'sign' : g.phase === 'live' && s <= 10 ? 'red' : '', 'className');
    const [mc, mt] = this.mountState(me);
    S(T[5], 'mc', mc, 'className');
    S(T[5], 'mt', mt, 'innerHTML');
    this.radar(v);
    const area = g.place(v.fly || v);
    S(q.place, 'pl', map.areas?.[area] || area);
    S(q.money, 'g', `$${(me.driver || me).money.toLocaleString('en')}`);
    const [h, a] = q.life.children;
    S(h.children[0], 'hp', Math.max(0, v.hp));
    S(h.querySelector('u').style, 'hw', Math.max(0, v.hp) + '%', 'width');
    S(h, 'hc', 'stat' + (v.hp <= 25 ? ' low' : ''), 'className');
    const guard = (v.guard || 0) + (v.beast || 0);
    S(a.children[0], 'ar', v.armor + guard);
    S(
      a.children[1],
      'al',
      (v.helm ? 'Vest and helmet' : guard && !v.armor ? (v.beast ? 'Elephant' : 'Mount') : 'Vest') +
        (guard && v.armor ? (v.beast ? ' + elephant' : ' + mount') : ''),
    );
    S(a.querySelector('u').style, 'aw', Math.min(100, v.armor + guard) + '%', 'width');
    const it = g.held(v),
      w = it && W[skinId(g,it.id)];
    S(q.fps, 'fpc', opt.showFps ? 'sh' : 'hide', 'className');
    if (opt.showFps) S(q.fps, 'fpt', this.fps ? this.fps + ' frames a second' : '');
    S(q.arm.children[0], 'wn', w ? w.name : '');
    let am = '';
    if (w?.mode === 'shield') am = `${Math.ceil((it.mag / w.mag) * 100)}%`;
    else if (w?.mag) am = !w.reload && w.mode !== 'bow' ? `${it.mag}` : w.mode === 'bow' ? `${it.mag + it.res}` : `${it.mag} <small>${it.res}</small>`;
    else if (w?.pack) am = `${v.nades.filter((k) => k === it.id).length}`;
    else if (w?.short) am = `<small>${w.short}</small>`;
    else if (w?.mode === 'build') am = `${it.id === 'crate' ? v.crates : v.turrets}`;
    S(q.arm.children[1], 'am', am, 'innerHTML');
    const sl = [];
    if (v.prim) sl.push([1, icon(v.prim.id)]);
    if (v.side) sl.push([2, icon(v.side.id)]);
    sl.push([3, icon(g.held({ ...v, team: v.team, cur: 3, fly: null }).id)]);
    if (v.nades.length)
      sl.push([
        4,
        (v.nades.every((k) => k === 'trap') ? 'Traps' : v.nades.every((k) => k === 'mayfly') ? W.mayfly.name : 'Grenades') +
          GRENADES.filter((k) => v.nades.includes(k))
            .map((k) =>
              (k === 'trap' ? [k] : v.nades.filter((x) => x === k))
                .map(() => `<em style="background:#${W[skinId(g, k)].color.toString(16).padStart(6, '0')}"></em>`)
                .join(''),
            )
            .join(''),
      ]);
    if (v.bomb) sl.push([5, W.bomb.name]);
    if (v.crates || v.turrets)
      sl.push([
        6,
        [v.crates && `${W.crate.name} ${v.crates}`, v.turrets && `${W.turret.name}${v.turrets > 1 ? ' ' + v.turrets : ''}`].filter(Boolean).join(', '),
      ]);
    if (v.fast || v.kit) sl.push([0, GEAR[v.fast ? 'fastkit' : 'kit'].name]);
    if (v.saddle) sl.push([0, GEAR.saddle.name]);
    if (v.barding) sl.push([0, GEAR.barding.name]);
    if (GEAR[v.mount]) sl.push([0, GEAR[v.mount].name]);
    if (v.anti) sl.push([0, `Gravity ${v.grav}${v === me ? ` ${K('lighter')}${K('heavier')}` : ''}`]);
    S(q.slots, 'sl', sl.map(([n, x]) => `<div class="${v.cur === n ? 'on' : ''}">${x}<kbd>${n || ''}</kbd></div>`).join(''), 'innerHTML');
    // crosshair
    const scoped = v.zoom > 0;
    S(q.scope, 'sc', scoped ? '' : 'hide', 'className');
    const show = v.alive && !scoped && !w?.scoped && !v.use;
    S(q.cross.style, 'cx', show ? '' : 'none', 'display');
    if (show && w) {
      const open = opt.chDyn ? ((Math.tan(spreadOf(w, v)) / Math.tan((fov * Math.PI) / 360)) * innerHeight) / 2 : 0,
        gap = Math.round(opt.chGap + open),
        k = [gap, opt.chStyle, opt.chSize, opt.chThick, opt.chCol].join();
      if (this.gap !== k) {
        this.gap = k;
        drawCross(q.cross, gap);
      }
    }
    // a weapon that has to cool after a shot
    const wait = show && w?.cool && it.res + it.mag > 0 ? v.next - g.time : 0,
      full = v.next - v.shotAt,
      dark = wait > 0 && full < 3;
    S(q.dark, 'dk', dark ? 'on' : '', 'className');
    if (dark) S(q.dark.firstChild.style, 'dw', `scaleX(${(1 - wait / full).toFixed(2)})`, 'transform');
    // planting or defusing
    const u = v.use || null;
    S(q.work, 'wk', u ? u.kind : 'hide', 'className');
    q.work.classList.add('sh');
    if (u) {
      const k = Math.min(1, u.t / u.len);
      S(q.work, 'wv', `<p>${u.kind === 'defuse' ? 'Defusing the bomb' : 'Planting the bomb'}</p><div class="bar"><u></u></div>`, 'innerHTML');
      q.work.querySelector('u').style.width = k * 100 + '%';
    }
    // flying a drone: how much power is left
    const air = v.alive ? v.fly : null,
      power = air ? Math.max(0, (air.end - t) / MAYFLY.life) : 0;
    S(q.air, 'ac', air ? 'sh' + (power < 0.25 ? ' low' : '') : 'hide', 'className');
    if (air) {
      S(q.air.querySelector('p'), 'at', `${Math.ceil(power * MAYFLY.life)} seconds of power`);
      S(q.air.querySelector('u').style, 'aw2', (power * 100).toFixed(1) + '%', 'width');
    }
    let tip = '';
    if (v === me && me.alive && !u) {
      if (me.fly) tip = g.time - me.fly.t0 < 5 ? `${K('fire')} blows it up. ${K('alt')} lets go of it` : '';
      else if (g.canPlant(me)) tip = 'Hold ' + K('use') + ' to plant the bomb';
      else if (g.canDefuse(me)) tip = 'Hold ' + K('use') + ' to defuse the bomb';
      else if (g.canPlant(me, true)) tip = 'Hold ' + K('use') + ' to get off and plant the bomb';
      else if (g.canDefuse(me, true)) tip = 'Hold ' + K('use') + ' to get off and defuse the bomb';
      else if (g.halted(me)) tip = 'Your horse needs a moment. A saddle prevents this';
      else if (me.mount === 'pelican' && me.ground && (g.phase === 'warmup' || (g.phase === 'live' && g.time < g.liveAt + 8)))
        tip = `${K('jump')} takes off, and goes up. ${K('duck')} goes down`;
      else if (g.phase !== 'freeze' && g.mountNear(me)) tip = K('use') + ' gets on the mount';
      else if (g.phase === 'freeze' && !this.shopOpen) tip = K('buy') + ' opens the shop';
      else if (it?.id === 'trap') tip = g.trapSpot(me) ? K('fire') + ' puts it on the wall' : 'Go close to a wall and look at it';
      else if (it?.id === 'mayfly') tip = g.launchSpot(me) ? K('fire') + ' sends it off. Your body stays here' : 'There is no room for it here';
      else if (g.phase === 'warmup' && g.net?.room && !this.shopOpen)
        tip =
          (g.net.room.host ? `${K('term')} opens the host menu, where you start the match` : `Waiting for ${esc(g.net.room.hostName)} to start`) +
          `. ${K('buy')} opens the shop`;
    }
    S(q.tip, 'tp', tip, 'innerHTML');
    const sp = v !== me || !!me.driver || !!me.charm,
      mind = v.charm ? Math.max(0, Math.ceil(v.charm.until - g.time)) : 0;
    S(q.spec, 'sx', sp ? 'sh' : 'hide', 'className');
    if (sp)
      S(
        q.spec,
        'sn',
        v === me
          ? v.charm
            ? v.charm.h === g.home
              ? `You control ${esc(v.name)}<small>${mind} seconds left</small>`
              : `${esc(v.charm.h?.name || 'Someone')} controls you<small>${mind} seconds left</small>`
            : `You are ${esc(v.name)}<small>until this body dies or the round ends</small>`
          : `${esc(v.name)}<small>${g.canTake(v) ? `Press ${K('use')} to take over. ` : ''}Click for the next teammate</small>`,
        'innerHTML',
      );
    for (const d of this.dirs) {
      d.t -= dt;
      const a = Math.atan2(-(d.x - v.x), -(d.z - v.z));
      d.n.style.transform = `rotate(${(v.fly || v).yaw - a}rad)`;
      d.n.style.opacity = Math.max(0, d.t);
      if (d.t <= 0) d.n.remove();
    }
    this.dirs = this.dirs.filter((d) => d.t > 0);
    if (this.banT && (this.banT -= dt) <= 0) {
      this.banT = 0;
      q.banner.className = 'sh';
    }
    if (this.shopOpen) this.fillShop();
    if (this.boardOpen) this.fillBoard();
  }
  hitFrom(x, z) {
    const n = el('<div class="dir"></div>', this.game);
    this.dirs.push({ n, x, z, t: 1.1 });
  }
  // what your blow did: a cross at the sight and the damage beside it. Hits close together add up.
  struck(e, kill) {
    const head = e.part === 'head',
      now = performance.now(),
      L = this.lastHit,
      h = this.q.hit;
    h.className = (kill ? 'kill' : '') + (head ? ' head' : e.vest ? ' vest' : '');
    h.getAnimations().forEach((a) => a.cancel());
    h.animate(
      [
        { opacity: 1, transform: 'translate(-50%,-50%) rotate(45deg) scale(1.75)' },
        { opacity: 1, transform: 'translate(-50%,-50%) rotate(45deg) scale(1)', offset: 0.3 },
        { opacity: 0, transform: 'translate(-50%,-50%) rotate(45deg) scale(.95)' },
      ],
      { duration: kill ? 620 : head ? 460 : 300, easing: 'ease-out' },
    );
    if (this.numbers === false) return;
    if (L && L.q === e.q && now - L.at < 260 && L.n.isConnected) {
      L.sum += e.n;
      L.at = now;
      L.head ||= head;
    } else {
      const n = el('<div class="dmg"><b></b><small></small></div>', this.game),
        s = (this.side = -(this.side || -1));
      n.style.setProperty('--x', (s > 0 ? 34 : -34 - 40) + Math.random() * 10 + 'px');
      this.lastHit = { q: e.q, at: now, n, sum: e.n, head };
      setTimeout(() => n.remove(), 950);
    }
    const k = this.lastHit;
    k.n.className = 'dmg' + (k.head ? ' head' : e.vest ? ' vest' : '');
    k.n.firstChild.textContent = k.sum;
    k.n.lastChild.textContent = k.head ? (kill ? 'Headshot' : 'Head') : kill ? 'Kill' : '';
  }
  // the frame around a kill that is shown again
  film(s) {
    const f = this.q.film;
    this.game.classList.toggle('film', !!s);
    f.className = s ? s.kind : 'hide';
    if (!s) return;
    this.banT = 0;
    this.q.banner.className = 'sh';
    for (const n of this.game.querySelectorAll('.dmg,.dir')) n.remove();
    this.dirs = [];
    this.cache = {};
    const k = s.key,
      p = k.p,
      w = W[k.how],
      bits = [
        w ? w.name : HOW[k.how] || '',
        k.d > 3 ? `${Math.round(k.d)} m` : '',
        s.kind === 'death' && k.head ? 'headshot' : '',
        s.kind === 'death' ? (k.hp > 0 ? `${k.hp} health left` : 'already dead') : '',
      ].filter(Boolean);
    f.innerHTML = `<u></u><u></u><header class="sh">${s.kind === 'death' ? 'How you died' : 'Best kill of the round'}</header><div class="sh">${s.kind === 'best' ? `<h1>${esc(s.title)}</h1>` : ''}<h2 class="${p.team}">${esc(p.name)}</h2><p>${w ? icon(k.how, 'kf') : ''}<span>${bits.join(', ')}</span></p></div><footer class="sh">${K('jump')} skips</footer>`;
  }
  // points out who you were
  you(p, cam) {
    const n = this.q.film.querySelector('b.you') || el('<b class="you sh">You</b>', this.q.film),
      e = cam.matrixWorldInverse.elements,
      P = cam.projectionMatrix.elements,
      y = p.y + (p.alive ? p.h + 0.3 : 0.8),
      at = bent(p.x, y, p.z),
      f = (i) => e[i] * at[0] + e[i + 4] * at[1] + e[i + 8] * at[2] + e[i + 12],
      z = f(2),
      a = (P[0] * f(0)) / -z,
      b = (P[5] * f(1)) / -z,
      on = z < -0.2 && Math.abs(a) < 0.97 && Math.abs(b) < 0.8;
    n.style.display = on ? '' : 'none';
    if (on) n.style.transform = `translate(${(((a + 1) * innerWidth) / 2).toFixed(1)}px,${(((1 - b) * innerHeight) / 2).toFixed(1)}px) translate(-50%,-100%)`;
  }
  marker(kill) {
    const h = this.q.hit;
    h.className = kill ? 'kill' : '';
    h.animate([{ opacity: 1 }, { opacity: 0 }], { duration: kill ? 420 : 200, easing: 'ease-in' });
  }
  // your own team's mount: when it comes, and who has it. [class, text]
  mountState(me) {
    const g = this.g,
      team = me.team;
    if (me.ghost || (g.phase !== 'live' && g.phase !== 'planted')) return ['hide', ''];
    const p = g.players.find((q) => q.alive && q.mount === team);
    if (p) return p.team === team ? ['used', `Mount: <b>${p === me ? 'You' : esc(p.name)}</b>`] : ['lost', 'Mount: <b>Stolen</b>'];
    if (g.mounts.some((m) => m.team === team)) return ['free', 'Mount: <b>Free</b>'];
    const left = g.liveAt + RULES.mountAt - g.time;
    // online it may show up a moment late
    if (left > -0.5) return ['', `Mount in <b>${Math.max(1, Math.ceil(left))}</b>`];
    return ['lost', 'Mount: <b>Dead</b>'];
  }
  banner(h, p = '', t = 3.4, c = '') {
    const b = this.q.banner;
    b.children[0].textContent = h;
    b.children[0].className = c;
    b.children[1].textContent = p;
    b.className = 'sh on';
    this.banT = t;
  }
  line(box, html, cls, life) {
    const n = el(`<div class="${cls || ''}">${html}</div>`, box);
    setTimeout(() => n.remove(), life);
    while (box.children.length > 6) box.firstChild.remove();
  }
  kill(e) {
    const N = (p) => `<span class="${p.team}">${p.driver ? esc(p.driver.name) + ' as ' : ''}${esc(p.name)}</span>`,
      how = W[e.how] ? icon(e.how, 'kf') : HOW[e.how] || e.how;
    this.line(
      this.q.feed,
      e.p && e.p !== e.q
        ? `${N(e.p)}${e.assist ? ' + ' + N(e.assist) : ''}<em>${how}${e.part === 'head' ? ' <span class="hs">headshot</span>' : ''}</em>${N(e.q)}`
        : `${N(e.q)}<em>${how}</em>`,
      e.p === this.me || e.q === this.me ? 'mine' : '',
      6500,
    );
  }
  say(p, t) {
    if (p.team === this.me.team) this.line(this.q.say, `<span class="${p.team}">${esc(p.name)}:</span> ${esc(t)}`, '', 5500);
  }

  // news from the server, shown to everyone
  note(t) {
    this.line(this.q.say, `<span style="color:var(--accent)">${esc(t)}</span>`, '', 7000);
  }
  shop(on) {
    this.shopOpen = on;
    this.cat = -1;
    this.q.shop.classList.toggle('hide', !on);
    if (on) {
      this.cache.shop = null;
      this.info = null;
      this.fillShop();
    }
  }
  fillShop() {
    const g = this.g,
      p = this.me,
      k = [
        p.money,
        p.nades.join(),
        p.prim?.id,
        p.side?.id,
        p.armor,
        p.helm,
        p.kit,
        p.fast,
        p.crates,
        p.turrets,
        p.saddle,
        p.barding,
        p.mount,
        p.beast,
        p.anti,
        this.cat,
        this.info,
      ].join('|');
    if (this.cache.shop === k) return;
    this.cache.shop = k;
    const own = (id) =>
      p.prim?.id === id ||
      p.side?.id === id ||
      p.nades.includes(id) ||
      (id === 'kit' && (p.kit || p.fast)) ||
      (id === 'fastkit' && p.fast) ||
      (id === 'crate' && p.crates > 0) ||
      (id === 'turret' && p.turrets > 0) ||
      ((id === 'saddle' || id === 'barding') && p[id]) ||
      p.mount === id ||
      (id === 'antigrav' && p.anti) ||
      (id === 'vest' && p.armor >= 100) ||
      (id === 'helm' && p.helm);
    const i = this.info,
      d = i && (W[i] || GEAR[i]),
      why = i && g.whyNot(p, i);
    this.q.shop.innerHTML = `<header><h2>Shop</h2><b>$${p.money.toLocaleString('en')}</b></header><div class="cols">${SHOP.map(
      (c, a) =>
        `<div class="${this.cat === a ? 'open' : ''}"><h3><kbd>${a + 1}</kbd>${c.title}</h3>${c.items
          .map((id) => {
            const as = skinId(g, offer(id, p)),
              x = W[as] || GEAR[as];
            if (x.team && x.team !== p.team) return '';
            const n =
              c.items
                .filter((z) => {
                  const y = W[z] || GEAR[z];
                  return !y.team || y.team === p.team;
                })
                .indexOf(id) + 1;
            return `<button class="it ${g.whyNot(p, id) ? 'no' : ''} ${own(offer(id, p)) || (p.prim && p.prim.id === x.twin) || offer(id, p) !== id ? 'have' : ''}" data-id="${id}"><kbd>${n}</kbd>${icon(as)}<span class="nm">${x.name}<small>$${costOf(id, p)}</small></span></button>`;
          })
          .join('')}</div>`,
    ).join('')}<aside>${this.detail(i)}</aside></div>`;
  }
  detail(i) {
    const why = i && this.g.whyNot(this.me, i);
    i = i && skinId(this.g, offer(i, this.me));
    const d = i && (W[i] || GEAR[i]);
    if (!d) return `<p>Press a number for the group, then a number for the item. Or click.</p><p>${K('buy')} closes the shop.</p>`;
    const bar = (t, v) => `<div class="br"><span>${t}</span><i><u style="width:${Math.round(Math.max(0.03, Math.min(1, v)) * 100)}%"></u></i></div>`;
    return `${icon(i)}<h4>${d.name}</h4><p>${d.about}</p>${d.mode === 'shield' ? bar('Strength', d.mag / 500) + bar('Movement', (d.move - 4.4) / 2) : d.dmg ? bar('Damage', (d.dmg * (d.pellets || 1)) / 170) + bar('Through a vest', d.pen) + bar('Speed', Math.min(1, 0.11 / ((d.pair ? d.rate / 2 : d.rate) + (d.draw || 0) + (d.mag === 1 ? d.reload || 0 : 0)) + 0.04)) + bar('Movement', (d.move - 4.4) / 2) : ''}${why ? `<p class="atk">${why}</p>` : ''}`;
  }
  about(id) {
    if (this.info !== id) {
      this.info = id;
      this.q.shop.querySelector('aside').innerHTML = this.detail(id);
      this.cache.shop = [
        this.me.money,
        this.me.nades.join(),
        this.me.prim?.id,
        this.me.side?.id,
        this.me.armor,
        this.me.helm,
        this.me.kit,
        this.me.saddle,
        this.me.barding,
        this.me.mount,
        this.me.beast,
        this.me.anti,
        this.me.fast,
        this.me.crates,
        this.me.turrets,
        this.cat,
        this.info,
      ].join('|');
    }
  }
  digit(n) {
    if (this.cat < 0) {
      if (n >= 1 && n <= SHOP.length) this.cat = n - 1;
      return;
    }
    const L = SHOP[this.cat].items.filter((z) => {
      const y = W[z] || GEAR[z];
      return !y.team || y.team === this.me.team;
    });
    if (L[n - 1]) this.onBuy(L[n - 1]);
    this.cat = -1;
  }
  board(on) {
    if (on === this.boardOpen) return;
    this.boardOpen = on;
    this.q.board.classList.toggle('hide', !on);
    this.cache.board = null;
  }
  table() {
    const g = this.g;
    return [0, 1]
      .map((s) => {
        const t = g.sides[s],
          P = g.players.filter((p) => p.squad === s).sort((a, b) => b.k - a.k || a.d - b.d);
        return `<h2 class="${t}"><span>${TEAM[t]}</span><span>${g.score[s]}</span></h2><table><tr><th>Name</th><th>${s === 0 ? 'Money' : ''}</th><th>Kills</th><th>Deaths</th><th>Assists</th><th>Headshots</th><th>${g.net ? 'Damage' : 'Damage per round'}</th>${g.net ? '<th>Ping</th>' : ''}</tr>${P.map((p) => `<tr class="${p.alive || g.phase === 'over' ? '' : 'dead'} ${p === (this.me.driver || this.me) ? 'me' : ''}"><td>${esc(p.name)}</td><td>${s === 0 ? p.money : ''}</td><td>${p.k}</td><td>${p.d}</td><td>${p.a}</td><td>${p.hs}</td><td>${Math.round(p.dealt / Math.max(1, g.history.length))}</td>${g.net ? `<td>${p.human && !p.driver && p.ping >= 0 ? p.ping + ' ms' : p.brain ? 'Bot' : ''}</td>` : ''}</tr>`).join('')}</table>`;
      })
      .join(
        `<div id="rounds">${Array.from({ length: Math.max(RULES.half * 2, g.history.length) }, (_, i) => `<i class="${g.history[i]?.team || ''}"></i>`).join('')}</div>`,
      );
  }
  fillBoard() {
    const h = this.table();
    if (this.cache.board !== h) {
      this.cache.board = h;
      this.q.board.innerHTML = h;
    }
  }
}
