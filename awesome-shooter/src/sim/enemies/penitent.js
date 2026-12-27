
import { begin, chase, gap, look, lost, strike } from './common.js'

// Shared by everything on two legs: a lost leg means crawling, a lost head means the end.
export const HUMAN = (s = 1, hp = 14) => ({
  head: { at: [0, 1.5 * s, 0.06], r: 0.23 * s, hp, mult: 2, armor: 2 }, torso: { at: [0, 1.02 * s, 0], r: 0.38 * s },
  armL: { at: [-0.44 * s, 1.0 * s, 0.05], r: 0.18 * s, hp }, armR: { at: [0.44 * s, 1.0 * s, 0.05], r: 0.18 * s, hp },
  legL: { at: [-0.19 * s, 0.4 * s, 0], r: 0.21 * s, hp: hp * 1.2 }, legR: { at: [0.19 * s, 0.4 * s, 0], r: 0.21 * s, hp: hp * 1.2 },
})
export function humanLost(w, e, part, o, kill) {
  if (part === 'legL' || part === 'legR') { e.crawl = true; e.stun = Math.max(e.stun, 0.6); w.director.release(e) }
  if (part === 'head' && e.hp > 0) { e.hp = 0; kill(w, e, { ...o, knock: 4 }) }
}


// Penitent: fodder. Runs at you with a candle spike. Its use is to be eaten for health.
export default (kill) => ({
  name: 'Penitent', hp: 42, r: 0.42, h: 1.72, fodder: true, gibAt: 30, turn: 10, parts: HUMAN(1, 13),
  acts: { swing: { wind: 0.42, dur: 0.85, lock: 0.8, rest: [0.5, 1.2], fire: (w, e) => strike(w, e, lost(e, 'armR') && lost(e, 'armL') ? 1.5 : 2.1, lost(e, 'armR') ? 6 : 10) } },
  lost: (w, e, part, o) => humanLost(w, e, part, o, kill),
  think(w, e) { const g = gap(e); if (g < 1.9 && e.see) { look(w, e); if (e.cool <= 0) begin(w, e, 'swing') } else chase(w, e, 6.9) },
})
