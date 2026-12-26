import { describe, expect, it } from 'vitest'
import { G, STEP, idleInput } from '../src/sim/car.js'
import { onFlat } from './helpers.js'

const run = (c, t, f = () => {}) => { const I = idleInput(); for (let i = 0; i < t / STEP; i++) { f(I, i * STEP); c.step(I) } }
describe('car on a flat surface', () => {
  it('sits still, level, with its weight on the wheels', () => {
    const c = onFlat(); run(c, 3); const F = c.wheels.map((w) => w.Fz), sum = F.reduce((a, b) => a + b); expect(sum / (c.spec.mass * G)).toBeCloseTo(1, 2); expect((F[0] + F[1]) / sum).toBeCloseTo(c.spec.frontShare, 1); expect(c.speed).toBeLessThan(0.02); expect(Math.abs(c.o[1])).toBeLessThan(0.02); expect(c.U[1]).toBeGreaterThan(0.9999)
  })
  it('moves weight forward under braking by m·a·h / wheelbase', () => {
    const c = onFlat(); c.place(0, 0, 0, 40); let got = 0, want = 0, n = 0; run(c, 1.2, (I, t) => { I.brake = 0.45; if (t > 0.8) { const F = c.wheels.map((w) => w.Fz), a = -c.g[2] * G, air = 0.6 * c.speed ** 2; got += F[0] + F[1] - c.spec.frontShare * c.spec.mass * G - air * c.spec.lift[0]; want += (c.spec.mass * a * c.spec.cg) / c.spec.base; n++ } }); expect(got / want).toBeGreaterThan(0.88); expect(got / want).toBeLessThan(1.12); expect(n).toBeGreaterThan(10)
  })
  it('stops from 100 km/h in a real sports car distance', () => { const c = onFlat(); c.assist.auto = false; c.place(0, 0, 0, 27.78); const z = c.p[2]; run(c, 5, (I) => { I.brake = 1 }); expect(c.speed).toBeLessThan(0.3); expect(c.p[2] - z).toBeGreaterThan(24); expect(c.p[2] - z).toBeLessThan(36) })
  it('needs much longer with locked wheels or on a wet road', () => { const d = (env, abs) => { const c = onFlat({}, env); c.assist.abs = abs; c.assist.auto = false; c.place(0, 0, 0, 27.78); const z = c.p[2]; run(c, 8, (I) => { I.brake = 1 }); return c.p[2] - z }, dry = d({}, true); expect(d({}, false)).toBeGreaterThan(dry * 1.08); expect(d({ wetness: () => 1 }, true)).toBeGreaterThan(dry * 1.25) })
  it('reaches 100 km/h in about three seconds and shifts itself', () => { const c = onFlat(); let t100 = 0; run(c, 6, (I, t) => { I.throttle = 1; if (!t100 && c.speed > 27.78) t100 = t }); expect(t100).toBeGreaterThan(2.2); expect(t100).toBeLessThan(4.2); expect(c.gear).toBeGreaterThan(2) })
  it('corners at the grip its tyres and wings allow', () => { const c = onFlat(); c.place(0, 0, 0, 22); let g = 0; run(c, 7, (I, t) => { const err = 22 - c.vz; I.throttle = Math.min(1, Math.max(0, 0.2 + err * 0.4)); I.steer = Math.min(0.32, t * 0.09); g = Math.max(g, Math.abs(c.g[0])) }); expect(g).toBeGreaterThan(1.15); expect(g).toBeLessThan(1.6) })
  it('aquaplanes on deep water sooner on slicks than on rain tyres', () => { const at = (tyre) => { const c = onFlat({ tyre }, { wetness: () => 1, depth: () => 3 }); for (let v = 8; v < 80; v++) { c.place(0, 0, 0, v); c.step(idleInput()); if (c.wheels[0].plane > 0.5) return v } return 80 }, slick = at('slick'), sport = at('sport'), wet = at('wet'); expect(slick).toBeLessThan(sport); expect(sport).toBeLessThan(wet); expect(sport * 3.6).toBeGreaterThan(55); expect(sport * 3.6).toBeLessThan(110) })
  it('wears and heats tyres when they slide', () => { const c = onFlat(); c.assist.tc = false; run(c, 4, (I) => { I.throttle = 1; I.steer = 0.5 }); expect(c.wheels[2].temp).toBeGreaterThan(c.wheels[0].temp + 5); expect(c.wheels[2].wear).toBeGreaterThan(c.wheels[0].wear) })
  it('gives the same result twice', () => { const go = () => { const c = onFlat(); run(c, 5, (I, t) => { I.throttle = 1; I.steer = Math.sin(t) * 0.3 }); return [...c.p, ...c.q] }; expect(go()).toEqual(go()) })
  it('holding the brake from rest selects reverse and backs up cleanly', () => { const c = onFlat(); c.place(0, 0, 0, 0); for (let i = 0; i < 240 * 3; i++) c.step({ ...idleInput(), brake: 1 }); expect(c.gear).toBe(-1); expect(Number.isFinite(c.engine.w)).toBe(true); expect(c.vz).toBeLessThan(-1) })
})
