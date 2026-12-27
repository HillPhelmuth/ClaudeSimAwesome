// The Long Winter, raids and base codes.
import { describe, expect, it } from 'vitest'
import { BASES } from '../src/content/bases.js'
import { daily } from '../src/modes/architect.js'
import { BUDGET, FORCE, decodeBase, encodeBase, okForce, points, total } from '../src/modes/basecode.js'
import { itemsOf } from '../src/modes/raid.js'
import { DAY, NIGHT, strength } from '../src/modes/survival.js'
import { Match, verify } from '../src/play/match.js'
import { World } from '../src/sim/world.js'
import { pack, unpack } from '../src/net/pack.js'

const winter = (f = 'foundry', o = {}) => new World({ map: 'valley', seed: 9, mode: { k: 'survival', hard: 2 }, teams: [{ f, ai: 3, ...o }, { f: 'rime', ally: 1, empty: 1, hero: null }] })
const run = (w, secs, each) => { const seen = []; for (let i = 0; i < secs * 20 && !w.s.over; i++) { w.step(); each?.(w); for (const e of w.ev) seen.push(e.k); w.ev.length = 0 } return seen }
describe('the Long Winter', () => {
  it('goes from day to night to day, sends creatures at night and melts what is left', () => {
    const w = winter(); const a = run(w, DAY + 62); expect(w.s.mode.dark).toBe(1); expect(a).toContain('dusk'); expect(a).toContain('nightfall')
    run(w, 6); const out = w.s.units.filter((u) => u.team === 1); expect(out.length).toBeGreaterThan(0); const got = w.s.teams[0].got[0]
    const b = run(w, NIGHT); expect(b).toContain('dawn'); expect(w.s.mode.day).toBe(2); expect(w.s.teams[0].got[0]).toBeGreaterThan(got); run(w, 60); expect(w.s.units.filter((u) => u.team === 1).length).toBe(0)
  })
  it('gets harder every night, and harder with more people', () => { for (let n = 1; n < 20; n++) expect(strength(n + 1, 1, 2)).toBeGreaterThan(strength(n, 1, 2)); expect(strength(5, 3, 2)).toBeGreaterThan(strength(5, 1, 2) * 1.5); expect(strength(5, 1, 3)).toBeGreaterThan(strength(5, 1, 1)) })
  it('brings something large every fifth night', () => { const w = winter(); w.s.mode.day = 5; w.s.mode.left = 1; w.s.mode.boss = 'glacier'; run(w, 40); expect(w.s.units.some((u) => u.t === 'glacier')).toBe(true) })
  it('is lost when the last main building falls', () => { const w = winter('drift', { ai: 0 }); run(w, 2); for (const b of w.s.blds) b.dead = 1; run(w, 3); expect(w.s.over).toBe(1); expect(w.s.winner).toBe(1) })
  it('carries on from a save exactly as if nothing had happened', () => { const w = winter('bloom'); run(w, 250); const v = new World(unpack(pack(w.save()))); run(w, 40); run(v, 40); expect(v.hash()).toBe(w.hash()) })
})

