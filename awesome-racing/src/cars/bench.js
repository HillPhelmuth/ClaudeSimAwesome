// Times a build on an endless flat car park with the real simulation, so the garage shows what the car actually does.
import { CarSim, STEP, idleInput } from '../sim/car.js'
import { figures } from './specs.js'

export const flat = { id: 'flat', loop: false, n: 1e6, contact: (x, z, h, o) => { o.y = 0; o.nx = 0; o.ny = 1; o.nz = 0; o.s = z; o.d = x; o.surface = 0; return o }, point: (s, d, o = [0, 0, 0]) => { o[0] = d; o[1] = 0; o[2] = s; return o }, wrap: (s) => s }
const known = new Map()
export function measure(S) {
  const key = JSON.stringify(S.choice) + S.id; if (known.has(key)) return known.get(key)
  const c = new CarSim(S, flat, {}); c.place(0, 0); Object.assign(c.assist, { auto: true, tc: true, abs: true }); for (const w of c.wheels) w.temp = w.core = S.tyre.best
  let t = 0; const go = { ...idleInput(), throttle: 1 }; while (t < 20 && c.speed < 27.78) { c.step(go); t += STEP } const sprint = t, z = c.p[2], stop = { ...idleInput(), brake: 1 }; let u = 0; while (u < 9 && c.speed > 0.3) { c.step(stop); u += STEP }
  const out = { ...figures(S), power: S.engine.hp, sprint, brake: c.p[2] - z }; if (known.size > 200) known.clear(); known.set(key, out); return out
}
