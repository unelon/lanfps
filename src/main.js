// Ties everything together: keys and mouse, screens, matches, servers, replays and the picture.
import './ui/style.css';
import * as THREE from 'three';
import { World } from './sim/world.js';
import { Nav } from './sim/nav.js';
import { Game, RULES } from './sim/game.js';
import { SKILL } from './sim/bots.js';
import { W } from './sim/weapons.js';
import { spawns, sites, useMap, buildMap, MAPS, GW, GH } from './sim/map.js';
import { loadModels } from './render/models.js';
import { sway, FISH_ACTIVE } from './sim/herring.js';
import { Stage } from './render/stage.js';
import { buildScenery } from './render/scenery.js';
import { Body, COLOR } from './render/people.js';
import { Mounts } from './render/mounts.js';
import { Pets } from './render/pets.js';
import { Heaven } from './heaven.js';
import { GRAVITY } from './sim/animals.js';
import { Hands } from './render/hands.js';
import { Effects } from './render/effects.js';
import { makeIcons } from './render/icons.js';
import { Wild } from './render/hazards.js';
import { Tape, Show } from './replay.js';
import { Sound } from './audio.js';
import { Hud, TEAM } from './ui/hud.js';
import { Settings } from './ui/menu.js';
import { Ads } from './ui/ads.js';
import { Net, Mirror } from './net/client.js';
import { Lobby, Sides, HostMenu } from './ui/online.js';
import { opt, save, shared, actionOf, TEAMS, ACTIONS, keyName } from './settings.js';

const TITLE = 'LAN FPS';

const ui = document.getElementById('ui'),
  $ = (h, p = ui) => {
    const t = document.createElement('template');
    t.innerHTML = h.trim();
    const n = t.content.firstChild;
    p.append(n);
    return n;
  };
const canvas = document.getElementById('view'),
  stage = new Stage(canvas),
  query = new URLSearchParams(location.search);
let world, nav, scenery;
if (query.get('map') in MAPS) opt.map = query.get('map');
function setMap(id) {
  useMap(id);
  world = new World(buildMap());
  nav = new Nav(world, [...spawns.atk, ...spawns.def]);
  scenery?.dispose();
  scenery = buildScenery(world, stage.scene);
  scenery.id = id;
  stage.setMap(world, scenery);
}
const loading = $('<div class="loading">Loading the forest, the fruit and the face…</div>');
await loadModels().catch((err) => {
  loading.textContent = 'Could not load the models. Reload to try again.';
  throw err;
});
setMap(opt.map in MAPS ? opt.map : Object.keys(MAPS)[0]);
makeIcons();
loading.remove();
const breathe = () => new Promise((r) => setTimeout(r, 30));
const snd = new Sound();
snd.vol = opt.vol;
Object.assign(snd.mix, { fx: opt.vfx, music: opt.vmus });
const hud = new Hud(ui),
  fx = new Effects(stage),
  hands = new Hands(stage.hands),
  wild = new Wild(stage, fx, hud, snd);
const mounts = new Mounts(stage.scene),
  pets = new Pets(stage.scene),
  heaven = new Heaven(snd, stage.scene);
// Compile each first-person material family while the menu is visible.
for(const id of ['pistol','rifle','herring']) hands.get(id);
stage.sky.then(()=>stage.renderer.compileAsync(stage.hands,stage.handCam))
  .catch(error=>console.warn('Weapon precompile skipped',error));
let g = null,
  me = null,
  fallen = null,
  bodies = [],
  mode = 'menu',
  view = null,
  tv = null,
  dying = null,
  aired = true,
  endT = 0,
  specAt = 0,
  stepOff = 0,
  last = performance.now(),
  shake = 0;
const cam = stage.cam;
const bugPool = [];
const shellGeo = new THREE.SphereGeometry(1, 12, 8);
const shellMats = [0x321613, 0x904321, 0xdb823e, 0x180f0c].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.44 }));
function insectModel() {
  const root = new THREE.Group(),
    legs = [];
  function part(i, x, y, z, w, h, l) {
    const m = new THREE.Mesh(shellGeo, shellMats[i]);
    m.position.set(x, y, z);
    m.scale.set(w, h, l);
    root.add(m);
    return m;
  }
  part(0, 0, 0.055, 0, 0.095, 0.051, 0.177);
  part(0, 0, 0.061, 0.126, 0.079, 0.054, 0.081);
  part(3, 0, 0.052, 0.19, 0.057, 0.039, 0.046);
  for (const s of [-1, 1]) {
    part(1, s * 0.041, 0.083, -0.032, 0.044, 0.031, 0.146);
    part(2, s * 0.049, 0.092, 0.114, 0.012, 0.009, 0.046);
    part(2, s * 0.04, 0.072, 0.208, 0.011, 0.012, 0.012);
    part(3, s * 0.086, 0.071, 0.305, 0.004, 0.004, 0.13).rotation.y = s * 0.49;
    for (let i = -1; i <= 1; i++) {
      const leg = new THREE.Group();
      leg.position.set(s * 0.059, 0.052, i * 0.086);
      root.add(leg);
      const limb = part(0, s * 0.061, -0.02, 0, 0.076, 0.009, 0.01);
      limb.rotation.z = -s * 0.37;
      leg.add(limb);
      legs.push({ leg, s, i });
    }
  }
  stage.scene.add(root);
  return { root, legs };
}
function drawInsects(game) {
  const bugs = game?.insects || [];
  while (bugPool.length < bugs.length) bugPool.push(insectModel());
  bugPool.forEach(({ root, legs }, i) => {
    const a = bugs[i];
    root.visible = !!a && a.hp > 0;
    if (!root.visible) return;
    root.position.set(a.x, a.y, a.z);
    root.rotation.y = Math.atan2(a.dir[0], a.dir[2]);
    const swing = Math.sin(game.time * 36 + a.seed) * Math.min(1, Math.hypot(a.vx, a.vz)) * 0.39;
    for (const { leg, s, i } of legs) leg.rotation.y = -s * i * 0.62 + (i === 0 ? -swing : swing);
  });
}
const fpv = document.createElement('div');
fpv.style.cssText =
  'position:fixed;top:17%;left:50%;transform:translateX(-50%);background:#091824e0;color:#7affdd;border:1px solid #46cfaf;padding:8px 16px;font: bold 14px monospace;pointer-events:none;z-index:15;display:none';
document.body.append(fpv);

// ------------------------------------------------------------ input
const key = {},
  look = { yaw: 0, pitch: 0, dx: 0, dy: 0 };
let fire = false,
  alt = false,
  jumpBuf = 0,
  calm = false;
// a menu in the way is not the same as letting go: keep the nade
const keep = () => {
  const it = me?.draw > 0 && g?.held(me);
  if (it && ['grenade', 'throw'].includes(W[it.id].mode)) calm = true;
};
const locked = () => document.pointerLockElement === canvas; // raw mouse movement, always: the computer's own mouse acceleration only where the browser has nothing else. Too soon after Esc the browser says no, so ask again.
// Firefox lets go of the mouse when Esc comes up, not when it goes down: taken while the key is still down, it is lost again at once and the pause menu comes straight back. So wait for the key.
let rawMouse = true,
  escDown = false,
  lockLater = false,
  freeMouse = false; // the browser will not hide the mouse: play with it as it is, and hold Alt to move it freely
const lock = async (n = 0) => {
  if (ads.open) return;
  if (escDown) {
    lockLater = true;
    return;
  }
  try {
    await canvas.requestPointerLock(rawMouse && n < 3 ? { unadjustedMovement: true } : undefined);
  } catch (e) {
    if (e.name === 'NotSupportedError' && rawMouse) {
      rawMouse = false;
      return lock(n);
    }
    if (n === 2 && !locked() && mode === 'play' && !busyHands()) hud.banner('Click to play', 'The browser wants a click before it hides the mouse', 2.5);
    if (n >= 2) freeMouse = true;
    if (n < 6)
      setTimeout(() => {
        if (!locked() && mode === 'play' && !busyHands()) lock(n + 1);
      }, 300);
  }
};
const online = () => !!g?.net,
  busyHands = () => hud.shopOpen || sides.open || hostUi.open || ads.open;
