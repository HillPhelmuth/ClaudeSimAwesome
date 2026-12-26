// Inputs are one small integer per frame. Directions are absolute; everything here turns them towards or away from the opponent.
import { F, G, HB, HIST } from './state.js'

export const I = { U: 1, D: 2, L: 4, R: 8, LT: 16, MD: 32, HV: 64, SP: 128, FL: 256, TH: 512, DA: 1024 }
export const MASK = 2047, BUF = 6, ATTACKS = I.LT | I.MD | I.HV
const BTN = [[I.LT, F.bL], [I.MD, F.bM], [I.HV, F.bH], [I.SP, F.bS], [I.FL, F.bF], [I.TH, F.bT], [I.DA, F.bD]]
export const MOT = { NONE: 0, QCF: 1, QCB: 2, DP: 3, HCF: 4, QCF2: 5, QCB2: 6 }

// opposite directions cancel out, except that up wins over down
export function tidy(i) { if ((i & 12) === 12) i &= ~12; if ((i & 3) === 3) i &= ~2; return i & MASK }
export const held = (s, o) => s[o + HB + (s[G.frame] & (HIST - 1))]
export const past = (s, o, k) => s[o + HB + ((s[G.frame] - k) & (HIST - 1))]
// numpad notation as seen by a fighter facing right
export function dirOf(i, face) { const x = (i & I.R ? 1 : 0) - (i & I.L ? 1 : 0), y = (i & I.U ? 1 : 0) - (i & I.D ? 1 : 0); return 5 + x * face + y * 3 }
export const fwd = (i, face) => (face > 0 ? i & I.R : i & I.L) !== 0, back = (i, face) => (face > 0 ? i & I.L : i & I.R) !== 0

export function record(s, o, input) {
  const f = s[G.frame], now = tidy(input), was = s[o + HB + ((f - 1) & (HIST - 1))]; s[o + HB + (f & (HIST - 1))] = now
  const hit = now & ~was; let atk = false
  for (const [bit, k] of BTN) if (hit & bit) { s[o + k] = BUF; if (bit & (ATTACKS | I.SP)) atk = true }
  if (atk) s[o + F.mot] = motion(s, o)
}
// presses wait a few frames for their moment, and do not age while the fighter is frozen
export function age(s, o) { for (const [, k] of BTN) if (s[o + k] > 0) s[o + k]--; if (!(s[o + F.bL] | s[o + F.bM] | s[o + F.bH] | s[o + F.bS])) s[o + F.mot] = 0 }
export function spend(s, o) { for (const [, k] of BTN) s[o + k] = 0; s[o + F.mot] = 0 }

// Walks backwards through recent directions looking for a sequence. Each step accepts any of its listed directions.
function seq(s, o, face, steps, span) {
  let k = 0; for (let n = steps.length - 1; n >= 0; n--) { let ok = false; for (; k < span; k++) if (steps[n].includes(dirOf(past(s, o, k), face))) { ok = true; k++; break } if (!ok) return false } return true
}
const Q = { F: [[2], [3], [6]], B: [[2], [1], [4]] }
export function motion(s, o) {
  const f = s[o + F.face]
  if (seq(s, o, f, [[2], [3, 6], [2], [3], [6]], 28)) return MOT.QCF2
  if (seq(s, o, f, [[2], [1, 4], [2], [1], [4]], 28)) return MOT.QCB2
  if (seq(s, o, f, [[6], [2], [3]], 14) || seq(s, o, f, [[6], [2, 3], [2], [3, 6]], 14)) return MOT.DP
  if (seq(s, o, f, [[4], [1, 2], [3], [6]], 20)) return MOT.HCF
  if (seq(s, o, f, Q.F, 14)) return MOT.QCF
  if (seq(s, o, f, Q.B, 14)) return MOT.QCB
  return 0
}
// two quick taps the same way: 1 forward, -1 back
export function taps(s, o) {
  if (s[o + F.bD] > 0) return back(held(s, o), s[o + F.face]) ? -1 : 1
  const f = s[o + F.face], now = dirOf(held(s, o), f), was = dirOf(past(s, o, 1), f); if ((now !== 6 && now !== 4) || was === now) return 0
  let gap = false; for (let k = 1; k < 12; k++) { const d = dirOf(past(s, o, k), f); if (d === 5) gap = true; else if (d === now) return gap ? (now === 6 ? 1 : -1) : 0; else return 0 } return 0
}
