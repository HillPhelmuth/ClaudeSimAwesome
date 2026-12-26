// The replay must show what happened: same places, same damage, same weather.
import { expect, test } from 'vitest'
import { Recorder } from '../src/replay/recorder.js'
import { Race } from '../src/sim/race.js'
import { idleInput } from '../src/sim/car.js'
import { Driver } from '../src/sim/driver.js'
import { Solids } from '../src/world/solids.js'
import { load, spec } from './helpers.js'

const T = load('laguna'), solids = new Solids(T)

const run = (secs, input, extra = {}) => {
  const R = new Race({ track: T, solids, entries: [{ spec: spec(), name: 'You', player: true }], mode: 'free', weather: extra.weather ?? {} }), rec = new Recorder(); rec.begin(R, 60); const truth = []
  for (let i = 0; i < secs * 240; i++) { R.step(input(R.time, R)); rec.take(0, 0); if (i % 7 === 0) { const c = R.cars[0]; truth.push({ t: R.time, p: [...c.p], q: [...c.q], v: [...c.v], rpm: c.rpm, spin: c.wheels[2].spin, y: c.wheels[0].y, thr: c.engine.throttle }) } }
  return { R, rec, truth }
}
const weave = (t) => ({ ...idleInput(), throttle: t % 9 < 6 ? 1 : 0, brake: t % 9 > 7 ? 1 : 0, steer: Math.sin(t * 1.4) * 0.12 })

const worst = ({ rec, truth }) => { const [a, b] = rec.span, o = { p: 0, turn: 0, spin: 0 }; for (const x of truth) { if (x.t < a || x.t > b) continue; const s = rec.pose(0, x.t); o.p = Math.max(o.p, Math.hypot(s.p[0] - x.p[0], s.p[1] - x.p[1], s.p[2] - x.p[2])); o.turn = Math.max(o.turn, 2 * Math.acos(Math.min(1, Math.abs(s.q.reduce((n, v, i) => n + v * x.q[i], 0))))); o.spin = Math.max(o.spin, Math.abs(Math.sin((s.wheels[2].spin - x.spin) / 2)) * 2) } return o }

test('a clean lap is replayed within a millimetre or two, between frames too', () => {
  const o = worst(run(40, (t, R) => { const c = R.cars[0]; if (!c.driver) { c.driver = new Driver(c, { pace: 1 }); c.driver.go = true; c.auto = true } return idleInput() })); expect(o.p).toBeLessThan(0.003); expect(o.turn).toBeLessThan(0.002); expect(o.spin).toBeLessThan(0.05)
})
test('even in a crash the replay is never more than one frame out', () => {
  const o = worst(run(24, weave)); expect(o.p).toBeLessThan(0.05); expect(o.turn).toBeLessThan(0.06)
})
test('jumping back and forth gives the same picture every time', () => {
  const { rec } = run(10, weave), look = (t) => { const s = rec.pose(0, t); return JSON.stringify([s.p, s.q, s.rpm, s.gear, s.wheels.map((w) => [w.y, w.spin])]) }, first = [2, 5.43, 8.1].map(look); rec.pose(0, 9.9); expect([2, 5.43, 8.1].map(look)).toEqual(first)
})
test('damage appears at the moment it happened and is gone again before it', () => {
  let hit = 0; const { rec } = run(8, (t, R) => { if (!hit && t > 4) { hit = t; const c = R.cars[0]; c.damage.hit([0, 0.2, 2], [0, 0, -9000 * 1.4], 9, 0, 'wall') } return weave(t) })
  expect(rec.pose(0, hit - 0.3).damage.dents.length).toBe(0); expect(rec.pose(0, hit + 0.1).damage.dents.length).toBeGreaterThan(0); expect(rec.pose(0, 1).damage.dents.length).toBe(0)
})
test('an old reel is overwritten, not grown', () => {
  const { rec } = run(75, () => idleInput()), [a, b] = rec.span; expect(b - a).toBeGreaterThan(55); expect(b - a).toBeLessThan(61); expect(rec.size).toBeLessThan(3e6)
})
test('the wet road comes back as it was', () => {
  const { R, rec } = run(20, () => idleInput(), { weather: { kind: 'storm' } }), n = R.track.n, out = new Uint8Array(n * 56 * 4), now = new Uint8Array(n * 56 * 4); expect(rec.paint(out, 0, n - 1, rec.span[1])).toBe(true); R.water.paint(now, 0, n - 1); let e = 0; for (let i = 0; i < now.length; i += 4) e += Math.abs(now[i + 1] - out[i + 1]); expect(e / (n * 56)).toBeLessThan(12)
})
