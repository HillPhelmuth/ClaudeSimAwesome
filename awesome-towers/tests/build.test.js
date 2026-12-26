import { describe, expect, it } from 'vitest'
import { RECIPES, TOWERS } from '../src/content/towers.js'
import { CLASSES } from '../src/content/classes.js'
import { checkPlace, usedDU } from '../src/sim/build.js'
import { arena, events, foe, run, world } from './helpers.js'

const F = [0, 1, 0]
const own = (w, t) => { const c = Object.keys(CLASSES).find((k) => CLASSES[k].towers.includes(t)); if (c) w.command(0, { type: 'swap', cls: c }) }
const place = (w, tower, pos, n = F, o = {}) => { own(w, tower); return w.command(0, { type: 'place', tower, pos, n, yaw: 0, ...o }) }
const near = (w, p) => { w.heroes[0].pos = [...p]; return w }

describe('placement on every surface', () => {
  it('floor, wall, ceiling and arch underside', () => {
    const w = near(world(), [0, 0, 14])
    expect(place(w, 'cannon', [3, 0, 16])).toBe(true)
    expect(place(w, 'ballista', [13.99, 3, 20], [-1, 0, 0])).toBe(true)
    expect(place(w, 'net', [3, 13, 24], [0, -1, 0])).toBe(true)
    near(w, [0, 0, -6])
    expect(place(w, 'frost', [0, 7, -10.5], [0, -1, 0])).toBe(true)
  })
  it('explains refusals', () => {
    const w = near(world(), [0, 0, 14]), h = w.heroes[0]
    expect(checkPlace(w, h, 'barricade', [13.99, 3, 20], [-1, 0, 0], 0).why).toMatch(/floors/)
    expect(checkPlace(w, h, 'cannon', [3, 0, 16], F, 0).why).toMatch(/class/)
    expect(checkPlace(w, h, 'prism', [0, 0, 33], F, 0).why).toMatch(/core/)
    expect(checkPlace(w, h, 'prism', [-22, 6, 0], F, 0, { solid: w.map.hazards[0].solids[0] }).why).toMatch(/moves or breaks/)
    w.scrap = 0
    expect(checkPlace(w, h, 'prism', [3, 0, 16], F, 0).why).toMatch(/scrap/)
    w.scrap = 5000; place(w, 'prism', [3, 0, 16])
    expect(checkPlace(w, h, 'totem', [3, 0, 16], F, 0).why).toMatch(/in the way/)
  })
  it('stops at the defense limit', () => {
    const w = near(world(), [0, 0, 20])
    w.map.du = 5
    expect(place(w, 'prism', [3, 0, 16])).toBe(true)
    expect(place(w, 'prism', [-3, 0, 22])).toBe(false)
    expect(usedDU(w)).toBe(3)
  })
})

describe('merging', () => {
  it.each(RECIPES.map((r) => [r.a, r.b, r.to]))('%s + %s = %s', (a, b, to) => {
    const w = near(world(), [0, 0, 20]), ceil = !TOWERS[a].surf.includes('floor')
    const n = ceil ? [0, -1, 0] : F, y = ceil ? 13 : 0
    expect(place(w, a, [2, y, 20], n)).toBe(true)
    const bn = TOWERS[b].surf.includes(ceil ? 'ceil' : 'floor') ? n : F
    expect(place(w, b, [2, y, 22.6], bn)).toBe(true)
    expect(w.towers.map((t) => t.type)).toEqual([to])
    expect(events(w, 'fuse')).toHaveLength(1)
    expect(w.scrap).toBe(5000 - TOWERS[a].cost - TOWERS[b].cost)
  })
  it('works in the other order, and Alt keeps towers apart', () => {
    const w = near(world(), [0, 0, 20])
    place(w, 'totem', [2, 0, 20]); place(w, 'barricade', [2, 0, 22])
    expect(w.towers[0].type).toBe('repulsor')
    const v = near(world(), [0, 0, 20])
    place(v, 'totem', [2, 0, 20]); place(v, 'barricade', [2, 0, 22], F, { keep: true })
    expect(v.towers).toHaveLength(2)
  })
})

describe('undo, redo, move, sell', () => {
  it('restores the exact state', () => {
    const w = near(world(), [0, 0, 20]), states = [], cap = () => JSON.stringify([w.scrap, w.towers.map((t) => [t.id, t.type, t.pos, t.hp, t.parts])])
    states.push(cap()); place(w, 'cannon', [2, 0, 20]); states.push(cap()); place(w, 'totem', [2, 0, 22.6]); states.push(cap())
    expect(w.towers[0].type).toBe('quake')
    w.command(0, { type: 'move', id: w.towers[0].id, pos: [-3, 0, 24], n: F }); states.push(cap())
    w.command(0, { type: 'sell', id: w.towers[0].id }); states.push(cap())
    expect(w.scrap).toBe(5000)
    for (let i = 3; i >= 0; i--) { w.command(0, { type: 'undo' }); expect(cap()).toBe(states[i]) }
    for (let i = 1; i <= 4; i++) { w.command(0, { type: 'redo' }); expect(cap()).toBe(states[i]) }
    expect(w.coll.dynamic.filter((s) => s.tower)).toHaveLength(0)
  })
  it('combat: slower building, partial refund, no moving', () => {
    const w = arena(); near(w, [0, 0, 20])
    w.command(0, { type: 'place', tower: 'prism', pos: [3, 0, 20], n: F, yaw: 0 })
    const t = w.towers[0]
    expect(t.building).toBeGreaterThan(0)
    expect(w.command(0, { type: 'move', id: t.id, pos: [4, 0, 22], n: F })).toBe(false)
    run(w, 3.2); expect(t.building).toBe(0)
    const s = w.scrap; w.command(0, { type: 'sell', id: t.id })
    expect(w.scrap - s).toBe(30)
  })
})

describe('emergency repairs', () => {
  it('holding E heals and costs scrap; a timed tap bursts and wakes the tower', () => {
    const w = arena(), h = w.heroes[0]
    h.pos = [0, 0, 6]
    own(w, 'prism'); w.command(0, { type: 'place', tower: 'prism', pos: [0, 0, 8.5], n: F, yaw: 0 }); run(w, 3.1)
    const t = w.towers[0]; t.hp = 40; t.disabled = 20; w.god = false
    const s = w.scrap
    run(w, 3, () => ({ mx: 0, mz: 0, yaw: 0, pitch: 0, useH: true, fireP: h.repair?.t > 0.75 && h.repair.t < 0.85 }))
    expect(w.stats.perfect).toBeGreaterThan(0)
    expect(t.disabled).toBe(0); expect(t.hp).toBeGreaterThan(160); expect(w.scrap).toBeLessThan(s)
  })
  it('fallen enemies drop scrap that fades', () => {
    const w = arena(), e = foe(w, 'grunt', [0, 0, -12])
    w.heroes[0].pos = [0, 0, 30]; e.hp = 0.1; e.st.burn = 2; e.st.burnDps = 9
    run(w, 1); expect(w.pickups.length).toBeGreaterThan(0)
    const s = w.scrap; run(w, 17); expect(w.pickups).toHaveLength(0); expect(w.scrap).toBe(s)
  })
})
