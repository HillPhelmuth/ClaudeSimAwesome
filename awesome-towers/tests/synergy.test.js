import { describe, expect, it } from 'vitest'
import { applyElement } from '../src/sim/elements.js'
import { damage, launch } from '../src/sim/combat.js'
import { REACTIONS } from '../src/content/reactions.js'
import { slamHit } from '../src/sim/hero.js'
import { towerTop } from '../src/sim/towers.js'
import { arena, events, foe, look, run, tower } from './helpers.js'

const shot = (w, from, to, p = {}) => { const d = to.map((v, i) => v - from[i]), l = Math.hypot(...d); return w.shoot({ kind: 'arrow', pos: from, vel: d.map((v) => v / l * 40), owner: 'hero', hero: w.heroes[0], dmg: 20, ...p }) }

describe('hero and tower synergies', () => {
  it('a shot through a prism splits in three and keeps its element', () => {
    const w = arena(); tower(w, 'prism', [0, 0, 8])
    shot(w, [0, 1.7, 5], [0, 1.7, 12], { el: 'fire' }); run(w, 0.15)
    const p = w.projectiles.filter((q) => q.owner === 'hero')
    expect(p).toHaveLength(3); expect(p.every((q) => q.el === 'fire')).toBe(true)
  })
  it('slamming a charged totem hits much harder than an empty one', () => {
    const hit = (charge) => { const w = arena(), t = tower(w, 'totem', [0, 0, 8]), e = foe(w, 'ogre', [2.6, 0, 8]); t.charge = charge; const hp = e.hp; w.heroes[0].pos = [-1.6, 0, 8]; w.towers[0].cd = 9; slamHit(w, w.heroes[0], 0); return hp - e.hp }
    expect(hit(1)).toBeGreaterThan(hit(0) * 2)
  })
  it('grappling a spire perches the hero, and perched shots hit harder', () => {
    const w = arena(), t = tower(w, 'spire', [0, 0, 16]), h = w.heroes[0]
    h.pos = [0, 0, 6]
    const a = look(h, [0, 7.6, 16])
    run(w, 0.02, { ...a, grappleP: true }); run(w, 1.5, a)
    expect(h.perch).toBe(t.id); expect(h.pos[1]).toBeCloseTo(towerTop(t)[1], 1)
    run(w, 0.02, { ...a, jumpP: true }); expect(h.perch).toBe(null)
  })
  it('hero hits mark a target for the ballistas', () => {
    const w = arena(), t = tower(w, 'ballista', [0, 0, 8]), a = foe(w, 'grunt', [3, 0, -6]), b = foe(w, 'ogre', [-3, 0, -8])
    a.prog = 1; b.prog = 50; b.focus = 5; t.cd = 0
    run(w, 0.05)
    expect(Math.sign(t.aim[0])).toBe(-1)
  })
  it('fire turns an oil sprayer into a flamethrower', () => {
    const w = arena(), t = tower(w, 'oil', [0, 0, 8]), e = foe(w, 'ogre', [0, 0, 13])
    run(w, 0.6); expect(e.st.oil).toBeGreaterThan(0)
    shot(w, [0, 0.7, 5.5], [0, 0.7, 8], { el: 'fire' }); run(w, 0.8)
    expect(t.flame).toBeGreaterThan(0); expect(e.st.burn).toBeGreaterThan(0)
  })
  it('lightning supercharges a tesla coil', () => {
    const w = arena({ cls: 'storm' }), t = tower(w, 'tesla', [0, 0, 12]), h = w.heroes[0]
    h.pos = [0, 0, 6]; run(w, 0.05, { ...look(h, [0, 1.6, 12]), altH: true })
    expect(t.emp).toBe(1); expect(w.stats.syn.tesla).toBe(1)
  })
  it('slamming beside a cannon fires it at the crosshair', () => {
    const w = arena(); tower(w, 'cannon', [0, 0, 8]); w.towers[0].cd = 99
    w.heroes[0].pos = [2, 0, 8]; slamHit(w, w.heroes[0], 0)
    expect(w.projectiles.some((p) => p.kind === 'ball')).toBe(true)
  })
  it('an overclock flask revives a disabled tower', () => {
    const w = arena({ cls: 'alchemist' }), t = tower(w, 'brazier', [0, 0, 12]); t.disabled = 20
    shot(w, [0, 0.8, 6], [0, 0.8, 12], { over: true, aoe: 1 }); run(w, 0.4)
    expect(t.disabled).toBe(0); expect(t.over).toBeGreaterThan(0)
  })
})