const held = { f: 1, b: 1, l: 1, r: 1, duck: 1, walk: 1, reload: 1, use: 1 };
function down(a) {
  if (!a || !me || sides.open || hostUi.open) return;
  if (tv && a !== 'score' && !held[a]) {
    if (a === 'jump' || (a === 'fire' && tv.age > 0.7)) closeShow(true);
    return;
  }
  if (tv && a === 'use') {
    closeShow(true);
    return;
  }
  if (dying && (a === 'fire' || a === 'jump')) return;
  if (hud.shopOpen && a === 'fire') return;
  if ((a === 'duck' && opt.tduck) || (a === 'walk' && opt.twalk)) key[a] = !key[a];
  else if (held[a]) key[a] = true;
  switch (a) {
    case 'jump':
      jumpBuf = 0.09;
      key.jump = true; // held, it lifts a drone
      if (opt.tduck) key.duck = false;
      break;
    case 'use':
      if (!me.alive) {
        key.use = false;
        takeOver();
      }
      break;
    case 'fire':
      if (!me.alive) nextAlly();
      else fire = true;
      break;
    case 'team':
      if (online()) choose(true);
      break;
    case 'term':
      if (online()) hosting(true);
      break;
    case 'alt':
      alt = true;
      break;
    case 'drop':
      if (me.alive) g.dropHeld(me);
      break;
    case 'last':
      if (me.alive) g.select(me, me.last);
      break;
    case 'next':
    case 'prev':
      turn(a === 'next' ? 1 : -1);
      break;
    case 'lighter':
    case 'heavier':
      if (me.alive && me.anti) g.setGrav(me, me.grav + (a === 'lighter' ? -1 : 1) * GRAVITY.step);
      break;
    case 'buy':
      shop(!hud.shopOpen);
      break;
    case 'score':
      hud.board(true);
      break;
    default:
      if (a.startsWith('slot') && !hud.shopOpen && me.alive) g.select(me, +a[4]);
  }
}
function up(a) {
  if (!a) return;
  if (held[a] && !(a === 'duck' && opt.tduck) && !(a === 'walk' && opt.twalk)) key[a] = false;
  if (a === 'jump') key.jump = false;
  if (a === 'fire') fire = false;
  if (a === 'alt') alt = false;
  if (a === 'score') hud.board(false);
}
function turn(d) {
  if (!me?.alive || hud.shopOpen) return;
  const L = [1, 2, 3, 4, 5, 6].filter((s) => g.has(me, s)),
    i = L.indexOf(me.cur);
  g.select(me, L[(i + d + L.length) % L.length]);
}
addEventListener('keydown', (e) => {
  if (e.code === 'Escape') escDown = true;
  if (ads.open) {
    if (e.code !== 'F12' && !e.metaKey) e.preventDefault();
    return;
  }
  if (hostUi.open) {
    if (!e.repeat && (e.code === 'Escape' || actionOf(e.code) === 'term')) hosting(false);
    else if (e.code === 'Escape') e.preventDefault();
    return;
  }
  if (sides.open && mode === 'play') {
    const v = { Digit1: 'atk', Digit2: 'def' }[e.code];
    if (v && !e.repeat) side(v);
    else if (e.code === 'Escape' && !e.repeat) side(null);
    return;
  }
  if (mode !== 'play') {
    if (e.code === 'Escape' && !e.repeat && !panel.waiting) {
      if (!sheet.classList.contains('hide')) closeSheet();
      else if (mode === 'pause') resume();
    }
    return;
  }
  if (e.code !== 'F12' && !e.metaKey) e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'Escape' && hud.shopOpen) {
    shop(false, true);
    return;
  }
  if (e.code === 'Escape' && freeMouse && !locked() && mode === 'play') return pause();
  const n = e.code.startsWith('Digit') ? +e.code[5] : 0;
  if (n && hud.shopOpen) hud.digit(n);
  else down(actionOf(e.code));
});
addEventListener('keyup', (e) => {
  if (e.code === 'Escape') {
    const go = lockLater;
    escDown = lockLater = false;
    if (regrab) regrab();
    else if (go && !locked() && mode === 'play' && !busyHands()) lock();
  }
  up(actionOf(e.code));
});
addEventListener('mousemove', (e) => {
  if (mode !== 'play' || tv || busyHands()) return;
  if (!locked() && (!freeMouse || e.altKey)) return;
  const z = me?.zoom ? [1, 0.46, 0.2][me.zoom] * opt.zsens : 1,
    k = ((opt.sens * 0.022 * Math.PI) / 180) * z,
    my = e.movementY * (opt.invert ? -1 : 1);
  look.yaw -= e.movementX * k;
  look.pitch = Math.max(-1.54, Math.min(1.54, look.pitch - my * k));
  look.dx -= e.movementX * k;
  look.dy -= my * k;
});
addEventListener('mousedown', (e) => {
  if (mode !== 'play' || busyHands()) return;
  if (!locked()) {
    lock();
    if (!freeMouse) return;
  }
  if (e.button > 2) e.preventDefault();
  down(actionOf('Mouse' + e.button));
});
addEventListener('mouseup', (e) => {
  up(actionOf('Mouse' + e.button));
  if (e.button > 2) e.preventDefault();
});
addEventListener('contextmenu', (e) => e.preventDefault());
let wheelAt = 0;
addEventListener(
  'wheel',
  (e) => {
    if (mode !== 'play' || busyHands()) return;
    const n = performance.now();
    if (!e.deltaY) return;
    const a = actionOf(e.deltaY > 0 ? 'WheelDown' : 'WheelUp');
    if(a !== 'jump') {
      if(Math.abs(e.deltaY)<2 || n-wheelAt<70) return;
      wheelAt=n;
    }
    down(a);
    up(a);
  },
  { passive: true },
);
// Escape closes the shop and nothing else. The browser also reads that key as "let go of the mouse", so we take hold again only once it is up, and a loss right then is no pause
let regrab = null,
  calmUntil = 0;
document.addEventListener('pointerlockchange', () => {
  escDown = false; // the browser may keep the keyup to itself
  if (locked()) freeMouse = false;
  if (locked() || mode !== 'play' || busyHands()) return;
  if (performance.now() < calmUntil) {
    setTimeout(() => {
      if (!locked() && mode === 'play' && !busyHands()) lock();
    }, 200);
    return;
  }
  pause();
});
const still = () => {
  keep();
  for (const k in key) key[k] = false;
  fire = alt = false;
  hud.board(false);
};
const ads = new Ads(ui, snd, {
  open() {
    still();
    if (locked()) document.exitPointerLock();
  },
  shut() {
    if (mode === 'play' && !busyHands()) lock();
  },
});
addEventListener('blur', () => {
  still();
  escDown = lockLater = false; // its keyup goes elsewhere
});
addEventListener('beforeunload', (e) => {
  if (mode === 'play' || mode === 'pause') e.preventDefault();
});
// a blow to the ground that you feel, less the farther off it lands
const jolt = (e, k, f = 0.3) => {
  const o = view?.fly || view;
  if (o) shake = Math.min(0.13, shake + k / (1 + Math.hypot(e.x - o.x, e.z - o.z) * f));
};
function shop(on, esc) {
  if (on && !g.canBuy(me)) {
    hud.banner('The shop is closed', me.alive ? 'Buy at your own spawn, at the start of a round' : '', 1.6);
    return;
  }
  hud.shop(on);
  keep();
  fire = false;
  snd.page();
  if (on) document.exitPointerLock();
  else if (esc) {
    calmUntil = performance.now() + 900;
    const go = (regrab = () => {
      if (regrab !== go) return;
      regrab = null;
      calmUntil = performance.now() + 900;
      if (!locked() && mode === 'play' && !busyHands()) lock();
    });
    setTimeout(go, 1500);
  } else lock();
}
hud.onBuy = (id) => {
  snd.play(g.buy(me, id) ? 'buy' : 'refuse');
};

