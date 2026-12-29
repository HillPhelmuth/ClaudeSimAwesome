// What a squad thinks about where the shooter lies: a map of chances. Every sound, mark and sighting sharpens it; time blurs it.
// Nothing in here ever looks at the player's real position.
import { COARSE } from '../nav.js'
import { clamp, wrapPi } from '../noise.js'

export class Belief {
  constructor(T, n) { this.T = T; this.n = n; this.P = new Float32Array(n * n); this.half = T.size / 2; this.know = 0; this.last = -1e9 }
  xz(k) { return [((k % this.n) + 0.5) * COARSE - this.half, (((k / this.n) | 0) + 0.5) * COARSE - this.half] }
  // before any shot: ground that overlooks the place, at the distances a marksman likes
  start(at, sees) { const { P, n, T } = this; this.at = [...at]; let s = 0; for (let k = 0; k < P.length; k++) { const [x, z] = this.xz(k), d = Math.hypot(x - at[0], z - at[1]), far = d < 70 ? 0.15 : d < 1400 ? Math.exp(-(((d - 420) / 520) ** 2)) + 0.06 : 0.01, hide = 0.4 + T.canopy(x, z) * 0.9 + T.map(T.rock, x, z) * 0.5; P[k] = (0.02 + (sees[k] ? 1 : 0.04)) * far * hide; s += P[k] } for (let k = 0; k < P.length; k++) P[k] /= s; this.n = n; this.know = 0 }
  mul(fn) { const P = this.P; let s = 0; for (let k = 0; k < P.length; k++) { P[k] *= fn(k); s += P[k] } if (s < 1e-20) { this.P.fill(1 / P.length); return } for (let k = 0; k < P.length; k++) P[k] /= s }
  // a direction, perhaps with a distance. sig in radians, sd as a share of the distance
  bearing(from, yaw, sig, dist = 0, sd = 0.3, t = 0) { const wide = COARSE * 0.45; this.mul((k) => { const x = (k % this.n + 0.5) * COARSE - this.half - from[0], z = (((k / this.n) | 0) + 0.5) * COARSE - this.half - from[2], d = Math.hypot(x, z) + 1, s = sig + wide / d, a = wrapPi(Math.atan2(x, -z) - yaw) / s; let p = Math.exp(-0.5 * a * a); if (dist) { const q = (d - dist) / (sd * dist + wide); p *= Math.exp(-0.5 * q * q) } return p + 0.012 }); this.last = t; this.know = Math.max(this.know, clamp(0.35 / sig, 0.05, 1) * (dist ? 1 : 0.6)) }
  point(p, r, t = 0) { this.mul((k) => { const [x, z] = this.xz(k), d = Math.hypot(x - p[0], z - p[2]); return Math.exp(-0.5 * (d / (r + COARSE * 0.4)) ** 2) + 0.004 }); this.last = t; this.know = 1 }
  // looked there and found nothing
  empty(p, r, k0 = 0.3) { this.mul((k) => { const [x, z] = this.xz(k); return Math.hypot(x - p[0], z - p[2]) < r ? k0 : 1 }) }
  unseen(map, share) { this.mul((k) => (map[k] ? 1 - share : 1)) }
  // the shooter may be on the move
  blur(rate = 0.12) { const { P, n } = this, Q = (this.Q ??= new Float32Array(n * n)); for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = i + j * n; Q[k] = P[k] * (1 - rate) + ((P[k - 1] + P[k + 1] + P[k - n] + P[k + n]) * rate) / 4 } this.P = Q; this.Q = P; this.know *= 0.985 }
  best() { const P = this.P; let b = 0; for (let k = 1; k < P.length; k++) if (P[k] > P[b]) b = k; const [x, z] = this.xz(b); let mx = 0, mz = 0, s = 0; for (let k = 0; k < P.length; k++) { const [u, v] = this.xz(k); if (Math.hypot(u - x, v - z) < 260) { mx += u * P[k]; mz += v * P[k]; s += P[k] } } mx /= s; mz /= s; let r = 0, all = 0; for (let k = 0; k < P.length; k++) { const [u, v] = this.xz(k); r += P[k] * Math.min(900, Math.hypot(u - mx, v - mz)) ** 2; all += P[k] } return { x: mx, z: mz, peak: [x, z], p: s, spread: Math.sqrt(r / all) } }
  // a few likely spots, chosen by chance: where nervous men shoot
  draw(R, m = 1) { const out = []; for (let i = 0; i < m; i++) { let r = R(), k = 0; for (; k < this.P.length - 1; k++) { r -= this.P[k]; if (r <= 0) break } const [x, z] = this.xz(k); out.push([x + (R() - 0.5) * COARSE, z + (R() - 0.5) * COARSE]) } return out }
}
