import { expect, test } from 'vitest'
import { atan2, cos, sin } from '../src/sim/num.js'
import { battle } from './battle.js'
import { run } from './helpers.js'

test('the home-made curves are close to the real ones', () => {
  for (let a = -10; a < 10; a += 0.037) { expect(Math.abs(sin(a) - Math.sin(a))).toBeLessThan(0.0015); expect(Math.abs(cos(a) - Math.cos(a))).toBeLessThan(0.0015) }
  for (let a = -3.1; a < 3.1; a += 0.041) expect(Math.abs(atan2(Math.sin(a), Math.cos(a)) - a)).toBeLessThan(0.006)
})

test.each([['foundry', 'drift'], ['drift', 'bloom'], ['bloom', 'foundry']])('%s against %s: same seed and commands, same match', (a, b) => {
  const x = run(battle(a, b, 5), 40), y = run(battle(a, b, 5), 40)
  expect(x.hash()).toBe(y.hash()); expect(run(battle(a, b, 6), 40).hash()).not.toBe(x.hash())
})
