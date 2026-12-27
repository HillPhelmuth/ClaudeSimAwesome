import { bodyMid, damage } from '../anatomy.js'
import { dist, norm, sub } from '../vec.js'
import { begin, chase, gap, leap, look, lost, strike, targetVel } from './common.js'
import { HUMAN, humanLost } from './penitent.js'

// Ratchet: a wound-up hunter. Runs you down and pounces. Without a leg the pounce is gone; step aside and it lands past you.
export default (kill) => ({
  name: 'Ratchet', hp: 72, r: 0.45, h: 1.45, gibAt: 36, turn: 12, accel: 90, parts: { ...HUMAN(0.86, 20), legL: { at: [-0.24, 0.45, -0.05], r: 0.25, hp: 24 }, legR: { at: [0.24, 0.45, -0.05], r: 0.25, hp: 24 } },
  acts: {
    pounce: {
      wind: 0.42, dur: 1.25, lock: 0.85, rest: [0.8, 1.6],
      fire: (w, e) => { const t = e.target, v = targetVel(t), k = 0.3, L = gap(e), to = [t.pos[0] + v[0] * k, t.pos[1], t.pos[2] + v[2] * k]; const q = sub(to, e.pos), far = Math.hypot(q[0], q[2]) || 1, s = Math.min(1, 15 / far) * (L < 5 ? 1.25 : 1.08); leap(e, [e.pos[0] + q[0] * s, to[1], e.pos[2] + q[2] * s], 1.15); e.mem.air = true; w.emit('hop', { pos: [...e.pos], big: true }) },
      during: (w, e) => {
        if (!e.mem.air) return
        const t = e.target, c = t === w.player ? [t.pos[0], t.pos[1] + 0.9, t.pos[2]] : bodyMid(t)
        if (dist(c, bodyMid(e)) < e.r + 0.85) { e.mem.air = false; const n = norm(e.vel); if (t === w.player) { if (w.hurt(14, { from: bodyMid(e), src: e, kind: 'melee' })) { t.vel[0] += n[0] * 9; t.vel[2] += n[2] * 9 } } else damage(w, t, 34, { src: e, dir: n, pos: c, kind: 'melee', knock: 8 }); w.emit('strike', { pos: c }); e.vel[0] *= 0.2; e.vel[2] *= 0.2 }
        if (e.grounded && e.act.t > 0.6) e.mem.air = false
      },
    },
    claw: { wind: 0.28, dur: 0.62, shots: 2, every: 0.16, rest: [0.5, 1], fire: (w, e) => strike(w, e, 2.1, 7) },
  },
  lost: (w, e, part, o) => humanLost(w, e, part, o, kill),
  think(w, e) {
    const g = gap(e), flat = Math.abs(e.target.pos[1] - e.pos[1]) < 4
    if (g < 2.2 && e.see) { look(w, e); if (e.cool <= 0) begin(w, e, 'claw'); return }
    if (!e.crawl && e.see && flat && g > 4 && g < 15 && e.cool <= 0 && e.grounded && begin(w, e, 'pounce')) { e.mem.air = false; return }
    chase(w, e, lost(e, 'legL') || lost(e, 'legR') ? 8 : 10.8)
  },
})
