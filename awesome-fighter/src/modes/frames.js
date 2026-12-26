// Measures what is really happening, frame by frame, instead of quoting a table: the coloured timeline and who recovered first.
import { F, FB, G, HURT, NEUTRAL, ST } from '../sim/state.js'
import { PARRY } from '../sim/fighter.js'

export const PHASE = { idle: 0, move: 1, start: 2, active: 3, recover: 4, stun: 5, block: 6, parry: 7, down: 8 }
const MOVING = new Set([ST.PREJ, ST.AIR, ST.LAND, ST.DASH, ST.BDASH, ST.ADASH, ST.FCAN])
export function phaseOf(w, i) {
  const s = w.s, o = FB(i), st = s[o + F.st]; if (NEUTRAL.has(st)) return 0; if (HURT.has(st) || st === ST.HELD) return 5; if (st === ST.GUARD || st === ST.GUARDC || st === ST.TECH) return 6; if (st === ST.DOWN || st === ST.RISE || st === ST.DEAD) return 8; if (MOVING.has(st)) return 1; if (st !== ST.MOVE) return 0
  const m = w.c[i].list[s[o + F.mv]], t = s[o + F.t]; if (m.name === 'parry') return t <= PARRY ? 7 : 4; if (m.counter && t >= m.counter.from && t <= m.counter.to) return 7; if (m.script) return m.script.hits.some((h) => h.at >= t) ? 3 : 4
  if (m.hits.length) { if (m.hits.some((h) => t >= h.at && t <= h.to)) return 3; return t < m.hits[0].at ? 2 : t > m.hits.at(-1).to ? 4 : 3 } if (m.grab) return t < m.s ? 2 : t < m.s + m.a ? 3 : 4; const at = m.shots[0]?.at ?? m.s; return t < at ? 2 : 4
}
export const inv = (w, i) => { const s = w.s, o = FB(i), st = s[o + F.st]; if (s[o + F.inv] > 0) return true; if (st !== ST.MOVE) return false; const m = w.c[i].list[s[o + F.mv]], t = s[o + F.t]; return !!m.inv && t >= m.inv[0] && t <= m.inv[1] }
export const LEN = 84
export class Meter {
  constructor() { this.clear() }
  clear() { this.cols = []; this.quiet = 0; this.free = [0, 0]; this.t = 0; this.touch = null; this.adv = null; this.last = null; this.combo = { n: 0, d: 0 }; this.was = [0, 0] }
  push(w, ev) {
    const s = w.s; for (const e of ev) { if (e.type === 'move' && w.c[e.who].list[e.a].kind !== 'th') { if (e.who === 0) this.last = { m: w.c[0].list[e.a], who: 0 } } if (e.type === 'hit' || e.type === 'block') { const a = e.type === 'hit' ? e.who : 1 - e.who; if (!e.shot) this.touch = { a, kind: e.type }; this.adv = null } if (e.type === 'hit') this.combo = { n: e.n, d: s[FB(1 - e.who) + F.hitD] }; if (e.type === 'grabhit') this.combo = { n: s[FB(1 - e.who) + F.hitN], d: s[FB(1 - e.who) + F.hitD] } }
    if (s[G.freeze] > 0 || (s[FB(0) + F.stop] > 0 && s[FB(1) + F.stop] > 0)) return false
    const p = [phaseOf(w, 0), phaseOf(w, 1)]; this.t++; for (let i = 0; i < 2; i++) if (p[i] && !(p[i] === 1 && s[FB(i) + F.st] === ST.AIR)) this.free[i] = this.t
    // once both can act again, the difference is the advantage
    if (this.touch && this.free[0] < this.t && this.free[1] < this.t) { const a = this.touch.a; this.adv = { who: a, n: this.free[1 - a] - this.free[a], kind: this.touch.kind }; this.touch = null }
    if (!p[0] && !p[1]) { if (++this.quiet > 14) return false } else { if (this.quiet > 14) this.cols = []; this.quiet = 0 } this.cols.push([p[0], p[1], inv(w, 0) ? 1 : 0, inv(w, 1) ? 1 : 0]); if (this.cols.length > LEN * 3) this.cols.splice(0, LEN); return true
  }
}
