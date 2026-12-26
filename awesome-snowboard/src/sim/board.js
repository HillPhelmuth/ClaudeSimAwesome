// The edge. Seven contact points along the board each resist sliding across their own bit of sidecut.
// Nothing here says "turn": an engaged sidecut makes the points agree on an arc, and that arc is the carve.
import { lerp, smooth } from './noise.js'

export const BOARD = { length: 1.56, contact: 1.2, waist: 0.252, sidecut: 7.6, inertia: 4.2 }
const PTS = [-0.58, -0.39, -0.19, 0, 0.19, 0.39, 0.58], NP = PTS.length
export const MAX_EDGE = 1.13

// The tightest arc available: limited by sidecut when slow and by how far a body can lean when fast.
export function curvature(phi, speed, gn) {
  const a = Math.abs(phi); if (a < 0.02) return 0
  const side = 1 / (BOARD.sidecut * Math.cos(a)), lean = (gn * Math.tan(a * 0.92)) / Math.max(speed * speed, 0.5)
  return Math.sign(phi) * Math.min(side, lean) * smooth(0.02, 0.2, a)
}
// u, s: velocity along the board and to its right. w: yaw rate, right positive. phi: edge angle, right edge positive.
// Returns the lateral force (right positive), yaw torque and how broken-loose the edge is.
export function edgeForces(o, u, s, w, phi, N, snow, { fore = 0, loosen = 0, wear = 0, gn = 9.81, dt = 1 / 240, mass = 82 }) {
  const E = smooth(0.06, 0.42, Math.abs(phi)), sg = Math.sign(phi) || 1, speed = Math.hypot(u, s), kap = curvature(phi, speed, gn) * (1 + 0.14 * fore * Math.sign(u || 1))
  const hold = snow.hold * (1 - 0.16 * wear) * (1 - loosen * 0.68), skid = lerp(0.07, snow.skid * (0.75 + 0.6 * Math.sin(Math.abs(phi))), E)
  let F = 0, T = 0, Ks = 0, Kw = 0, slipMax = 0, slide = 0, caught = 0
  for (let i = 0; i < NP; i++) {
    const a = PTS[i], Ni = (N / NP) * (1 + 0.55 * fore * (a / 0.58)), slip = s + w * a - u * kap * a, m = Math.abs(slip), into = slip * sg > 0
    // sliding away from the engaged edge bites; sliding onto it catches
    const grip = into ? lerp(0.09, 0.3 + 0.5 * snow.powder, E) : lerp(0.09, hold, E), b = snow.bite
    const mu = m < b ? (grip * m) / b : lerp(grip, Math.min(grip, skid), smooth(b, b + 0.85, m))
    const f = -Math.sign(slip) * mu * Ni; F += f; T += a * f; const k = (mu * Ni) / Math.max(m, 1e-4); Ks += k; Kw += k * a * a
    if (m > slipMax) slipMax = m; slide += m / NP; if (into && E > 0.25) caught = Math.max(caught, m * E)
  }
  // implicit damping keeps the stiff edge contact stable under any load
  o.F = F / (1 + (Ks * dt) / mass); o.T = T / (1 + (Kw * dt) / BOARD.inertia); o.slip = slide; o.slipMax = slipMax; o.E = E; o.kap = kap; o.caught = caught; o.demand = Math.abs(F) / Math.max(1, N * Math.max(0.05, lerp(0.09, hold, E))); return o
}
