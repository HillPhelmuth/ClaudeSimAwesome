import { describe, expect, test } from 'vitest'
import { Fight, GLOVE, HEAD, TICK, reachOf } from '../src/sim/fight.js'
import { PUNCHES } from '../src/sim/punches.js'
import { Cpu, LEVELS } from '../src/sim/ai.js'
import { WORK, approach } from '../src/sim/assist.js'

// one fresh punch at a man who just stands there with his hands in their resting place
const throwAt = (name, dist, seed, foe = {}) => {
  const F = new Fight({ seed }), [a, b] = F.f; F.startRound(); a.x = -dist / 2; b.x = dist / 2; for (let i = 0; i < 30; i++) { F.step([{}, foe]); a.x = -dist / 2; b.x = dist / 2; a.vx = b.vx = 0 } F.drain(); F.step([{ punch: name }, foe]); const track = []
  for (let i = 0; i < 100; i++) { F.step([{}, foe]); if (a.act) track.push({ t: a.act.t, stop: !!a.act.stop, p: a.world(a.gloveLocal(a.act.hand)), h: b.world(b.headLocal()) }); const e = F.drain().find((x) => x.type === 'hit' || x.type === 'miss'); if (e) { for (let k = 0; k < 12; k++) { F.step([{}, foe]); if (a.act) track.push({ t: a.act.t, stop: !!a.act.stop, p: a.world(a.gloveLocal(a.act.hand)), h: b.world(b.headLocal()) }) } return { e, track } } } return { e: null, track }
}
const rate = (name, dist, foe) => { let n = 0; for (let s = 1; s <= 30; s++) if (throwAt(name, dist, s, foe).e?.quality === 'clean') n++; return n / 30 }

describe('punches go where they are aimed', () => {
  test.each(['jab', 'cross', 'leadHook', 'rearHook', 'leadUpper', 'rearUpper', 'jabBody', 'crossBody'])('a fresh %s at an open, still target usually lands clean', (n) => expect(rate(n, 1)).toBeGreaterThan(0.5))
  test('no fresh punch at the head sails over or past it', () => { for (const n of ['jab', 'cross', 'leadHook', 'rearHook', 'leadUpper', 'rearUpper']) for (let s = 1; s <= 15; s++) { const { e, track } = throwAt(n, 1, s); expect(e.type, n).toBe('hit'); for (const { p, h } of track) expect(p[1] - h[1], n).toBeLessThan(HEAD) } })
  test('a raised guard, not chance, is what stops them', () => expect(rate('cross', 1, { guard: true })).toBeLessThan(0.15))
  test('slipping at the right moment makes a cross miss or graze', () => { let clean = 0; for (let s = 1; s <= 20; s++) { const F = new Fight({ seed: s }), [a, b] = F.f; F.startRound(); a.x = -0.5; b.x = 0.5; F.step([{ punch: 'cross' }]); for (let i = 0; i < 70; i++) { F.step([{}, { slip: i > 6 ? 1 : 0 }]); if (F.drain().some((e) => e.quality === 'clean')) clean++ } } expect(clean).toBeLessThan(8) })
})

describe('reach', () => {
  test.each(['jab', 'leadHook', 'leadUpper'])('%s: the range shown is the range that works', (n) => {
    const r = reachOf(new Fight().f[0], PUNCHES[n]), hits = (d) => { let k = 0; for (let s = 1; s <= 12; s++) if (throwAt(n, d, s).e?.type === 'hit') k++; return k }; expect(hits(r - 0.05)).toBeGreaterThan(9); expect(hits(r + 0.55)).toBe(0) })
  test('from just outside he steps in with it; from further away he is told why it missed', () => { const r = reachOf(new Fight().f[0], PUNCHES.cross); expect(throwAt('cross', r + 0.12, 3).e.type).toBe('hit'); const { e } = throwAt('cross', r + 0.6, 3); expect([e.type, e.why]).toEqual(['miss', 'short']) })
})

describe('contact', () => {
  test('the glove stops at the face instead of passing through it', () => { for (const n of ['jab', 'cross', 'leadHook', 'rearUpper']) for (let s = 1; s <= 10; s++) { const { e, track } = throwAt(n, 1, s); if (e.quality !== 'clean') continue; const q = track.filter((x) => x.stop); expect(q.length).toBeGreaterThan(3); for (const { p, h } of q.slice(0, 6)) expect(Math.hypot(p[0] - h[0], p[1] - h[1], p[2] - h[2]), n).toBeGreaterThan((GLOVE + HEAD) * 0.55) } })
})

describe('a beginner in first person', () => {
  // walks forward, throws anything at a steady pace, never defends
  const play = (level, gap) => { let landed = 0, thrown = 0, won = 0; for (let n = 0; n < 16; n++) { const L = LEVELS[level], F = new Fight({ seed: 50 + n, roundTime: 60, attrs: [{}, { ...L.attr, style: 'slick' }] }), c = new Cpu(L, n), P = ['jab', 'cross', 'leadHook', 'rearHook', 'leadUpper', 'rearUpper']; F.startRound(); let wait = 1; while (F.phase === 'fight') { const u = { mz: approach(1, F.dist()), punch: null }; if ((wait -= TICK) < 0 && F.dist() < 1.9) { u.punch = P[Math.floor(F.t * 97) % 6]; wait = gap } F.step([u, c.think(F, 1, TICK)]); F.drain() } landed += F.f[0].stats.landed; thrown += F.f[0].stats.thrown; if (F.f[0].round.force > F.f[1].round.force) won++ } return { acc: landed / thrown, won: won / 16 } }
  test('lands a fair share against the easiest opponent, and can win rounds', () => { const r = play('contender', 0.95); expect(r.acc).toBeGreaterThan(0.33); expect(r.acc).toBeLessThan(0.65); expect(r.won).toBeGreaterThan(0.5) })
  test('gets no such gift from the hardest one', () => expect(play('legend', 0.95).won).toBeLessThan(0.3))
  test('holding forward stops at working range, and ducking still goes all the way in', () => { expect(approach(1, WORK - 0.01)).toBe(0); expect(approach(1, 1.4)).toBe(1); expect(approach(-1, 0.8)).toBe(-1); expect(approach(1, 0.8, true)).toBe(1) })
})
