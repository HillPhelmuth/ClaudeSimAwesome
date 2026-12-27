import { bodyMid, toWorld } from '../anatomy.js'
import { dist } from '../vec.js'
import { begin, chase, gap, lead, look, lost, strafe } from './common.js'
import { HUMAN, humanLost } from './penitent.js'

// Deacon: keeps everyone near it under a ward that eats most damage. It cannot ward itself, so it comes first.
const REACH = 17
const drop = (w, e) => { for (const q of w.enemies) if (q.ward === e) q.ward = null }
export default (kill) => ({
  name: 'Deacon', hp: 215, r: 0.52, h: 2.5, big: true, calm: true, gibAt: 60, turn: 5, mass: 1.6, parts: HUMAN(1.42, 55),
  acts: { smite: { wind: 0.95, dur: 1.5, rest: [2, 3.4], fire: (w, e) => { const o = toWorld(e, [0, 2.9, 0.3]); w.shoot({ kind: 'orb', owner: e, pos: o, vel: lead(w, o, e.target, 12, 0.2).map((v) => v * 12), home: 1.5, dmg: 17, r: 0.36, life: 5.5, knock: 6 }) } } },
  lost: (w, e, part, o) => humanLost(w, e, part, o, kill), died: drop,
  tick(w, e, dt) {
    e.mem.t = (e.mem.t ?? 0) - dt
    if (e.stagger > 0 || e.stun > 0.4 || !e.awake) { drop(w, e); e.mem.t = 0.4; return }
    if (e.mem.t > 0) return
    e.mem.t = 0.3; drop(w, e)
    const near = w.enemies.filter((q) => q !== e && !q.dead && !q.ghost && !q.ward && q.type !== 'deacon' && !q.def.boss && dist(q.pos, e.pos) < REACH).sort((a, b) => b.max - a.max).slice(0, 5)
    for (const q of near) if (w.coll.lineClear(bodyMid(e), bodyMid(q), (s) => !s.glass)) q.ward = e
  },
  think(w, e) {
    const g = gap(e)
    if (e.see && e.cool <= 0 && g < 40 && !(lost(e, 'armL') && lost(e, 'armR')) && begin(w, e, 'smite')) return
    // Stays behind the others.
    if (e.see && g < 30) { strafe(w, e, 15, 26, g < 9 ? 6 : 4.2); look(w, e) } else chase(w, e, 5)
  },
})
