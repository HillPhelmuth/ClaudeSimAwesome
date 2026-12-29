import { describe, expect, it } from 'vitest'
import { ENEMIES } from '../src/content/enemies.js'
import { MAPS, mapById } from '../src/maps/index.js'
import { validateMap } from '../src/maps/validate.js'
import { damage } from '../src/sim/combat.js'
import { spawnEnemy } from '../src/sim/enemies.js'
import { World } from '../src/sim/world.js'
import { Bot, autoBuild } from '../scripts/bot.js'
import { Rng } from '../src/sim/vec.js'
import { arena, events, foe, run, world, tower } from './helpers.js'

describe('maps', () => {
  it.each(MAPS.map((m) => [m.name, m]))('%s passes every static check', (_, m) => expect(validateMap(m)).toEqual([]))
  it('every enemy type appears somewhere', () => { const s = new Set(MAPS.flatMap((m) => m.waves.flat().map((x) => x[0]))); expect([...s].sort()).toEqual(Object.keys(ENEMIES).sort()) })
  it('dropping the bridge reroutes the high lane', () => {
    const w = arena(), n = () => w.nav.path(w.distCore, w.nav.find(-22, 6, -30)).some((p) => p[2] > -3 && p[2] < 3 && p[1] > 5)
    expect(n()).toBe(true); w.triggerHazard('highbridge'); run(w, 1); expect(n()).toBe(false)
    expect(w.distCore[w.nav.find(-22, 6, -30).id]).toBeLessThan(Infinity)
  })
  it('hazards come back for the next build phase', () => { const w = arena(); w.triggerHazard('highbridge'); run(w, 1); w.queue.length = 0; run(w, 0.1); expect(w.phase).not.toBe('combat'); expect(w.map.hazards[0].state).toBe('ready'); expect(w.map.hazards[0].solids[0].active).toBe(true) })
  it('chandeliers crush, sluices sweep', () => {
    const w = arena(), e = foe(w, 'grunt', [0, 0, 18]); w.triggerHazard('lamp1'); run(w, 1.5); expect(e.dead).toBe(true)
    const v = arena({ map: 'cistern' }), g = foe(v, 'grunt', [0, 0, -14], { hold: false }); v.heroes[0].pos = [0, 7, 5]; v.triggerHazard('sluiceN'); run(v, 2.6); expect(g.dead || g.pos[0] > 6).toBe(true)
  })
  it('towers ride on sliding pieces', () => {
    const w = world({ map: 'clockwork' }), s = w.map.movers[0].solids[0]
    w.heroes[0].pos = [0, 8, 0]
    expect(w.command(0, { type: 'place', tower: 'prism', pos: [0, 8, 0], n: [0, 1, 0], yaw: 0, solid: s })).toBe(true)
    w.map.apply(w.map.def.layouts.north ?? w.map.def.layouts.long); run(w, 3.2)
    expect(w.towers[0].pos[2]).toBeCloseTo(-17, 3); expect(w.towers[0].pos[1]).toBeCloseTo(8, 3)
  })
  it('launch pads land where they aim', () => {
    for (const m of MAPS) { const w = new World({ map: m, seed: 1 }), h = w.heroes[0]; for (const p of m.pads) { h.pos = [p.pos[0], p.pos[1] + 0.01, p.pos[2]]; h.vel = [0, 0, 0]; h.grounded = true; let t = 0; do { w.step([]) } while (++t < 300 && !(h.grounded && t > 20)); expect(Math.hypot(h.pos[0] - p.to[0], h.pos[2] - p.to[2]), `${m.id} ${p.id} landed ${h.pos.map((v) => v.toFixed(1))}`).toBeLessThan(2.5); expect(Math.abs(h.pos[1] - p.to[1])).toBeLessThan(0.6) } }
  })
})