// ------------------------------------------------------------ screens
const MAPN = Object.fromEntries(Object.entries(MAPS).map(([id, m]) => [id, [m.name, m.about]]));
const menu =
  $(`<div class="veil hide" id="menu"><div class="in">
<div class="matchline"><i></i>Bomb defusal &nbsp; / &nbsp; 5 vs 5</div>
<h1>${TITLE}</h1>
<p class="sub">First team to win ${RULES.win} rounds takes the match.</p>
<div class="pick maps" data-k="map">${Object.keys(MAPS)
    .map((m) => `<button data-v="${m}"><b>${MAPN[m][0]}</b>${MAPN[m][1]}</button>`)
    .join('')}</div>
<div class="pick" data-k="side"><button data-v="atk"><b class="atk">${TEAM.atk}</b>Plant the bomb at A or B</button><button data-v="def"><b class="def">${TEAM.def}</b>Hold the sites, or defuse</button></div>
<div class="skilltitle">Bot difficulty</div>
<div class="pick" data-k="skill">${SKILL.map((s, i) => `<button data-v="${i}"><b>${s.name}</b></button>`).join('')}</div>
<label class="rich"><input type="checkbox">Start with $16,000</label>
<div class="launch"><button class="go">Play with bots</button><button class="go alt" data-open="net">Play on WiFi</button></div>
<div class="links"><button class="go alt" data-open="set">Settings</button><button class="go alt" data-open="how">How to play</button></div>
</div></div>`);
const pauseEl = $(
  '<div class="veil hide" id="pause"><div class="col"><h2>Paused</h2><button class="go">Resume</button><button class="go alt" data-open="set">Settings</button><button class="go alt" data-open="how">How to play</button><button class="go alt hide" data-side="1">Change team</button><button class="go alt hide" data-host="1">Host menu</button><button class="go alt" data-leave="1">Leave the match</button></div></div>',
);
const over = $('<div class="veil hide" id="over"></div>'),
  sheet = $(
    '<div class="veil hide" id="sheet"><div class="pane"><header><h2></h2><button class="go alt">Done</button></header><div class="body"></div></div></div>',
  );
const show = (n, on) => n.classList.toggle('hide', !on),
  first = (id) => keyName(opt.keys[id].find((c) => c)) || 'no key',
  kb = (...a) => a.map((i) => `<kbd>${first(i)}</kbd>`).join(' ');
const body = sheet.querySelector('.body'),
  setBox = document.createElement('div'),
  panel = new Settings(setBox, apply, snd);
const how = () =>
  `<div class="how"><section><h3>The bomb</h3><p><b class="atk">Attackers</b> plant the bomb at A or B and guard it for ${RULES.fuse} seconds. <b class="def">Defenders</b> stop them, or defuse it. A team also wins when every enemy is dead. After ${RULES.half} rounds the teams change sides.</p><h3>Together on WiFi</h3><p>Choose Play on WiFi in the menu, then create a server or join one. ${kb('team')} changes team. The host opens the host menu with ${kb('term')} to start the match, change the map, add bots and kick players.</p><h3>Money</h3><p>Kills, rounds and bombs pay money. Spend it in the shop ${kb('buy')} while you stand at your own spawn. Die, and you lose what you carried.</p><h3>Fighting</h3><p>Stand still to aim well. Heads take four times the damage. Hold ${kb('fire')} to draw a bow. Grenades fly when you let go. Surströmming repels everyone who enters the green cloud and sways their view for three seconds. On WiFi the host can also put it in place of the gas.</p><h3>The Mayfly</h3><p>Click to send the drone off. It flies where you look: ${kb('f')} forward, ${kb('jump')} up, ${kb('duck')} down, ${kb('walk')} slowly. It explodes when it crashes or when you press ${kb('fire')}. ${kb('alt')} lets go of it. Your body stays where it is, so find a safe place first.</p><h3>Mounts</h3><p>${RULES.mountAt} seconds into a round a mount appears at the mark on the ground in each spawn, in a new place every round. ${kb('use')} gets on and off. With a saddle from the shop it is ${Math.round((RULES.mountSpeed - 1) * 100)}% faster. Without one it is ${Math.round((RULES.mountBare - 1) * 100)}% faster and stops to relieve itself every ${RULES.mountEvery} seconds. It gives ${RULES.mountGuard} extra shield while you ride, or ${RULES.mountArmour} with horse armour. Get off to plant or defuse. Anyone can take a free mount, and it dies with its rider.</p><h3>Animals</h3><p>The shop sells a goat, an elephant and a pelican under Gear. They are yours until you die. ${kb('jump')} makes the pelican go up and ${kb('duck')} down. The Anti-Gravity Kit is under Gadgets: ${kb('lighter')} and ${kb('heavier')} change your gravity.</p><h3>On the Face Planet</h3><p>Run from the red circles: a beer can or a sausage lands there. Old ladies on jumping balls scream before they leap, and you explode if one hits you, so step aside. Catch toilet paper for an extra life. You can carry two.</p><h3>Adverts</h3><p>Every two minutes you may get one. The match goes on behind it, so put the face back together fast to be rid of it.</p><h3>When you die</h3><p>${kb('fire')} shows the next teammate. ${kb('use')} takes over a bot for the rest of the round.</p></section><section>${ACTIONS.map(([t, L]) => `<h3>${t}</h3>${L.map(([id, l]) => `<div class="hk"><span>${l}</span>${kb(id)}</div>`).join('')}`).join('')}</section></div>`;
function openSheet(k) {
  snd.page();
  sheet.querySelector('h2').textContent = { set: 'Settings', how: 'How to play', net: 'Play on WiFi' }[k];
  body.replaceChildren();
  net.want = k === 'net';
  if (k === 'net') {
    net.open();
    lobby.draw(MAPN);
    body.append(lobby.n);
  } else if (k === 'set') {
    panel.note = '';
    panel.draw();
    body.append(setBox);
  } else body.innerHTML = how();
  show(sheet, true);
}
function closeSheet() {
  snd.tap();
  show(sheet, false);
}
sheet.querySelector('header .go').onclick = closeSheet;
ui.addEventListener('click', (e) => {
  const o = e.target.closest('[data-open]');
  if (o) {
    snd.start();
    openSheet(o.dataset.open);
  }
});
ui.addEventListener('pointerover', (e) => {
  const b = e.target.closest('.veil button');
  if (b && b !== ui.over && !setBox.contains(b)) snd.hover();
  ui.over = b;
});
// puts one setting, or all of them, into effect
function apply(k) {
  const is = (...a) => !k || a.includes(k);
  if (is('scale','quality')) {
    stage.scale = opt.scale;
    stage.fresh();
  }
  if (is('auto')) {
    stage.auto = !!opt.auto;
    if (!opt.auto) stage.fresh();
  }
  if (is('quality','resolution','textures','shadows','shadowRange','aa','ao','reflections','lighting','shafts','scenery','aniso','bloom')) stage.configure();
  if (is('bright')) stage.setBright(opt.bright);
  if (is('vol')) snd.setVol(opt.vol);
  if (is('vfx')) snd.setMix('fx', opt.vfx);
  if (is('vmus')) snd.setMix('music', opt.vmus);
  if (is('num')) hud.numbers = !!opt.num;
  if (is('teams')) {
    const t = TEAMS[opt.teams] || TEAMS.red;
    ui.style.setProperty('--atk', t.atk);
    ui.style.setProperty('--def', t.def);
    for (const k of ['atk', 'def']) COLOR[k].set(t[k]);
    for (const b of bodies) b.tint();
  }
  if (is('hudk')) hud.game.style.setProperty('--hud', opt.hudk);
  if (is('showFps', 'chStyle', 'chCol', 'chSize', 'chThick', 'chGap')) {
    hud.gap = null;
    hud.cache = {};
  }
  if (is('keys')) hud.cache = {};
}
const marks = () =>
  menu.querySelectorAll('.pick').forEach((p) => p.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v == opt[p.dataset.k])));
