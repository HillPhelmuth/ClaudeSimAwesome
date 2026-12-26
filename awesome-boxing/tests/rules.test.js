import { describe, expect, test } from 'vitest'
import { Fight } from '../src/sim/fight.js'
import { bout, onePunch } from './helpers.js'

const outcomes = (from, n, o) => { const q = {}; let thrown = 0, landed = 0; const swell = []; for (let s = from; s < from + n; s++) { let seen = false; const { f, events } = bout(s, { ...o, onStep: (x) => { if (x.phase === 'rest' && !seen) { seen = true; for (const b of x.f) swell.push(Math.max(b.swell.L, b.swell.R)) } } }); for (const e of events) if (e.type === 'hit') q[e.quality] = (q[e.quality] ?? 0) + 1; else if (e.type === 'miss') q.miss = (q.miss ?? 0) + 1; for (const b of f.f) { thrown += b.stats.thrown; landed += b.stats.landed } } return { q, thrown, landed, swell: swell.sort((a, b) => a - b) } }

describe('contact', () => {
  test('clean, glancing, partial, blocked and missed punches all happen, and about a third land', () => { const { q, thrown, landed } = outcomes(1, 10); for (const k of ['clean', 'glancing', 'partial', 'blocked', 'miss']) expect(q[k] / thrown, k).toBeGreaterThan(0.03); expect(landed / thrown).toBeGreaterThan(0.24); expect(landed / thrown).toBeLessThan(0.45); expect(landed).toBe(q.clean) })
  test('a cross thrown chest to chest is smothered', () => { let clean = 0; for (let s = 1; s <= 20; s++) if (onePunch('cross', { seed: s, dist: 0.7, mz: 1 })?.quality === 'clean') clean++; expect(clean).toBeLessThan(3) })
  test('boxers never stand inside each other', () => { let min = 9; bout(5, { onStep: (f) => { if (f.phase === 'fight' && !(f.f[0].clinch > 0)) min = Math.min(min, f.dist()) } }); expect(min).toBeGreaterThan(0.55) })
  test('missing with a power punch leaves an opening', () => { const f = new Fight({ seed: 1 }); f.startRound(); f.f[1].x = 1.6; f.step([{ punch: 'cross' }]); let open = 0; for (let i = 0; i < 120; i++) { f.step(); open = Math.max(open, f.f[0].open) } expect(open).toBeGreaterThan(0.2) })
})

describe('stamina', () => {
  const pace = (gap) => { const f = new Fight({ seed: 3 }), a = f.f[0], names = ['jab', 'cross', 'leadHook', 'rearHook']; f.startRound(); let k = 0, next = 0, speed = []; while (f.t < 32) { const go = f.t >= next; if (go) next += gap; f.step([{ punch: go ? names[k++ % 4] : null }, { guard: true }]); f.f[1].stamina = 1; for (const e of f.drain()) if (e.type === 'throw' && !e.by) speed.push(e.speed) } return { left: a.stamina, slow: speed.at(-1) / speed[0] } }
  test('eighty punches a minute empties the tank within half a minute', () => { const p = pace(0.75); expect(p.left).toBeLessThan(0.3); expect(p.slow).toBeLessThan(0.85) })
  test('a sensible pace can be kept up', () => expect(pace(1.6).left).toBeGreaterThan(0.75))
})

describe('damage pace', () => {
  test('one round never closes an eye, and a hard fight leaves marks', () => { const { swell } = outcomes(40, 12); expect(swell[Math.floor(swell.length / 2)]).toBeLessThan(0.12); expect(swell.at(-1)).toBeLessThan(0.4) })
  test('repeated hard shots to one eye can still shut it, and only that one', () => { const f = new Fight({ seed: 2 }); f.startRound(); f.f[1].attr.chin = 9; for (let i = 0; i < 40; i++) f.resolve(f.f[0], f.f[1], { by: 0, to: 1, name: 'cross', kind: 'straight', hand: 'R', target: 'head', point: [0, 1.6, 0], dir: [1, 0, 0], speed: 9, square: 0.9, force: 2200, off: [0.03, 0.02, 0.1], lp: [0, 1.2, 0.2] }); expect(f.f[1].swell.L).toBeGreaterThan(0.7); expect(f.f[1].swell.R).toBe(0) })
})