describe('climbers', () => {
  it('reach the ground near the core on their own', () => {
    for (const m of MAPS) for (const r of m.climb) {
      const w = new World({ map: m, seed: 3 }); w.phase = 'combat'; w.queue = [{ t: 1e9 }]; w.waveT = 0; w.god = true; w.heroes[0].dead = true; w.heroes[0].respawn = 1e9
      const e = spawnEnemy(w, 'creeper', r.spawn); e.hp = 1e6
      expect(e.climb).toBeTruthy(); run(w, 70); expect(Math.hypot(e.pos[0] - m.core[0], e.pos[2] - m.core[2]), `${m.id} ${r.spawn} at ${e.pos}`).toBeLessThan(4)
    }
  })
})

describe('bosses', () => {
  it('Old Battery shrugs off frontal hits; kegs hurt it', () => {
    const w = arena(), b = foe(w, 'battery', [0, 0, -20]); b.yaw = Math.PI
    expect(damage(w, b, 100, { dir: [0, 0, -1] })).toBeCloseTo(20)
    const hp = b.hp; damage(w, b, 200, { weak: b.weak[0] }); expect(b.weak[0].dead).toBe(true); expect(hp - b.hp).toBeGreaterThan(700); expect(b.st.stun).toBeGreaterThan(0)
  })
  it('the crab opens its vents only when it attacks', () => { const w = arena({ map: 'cistern' }), b = foe(w, 'crab'); expect(b.weak[0].open).toBe(false); b.atk = 0; run(w, 0.1); expect(b.weak[0].open).toBe(true) })
  it('the Colossus dies only through its three cores', () => {
    const w = arena({ map: 'clockwork' }), b = foe(w, 'colossus')
    for (let i = 0; i < 500; i++) damage(w, b, 5000, { aoe: true })
    expect(b.dead).toBeFalsy()
    for (const k of b.weak) damage(w, b, 5000, { weak: k })
    expect(b.dead).toBe(true)
  })
})