marks();
let busy = false;
async function travel(id, then = demo) {
  if (busy || id === scenery.id) return;
  busy = true;
  await breathe();
  for (const b of bodies) b.dispose();
  bodies = [];
  g = null;
  setMap(id);
  fx.clear();
  then();
  busy = false;
}
{
  const c = menu.querySelector('.rich input');
  c.checked = !!opt.rich;
  c.addEventListener('change', () => {
    opt.rich = +c.checked;
    save();
    snd.ui();
  });
}
menu.addEventListener('click', (e) => {
  snd.start();
  const b = e.target.closest('.pick button');
  if (b) {
    const k = b.parentNode.dataset.k;
    opt[k] = k === 'skill' ? +b.dataset.v : b.dataset.v;
    save();
    marks();
    snd.ui();
    if (k === 'map') travel(opt.map);
  }
  if (e.target.closest('.go:not(.alt)') && !busy) begin();
});
function pause() {
  mode = 'pause';
  pauseEl.querySelector('h2').textContent = online() ? g.net.room?.name || 'Paused' : 'Paused';
  pauseEl.querySelector('[data-leave]').textContent = online() ? 'Leave the server' : 'Leave the match';
  show(pauseEl.querySelector('[data-side]'), online());
  show(pauseEl.querySelector('[data-host]'), online() && !!net.room?.host);
  still();
  show(pauseEl, true);
  if (document.pointerLockElement) document.exitPointerLock();
}
function resume() {
  mode = 'play';
  show(pauseEl, false);
  show(sheet, false);
  lock();
}
pauseEl.querySelector('.go').onclick = resume;
pauseEl.querySelector('[data-leave]').onclick = () => {
  show(pauseEl, false);
  if (online()) net.leave();
  toMenu();
};
pauseEl.querySelector('[data-side]').onclick = () => {
  show(pauseEl, false);
  mode = 'play';
  choose(true);
};
pauseEl.querySelector('[data-host]').onclick = () => {
  show(pauseEl, false);
  mode = 'play';
  hosting(true);
};
function toMenu() {
  ads.drop();
  snd.syncBomb();
  mode = 'menu';
  RULES.half = 12;
  RULES.win = 13;
  hostUi.show(false);
  sides.show(false);
  hud.game.classList.add('hide');
  show(over, false);
  show(menu, true);
  document.exitPointerLock?.();
  demo();
}

// ------------------------------------------------------------ playing together
const net = new Net({
  list: () => {
    if (body.contains(lobby.n)) lobby.draw(MAPN);
  },
  no: (m) => {
    if (mode === 'play' || mode === 'pause') hud.note(m.why);
    else lobby.error(m.why);
  },
  out: (m) => hostUi.say(m.lines.join(' '), m.bad),
  folk: (m) => {
    hostUi.folk = m;
    if (hostUi.open) hostUi.draw(g);
  },
  note: (m) => {
    if (online()) hud.note(m.t);
  },
  left: (why) => {
    if (online()) {
      show(pauseEl, false);
      toMenu();
    }
    openSheet('net');
    lobby.error(why);
  },
  state: (m, at) => {
    if (online()) g.take1(m, at);
  },
  room: (m) => enter(m),
});
const lobby = new Lobby(net, snd, MAPN),
  sides = new Sides(ui, side),
  hostUi = new HostMenu(
    ui,
    MAPN,
    (o) => {
      snd.tap();
      net.send(o);
    },
    () => hosting(false),
  );
let entering = false;
// walk into a server, or follow it to another map
async function enter(m) {
  if (online() && g.gen === m.gen) {
    g.you = m.you;
    RULES.half = m.half;
    RULES.win = m.half + 1;
    if (!m.host && hostUi.open) hosting(false);
    hud.cache = {};
    return;
  }
  if (entering) return;
  entering = true;
  const had = online();
  show(sheet, false);
  show(menu, false);
  show(over, false);
  show(pauseEl, false);
  sides.show(false);
  hud.shop(false);
  if (!had) mode = 'enter';
  while (busy) await breathe();
  if (scenery.id !== m.map) await travel(m.map, () => {});
  entering = false;
  const now = net.room;
  if (!now) {
    toMenu();
    return;
  }
  if (now.map !== scenery.id) {
    enter(now);
    return;
  }
  g = new Mirror({ world, nav, net });
  g.herringRoom = !!now.name?.startsWith(FISH_ACTIVE);
  g.gen = now.gen;
  g.on = event;
  g.you = now.you;
  me = g.me;
  view = fallen = null;
  hud.g = g;
  people();
  hud.begin(g, me);
  if (mode !== 'pause') mode = 'play';
  enter(now);
  net.send({ k: 'ready' });
  if (now.you < 0) choose(true);
  else if (!locked() && !hostUi.open) lock();
}
function choose(on) {
  still();
  sides.show(on, g, g.home.ghost && !g.watching);
  if (on) {
    hud.shop(false);
    document.exitPointerLock();
  } else lock();
}
function side(v) {
  if (v === null) {
    if (g.home.ghost && !g.watching) return;
    snd.tap();
    choose(false);
    return;
  }
  snd.ui();
  g.watching = v === 'watch';
  g.team(v);
  choose(false);
}
function hosting(on) {
  if (on && !net.room?.host) {
    hud.banner('Only the host has this menu', `${net.room?.hostName || 'Someone else'} runs this server`, 1.8);
    return;
  }
  still();
  hostUi.show(on, g);
  snd.page();
  if (on) {
    hud.shop(false);
    document.exitPointerLock();
  } else if (mode === 'play') lock();
}
// Local games stop advancing in a hidden tab. Online clocks keep running.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && !online()) snd.syncBomb();
});
setInterval(() => {
  if (document.hidden && online()) {
    g.drain();
    if (g.objective.state !== 'planted' && g.objective.state !== 'done') snd.syncBomb();
  }
}, 500);

