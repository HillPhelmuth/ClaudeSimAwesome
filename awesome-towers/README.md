# Hollowspire

A 3D action tower defense game that runs in the browser. Build and fuse towers without a timer, then fight beside them. Everything you see and hear is made in code: no model, texture, font or sound files.

"Hollowspire" is a working title. Nobody has checked whether the name is free to use.

## Run it

```
npm install
npm run dev
```

Needs a browser with WebGL 2. Click the game to capture the mouse.

| Script | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build in `dist/` |
| `npm test` | Rules: reactions, fusions, placement, undo, synergies, items, bosses |
| `npm run validate` | Checks every map: routes, climber paths, spawns, anchors, hazards |
| `npm run autoplay -- [map] [class] [seed] [idle] [easy\|normal\|hard]` | A bot plays whole maps without a screen |
| `sh scripts/table.sh [seeds] [difficulty]` | Win table for every map and class |
| `npm run lint` | ESLint |

## Controls

| Key | Action | Key | Action |
|---|---|---|---|
| WASD, mouse | Move, aim | 1 to 6, B | Pick a tower |
| Space | Jump, again in the air, hold to glide | Wheel, T | Turn it |
| Shift | Dash | Alt | Place without fusing |
| C | Slam | V | Move a tower between waves |
| F | Grapple | X | Sell |
| Left, right click | Weapon, second attack | Z, Y | Undo, redo |
| Q, R | Abilities | G | Start the wave |
| E | Repair, pull levers, build faster | H, Tab, Esc | Class and gear, map, pause |

Gamepads work too.

## What is in it

- **4 classes** that can swap between waves, or at the core during one. Towers stay, so one defense can mix all four.
- **12 towers and 10 fusions.** There are no upgrade levels: place two matching towers side by side and they become a new one.
- **Room for a lot of them.** Maps start with space for 25 to 30 towers and the defense limit grows every wave. Set it per map with `m.du` and `m.duGrow`, and starting scrap with `m.scrap`.
- **Hero and tower synergies.** Shoot through a Prism, slam a Shock Totem, perch on a Grapple Spire, light an Oil Sprayer.
- **Elements** that react: oil and fire, water and cold, frozen and slam, water and lightning.
- **3 maps, 30 waves, 3 bosses**, with layouts that change between waves and hazards to set off. Holding a map opens Endless on it.
- **24 pieces of gear** that change how things behave. A test rejects gear that only changes numbers.

## How it is built

```
src/sim       The whole game as plain JavaScript. No three.js, no DOM, fixed 60 steps a second, seeded.
src/content   Data: classes, towers, fusions, enemies, reactions, gear
src/maps      The three maps, the builder they use, and the validator
src/render    three.js: instanced models, procedural stone, bloom, particles
src/audio     Synthesized sound and music
src/ui        React menus and HUD. overlay.js moves the per-frame parts with plain DOM.
src/game.js   Clock, input to commands, build cursor, HUD numbers
src/dev       window.__game and window.__stage, in development only
scripts       Bots and map checks
```

`World` takes a list of heroes and one input object per hero, and the same seed and inputs always give the same result. That is the groundwork for co-op, but the game is single player today: there is no networking.

### Adding things

- **A tower:** an entry in `content/towers.js` (damage, fire rate and range live there, for both the cards and the behavior; `tests/stats.test.js` checks they match), its behavior in `sim/towers.js`, a model in `render/towerModels.js`.
- **A fusion:** the same, plus a line in `RECIPES`.
- **A map:** build it with `maps/builder.js`, add it to `maps/index.js`, then run `npm run validate`.

Progress is saved in the browser under `hollowspire.v1`.
