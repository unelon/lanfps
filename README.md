# LAN FPS

A multiplayer first-person shooter in the browser: two teams of five, a bomb, bots, a shop, and matches over WiFi. It began as an empty template, and then everyone added what they felt like. Nothing is ever taken out. The guns are real ones with a fruit or a turd on top, the soldiers ride elephants, and one of the four maps is a face.

**Udpost 07** is a research station in a rainforest, on the same plan as the Arena, with models, light and textures of its own. See [GRAFIK.md](GRAFIK.md) for graphics settings, asset sources and test results.

**Surströmming** costs $400 and is the last of the grenades in the shop. Its green cloud pushes everyone who enters it away and sways their view for three seconds. On WiFi you can also select **Surströmming instead of gas** when you create the server, and then it takes the place of the gas grenade in that room.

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
- 28 weapons and a bomb, covering bullets, bows, throwing, melee, rockets, beams, waves, homing shots and more
- 9 grenades: flash, fire, gas, smoke, bouncing, slow field, vortex, the Bigfart-nade that pushes everyone out, and Surströmming that pushes them away and makes them dizzy
- An umbrella in eight colours, held open in front of you as a shield until it tears
- A beam trap for the walls, which goes off when an enemy crosses its beam
- The Mayfly, a drone you fly yourself, which explodes when it crashes
- The FPV Drone: click to launch, fly it with the same keys, click again to blow it up. Only on your own against bots
- The Cockroach Launcher: ten cockroaches in a magazine, which hunt the nearest enemy and bite. Also only against bots
- Standing still costs health: 10 after two seconds, and 10 more every second (`stepStill` in `src/sim/game.js`)
- A mount for each team, five seconds into the round: faster, with extra shield, and it dies with its rider. It is slow without a saddle from the shop, which also sells horse armour
- Animals of your own from the shop: a goat (30% faster), an elephant (50% faster, 300 armour of its own, double damage to its head) and a pelican that flies
- An anti-gravity kit: Z and X set your own gravity from 700, which is normal, down to 100
- The heaven speaker in the sky over the middle of the map, which plays music in the styles of the nineties. Loudest under it, and only just heard at the edges
- Things to build and carry (key 6): beer crates to stack, and a turret for the defenders. Also a shield, and a kit that defuses in one second
- Mind control: hit an enemy with the Rune-AI-mindcontrol-gun and steer them for ten seconds
- Low gravity, a push forward when you hold back in the air, and lightning every 15 seconds on open ground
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

**Special things.** Crates, turrets, the shield, mind control, lightning and dollar bills have their rules in `src/sim/gadgets.js` and their looks in `src/render/gadgets.js`. The beatbox made by code is in `src/beatbox.js`.

**Music.** `src/music.js` holds every note and drum hit, all written for this game, and mixes them in a worker. No recordings and no borrowed tunes. `src/heaven.js` is the speaker: `loudness` says how loud it is where you stand. The Music slider in the settings turns it down.

**What weapons look like.** `makeWeapon(id)` in `src/render/weapons.js` returns `{ group, muzzle }`. Return your own model there, and it appears in the hand, on the ground and in the shop. The steel ones come from `public/harbor/harbor.glb`, and `ON` in `weapons.js` says where on each its fruit sits. The fruits and turds are in `src/render/fruit.js`, one entry each in `FRUIT`; a weapon without an entry gets a plain shape.

**Players.** `Body` in `src/render/people.js`. Keep the head where `headOf` in `src/sim/game.js` puts it, because that is where headshots count. An open umbrella stops shots where `canopyOf` puts it.

**Mounts.** `makeMount` in `src/render/mounts.js`. When they come, how fast they are and how much shield they give is in `RULES`. They appear at a random free place in the team's `buyZones`, and `makeMark` draws the mark on the ground. The animals from the shop, and the anti-gravity kit, have their rules in `src/sim/animals.js`, and `src/render/pets.js` draws the animals.

**Your own hands.** `src/render/hands.js`.

**Effects.** `src/render/effects.js` has shots, explosions, clouds and the planted bomb.

**Maps.** Copy `src/sim/maps/arena.js`, change it, and add it to `MAPS` in `src/sim/map.js`. The menu finds it by itself. Run the check afterwards. How each material looks is in `src/render/scenery.js`.

**Walls.** `src/render/walls.js` hangs the face on every wall of a map, also of a map you add. Maps in `PLAIN` at the top of that file, such as Qanat, keep their own walls. It uses the same photo as the planet (`src/render/card.js`). To get plain walls back, add the map to `PLAIN`.

**Adverts.** Every two minutes each player has a 40% chance of an advert that covers the match until the face puzzle in it is solved. The match goes on meanwhile. `EVERY`, `CHANCE` and the texts are at the top of `src/ui/ads.js`.

**The Face Planet.** A round map with rules of its own. The match runs on a flat plan, and `src/sim/ball.js` lays it around a ball: `src/render/bend.js` does that for the picture, and the map's `setup` in `src/sim/hazards.js` for shots and sight. The shape of the face is in `src/sim/maps/planet.js` and its look in `src/render/planet.js`, which stretches a photo around the ball. The photo is `public/planet.jpg`. It is not in git, because it is of a real person: without it you get a drawn face. To use another photo, change the points in `src/render/photo.js`. The cans, sausages, old ladies and toilet paper are in `src/sim/hazards.js` and `src/render/hazards.js`; the numbers at the top of the first one set how many there are.

**Sounds.** Put files in `public/sounds` and add them to `SOUNDS` in `src/audio.js`. Keep the `hurt`, `jump` and `bombRiser` that are there. The list of names the game plays is right below it. For example:

```js
Object.assign(SOUNDS, { shot: 'shot.mp3', 'shot.rifle': 'rifle.mp3' });
```

**Rules.** Round time, money and rounds to win are in `RULES` at the top of `src/sim/game.js`.

## Good to know

- In the browser's console, `game` gives you the running match, for example `game.me.money = 16000`.
- Browsers only allow sound after the first click.
- Keep `src/sim` free of drawing and sound: the server runs the same files.
- `src/net/hosting.js` lets a browser hold a match when the game lies on a website. That needs a small service on the site to introduce the players to each other, which is not part of this template. `npm run dev` and `npm run host` do not need it.
