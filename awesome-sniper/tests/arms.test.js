import { describe, expect, it } from 'vitest'
import { ICAO } from '../src/sim/air.js'
import { card, stability } from '../src/sim/ballistics.js'
import { RIFLES, SCOPES, MIL, MOA } from '../src/sim/arms.js'
import { strike } from '../src/sim/pierce.js'
import { Wind } from '../src/sim/wind.js'

const half = () => 0.5
describe('rifles', () => {
  for (const r of Object.values(RIFLES)) for (const l of Object.values(r.loads)) it(`${r.name}, ${l.name}: stable, sensible card`, () => {
    expect(stability(l)).toBeGreaterThan(1.25); expect(l.quiet).toBe(l.v0 < 335); const c = card(l, ICAO, { zero: r.zero, sight: r.sight, to: l.quiet ? 300 : 800 }); expect(c.length).toBeGreaterThan(3); expect(c.every((q) => Number.isFinite(q.up) && q.t > 0)).toBe(true)
  })
  it('clicks are exact', () => { expect(SCOPES.mil.click * 10).toBeCloseTo(MIL, 12); expect(SCOPES.moa.click * 4).toBeCloseTo(MOA, 12) })
})
describe('penetration', () => {
  const ap = RIFLES.warden.loads.ap, ball = RIFLES.kestrel.loads.match, sub = RIFLES.hush.loads.sub
  it('armour piercing defeats plate that stops match', () => { expect(strike(ap, 700, 'armour', 0.01, 1, half).out).toBe('through'); expect(strike(ball, 700, 'armour', 0.01, 1, half).out).toBe('stop') })
  it('a car door slows a match bullet, a wall stops it', () => { const d = strike(ball, 650, 'sheet', 0.0016, 0.95, half); expect(d.out).toBe('through'); expect(d.speed).toBeLessThan(640); expect(strike(ball, 650, 'stone', 0.4, 1, half).out).toBe('stop') })
  it('a vest stops subsonic, not a rifle bullet at 300 m', () => { expect(strike(sub, 300, 'vest', 0.008, 1, half).out).toBe('stop'); expect(strike(ball, 640, 'vest', 0.006, 1, half).out).toBe('through') })
  it('skips off stone at a shallow angle only', () => { expect(strike(ball, 600, 'stone', 0.4, 0.08, half).out).toBe('bounce'); expect(strike(ball, 600, 'stone', 0.4, 0.7, half).out).toBe('stop') })
})
describe('wind', () => {
  const T = { size: 4096, height: (x) => 260 * Math.exp(-(((x) / 420) ** 2)), canopy: (x, z) => (z > 1000 ? 1 : 0) }, w = new Wind(T, { speed: 6, from: 270, gust: 0 }), at = (x, z, h = 2) => Math.hypot(...w.at([x, T.height(x) + h, z], 0))
  it('blows from where it is said to', () => { const v = w.at([-1500, 10, 0], 0); expect(v[0]).toBeGreaterThan(3); expect(Math.abs(v[2])).toBeLessThan(1) })
  it('is strongest on the ridge and slack behind it', () => { expect(at(0, 0)).toBeGreaterThan(at(-1500, 0) * 1.1); expect(at(420, 0)).toBeLessThan(at(-1500, 0) * 0.75) })
  it('drops near the ground and among trees', () => { expect(at(-1500, 0, 0.3)).toBeLessThan(at(-1500, 0, 10) * 0.7); expect(at(-1500, 1500)).toBeLessThan(at(-1500, 0) * 0.6) })
  it('gusts travel', () => { const g = new Wind(T, { speed: 5, gust: 0.5 }), s = [0, 4, 9, 15, 22].map((t) => Math.hypot(...g.at([-1500, 10, 0], t))); expect(Math.max(...s) - Math.min(...s)).toBeGreaterThan(0.4) })
})
