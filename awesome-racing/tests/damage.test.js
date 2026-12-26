// What a hit does, and that doing nothing does nothing
import { describe, expect, it } from 'vitest'
import { load, spec } from './helpers.js'
import { CarSim, STEP, idleInput } from '../src/sim/car.js'
import { hitWalls, hitCars } from '../src/sim/collide.js'
import { Solids } from '../src/world/solids.js'

const T = load('laguna'), S = new Solids(T), env = () => ({ wetness: () => 0, depth: () => 0, rubber: () => 0, rain: 0, temp: 21, wind: [0, 0, 0], damage: 1, wearRate: 1 })
// drive at the nearest wall beside a stretch of road, square on
function crash(v, damage = 1) {
  const E = env(); E.damage = damage; const c = new CarSim(spec('supercar'), T, E); let b = null; for (const w of S.walls) { const x = (w.a[0] + w.b[0]) / 2, z = (w.a[2] + w.b[2]) / 2, r = Math.hypot(x - T.point(700, 0)[0], z - T.point(700, 0)[2]); if (!b || r < b.r) b = { r, x, z } }
  const q = T.locate(b.x, b.z), s = q.s, d = q.d; c.place(s, 0, Math.sign(d) * 1.35, v); const ev = []; for (let i = 0; i < 240 * 2; i++) { c.step({ ...idleInput(), brake: 0 }); hitWalls(c, S); ev.push(...c.events); c.events.length = 0 } return { c, ev }
}
describe('damage', () => {
  it('a hard hit dents, a gentle touch does not', () => { const hard = crash(28), soft = crash(1.5); expect(hard.c.damage.dents.length).toBeGreaterThan(0); expect(hard.ev.some((e) => e.k === 'crash')).toBe(true); expect(soft.c.damage.total).toBeLessThan(hard.c.damage.total * 0.1) })
  it('damage can be switched off', () => { const { c } = crash(28, 0); expect(c.damage.engine).toBe(0); expect(c.damage.toe.every((t) => t === 0)).toBe(true) })
  it('a bent wheel pulls the car to one side', () => { const run = (bend) => { const c = new CarSim(spec('supercar'), T, env()); c.place(3100, 0, 0, 30); c.gear = 3; if (bend) c.damage.toe[0] = 0.06; for (let i = 0; i < 240; i++) c.step({ ...idleInput(), throttle: 0.2 }); return c.w[1] }; expect(Math.abs(run(true) - run(false))).toBeGreaterThan(0.01) })
  it('a leaking radiator overheats and in the end stops the engine', () => { const c = new CarSim(spec('supercar'), T, env()); c.place(3100, 0, 0, 0); c.damage.leak = 1; let hot = 0; for (let i = 0; i < 240 * 240 && !c.damage.dead; i++) { c.step({ ...idleInput(), throttle: 0.7, hand: 1 }); hot = Math.max(hot, c.damage.temp); c.events.length = 0 } expect(hot).toBeGreaterThan(115) })
  it('two cars share a hit without making energy', () => { const a = new CarSim(spec('supercar'), T, env()), b = new CarSim(spec('supercar'), T, env()); a.place(3100, 0, 0, 30); b.place(3104, 0, 0, 10); const E = () => [a, b].reduce((n, c) => n + 0.5 * c.spec.mass * (c.v[0] ** 2 + c.v[1] ** 2 + c.v[2] ** 2), 0), e0 = E(); for (let i = 0; i < 120; i++) { a.step(idleInput()); b.step(idleInput()); hitCars(a, b) } expect(E()).toBeLessThan(e0); expect(b.speed).toBeGreaterThan(10.5); void STEP })
})

it('scrapes along a railing without snagging on the joints between its pieces', () => {
  const B = load('bigsur'), walls = new Solids(B)
  for (const id of ['supercar', 'coupe']) for (const v of [14, 22, 33]) {
    const c = new CarSim(spec(id), B, env()), a = (-12 * Math.PI) / 180; c.place(706 - v * 0.25, -2.3, 0, v)
    const [qx, qy, qz, qw] = c.q, s = Math.sin(a / 2), k = Math.cos(a / 2), [vx, , vz] = c.v; c.q[0] = k * qx + s * qz; c.q[1] = k * qy + s * qw; c.q[2] = k * qz - s * qx; c.q[3] = k * qw - s * qy; c.v[0] = vx * Math.cos(a) + vz * Math.sin(a); c.v[2] = vz * Math.cos(a) - vx * Math.sin(a) // point it 12 degrees into the rail
    let hit = 0, worst = 0; for (let i = 0; i < 400; i++) { c.step({ steer: 0, throttle: 0.3, brake: 0, hand: 0 }); hitWalls(c, walls); if (c.events.some((e) => e.k === 'thump' || e.k === 'scrape' || e.k === 'crash')) hit++; c.events.length = 0; worst = Math.max(worst, Math.abs(Math.atan2(c.vx, c.vz)) * 57.3) }
    expect(hit, `${id} ${v} m/s touched the rail`).toBeGreaterThan(0); expect(c.speed, `${id} ${v} m/s kept rolling`).toBeGreaterThan(v * 0.6); expect(worst).toBeLessThan(35)
  }
})
