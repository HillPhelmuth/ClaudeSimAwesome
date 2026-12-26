// Plays a written combo frame-perfectly, by pressing buttons like anyone else. Used for "watch it" in the trials, and by the tests to prove every combo is real.
// Steps are move names plus: jump · cancel (Flash Cancel) · dash · w6 (wait six frames) · 'far' and so on are left to whoever sets up the scene
import { press } from '../sim/ai.js'
import { I } from '../sim/input.js'
import { F, FB, HURT, NEUTRAL, ST } from '../sim/state.js'
import { RANK } from '../sim/moves.js'

const FREE = (st) => NEUTRAL.has(st)
export class Performer {
  constructor(steps) { this.steps = steps; this.k = 0; this.t = 0; this.wait = 0; this.done = false; this.last = -1; this.flip = 0; this.tail = 0 }
  // can the move being done now turn straight into the next one?
  chains(c, m, n) { const b = c.list[c.ix[n]]; if (!m || !b) return false; if (m.next && Object.values(m.next).includes(b.name)) return true; if (b.name.replace(/^t/, '') !== b.name && !c.ix[n]) return false; return m.cant ? m.cant.has(b.kind) || m.cant.has(b.name) : m.kind !== 'su' && RANK[b.kind] > RANK[m.kind] }
  act(w, i) {
    const s = w.s, o = FB(i), c = w.c[i], st = s[o + F.st], mv = s[o + F.mv], m = mv >= 0 ? c.list[mv] : null, face = s[o + F.face], air = s[o + F.y] > 0; this.t++
    if (this.k > 0 || this.last >= 0) { const at = this.steps[this.k]; if (at && m && m.name === at && (mv !== this.last || s[o + F.t] <= 2) && !this.held) { this.last = mv; this.k++; this.wait = 0; this.held = true } }
    else if (m && m.name === this.steps[0]) { this.last = mv; this.k = 1; this.wait = 0; this.held = true }
    const n = this.steps[this.k]; if (n == null) { this.done = true; return 0 } if (this.held && m && s[o + F.t] < 2) return 0; this.held = false; this.wait++
    if (/^w\d/.test(n)) { if (FREE(st) || st === ST.AIR || st === ST.FCAN) { if (++this.tail >= Number(n.slice(1))) { this.tail = 0; this.k++ } } return 0 }
    const go = () => { this.flip ^= 1; return this.flip ? press(n, face) : press(n, face) & (I.U | I.D | I.L | I.R) }
    if (n === 'jump') { if (st === ST.PREJ || (air && st === ST.AIR)) { if (air) { this.k++; this.wait = 0 } return press('jumpF', face) } if (FREE(st) || (m?.jc && s[o + F.con] === 1)) return press('jumpF', face); return 0 }
    if (n === 'cancel') { if (st === ST.FCAN) { this.k++; this.wait = 0; this.last = -2; return 0 } return m && s[o + F.con] === 1 && s[o + F.stop] <= 2 && s[o + F.conT] >= 0 ? go() : 0 }
    if (n === 'dash') { if (st === ST.DASH) { this.k++; return 0 } return FREE(st) ? go() : 0 }
    const b = c.list[c.ix[n]]; if (!b) throw new Error(`${c.id}: no move ${n}`)
    if (st === ST.MOVE && m) { if (s[o + F.con] !== 1 && !m.next?.free) return 0; if (m.name === n && this.last === mv) return 0; if (!this.chains(c, m, n) || (m.air && !b.air)) return m.air && !b.air ? 0 : s[o + F.t] >= m.total - 2 ? go() : 0; if (s[o + F.stop] > 2 || (m.next && s[o + F.t] < m.cancelAt - 1)) return 0; return go() }
    if (st === ST.FCAN) return s[o + F.t] >= 3 ? go() : 0
    if (b.air) return st === ST.AIR && (s[o + F.t] > 1 || this.wait > 2) ? go() : 0
    if (FREE(st) || st === ST.LAND || (st === ST.DASH && s[o + F.t] > 5)) return go(); return 0
  }
}
// run a combo against a still opponent and say what happened
export function prove(w, steps, frames = 420) {
  const p = new Performer(steps), q = FB(1); let top = 0, dmg = 0, broke = '', open = false, landed = false, start = w.s[q + F.hp]
  for (let f = 0; f < frames; f++) {
    w.step(p.act(w, 0), 0); if (p.k >= steps.length && w.ev.some((e) => e.who === 0 && (e.type === 'hit' || e.type === 'grabhit' || e.type === 'grab'))) landed = true; const st = w.s[q + F.st], hurt = HURT.has(st) || st === ST.HELD || (w.s[q + F.stop] > 0 && open); if (hurt) { open = true; top = Math.max(top, w.s[q + F.hitN]); dmg = Math.max(dmg, w.s[q + F.hitD]) }
    else if (open) { if (!p.done) broke = `dropped before ${p.steps[p.k]}`; break } if (p.done && !open && f > 90) break; if (p.wait > 120) { broke = `stuck at ${p.steps[p.k]}`; break }
  }
  return { hits: top, dmg, ok: p.done && !broke && open && landed, why: broke || (p.done ? (landed ? '' : `${steps.at(-1)} missed`) : `stopped at ${p.steps[p.k]}`), took: start - w.s[q + F.hp] }
}
