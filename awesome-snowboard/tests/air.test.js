import { describe, expect, it } from 'vitest'
import { lab, loadWorld, run } from './helpers.js'
import { N, pack } from '../src/sim/state.js'
import { scoreAir } from '../src/sim/tricks.js'
import { Brain, parkHits } from '../src/sim/ai.js'

const start = (kind, grade, o = {}) => { const w = lab(kind, grade), r = w.add({ x: 0, z: 0, yaw: 0, assist: 0.7, ...o }); return [w, r] }
describe('keys held through a jump', () => {
  it('lands as cleanly with the point key held from the run-up as without it', () => {
    const go = (point) => { const w = lab('groomed', 0.25), r = w.add({ x: 0, z: 0, yaw: 0, seed: 2 }); r.spawn(0, 0, 0, 9); let c = null; run(w, r, 3, (t) => { for (const e of r.events) if (e.type === 'land' && c === null) c = e.clean; r.events.length = 0; return { point, crouch: t < 0.4 ? 1 : 0 } }); return c }
    const a = go(0), b = go(1); expect(a).toBeGreaterThan(0.85); expect(Math.abs(a - b)).toBeLessThan(0.08)
  })
})
describe('pop', () => {
  const pop = (hold) => { const [w, r] = start('groomed', 0.15); r.spawn(0, 0, 0, 10); let base = 0, top = 0; run(w, r, hold, { crouch: 1 }); for (let i = 0; i < 240; i++) { run(w, r, 1 / 240, { crouch: 0 }); if (r.mode === 'air') { base ||= 1; top = Math.max(top, r.p[1] - w.terrain.height(r.p[0], r.p[2])) } } return top }
  it('rewards timing over tapping or holding forever', () => { const tap = pop(0.06), good = pop(0.36), long = pop(1.4); expect(good).toBeGreaterThan(0.35); expect(good).toBeLessThan(1.4); expect(good).toBeGreaterThan(tap * 1.5); expect(good).toBeGreaterThan(long) })
})
describe('landings', () => {
  const drop = (h, o = {}) => { const [w, r] = start(o.kind ?? 'groomed', 0.55); r.spawn(0, 0, 0, 13); r.takeoff({ ...r.input }, false); r.c[1] += h; r.p[1] += h; r.spinR = 0; const s = o.yaw ?? 0; let out; const c = Math.cos(s / 2), k = Math.sin(s / 2), [a, b, d, e] = r.q; r.q = [a * c - d * k, b * c + e * k, d * c + a * k, e * c - b * k]; for (let i = 0; i < 900 && !out; i++) { run(w, r, 1 / 240, { crouch: o.ready ? 1 : 0 }); if (o.assist !== undefined) r.assist = o.assist; out = r.events.find((e2) => e2.type === 'land') } return { ...out, mode: r.mode } }
  it('grades a square landing above a sideways one', () => { const a = drop(2.5, { ready: 1 }), b = drop(2.5, { ready: 1, yaw: 1.35, assist: 0 }); expect(a.clean).toBeGreaterThan(0.8); expect(a.mode).toBe('ground'); expect(b.clean).toBeLessThan(a.clean - 0.25) })
  it('forgives compressed legs and deep snow', () => { const stiff = drop(9), ready = drop(9, { ready: 1 }), deep = drop(9, { ready: 1, kind: 'powder' }); expect(ready.clean).toBeGreaterThan(stiff.clean); expect(deep.clean).toBeGreaterThanOrEqual(ready.clean) })
})
describe('rough landings', () => {
  // the same small jump, landed with the board turned by `yaw`, and what the next two seconds are like
  const after = (yaw, kind = 'groomed') => { const w = lab(kind, 0.3), r = w.add({ x: 0, z: 0, yaw: 0, assist: 0.7, seed: 4 }); r.spawn(0, 0, 0, 12); r.takeoff({ ...r.input }, false); r.c[1] += 1.5; r.p[1] += 1.5; const c = Math.cos(yaw / 2), k = Math.sin(yaw / 2), [a, b, d, e] = r.q; r.q = [a * c - d * k, b * c + e * k, d * c + a * k, e * c - b * k]; let v0 = 0, land = null, t = 0; const o = { bal: 0, settled: 0, swings: 0, hand: 0 }; let side = 0; for (let i = 0; i < 900 && t < 2.4; i++) { const pre = r.speed; w.tick(); for (const x of r.events) if (x.type === 'land' && !land) { land = x; v0 = pre } r.events.length = 0; if (!land) continue; t += 1 / 240; const B = Math.hypot(...r.bal); o.bal = Math.max(o.bal, B); if (B > 0.15) o.settled = t; if (Math.abs(r.bal[0]) > 0.08 && Math.sign(r.bal[0]) !== side) { side = Math.sign(r.bal[0]); o.swings++ } if (r.handT > 0) o.hand += 1 / 240; if (t < 0.6) o.kept = r.speed / v0 } return { ...o, clean: land.clean, mode: r.mode } }
  it('cost speed, balance and time, and a clean one costs none of them', () => { const good = after(0), bad = after(0.85); expect(good.clean).toBeGreaterThan(0.8); expect(good.kept).toBeGreaterThan(0.95); expect(good.settled).toBeLessThan(0.4); expect(bad.clean).toBeLessThan(0.5); expect(bad.kept).toBeLessThan(0.82); expect(bad.bal).toBeGreaterThan(0.6); expect(bad.settled).toBeGreaterThan(1.1); expect(bad.swings).toBeGreaterThanOrEqual(3); expect(bad.hand).toBeGreaterThan(0.2) })
  it('can be ridden out', () => { for (const y of [0.5, -0.5, 0.85, -0.85]) expect(after(y).mode).toBe('ground') })
})
describe('trick names', () => {
  const air = (o) => ({ time: 1.4, dist: 17, height: 2, spin: 0, flip: 0, dir: 1, grabs: {}, ...o }), name = (o) => scoreAir(air(o), 0.9, {}).name
  it('never calls a park jump a cliff', () => {
    const w = loadWorld(), P = w.head.park, hits = parkHits(w, 'jumps'), x = hits[0].x, line = []; for (let z = -8; z < 640; z += 8) line.push([x, P.z + z]); const r = w.add({ x, z: P.z - 8, yaw: 0 }); new Brain(r, { line, speed: 12, swing: 0, hits }, 5); const got = []; for (let i = 0; i < 240 * 90 && !r.brain.done; i++) { w.tick(); for (const e of r.events) if (e.type === 'trick' && !e.rail) got.push(e); r.events.length = 0 }
    const kick = got.filter((e) => /kicker/.test(e.from ?? '')); expect(kick.length).toBeGreaterThanOrEqual(3); for (const e of got) expect(e.name).not.toMatch(/Cliff/); for (const j of w.features.jumps) expect(w.launch(j.x, j.z + j.ramp - 0.2)?.kind).toBe('kicker')
  })
  it('names what you left the snow from', () => { expect(name({ from: { kind: 'kicker', name: 'Medium kicker' }, cliff: 9 })).toBe('Big air'); expect(name({ time: 1, from: { kind: 'kicker' } })).toBe('Straight air'); expect(name({ from: null, cliff: 6 })).toBe('Cliff drop'); expect(name({ from: null, cliff: 0 })).toBe('Big air'); expect(name({ from: { kind: 'pipe' } })).toBe('Pipe air'); expect(name({ from: { kind: 'ridge' }, cliff: 5 })).toBe('Ridge drop') })
  it('finds real cliffs on the mountain and none in the park', () => { const w = loadWorld(), P = w.head.park; let top = 0; for (const [x, z] of w.head.routes.eastspine.line) for (const s of [-60, -30, 30, 60]) top = Math.max(top, w.cliff(x + s, z, x + s, z + 25)); expect(top).toBeGreaterThan(8); for (let z = 20; z < 600; z += 20) expect(w.cliff(P.x - 45, P.z + z, P.x - 45, P.z + z + 25)).toBeLessThan(3.5) })
})
describe('determinism', () => {
  it('gives the same run for the same seed and inputs', () => {
    const go = () => { const w = loadWorld(), L = w.head.routes.backbone.line, r = w.add({ x: L[60][0], z: L[60][1], yaw: Math.atan2(L[62][0] - L[60][0], L[62][1] - L[60][1]) }); run(w, r, 14, (t) => ({ edge: Math.sin(t * 1.7) * 0.8, bx: Math.sin(t * 0.9) * 0.4, by: 0, point: t < 1 ? 1 : 0, crouch: t % 3 > 2.6 ? 1 : 0, brake: 0 })); return [...pack(r, new Float32Array(N))] }
    expect(go()).toEqual(go())
  })
})
