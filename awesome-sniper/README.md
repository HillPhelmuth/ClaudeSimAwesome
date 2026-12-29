# Cold Bore

A realistic military sniper game in the browser: one alpine valley of 4 x 4 km, a range and five contracts.
Plan and pack, walk in, find your man, measure the distance, read the wind, wait for a sound that hides the shot, fire, and get out while they hunt you. "Cold Bore" is a working title and has not been checked for prior use.

```
npm install
npm run dev        # http://localhost:5250
```

Medium quality is made for 60 pictures a second at 1280 x 720 on a fast laptop chip. High looks better and wants a stronger graphics card.

## Controls

Everything can be changed under Settings.

| | Keyboard and mouse | Gamepad |
|---|---|---|
| Move, look | WASD, mouse | Sticks |
| Run. When aiming: hold your breath | Shift | L3 |
| Move quietly | X | |
| Lower, higher, lie down or stand up | C, Space, Z | B, Y |
| Lean | Q, E | LB, RB |
| Scope, fire | Right, left mouse | LT, RT |
| Reload, change cartridge | R, F | X |
| Elevation and windage clicks | Arrow keys | D-pad |
| What the wheel turns: power, elevation, windage, focus | 1, 2, 3, 4, or middle mouse for the next | R3 |
| Set this as zero, lit reticle | K, L | |
| Ask your spotter | V | A |
| Data card, orders, map | Tab, J, M | View |
| Laser rangefinder, spotting scope, quadcopter, tripod | H, N, O, T | LB with the face buttons |
| Add local plants, dress a wound | G, B | LB with the face buttons |

## Shooting

- **Start on the range.** It teaches focus, zeroing, measuring with the reticle, leading a walking man, wind, and firing under a noise. Pale steel men stand still; the orange ones walk, run or pop up. All of them fall when hit and get up again.
- **Nothing on the screen measures for you.** Use the reticle (it is true at every power) or the laser, which rain, fog and leaves can fool.
- **Focus on the distance you shoot at** (4 and the wheel). A wrong setting blurs the target. The blur is about three times that of a real scope, so that it shows on a screen.
- **Dial or hold.** The data card gives the elevation for your cartridge in today's air. The wind is yours to judge: grass, trees, smoke, and the way the shimmer drifts at the distance you focus on.
- **Lie down, use the bipod, let your heart slow.** Then breathe out and fire. Holding your breath helps for a few seconds and hurts after that.
- **Hide the shot.** The crack and the report travel at the speed of sound. A shot is masked only if thunder, mortars or a jet reach the enemy's ears at the same time. Count from the flash to the thunder.

## Staying alive

- **There is no visibility meter.** Shade, a suit that matches the ground, plants, distance and above all lying still keep you hidden. The skyline, muzzle dust and a lens facing the sun give you away.
- **They never know more than they heard and saw.** Each squad keeps a map of where you might be. Every shot sharpens it, time and movement blur it.
- **Then they act on it:** cover, smoke, fire on likely slopes, mortars, men sent round by dead ground, and in Last Light a dog on your footsteps.
- **The dog** follows your trail and smells you down the wind. Cross water, stay downwind, or put a round beside it to scare it off. It cannot be killed.

## Contracts

| | When | Task | Hides the shot |
|---|---|---|---|
| Range | Morning | Learn the rifle | Quarry blasts |
| 1 Cold Bore | Dawn, thinning fog | The colonel at the sawmill, not his lookalikes | Saws and generator |
| 2 Thunderhead | Storm | Three officers in the ruined village, without an alarm between shots | Thunder |
| 3 Counting Guns | Noon heat | Break three mortars with tungsten cores | Their own fire |
| 4 The Other Glass | Low cloud, rain | An enemy sniper and his observer, who are looking for you | Rain, a jet |
| 5 Last Light | Dusk to night | A convoy on the gorge bridge, then the hunt | A helicopter |

**Help** is set in Settings. *Spotter* gives wind when asked, calls your misses and warns you. *Guided* adds the finished correction. *Alone* takes away the spotter and the data card. Blood and the bullet camera each have their own switch.

## Checks

The first five run without a screen. The rest drive installed Chrome and need `npm run dev` running, except `built`.

| Command | What it does |
|---|---|
| `npm test` | Flight against published tables, knobs, wind, penetration, sound times, body, dog, range targets, saves |
| `npm run validate` | Every hide, target and exit can be reached; every target can be hit from at least three hides |
| `npm run senses` | Shade, suits, movement, masked shots, and that their guess is no better than their evidence |
| `npm run beginner` | A clumsy simulated player: a man at 400 m, and contract 1 from start to escape. `N=20` for fewer tries |
| `npm run lint` | ESLint |
| `npm run playthrough` | Real clicks and keys: menus, range, contract 1 to the escape, quadcopter, reload |
| `npm run built` | The same against a production build under a sub-path |
| `npm run reticle` | Whether a mil in the glass is a mil in the world, at every power |
| `npm run perf` | Time per picture in every contract, scoped and unscoped. Run it alone |
| `npm run sound` | Arrival times on the range, and loudness in every contract |

`node tools/shot.mjs <script.mjs>` photographs the game into `.shots/`.

## Where things are

| Folder | |
|---|---|
| `src/sim` | The world without pictures: air, wind, bullets, rifles, the shooter's body, sight, hearing, contracts. Same seed, same result |
| `src/sim/ai` | What a squad believes, what it does about it, and the enemy sniper |
| `src/world` | The plan of the valley, buildings, enemy posts, and the baked ways in and out |
| `src/render` | Terrain, forest, grass, people, scope, sky, air and film look |
| `src/audio` | Synthesised sounds, echoes and travel times |
| `src/ui` | Menus, briefing, HUD, debrief |
| `scripts` | Makes the files in `public/assets` |
| `tools` | The checks above |

## Rebuilding the assets

The finished files are in `public/assets`, so this is only needed to change them. Raw files go to `assets-src`, which git ignores (about 1.7 GB).

```
npm run assets                          # downloads the scans and the motion capture
node scripts/assets/bake-trees.js       # trees: trunk, branch cards, distance pictures
node scripts/assets/bake-scans.js       # ground, walls, plants, rocks, crates
node scripts/assets/build-motion.js
node scripts/assets/build-people.js     # reads the MakeHuman files in ../awesome-boxing/assets-src
node scripts/bake-world.js              # the valley
npm run entries                         # ways in and out; needed after any change to land, sites or hides
```

The trees are baked by a small software renderer in Node (`scripts/assets/raster.js`), so Blender is not needed.

## Limits

Browsers cannot use ray-tracing hardware. Light rays are traced in shaders and through a coarse grid of the woods and buildings, and the enemies' eyes use the same grid. All sound is synthesised.

Known gap: in Last Light the major can be hit from only two of the five positions while he sits in the jeep, so `npm run validate` fails on that one line.

Sources are listed in [CREDITS.md](CREDITS.md).
