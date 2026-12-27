import { expect, test } from 'vitest'
import { World } from '../src/sim/world.js'
import { battle } from './battle.js'
import { run } from './helpers.js'

test.each([['foundry', 'drift'], ['drift', 'bloom'], ['bloom', 'foundry']])('%s against %s: saved in the middle, sent as text, loaded and played on, nothing changes', async (a, b) => {
  const { pack, unpack } = await import('../src/net/pack.js')
  const x = run(battle(a, b, 9), 17.35), copy = new World(unpack(pack(x.save()))); expect(copy.hash()).toBe(x.hash())
  for (let i = 0; i < 25; i++) { run(x, 1); run(copy, 1); expect(copy.hash(), `second ${i}`).toBe(x.hash()) }
})

test('a match played by nobody runs for ten minutes without trouble', () => {
  const w = new World({ map: 'fords', seed: 4, teams: [{ f: 'foundry' }, { f: 'bloom' }] }); run(w, 600)
  for (const u of w.s.units) expect(Number.isFinite(u.x + u.z + u.hp + u.hd + u.warm)).toBe(true)
  expect(w.s.teams[0].res[0]).toBeGreaterThan(500)
})
