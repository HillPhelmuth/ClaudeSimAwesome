# Coldfront

A real-time strategy game for the browser: three very different armies, and a winter that picks no sides. Everything you see and hear is made in code. "Coldfront" is a working title.

```
npm install
npm run dev         # http://localhost:5240, online rooms included
npm run build
npm start           # the built game and its rooms, this computer only
npm run start:lan   # the same, open to your network
```

## Modes
Learn (six lessons) · Skirmish (1v1 and 2v2, four maps, four computer levels) · The Long Winter (survival, saved every dawn) · Raids (build a base, share its code, check attacks by replaying them) · Online (rooms for two to four) · Replays

## How it is put together
- `src/sim` holds the rules: 20 steps a second, seeded, plain data, exact arithmetic only. The same orders give the same match on every machine; online play, replays and raid codes depend on that.
- `src/content` holds all numbers, `src/maps` the maps, `src/modes` the modes, `src/ai` the computer players (they use the same orders as people).
- `src/net` and `server` do online play: the server only orders and passes on commands, and compares fingerprints every five seconds.
- `src/render`, `src/audio`, `src/ui` and `src/play` are what you see, hear and click.
- Raise `VERSION` in `src/sim/world.js` when rules change, so that old replays are refused.

## Checks
`npm test` · `npm run lint` · `npm run validate` (maps) · `npm run balance` · `npm run beginner` · `npm run engines` · `npm run netplay` · `npm run playthrough` · `npm run perf` (run it alone). `engines`, `playthrough` and `perf` need `npm run dev`.

## Known gaps
- `npm run beginner` misses its target: the simulated newcomer loses to Easy.
- Every browser holds the whole online match, so a modified one could look through the fog of war.
- No air units, touch or gamepad.
