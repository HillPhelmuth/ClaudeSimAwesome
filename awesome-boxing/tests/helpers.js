import { Fight, TICK } from '../src/sim/fight.js'
import { Cpu, LEVELS } from '../src/sim/ai.js'

// Plays a whole bout, CPU against CPU, including corner breaks.
export function bout(seed, { level = 'champion', rounds = 6, roundTime = 90, onStep } = {}) {
  const f = new Fight({ seed, rounds, roundTime }), c = [new Cpu(LEVELS[level], seed * 2 + 1), new Cpu(LEVELS[level], seed * 2 + 2)], events = []
  f.startRound()
  const limit = (rounds * (roundTime + 60)) / TICK
  for (let k = 0; f.phase !== 'over' && k < limit; k++) {
    if (f.phase === 'rest') { for (const i of [0, 1]) f.corner(i, c[i].corner(f.f[i])); f.nextRound() }
    f.step([c[0].think(f, 0, TICK), c[1].think(f, 1, TICK)])
    events.push(...f.drain()); onStep?.(f)
  }
  return { f, events }
}

// One punch at a stationary, unguarded opponent. Returns the hit event, if any.
export function onePunch(name, { seed = 1, speed = 1, stamina = 1, mz = 0, mx = 0, dist = 0.95, guard = false } = {}) {
  const f = new Fight({ seed, attrs: [{ speed }, {}] }); f.startRound()
  const [a, b] = f.f; a.x = -dist / 2; b.x = dist / 2; a.stamina = stamina
  // settle into the movement first, holding the range fixed, so only footing differs
  for (let i = 0; i < 40; i++) { f.step([{ mz, mx }, { guard }]); a.x = -dist / 2; a.z = 0; b.x = dist / 2; b.z = 0; a.stamina = stamina }
  f.drain(); f.step([{ punch: name, mz, mx }, { guard }])
  for (let i = 0; i < 90; i++) { f.step([{ mz, mx }, { guard }]); const h = f.drain().find((e) => e.type === 'hit'); if (h) return h }
  return null
}
export const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length
export const meanForce = (name, o) => { const l = []; for (let seed = 1; seed <= 40; seed++) { const h = onePunch(name, { ...o, seed }); if (h) l.push(h.force) } return mean(l) }

export function checkBouts(expect, from, count) {
  const tally = { stoppage: 0, cards: 0 }
  for (let s = from; s < from + count; s++) {
    const { f } = bout(s); expect(f.phase, `bout ${s} never finished`).toBe('over')
    for (const b of f.f) for (const k of ['x', 'z', 'stamina', 'trauma', 'yaw']) expect(Number.isFinite(b[k]), `bout ${s} ${k}`).toBe(true)
    tally[/KO/.test(f.result.method) ? 'stoppage' : 'cards']++
  }
  expect(tally.stoppage).toBeGreaterThan(count * 0.1); expect(tally.cards).toBeGreaterThan(count * 0.25)
}