const base = (o = {}) => ({ f: 'foundry', plot: 'plotMarsh', name: 'Küste 3', items: [{ t: 'furnace', mod: '', rot: 0, cx: 34, cz: 28 }, { t: 'guntower', mod: '', rot: 0, cx: 30, cz: 34 }, ...Array.from({ length: 14 }, (_, i) => ({ t: 'steelwall', mod: i === 5 ? 'gate' : '', rot: 0, cx: 28 + i, cz: 38 })), { t: 'mine', mod: '', rot: 0, cx: 34, cz: 44 }, { t: 'rifles', mod: '', rot: 0, cx: 33, cz: 35 }], ...o })
const sorted = (l) => l.map((e) => `${e.t} ${e.mod} ${e.rot} ${e.cx} ${e.cz}`).sort()
const attack = (code, f = 'foundry', force = { rifles: 12, mortar: 4 }) => { const b = decodeBase(code); return { map: b.plot, seed: 7, mode: { k: 'raid', base: code, force }, teams: [{ f, start: 1, ally: 0, empty: 1 }, { f: b.f, hero: null, start: 0, ally: 1, empty: 1 }] } }
describe('base codes', () => {
  it('come back exactly as they went in', () => { const b = decodeBase(encodeBase(base())); expect(b.name).toBe('Küste 3'); expect(sorted(b.items)).toEqual(sorted(base().items)) })
  it('stay short enough to send', () => { for (const e of BASES) expect(e.code.length).toBeLessThan(420) })
  it('are refused when a single character is wrong', () => { const c = encodeBase(base()); let bad = 0; for (let i = 5; i < c.length; i++) { const d = c.slice(0, i) + (c[i] === 'A' ? 'B' : 'A') + c.slice(i + 1); try { decodeBase(d) } catch { bad++ } } expect(bad).toBeGreaterThanOrEqual(c.length - 6) })
  it('are refused when they cost too much, have no main building, or are nonsense', () => {
    expect(() => decodeBase(encodeBase(base({ items: [base().items[0], ...Array.from({ length: 30 }, (_, i) => ({ t: 'guntower', mod: '', rot: 0, cx: 4 + (i % 10) * 3, cz: 4 + Math.floor(i / 10) * 3 }))] })))).toThrow(/costs more/)
    expect(() => decodeBase(encodeBase(base({ items: base().items.slice(1) })))).toThrow(/main building/); for (const t of ['', 'CFB1.', 'CFB1.????', 'CFR1.abc', null, 'CFB1.' + 'A'.repeat(5000)]) expect(() => decodeBase(t)).toThrow()
  })
})
describe('raids', () => {
  it('put up every built-in base completely, within the budget', () => { expect(BASES.length).toBe(12); for (const e of BASES) { const b = decodeBase(e.code), w = new World(attack(e.code)); expect(total(b.items)).toBeLessThanOrEqual(BUDGET); expect(w.s.mode.lost).toBe(0) } })
  it('have a base of the day that is the same for everybody and different tomorrow', () => { const a = daily(20700); expect(daily(20700).code).toBe(a.code); expect(daily(20701).code).not.toBe(a.code); for (let d = 20702; d < 20708; d++) expect(new World(attack(daily(d).code)).s.mode.lost).toBe(0) })
  it('check the attacking force', () => { expect(okForce('foundry', { rifles: 5 })).toBe(true); expect(okForce('foundry', { rifles: Math.ceil(FORCE / points('rifles')) + 1 })).toBe(false); expect(okForce('foundry', { axe: 2 })).toBe(false); expect(okForce('drift', {})).toBe(false); expect(okForce('drift', { axe: -3, skier: 60 })).toBe(false); expect(() => new World(attack(BASES[0].code, 'foundry', { crawler: 30 }))).toThrow() })
  it('end after three minutes, and playing the record again gives the same stars', () => {
    const m = new Match(attack(BASES[0].code)); m.step([]); m.step([{ p: 0, k: 'amove', ids: m.w.s.units.filter((u) => u.team === 0).map((u) => u.id), x: 72, z: 60 }]); let n = 0; while (!m.w.s.over && n++ < 5000) m.step([])
    expect(m.w.s.over).toBe(1); expect(m.w.time).toBeLessThan(230); expect(m.w.s.mode.stars).toBeGreaterThan(0)
    const rec = JSON.parse(JSON.stringify(m.record())), r = verify(rec); expect(r.ok).toBe(true); expect(r.w.s.mode.stars).toBe(m.w.s.mode.stars); rec.log[0][1][0].x = 60; expect(verify(rec).ok).toBe(false)
  })
  it('hide the traps from the attacker', () => { const w = new World(attack(encodeBase(base()))), t = w.s.blds.find((b) => b.trap); expect(t).toBeTruthy(); expect(w.sees(0, t)).toBe(false) })
  it('let the workshop build only what the points allow, and give them back', () => {
    const w = new World({ map: 'plotMarsh', seed: 1, mode: { k: 'plan' }, teams: [{ f: 'foundry', empty: 1, hero: null }] }), h = w.s.blds[0], go = (c) => w.step([{ p: 0, ...c }]); expect(w.s.teams[0].res[0]).toBe(BUDGET)
    go({ k: 'place', t: 'guntower', cx: h.cx - 5, cz: h.cz + 6 }); expect(w.s.blds.length).toBe(2); go({ k: 'place', t: 'guntower', cx: h.cx, cz: 60 }); expect(w.s.blds.length).toBe(2); go({ k: 'station', t: 'rifles', x: h.x, z: h.z + 14 }); w.step(); w.step(); w.step(); w.step(); expect(w.s.teams[0].res[0]).toBe(BUDGET - points('guntower') - points('rifles')); expect(itemsOf(w).length).toBe(3)
    for (let i = 0; i < 60; i++) go({ k: 'station', t: 'crawler', x: h.x + 10, z: h.z + 16 }); expect(total(itemsOf(w))).toBeLessThanOrEqual(BUDGET); go({ k: 'sell', ids: [...w.s.units, ...w.s.blds].map((e) => e.id) }); for (let i = 0; i < 5; i++) w.step(); expect(w.s.blds.length).toBe(1); expect(w.s.teams[0].res[0]).toBe(BUDGET)
  })
})
