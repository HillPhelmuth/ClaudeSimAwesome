import { describe, expect, it } from 'vitest'
import { TOWERS, towerStats } from '../src/content/towers.js'
import { center } from '../src/sim/combat.js'
import { damageTower, detonate, muzzle } from '../src/sim/towers.js'
import { arena, events, foe, tower } from './helpers.js'

const IDS = Object.keys(TOWERS), TIMED = IDS.filter((id) => TOWERS[id].every)
// A tower and enemies that cannot die or be pushed away, so what lands is exactly what the tower puts out.
function range(id, at, n = 1) {
  const w = arena(), ceil = !TOWERS[id].surf.includes('floor'), t = tower(w, id, [0, ceil ? 6 : 0, 18], ceil ? [0, -1, 0] : [0, 1, 0])
  const foes = Array.from({ length: n }, () => { const e = foe(w, id === 'spire' ? 'flyer' : 'grunt', [0, 0, 0]); e.hp = e.maxHp = 1e9; return e })
  const pin = () => { for (const e of foes) { e.pos = at(t, e); e.vel = [0, 0, 0]; e.air = false } }
  pin()
  return { w, t, foes, run: (s) => { for (let i = 0; i < s * 60; i++) { pin(); w.step([undefined]) } } }
}
const near = (id) => (t) => TOWERS[id].contact || !TOWERS[id].surf.includes('floor') ? [0, 0, 18] : id === 'spire' ? [5, 5, 18] : [TOWERS[id].min ? 7 : 2.5, 0, t.pos[2]]

describe('the numbers on the cards', () => {
  it('every tower has damage, a rate and a range, or says it has no attack', () => {
    for (const id of IDS) { const v = towerStats(id); expect(v.none ?? (v.dmg > 0 && (v.perSec > 0 || !!v.when) && (v.range > 0 || !!TOWERS[id].contact) && !!v.hits), id).toBeTruthy() }
    expect(towerStats('barricade').none).toMatch(/700/)
  })
  it.each(TIMED)('%s really deals its listed DPS', (id) => {
    const n = TOWERS[id].surf.includes('floor') ? 1 : 2, r = range(id, near(id), n), secs = 40
    r.run(secs)
    const real = r.t.dealt / n / secs, said = towerStats(id).dps
    expect(real / said, `${id}: ${real.toFixed(1)} real, ${said.toFixed(1)} listed`).toBeGreaterThan(0.88)
    expect(real / said, `${id}: ${real.toFixed(1)} real, ${said.toFixed(1)} listed`).toBeLessThan(id === 'tarmortar' ? 1.4 : 1.12) // it lights its own tar, which adds bursts
  })
  it.each(TIMED.filter((id) => !TOWERS[id].contact && TOWERS[id].surf.includes('floor')))('%s reaches its listed range and no further', (id) => {
    const acts = (d) => {
      const r = range(id, (t, e) => { const m = muzzle(t), y = id === 'totem' ? 0 : m[1] - (center(e)[1] - e.pos[1]); return [0, y, 18 - d - (d > TOWERS[id].range ? e.r : 0)] })
      r.w.coll.raycast = () => null
      let shot = false
      for (let i = 0; i < 12; i++) { r.run(0.5); shot ||= r.t.dealt > 0 || r.w.projectiles.some((p) => p.tower === r.t) }
      return shot
    }
    expect(acts(TOWERS[id].range - 0.4)).toBe(true); expect(acts(TOWERS[id].range + 0.6)).toBe(false)
  })
  it('overclocking doubles the rate, a lit oil stream hits harder', () => {
    expect(towerStats('cannon', { rate: 2 }).dps).toBeCloseTo(towerStats('cannon').dps * 2)
    expect(towerStats('oil', { lit: true }).dmg).toBe(9)
  })
  it('repulsor and totem bursts match their text', () => {
    const a = range('repulsor', () => [2, 0, 18]); damageTower(a.w, a.t, 90); expect(a.t.dealt).toBeCloseTo(towerStats('repulsor').dmg)
    const b = range('totem', () => [2, 0, 18]); b.t.charge = 1; detonate(b.w, b.t, null); expect(b.t.dealt).toBeCloseTo(170)
    expect(events(b.w, 'totem').length).toBe(1)
  })
})