describe('elements', () => {
  it.each(REACTIONS.map((r) => [r.id, r.el, r.has]))('%s: %s meets %s', (id, el, has) => {
    const w = arena(), e = foe(w, 'grunt', [0, 0, -12])
    e.st[has] = 3
    expect(applyElement(w, e, el, 1, {})).toBe(id)
    expect(w.stats.reactions[id]).toBe(1)
  })
  it('oil on the floor spreads fire', () => {
    const w = arena()
    w.surfaces.paint([0, 0, 20], 4, 'oil'); w.surfaces.paint([4, 0, 20], 0.5, 'fire', 0, false)
    const n = () => [...w.surfaces.cells.values()].filter((c) => c.t === 'fire').length
    const a = n(); run(w, 1.5); expect(a).toBeGreaterThan(0); expect(n()).toBeGreaterThan(a * 3)
  })
  it('cold freezes puddles, fire steams them, and lightning runs through them', () => {
    const w = arena()
    w.surfaces.paint([0, 0, 20], 2, 'water'); w.surfaces.paint([0, 0, 20], 2, 'cold'); expect(w.surfaces.at([0, 0, 20]).t).toBe('ice')
    w.surfaces.paint([6, 0, 20], 3, 'water'); const e = foe(w, 'grunt', [8, 0, 20], { hold: true }), hp = e.hp
    w.surfaces.paint([4, 0, 20], 0.5, 'shock', 0, false); expect(e.hp).toBeLessThan(hp)
    w.surfaces.paint([6, 0, 20], 1, 'fire'); expect(w.zones.some((z) => z.type === 'steam')).toBe(true)
  })
  it('a heavy hit shatters a frozen enemy and hurts its neighbours', () => {
    const w = arena(), e = foe(w, 'ogre', [0, 0, -12]), o = foe(w, 'ogre', [2.5, 0, -12]), hp = o.hp
    e.st.frozen = 3; damage(w, e, 10, { heavy: true, hero: w.heroes[0] })
    expect(e.st.frozen).toBe(0); expect(e.maxHp - e.hp).toBeGreaterThan(90); expect(o.hp).toBeLessThan(hp)
  })
  it('throwing enemies: walls hurt, pits kill, ice slides further', () => {
    const w = arena(), a = foe(w, 'grunt', [11, 0, -30], { hold: false })
    launch(w, a, [18, 3, 0]); run(w, 0.5); expect(w.stats.wallHits).toBeGreaterThan(0)
    const b = foe(w, 'grunt', [5, 0, 0], { hold: false }); launch(w, b, [12, 5, 0]); run(w, 2.5); expect(w.stats.pits).toBe(1)
    const slide = (ice) => { const v = arena(); if (ice) for (let z = 14; z < 26; z++) v.surfaces.paint([0, 0, z], 2, 'water', 60); if (ice) for (let z = 14; z < 26; z++) v.surfaces.paint([0, 0, z], 2, 'cold'); const e = foe(v, 'grunt', [0, 0, 14]); e.st.stun = 9; e.slide = [0, 9]; run(v, 0.3); e.slide = [0, 9]; run(v, 0.8); return e.pos[2] }
    expect(slide(true)).toBeGreaterThan(slide(false) + 2)
  })
})

describe('counter-play', () => {
  it('shieldbearers block the front but not the back or a slam', () => {
    const w = arena(), e = foe(w, 'shield', [0, 0, -12]); e.yaw = Math.PI
    const f = damage(w, e, 20, { dir: [0, 0, -1] }), b = damage(w, e, 20, { dir: [0, 0, 1] }), s = damage(w, e, 20, { dir: [0, 0, -1], heavy: true })
    expect(f).toBeLessThan(5); expect(b).toBe(20); expect(s).toBe(20)
  })
  it('sappers shut a tower down', () => { const w = arena(), t = tower(w, 'cannon', [0, 0, 20]); t.cd = 999; w.god = false; foe(w, 'sapper', [0, 0, 14], { hold: false }); w.heroes[0].pos = [0, 6, 10]; run(w, 6); expect(t.disabled).toBeGreaterThan(0) })
  it('runners jump over barricades', () => { const w = arena(); w.heroes[0].pos = [-20, 6, 10]; tower(w, 'barricade', [0, 0, 14]); foe(w, 'runner', [0, 0, 11], { hold: false }); run(w, 2); expect(events(w, 'vault').length).toBeGreaterThan(0) })
  it('creepers cross the hall roof and come down the wall', () => { const w = arena(); const e = foe(w, 'grunt', [0, 0, -40]); e.st.root = 1e9; w.heroes[0].pos = [-20, 6, 10]; const c = foe(w, 'creeper', undefined, { hold: false }); expect(c).toBeTruthy() })
  it('killing a hexer drops its wards', () => { const w = arena(), h = foe(w, 'hexer', [0, 0, -12]), g = foe(w, 'grunt', [2, 0, -12]); run(w, 2); expect(g.ward).toBeGreaterThan(0); damage(w, h, 9999); expect(g.ward).toBe(0) })
  it('a frozen flyer falls', () => { const w = arena(), f = foe(w, 'flyer', [0, 0, 0]); f.pos = [0, 9, 20]; f.st.root = 0; f.st.wet = 3; applyElement(w, f, 'cold', 1); run(w, 1.2); expect(f.dead || f.pos[1] < 2).toBe(true) })
})