describe('simulation', () => {
  it('same seed and inputs give the same result', () => {
    const go = () => { const w = new World({ map: mapById('gate'), seed: 9, heroes: [{ cls: 'storm' }] }), b = new Bot(w, 2); autoBuild(w, new Rng(4)); w.heroes[0].pos = [0, 0.1, 26]; w.command(0, { type: 'ready' }); const h = []; for (let i = 0; i < 2400; i++) { w.step([b.input()]); if (i % 300 === 0) h.push(w.hash()) } return h }
    expect(go()).toEqual(go())
  })
  it('runs with several heroes', () => { const w = new World({ map: mapById('gate'), heroes: [{ cls: 'ranger' }, { cls: 'warden' }] }); w.step([{ mx: 1, mz: 0, yaw: 0, pitch: 0 }, { mx: -1, mz: 0, yaw: 0, pitch: 0 }]); expect(w.heroes[0].vel[0]).toBeGreaterThan(0); expect(w.heroes[1].vel[0]).toBeLessThan(0) })
  it('swapping class is free while building and limited to the core in combat', () => {
    const w = world(); expect(w.command(0, { type: 'swap', cls: 'storm' })).toBe(true)
    const v = arena(); v.heroes[0].pos = [0, 0, 6]; expect(v.command(0, { type: 'swap', cls: 'storm' })).toBe(false); v.heroes[0].pos = [0, 0, 30]; expect(v.command(0, { type: 'swap', cls: 'storm' })).toBe(true); expect(v.command(0, { type: 'swap', cls: 'ranger' })).toBe(false)
  })
  it('gliding is slow and slams are fast', () => {
    const w = world(), h = w.heroes[0]; h.pos = [0, 11, 20]; h.vel = [0, 0, 0]; run(w, 1, { mx: 0, mz: 0, yaw: 0, pitch: 0, jumpH: true }); expect(h.pos[1]).toBeGreaterThan(7.5)
    run(w, 0.05, { mx: 0, mz: 0, yaw: 0, pitch: 0, slamP: true }); run(w, 0.4); expect(h.grounded).toBe(true); expect(events(w, 'slam')).toHaveLength(1)
  })
  it.each([['gate', 'battery'], ['cistern', 'crab'], ['clockwork', 'colossus']])('%s: the %s arrives alive and wears the core down if nobody stops it', (map, type) => {
    const w = new World({ map: mapById(map), seed: 2 }), last = w.map.waves[w.map.waves.length - 1].find((x) => x[0] === type)
    w.command(0, { type: 'ready' }); w.queue = [{ t: 0, type, spawn: last[2] }]
    for (let i = 0; i < 60 * 150 && w.phase === 'combat'; i++) { w.step([]); if (i === 600) expect(w.enemies.find((e) => e.type === type)?.hp).toBeGreaterThan(0); w.events.length = 0 }
    expect(w.core.hp).toBeLessThan(w.core.maxHp)
  })
  it('a tower whose bridge pulls into the wall is refunded, not buried', () => {
    const w = world({ map: 'cistern' }), L = w.map.def.layouts; w.map.apply(L.north, true)
    const t = tower(w, 'cannon', [0, 7, -14]); t.mount = 'northspan'; t.spent = 100
    const scrap = w.scrap; w.map.apply(L.dry); run(w, 4)
    expect(w.towers).not.toContain(t); expect(w.scrap).toBe(scrap + 100)
  })
  it('a sapper that cannot reach its tower gives up instead of stalling the wave', () => {
    const w = arena({ map: 'cistern' }), e = foe(w, 'sapper', [-0.2, 7, -28], { hold: false }); tower(w, 'barricade', [-1.5, 6.3, -29.8])
    let far = 0; run(w, 30, () => { far = Math.max(far, Math.hypot(e.pos[0] + 0.2, e.pos[2] + 28)); return undefined })
    expect(far).toBeGreaterThan(4)
  })
  it('a grapple survives the Colossus losing its last core', () => {
    const w = arena({ map: 'clockwork' }), h = w.heroes[0], b = foe(w, 'colossus'); b.hold = () => []
    h.grapple = { enemy: b, t: 0, up: true, pos: [0, 0, 0], point: () => null }; run(w, 0.1); expect(h.grapple).toBeNull()
  })
  it('the Warden breaks a Colossus core with the hammer while hanging on it', () => {
    const w = arena({ map: 'clockwork', cls: 'warden' }), h = w.heroes[0], b = foe(w, 'colossus', undefined, { hold: false }), core = b.weak[0]
    run(w, 6); h.latch = { id: b.id }; run(w, 0.1); const at = b.pos, yaw = Math.atan2(-(at[0] - h.pos[0]), -(at[2] - h.pos[2]))
    run(w, 4, { mx: 0, mz: 0, yaw, pitch: 0, fireH: true, fireP: true }); expect(core.hp).toBeLessThan(1150 - 200)
  })
  it.each(['gate', 'cistern', 'clockwork'])('%s has room for 25 towers at once, and more every wave', (map) => {
    const w = world({ map }), first = w.duMax; expect(first / 3).toBeGreaterThanOrEqual(25)
    w.wave = 5; expect(w.duMax).toBeGreaterThan(first)
  })
  it('later waves are bigger but no longer, and still bring one boss', () => {
    const w = world({ map: 'clockwork' }), i = w.map.waves.length - 1, raw = w.map.waves[i], big = w.waveDef(i)
    expect(w.waveDef(0)).toEqual(w.map.waves[0].map(([t, n, s, a = 0, g = 1]) => [t, n, s, a, g]))
    expect(big.find((x) => x[0] === 'colossus')[1]).toBe(1)
    big.forEach(([type, n, , , gap], k) => { if (type !== 'colossus') { expect(n).toBeGreaterThan(raw[k][1]); expect(n * gap).toBeCloseTo(raw[k][1] * (raw[k][4] ?? 1)) } })
  })
})
