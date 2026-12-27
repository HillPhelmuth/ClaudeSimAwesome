import { describe, expect, it } from 'vitest'
import { crack, igniteAt, plan } from '../src/sim/cells.js'
import { setupBuilding } from '../src/sim/build.js'
import { put, run, yard } from './helpers.js'

const storm = (w, k, secs = 400) => { plan(w, k, 0, secs); run(w, 1.2) }
describe('cold', () => {
  it('a huddled group outlasts a scattered one in a blizzard', () => {
    const last = (gap) => { const w = yard(), U = []; storm(w, 'blizzard'); for (let i = 0; i < 9; i++) { const u = put(w, 'rifles', 0, 170 + (i % 3) * gap, 214 + Math.floor(i / 3) * gap); u.hold = 1; U.push(u) } run(w, 30); return U.reduce((n, u) => n + u.warm, 0) / 9 }
    const tight = last(2.4), loose = last(12); expect(tight).toBeGreaterThan(loose + 8)
  })
  it('heat brings warmth back', () => { const w = yard(); storm(w, 'blizzard'); const T = w.s.teams[0], a = put(w, 'rifles', 0, T.x + 10, T.z), b = put(w, 'rifles', 0, 170, 214); a.warm = b.warm = 40; a.hold = b.hold = 1; run(w, 10); expect(a.warm).toBeGreaterThan(60); expect(b.warm).toBeLessThan(40) })
  it('drains vehicle fuel in a deep freeze and slows them to a crawl when it is gone', () => { const w = yard(); const h = put(w, 'halftrack', 0, 170, 214); h.fuel = 3; storm(w, 'freeze'); w.step([{ p: 0, k: 'move', ids: [h.id], x: 200, z: 214 }]); run(w, 25); expect(h.fuel).toBe(0); expect(h.x).toBeLessThan(198); const x = h.x; run(w, 5); expect(Math.abs(h.x - x)).toBeLessThan(8) })
})
describe('rivers', () => {
  const river = (w) => { for (let z = 30; z < 100; z++) { const i = z * w.g.W + 42; if (w.m.kind[i] === 2) return i } return -1 }
  it('open as a road in a deep freeze and close in a thaw', () => {
    const w = yard(), i = river(w); expect(w.g.cost(0, 0)[i]).toBe(0); storm(w, 'freeze', 60); run(w, 58); expect(w.g.cost(0, 0)[i]).toBeGreaterThan(0)
    const u = put(w, 'rifles', 0, 84, 164); w.step([{ p: 0, k: 'move', ids: [u.id], x: 84, z: 128 }]); run(w, 14); expect(u.z).toBeLessThan(140)
    storm(w, 'thaw', 60); run(w, 30); expect(w.s.g.ice[i]).toBeLessThan(28); expect(w.g.cost(0, 0)[i]).toBe(0)
  })
  it('drop whoever stands on broken ice into the water', () => { const w = yard(), i = river(w); w.s.g.ice.fill(100); w.g.dirty = true; w.s.wx.temp = -35; w.s.wx.k = 'freeze'; run(w, 1); const u = put(w, 'rifles', 1, w.g.cx(i), w.g.cz(i)); u.hold = 1; run(w, 0.5); const was = u.hp; crack(w, u.x, u.z, 8, 200); run(w, 2); expect(u.hp).toBeLessThan(was) })
})
describe('fire and terrain', () => {
  const wood = (w) => { const g = w.s.g; for (let i = 0; i < g.tree.length; i++) { const x = i % w.g.W, z = Math.floor(i / w.g.W); if (g.tree[i] && x > 85 && z > 95 && g.tree[i + 1] && g.tree[i - 1] && g.tree[i + w.g.W] && g.tree[i - w.g.W] && g.tree[i + 2] && g.tree[i - 2]) return i } return -1 }
  it('woods hide an ambush until fire reveals it', () => {
    const w = yard(), i = wood(w), x = w.g.cx(i), z = w.g.cz(i), u = put(w, 'rifles', 1, x, z); u.hold = 1; u.still = 100; run(w, 1); const s = put(w, 'rifles', 0, x - 13, z); s.hold = 1; run(w, 2); expect(w.sees(0, u)).toBe(false)
    igniteAt(w, x, z, 6, 1); let seen = false; for (let k = 0; k < 400 && !seen; k++) { w.step(); seen = !u.dead && w.sees(0, u) } expect(seen).toBe(true); run(w, 14); expect(w.s.g.tree[i]).toBe(0); expect(u.dead || u.hp < u.mhp).toBeTruthy()
  })
  it('fire runs with the wind', () => { let along = 0, against = 0; for (let k = 0; k < 6; k++) { const w = yard({ seed: k + 1 }), i = wood(w); w.s.wx.k = 'freeze'; w.s.wx.k = 'thaw'; w.s.wx.k = 'clear'; w.s.wx.wx = 1; w.s.wx.wz = 0; w.s.g.tree.fill(0); for (let z = 96; z < 112; z++) for (let x = 70; x < 110; x++) if (w.m.kind[z * w.g.W + x] === 0) w.s.g.tree[z * w.g.W + x] = 100; igniteAt(w, 180, 208, 3, 1); run(w, 9); void i; for (let j = 0; j < w.g.N; j++) if (w.s.g.burnt[j] > 60 || w.s.g.fire[j]) { if (w.g.cx(j) > 184) along++; if (w.g.cx(j) < 176) against++ } } expect(along).toBeGreaterThan(against * 1.4) })
  it('a blown bridge sends an army the long way round, and can be repaired', () => {
    const w = yard(), b = w.s.bridges[0], m = w.m.bridges[0], u = put(w, 'rifles', 0, b.x + m.dx * 16, b.z + m.dz * 16), way = () => { const v = put(w, 'rifles', 0, u.x, u.z); w.step([{ p: 0, k: 'move', ids: [v.id], x: b.x - m.dx * 18, z: b.z - m.dz * 18 }]); let t = 0; while (t < 1600 && Math.hypot(v.x - (b.x - m.dx * 18), v.z - (b.z - m.dz * 18)) > 3) { w.step(); t++ } v.dead = 1; return t }
    u.hold = 1; const short = way(); expect(short).toBeLessThan(400); b.hp = 0; w.g.dirty = true; run(w, 1); expect(way()).toBeGreaterThan(short * 2)
    const e = put(w, 'engineer', 0, b.x + m.dx * 13, b.z + m.dz * 13); w.s.teams[0].res = [3000, 3000]; w.step([{ p: 0, k: 'span', ids: [e.id], id: 0 }]); run(w, 60); expect(b.hp).toBe(b.mhp); expect(way()).toBeLessThan(short * 1.3)
  })
  it('a blast sets off a loaded slope', async () => { const { explode } = await import('../src/sim/combat.js'), w = yard(), q = w.m.slabs[0]; explode(w, q.x, q.z, 5, 100, 'blast', { id: 0, team: 0, x: q.x, z: q.z }, {}); run(w, 1); expect(w.s.slides.length).toBe(1); const u = put(w, 'rifles', 1, q.x + q.dx * q.len * 0.8, q.z + q.dz * q.len * 0.8); u.hold = 1; run(w, 5); expect(u.dead || u.hp < u.mhp * 0.6).toBeTruthy(); run(w, 3); expect(w.s.g.rubble.some((v) => v > 0)).toBe(true) })
  it('melts snow walls in a thaw but not in the cold', () => { const w = yard({ a: 'drift' }), b = setupBuilding(w, 'snowwall', 0, 40, 100, 0, true); storm(w, 'freeze', 20); run(w, 20); expect(b.hp).toBe(b.mhp); storm(w, 'thaw', 90); run(w, 60); expect(b.hp < b.mhp * 0.5 || b.dead).toBeTruthy() })
  it('leaves wrecks that workers turn into iron', () => { const w = yard(), T = w.s.teams[0]; T.auto.work = 0; w.s.wrecks.push({ id: w.nextId(), x: T.x + 14, z: T.z, amt: 60, max: 60, t: 'truck', hd: 0 }); const u = w.s.units.find((e) => e.team === 0 && e.t === 'stoker'), was = T.got[0]; w.step([{ p: 0, k: 'salv', ids: [u.id], id: w.s.wrecks[0].id }]); run(w, 15); expect(T.got[0] - was).toBeGreaterThan(40) })
})
