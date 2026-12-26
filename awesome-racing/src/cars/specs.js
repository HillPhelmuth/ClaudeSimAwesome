// Every car, engine, body kit, wheel and tyre. All makers are invented; the numbers are what real cars of each kind have.
import { lerp } from '../sim/noise.js'

// curve: [rpm, Nm] at full boost. na: share of torque left with no boost. spool: rpm where boost starts and is full. lag: seconds
// fire: crank angles (degrees out of 720) at which each cylinder fires; bank: which exhaust it breathes into
export const ENGINES = {
  v8tt: { name: '4.0 V8 biturbo', note: 'Flat-plane crank, hot-vee turbos', hp: 710, cyl: 8, fire: [0, 90, 180, 270, 360, 450, 540, 630], bank: [0, 1, 0, 1, 0, 1, 0, 1], curve: [[1000, 330], [2000, 560], [3000, 760], [4000, 800], [5500, 800], [6500, 745], [7500, 660], [8200, 560]], idle: 950, red: 8000, inertia: 0.16, na: 0.52, spool: [1800, 3300], lag: 0.38, mass: 0, tone: { rasp: 0.55, low: 0.5, whistle: 0.8, bore: 1 } },
  v10: { name: '5.2 V10', note: 'Naturally aspirated, revs to 8,700', hp: 630, cyl: 10, fire: [0, 72, 144, 216, 288, 360, 432, 504, 576, 648], bank: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1], curve: [[1000, 330], [2500, 440], [4000, 520], [5500, 560], [6500, 575], [7500, 555], [8250, 535], [8800, 480]], idle: 1000, red: 8700, inertia: 0.13, na: 1, spool: [0, 1], lag: 0.1, mass: -12, tone: { rasp: 0.8, low: 0.3, whistle: 0, bore: 0.95 } },
  v6tt: { name: '3.0 V6 biturbo', note: 'Lightest engine, more boost, more lag', hp: 650, cyl: 6, fire: [0, 120, 240, 360, 480, 600], bank: [0, 1, 0, 1, 0, 1], curve: [[1000, 210], [2200, 380], [3500, 690], [4500, 740], [6000, 730], [7000, 660], [8000, 560], [8600, 450]], idle: 1000, red: 8400, inertia: 0.11, na: 0.4, spool: [2500, 4200], lag: 0.6, mass: -48, tone: { rasp: 0.65, low: 0.35, whistle: 1, bore: 1.1 } },
  v12: { name: '6.5 V12', note: 'Naturally aspirated, 9,200 rpm, heavy', hp: 800, cyl: 12, fire: [0, 60, 120, 180, 240, 300, 360, 420, 480, 540, 600, 660], bank: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1], curve: [[1000, 420], [2500, 560], [4000, 640], [5500, 700], [7000, 720], [8000, 695], [8800, 640], [9300, 560]], idle: 1050, red: 9200, inertia: 0.15, na: 1, spool: [0, 1], lag: 0.1, mass: 62, tone: { rasp: 0.9, low: 0.25, whistle: 0, bore: 0.85 } },
  i5t: { name: '2.2 straight-five turbo', note: 'One big turbo, all of it late', hp: 420, cyl: 5, fire: [0, 144, 288, 432, 576], bank: [0, 0, 0, 0, 0], curve: [[1000, 130], [2500, 230], [3500, 400], [4500, 520], [5500, 530], [6500, 455], [7200, 395], [7700, 320]], idle: 950, red: 7500, inertia: 0.14, na: 0.38, spool: [2700, 4300], lag: 0.85, mass: 0, tone: { rasp: 0.75, low: 0.6, whistle: 1.1, bore: 1.25 } },
  i6tt: { name: '3.0 straight-six twin turbo', note: 'Smooth and strong from the middle', hp: 510, cyl: 6, fire: [0, 120, 240, 360, 480, 600], bank: [0, 0, 0, 0, 0, 0], curve: [[1000, 200], [2000, 380], [3000, 600], [4500, 640], [5500, 625], [6500, 560], [7200, 480]], idle: 850, red: 7100, inertia: 0.17, na: 0.48, spool: [1900, 3200], lag: 0.45, mass: 34, tone: { rasp: 0.45, low: 0.55, whistle: 0.8, bore: 1.15 } },
  v8na: { name: '5.0 cross-plane V8', note: 'No turbo, instant torque, more nose weight', hp: 480, cyl: 8, fire: [0, 90, 180, 270, 360, 450, 540, 630], bank: [0, 1, 1, 0, 1, 0, 0, 1], curve: [[800, 360], [2000, 480], [3500, 560], [4800, 575], [6000, 540], [6800, 490], [7300, 420]], idle: 800, red: 7100, inertia: 0.22, na: 1, spool: [0, 1], lag: 0.1, mass: 46, tone: { rasp: 0.35, low: 1, whistle: 0, bore: 1.3 } },
  rotary: { name: '2.6 four-rotor', note: 'Tiny, 10,000 rpm, very loud', hp: 560, cyl: 4, fire: [0, 180, 360, 540], bank: [0, 0, 0, 0], curve: [[1500, 200], [3500, 330], [5500, 410], [7500, 450], [8800, 445], [9800, 400], [10200, 340]], idle: 1300, red: 10000, inertia: 0.08, na: 1, spool: [0, 1], lag: 0.1, mass: -38, tone: { rasp: 1.1, low: 0.4, whistle: 0, bore: 1 } },
}
// grip: peak friction dry. wet: share kept on a damp road. aqua: speed (m/s) at which 1 mm of water lifts the tyre. best: °C
export const TYRES = {
  road: { name: 'Oren Road', grip: 1.2, wet: 0.76, aqua: 41, best: 70, wear: 0.5, note: 'Lasts forever, warms at once' },
  sport: { name: 'Oren Sport', grip: 1.38, wet: 0.7, aqua: 36, best: 82, wear: 1, note: 'The all-rounder' },
  slick: { name: 'Oren Slick', grip: 1.62, wet: 0.42, aqua: 20, best: 96, wear: 1.7, note: 'Dry only. Useless on standing water' },
  wet: { name: 'Oren Rain', grip: 1.16, wet: 0.93, aqua: 66, best: 55, wear: 1.3, note: 'Pumps water. Overheats when dry' },
}
// drag and downforce multiply the car's own; mass in kg
export const KITS = {
  stock: { name: 'Standard', drag: 1, front: 1, rear: 1, mass: 0, note: 'As it left the works' },
  track: { name: 'Clubsport', drag: 1.07, front: 1.35, rear: 1.4, mass: 9, note: 'Splitter, skirts and a fixed wing' },
  attack: { name: 'Time attack', drag: 1.2, front: 1.9, rear: 2.05, mass: 21, note: 'Canards, tunnels, tall wing. Slower in a straight line' },
}
export const RIMS = {
  works: { name: 'Works', mass: 0, note: 'Standard forged' }, mesh: { name: 'Calder Mesh', mass: 0.6, note: 'Fine cross spokes' }, five: { name: 'Calder Five', mass: -0.4, note: 'Five thick spokes' }, turbofan: { name: 'Bracken Fan', mass: 1.2, note: 'Closed face, cools the brakes' }, split: { name: 'Bracken Split', mass: -1.1, note: 'Thin split spokes, lightest' },
}
export const SETUP = { spring: 0, bar: 0, bias: 0, wing: 0, final: 0, pressure: 0 } // each −1..1 around the car's own setting

