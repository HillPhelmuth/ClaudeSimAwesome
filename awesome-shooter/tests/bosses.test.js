import { describe, expect, it } from 'vitest'
import { Level } from '../src/levels/builder.js'
import { bodyMid, damage, toWorld } from '../src/sim/anatomy.js'
import { at, cmd, face, run, world } from './helpers.js'

const hall = () => { const L = new Level('b', 'b', ''); L.dig([-26, 0, -26, 26, 30, 26], 'engine').start([0, 0, 18], 0); return L.done() }
const setup = (type, seed = 2) => { const w = world({ level: hall(), seed }); const p = at(w, 0, 0, 18); const e = w.add(type, [0, 0, 0], { awake: true, yaw: Math.PI }); w.boss = e; return { w, p, e } }

describe.each(['bellfounder', 'mother'])('%s', (type) => {
  it('warns before every attack and uses more than one', () => {
    const { w, p, e } = setup(type), told = new Set(); let gap = Infinity, last = null; p.maxHp = p.hp = 1e5
    for (let i = 0; i < 120 * 45; i++) { w.step(cmd(face(w, bodyMid(e)))); for (const q of w.events) { if (q.type_ === 'tell' && q.e === e) { told.add(q.act); last = w.time } if (q.type_ === 'hurt' && last !== null && gap === Infinity) gap = w.time - last } w.events = [] }
    expect(told.size).toBeGreaterThan(2); expect(gap).toBeGreaterThan(0.25)
  })
  it('goes through its phases, calls for help, and dies', () => {
    const { w, p, e } = setup(type); p.god = true; let help = 0, phases = 0, t = 0
    for (let i = 0; i < 120 * 100 && !e.dead; i++) { const sel = i % 200 < 100 ? 3 : 2, a = (i / 120) * 0.5; if (i % 60 === 0) { p.pos = [Math.sin(a) * 11, 0, Math.cos(a) * 11]; p.vel = [0, 0, 0] } w.step(cmd({ sel, fire: true, ...face(w, bodyMid(e)) })); for (const q of w.events) { if (q.type_ === 'phase') phases++; if (q.type_ === 'spawn') help++ } w.events = []; t = w.time }
    expect(e.dead).toBe(true); expect(phases).toBe(2); expect(help).toBeGreaterThan(5); expect(t).toBeGreaterThan(12)
    run(w, 0.1); expect(w.enemies.filter((q) => q.minion && !q.dead && !q.ghost).length).toBe(0)
  })
})
describe('the Mother Engine', () => {
  it('has a beam you can jump', () => {
    for (const hop of [true, false]) {
      const { w, p, e } = setup('mother'); at(w, 0, 0, 12); p.maxHp = p.hp = 1000; let hurt = 0
      e.def = { ...e.def, think: (W, q) => { if (!q.act && !q.did) { q.did = true; q.act = { name: 'sweep', t: 0, fired: 0, a: q.def.acts.sweep }; q.def.acts.sweep.start(W, q) } } }
      for (let i = 0; i < 120 * 6; i++) { const b = e.mem.beam, n = b ? Math.abs((((b.a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) : 9, close = b?.hot && Math.min(n, 2 * Math.PI - n) < 0.55; w.step(cmd({ jumpP: hop && !!close && p.grounded, yaw: 0 })); for (const q of w.events) if (q.type_ === 'hurt' && q.kind === 'beam') hurt++; w.events = [] }
      if (hop) expect(hurt).toBe(0); else expect(hurt).toBeGreaterThan(0)
    }
  })
  it('loses an attack with its arms', () => {
    const { w, e } = setup('mother'); for (const id of ['gunR', 'gunL', 'armR', 'armL']) damage(w, e, 900, { src: 'player', part: id, pos: toWorld(e, e.def.parts[id].at), dir: [0, 0, -1], kind: 'bullet' })
    const told = new Set(); w.player.god = true; for (let i = 0; i < 120 * 40; i++) { w.step(cmd()); for (const q of w.events) if (q.type_ === 'tell' && q.e === e) told.add(q.act); w.events = [] }
    expect(told.has('fan')).toBe(false); expect(told.has('mortar')).toBe(false); expect(told.has('sweep')).toBe(true)
  })
})
