// Everything the player can change, kept in the browser.
const KEY = 'lanfps';
export const DEF = {
  name: 'You',
  side: 'atk',
  skill: 1,
  map: 'planet',
  rich: 0,
  quality: 'high',
  scale: 1,
  auto: 1,
  resolution: 0,
  textures: 2,
  models: 2,
  shadows: 2,
  shadowRange: 46,
  aa: 1,
  ao: 1,
  reflections: 2,
  lighting: 2,
  shafts: 1,
  scenery: 2,
  aniso: 8,
  bloom: 1,
  fxk: 1,
  bright: 1,
  cap: 0,
  showFps: 0,
  sens: 2,
  zsens: 1,
  invert: 0,
  tduck: 0,
  twalk: 0,
  vol: 0.7,
  vfx: 1,
  vmus: 0.8,
  fov: 74,
  chStyle: 'cross',
  chCol: '#5dff7a',
  chSize: 8,
  chThick: 2,
  chGap: 4,
  chDyn: 1,
  num: 1,
  tags: 1,
  hudk: 1,
  radarK: 1,
  radarTurn: 1,
  teams: 'red',
  shake: 1,
};
const high = Object.fromEntries(['scale','textures','models','shadows','shadowRange','aa','ao','reflections','lighting','shafts','scenery','aniso','bloom','fxk'].map(k=>[k,DEF[k]]));
const low = { ...high, scale:.8, textures:1, models:0, shadows:0, shadowRange:24, aa:0, ao:0, reflections:0,
  lighting:0, shafts:0, scenery:0, aniso:2, bloom:0, fxk:.5 };
export const PRESET = {
  competitive: { ...low, scale:1, textures:0, aniso:4, fxk:.25 },
  low,
  medium: { ...high, scale:.9, textures:1, models:1, shadows:1, shadowRange:32, ao:0, reflections:1, lighting:1, shafts:0, scenery:1, aniso:4 },
  high,
  ultra: { ...high, shadows:3, shadowRange:64, aa:2, reflections:3, shafts:2, aniso:16, fxk:1.5 },
};
export const TEAMS = {
  red: { name: 'Red and blue', atk: '#ff6246', def: '#7fbcff' },
  orange: { name: 'Orange and cyan', atk: '#ff9a2e', def: '#46e0ff' },
  yellow: { name: 'Yellow and violet', atk: '#ffd84a', def: '#b79bff' },
};
// [group, [[action, label, first key, second key]]]
export const ACTIONS = [
  [
    'Movement',
    [
      ['f', 'Forward', 'KeyW', 'ArrowUp'],
      ['b', 'Back', 'KeyS', 'ArrowDown'],
      ['l', 'Left', 'KeyA', 'ArrowLeft'],
      ['r', 'Right', 'KeyD', 'ArrowRight'],
      ['jump', 'Jump', 'Space', ''],
      ['duck', 'Crouch', 'ControlLeft', 'KeyC'],
      ['walk', 'Walk quietly', 'ShiftLeft', ''],
    ],
  ],
  [
    'Fighting',
    [
      ['fire', 'Shoot, or draw the bow', 'Mouse0', ''],
      ['alt', 'Scope, heavy blow, short throw', 'Mouse2', ''],
      ['reload', 'Reload, or lower the bow', 'KeyR', ''],
      ['use', 'Plant, defuse, take a weapon, ride', 'KeyE', 'KeyF'],
      ['drop', 'Drop what you hold', 'KeyG', ''],
      ['last', 'Last weapon', 'KeyQ', ''],
      ['next', 'Next weapon', 'WheelDown', ''],
      ['prev', 'Previous weapon', 'WheelUp', ''],
    ],
  ],
  [
    'Weapons',
    [
      ['slot1', 'Main weapon', 'Digit1', ''],
      ['slot2', 'Sidearm', 'Digit2', ''],
      ['slot3', 'Knife or baton', 'Digit3', ''],
      ['slot4', 'Grenades', 'Digit4', ''],
      ['slot5', 'Bomb', 'Digit5', ''],
      ['slot6', 'Crates and turret', 'Digit6', ''],
      ['lighter', 'Less gravity, with the kit', 'KeyZ', ''],
      ['heavier', 'More gravity, with the kit', 'KeyX', ''],
    ],
  ],
  [
    'Screens',
    [
      ['buy', 'Shop', 'KeyB', ''],
      ['score', 'Scoreboard', 'Tab', ''],
      ['team', 'Change team, on a server', 'KeyM', ''],
      ['term', 'Host menu, on a server you made', 'KeyJ', ''],
    ],
  ],
];
const read = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') || {};
  } catch {
    return {};
  }
};
const kept = read();
export const opt = { ...DEF, ...kept, ...PRESET[kept.quality] };
// the planet is new: everyone starts there once, whatever map they had before
if (!kept.planet) Object.assign(opt, { map: 'planet', planet: 1 });
// One set of settings for every level. Only what changed here is written, so an older tab never puts old values back.
let last = {};
const note = () => {
  last = Object.fromEntries(Object.entries(opt).map(([k, v]) => [k, JSON.stringify(v)]));
};
export const save = () => {
  const out = read();
  for (const k in opt) if (!(k in out) || JSON.stringify(opt[k]) !== last[k]) out[k] = opt[k];
  note();
  try {
    localStorage.setItem(KEY, JSON.stringify(out));
  } catch {
    /* private window */
  }
};
const MATCH = ['map', 'side', 'skill', 'rich']; // what you pick for a match belongs to its own tab
export const shared = (then) =>
  addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    const now = { ...DEF, ...read() },
      k = Object.keys(now).filter((k) => !MATCH.includes(k) && JSON.stringify(now[k]) !== JSON.stringify(opt[k]));
    if (!k.length) return;
    for (const q of k) opt[q] = now[q];
    opt.keys = keysWithDefaults(opt.keys);
    index();
    note();
    then(k);
  });
