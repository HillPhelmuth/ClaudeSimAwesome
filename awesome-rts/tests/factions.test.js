import { describe, expect, it } from 'vitest'
import { DOCTRINES, FACTIONS, UPGRADES } from '../src/content/factions.js'
import { UNITS } from '../src/content/units.js'
import { canPlace, setupBuilding } from '../src/sim/build.js'
import { readFileSync, readdirSync } from 'node:fs'
import { count, put, rich, run, yard } from './helpers.js'

const income = (w, team, secs) => { const T = w.s.teams[team], a = T.got[0], b = T.got[1]; run(w, secs); return (T.got[0] - a + T.got[1] - b) / secs }
describe('content', () => {
  it('reads every modifier somewhere in the rules', () => {
    const src = readdirSync('src/sim').map((f) => readFileSync('src/sim/' + f, 'utf8')).join('\n'), keys = new Set(); for (const u of Object.values(UPGRADES)) Object.keys(u.mods).forEach((k) => keys.add(k)); for (const f of Object.values(DOCTRINES)) for (const b of f) for (const t of b.tiers) Object.keys(t.mods).forEach((k) => keys.add(k))
    const missing = [...keys].filter((k) => { const [a, b] = k.split('.'); return !(src.includes(`'${k}'`) || src.includes(`.${k}`) || (b && src.includes(`'${a}.' +`))) }); expect(missing).toEqual([])
  })
})
describe('Foundry', () => {
  it('works by itself and keeps training workers', () => { const w = yard(); run(w, 90); expect(count(w, 0, 'stoker')).toBeGreaterThan(8); expect(w.s.teams[0].got[0]).toBeGreaterThan(150); expect(w.s.teams[0].got[1]).toBeGreaterThan(100) })
  it('builds only inside the heat ring, and a relay carries it further', () => {
    const w = rich(yard()), T = w.s.teams[0], cx = Math.floor(T.x / 2), cz = Math.floor(T.z / 2); w.s.g.seen.fill(3); expect(canPlace(w, 0, 'bunkhouse', cx + 8, cz)).toBe(true); expect(canPlace(w, 0, 'bunkhouse', cx + 20, cz - 2)).not.toBe(true)
    setupBuilding(w, 'relay', 0, cx + 14, cz - 2, 0, true); run(w, 1); expect(w.s.g.pow[(cz - 2) * w.g.W + cx + 22] & 1).toBe(1); expect(canPlace(w, 0, 'bunkhouse', cx + 20, cz - 2)).not.toBe('Outside the heat ring')
  })
  it('goes cold without coal: smaller ring, slow buildings', () => { const w = yard(), T = w.s.teams[0]; T.auto.work = 0; for (const u of w.s.units) if (u.team === 0) u.dead = 1; T.res[1] = 1; const n = w.s.g.pow.reduce((a, b) => a + (b & 1), 0); run(w, 12); expect(T.cold).toBe(1); expect(w.s.g.pow.reduce((a, b) => a + (b & 1), 0)).toBeLessThan(n * 0.45) })
  it('needs trucks to bring a depot’s store home, and loses it when they are stopped', () => {
    const w = yard(), T = w.s.teams[0]; T.auto.work = T.auto.queue = 0; for (const u of w.s.units) if (u.team === 0) u.dead = 1; const d = setupBuilding(w, 'depot', 0, Math.floor(T.x / 2) + 8, Math.floor(T.z / 2), 0, true); d.store = [200, 100]; run(w, 5); const was = T.got[0]; const t = put(w, 'truck', 0, d.x + 6, d.z); run(w, 30); expect(T.got[0]).toBeGreaterThan(was + 30); t.dead = 1; run(w, 1); const stop = T.got[0]; run(w, 20); expect(T.got[0]).toBeCloseTo(stop, 0)
  })
})
describe('Drift', () => {
  it('grazes the ground bare', () => { const w = yard({ a: 'drift' }); w.s.teams[0].auto.queue = 0; const g0 = w.s.g.grass.reduce((a, b) => a + b, 0), inc = income(w, 0, 60); expect(inc).toBeGreaterThan(1); expect(w.s.g.grass.reduce((a, b) => a + b, 0)).toBeLessThan(g0) })
  it('packs a building, drives it away and sets it up again', () => {
    const w = yard({ a: 'drift' }), T = w.s.teams[0], h = w.s.blds.find((b) => b.team === 0); h.rep = 1; w.step([{ p: 0, k: 'pack', ids: [h.id] }]); run(w, 5); const s = w.s.units.find((u) => u.pack && u.team === 0); expect(s.pack.t).toBe('hearth'); w.s.g.seen.fill(3); const cx = Math.floor(T.x / 2) + 8, cz = Math.floor(T.z / 2) - 2; expect(canPlace(w, 0, 'hearth', cx, cz, 0, s.id)).toBe(true)
    w.step([{ p: 0, k: 'deploy', id: s.id, cx, cz, rot: 0 }]); run(w, 20); const n = w.s.blds.find((b) => b.team === 0 && b.t === 'hearth'); expect(n?.done).toBe(1); expect(n.cx).toBe(cx); expect(n.rep).toBe(1); expect(w.s.teams[0].out).toBe(0)
  })
  it('earns from caravans, and nothing when they are gone', () => {
    const w = yard({ a: 'drift' }), T = w.s.teams[0]; T.auto.queue = 0; for (const u of w.s.units) if (u.team === 0 && u.t === 'herder') u.dead = 1; setupBuilding(w, 'tradesled', 0, Math.floor(T.x / 2) + 8, Math.floor(T.z / 2), 0, true); const c = [0, 1, 2].map((i) => put(w, 'caravan', 0, T.x + 20 + i * 3, T.z)); const inc = income(w, 0, 150); expect(inc).toBeGreaterThan(0.5); for (const u of c) u.dead = 1; run(w, 1); expect(income(w, 0, 20)).toBe(0)
  })
  it('units learn from kills', () => { const w = yard({ a: 'drift' }), a = put(w, 'lancer', 0, 60, 206); for (let i = 0; i < 3; i++) { const e = put(w, 'stoker', 1, 60, 209); e.hp = 5; w.step([{ p: 0, k: 'atk', ids: [a.id], id: e.id }]); run(w, 3) } expect(a.lv).toBeGreaterThan(0) })
})
describe('Bloom', () => {
  it('earns from the ground it covers and withers past a cut vein', () => {
    const w = rich(yard({ a: 'bloom', map: 'bridge' })), T = w.s.teams[0], cx = Math.floor(T.x / 2) + 3; w.s.g.seen.fill(3); let z = Math.floor(T.z / 2) + 10
    for (let i = 0; i < 3; i++) { while (canPlace(w, 0, 'node', cx, z) !== true && z > 10) z--; w.step([{ p: 0, k: 'place', t: 'node', cx, cz: z }]); z += 11; run(w, 45) }
    const N = w.s.blds.filter((b) => b.t === 'node').sort((p, q) => p.z - q.z); expect(N.length).toBe(3); expect(N.every((b) => b.done)).toBe(true); const c0 = T.cover, inc = income(w, 0, 5); expect(c0).toBeGreaterThan(400)
    const at = (N[0].z + N[1].z) / 2 + 6; for (let k = 0; k < 50; k++) { for (let i = 0; i < w.g.N; i++) if (Math.abs(w.g.cz(i) - at) < 9) w.s.g.grow[i] = 0; run(w, 0.5) }
    expect(T.cover).toBeLessThan(c0 * 0.75); expect(income(w, 0, 5)).toBeLessThan(inc * 0.9); expect(!w.ent(N[2].id) || N[2].weak).toBeTruthy()
  })
  it('hatches one strain over and over', () => { const w = rich(yard({ a: 'bloom' })), T = w.s.teams[0], p = setupBuilding(w, 'pod', 0, Math.floor(T.x / 2) + 3, Math.floor(T.z / 2) - 1, 0, true); w.step([{ p: 0, k: 'strain', id: p.id, t: 'nibblers', n: 0 }]); run(w, 32); expect(count(w, 0, 'nibblers')).toBeGreaterThan(3) })
  it('turns the dead into essence', () => { const w = yard({ a: 'bloom' }), T = w.s.teams[0]; run(w, 2); setupBuilding(w, 'digester', 0, Math.floor(T.x / 2) + 3, Math.floor(T.z / 2) - 1, 0, true); const base = income(w, 0, 5); for (let i = 0; i < 8; i++) w.s.remains.push({ id: w.nextId(), x: T.x + 12, z: T.z + i, amt: 20, t: 99999 }); expect(income(w, 0, 10)).toBeGreaterThan(base * 1.5) })
  it('sends units through tunnels', () => { const w = yard({ a: 'bloom' }), T = w.s.teams[0], a = setupBuilding(w, 'mouth', 0, Math.floor(T.x / 2) + 4, Math.floor(T.z / 2), 0, true), b = setupBuilding(w, 'mouth', 0, 100, 84, 0, true), u = put(w, 'nibblers', 0, a.x + 4, a.z); w.step([{ p: 0, k: 'enter', ids: [u.id], id: a.id, to: b.id }]); run(w, 18); expect(Math.hypot(u.x - b.x, u.z - b.z)).toBeLessThan(12) })
})
describe('commanders', () => {
  it('Pivot gives every point back, once a minute', () => {
    const w = rich(yard()), T = w.s.teams[0]; w.step(); T.pts = 5; for (let i = 0; i < 3; i++) w.step([{ p: 0, k: 'learn', i: 0 }]); w.step([{ p: 0, k: 'learn', i: 2 }]); expect(T.doc).toEqual([3, 0, 1]); expect(T.mod['rng.siege']).toBe(0.15); expect(T.pts).toBe(1)
    const was = T.res[0]; w.step([{ p: 0, k: 'pivot' }]); expect(T.doc).toEqual([0, 0, 0]); expect(T.pts).toBe(5); expect(T.mod['rng.siege']).toBeUndefined(); expect(was - T.res[0]).toBeGreaterThan(149)
    for (let i = 0; i < 4; i++) w.step([{ p: 0, k: 'learn', i: 1 }]); expect(T.doc[1]).toBe(4); w.step([{ p: 0, k: 'pivot' }]); expect(T.doc[1]).toBe(4); run(w, 61); w.step([{ p: 0, k: 'pivot' }]); expect(T.doc[1]).toBe(0)
  })
  it('a fallen commander comes back at the main building', () => { const w = yard(), H = w.s.teams[0].hero, u = w.ent(H.id); u.hp = 0.01; const e = put(w, 'rifles', 1, u.x + 5, u.z); run(w, 4); expect(H.id).toBe(0); e.dead = 1; for (const x of w.s.units) if (x.team === 1) x.dead = 1; run(w, 40); expect(w.ent(H.id)?.t).toBe('voss') })
  it('starts every playable side with a base, workers and a commander', () => { for (const f of ['foundry', 'drift', 'bloom']) { const w = yard({ a: f }), F = FACTIONS[f]; expect(w.s.blds.some((b) => b.team === 0 && b.t === F.hq)).toBe(true); expect(count(w, 0, F.worker)).toBe(F.begin[F.worker]); expect(UNITS[w.s.teams[0].hero.t].hero).toBe(1) } })
})

describe('saving up', () => {
  it('lets automatic training wait for a building that was ordered too early', async () => {
    const { World } = await import('../src/sim/world.js'), { canPlace } = await import('../src/sim/build.js')
    const w = new World({ map: 'fords', seed: 2, mode: { k: 'yard', calm: 1 }, teams: [{ f: 'bloom', ally: 0 }, { f: 'foundry', ally: 1, empty: 1, hero: null }] }), T = w.s.teams[0], place = (t) => { for (let z = 92; z < 116; z++) for (let x = 12; x < 36; x++) if (canPlace(w, 0, t, x, z) === true) return { p: 0, k: 'place', t, cx: x, cz: z } }
    T.res = [40, 100]; w.step([place('pod')]); expect(T.wish.c.t).toBe('pod'); for (let i = 0; i < 2400 && T.wish; i++) w.step(); expect(w.s.blds.some((b) => b.t === 'pod')).toBe(true); expect(T.wish).toBe(null)
    T.res = [5, 0]; w.step([place('digester')]); expect(T.wish).toBeTruthy(); w.step([{ p: 0, k: 'wish' }]); expect(T.wish).toBe(null)
  })
})
