# Awesome Snowboard

An open snowboarding mountain in the browser: 8 × 8 km, no loading between areas, built for keyboard and mouse. Ride groomed pistes, four ungroomed backcountry lines, a terrain park and the village streets.

## Start

```powershell
npm install
npm run dev
```

Open http://localhost:5200 and take **First lesson**. A recent Chrome or Edge with hardware acceleration works best.

To play the finished build instead (http://localhost:5201):

```powershell
npm run build
npm start
```

## Controls

The keyboard is the board. The mouse is your body. Keys ramp up, so a tap feathers an edge and a hold drives it.

| Input | On snow | In the air |
|---|---|---|
| A / D | Roll onto one edge or the other | Tilt the board |
| W / S | Point downhill, or skate straight ahead on the flat / swing sideways to brake | Nose down / up |
| Mouse | Shift your weight fore, aft and into the turn | Throw your upper body for spins and flips |
| Space | Hold to crouch, let go to pop | Crouch again to absorb the landing |
| Left / right mouse | Drag a hand, press on a rail | Front and back hand grabs, aimed with the mouse |

| Key | Does |
|---|---|
| F | Use what is nearby: chairlift, winch, helicopter. Hold it anywhere else to hike |
| V | Next camera: chase, low follow, drone, helmet, chest |
| T, R | Set a marker, go back to it |
| B | Replay editor |
| Tab | Map |
| Q | Look around |
| G, H | Wave, headlamp |

Every key can be changed under Options, Controls. A gamepad works too: left stick for the board, right stick for the body, right trigger to crouch and pop, bumpers to grab.

If the riding feels too twitchy or too slow, start with **mouse sensitivity** and **edge speed** in Options, Feel.

## Where to ride

The menu shows each place before you pick it.

- **Backcountry:** Corvane Summit, West Face, East Spine and The Hush. No groomers, deep snow, rocks and avalanche ground. The first three start from the helicopter.
- **Pistes:** the Backbone, The Long Way and Lantern Run, with two chairlifts.
- **Terrain park:** four jumps, seven rails and a half-pipe.
- **Village streets:** stairs, ledges, rails and two winches.

Landings are graded from Stomped to Sketchy. A rough one costs speed and balance, and the call on screen says how much.

## Riding with friends

Everyone who opens the same address shares the mountain: tracks, avalanches, weather, markers and chairlift seats. AI riders fill it when you are alone.

`npm run dev` and `npm start` only listen on your own computer. These two open the game to your local network:

```powershell
npm run host
```

```powershell
npm run start:lan
```

Windows may then ask about its firewall. The server holds up to 12 riders, checks the size, rate and values of every message, has no accounts and stores nothing.

## Replays

Press B to open the last stretch of riding. Scrub the timeline, place cameras, change the lens, speed and shake, then export a WebM clip. Export plays the clip through once in real time, so keep the window in front until it finishes.

## Checks

| Command | What it does |
|---|---|
| `npm test` | Physics, landings, trick names, replays, avalanches, menu scenes and multiplayer |
| `npm run validate` | A bot rides every route, jump, rail and natural takeoff |
| `npm run lint` | Code style |
| `npm run playthrough` | Plays a whole session in Chrome with a second rider (dev server must be running) |
| `npm run perf` | Frame times in eight places in a 1080p window. Close other games first (dev server must be running) |

## How it fits together

- `src/sim` is the ride itself. It runs at a fixed 240 Hz, uses a seed and knows nothing about graphics, so the player, AI riders, tests and replays all share it.
- `src/world` lays out the runs, park, village and lifts. `scripts/bake-world.js` turns that into `public/assets/world.bin`.
- `src/camera/stage.js` sets up the menu pictures. `src/world/shots.js` finds the camera spots and checks that nothing blocks them.
- `src/render` draws it. Physics and shaders read the same height function, and tracks are stored as strokes, so they last and can be sent to other riders.
- `src/net` and `server` are the shared mountain.
- `npm run art` traces the menu's contour lines from the real terrain. Run it after `npm run bake`.
- `npm run assets` rebuilds the textures and riders. The rider step reads the MakeHuman files in the neighbouring `awesome-boxing` folder; set `MH_SRC` if they live elsewhere.

## Known limits

- Riders look best from a few metres away. Extreme close-ups are the weakest part of the picture.
- Both rider builds start from MakeHuman's male shapes, because those were the only ones available here.
- Boards and outerwear are fictional brands. Real ones need licences.
- Medium detail is meant for integrated graphics. It draws below 1080p and scales up, and drops further by itself when the GPU is busy. High is for stronger GPUs and replays.

Sources and licences are in [CREDITS.md](CREDITS.md).
