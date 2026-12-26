import { beforeAll, describe, expect, test } from 'vitest'
import { load, spec } from './helpers.js'
import { Race } from '../src/sim/race.js'
import { Solids } from '../src/world/solids.js'
import { idleInput } from '../src/sim/car.js'
import { hitWalls } from '../src/sim/collide.js'

let T, S
beforeAll(() => { T = load('bigsur'); S = new Solids(T) })

describe('the coast road', () => {
  test('has no holes or steps in the driving lanes', () => {
    let worst = 0, at = 0
    for (let s = 2; s < T.n - 2; s++) for (const d of [-3, -1.8, 0, 1.8, 3]) { const bump = Math.abs(T.roadHeight(s + 1, d) - 2 * T.roadHeight(s, d) + T.roadHeight(s - 1, d)); if (bump > worst) { worst = bump; at = s } }
    expect(worst, `at ${at} m`).toBeLessThan(0.12)
  })
  test('stays level to the paved edge, beside cliffs too', () => {
    for (let s = 5; s < T.n - 5; s += 3) for (const k of [1, -1]) { const e = T.half(s, k) - 0.1, slope = (T.roadHeight(s, k * 3) - T.roadHeight(s, 0)) / 3, want = T.roadHeight(s, 0) + slope * e; expect(Math.abs(T.roadHeight(s, k * e) - want), `at ${s} m`).toBeLessThan(0.3) }
  })
  test('crosses the gorge on Bixby Bridge, not through it', () => {
    const b = T.bridges.find((x) => /Bixby/.test(x.name)), s = (b.s0 + b.s1) / 2, p = T.point(s, 0)
    expect(b.s1 - b.s0).toBeGreaterThan(200); expect(p[1] - T.landHeight(p[0], p[2])).toBeGreaterThan(50); expect(T.height(p[0], p[2])).toBeCloseTo(p[1], 1)
  })
  test('has rails or parapets on both sides of every bridge, and rails that lead into them', () => {
    for (const b of T.bridges) for (const k of [1, -1]) for (let s = b.s0 - 12; s < b.s1 + 12; s += 5) { const p = T.point(s, k * T.half(s, k)), w = S.wallNear(p[0], p[2], 3); expect(w, `${b.name} at ${s} m`).not.toBeNull() }
  })
  test('a parapet stops a car that drives at it', () => {
    const R = new Race({ track: T, solids: S, entries: [{ spec: spec(), name: 'You', player: true }], mode: 'free' }), c = R.cars[0], s = 1620; c.place(s, 0, 0.35, 28)
    for (let i = 0; i < 240 * 2; i++) { c.step(idleInput()); hitWalls(c, S) } const under = T.roadHeight(c.s, 0) - c.p[1]; expect(under).toBeLessThan(1); expect(Math.abs(c.d)).toBeLessThan(5.5)
  })
  test('puts a car that went over the edge back on the road', () => {
    const R = new Race({ track: T, solids: S, entries: [{ spec: spec(), name: 'You', player: true }], mode: 'free' }), c = R.cars[0]; for (let i = 0; i < 240 * 6; i++) R.step(idleInput()); c.place(2300, 0); { const p = T.point(c.s, -52); expect(T.roadHeight(c.s, 0) - p[1]).toBeGreaterThan(7); c.p[0] = p[0]; c.p[1] = p[1] + 1; c.p[2] = p[2] } let back = false
    for (let i = 0; i < 240 * 4 && !back; i++) { R.step(idleInput()); back = c.events.some((e) => e.k === 'reset'); c.events.length = 0 } expect(back).toBe(true); expect(Math.abs(c.d)).toBeLessThan(T.half(c.s, 1))
  })
  test('finishes a race and has room to stop after the line', () => {
    const R = new Race({ track: T, solids: S, entries: [0, 1].map((i) => ({ spec: spec(i ? 'coupe' : 'supercar'), name: 'AB'[i], pace: 0.95 })), mode: 'race', laps: 1 })
    while (R.time < 330 && !R.cars.every((c) => c.finish)) { R.step(idleInput()); for (const c of R.cars) c.events.length = 0 } expect(R.cars.every((c) => c.finish)).toBe(true)
    for (let i = 0; i < 240 * 14; i++) R.step(idleInput()); for (const c of R.cars) { expect(c.speed).toBeLessThan(12); expect(c.s).toBeLessThan(T.n - 4); expect(c.damage.dead).toBeFalsy() }
  })
})