// ------------------------------------------------------------ matches
const bodyOf = (p) => bodies.find((b) => b.p === p);
function roster() {
  for (const b of bodies) if (!g.players.includes(b.p)) b.dispose();
  bodies = g.players.map((p) => bodyOf(p) || new Body(p, stage.scene));
  if (view && !g.players.includes(view)) view = null;
  if (fallen && !g.players.includes(fallen)) fallen = null;
}
// back on your feet, or in another body
function wake() {
  me = g.me;
  hud.me = me;
  view = me.alive ? me : null;
  fallen = null;
  key.use = false;
  look.yaw = me.yaw;
  look.pitch = 0;
  hurtFx = 0;
  stepOff = 0;
  hud.cache = {};
}
function people() {
  for (const b of bodies) b.dispose();
  bodies = g.players.map((p) => new Body(p, stage.scene));
  fx.clear();
  pets.clear();
}
function begin(o = {}) {
  snd.start();
  net.want = false;
  g = new Game({ human: opt.name, side: opt.side, skill: opt.skill, purse: opt.rich ? RULES.max : RULES.start, world, nav, ...o });
  g.on = event;
  me = g.me;
  view = me;
  fallen = null;
  people();
  hud.begin(g, me);
  show(menu, false);
  show(over, false);
  mode = 'play';
  look.yaw = me.yaw;
  look.pitch = 0;
  lock();
  intro();
}
function demo() {
  g = new Game({ skill: 1, world, nav });
  g.on = event;
  me = null;
  view = null;
  people();
  for (let i = 0; i < 64 * 30; i++) g.step(1 / 64);
}
function intro() {
  const s = me.team;
  hud.banner(
    TEAM[s],
    s === 'atk' ? (me.bomb ? 'You carry the bomb. Plant it at A or B' : 'Get the bomb to A or B') : `Guard ${sites.A.name} and ${sites.B.name}`,
    4.5,
    s,
  );
}
function nextAlly() {
  const L = g.players.filter((p) => p.alive && (me.ghost || p.team === me.team));
  if (!L.length) {
    view = null;
    return;
  }
  view = L[(L.indexOf(view) + 1) % L.length];
}
// step into the ally you are watching
function takeOver() {
  if (view && !view.alive) nextAlly();
  if (view) g.possess(view);
}
function control(p) {
  me = view = p;
  fallen = null;
  hud.me = me;
  aloft = me.fly;
  look.yaw = (aloft || me).yaw;
  look.pitch = (aloft || me).pitch;
  fire = alt = false;
  stepOff = 0;
  hurtFx = 0;
  snd.play('takeover');
  hud.banner(`You are ${me.name}`, me.bomb ? 'You carry the bomb' : `${me.hp} health left`, 2.2, me.team);
}
const surf = (p) => {
  const b = world.overlap(p.x - 0.1, p.y - 0.3, p.z - 0.1, p.x + 0.1, p.y + 0.02, p.z + 0.1);
  return b ? b.m : 'floor';
};
// a pair shoots from the hand whose turn it is
const spot = (w) => new THREE.Vector3(...(w.muzzles?.[w.hand] || w.muzzle)).applyMatrix4((w.sides?.[w.hand] || w.group).matrixWorld);
const muzzle = (p) => {
  const b = bodyOf(p);
  if (p === view && mode === 'play') {
    const w = hands.current;
    if (w) {
      const m = spot(w),
        k = Math.tan((cam.fov * Math.PI) / 360) / Math.tan((stage.handCam.fov * Math.PI) / 360);
      m.x *= k;
      m.y *= k;
      return m.applyMatrix4(cam.matrixWorld).toArray();
    }
  }
  const w = b?.cur;
  return w ? spot(w).toArray() : [p.x, p.y + 1.4, p.z];
};

// ------------------------------------------------------------ seeing it again
const tape = new Tape(),
  ENDS = new Set(['roster', 'home', 'warmup', 'match', 'round', 'over', 'live']),
  ON = new Set(['kill', 'planted', 'defused', 'explode', 'end', 'say', 'bombDrop', 'bombTake', 'useStop']);
