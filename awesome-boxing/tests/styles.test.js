import { describe, expect, test } from 'vitest'
import { Fight, TICK } from '../src/sim/fight.js'
import { Cpu, LEVELS } from '../src/sim/ai.js'
import { bout } from './helpers.js'

describe('levels, lengths and styles', () => {
  test.each([['contender', 3, 60], ['champion', 8, 120], ['legend', 12, 180]])('%s over %i rounds of %i s finishes', (level, rounds, roundTime) => { for (let s = 1; s <= 3; s++) expect(bout(s, { level, rounds, roundTime }).f.phase).toBe('over') })
  const base = LEVELS.champion, S = { pressure: { ...base, rate: 1.1, defend: 0.82, counter: 0.2, inside: 0.75, attr: { ...base.attr, style: 'high' } }, defensive: { ...base, rate: 0.72, defend: 1, counter: 0.3, inside: 0.1, attr: { ...base.attr, style: 'slick' } }, counter: { ...base, rate: 0.68, defend: 0.92, counter: 0.85, inside: 0.2, attr: { ...base.attr, style: 'slick' } } }
  test.each([['pressure', 'counter'], ['pressure', 'defensive'], ['counter', 'defensive']])('%s and %s can both win', (p, q) => {
    const w = [0, 0]; for (let s = 0; s < 24; s++) { const sw = s % 2, n = sw ? [q, p] : [p, q], f = new Fight({ seed: s + 1, attrs: n.map((x) => S[x].attr) }), c = n.map((x, i) => new Cpu(S[x], s * 2 + i)); f.startRound(); while (f.phase !== 'over') { if (f.phase === 'rest') { for (const i of [0, 1]) f.corner(i, c[i].corner(f.f[i])); f.nextRound() } f.step([c[0].think(f, 0, TICK), c[1].think(f, 1, TICK)]); f.drain() } if (f.result.winner >= 0) w[f.result.winner ^ sw]++ }
    expect(Math.min(...w)).toBeGreaterThanOrEqual(4)
  }, 60000)
})
