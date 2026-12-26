// A replay must show what really happened: same places, same poses, at any speed and in any order.
import { expect, test } from 'vitest'
import { loadWorld } from './helpers.js'
import { Brain, parkHits } from '../src/sim/ai.js'
import { Ghost, N, pack } from '../src/sim/state.js'
import { ENV, Recorder } from '../src/replay/recorder.js'
import { Slide } from '../src/sim/avalanche.js'

test('a replay matches the original run', () => {
  const w = loadWorld(), P = w.head.park, r = w.add({ x: P.x - 4, z: P.z - 20, seed: 4 }), line = []; for (let z = -20; z < 420; z += 8) line.push([parkHits(w, 'jumps')[0].x, P.z + z]); new Brain(r, { line, speed: 12.5, swing: 2, hits: parkHits(w, 'jumps') }, 5)
  const R = new Recorder(40), env = new Float32Array(ENV), truth = []; let air = 0
  // drawn frames never land exactly on physics ticks, so record on an uneven clock
  for (let i = 0; i < 25 * 240; i++) { w.tick(); r.events.length = 0; if (R.due(w.time) && i % 5 !== 3) { R.open(w.time, env); R.put(r, pack(r)) } if (i % 37 === 0) truth.push([w.time, pack(r)]); air += r.mode === 'air' ? 1 : 0 }
  expect(air).toBeGreaterThan(240); const [a, b] = R.span, o = new Float32Array(N); let worst = 0, worstQ = 0, n = 0
  for (const [t, s] of truth.sort(() => 0.5 - Math.random())) { if (t < a || t > b) continue; R.sample(t, 0, o); worst = Math.max(worst, Math.hypot(o[0] - s[0], o[1] - s[1], o[2] - s[2])); const d = Math.abs(o[3] * s[3] + o[4] * s[4] + o[5] * s[5] + o[6] * s[6]); worstQ = Math.max(worstQ, 2 * Math.acos(Math.min(1, d))); n++ }
  expect(n).toBeGreaterThan(100); expect(worst).toBeLessThan(0.08); expect(worstQ).toBeLessThan(0.25); expect(new Ghost().read(o).mode).toMatch(/ground|air|crash|getup|rail/)
})
test('the ring keeps the newest stretch and survives a respawn', () => {
  const w = loadWorld(), r = w.add({ x: 0, z: 1700 }), R = new Recorder(2), e = new Float32Array(ENV), o = new Float32Array(N); for (let i = 0; i < 5 * 240; i++) { w.tick(); if (i === 960) r.spawn(100, 1500, 0, 5); if (R.due(w.time)) { R.open(w.time, e); R.put(r, pack(r)) } }
  const [a, b] = R.span; expect(b - a).toBeGreaterThan(1.8); expect(b - a).toBeLessThan(2.1); for (let t = a; t < b; t += 0.01) { R.sample(t, 0, o); expect(Math.min(Math.hypot(o[0], o[2] - 1700), Math.hypot(o[0] - 100, o[2] - 1500))).toBeLessThan(40) }
})
test('tracks can be rewound, and a slide re-run from its seed lands in the same place', () => {
  const w = loadWorld(); for (let i = 0; i < 500; i++) { w.time = i * 0.1; w.tracks.add(i, 0, i + 1, 0, 0.3, 0.1, 0, 0, w.time) } const k = w.tracks.after(20.05); expect(w.tracks.d[k * 12 + 8]).toBeCloseTo(20.1, 3); expect(w.tracks.after(1e9)).toBe(w.tracks.head)
  const L = w.head.routes.eastspine.line; let at = null; for (const [x, z] of L) { const s = new Slide(w, x, z, 5, 1, true); if (s.n > 60) { at = [x, z]; break } } expect(at).toBeTruthy(); const run = () => { const s = new Slide(w, at[0], at[1], 5, 1, true); for (let i = 0; i < 600; i++) s.step(1 / 60); return [...s.p.slice(0, 60)] }, n = w.tracks.n; expect(run()).toEqual(run()); expect(w.tracks.n).toBe(n)
})