function keysWithDefaults(saved) {
  return Object.fromEntries(ACTIONS.flatMap((g) => g[1]).map(([id, , a, b]) => {
    const keys = saved?.[id];
    return [id, [keys?.[0] ?? a, keys?.[1] ?? b, keys?.[2] ?? '']];
  }));
}
opt.keys = keysWithDefaults(kept.keys);
let byCode = {};
const index = () => {
  byCode = {};
  for (const id in opt.keys) for (const c of opt.keys[id]) if (c) byCode[c] = id;
};
index();
note();
export const actionOf = (code) => byCode[code];
export const resetKeys = () => {
  opt.keys = keysWithDefaults();
  index();
  save();
};
// gives a key to an action; whoever had it loses it, and we say who
export function bind(id, slot, code) {
  let from = null;
  if (code)
    for (const o in opt.keys)
      opt.keys[o] = opt.keys[o].map((c, i) => {
        if (c !== code || (o === id && i === slot)) return c;
        if (o !== id) from = o;
        return '';
      });
  opt.keys[id][slot] = code;
  index();
  save();
  return from;
}
export const labelOf = (id) => ACTIONS.flatMap((g) => g[1]).find((a) => a[0] === id)?.[1];
const NAMES = {
  Mouse0: 'Left click',
  Mouse1: 'Middle click',
  Mouse2: 'Right click',
  Mouse3: 'Mouse 4',
  Mouse4: 'Mouse 5',
  WheelUp: 'Wheel up',
  WheelDown: 'Wheel down',
  Space: 'Space',
  ControlLeft: 'Left Ctrl',
  ControlRight: 'Right Ctrl',
  ShiftLeft: 'Left Shift',
  ShiftRight: 'Right Shift',
  AltLeft: 'Left Alt',
  AltRight: 'Right Alt',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Semicolon: ';',
  Quote: "'",
  Backslash: '\\',
  Comma: ',',
  Period: '.',
  Slash: '/',
  IntlBackslash: '<',
  MetaLeft: 'Left Cmd',
  MetaRight: 'Right Cmd',
};
export const keyName = (c) => (!c ? '' : NAMES[c] || c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num '));
export const K = (id) => `<kbd>${keyName(opt.keys[id].find((c) => c)) || 'no key'}</kbd>`;
// what the settings screen shows: [key, label, kind, ...]
const levels = [[0,'Low'],[1,'Medium'],[2,'High']];
const tiers = [[0,'Off'],[1,'Low'],[2,'High'],[3,'Ultra']];
export const TABS = [
  [
    'Graphics',
    [
      [
        'quality',
        'Quality',
        'pick',
        [
          ['competitive', 'Competitive'],
          ['low', 'Low'],
          ['medium', 'Medium'],
          ['high', 'High'],
          ['ultra', 'Ultra'],
          ['custom', 'Custom'],
        ],
      ],
      ['resolution','Resolution limit','pick',[[0,'Native'],[720,'720p'],[900,'900p'],[1080,'1080p'],[1440,'1440p'],[2160,'4K']]],
      ['scale', 'Render scale', 'range', 0.4, 1, 0.05, '%'],
      ['auto', 'Adaptive resolution', 'flip'],
      ['fov','Field of view','range',60,100,1,'°'],
      ['textures','Texture quality','pick',levels],
      ['models','Model quality','pick',levels],
      ['aniso','Anisotropic filtering','pick',[1,2,4,8,16].map(n=>[n,n+'×'])],
      ['scenery','Environment detail','pick',levels],
      ['shadows', 'Dynamic shadows', 'pick',tiers],
      ['shadowRange','Shadow distance','range',16,64,2,'m'],
      ['lighting','Lighting','pick',levels],
      ['reflections','Wet reflections','pick',tiers],
      ['shafts','Volumetric light','pick',[[0,'Off'],[1,'Medium'],[2,'High']]],
      ['fxk','Particles','pick',[[.25,'Minimal'],[.5,'Low'],[1,'High'],[1.5,'Ultra']]],
      ['aa','Anti-aliasing','pick',[[0,'Off'],[1,'FXAA'],[2,'4× MSAA']]],
      ['ao','Screen-space occlusion','flip'],
      ['bloom','Bloom','flip'],
      ['bright', 'Brightness', 'range', 0.7, 1.6, 0.05, '%'],
      [
        'cap',
        'Frame rate limit',
        'pick',
        [
          [0, 'None'],
          [30, '30'],
          [60, '60'],
          [120, '120'],
          [144, '144'],
          [165, '165'],
          [240, '240'],
        ],
      ],
      ['showFps', 'Show the frame rate', 'flip'],
      ['full', 'Full screen', 'act'],
    ],
  ],
  [
    'Controls',
    [
      ['sens', 'Mouse speed', 'range', 0.2, 8, 0.1, ''],
      ['zsens', 'Zoom sensitivity ratio', 'ratio', 0.01, 3, 0.001],
      ['invert', 'Turn the mouse upside down', 'flip'],
      ['tduck', 'Press once to crouch, again to stand', 'flip'],
      ['twalk', 'Press once to walk, again to run', 'flip'],
      ['keys', '', 'keys'],
    ],
  ],
  [
    'Sound',
    [
      ['vol', 'Everything', 'range', 0, 1, 0.05, '%'],
      ['vfx', 'Weapons and steps', 'range', 0, 1.5, 0.05, '%'],
      ['vmus', 'Music', 'range', 0, 1.5, 0.05, '%'],
    ],
  ],
  [
    'Game',
    [
      ['name', 'Your name', 'text'],
      ['teams', 'Team colours', 'pick', Object.entries(TEAMS).map(([k, v]) => [k, v.name])],
      ['tags', 'Names over teammates', 'flip'],
      ['num', 'Damage numbers', 'flip'],
      ['shake', 'Camera shake', 'range', 0, 1, 0.1, '%'],
      ['hudk', 'Size of the display', 'range', 0.75, 1.25, 0.05, '%'],
      ['radarTurn', 'Map turns with you', 'flip'],
      ['radarK', 'Map zoom', 'range', 0.6, 1.6, 0.1, '%'],
      ['ch', '', 'cross'],
      [
        'chStyle',
        'Crosshair',
        'pick',
        [
          ['cross', 'Cross'],
          ['dotcross', 'Cross and dot'],
          ['dot', 'Dot'],
          ['ring', 'Ring'],
        ],
      ],
      ['chCol', 'Crosshair colour', 'swatch', ['#d9ffe4', '#5dff7a', '#ffe14a', '#ff5cc8', '#4ff0ff', '#ffffff', '#ff4a3a']],
      ['chSize', 'Crosshair length', 'range', 3, 18, 1, ''],
      ['chThick', 'Crosshair thickness', 'range', 1, 5, 1, ''],
      ['chGap', 'Crosshair gap', 'range', 0, 14, 1, ''],
      ['chDyn', 'Crosshair opens when you move', 'flip'],
    ],
  ],
];
