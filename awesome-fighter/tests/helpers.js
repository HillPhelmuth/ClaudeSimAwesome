import { BOXES, COMP, IDS } from '../src/data/roster.js'
import { World } from '../src/sim/world.js'
import { F, FB, G, PH, ST, SUB } from '../src/sim/state.js'
import { I } from '../src/sim/input.js'
export { IDS }
export const make = (a = 'mako', b = a, o) => new World([COMP[a], COMP[b]], [BOXES()[a], BOXES()[b]], o)
export const get = (w, i, k) => w.s[FB(i) + F[k]]
export const put = (w, i, k, v) => { w.s[FB(i) + F[k]] = v }
// skip the introduction and stand the two at a given distance
export function ready(w, gap = 90, x = 0) { w.s[G.phase] = PH.FIGHT; w.s[G.pt] = 0; put(w, 0, 'x', (x - gap / 2) * SUB); put(w, 1, 'x', (x + gap / 2) * SUB); return w }
export const mash = (seed) => { let s = seed | 0 || 1, held = 0, left = 0; return () => { const r = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return s >>> 0 }; if (left-- <= 0) { held = [0, I.L, I.R, I.D, I.U | I.R, I.U | I.L, I.D | I.R, I.D | I.L, I.R, I.L][r() % 10]; left = r() % 14 } let b = 0; if (r() % 5 === 0) b |= 1 << (4 + (r() % 7)); if (r() % 13 === 0) b |= I.FL | I.SP; if (r() % 17 === 0) b |= I.SP | I.HV; return held | b } }
export const free = (w, i) => { const st = get(w, i, 'st'); return st <= ST.CROUCH }
export const pairs = () => { const o = []; IDS.forEach((a, i) => IDS.slice(i).forEach((b) => o.push([a, b]))); return o }
export { F, FB, G, I, PH, ST, SUB }