// clouds need a moment to fill before anyone looks
function warm(x) {
  fx.clear();
  shake = 0;
  for (const b of bodies) b.sy = undefined;
}
function openShow(kind, clip, run, title, room) {
  dying = null;
  if (!clip || clip.frames.length < 20) return false;
  tv = new Show(kind, clip, run, g, world, title, room);
  for (const b of bodies) if (tv.dolls.has(b.p)) b.p = tv.dolls.get(b.p);
  still();
  hud.shop(false);
  view = tv.eyes;
  hurtFx = 0;
  hud.g = tv.g;
  hud.film(tv);
  warm(tv.g);
  return true;
}
function closeShow(skipped) {
  if (!tv) return;
  const best = tv.kind === 'best';
  for (const b of bodies) if (b.p.real) b.p = b.p.real;
  tv = null;
  hud.g = g;
  hud.film(null);
  view = me.alive ? me : null;
  fallen = null;
  stepOff = 0;
  hud.cache = {};
  warm(g);
  if (!view) nextAlly();
  if (best && !online() && g.phase === 'end') g.phaseEnd = Math.min(g.phaseEnd, g.time + (skipped ? 0.3 : 0.7));
}
// your own death first, then the best kill once the round is decided
function director() {
  if (!me || tv) return;
  if (g.phase !== 'end' || aired || dying) return;
  const wait = g.why === 'exploded' ? 4 : 2.3,
    since = g.time - endT,
    B = tape.best;
  if (!B) {
    aired = true;
    if (!online()) g.phaseEnd = Math.min(g.phaseEnd, endT + 6);
    return;
  }
  if (since < wait || g.time < B.t + 1.2) return;
  aired = true;
  const room = Math.min(7.2, g.phaseEnd - g.time - 0.25);
  if (room > 2.4) openShow('best', B.clip || tape.cut(B.from, g.time), B.run, B.title, room);
}
function event(e) {
  if (me) tape.note(e, g);
  if (tv) {
    if (ENDS.has(e.type) || (e.type === 'spawn' && e.p === g.home) || (e.type === 'take' && e.h === g.home) || (e.type === 'kill' && e.q === me)) closeShow();
    else if (!ON.has(e.type)) return;
  }
  if (e.type === 'round' || e.type === 'warmup' || e.type === 'home') {
    tape.clear();
    aired = false;
    dying = null;
  }
  if (e.type === 'end') {
    endT = g.time;
    aired = false;
  }
  happen(e);
}
// Everything that happens in a match comes through here once: play its sound, show its effect, tell the player.
// again: it is part of a replay
function happen(e, again = false) {
  shake = Math.max(shake, wild.happen(e, !!me && !again, view) || 0);
  const p = e.p,
    own = p && p === view,
    live = !!me && !again,
    at = own ? null : p;
  const victim = e.q === view ? null : e.q,
    bump = (k, most = 0.06) => {
      shake = Math.min(most, shake + k);
    };
  if (again && e.type === 'kill') {
    snd.play('death', victim);
    if (own) {
      hud.marker(true);
      snd.play(`kill.${e.part === 'head' ? 'head' : 'body'}`);
    }
    return;
  }
  if (again && e.type === 'flesh' && own) {
    hud.marker(e.kills);
    snd.play(`hit.${e.part === 'head' ? 'head' : 'body'}`);
  }
  switch (e.type) {
    // ---- people coming and going
    case 'roster':
      roster();
      break;
    case 'home':
      if (live) wake();
      break;
    case 'take':
      if (e.h === g.home) {
        control(p);
        if (e.mind) hud.banner(`You control ${p.name}`, 'Their own team can be hurt now', 2.6, p.team);
      } else if (e.mind && live && p === me) hud.banner(`${e.h.name} controls you`, 'Wait until it is over', 2.6, e.h.team);
      break;
    case 'freed':
      if (!live) break;
      if (e.h === g.home) {
        control(p);
        hud.banner('Back in your own body', '', 1.6, p.team);
      } else if (e.q === me) {
        look.yaw = me.yaw;
        look.pitch = me.pitch;
        fire = alt = false;
        hud.banner('You are yourself again', '', 1.6, me.team);
      }
      break;
    case 'spawn':
      bodyOf(p)?.clean();
      if (live && p === g.home) {
        wake();
        if (g.phase === 'freeze') intro();
      }
      break;
    case 'mounts':
      if (live && me.alive) hud.banner('Your mount is ready', 'It stands at your own spawn', 2.2, me.team);
      if (live) snd.play('mount');
      break;
    case 'felled':
      pets.fall(e);
      snd.play('felled', e);
      if (live && e.q === me) hud.banner('Your elephant is dead', 'Now they can hurt you', 2, me.team);
      break;
    case 'ride':
    case 'unride':
    case 'relieve':
      snd.play(e.type, at);
      break;
    case 'say':
      if (live) {
        hud.say(p, e.text);
        if (p.team === me.team) snd.play('radio');
      }
      break;

    // ---- shooting
    case 'shot':
      if (e.hand !== undefined) for (const w of [own && hands.current, bodyOf(p)?.cur]) if (w?.sides) w.hand = e.hand;
      if (own) {
        hands.shot(e.w, e.hand, (tv ? tv.g : g).time);
        bump(e.w.rocket ? 0.03 : e.w.pellets || e.w.wave || e.w.beam ? 0.02 : 0.004, 0.03);
      }
      if (!e.w.beam && !e.w.zap && e.w.mode !== 'throw') fx.flash(muzzle(p),p,e.w.id);
      snd.play(`shot.${e.w.id}`, at, { far: e.w.quiet || 60 });
      break;
    case 'tracer': {
      if (me && view && p !== view && p.team !== view.team) {
        const c = cam.position,
          u = Math.max(0, Math.min(e.len, (c.x - e.x) * e.d[0] + (c.y - e.y) * e.d[1] + (c.z - e.z) * e.d[2])),
          q = { x: e.x + e.d[0] * u, y: e.y + e.d[1] * u, z: e.z + e.d[2] * u };
        if (u > 3 && Math.hypot(q.x - c.x, q.y - c.y, q.z - c.z) < 2.4) snd.play('whizz', q);
      }
      fx.trail(e, muzzle(p));
      break;
    }
    case 'bolt':
      fx.bolt(e, muzzle(p));
      break;
    case 'beam':
      fx.beam(e, muzzle(p));
      break;
    case 'impact':
      fx.impact(e);
      snd.play(`impact.${e.m}`, e);
      break;
    case 'orbBurst':
      fx.burst(e);
      snd.play(`burst.${e.w.as || e.w.id}`, e);
      jolt(e, 0.022, 0.35);
      break;
    case 'clang':
      fx.clang(e);
      snd.play('clang', e);
      break;
    case 'turret':
      fx.zapped(e);
      snd.play('shot.turretshot', e);
      break;
    case 'build':
      snd.play(`build.${e.id}`, e);
      break;
    case 'wreck':
      fx.wreck(e);
      snd.play(`wreck.${e.id}`, e);
      break;
    case 'lightning':
      fx.lightning(e);
      snd.play('lightning', e, { far: 200 });
      jolt(e, 0.09, 0.25);
      break;
    case 'dry':
      if (own) snd.play('dry');
      break;
    case 'reload':
      snd.play(`reload.${e.w.id}`, at);
      break;
    case 'deploy':
      if (own) snd.play(`deploy.${g.held(p)?.id}`);
      break;
    case 'zoom':
      if (own) snd.play('zoom');
      break;
    case 'drawBow':
      snd.play(`draw.${g.held(p)?.id}`, at);
      break;
    case 'pull':
      if (own) snd.play('pull');
      break;
    case 'lob':
      snd.play('throw', at);
      break;
    case 'caught':
      if (own) snd.play('caught');
      break;
    case 'pickup':
      if (p === me) snd.play('pickup');
      break;
    case 'swing':
      break;
    case 'stab':
      snd.play(`swing.${g.held(p)?.id}`, at);
      if (own) bump(e.heavy ? 0.02 : 0.008, 0.04);
      break;

    // ---- being hit
    case 'flesh':
      fx.flesh(e);
      snd.play(`flesh.${e.part === 'head' ? 'head' : e.vest ? 'vest' : 'body'}`, victim);
      if (live && p === me) {
        hud.struck(e, e.kills);
        snd.play(`hit.${e.part === 'head' ? 'head' : 'body'}`);
      }
      break;
    case 'hurt':
      if (live && e.q === view) {
        snd.play('hurt',null,{vol:.82});
        hurtFx = Math.min(1, hurtFx + e.n / 45);
        bump(e.n / 2600 + (e.part === 'head' ? 0.02 : 0));
        if (e.p && e.p !== e.q) hud.hitFrom(e.p.x, e.p.z);
      }
      if (live && p === me && !e.part && e.q !== me) hud.marker(false);
      break;
    case 'block':
      fx.block(e);
      snd.play('block', victim);
      if (e.q === view) {
        hands.blocked(e.n);
        bump(e.n / 5000, 0.03);
      }
      break;
    case 'tear':
      fx.tear(e);
      snd.play('tear', victim);
      if (live && e.q === me) hud.banner('Your umbrella is torn', '', 1.4);
      break;
    case 'broke':
      snd.play('broke', victim);
      break;
    case 'kill':
      snd.play('death', victim);
      if (!live) break;
      hud.kill(e);
      if (p === me && e.q !== me) {
        if (!e.part) hud.marker(true);
        snd.play(`kill.${e.part === 'head' ? 'head' : 'body'}`);
      }
      if (e.q === me) {
        fallen = me;
        view = me;
        dying = g.phase !== 'warmup' && p && p !== me ? tape.last : null;
        specAt = g.phase === 'warmup' ? 9 : dying ? 1.15 : 2.6;
        me = g.me = g.home;
        hud.me = me;
        hud.shop(false);
        hud.banner('You died', p && p !== me ? `${p.name} had ${Math.max(0, p.hp)} health left` : '', 2.4);
      }
      break;

    // ---- moving
    case 'step':
      snd.play(`step.${surf(p)}`, at, { vol: own ? 0.5 : 1, far: 22 });
      break;
    case 'land':
      snd.play('land', at, { far: 22 });
      if (own) bump(0.006);
      break;
    case 'jump':
      snd.play('jump', at, { far: 15 });
      break;

    // ---- grenades
    case 'bounce':
      snd.play('bounce', e, { vol: 0.4 + e.n * 0.6 });
      break;
    case 'pop':
      fx.pop(e);
      snd.play(`pop.${e.id}`, e);
      jolt(e, 0.02);
      break;
    case 'burst':
      fx.fire(e);
      snd.play('burst.fire', e);
      jolt(e, 0.1, 0.24);
      break;
    case 'hop':
      fx.hop(e);
      snd.play('burst.bouncer', e);
      jolt(e, 0.06);
      break;
    case 'arm':
      snd.play('arm', e);
      break;
    case 'collapse':
      fx.collapse(e);
      snd.play('burst.vortex', e);
      jolt(e, 0.11, 0.2);
      break;
    case 'trapSet':
      snd.play('trap.set', e, { far: 14 });
      break;
    case 'trapOn':
      snd.play('trap.on', e, { far: 18 });
      break;
    case 'trapBlow':
      fx.trap(e);
      snd.play('burst.trap', e);
      jolt(e, 0.11, 0.2);
      break;
    case 'droneUp':
      snd.play('drone.up', at, { far: 25 });
      break;
    case 'droneDown':
      snd.play('drone.down', e, { far: 30 });
      if (e.why === 'shot') fx.spark(e);
      if (live && p === me && e.why !== 'let')
        hud.banner(e.why === 'shot' ? 'Your Mayfly was shot down' : 'Your Mayfly ran out of power', 'It explodes where it lands', 1.8);
      break;
    case 'droneBlow':
      fx.mayfly(e);
      snd.play('burst.mayfly', e);
      jolt(e, 0.1, 0.22);
      break;
    case 'absorbed':
      fx.absorbed(e);
      break;
    case 'cloud':
      snd.play(`cloud.${e.kind}`, e);
      if (e.kind !== 'vortex') jolt(e, 0.035);
      break;
    case 'flare':
      fx.flare(e);
      snd.play('flare', e);
      jolt(e, 0.06, 0.22);
      break;
    case 'blinded':
      if (e.q === view && live) snd.play('ring');
      break;

    // ---- the bomb
    case 'useStart':
      snd.hold(e.kind, at);
      break;
    case 'useStop':
      snd.release();
      break;
    case 'planted':
      snd.release();
      snd.play('planted');
      if (live) hud.banner('Bomb planted', `${p.name} planted it at ${sites[e.site].name}. ${RULES.fuse} seconds`, 3.6, 'atk');
      break;
    case 'defused':
      snd.release();
      snd.play('defused');
      break;
    case 'explode':
      snd.release();
      fx.explode(e);
      snd.play('explode', e, { far: 200 });
      bump(0.09, 0.13);
      break;
    case 'bombDrop':
      if (live && me.team === 'atk') hud.banner('The bomb was dropped', 'Pick it up', 2.2);
      break;
    case 'bombTake':
      if (live && p === me) hud.banner('You have the bomb', 'Plant it at A or B', 2.4);
      break;

    // ---- rounds
    case 'warmup':
      fx.clear();
      back();
      if (live) {
        wake();
        hud.banner('Warm-up', 'Everyone comes back to life. Buy what you like', 3.4);
      }
      break;
    case 'match':
      back();
      break;
    case 'round':
      back();
      fx.clear();
      for (const b of bodies) b.clean();
      if (!live) break;
      wake();
      if (me.ghost) hud.banner(`Round ${e.n}`, '', 2.4);
      else if (e.swap) hud.banner('Changing sides', `You are now ${TEAM[me.team].toLowerCase()}`, 5, me.team);
      else if (e.n === 1) intro();
      else if (me.bomb) hud.banner('You have the bomb', 'Plant it at A or B', 3, 'atk');
      break;
    case 'live':
      snd.play('go');
      if (live && !hud.shopOpen) hud.banner('Go', '', 1.2);
      break;
    case 'end': {
      if (!live) break;
      const w = me.ghost || e.team === me.team,
        why = {
          eliminated: 'Everyone on the other team is dead',
          time: 'Time ran out',
          defused: `${e.mvp?.name} defused the bomb`,
          exploded: 'The bomb went off',
        }[e.why];
      snd.play(w ? 'win' : 'lose');
      hud.banner(
        me.ghost ? `${TEAM[e.team]} win the round` : w ? 'Round won' : 'Round lost',
        why + (e.mvp && e.why === 'eliminated' ? `. Most kills: ${e.mvp.name}` : ''),
        5.5,
        e.team,
      );
      break;
    }
    case 'over':
      if (live) finish(e.won === 0);
      break;
  }
}
let hurtFx = 0,
  gas = 0;
