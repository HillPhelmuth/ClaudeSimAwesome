import { bodyMid, damage, toWorld } from '../anatomy.js'
import { dist, norm, sub } from '../vec.js'
import { aimPoint, begin, chase, gap, lead, look, strike } from './common.js'
import { HUMAN } from './penitent.js'

// Bellringer: the heavy. Its slam sends a ring along the floor that you have to jump. Plates soak most of what hits them
// until they break off. It is too heavy to be kicked, hooked close or stopped.
export default (kill) => ({
  name: 'Bellringer', hp: 720, r: 0.95, h: 3.3, big: true, heavy: true, gibAt: 120, turn: 3.2, painAt: 0.3, accel: 28, bound: 2.6,
  parts: { ...HUMAN(1.86, 260), head: { at: [0, 2.95, 0.18], r: 0.36, hp: 230, mult: 2, armor: 6 }, torso: { at: [0, 1.95, 0], r: 0.78 }, plateF: { at: [0, 2.0, 0.42], r: 0.66, hp: 60, plate: true, armor: 5 }, plateB: { at: [0, 2.05, -0.45], r: 0.62, hp: 60, plate: true, armor: 5 } },
  acts: {
    slam: { wind: 0.85, dur: 1.55, lock: 0.7, rest: [1, 2], fire: (w, e) => { const c = toWorld(e, [0, 0, 1.6]); strike(w, e, 3.4, 18, { knock: 14, up: 6, arc: 0 }); w.level.shock([c[0], e.pos[1], c[2]], { owner: e, max: 19, speed: 15, dmg: 17 }) } },
    charge: {
      wind: 0.65, dur: 2, lock: 0.9, cost: 2, rest: [1.4, 2.4], start: (w, e) => { e.mem.hit = false }, fire: (w, e) => { const q = sub(e.target.pos, e.pos), L = Math.hypot(q[0], q[2]) || 1; e.mem.run = [q[0] / L, q[2] / L] },
      during: (w, e) => {
        const r = e.mem.run
        if (!e.act.fired || !r) return
        e.want = [r[0] * 15, r[1] * 15]
        if (e.act.t > 0.95 && Math.hypot(e.vel[0], e.vel[2]) < 3) { w.emit('slam', { pos: bodyMid(e) }); w.director.release(e); e.stun = 1.1; e.cool = 1.2; e.mem.run = null; return }
        const t = e.target, c = aimPoint(t, w)
        if (!e.mem.hit && Math.hypot(c[0] - e.pos[0], c[2] - e.pos[2]) < e.r + 0.95 && Math.abs(c[1] - e.pos[1] - 1.4) < 2.2) { e.mem.hit = true; const n = norm([r[0], 0, r[1]]); if (t === w.player) { if (w.hurt(20, { from: bodyMid(e), src: e, kind: 'melee' })) { t.vel[0] += n[0] * 19; t.vel[2] += n[2] * 19; t.vel[1] = 8; t.grounded = false } } else damage(w, t, 90, { src: e, dir: n, pos: c, kind: 'melee', knock: 16 }); w.emit('strike', { pos: c, big: true }) }
        for (const q of w.enemies) if (q !== e && !q.dead && !q.def.heavy && q !== t && dist(q.pos, e.pos) < e.r + q.r + 0.4) { q.vel[0] += r[0] * 6; q.vel[2] += r[1] * 6; q.vel[1] = 4; q.grounded = false }
      },
    },
    toll: { wind: 0.7, dur: 1.5, shots: 3, every: 0.2, rest: [1.6, 2.6], fire: (w, e, i) => { const o = toWorld(e, [0.9, 2.4, 0.8]); w.shoot({ kind: 'orb', owner: e, pos: o, vel: lead(w, o, e.target, 24, i * 0.4).map((v) => v * 24), dmg: 13, r: 0.34, life: 5, knock: 6 }) } },
  },
  lost(w, e, part, o) { if (part === 'head' && !e.dead) { e.hp = 0; kill(w, e, o) } else if (part.startsWith('leg')) { e.crawl = true; w.director.release(e) } else e.stun = Math.max(e.stun, 0.35) },
  think(w, e) {
    const g = gap(e), up = e.target.pos[1] - e.pos[1]
    if (e.see && e.cool <= 0) { if (g < 7 && begin(w, e, 'slam')) return; if (g > 6 && g < 24 && !e.crawl && Math.abs(up) < 1.5 && w.rng.next() < 0.5 && begin(w, e, 'charge')) { e.mem.run = null; return } if (g > 9 && begin(w, e, 'toll')) return }
    if (g < 2.6 && e.see) look(w, e); else chase(w, e, 4.6)
  },
})
