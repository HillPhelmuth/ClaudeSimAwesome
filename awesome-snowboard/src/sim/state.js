// Everything needed to draw a rider, as 32 numbers. Live play, replays and the network all use this one form.
import { fromBasis } from './vec.js'
import { lerp, wrapPi } from './noise.js'
export const N = 32, MODES = ['ground', 'air', 'rail', 'crash', 'getup', 'seat'], GRABS = [null, 'Indy', 'Melon', 'Mute', 'Stalefish', 'Method', 'Nose', 'Tail', 'Japan', 'Crail', 'Double']
const Q = [0, 0, 0, 1]
export function pack(r, o = new Float32Array(N), k = 0) {
  const g = r.mode === 'ground' || r.mode === 'getup' ? fromBasis(r.n, r.f, Q) : r.q, I = r.input, A = r.air
  o[k] = r.p[0]; o[k + 1] = r.p[1]; o[k + 2] = r.p[2]; o[k + 3] = g[0]; o[k + 4] = g[1]; o[k + 5] = g[2]; o[k + 6] = g[3]; o[k + 7] = r.v[0]; o[k + 8] = r.v[1]; o[k + 9] = r.v[2]
  o[k + 10] = r.phi; o[k + 11] = r.lean; o[k + 12] = r.fore; o[k + 13] = r.L; o[k + 14] = r.sink; o[k + 15] = MODES.indexOf(r.mode); o[k + 16] = r.bal[0]; o[k + 17] = r.bal[1]; o[k + 18] = r.wind; o[k + 19] = r.gload
  o[k + 20] = I.crouch > 0.5 ? 1 : 0; o[k + 21] = A?.grab ? Math.max(0, GRABS.indexOf(A.grab)) : 0; o[k + 22] = A?.tweak ?? 0; o[k + 23] = r.rail?.press ?? 0; o[k + 24] = r.dir; o[k + 25] = r.slipAmt; o[k + 26] = r.spinR; o[k + 27] = r.flipR; o[k + 28] = r.modeT; o[k + 29] = r.snow.powder; o[k + 30] = (I.grabF > 0.5 ? 1 : 0) + (I.grabB > 0.5 || (r.handT > 0 && r.mode === 'ground') ? 2 : 0) + (r.skate > 0 ? 4 : 0) + (r.tow ? 8 : 0); o[k + 31] = I.point - I.brake; return o
}
export class Ghost {
  constructor() { this.p = [0, 0, 0]; this.q = [0, 0, 0, 1]; this.v = [0, 0, 0]; this.bal = [0, 0]; this.mode = 'ground'; this.dir = 1; this.L = 0.88 }
  read(o, k = 0) { const { p, q, v, bal } = this; for (let i = 0; i < 3; i++) { p[i] = o[k + i]; v[i] = o[k + 7 + i] } for (let i = 0; i < 4; i++) q[i] = o[k + 3 + i]; this.phi = o[k + 10]; this.lean = o[k + 11]; this.fore = o[k + 12]; this.L = o[k + 13]; this.sink = o[k + 14]; this.mode = MODES[o[k + 15] | 0] ?? 'ground'; bal[0] = o[k + 16]; bal[1] = o[k + 17]; this.wind = o[k + 18]; this.gload = o[k + 19]; this.crouch = o[k + 20]; this.grab = GRABS[o[k + 21] | 0]; this.tweak = o[k + 22]; this.press = o[k + 23]; this.dir = o[k + 24]; this.slip = o[k + 25]; this.spin = o[k + 26]; this.flip = o[k + 27]; this.modeT = o[k + 28]; this.powder = o[k + 29]; const b = o[k + 30] | 0; this.handF = b & 1; this.handB = (b & 2) >> 1; this.skate = (b & 4) >> 2; this.towed = (b & 8) >> 3; this.point = o[k + 31]; return this }
}
// between two snapshots; modes and grabs switch, everything else glides
const HARD = new Set([15, 20, 21, 24, 30])
export function mix(a, ka, b, kb, t, o, k = 0) {
  for (let i = 0; i < N; i++) o[k + i] = HARD.has(i) ? (t < 0.5 ? a[ka + i] : b[kb + i]) : lerp(a[ka + i], b[kb + i], t)
  const d = a[ka + 3] * b[kb + 3] + a[ka + 4] * b[kb + 4] + a[ka + 5] * b[kb + 5] + a[ka + 6] * b[kb + 6], s = d < 0 ? -1 : 1; let l = 0; for (let i = 3; i < 7; i++) { o[k + i] = a[ka + i] * (1 - t) + b[kb + i] * s * t; l += o[k + i] ** 2 } l = Math.sqrt(l) || 1; for (let i = 3; i < 7; i++) o[k + i] /= l; if (a[ka + 15] !== b[kb + 15]) o[k + 28] = (t < 0.5 ? a[ka + 28] : b[kb + 28]); return o
}
// the same, with positions following the velocity at each end, so a few snapshots a second still draw a true arc
export function arc(a, ka, b, kb, k, dt, o) {
  mix(a, ka, b, kb, k, o); const k2 = k * k, k3 = k2 * k; for (let i = 0; i < 3; i++) { const p0 = a[ka + i], p1 = b[kb + i], m0 = a[ka + 7 + i] * dt, m1 = b[kb + 7 + i] * dt; if (Math.abs(m0 + m1 - 2 * (p1 - p0)) < 0.12 + dt * 1.5) o[i] = (2 * k3 - 3 * k2 + 1) * p0 + (k3 - 2 * k2 + k) * m0 + (3 * k2 - 2 * k3) * p1 + (k3 - k2) * m1 } return o
}
export { wrapPi }
