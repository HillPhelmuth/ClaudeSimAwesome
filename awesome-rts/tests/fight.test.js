import { describe, expect, it } from 'vitest'
import { damage } from '../src/sim/combat.js'
import { setupBuilding } from '../src/sim/build.js'
import { put, rich, run, yard } from './helpers.js'

const at = { x: 60, z: 200 } // level ground inside the first base
const duel = (a, b, o = {}) => { const w = yard(o); const A = put(w, a, 0, at.x, at.z, { hd: 0 }), B = put(w, b, 1, at.x, at.z + (o.gap ?? 6), { hd: Math.PI }); return { w, A, B } }

describe('hits', () => {
  it('hurts more from the side and most from behind', () => {
    const w = yard(), hit = (dx, dz) => { const t = put(w, 'shield', 1, at.x, at.z, { hd: 0 }), was = t.hp; damage(w, t, 100, 'blade', { id: 0, team: 0, x: at.x + dx, z: at.z + dz }); t.dead = 1; return was - t.hp }
    const front = hit(0, 8), side = hit(8, 0), back = hit(0, -8)
    expect(front).toBeLessThan(side * 0.5); expect(side).toBeLessThan(back)
  })
  it('gives high ground more damage and reach', () => {
    const w = yard(), lvl = w.m.lvl, kind = w.m.kind; let hi = -1, lo = -1; for (let i = 0; i < lvl.length; i++) { if (kind[i] !== 0) continue; if (lvl[i] === 1 && hi < 0) hi = i; if (lvl[i] === 0 && lo < 0) lo = i }
    const g = w.g, U = put(w, 'rifles', 0, g.cx(hi), g.cz(hi)), D = put(w, 'rifles', 0, g.cx(lo), g.cz(lo)), h = (S, T) => { const t = put(w, 'nibblers', 1, g.cx(T), g.cz(T), { hd: 0 }), was = t.hp; damage(w, t, 20, 'shot', { id: S.id, team: 0, x: t.x, z: t.z + 9 }); t.dead = 1; return was - t.hp }
    expect(h(U, lo)).toBeGreaterThan(h(D, lo) * 1.15); expect(h(D, hi)).toBeLessThan(h(U, hi) * 0.85)
  })
  it('lets braced rifles stop a charge that breaks them otherwise', () => {
    const fight = (brace) => { const w = yard({ b: 'drift' }), R = [0, 1, 2].map((i) => put(w, 'rifles', 0, 50 + i * 3, 200, { hd: 0 })), L = [0, 1, 2].map((i) => put(w, 'lancer', 1, 50 + i * 3, 228, { hd: Math.PI })); w.step([{ p: 1, k: 'cast', slot: 0, ids: L.map((u) => u.id) }, { p: 1, k: 'atk', ids: L.map((u) => u.id), id: R[1].id }]); run(w, 1); if (brace) w.step([{ p: 0, k: 'cast', slot: 0, ids: R.map((u) => u.id) }]); run(w, 5); const sum = (l) => l.reduce((n, u) => n + Math.max(0, u.hp) / u.mhp, 0); return sum(R) - sum(L) }
    expect(fight(true)).toBeGreaterThan(fight(false) + 0.4)
  })
  it('marks where a shell will land and lets people walk away from it', () => {
    const { w, B } = duel('mortar', 'rifles', { gap: 26 }); B.hold = 1; for (let i = 0; i < 200 && !w.s.shots.length; i++) w.step(); const s = w.s.shots[0]; expect(s.k).toBe('arc'); expect(s.N).toBeGreaterThan(20)
    const was = B.hp; w.step([{ p: 1, k: 'move', ids: [B.id], x: s.tx + 14, z: s.tz }]); while (w.s.shots.includes(s)) w.step(); expect(B.hp).toBeGreaterThan(was - 30)
  })
})
describe('walls', () => {
  const wall = (w, mod, team = 0) => { const out = []; for (let x = 24; x < 34; x++) out.push(setupBuilding(w, 'steelwall', team, x, 105, 0, true, { mod })); return out }
  it('opens a gate for its own side only', () => {
    const w = yard(), b = wall(w, 'gate'); for (const s of b) for (const c of s.cells) w.g.gate[c] = 1; w.g.dirty = true; run(w, 1)
    expect(w.g.cost(0, 0)[b[0].cells[0]]).toBeGreaterThan(0); expect(w.g.cost(0, 0)[b[0].cells[0]]).toBeLessThan(20); expect(w.g.cost(0, 1)[b[0].cells[0]]).toBeGreaterThan(20)
  })
  it('protects a squad on a firing step', () => {
    const w = yard(), b = wall(w, 'step'), u = put(w, 'rifles', 0, 56, 206); w.step([{ p: 0, k: 'perch', ids: [u.id], id: b[4].id }]); run(w, 4); expect(u.perch).toBeTruthy()
    const low = put(w, 'rifles', 0, 60, 200), hit = (t) => { const was = t.hp; damage(w, t, 60, 'shot', { id: 0, team: 1, x: t.x, z: t.z + 12 }); return was - t.hp }; expect(hit(u)).toBeLessThan(hit(low) * 0.65)
  })
  it('scratches whoever hits spikes', () => { const w = yard(), b = wall(w, 'spikes'), n = put(w, 'axe', 1, 57, 207.5); w.step([{ p: 1, k: 'atk', ids: [n.id], id: b[4].id }]); run(w, 4); expect(n.hp).toBeLessThan(n.mhp) })
  it('makes glazed walls tougher until it thaws', () => {
    const w = yard(), [a, b] = wall(w, ''); b.mod = 'glaze'; const src = { id: 0, team: 1, x: 50, z: 260 }; damage(w, a, 100, 'crush', src); damage(w, b, 100, 'crush', src); expect(b.hp).toBeGreaterThan(a.hp); w.s.wx.k = 'thaw'; run(w, 12); expect(b.mod).toBe('')
  })
  it('lays a dragged line edge to edge and pays for each piece', () => { const w = rich(yard()), T = w.s.teams[0], was = T.res[0]; w.step([{ p: 0, k: 'wall', t: 'steelwall', x0: 24, z0: 90, x1: 31, z1: 94 }]); const n = w.s.blds.filter((b) => b.t === 'steelwall').length; expect(n).toBe(12); expect(was - T.res[0]).toBeCloseTo(144, 0) })
})
describe('traps', () => {
  it('stay hidden until a trap finder is close, and go off under an enemy', () => {
    const w = yard(), m = setupBuilding(w, 'mine', 0, 82, 97, 0, true); m.hid = 1; const e = put(w, 'rifles', 1, 165, 208); run(w, 1); expect(w.sees(1, m)).toBe(false)
    const f = put(w, 'engineer', 1, 167, 203); f.hold = e.hold = 1; run(w, 1); expect(w.sees(1, m)).toBe(true); w.step([{ p: 1, k: 'move', ids: [e.id], x: 165, z: 195 }]); run(w, 4); expect(w.ent(m.id)).toBeUndefined(); expect(e.hp).toBeLessThan(e.mhp * 0.7)
  })
})
describe('abilities', () => {
  it('Burrowers bite hard out of hiding', () => {
    const bite = (hide) => { const w = yard({ a: 'bloom' }), b = put(w, 'burrower', 0, 164, 194), t = put(w, 'shield', 1, 164, 206, { hd: Math.PI }); if (hide) { w.step([{ p: 0, k: 'cast', slot: 0, ids: [b.id] }]); run(w, 3); expect(w.sees(1, b)).toBe(false) } t.hold = 1; w.step([{ p: 0, k: 'atk', ids: [b.id], id: t.id }]); for (let i = 0; i < 200 && t.hp === t.mhp; i++) w.step(); return t.mhp - t.hp }
    expect(bite(true)).toBeGreaterThan(bite(false) * 2)
  })
  it('smoke blocks sight', () => { const w = yard(), a = put(w, 'rifles', 0, 164, 196), e = put(w, 'rifles', 1, 164, 214); a.hold = e.hold = 1; run(w, 0.3); expect(w.sees(0, e)).toBe(true); w.s.zones.push({ id: w.nextId(), k: 'smoke', x: 164, z: 205, r: 7, t: w.s.tick + 400, team: 0, ally: 0 }); run(w, 2); expect(e.dead || a.dead).toBeFalsy(); expect(w.sees(0, e)).toBe(false) })
  it('every ability can be used without breaking anything', async () => {
    const { ABILITIES, HERO_ABILITIES } = await import('../src/content/abilities.js'), { UNITS } = await import('../src/content/units.js')
    for (const t in UNITS) { const d = UNITS[t]; if ((!d.ab && !d.hero) || d.boss) continue; const w = rich(yard({ a: d.f === 'rime' ? 'foundry' : d.f, b: 'drift' })), T = w.s.teams[0]; if (d.hero) { T.hero.lv = 10; T.hero.t = t } const u = put(w, t, 0, 60, 206); for (let i = 0; i < 5; i++) put(w, 'axe', 1, 58 + i * 2, 216); run(w, 0.5)
      for (let s = 0; s < (d.hero ? 4 : 1); s++) { const k = d.hero ? HERO_ABILITIES[t][s] : d.ab, was = u.abs ? u.abs[s] : u.ab; if (u.dead) break; expect(ABILITIES[k], k).toBeTruthy(); w.step([{ p: 0, k: 'cast', slot: s, ids: [u.id], x: 60, z: 214 }]); run(w, 2.5); if (!u.dead) expect(u.abs ? u.abs[s] : u.ab, `${t} ${k}`).toBeGreaterThan(was) } run(w, 3) }
  })
})
