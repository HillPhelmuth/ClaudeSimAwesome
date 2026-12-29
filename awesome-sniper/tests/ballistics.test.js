import { describe, expect, it } from 'vitest'
import { ICAO, airAt, density, soundSpeed } from '../src/sim/air.js'
import { Bullet, card, stability, trace, zeroAngle } from '../src/sim/ballistics.js'

// Lapua GB528 Scenar, 19.44 g, 830 m/s, sea-level standard air. Radar-derived figures as tabulated in Wikipedia, "External ballistics".
const SCENAR = { mass: 0.01944, d: 0.00859, len: 0.0438, bc: 0.377, v0: 830, twist: 0.254 }
const RADAR = [[300, 711, 0.3918, 0.715], [600, 604, 0.8507, 3.203], [900, 507, 1.3937, 8.146], [1200, 422, 2.0435, 16.571], [1500, 349, 2.8276, 30.035]]

describe('air', () => {
  it('matches the standard atmosphere', () => { expect(density(ICAO)).toBeCloseTo(1.225, 3); expect(soundSpeed(ICAO)).toBeCloseTo(340.3, 0) })
  it('thins with height and heat', () => { const lo = airAt({ tempC: 15 }, 0), hi = airAt({ tempC: 15 }, 1500), hot = airAt({ tempC: 32 }, 0); expect(hi.rho).toBeLessThan(lo.rho * 0.87); expect(hot.rho).toBeLessThan(lo.rho * 0.95); expect(hot.c).toBeGreaterThan(lo.c + 8) })
})
describe('flight against radar measurements', () => {
  const rows = trace(SCENAR, ICAO, { to: 1500, every: 300 })
  for (const [x, v, t, drop] of RADAR) it(`${x} m`, () => {
    const r = rows.find((q) => q.x === x), late = x > 1200
    expect(Math.abs(r.t / t - 1)).toBeLessThan(0.02); expect(Math.abs(-r.y / drop - 1)).toBeLessThan(0.02); expect(Math.abs(r.v / v - 1)).toBeLessThan(late ? 0.05 : 0.025) // speed near Mach 1 is where the G7 shape and this bullet part ways
  })
})
describe('wind and small effects', () => {
  it('drifts by the lag rule: wind times the time lost to drag', () => {
    const w = 4.47, still = trace(SCENAR, ICAO, { to: 900, every: 900 }).at(-1), r = trace(SCENAR, ICAO, { to: 900, every: 900, wind: (p, t, o) => { o[0] = w; o[1] = o[2] = 0; return o } }).at(-1)
    expect(r.z / (w * (still.t - 900 / 830))).toBeCloseTo(1, 1); expect(r.z).toBeGreaterThan(1)
  })
  it('spins to the right by about the measured amount', () => { const r = trace(SCENAR, ICAO, { to: 914.4, every: 914.4, spin: true }).at(-1); expect(stability(SCENAR)).toBeGreaterThan(1.3); expect(r.z).toBeGreaterThan(0.1); expect(r.z).toBeLessThan(0.3) })
  it('turns with the earth: right in the north, higher to the east', () => {
    const base = trace(SCENAR, ICAO, { to: 1000, every: 1000 }).at(-1), n = trace(SCENAR, ICAO, { to: 1000, every: 1000, coriolis: true }).at(-1), e = trace(SCENAR, ICAO, { to: 1000, every: 1000, coriolis: true, az: Math.PI / 2 }).at(-1)
    expect(n.z).toBeGreaterThan(0.05); expect(n.z).toBeLessThan(0.12); expect(e.y).toBeGreaterThan(base.y + 0.05)
  })
  it('jumps up for wind from the right, down for wind from the left', () => { const at = (w) => trace(SCENAR, ICAO, { to: 500, every: 500, spin: true, wind: (p, t, o) => { o[0] = w; o[1] = o[2] = 0; return o } }).at(-1).y; expect(at(-5)).toBeGreaterThan(at(0)); expect(at(5)).toBeLessThan(at(0)) })
})
describe('zero and card', () => {
  it('crosses the line of sight at the zero range', () => { const a = zeroAngle(SCENAR, ICAO, 100, 0.055), r = trace(SCENAR, ICAO, { angle: a, sight: 0.055, to: 100, every: 100 }).at(-1); expect(Math.abs(r.y)).toBeLessThan(0.0005) })
  it('asks for more with distance', () => { const c = card(SCENAR, ICAO, { to: 1000 }); for (let i = 1; i < c.length; i++) { expect(c[i].up).toBeGreaterThan(c[i - 1].up); expect(c[i].wind).toBeGreaterThan(c[i - 1].wind) } expect(c.at(-1).up).toBeGreaterThan(8); expect(c.at(-1).up).toBeLessThan(11) })
  it('gives the same answer at the live step size', () => { const b = new Bullet(SCENAR, [0, 0, 0], [0, 0, -830], ICAO, null, { coriolis: false, spin: false }); while (b.p[2] > -900) b.step(1 / 480); const r = trace(SCENAR, ICAO, { to: 900, every: 900 }).at(-1); expect(Math.abs(b.p[1] - r.y)).toBeLessThan(0.04) })
})
