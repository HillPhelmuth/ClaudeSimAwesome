import { describe, expect, it } from 'vitest'
import { HEART, Target } from '../src/sim/targets.js'
// lane runs north; the target is 100 m away
const make = (kind) => new Target({ d: 300, yaw: -Math.PI / 2, kind, part: 'p', c: [0, 2, -300] }), at = (q, x, y) => q.ray([x, 2 + y, 0], [0, 0, -1], 400), run = (q, s) => { for (let i = 0; i < s * 60; i++) q.update(1 / 60) }
describe('range targets', () => {
  it('steel is shaped like a man', () => { const q = make('still'); expect(at(q, 0, 0).t).toBeCloseTo(300, 6); expect(at(q, 0, 0.45)).not.toBeNull(); expect(at(q, 0.2, 0.45)).toBeNull(); expect(at(q, 0.2, 0)).not.toBeNull(); expect(at(q, 0, -HEART + 0.2)).toBeNull(); expect(at(q, 0.09, -HEART + 0.3)).not.toBeNull() })
  it('right of the bull is right for the shooter, and paper keeps its marks', () => { const q = make('paper'), h = at(q, 0.1, -0.05); expect(h.x).toBeCloseTo(0.1, 6); expect(h.y).toBeCloseTo(-0.05, 6); q.strike(h); expect(q.holes).toHaveLength(1); expect(q.down).toBe(false); q.paste(); expect(q.holes[0].old).toBe(true) })
  it('a hit man falls, cannot be hit, and gets up', () => { const q = make('still'); q.strike(at(q, 0, 0)); run(q, 1); expect(q.down).toBe(true); expect(at(q, 0, 0)).toBeNull(); run(q, 4); expect(at(q, 0, 0)).not.toBeNull() })
  it('walkers walk both ways at the speed that is taught', () => { const q = make('walk'); let lo = 0, hi = 0, top = 0; for (let i = 0; i < 1800; i++) { q.update(1 / 60); lo = Math.min(lo, q.c[0]); hi = Math.max(hi, q.c[0]); top = Math.max(top, Math.abs(q.v)) } expect(lo).toBeCloseTo(-5, 1); expect(hi).toBeCloseTo(5, 1); expect(top).toBeCloseTo(1.4, 3) })
  it('pop-up men come and go', () => { const q = make('pop'); let n = 0, was = q.down; for (let i = 0; i < 3600; i++) { q.update(1 / 60); if (q.down !== was) { was = q.down; n++ } } expect(n).toBeGreaterThan(8) })
})
