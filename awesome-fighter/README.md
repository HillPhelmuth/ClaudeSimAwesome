# Awesome Fighter

A 2D fighting game in the browser. Six fighters, inked cel-shaded art, rollback online play, and a training room that shows you everything.

## Start

```powershell
npm install
```

```powershell
npm run dev
```

Open http://localhost:5220. Use a recent browser with hardware acceleration. It has been tested in Chrome and Edge; Firefox and Safari should work but have not been tried yet.

To play the finished build (http://localhost:5221):

```powershell
npm run build
```

```powershell
npm start
```

To let other devices on your home network join, use `npm run start:lan` in place of `npm start`. It prints the address to open. To play someone in another house, see [HOSTING.md](HOSTING.md).

## Controls

| | Player 1 | Player 2 | Gamepad |
|---|---|---|---|
| Move | W A S D | Arrow keys | Stick or d-pad |
| Light, Medium, Heavy | U, I, O | Num 4, 5, 6 | X, Y, RB |
| Special | J | Num 1 | A |
| Flash | K | Num 2 | B |
| Throw | L | Num 3 | LB |
| Dash | Space, or tap a direction twice | Num 0 | RT |

Everything can be changed in Options. Touch buttons appear by themselves on a phone or tablet.

A direction and Special does a special move. The classic motions work too and earn a little more meter. Tapping Light four times is a complete, slightly weaker combo.

## The Flash button

| When | What it does | Cost | How it loses |
|---|---|---|---|
| Any time | **Parry**: beats strikes and projectiles. Timed perfectly, it leaves them open | Free | Throws, and attacks that come late |
| As your attack lands | **Cancel**: dash out of it to go on, or to stay safe | 1 bar | You wanted that bar later |
| While being hit, with Special | **Break**: blast them off you | The pink gauge | It can be baited and blocked |

Special and Heavy together is the enhanced version of a special (half a bar). Special and Flash is the quick super (1 bar), or the finisher (3 bars) while holding Down.

## Fighters

| | Type | In short |
|---|---|---|
| Mako | All-rounder | A wave, a rising punch, a rushing kick. Start here |
| Bruna | Grappler | Slow, armoured, and terrible to be next to |
| Wick | Zoner | Fire and moths across the whole screen |
| Zuzu | Rushdown | Air dash, dive kick, and she swaps sides |
| Sable | Stance-switcher | Crane pokes from afar, Tiger is all claws |
| Tock | Counter and trap | Slow gears, mines, and a pose that hits back |

## Modes

- **Arcade**: a seven-step ladder with story scenes, a bonus stage, a rival, and your own shadow at the top.
- **Versus computer** (nine levels), **Two players**, and **Winner stays on** for two to eight people.
- **Online**: quick match, or a room code to send a friend. Rematches are instant.
- **Survival** and **Bonus stage**.
- **Training**: live frame data, a frame timeline, hit boxes, frame step, save and load a position, and a dummy that blocks, parries, reverses, or plays back what you record.
- **Lessons** teach why, not only how. **Combo trials** give six combos for each fighter.
- **Replays** save themselves. Jump to any moment and take over either side, or export one as a file.

Options has a switch for blood, one for reduced flashes and shake, and one for colour-blind-safe colours.

## For developers

| Command | What it does |
|---|---|
| `npm test` | Determinism, frame data, combos, netcode, relay, lessons and modes |
| `npm run lint` | Also keeps random numbers, trigonometry and clocks out of the simulation |
| `npm run bake` | Rebuilds hit and hurt boxes from the drawn poses. **Run it after any change to a pose, body or attack** |
| `npm run balance` | The computer plays every pairing against itself. `npm run balance -- loops` hunts for endless combos |
| `npm run playthrough` | Presses the real buttons through every mode. Needs `npm run dev` running and Chrome installed |
| `npm run netplay -- direct` | Two windows meet and fight over a bad connection. Also `relay` and `drop` |
| `npm run engines` | Checks that every browser engine works out the same fights |
| `npm run perf` | Frame times at 1080p on every stage |
| `npm run voice` | Makes the announcer clips again. First run `npm install --no-save kokoro-js`; it downloads a 92 MB voice model |

The simulation in `src/sim` uses whole numbers only and knows nothing about drawing. The whole match is one array, so rollback, replays and training are all copies of it. `src/data` holds the fighters, `src/render` the drawing, `src/net` and `server` the online play.

The announcer was made with Kokoro-82M (Apache 2.0). Fonts are Anton and Barlow Condensed (SIL Open Font License).
