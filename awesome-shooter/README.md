# Cinder Psalm

A five-level first-person shooter in the browser. Inked comic look, gothic machine-hell, no reloading, no stamina, no cover.
Every model, texture, sound and note is made in code, so there are no asset files. "Cinder Psalm" is a working title.

```
npm install
npm run dev        # http://localhost:5230
```

`?level=<id>` opens a level straight away: `narthex`, `slagworks`, `bellshaft`, `ossuary`, `engine`, or `yard` for the sparring room.

## Controls

Everything can be changed under Settings, Controls.

| | Keyboard and mouse | Gamepad |
|---|---|---|
| Move, look | WASD, mouse | Sticks |
| Jump, twice for a double jump | Space | A |
| Dash, also in the air | Shift | LB |
| Chain hook, to monsters and cyan rings | E | RB |
| Kick | F | B |
| Fire, alt-fire | Left, right mouse | RT, LT |
| Weapons | 1 to 6, wheel, Q for the last one | X for the next, Y for the last, cross |
| Map | Tab | View |

## How it feeds you

Health does not come back by itself.

- **Kill up close** for health, more the closer you are.
- **Break armour or limbs off** for armour.
- **Kick a flashing monster** to finish it, for ammunition.
- **Let them hit each other.** A monster hurt by another kind turns on it.
- **Swap weapons.** Each has its own cooldown, so swapping is faster than waiting.

Each level hides four secrets: upgrades that last, supplies, and in the first four levels the next weapon early.

## Checks

The first four run without a screen. The rest drive installed Chrome and need `npm run dev` running, except `playthrough:built`.

| Command | What it does |
|---|---|
| `npm test` | Rules: movement, weapons, damage, drops, monsters, bosses, doors, nobody sinking into walls |
| `npm run validate` | Every key, secret and exit can be reached, every key is needed, nothing traps you |
| `npm run autoplay` | A bot with human delay and aiming error plays all levels. `-- engine --skill=clumsy --diff=hard --seeds=5 -v` |
| `npm run lint` | ESLint |
| `npm run playthrough` | Real clicks and keys: menus, fight, death, map, settings, exit, reload, a simulated gamepad |
| `npm run playthrough:built` | The same against a production build under a sub-path |
| `npm run perf` | Frame times while the bot plays each level |
| `npm run sound` | Loudness and pitch of every warning, weapon and piece of music |

`LEVEL=slagworks node tools/shot.mjs tools/tour.mjs` photographs a level into `.shots/`.

## Where things are

| Folder | |
|---|---|
| `src/sim` | The rules. No graphics, 120 fixed steps a second, seeded, so tests and bots can run whole levels |
| `src/levels` | The levels, written as code on top of `builder.js`, and the checker |
| `src/render` | three.js: models, ink shading, baked light, effects |
| `src/audio` | Synthesised sounds and the music that follows the fight |
| `src/ui` | Menus, HUD and map in React |
| `src/game.js` | Ties them together and owns the clock |
