import { bodyMid, explode } from '../anatomy.js'
import { dist } from '../vec.js'
import { begin, chase, gap, look } from './common.js'
import { HUMAN, humanLost } from './penitent.js'

// Martyr: runs at you and bursts. Boot it back into the crowd and it bursts there instead.
const burst = (w, e, src, r, dmg) => { if (e.mem.gone) return; e.mem.gone = true; explode(w, bodyMid(e), r, dmg, { src, skip: e, look: src === 'player' ? 'big' : 'pink' }) }
export default (kill) => ({
  name: 'Martyr', hp: 40, r: 0.46, h: 1.65, gibAt: 1, turn: 11, painAt: 9, accel: 70, parts: HUMAN(0.95, 40),
  acts: { burst: { wind: 0.5, dur: 0.9, lock: 0.5, cost: 1, fire: (w, e) => { burst(w, e, e, 4.4, 78); kill(w, e, { src: null, kind: 'explosion', dir: [0, 1, 0] }) } } },
  lost: (w, e, part, o) => humanLost(w, e, part, o, kill),
  died: (w, e, o) => burst(w, e, o.src === 'player' || o.src === null ? 'player' : e, 4.4, e.mem.kicked ? 170 : 95),
  kicked(w, e, dir) { e.mem.kicked = 0.0001; e.vel = [dir[0] * 27, Math.max(1.2, dir[1] * 27 + 1.5), dir[2] * 27]; e.stun = 3; e.floatT = 0.35; w.director.release(e) },
  tick(w, e, dt) {
    if (!e.mem.kicked) return
    e.mem.kicked += dt
    const sp = Math.hypot(e.vel[0], e.vel[2]), near = w.enemies.some((q) => q !== e && !q.dead && !q.ghost && dist(bodyMid(q), bodyMid(e)) < q.r + e.r + 0.8)
    if (near || (e.mem.kicked > 0.08 && sp < 6) || (e.grounded && e.mem.kicked > 0.15) || e.mem.kicked > 1.4) kill(w, e, { src: 'player', kind: 'explosion', dir: [0, 1, 0] })
  },
  think(w, e) { const g = gap(e); if (g < 2.7 && e.see && begin(w, e, 'burst')) return; look(w, e); chase(w, e, g < 9 ? 11.6 : 9.2) },
})