function back() {
  if (mode === 'over' && online()) {
    show(over, false);
    hud.game.classList.remove('hide');
    mode = 'play';
    lock();
  }
}
function finish(won) {
  mode = 'over';
  hud.shop(false);
  hostUi.show(false);
  sides.show(false);
  hud.board(false);
  hud.game.classList.add('hide');
  document.exitPointerLock();
  snd.play(won ? 'win' : 'lose');
  const a = g.score[0],
    b = g.score[1];
  const on = online();
  over.innerHTML = `<h1 class="${won ? 'def' : 'atk'}">${me.ghost ? `${TEAM[g.sides[a > b ? 0 : 1]]} win` : won ? 'Victory' : 'Defeat'}, ${a} to ${b}</h1><div class="pane" id="board" style="position:static;transform:none;text-align:left">${hud.table()}</div><div>${on ? '<button class="go">Stay for the next one</button> <button class="go alt">Leave the server</button>' : '<button class="go">Play again</button> <button class="go alt">Main menu</button>'}</div>`;
  show(over, true);
  over.querySelector('.go').onclick = () => (on ? back() : begin());
  over.querySelector('.go.alt').onclick = () => {
    if (on) net.leave();
    toMenu();
  };
}

// ------------------------------------------------------------ frame
function input(dt) {
  const c = (me.cmd = {
    f: (key.f ? 1 : 0) - (key.b ? 1 : 0),
    s: (key.r ? 1 : 0) - (key.l ? 1 : 0),
    duck: key.duck,
    walk: key.walk,
    reload: key.reload || calm,
    use: key.use,
    fire: fire && !busyHands(),
    alt,
    yaw: look.yaw,
    pitch: look.pitch,
  });
  calm = false;
  jumpBuf -= dt;
  c.fly = !!me.fly;
  c.jump = me.fly || g.flying(me) ? !!key.jump : jumpBuf > 0;
  if (!me.wasJump && me.ground === false && jumpBuf > 0) {
    /* waits for the ground */
  }
  return c;
}
// the drone you fly. When it is gone you look out of your own eyes again, the way you stood
let aloft = null;
function landed() {
  const d = me?.fly || null;
  if (aloft && !d && me) {
    look.yaw = me.yaw;
    look.pitch = me.pitch;
    stepOff = 0;
  }
  aloft = d;
}
let frames = 0,
  counted = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (opt.cap && now - last < 1000 / opt.cap - 2) return;
  frames++;
  if (now - counted > 500) {
    hud.fps = Math.round((frames * 1000) / (now - counted));
    frames = 0;
    counted = now;
  }
  if (busy) {
    last = now;
    return;
  }
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
  stage.pace((now - last) / 1000);
  last = now;
  tick(dt);
}
// 3, 2, 1 before a round starts
let counting = 0;
function countdown() {
  const n = g.phase === 'freeze' && me ? Math.ceil(g.phaseEnd - g.time) : 0;
  if (n !== counting && n > 0 && n <= 3) snd.play('countdown');
  counting = n;
}
// the camera behind the menu circles over the map
let clock = 0;
function drift() {
  if (scenery.drift) return scenery.drift(cam, clock);
  const a = clock * 0.06;
  cam.position.set(GW + Math.sin(a) * 42, 34, GH + Math.cos(a) * 42);
  cam.lookAt(GW, 0, GH);
}
// the camera of a drone: it leans into its turns
function ride(d, yaw, pitch, j) {
  const side = d.vx * Math.cos(yaw) - d.vz * Math.sin(yaw);
  cam.position.set(d.x, d.y + 0.1, d.z);
  cam.rotation.set(pitch + (Math.random() - 0.5) * j, yaw + (Math.random() - 0.5) * j, -side * 0.014);
}
function tick(dt, draw = true) {
  if (!g) return;
  clock += dt;
  const run = mode !== 'pause' || online();
  if (me && run) ads.tick(dt, mode === 'play' && !busyHands() && !tv);
  if (sides.open) sides.draw(g);
  if (hostUi.open) hostUi.draw(g);
  if (run && g) {
    const n = Math.max(1, Math.ceil(dt / (1 / 64)));
    let rise = 0;
    for (let i = 0; i < n; i++) {
      if (me && me.alive && !auto) {
        if (tv) me.cmd = { f: 0, s: 0, yaw: look.yaw, pitch: look.pitch };
        else input(dt / n);
      }
      g.step(dt / n);
      landed();
      if (view) rise += view.stepped || 0;
      if (jumpBuf > 0 && me?.vy > 5) jumpBuf = 0;
    }
    g.flush?.();
    if (me) {
      tape.record(g);
      director();
    }
    stepOff = Math.max(-0.6, Math.min(0.6, stepOff - rise));
    if (hud.shopOpen && !g.canBuy(me)) {
      hud.shop(false);
      if (mode === 'play') lock();
    }
  }
  // Use the live objective even during a kill replay. The menu runs a demo.
  snd.syncBomb(me && run ? g.objective : null, g.time);
  stepOff *= Math.exp(-dt * 13);
  shake *= Math.exp(-dt * 7);
  hurtFx *= Math.exp(-dt * 2.4);
  if (!draw) return;
  countdown();
  const real = dt,
    G = tv ? tv.g : g;
  if (tv) {
    dt = tv.step(run ? dt : 0, (e) => happen(e, true));
    view = tv.eyes;
    hud.game.classList.toggle('aside', !view);
  }
  // camera
  let hide = null;
  let fov = opt.fov;
  if (tv) {
    const v = tv.eyes,
      j = shake * opt.shake;
    if (v) {
      // through the drone, and from where it was once it has exploded
      const d = v.alive && v.fly;
      if (d) tv.air = { ...d };
      else if (tv.parts[tv.n].k.how !== 'mayfly') tv.air = null;
      hide = v.alive && !tv.air ? v : null;
      const y = G.eye(v);
      tv.sy = tv.sy === undefined || Math.abs(tv.sy - y) > 1.2 || !v.ground ? y : tv.sy + (y - tv.sy) * Math.min(1, dt * 18);
      cam.position.set(v.x, v.alive ? tv.sy : v.y + 0.35, v.z);
      cam.rotation.set(v.pitch + v.punchP + (Math.random() - 0.5) * j, v.yaw + v.punchY + (Math.random() - 0.5) * j, v.alive ? 0 : 0.5);
      if (v.zoom && v.alive) fov = (W[G.held(v)?.id]?.zoom || [fov])[v.zoom - 1] ?? fov;
      if (tv.air) ride(tv.air, tv.air.yaw, tv.air.pitch, j);
      const w = tv.was;
      look.dx = w ? Math.atan2(Math.sin(v.yaw - w[0]), Math.cos(v.yaw - w[0])) : 0;
      look.dy = w ? v.pitch - w[1] : 0;
      tv.was = [v.yaw, v.pitch];
    } else {
      const q = tv.seen,
        s = tv.stand;
      cam.position.set(...s);
      cam.lookAt(q.x, q.y + (q.alive ? 1 : 0.5), q.z);
      cam.rotation.x += (Math.random() - 0.5) * j;
      cam.rotation.y += (Math.random() - 0.5) * j;
      fov = 68;
    }
  } else if (me) {
    if (view && !view.alive) {
      if (view === fallen && !me.alive && (specAt -= dt) > 0) {
        /* watch yourself fall */
      } else if (!(dying && openShow('death', tape.cut(dying.t - 2.5, g.time), [dying], '', 5))) nextAlly();
    } else if (!view && g.net) nextAlly();
    if (view) {
      const v = view,
        a = v.alive;
      hide = a ? v : null;
      const y = a ? g.eye(v) + stepOff : v.y + Math.max(0.35, 1.5 - (g.time - v.deadAt) * 2.4);
      cam.position.set(v.x, y, v.z);
      if (g.slip && v === g.me) {
        cam.position.x += g.slip.x;
        cam.position.y += g.slip.y;
        cam.position.z += g.slip.z;
      }
      const mine = v === me && a && !g.puppet?.(v),
        yaw = mine ? look.yaw : v.yaw,
        pit = mine ? look.pitch : v.pitch;
      const j = shake * opt.shake;
      cam.rotation.set(pit + v.punchP + (Math.random() - 0.5) * j, yaw + v.punchY + (Math.random() - 0.5) * j, a ? 0 : 0.5);
      if (v.zoom) fov = (W[G.held(v)?.id]?.zoom || [fov])[v.zoom - 1] ?? fov;
      const d = a && v.fly;
      if (d) {
        hide = null;
        ride(d, v === me ? look.yaw : d.yaw, v === me ? look.pitch : d.pitch, j);
        if (g.slip && v === g.me) cam.position.add(g.slip);
      }
    }
  } else {
    drift();
    fov = scenery.lens || fov;
  }
  const pov = !tv && me?.alive && me.fpv;
  fpv.style.display = pov && mode === 'play' ? 'block' : 'none';
  if (pov) {
    cam.position.set(pov.x, pov.y, pov.z);
    cam.rotation.set(look.pitch, look.yaw, 0);
    hide = null;
    fpv.textContent = `DRONE: ${pov.hp}/50 HP  |  WASD  |  LEFT CLICK: BLOW UP  |  PILOT: ${me.hp} HP`;
  }
  if (window.game?.look3) {
    const q = window.game.look3;
    hide = null;
    cam.position.set(q[0], q[1], q[2]);
    cam.rotation.set(q[4], q[3], 0);
  }
  if(view?.alive && !window.game?.look3) {
    if(view.poisonKind==='herring') view.stenchAt=view.poisonAt;
    const age=G.time-view.stenchAt;
    const wave=sway(G.time,view.stenchAt);
    if(wave) {
      cam.rotation.z+=.073*wave*Math.sin(age*5.2);
      cam.rotation.x+=.021*wave*Math.sin(age*8.4);
      cam.rotation.y+=.028*wave*Math.cos(age*4.85);
    }
  }
  cam.fov += (fov - cam.fov) * Math.min(1, dt * 22);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  scenery.update?.(stage);
  if (tv?.kind === 'death') hud.you(tv.of(tv.key.q), cam);
  for (const b of bodies) b.update(G, dt, b.p === hide && !!me, cam);
  wild.update(G, dt, bodies);
  mounts.update(G, dt, me ? hide : null);
  pets.update(G, dt, me ? hide : null);
  stage.showHands = !pov && !!(me && view?.alive && !view.zoom && !view.fly && !tv?.air && !window.game?.look3);
  if (stage.showHands) {
    hands.update(G, view, dt, tv || view === me ? look.dx : 0, tv || view === me ? look.dy : 0);
    hands.root.updateMatrixWorld(true);
  }
  look.dx = look.dy = 0;
  fx.update(
    G,
    dt,
    me && (view || tv) ? cam.position : null,
    me && !window.game?.look3 ? view?.fly : null,
    !tv && me?.alive && view === me && !me.fly && !g.puppet?.(me) ? me : null,
  );
  if (fx.hum) for (const d of G.drones) if (d.on) snd.play('drone.hum', d === view?.fly ? null : d, { far: 26, vol: 0.6 });
  fx.plan(me?.alive && view === me && !tv && g.phase !== 'freeze' && g.held(me)?.id === 'trap' ? g.trapSpot(me) : null, me?.team);
  if (fx.beat) snd.play('beep', g.objective, { rate: 1 + fx.beat * 0.3 });
  const T = (tv ? tv.g : g).time;
  gas += ((view?.alive && T - view.poisonAt < 0.5 && view.poisonKind === 'poison' ? 1 : 0) - gas) * Math.min(1, dt * 5);
  const bl = view && me ? view.blindUntil - T : 0;
  stage.sheet('hurt', hurtFx * 0.8 + (view?.alive && view.hp < 25 && me ? 0.25 : 0));
  stage.sheet('gas', gas * 0.7);
  stage.sheet('stench', Math.max(fx.inStench*.96,view?.alive?sway(G.time,view.stenchAt)*.39:0));
  stage.sheet('blind', bl > 0 ? bl / 1.3 : 0);
  stage.sheet('dead', me && !tv && !me.alive && view === fallen ? 1 : 0);
  stage.sheet('smoke', fx.inFog * 0.96);
  if (me && mode !== 'menu') hud.update(view || tv?.seen || me, real, cam);
  heaven.update(cam.position, !!me && mode !== 'menu', g.time, !!g.net);
  snd.listen(cam.position.x, cam.position.y, cam.position.z, cam.rotation.y);
  drawInsects(G);
  stage.render(dt);
  if (tv?.over) closeShow();
}
let auto = false;
shared((k) => {
  k.forEach(apply);
  if (!panel.waiting) panel.draw(true);
});
apply();
toMenu();
requestAnimationFrame(frame);
// hooks for the test scripts
window.game = {
  get g() {
    return g;
  },
  get me() {
    return me;
  },
  get now() {
    return { mode, view };
  },
  net,
  ads,
  heaven,
  pets,
  side,
  hostUi,
  sides,
  lobby,
  begin,
  look,
  key,
  opt,
  hud,
  fx,
  stage,
  tick,
  auto: (v) => {
    auto = v;
  },
  view: (p) => {
    view = p;
  },
  get bodies() {
    return bodies;
  },
  snd,
  travel,
  apply,
  get scenery() {
    return scenery;
  },
  fire: (v) => {
    fire = v;
  },
  alt: (v) => {
    alt = v;
  },
  mode: (m) => {
    mode = m;
  },
  cam,
};
window.__ready = true;
