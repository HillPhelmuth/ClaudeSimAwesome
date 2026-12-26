# Awesome Racing

A racing game in the browser with two cars, two real places and weather that changes the road. Race up to 7 rivals at Laguna Seca, or drive 10 km of Highway 1 through Big Sur.

## Start

```powershell
npm install
npm run dev
```

Open http://localhost:5210. Use a recent Chrome or Edge with hardware acceleration on.

To play the finished build instead (http://localhost:5211):

```powershell
npm run build
npm run preview
```

## Controls

| Action | Keyboard | Xbox-style controller |
|---|---|---|
| Steer | ← → or A D | Left stick |
| Throttle, brake / reverse | ↑ ↓ or W S | Right and left trigger |
| Handbrake | Space | A |
| Shift up, down | E, Q | RB, LB or B, X |
| Change camera | C | Y |
| Look back | V | Right stick click |
| Headlights | L | D-pad right |
| Brake help on, off | F | D-pad left |
| Back to the road | R | View |
| Photo mode, replay | P, B | D-pad up, down |
| Hide the display | H | |
| Pause | Esc | Menu |

Keys can be changed under Settings, Controls. The gearbox is automatic until you turn that off under Settings, Driving, where the driving aids are too.

**Driving help.** Settings, Driving has four levels. **Light** is on from the start.

| Level | What it does |
|---|---|
| Full | Brakes early for corners and cars ahead, steers part of each bend, keeps you off the edge of the road, and shows the braking line. You can hold the throttle and just steer |
| Light | Brakes only when you are about to miss a corner or hit a car, and steers only to keep you off the edge. The bends are yours. On Big Sur it brakes sooner and still steers part of the bend, because rock and rails leave no run-off |
| Some | The braking line, the BRAKE sign, anti-lock brakes, traction and stability control. Braking and steering are yours |
| Off | Only the BRAKE sign |

**Brake help** can be switched by itself at any level: press F while driving (D-pad left on a controller), or use the pause menu or Settings. With it off, a red **BRAKE** sign appears at the top of the screen when it is time to brake, for a corner or for a car ahead. It dims while you brake and goes out when your speed is right.

**The braking line** on the road is pale while your speed is fine, amber when it is time to lift, and red where you would arrive too fast.

**Steering.** A tap on an arrow key nudges the car; holding it for about half a second asks for all the grip there is. The front wheels never turn further than their tyres can use, and if the rear slides they follow it. **Keyboard steering speed** makes the keys quicker or calmer, **Stick curve** does the same for a controller, and **Help catching slides** at 0 gives raw steering.

## What to try

- **Sudden showers** at Laguna Seca: it starts dry, floods, then a dry line appears where cars have driven.
- **Storm at 22:00** in the helmet view: headlights only, rain running over the visor.
- **Hit something.** Panels dent and come off, and a hard knock can bend the steering, puncture a tyre or crack the radiator.
- **Garage:** 4 engines, 3 body kits, 5 wheels, 4 tyres and setup for each car, all of which change how it drives and sounds. In the livery editor, drag shapes straight onto the car.
- **Photo mode:** press P at any time. Click the picture to focus. **Path trace** renders the nearest cars with full light paths and takes about a minute.

## How real is it?

| Part | What it is |
|---|---|
| Laguna Seca | Built from USGS airborne lidar. The road surface is within 2.3 cm RMS of 145,439 raw scan points |
| Big Sur | Same source, 10.2 km from Rocky Creek to Point Sur. Road surface within 3.0 cm RMS of 279,287 points. The scan leaves out bridge structures, so those are modelled |
| Accuracy | Centimetres, not the millimetres of a private laser scan |
| Reflections | Rays traced in shaders against a simplified scene. Browsers have no access to ray tracing hardware |
| Path-traced stills | Only the cars are path traced, then laid over the normal picture. Needs WebGPU |
| Cars and parts | Invented brands. Licences for real ones were not available |
| Engine sounds | Synthesised from firing order, intake and exhaust. No recordings |
| Steering wheels | No force feedback. The simulation already works out the steering torque (`car.steerTorque`) for whoever adds it |

## Speed

Measured on a Snapdragon X Elite laptop (Adreno X1-85) in a 1280 × 720 window at Medium quality. 60 frames a second needs 16.7 ms or less.

| Laguna Seca | ms | Big Sur | ms |
|---|---|---|---|
| Alone, dry | 8.1 | Start, 4 cars | 14.3 |
| Pack of 8, dry | 11.4 | Bixby Bridge | 11.8 |
| Pack, cockpit | 13.7 | Cockpit | 13.3 |
| Pack, storm | 17.3 | Coast, storm | 14.2 |
| Pack, storm at night | 15.7 | Coast, night | 14.6 |

If frames take too long, the game lowers its internal resolution by itself.

## Checks

| Command | Does |
|---|---|
| `npm test` | Physics, steering and controller, a beginner's lap, damage, garage, replay and track accuracy |
| `npm run validate` | A robot driver laps both places in both cars, dry and wet |
| `npm run playthrough` | Plays the whole game with real clicks in installed Chrome. Needs `npm run dev` running |
| `npm run keys` | A beginner on the arrow keys, in installed Chrome. Needs `npm run dev` running |
| `npm run pad` | Drives with a pretend Xbox controller and tries every button. Needs `npm run dev` running |
| `npm run perf` | Frame times. Needs `npm run dev`, and nothing else using the graphics chip. Set `PLACE=bigsur` for Big Sur |
| `npm run lint` | Code style |

## Where things are

| Folder | Holds |
|---|---|
| `src/sim` | Driving, tyres, water, damage, rivals. No graphics, 240 steps a second, same seed gives the same race |
| `src/render` | Everything drawn |
| `src/audio` | Engines, tyres, rain and wind |
| `src/replay` | Recorder, trackside cameras, photo and video export |
| `src/world` | Loads the places |
| `scripts` | Builds the places and cars from source data |

## Rebuilding the places and cars

Everything the game needs is already in `public/assets`. These are only for changing it. The raw downloads are large and go into `assets-src`, which git ignores.

```powershell
npm run fetch -- bigsur
npm run bake -- bigsur
```

Use `laguna` for the circuit. The cars are built by the scripts in `scripts/cars` with Blender 5.3; the command is at the top of each script.

See [CREDITS.md](CREDITS.md) for sources and licences.
