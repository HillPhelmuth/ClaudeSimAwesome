import { bodyMid, toWorld } from '../anatomy.js'
import { begin, chase, gap, leap, lob, look, lost, strike, targetVel } from './common.js'
import { HUMAN } from './penitent.js'

// The Bellfounder: smith of the shaft. Its belly is a furnace; only while it pours does the door stand open.
const pool = (e) => ({ r: 3.1, t: 6, dmg: 8, type: 'bellfounder', owner: e })
export const pouring = (e) => e.act?.name === 'pour' && e.act.t > 0.35
export default (kill) => ({
  name: 'The Bellfounder', hp: 3400, r: 1.5, h: 5.2, big: true, heavy: true, boss: true, gibAt: 1, turn: 3.6, painAt: 9, accel: 34, bound: 4.4,
  parts: { ...HUMAN(2.9, 420), head: { at: [0, 4.55, 0.35], r: 0.62, mult: 1.5 }, torso: { at: [0, 3.1, 0], r: 1.25 }, legR: { at: [0.5, 1.1, 0], r: 0.6 }, legL: { at: [-0.5, 1.1, 0], r: 0.6 }, belly: { at: [0, 2.65, 0.85], r: 0.78, mult: 2.4, weak: true } },
  guard: (w, e, d, o) => (o.part === 'belly' && !pouring(e) ? d * 0.25 : d),
  acts: {
    slam: { wind: 0.8, dur: 1.9, lock: 0.7, shots: 3, every: 0.42, rest: [0.7, 1.3], fire: (w, e, i) => { if (i > e.phase) return; const c = toWorld(e, [0, 0, 2.6]); if (i === 0) strike(w, e, 5.4, 24, { knock: 17, up: 7, arc: 0 }); w.level.shock([c[0], e.pos[1], c[2]], { owner: e, max: 30, speed: 17, dmg: 17 }) } },
    pour: { wind: 1, dur: 3, shots: 7, every: 0.24, rest: [0.9, 1.5], fire: (w, e, i) => { if (i > 3 + e.phase * 2) return; const o = toWorld(e, [0, 3.2, 1.7]), t = e.target, v = targetVel(t), k = i === 0 ? 0.6 : 0.3, a = w.rng.range(0, 6.28), R = i === 0 ? 0 : w.rng.range(2, 7), to = [t.pos[0] + v[0] * k + Math.cos(a) * R, t.pos[1], t.pos[2] + v[2] * k + Math.sin(a) * R]; w.shoot({ kind: 'lob', owner: e, pos: o, vel: lob(w, o, to, 22, 4.5), grav: 22, dmg: 14, r: 0.42, life: 6, pool: pool(e) }) } },
    toss: { wind: 0.75, dur: 1.4, rest: [0.6, 1.2], fire: (w, e) => { const o = toWorld(e, [lost(e, 'armL') ? 1.3 : -1.3, 4.6, 1]), t = e.target, v = targetVel(t), to = [t.pos[0] + v[0] * 0.55, t.pos[1] + 0.3, t.pos[2] + v[2] * 0.55]; w.shoot({ kind: 'shell', owner: e, pos: o, vel: lob(w, o, to, 24, 2.2), grav: 24, dmg: 22, splash: 62, blast: 4.4, r: 0.62, life: 6, knock: 12 }) } },
    // It lands where you stood when it left the ground.
    vault: { wind: 0.7, dur: 2.4, lock: 0.95, rest: [0.7, 1.4], fire: (w, e) => { const t = e.target.pos; leap(e, [t[0], Math.max(t[1], e.pos[1] - 1), t[2]], 5); e.mem.air = true } },
  },
  landed(w, e) { if (!e.mem.air) return; e.mem.air = false; strike(w, e, 4.4, 24, { knock: 16, up: 8, arc: -1 }); w.level.shock([...e.pos], { owner: e, max: 24, speed: 16, dmg: 16 }); w.emit('slam', { pos: [...e.pos] }) },
  lost(w, e, part) { if (part.startsWith('arm')) { w.director.release(e); e.stun = 1.6 } },
  tick(w, e) {
    const p = e.hp < e.max * 0.33 ? 2 : e.hp < e.max * 0.66 ? 1 : 0
    if (p <= e.phase) return
    e.phase = p; w.director.release(e); e.stun = 1.4; w.emit('phase', { e, n: p, pos: bodyMid(e) })
    summon(w, e, p === 1 ? ['penitent', 'penitent', 'penitent', 'penitent', 'penitent', 'martyr'] : ['penitent', 'penitent', 'penitent', 'ratchet', 'ratchet', 'martyr', 'martyr'], 12)
  },
  died: (w) => { for (const q of w.enemies) if (q.minion && !q.dead) kill(w, q, { src: null, kind: 'env', dir: [0, 1, 0] }) },
  think(w, e) {
    const g = gap(e), arms = !(lost(e, 'armL') && lost(e, 'armR')), up = e.target.pos[1] - e.pos[1]
    if (e.cool <= 0) {
      const r = w.rng.next()
      if (g < 6.5 && Math.abs(up) < 2.5 && begin(w, e, 'slam')) return
      if (g > 8 && r < 0.3 && begin(w, e, 'vault')) return
      if (r < 0.62 && begin(w, e, 'pour')) return
      if (arms && e.see && begin(w, e, 'toss')) return
      if (g < 13 && Math.abs(up) < 1.5 && begin(w, e, 'slam')) return
    }
    if (g < 4 && e.see) look(w, e); else chase(w, e, 6 + e.phase)
  },
})
// Helpers come in around the arena, on walkable ground, out of your face. They pay out health.
export function summon(w, e, list, R) {
  list.forEach((type, i) => {
    for (let k = 0; k < 14; k++) {
      const a = (i / list.length + w.rng.next() * 0.12 + k * 0.07) * 6.283, r = R * (1 - k * 0.04), n = w.nav.find(e.pos[0] + Math.cos(a) * r, e.pos[1] + 2, e.pos[2] + Math.sin(a) * r, 8, 2)
      if (!n || Math.hypot(n.x - w.player.pos[0], n.z - w.player.pos[2]) < 5 || w.level.unsafe([n.x, n.y + 0.2, n.z])) continue
      const q = w.level.arrive([type, n.x, n.y, n.z], e.arena, i * 0.15); q.minion = true; return
    }
  })
}
