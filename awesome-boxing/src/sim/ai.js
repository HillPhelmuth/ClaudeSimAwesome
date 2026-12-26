// CPU boxer. It sees the fight through a reaction delay, works behind combinations, and defends worse on a closed eye's side.
import { makeRng } from './fight.js'

export const LEVELS = {
  contender: { name: 'Contender', react: 0.36, defend: 0.5, rate: 0.5, counter: 0.1, attr: { power: 0.86, chin: 0.92, speed: 0.93, aim: 2.6 } },
  champion: { name: 'Champion', react: 0.25, defend: 0.9, rate: 0.78, counter: 0.35, attr: { power: 0.97, chin: 1.02, speed: 1, aim: 1.6 } },
  legend: { name: 'Legend', react: 0.19, defend: 1, rate: 0.9, counter: 0.55, attr: { power: 1.05, chin: 1.12, speed: 1.05, aim: 1 } },
}
const r2 = (s) => ((s * 9301 + 49297) % 233280) / 233280
const COMBOS = [['jab'], ['jab', 'jab'], ['jab', 'cross'], ['jab', 'cross', 'leadHook'], ['jab', 'crossBody'], ['jab', 'jab', 'cross'], ['cross', 'leadHook'], ['leadHookBody', 'leadHook'], ['jab', 'rearUpper', 'leadHook'], ['jabBody', 'cross'], ['leadUpper', 'cross'], ['cross', 'leadHookBody', 'rearHook'], ['rearHookBody', 'leadHook']]
// what makes sense at each distance: feel out with the jab from outside, combine at mid range, work short on the inside
const OUTSIDE = [['jab'], ['jab'], ['jab', 'jab'], ['jab', 'cross'], ['jabBody']], INSIDE = [['leadHookBody', 'leadHook'], ['rearUpper', 'leadHook'], ['leadHookBody', 'rearHookBody'], ['leadUpper'], ['rearHookBody', 'leadUpper'], ['leadHook'], ['rearUpper']]
export class Cpu {
  constructor(level = LEVELS.champion, seed = 7) { this.l = level; this.r = makeRng(seed); this.wait = 0.8; this.combo = []; this.gap = 0; this.def = null; this.circle = 1; this.circleT = 0; this.seen = null; this.range = 1.12; this.hold = 0; this.up = false; this.sway = r2(seed) * 6; this.leanT = 0; this.tilt = 0 }
  think(fight, id, dt) {
    const f = fight.f[id], o = fight.f[1 - id], L = this.l, r = this.r, d = fight.dist(), u = { mx: 0, mz: 0, punch: null, body: false, guard: false, slip: 0, duck: false, clinch: false }
    if (fight.phase !== 'fight') return u
    const tired = f.fatigue, hurt = f.daze > 0.42 || f.stun > 0.35, smell = o.daze > 0.42 || o.stun > 0.4
    if ((this.circleT -= dt) < 0) { this.circleT = 1.2 + r() * 2.4; this.circle = r() < 0.5 ? -1 : 1; this.range = r() < (L.inside ?? (f.attr.style === 'high' ? 0.4 : 0.2)) ? 0.84 : 1.12 + r() * 0.3 }
    this.exit = Math.max(0, (this.exit ?? 0) - dt)
    const want = hurt ? 1.65 : this.exit > 0 ? 1.45 : smell ? 0.9 : tired > 0.6 ? 1.45 : this.combo.length ? Math.min(1, this.range) : this.range
    u.mz = Math.max(-1, Math.min(1, (d - want) * 3.2)); u.mx = this.circle * (hurt ? 0.6 : this.exit > 0 ? 0.6 : d < 0.92 ? 0.38 : Math.sin(fight.t * 0.8 + this.sway) > 0.1 ? 0.32 : 0)
    // do not get walked onto the ropes
    const edge = Math.max(Math.abs(f.x), Math.abs(f.z)); if (edge > 2.1) { const s = Math.sin(f.yaw), c = Math.cos(f.yaw); u.mx = -(f.x * c - f.z * s) > 0 ? 1 : -1; if (u.mz < 0) u.mz *= 0.3 }
    // notice an incoming punch once the reaction time has passed
    const a = o.act
    if (a && a !== this.seen && a.t > 0.02) {
      this.seen = a; const side = a.hand === 'L' ? 'R' : 'L', blind = f.swell[side], p = (L.defend + (d > 1.15 ? 0.1 : 0)) * (1 - 0.4 * tired) * (1 - 0.75 * blind) * (hurt ? 0.75 : 1)
      if (r() < p) { const k = r(); this.def = { t: -L.react * (0.55 + 0.5 * r()) * 0.34, dur: 0.3 + 0.12 * r(), kind: a.p.body ? 'guard' : a.p.kind === 'straight' && k < 0.62 ? 'slip' : a.p.kind === 'hook' && k < 0.45 ? 'duck' : 'guard', side: a.hand === 'L' ? -1 : 1, counter: r() < L.counter } }
    }
    if (this.def) { const q = this.def; q.t += dt; if (q.t > 0) { if (q.kind === 'guard') u.guard = true; if (q.kind === 'slip') { u.slip = q.side; u.guard = false }; if (q.kind === 'duck') u.duck = true } if (q.t > q.dur) { if (q.counter && d < 1.3 && (o.open > 0.05 || !o.act || o.act.done)) { this.combo = this.answer(d, o.open > 0.05); this.gap = 0 } this.def = null } }
    // a big miss is an invitation, seen after the same reaction time as anything else
    if (o.open > 0.1 && !this.sawOpen && !this.combo.length && d < 1.3 && !hurt) { this.sawOpen = true; if (r() < L.counter * 0.9) { this.combo = this.answer(d, false); this.gap = L.react * 0.45 } } if (o.open <= 0) this.sawOpen = false
    if (hurt) { u.guard = true; if (d < 1.02 && r() < dt * 3) u.clinch = true }
    if (tired > 0.5 && d < 1 && r() < dt * (tired - 0.4) * 1.3) u.clinch = true
    // between exchanges: hands up in range, head never still
    if ((this.hold -= dt) < 0) { const hot = o.lastPunch < 1.1; this.up = r() < (hot ? 0.16 : 0.02) + (hot ? 0.82 : 0.5) * L.defend; this.hold = 0.8 + r() * (hot ? 1.2 : 2.2) }
    if (!this.combo.length && !this.def && d < 1.42) { if (this.up) u.guard = true
      // the head moves for a reason: he shifts it when punches have been coming, or on his way in, and otherwise keeps it still
      if ((this.leanT -= dt) < 0) { const busy = o.lastPunch < 1.4 || u.mz > 0.3; this.leanT = busy ? 0.35 + r() * 0.6 : 1.2 + r() * 2.2; this.tilt = r() < (busy ? 0.75 : 0.25) ? (r() < 0.5 ? -1 : 1) * (busy ? 0.35 + 0.5 * r() : 0.15 + 0.2 * r()) * (f.attr.style === 'slick' ? 1.15 : 0.8) * (1 - 0.6 * tired) : 0 }
      u.slip = u.slip || this.tilt }
    // offence
    if ((this.wait -= dt) < 0 && !this.combo.length && !this.def) {
      if (d < 1.5 && !(hurt && r() < 0.7)) { const pool = d < 0.93 ? INSIDE : smell ? COMBOS.slice(2) : d > 1.25 ? OUTSIDE : COMBOS; this.combo = [...pool[Math.floor(r() * pool.length)]]; if (tired > 0.5) this.combo.length = Math.min(this.combo.length, 2); this.gap = 0 }
      this.wait = (0.7 + r() * r() * 4.2) * (1 + tired * 1.8) / L.rate / (smell ? 2 : 1)
    }
    if (this.combo.length && !this.def) { this.gap -= dt; const n = this.combo[0], reach = /jab|cross/.test(n) ? 1.42 : 1.1; if (this.gap <= 0 && d < reach && fight.canThrow(f)) { u.punch = n; this.combo.shift(); if (!this.combo.length && !smell && r() < (this.range < 0.9 ? 0.2 : L.inside < 0.3 ? 0.8 : 0.55)) this.exit = 0.35 + r() * 0.5; this.gap = 0.12 + r() * 0.16 + tired * 0.16 } else if (this.gap < -0.9) this.combo.length = 0 }
    return u
  }
  // The counter that fits the room there is: up the middle in close, straight or round the side from further out.
  answer(d, wide) { const r = this.r, k = r() < 0.5; if (d < 0.95) return wide ? (k ? ['rearUpper', 'leadHook'] : ['leadHook', 'rearUpper']) : k ? ['rearUpper'] : ['leadHook']; return wide ? (k ? ['cross', 'leadHook'] : ['leadHook', 'cross']) : r() < 0.6 ? ['cross'] : ['leadHook'] }
  // The CPU's own corner spends its time on whatever is worst.
  corner(f) { const n = { ice: 0.35 + f.trauma + f.daze, enswell: 1.6 * Math.max(f.swell.L, f.swell.R), vaseline: 1.4 * Math.max(f.cut.L, f.cut.R, f.cut.nose), water: 0.5 + f.fatigue }, s = Object.values(n).reduce((a, b) => a + b, 0); return Object.fromEntries(Object.entries(n).map(([k, v]) => [k, (v / s) * 40])) }
}