export const CARS = {
  supercar: {
    name: 'Corvane Solis', kind: 'Mid-engine, rear-wheel drive', year: 2026, model: 'supercar', mass: 1470, cg: 0.42, front: 0.43, inertia: [1850, 2150, 540], engines: ['v8tt', 'v10', 'v6tt', 'v12'], drive: 'rear', wheelMass: 24, wheelInertia: 1.45,
    gears: [2.95, 2.1, 1.6, 1.27, 1.04, 0.87, 0.74], final: 4.1, reverse: 2.9, shift: 0.055, spring: [78e3, 108e3], damp: [6400, 8200], bar: [30e3, 22e3], travel: [0.075, 0.07], lock: 0.56, brake: [3900, 2700], cda: 0.74, lift: [0.62, 0.92], lsd: [60, 0.35], camber: [-0.035, -0.028], toe: [0, 0.0025], width: [0.265, 0.305], flex: 38e3, engineAt: [0, 0.55, -0.75], exhaust: [[0.52, 0.32, -2.0], [-0.52, 0.32, -2.0]], eye: [0, 0.97, 0.42], bonnet: [0, 1.0, 1.66], room: [0.8, -0.75, 1.68, 0, 1.3, 0.8],
    seat: { eye: [0, 0.965, 0.435], recline: 0.4, wheel: [0, 0.664, 0.958], turn0: 0.262, rim: 0.163, hold: 0.16, pedals: [0, 0, -0.26], pads: { throttle: [-0.072, 0.21, 1.27], brake: [0.074, 0.23, 1.27] } }, screens: [[0.5, 0.9, 1.06, 0.17, 0.092], [-0.5, 0.9, 1.06, 0.17, 0.092]], dash: 'digital',
    wipers: { front: 1.74, back: 0.05, from: 0.32, pivots: [[0, 1.7, 0.84, 0.92, 0]] },
  },
  coupe: {
    name: 'Torvald GT Turbo', kind: 'Front-engine, rear-wheel drive', year: 1987, model: 'coupe', mass: 1240, cg: 0.47, front: 0.51, inertia: [1700, 1900, 430], engines: ['i5t', 'i6tt', 'v8na', 'rotary'], drive: 'rear', wheelMass: 21, wheelInertia: 1.15,
    gears: [3.1, 2.05, 1.5, 1.18, 0.96, 0.8], final: 4.0, reverse: 3.2, shift: 0.13, spring: [56e3, 62e3], damp: [4600, 4900], bar: [24e3, 12e3], travel: [0.095, 0.095], lock: 0.68, brake: [3000, 1700], cda: 0.78, lift: [0.18, 0.3], lsd: [45, 0.4], camber: [-0.03, -0.02], toe: [0, 0.002], width: [0.235, 0.265], flex: 22e3, engineAt: [0, 0.6, 1.25], exhaust: [[0.405, 0.258, -2.36], [0.495, 0.258, -2.36]], eye: [0.36, 1.08, -0.18], bonnet: [0, 1.1, 0.9], room: [0.8, -1.45, 0.62, 0.775, 0.52, 0],
    seat: { eye: [0.36, 1.08, -0.18], recline: 0.27, wheel: [0.36, 0.775, 0.32], rim: 0.18, hold: 0.16, dash: 0.52, pads: { throttle: [0.285, 0.33, 0.7], brake: [0.42, 0.345, 0.7] }, lever: [0.03, 0.52, 0.2] },
    look: { carbon: false, base: [0.42, 0.006, 0.01, 1], pearl: 0.1, flake: 0.5, leather: [0.1, 0.014, 0.009], rim: [0.5, 0.5, 0.52] },
    dash: 'dials', lampAt: [512, 474], dials: [{ x: 338, y: 262, r: 184, what: 'rev' }, { x: 686, y: 262, r: 184, what: 'speed' }, { x: 78, y: 150, r: 70, what: 'boost' }, { x: 78, y: 366, r: 70, what: 'water' }, { x: 946, y: 150, r: 70, what: 'oil' }, { x: 946, y: 366, r: 70, what: 'fuel' }],
    wipers: { front: 0.86, back: 0.1, from: 0.3, pivots: [[0.44, 0.735, 0.5, 0.78, -0.62], [-0.14, 0.79, 0.52, 0.78, -0.62]] },
  },
}
export const DEFAULT = (id) => ({ car: id, engine: CARS[id].engines[0], kit: 'stock', rim: 'works', tyre: 'sport', setup: { ...SETUP } })

