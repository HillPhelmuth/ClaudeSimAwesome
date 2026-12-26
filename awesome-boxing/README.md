# The Long Count

A boxing game in the browser: one heavyweight fight night, from ring walks to the scorecards. Three.js, React and Rapier.

```
npm install
npm run dev        # http://localhost:5199
npm test           # rules, targeting, balance, movement, 200 simulated bouts, 20 physical knockdowns
npm run lint
npm run build
```

Needs a browser with WebGL 2.

## Controls

| Action | Key | Gamepad |
|---|---|---|
| Move | W A S D | Left stick |
| Jab / cross | J / K | X / Y |
| Lead / rear hook | U / I | A / B |
| Lead / rear uppercut | O / L | LB / RB |
| Aim at the body | hold Shift | hold LT |
| Guard | hold Space | hold RT |
| Slip left / right | Q / E | Right stick |
| Roll under | C | Right stick down |
| Clinch | F | Left stick click |
| Broadcast / first person | V | Back |
| Pause | Esc | Start |
| Developer view | ` (backquote) | |

Keys can be changed under Options. Movement follows the screen in broadcast view and the opponent in first person.

Between rounds, pick a tool (1 to 4) and hold the mouse on your boxer's face. You have 40 seconds of work: the enswell opens swollen eyes, ice clears the head, Vaseline seals cuts and water restores stamina.

## Fighting well

- A punch lands clean, glances, is partly caught, is blocked or misses. Only clean ones count, usually a little under half. A label above the scoreboard says how each of yours ended and why a miss missed; turn it off under Options.
- Fresh hands go where they are aimed. What stops a punch is range, a glove or arm in the way, or a head that has moved. Tired or hurt hands also wander.
- Jabs and crosses need room: slip them to either side. A raised guard stops almost everything except uppercuts, which come up the middle.
- Just out of range, your boxer steps in with the punch. Holding forward stops at punching distance; duck to go all the way inside.
- Throwing without pause empties your stamina in about ten seconds, and speed and power go with it. Short combinations with breaks can be kept up all night.
- A power punch that misses leaves you open for about a third of a second. Punches that arrive then hit harder.
- Crosses and jabs are smothered chest to chest. Use hooks and uppercuts there, step out, or clinch.
- Drazen keeps a tight high guard, hits harder and cuts easily. Vale holds the lead hand lower, is quicker and harder to hit, and swells more.

## Developer view

Press the backquote key during a fight. It draws the collision shapes (blue), the punching glove (yellow), the aim point (green), the planned and actual glove paths, reach on the canvas and your line of sight. The panel lists camera height and pitch, distance against the reach of each punch, and the outcome of the last six punches.

## How it works

- `src/sim` holds the rules: seeded, no rendering, 120 steps a second. Punch force comes from glove speed, angle, hip rotation, weight shift and how well the feet are set.
- `src/anim` plays captured motion, then corrects it so feet stay planted and gloves meet the point the rules hit.
- `src/physics` takes over the body at a knockdown. There are no knockdown clips.
- `src/render` holds skin, live damage maps, arena, haze, crowd, spray and post-processing.
- `src/audio` synthesises every sound. The announcer uses a voice installed on your computer, never an online one.
- `src/game` runs scenes, cameras, replays and the corner.

Resolution drops automatically if the frame rate does. Picture quality is under Options.

## Known limits

- Every punch and the guard come from motion capture; the lead uppercut is a mirrored rear uppercut, and some guard loops may be mirrored too. Extra hip drive, step placement, slips, walking, standing about and getting up are computed, not captured.
- It looks like a console game, not film. Hair and hands are the weakest parts in close-up.
- Boxers walk to the ring steps; the camera cuts before they climb through the ropes.

## Rebuilding the assets

Only needed to change the source art. `scripts/assets` reads raw downloads from `assets-src` (not in version control) and writes `public/assets`. `tools/shot.mjs` drives an installed Chrome for screenshots. See `CREDITS.md` for the sources.
