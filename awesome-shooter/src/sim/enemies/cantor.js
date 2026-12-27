import { toWorld } from '../anatomy.js'
import { begin, chase, gap, lead, lost, strafe, strike } from './common.js'
import { HUMAN, humanLost } from './penitent.js'

// Cantor: sings up a fireball and throws it. Keeps its distance and never stands still. Without arms it can only bite.
const hand = (e) => toWorld(e, [lost(e, 'armR') ? -0.45 : 0.45, 1.75, 0.35])
export default (kill) => ({
  name: 'Cantor', hp: 110, r: 0.45, h: 1.95, gibAt: 45, turn: 8, parts: HUMAN(1.14, 34),
  acts: {
    throw: { wind: 0.55, dur: 0.95, rest: [0.9, 2], fire: (w, e) => { const o = hand(e); w.shoot({ kind: 'orb', owner: e, pos: o, vel: lead(w, o, e.target, 25).map((v) => v * 25), dmg: 12, r: 0.24, life: 5, knock: 4 }) } },
    volley: { wind: 0.7, dur: 1.5, shots: 3, every: 0.22, cost: 2, rest: [1.6, 2.6], fire: (w, e, i) => { const o = hand(e), d = lead(w, o, e.target, 27, 0.3 + i * 0.3); w.shoot({ kind: 'orb', owner: e, pos: o, vel: d.map((v) => v * 27), dmg: 10, r: 0.24, life: 5, knock: 4 }) } },
    bite: { wind: 0.35, dur: 0.8, fire: (w, e) => strike(w, e, 2.1, 12) },
  },
  lost: (w, e, part, o) => humanLost(w, e, part, o, kill),
  think(w, e) {
    const g = gap(e), armed = !(lost(e, 'armL') && lost(e, 'armR'))
    if (g < 2 && e.see && e.cool <= 0 && begin(w, e, 'bite')) return
    if (!armed) { chase(w, e, 7.5); return }
    if (e.see && g < 34 && e.cool <= 0 && begin(w, e, g > 9 && w.rng.next() < 0.3 ? 'volley' : 'throw')) return
    if (e.see && g < 24) strafe(w, e, 8, 20, 5.2); else chase(w, e, 6.2)
  },
})