// Turn a garage choice into the numbers the simulation runs on. `body` is the model's own measurements.
export function buildSpec(o, body) {
  const c = CARS[o.car], e = ENGINES[o.engine] ?? ENGINES[c.engines[0]], k = KITS[o.kit] ?? KITS.stock, r = RIMS[o.rim] ?? RIMS.works, t = TYRES[o.tyre] ?? TYRES.sport, s = { ...SETUP, ...o.setup }, H = body.hubs, base = H.FL[2] - H.RL[2]
  const mass = c.mass + e.mass + k.mass + r.mass * 4, ez = c.engineAt[2], front = c.front + (e.mass / mass) * ((ez - H.RL[2]) / base - c.front), spring = c.spring.map((v) => v * (1 + s.spring * 0.3)), bar = [c.bar[0] * (1 - s.bar * 0.45), c.bar[1] * (1 + s.bar * 0.45)], wing = 1 + s.wing * 0.35
  return {
    ...c, id: o.car, choice: o, slot: Math.max(0, c.engines.indexOf(o.engine)), engine: e, tyre: t, mass, frontShare: front, base, cgz: H.RL[2] + base * front, spring, bar, damp: c.damp.map((v) => v * Math.sqrt(1 + s.spring * 0.3)), hubs: [H.FL, H.FR, H.RL, H.RR], radius: body.radius, size: body.size, min: body.min, max: body.max,
    cda: c.cda * k.drag * lerp(1, wing, 0.25), lift: [c.lift[0] * k.front, c.lift[1] * k.rear * wing], final: c.final * (1 + s.final * 0.12), bias: 0.5 + s.bias * 0.06, pressure: 1 + s.pressure * 0.12, wheelMass: c.wheelMass + r.mass, wheelInertia: c.wheelInertia * (1 + r.mass * 0.05), fanCool: o.rim === 'turbofan' ? 1.3 : 1,
  }
}

