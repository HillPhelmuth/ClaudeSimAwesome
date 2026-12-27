// Every lesson, played by somebody who does exactly what the text says. If a step cannot be done, this finds it.
import { describe, expect, it } from 'vitest'
import { LESSONS, Lesson } from '../src/play/lessons.js'
import { Match } from '../src/play/match.js'
import { canPlace } from '../src/sim/build.js'
import { UNITS } from '../src/content/units.js'
import { BUILDINGS } from '../src/content/buildings.js'

function pupil(id) {
  const d = LESSONS.find((l) => l.id === id), m = new Match(d.opts), g = { match: m, get w() { return m.w }, sel: new Set(), groups: Array.from({ length: 10 }, () => []), panel: '', store: { get: () => ({ panel: g.panel }) }, scene: { to: { x: d.at[0], z: d.at[1], dist: 52 } } }, L = new Lesson(id, m.w), w = m.w
  const ids = (t) => w.s.units.filter((u) => u.team === 0 && !u.dead && (!t || [t].flat().includes(u.t))).map((u) => u.id), one = (t) => w.s.blds.find((b) => b.team === 0 && b.t === t && b.done)?.id, send = (c) => m.send(c)
  // run until the step has moved on; `f` is called every half second and may repeat orders, as people do
  const step = (n, f, secs = 120) => { expect(L.i, `${id} should be at step ${n + 1}: ${L.step?.say}`).toBe(n); for (let t = 0; t < secs * 20; t++) { if (t % 10 === 0) f?.(t); const q = m.queue; m.queue = []; m.step(q); w.ev.length = 0; if (t % 4 === 0 && L.look(g)) return } throw new Error(`${id}, step ${n + 1} was never finished: ${d.steps[n].say}`) }
  // the nearest free place to a point
  const near = (t, x, z, unit = 0) => { let best = null, bd = 1e9; const B = BUILDINGS[t]; for (let cz = Math.floor(z / 2) - 12; cz < z / 2 + 12; cz++) for (let cx = Math.floor(x / 2) - 12; cx < x / 2 + 12; cx++) { const D = Math.hypot(cx + B.w / 2 - x / 2, cz + B.h / 2 - z / 2); if (D < bd && canPlace(w, 0, t, cx, cz, 0, unit) === true) { bd = D; best = { cx, cz } } } expect(best, `a place for ${t}`).toBeTruthy(); return best }
  L.look(g); return { g, w, L, d, ids, one, send, step, near, once: (f) => (t) => { if (t === 0) f() } }
}
const finish = (P) => { expect(P.L.over).toBe(true); expect(P.L.i).toBe(P.d.steps.length) }

