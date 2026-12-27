import { damage, rayEnemies, toWorld } from '../anatomy.js'
import { add, clamp, dist, dot, norm, sub } from '../vec.js'
import { aimPoint, begin, chase, gap, look, lost, strafe, strike, targetVel } from './common.js'
import { HUMAN, humanLost } from './penitent.js'

// Lector: reads you from a high perch. A line shows where it aims; the line goes white when the aim is fixed, then it fires.
// Dash or break the line. Break its lens and it is nearly blind.
const eye = (e) => toWorld(e, [0, 2.02, 0.42])
export default (kill) => ({
  name: 'Lector', hp: 92, r: 0.42, h: 2.25, gibAt: 40, turn: 7, parts: { ...HUMAN(1.22, 30), lens: { at: [0, 2.0, 0.3], r: 0.19, hp: 20, mult: 1.8, weak: true, armor: 3 } },
  acts: {
    snipe: {
      wind: 1.3, dur: 1.9, lock: 0.8, rest: [1.6, 3],
      start: (w, e) => { e.mem.at = add(aimPoint(e.target, w), [w.rng.range(-3, 3), 0, w.rng.range(-3, 3)]) },
      during: (w, e, dt) => {
        const c = e.act
        if (c.fired || lost(e, 'lens')) return
        const o = eye(e), a = aimPoint(e.target, w)
        if (c.t < c.a.wind * 0.8) { const k = Math.min(1, dt * 6), v = targetVel(e.target); e.mem.at = e.mem.at.map((x, i) => x + (a[i] + (i === 1 ? 0 : clamp(v[i], -13, 13) * 0.1) - x) * k); e.mem.dir = norm(sub(e.mem.at, o)) }
        // Cover breaks the reading before it is done.
        if (c.t < c.a.wind * 0.7) { e.mem.blind = e.see ? 0 : (e.mem.blind ?? 0) + dt; if (e.mem.blind > 0.45) { w.director.release(e); e.cool = 0.5 } }
      },
      fire: (w, e) => {
        const o = eye(e), d = e.mem.dir ?? [0, 0, -1], wall = w.coll.raycast(o, d, 120), T = wall ? wall.t : 120, h = rayEnemies(w, o, d, T, { skip: e }), p = w.player
        let end = h ? h.t : T
        const c = [p.pos[0], clamp(o[1] + d[1] * dist(o, p.pos), p.pos[1] + 0.3, p.pos[1] + 1.5), p.pos[2]], t = clamp(dot(sub(c, o), d), 0, end)
        if (!p.dead && dist(c, add(o, d, t)) < 0.6 && p.iframes <= 0) { end = t; w.hurt(27, { from: o, src: e, kind: 'snipe' }) } else if (h && h.e.type !== 'lector') damage(w, h.e, 70, { src: e, part: h.part, dir: d, pos: add(o, d, h.t), kind: 'shot', knock: 6 })
        w.emit('snipe', { pos: o, from: o, to: add(o, d, end), n: wall?.normal })
      },
    },
    jab: { wind: 0.36, dur: 0.8, fire: (w, e) => strike(w, e, 2.2, 10, { knock: 13 }) },
  },
  lost: (w, e, part, o) => { if (part === 'lens') { w.director.release(e); e.stun = Math.max(e.stun, 1.1) } else humanLost(w, e, part, o, kill) },
  think(w, e) {
    const g = gap(e)
    if (g < 2.3 && e.see) { look(w, e); if (e.cool <= 0) begin(w, e, 'jab'); return }
    if (lost(e, 'lens')) { chase(w, e, 6.5); return }
    if (e.see && e.cool <= 0 && g > 4 && begin(w, e, 'snipe')) return
    if (e.see && g < 9) strafe(w, e, 12, 40, 5); else if (e.see) { look(w, e); strafe(w, e, 6, 60, 1.6) } else if (e.lastHit > w.time - 6 || e.mem.hunt) { e.mem.hunt = true; chase(w, e, 5) } else look(w, e)
  },
})