const torque = (E, rpm) => { const C = E.curve; if (rpm <= C[0][0]) return C[0][1]; for (let i = 1; i < C.length; i++) if (rpm < C[i][0]) return lerp(C[i - 1][1], C[i][1], (rpm - C[i - 1][0]) / (C[i][0] - C[i - 1][0])); return C.at(-1)[1] * 0.6 }
// what the garage shows for a build, worked out from the same numbers the simulation drives on
export function figures(S) {
  const E = S.engine, peak = E.curve.reduce((m, [r, t]) => (t * r > m[0] ? [t * r, r, t] : m), [0, 0, 0]), G = S.gears.map((g) => (g * S.final) / S.radius), dt = 0.01, rho = 0.6, h = S.cg / S.base; let v = 0, t = 0, g = 0, a = 0, wait = 0, t100 = null, top = 0, boost = E.na < 1 ? 0.35 : 1
  while (t < 70) {
    const rpm = Math.max(v * G[g] * 9.549, Math.min(E.red * 0.6, 4600)), pull = (k) => { const r = Math.max(v * G[k] * 9.549, 1500); return r > E.red ? 0 : torque(E, r) * G[k] * 0.9 }
    if (E.na < 1) boost += ((rpm > E.spool[0] ? 1 : 0.2) - boost) * (dt / E.lag); if (wait > 0) wait -= dt; else if (g < G.length - 1 && (v * G[g] * 9.549 > E.red * 0.985 || pull(g + 1) > pull(g))) { g++; wait = S.shift }
    const down = rho * v * v, load = S.mass * 9.81 * (1 - S.frontShare) + S.mass * a * h + down * S.lift[1], push = wait > 0 ? 0 : Math.min(torque(E, rpm) * (E.na + (1 - E.na) * boost) * G[g] * 0.9 * (v * G[g] * 9.549 > E.red ? 0 : 1), S.tyre.grip * 0.93 * load)
    a = (push - down * S.cda - 0.013 * S.mass * 9.81) / (S.mass * 1.05); v = Math.max(0, v + a * dt); t += dt; if (t100 === null && v >= 27.78) t100 = t; top = Math.max(top, v); if (t > 25 && Math.abs(a) < 0.004) break
  }
  return { power: Math.round((peak[0] * Math.PI) / 30 / 745.7), torque: Math.max(...E.curve.map((c) => c[1])), red: E.red, mass: Math.round(S.mass), front: S.frontShare, sprint: t100, top: top * 3.6, down: (rho * 55.56 ** 2 * (S.lift[0] + S.lift[1])) / 9.81 }
}