describe('lessons', () => {
  it('names only keys that exist', () => { for (const l of LESSONS) for (const s of l.steps) for (const k of s.say.match(/\[(\w+)\]/g) ?? []) expect(['up', 'down', 'left', 'right', 'hero', 'doctrine', 'economy', 'Ctrl', '1']).toContain(k.slice(1, -1)) })
  it('First steps', () => {
    const P = pupil('first'), { g, step, send, ids, once } = P; step(0, once(() => { g.scene.to.x += 30 })); step(1, once(() => { g.scene.to.dist += 20 })); step(2, once(() => g.sel.add(ids()[0]))); step(3, once(() => ids().forEach((i) => g.sel.add(i)))); step(4, once(() => send({ k: 'move', ids: ids(), x: 86, z: 26 }))); step(5, once(() => send({ k: 'move', ids: ids(), x: 80, z: 40, face: 1, wide: 24 }))); step(6, once(() => { g.groups[1] = ids() })); step(7, once(() => send({ k: 'amove', ids: ids(), x: 30, z: 86 }))); finish(P); expect(ids().length).toBeGreaterThan(3)
  })
  it('The Foundry', () => {
    const P = pupil('foundry'), { g, w, step, send, ids, one, near, once } = P; step(0, once(() => { g.panel = 'economy' })); step(1, once(() => send({ k: 'place', t: 'relay', ...near('relay', 70, 142) }))); step(2, once(() => send({ k: 'place', t: 'depot', ...near('depot', 90, 132) }))); step(3, once(() => send({ k: 'gather', ids: ids('stoker').slice(0, 3), id: w.s.nodes.findIndex((n) => n.x === 96 && n.z === 124) })))
    step(4, once(() => send({ k: 'train', id: one('depot'), t: 'truck', n: 1 }))); step(5, once(() => send({ k: 'place', t: 'barracks', ...near('barracks', 50, 156) }))); step(6, once(() => send({ k: 'train', id: one('barracks'), t: 'rifles', n: 1 }))); const at = near('steelwall', 60, 150); step(7, once(() => send({ k: 'wall', t: 'steelwall', x0: at.cx, z0: at.cz, x1: at.cx, z1: at.cz + 6 }))); step(8, once(() => send({ k: 'module', ids: [one('steelwall')], mod: 'gate' }))); finish(P); expect(w.time).toBeLessThan(330)
  })
  it('Fighting well', () => {
    const P = pupil('command'), { g, w, step, send, ids, once } = P, army = ['voss', 'rifles', 'shield', 'mortar'], foe = () => w.s.units.filter((u) => u.team === 1 && !u.dead)
    step(0, once(() => g.sel.add(ids('voss')[0]))); step(1, once(() => send({ k: 'learn', i: 0 }))); step(2, (t) => { if (t === 0) send({ k: 'cast', ids: ids('voss'), slot: 0, x: 96, z: 84 }); if (t === 160) send({ k: 'amove', ids: ids(army), x: 96, z: 84 }) })
    step(3, (t) => { if (t === 0) { send({ k: 'amove', ids: ids(['shield', 'mortar']), x: 92, z: 78 }); send({ k: 'move', ids: ids(['rifles', 'voss']), x: 116, z: 54 }); send({ k: 'amove', ids: ids(['rifles', 'voss']), x: 102, z: 54, q: 1 }) } if (t > 500 && t % 100 === 0 && foe()[0]) send({ k: 'atk', ids: ids(army), id: foe()[0].id }) })
    step(4, (t) => { const f = foe()[0], r = w.ent(ids('rifles')[0]); if (t === 0) send({ k: 'move', ids: ids(army), x: r.x, z: r.z, face: -1.6, wide: 20 }); if (f && Math.hypot(f.x - r.x, f.z - r.z) < 22) send({ k: 'cast', ids: ids('rifles'), slot: 0 }); if (t % 200 === 199 && f) send({ k: 'amove', ids: ids(army), x: f.x, z: f.z }) }); step(5, once(() => send({ k: 'amove', ids: ids(army), x: 100, z: 44 }))); step(6, once(() => send({ k: 'pivot' }))); finish(P)
  })
  it('The winter', () => {
    const P = pupil('winter'), { w, step, send, ids, near, once } = P, foe = () => w.s.units.filter((u) => u.team === 1 && !u.dead); step(0, once(() => send({ k: 'move', ids: ids(), x: 111, z: 180 }))); step(1, (t) => { if (t % 200 === 0) send({ k: 'move', ids: ids(), x: 172, z: 200 }) }); expect(ids().length).toBeGreaterThan(6)
    step(2, (t) => { if (t === 0) { send({ k: 'move', ids: ids(['flamer', 'rifles', 'engineer']), x: 196, z: 112 }) } if (t > 300 && t % 60 === 0) for (const id of ids('flamer')) send({ k: 'cast', ids: [id], slot: 0, x: 184, z: 94 }); if (t > 900 && t % 100 === 0 && foe()[0]) send({ k: 'amove', ids: ids('rifles'), x: foe()[0].x, z: foe()[0].z }) }, 160)
    step(3, (t) => { if (t % 200 === 0) send({ k: 'place', t: 'mine', ids: ids('engineer'), ...near('mine', 200, 124) }) }); step(4, once(() => send({ k: 'move', ids: ids(), x: 200, z: 150 }))); step(5, (t) => { if (t % 300 === 0) send({ k: 'cast', ids: ids('engineer'), slot: 0, x: 146, z: 144 }) }); finish(P)
  })
  it('The Drift Clans', () => {
    const P = pupil('drift'), { w, step, send, ids, one, near, once } = P, sled = () => w.s.units.find((u) => u.team === 0 && u.pack); step(0, once(() => send({ k: 'train', id: one('hearth'), t: 'lodge', n: 1 }))); step(1, once(() => { const u = sled(); send({ k: 'deploy', id: u.id, ...near('lodge', 60, 130, u.id) }) })); step(2, once(() => send({ k: 'train', id: one('tradesled'), t: 'caravan', n: 1 }))); step(3, once(() => send({ k: 'train', id: one('lodge'), t: 'skier', n: 2 }))); step(4, once(() => send({ k: 'pack', ids: [one('lodge')] })))
    step(5, (t) => { const f = w.s.units.find((u) => u.team === 1), l = w.ent(ids('lancer')[0]); if (!f || !l) return; if (t % 100 === 0) send({ k: 'atk', ids: ids('lancer'), id: f.id }); if (Math.hypot(f.x - l.x, f.z - l.z) < 26) send({ k: 'cast', ids: ids('lancer'), slot: 0 }) }); finish(P); expect(w.time).toBeLessThan(330)
  })
  it('The Bloom', () => {
    const P = pupil('bloom'), { w, step, send, ids, one, near, once } = P; step(0, once(() => send({ k: 'place', t: 'node', ...near('node', 56, 146) }))); step(1, once(() => send({ k: 'place', t: 'pod', ...near('pod', 46, 134) }))); step(2, once(() => send({ k: 'strain', id: one('pod'), t: 'nibblers' }))); step(3, once(() => send({ k: 'rally', ids: [one('pod')], x: 60, z: 128 }))); step(4, once(() => send({ k: 'amove', ids: ids('nibblers'), x: 74, z: 118 }))); step(5, once(() => send({ k: 'place', t: 'digester', ...near('digester', 54, 134) })))
    step(6, (t) => { if (t % 300 === 0) { const a = (t / 300) * 1.7, c = w.s.blds.filter((b) => b.team === 0 && b.t === 'node').at(-1); try { send({ k: 'place', t: 'node', ...near('node', (c?.x ?? 40) + 14 * Math.sin(a), (c?.z ?? 144) + 14 * Math.cos(a)) }) } catch { /* next time */ } } }, 200); finish(P); expect(w.time).toBeLessThan(330)
  })
  it('survives somebody who skips everything', () => { for (const l of LESSONS) { const P = pupil(l.id); while (!P.L.over) { if (P.L.step.at) expect(P.L.where(P.w), `${l.id}: a mark for “${P.L.step.say.slice(0, 40)}”`).toBeTruthy(); for (let i = 0; i < 30; i++) { P.g.match.step([]); P.w.ev.length = 0; P.L.step.tick?.(P.w, P.g, P.L) } P.L.next(P.g) } } })
  it('can start at any step', () => { const ask = { foundry: { 4: 'depot', 6: 'barracks', 8: 'steelwall' }, winter: { 4: 'mine' }, drift: { 3: 'lodge', 4: 'lodge' }, bloom: { 2: 'pod' } }; for (const [id, S] of Object.entries(ask)) for (const [n, t] of Object.entries(S)) { const P = pupil(id); while (P.L.i < +n) P.L.next(P.g); expect(P.one(t), `${id} step ${n} needs a ${t}`).toBeTruthy() } })
  it('speaks only of units and buildings that exist', () => { for (const id of ['stoker', 'truck', 'engineer', 'flamer', 'lancer', 'nibblers']) expect(UNITS[id]).toBeTruthy() })
})
