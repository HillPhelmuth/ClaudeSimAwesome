import { describe, expect, it } from 'vitest'
import { loadWorld, run } from './helpers.js'
import { Hazards, loadAt } from '../src/sim/avalanche.js'
import { Weather } from '../src/sim/weather.js'

describe('avalanches', () => {
  it('only primes on slopes of the right angle with loose snow, never on pistes', () => {
    const w = loadWorld(); let hot = 0; for (let x = -3000; x < 3000; x += 90) for (let z = -2400; z < 2600; z += 90) { const k = loadAt(w, x, z); if (k < 0.45) continue; hot++; const T = w.terrain, e = 5, a = Math.atan(Math.hypot(T.base(x + e, z) - T.base(x - e, z), T.base(x, z + e) - T.base(x, z - e)) / (2 * e)) * 57.3; expect(a).toBeGreaterThan(27); expect(a).toBeLessThan(58); expect(T.mats(x, z).groomed).toBeLessThan(0.7) } expect(hot).toBeGreaterThan(50)
    for (const id of ['backbone', 'longway', 'lantern', 'parkway']) for (const [x, z] of w.head.routes[id].line) expect(loadAt(w, x, z)).toBeLessThan(0.3)
  })
  it('runs downhill, comes to rest, and is the same every time', () => {
    const go = () => { const w = loadWorld(); new Hazards(w); const s = w.hazards.release(-120, -80, 5); let top = 0; while (s.live) { s.step(1 / 60); top = Math.max(top, s.speed) } return { s, w, top } }, a = go(), b = go(); expect(a.top).toBeGreaterThan(14); expect(a.top).toBeLessThan(60); expect(a.s.t).toBeLessThan(91); expect(a.w.terrain.base(-120, -80) - a.w.terrain.base(...a.s.mid)).toBeGreaterThan(60); expect([...a.s.p]).toEqual([...b.s.p]); expect(a.w.tracks.n).toBeGreaterThan(50)
  })
  it('sweeps up a rider who stands still in its path', () => { const w = loadWorld(); new Hazards(w); const s = w.hazards.release(-120, -80, 5), d = s.down, r = w.add({ x: -120 + d[0] * 70, z: -80 + d[1] * 70, yaw: Math.atan2(d[0], d[1]) }); let hit = false; for (let i = 0; i < 25 && !hit; i++) { run(w, r, 1, { brake: 1 }); hit = r.events.some((e) => e.type === 'crash') } expect(hit).toBe(true) })
})
describe('lifts', () => {
  it('carries a rider to the top, two to a chair', () => {
    const w = loadWorld(), l = w.lifts.get('lantern'), a = w.add({ x: 125, z: 2690 }), b = w.add({ x: 123, z: 2692 }); expect(w.lifts.board(a, l)).toBe(true); expect(w.lifts.board(b, l, a)).toBe(true); expect(b.seat.chair).toBe(a.seat.chair); expect(b.seat.slot).not.toBe(a.seat.slot)
    run(w, a, 30, {}); expect(a.mode).toBe('seat'); expect(a.p[1]).toBeGreaterThan(w.terrain.height(a.p[0], a.p[2]) + 2); w.lifts.skip(a); run(w, a, 20, {}); expect(a.mode).toBe('ground'); expect(Math.hypot(a.p[0] - l.to[0], a.p[2] - l.to[1])).toBeLessThan(25)
  })
})
describe('weather', () => {
  it('lays new snow that fills old tracks', () => { const w = loadWorld(), W = new Weather(w, 1); W.kind = 'whiteout'; for (let i = 0; i < 600; i++) { w.time += 1; W.update(1) } expect(w.env.fresh).toBeGreaterThan(0.1); expect(w.freshSince(0)).toBeGreaterThan(0.1); expect(w.freshSince(w.time)).toBe(0) })
  it('looks the same to everyone on the shared clock', () => { const at = (t0, off) => { const w = loadWorld(), W = new Weather(w, 9); w.time = t0; w.offset = off; W.update(0, true); return { ...W.now, h: W.hour } }; expect(at(1000, 0)).toEqual(at(10, 990)) })
})
