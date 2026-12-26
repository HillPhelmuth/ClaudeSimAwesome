import { describe, expect, test } from 'vitest'
import { Fight } from '../src/sim/fight.js'
import { bout, meanForce, onePunch } from './helpers.js'

const started = (o) => { const f = new Fight({ seed: 3, ...o }); f.startRound(); f.drain(); return f }
const blow = (o = {}) => ({ by: 0, to: 1, name: 'cross', kind: 'straight', hand: 'R', target: 'head', point: [0, 1.6, 0], dir: [1, 0, 0], speed: 9, square: 0.9, force: 1500, counter: false, off: [0.03, 0.02, 0.1], lp: [0, 1.2, 0.2], ...o })

describe('punch force', () => {
  test('faster hands hit harder', () => expect(meanForce('cross', { speed: 1.15 })).toBeGreaterThan(meanForce('cross', { speed: 0.85 }) * 1.1))
  test('planted feet hit harder than backing up', () => expect(meanForce('cross', { mz: 0.3, dist: 1.15 })).toBeGreaterThan(meanForce('cross', { mz: -1, dist: 1.05 }) * 1.05))
  test('tired boxers hit softer', () => expect(meanForce('cross', { stamina: 0.15 })).toBeLessThan(meanForce('cross') * 0.85))
  test('the cross outweighs the jab', () => expect(meanForce('cross')).toBeGreaterThan(meanForce('jab') * 1.2))
  test('a raised guard catches straight punches', () => { let n = 0; for (let s = 1; s <= 60; s++) if (onePunch('cross', { seed: s, guard: true })?.blocked) n++; expect(n).toBeGreaterThan(42) })
  test('punches out of range miss', () => expect(onePunch('leadHook', { dist: 1.8 })).toBeNull())
})

describe('damage', () => {
  test('only worsens during a round', () => {
    let last = null, round = 0
    bout(11, { onStep: (f) => { const now = f.f.flatMap((b) => [...Object.values(b.dmg), b.swell.L, b.swell.R, ...Object.values(b.cut)]); if (last && f.round === round) now.forEach((v, i) => { if (v < last[i]) throw new Error(`damage ${i} healed mid-round`) }); last = now; round = f.round } })
  })
  test.each([['enswell', (b) => b.swell.L], ['vaseline', (b) => b.cut.L], ['ice', (b) => b.daze]])('%s reduces what it treats', (tool, read) => {
    const make = () => { const f = started(), b = f.f[1]; b.swell.L = 0.7; b.cut.L = 0.6; b.daze = 0.5; b.trauma = 0.4; b.stamina = 0.3; return f }, a = make(), b = make()
    a.corner(1, {}); b.corner(1, { [tool]: 25 }); expect(read(b.f[1])).toBeLessThan(read(a.f[1]) * 0.75)
  })
  test('water restores more stamina than rest alone', () => { const a = started(), b = started(); a.f[1].stamina = b.f[1].stamina = 0.2; a.corner(1, {}); b.corner(1, { water: 25 }); expect(b.f[1].stamina).toBeGreaterThan(a.f[1].stamina + 0.15) })
  test('sealed cuts reopen less often', () => { const cuts = (sealed) => { let n = 0; for (let s = 0; s < 400; s++) { const f = started({ seed: s }); f.f[1].sealed.L = f.f[1].sealed.R = sealed; f.resolve(f.f[0], f.f[1], blow({ square: 0.3, off: [0.05, 0.03, 0.1] })); if (f.drain().some((e) => e.type === 'cut')) n++ } return n }; expect(cuts(1)).toBeLessThan(cuts(0) * 0.6) })
})

describe('fatigue', () => {
  test('throwing costs stamina and hands drop when tired', () => {
    const f = started(), b = f.f[0]; for (let i = 0; i < 1200; i++) f.step([{ punch: i % 20 === 0 ? 'cross' : null }, {}]); expect(b.stamina).toBeLessThan(0.7)
    const fresh = started().f[0].gloveLocal('R')[1], t = started().f[0]; t.stamina = 0.1; expect(t.gloveLocal('R')[1]).toBeLessThan(fresh - 0.1)
  })
  test('body shots drain the lungs', () => { const f = started(); const w = f.f[1].wind; f.resolve(f.f[0], f.f[1], blow({ target: 'body', kind: 'hook', force: 2200 })); expect(f.f[1].wind).toBeLessThan(w) })
})

describe('knockdowns and scoring', () => {
  const floor = (f, who, rise) => { f.knockdown(f.f[1 - who], f.f[who], { shock: 5 }, false); f.rise = rise }
  const run = (f, secs) => { for (let i = 0; i < secs * 120 && f.phase === 'down'; i++) f.step([{}, {}]) }
  test('a boxer who beats the count fights on after at least eight', () => { const f = started(); floor(f, 1, 4); f.f[1].trauma = 0.3; run(f, 15); const n = f.drain().filter((e) => e.type === 'count').length; expect(f.phase).toBe('fight'); expect(n).toBe(8) })
  test('ten counts is a knockout', () => { const f = started(); floor(f, 1, 99); run(f, 15); expect(f.result).toMatchObject({ winner: 0, method: 'KO' }) })
  test('three knockdowns in a round stop it', () => { const f = started(); for (let i = 0; i < 3; i++) { floor(f, 1, 3); f.f[1].trauma = 0.2; run(f, 15) } expect(f.result).toMatchObject({ winner: 0, method: 'TKO' }) })
  test('a knockdown makes the round 10-8', () => { const f = started({ roundTime: 5 }); f.f[0].round.force = 9000; f.f[0].round.landed = 9; floor(f, 1, 3); f.f[1].trauma = 0.2; run(f, 15); while (f.phase === 'fight') f.step([{}, {}]); for (const c of f.cards) expect(c[0]).toEqual([10, 8]) })
  test('each round has a 10 for someone and totals add up', () => { const { f } = bout(21, { rounds: 3, roundTime: 45 }); for (const c of f.cards) for (const r of c) expect(Math.max(...r)).toBe(10); f.total().forEach((t, j) => expect(t[0]).toBe(f.cards[j].reduce((s, r) => s + r[0], 0))) })
})

test('the same seed gives the same fight; another seed does not', () => {
  const key = (s) => { const { f, events } = bout(s, { rounds: 3 }); return JSON.stringify([f.result, events.length, f.f.map((b) => [b.x, b.trauma, b.stats])]) }
  expect(key(5)).toBe(key(5)); expect(key(5)).not.toBe(key(6))
})
