import { explode, toWorld } from '../anatomy.js'
import { add, norm } from '../vec.js'
import { aimPoint, begin, chase, gap, lob, look, lost, strafe, targetVel } from './common.js'
import { HUMAN, humanLost } from './penitent.js'

// Censer: a walking incense burner that floods the floor with burning pools. The tank on its back is the way in.
const CAST = { r: 2.9, t: 7, dmg: 7, type: 'censer' }
export default (kill) => ({
  name: 'Censer', hp: 210, r: 0.62, h: 2.15, big: true, gibAt: 60, turn: 3.6, mass: 2.2, accel: 30, parts: { ...HUMAN(1.2, 55), torso: { at: [0, 1.25, 0.06], r: 0.52 }, tank: { at: [0, 1.45, -0.52], r: 0.36, hp: 42, mult: 1.6, weak: true, armor: 4 } },
  acts: {
    lob: { wind: 0.7, dur: 1.2, rest: [1.4, 2.6], fire: (w, e) => { const o = toWorld(e, [lost(e, 'armR') ? -0.6 : 0.6, 2.1, 0.4]), t = e.target, v = targetVel(t), to = [t.pos[0] + v[0] * 0.45, t.pos[1], t.pos[2] + v[2] * 0.45]; w.shoot({ kind: 'lob', owner: e, pos: o, vel: lob(w, o, to, 20, 3.2), grav: 20, dmg: 10, r: 0.3, life: 5, pool: { ...CAST, owner: e } }) } },
    // Up close it breathes: short, wide, and easy to step around.
    breathe: { wind: 0.5, dur: 1.7, shots: 12, every: 0.08, lock: 0.95, rest: [1, 1.8], fire: (w, e) => { const o = toWorld(e, [0, 1.75, 0.6]), a = aimPoint(e.target, w), d = norm([a[0] - o[0], a[1] - o[1], a[2] - o[2]]); w.shoot({ kind: 'spit', owner: e, pos: o, vel: norm(add(d, [w.rng.range(-0.22, 0.22), w.rng.range(-0.08, 0.14), w.rng.range(-0.22, 0.22)])).map((x) => x * 15), dmg: 4, r: 0.26, life: 0.55 }) } },
  },
  lost: (w, e, part, o) => {
    humanLost(w, e, part, o, kill)
    if (part === 'tank') { const at = toWorld(e, [0, 1.4, -0.6]); explode(w, at, 5.2, 130, { src: o.src === 'player' ? 'player' : null, skip: e, look: 'big' }); if (!e.dead) { e.hp = 0; kill(w, e, { ...o, kind: 'explosion', knock: 16 }) } }
  },
  think(w, e) {
    const g = gap(e), arms = !(lost(e, 'armL') && lost(e, 'armR'))
    if (e.see && e.cool <= 0) { if (g < 6 && begin(w, e, 'breathe')) return; if (g >= 5 && g < 30 && arms && begin(w, e, 'lob')) return }
    if (e.see && g < 16) { strafe(w, e, 7, 15, 3); look(w, e) } else chase(w, e, 4)
  },
})
