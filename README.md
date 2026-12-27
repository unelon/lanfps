# LAN FPS

A browser shooter for two teams of five. Plant or defend the bomb at Udpost 07 with bots or over WiFi. The rainforest, station, lighting, models and textures ship with the game. See [GRAFIK.md](GRAFIK.md) for graphics settings, asset sources and test results.

In a bot match, press **B**, **8**, **8** to buy Surströmming for $400. Select grenades with **4** and release fire to throw. Its green cloud pushes players away on entry and sways the camera for three seconds. On WiFi, select **Surströmming instead of gas** when creating the server to replace the gas grenade for that room. Buy the tin with **B**, **8**, **3** in this mode. Use matching clients for this special mode. Ordinary rooms retain the original gas grenade.

## Controls and audio

Open **Settings → Controls** to adjust **Zoom sensitivity ratio**. The default of 1.000 preserves both zoom speeds. Each action accepts one primary key and two alternatives. Choose **Jump with Space + Wheel up + Wheel down** to reassign both wheel directions from weapon switching to jumping. You can still select weapons with the number keys. Settings persist in this browser.

The jump sound and three alternating local damage voices use the effects volume. The bomb track starts when planting finishes and follows the live 40-second fuse. Its impact and tail are part of the same recording. Defusing cuts it off. Adjust it under **Settings → Sound → Music**. Audio starts after the first click.

## Start

On Windows, double-click **Start spil.cmd**. For a manual start, use Node.js 22.12 or newer.

```bash
npm ci
```

```bash
npm run dev
```

Then open http://localhost:5210. Use this while you build: changes show at once.

To play with others on the same WiFi:

```bash
npm run host
```

It prints the address the others open in their browser. One machine holds the matches, and the others need nothing but a browser.

| Command | What it does |
| --- | --- |
| `npm run dev` | Plays the game while you change it |
| `npm run host` | Builds the game and opens it to the WiFi |
| `npm run build` | Puts the finished game in `dist` |
| `npm run check` | Checks a map: can every place be reached, do the bots' places make sense. Another map: `node scripts/checkmap.js <map>` |
| `npm run sim` | Bots against bots at full speed, to see if weapons and maps are fair. `node scripts/sim.js <matches> <skill 0 to 2>` |

## What is in it

- Rounds, sides, money, a shop, planting and defusing, overtime
- 22 weapons and a bomb, covering bullets, bows, throwing, melee, rockets, beams, waves, homing shots and more
- Flash, fire, gas, smoke, bouncing, slow field, vortex and Surströmming grenades
- Bots with three levels, who buy, take routes, hold places and use grenades
- Up to 16 people on a server, with a list of servers, team choice, a host menu and spectators
- A replay of how you died, and of the best kill in the round
- Settings for keys, mouse, crosshair, picture and sound

## Where things are

| Folder | What is there |
| --- | --- |
| `src/sim` | The rules. No drawing and no sound, so it also runs in Node |
| `src/net` | Playing together: what is sent, and guessing ahead so your own moves feel instant |
| `server` | The server for WiFi matches, without any packages |
| `src/render` | **Everything you see.** Made to be replaced |
| `src/audio.js` | **Everything you hear.** Empty, ready for your files |
| `src/ui` | HUD, shop, menus and `style.css` |
| `src/main.js` | Ties it together. `happen()` is where every event in a match gets its sound and effect |
| `src/replay.js` | Replays |

## Make it your own

**Name.** Change `TITLE` in `src/main.js`, the title in `index.html`, and the name in `server/host.js` and `package.json`. Team names are `TEAM` in `src/ui/hud.js`. Fonts and colours are at the top of `src/ui/style.css`. Give your game its own storage name too: search for `lanfps` in `src/settings.js`.

**Weapons.** All numbers and texts are in `src/sim/weapons.js`. To add one, copy an entry that works in a similar way, give it a new name, and put it in `SHOP`. The bots choose what to buy in `src/sim/bots.js`.

**What weapons look like.** `makeWeapon(id)` in `src/render/weapons.js` returns `{ group, muzzle }`. Return your own model there, and it appears in the hand, on the ground and in the shop.

**Players.** `Body` in `src/render/people.js`. Keep the head where `headOf` in `src/sim/game.js` puts it, because that is where headshots count.

**Your own hands.** `src/render/hands.js`.

**Effects.** `src/render/effects.js` has shots, explosions, clouds and the planted bomb.

**Maps.** Copy `src/sim/maps/arena.js`, change it, and add it to `MAPS` in `src/sim/map.js`. The menu finds it by itself. Run the check afterwards. How each material looks is in `src/render/scenery.js`.

**Sounds.** Put files in `public/sounds` and extend `SOUNDS` in `src/audio.js`. Keep the `hurt`, `jump` and `bombRiser` entries when adding new sounds.

```js
Object.assign(SOUNDS, { shot: 'shot.mp3', 'shot.rifle': 'rifle.mp3' });
```

**Rules.** Round time, money and rounds to win are in `RULES` at the top of `src/sim/game.js`.

## Good to know

- In the browser's console, `game` gives you the running match, for example `game.me.money = 16000`.
- Browsers only allow sound after the first click.
- Keep `src/sim` free of drawing and sound: the server runs the same files.
- `src/net/hosting.js` lets a browser hold a match when the game lies on a website. That needs a small service on the site to introduce the players to each other, which is not part of this template. `npm run dev` and `npm run host` do not need it.
