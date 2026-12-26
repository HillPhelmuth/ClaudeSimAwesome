// Riders with a mind of their own. They steer with the same inputs a player has: edge, weight, crouch and brake.
import { clamp, lerp, rng, smooth, wrapPi } from './noise.js'
import { MAX_EDGE } from './board.js'
import { idle } from './rider.js'

export class Brain {
  // plan: { line: [[x, z]...], speed, swing, hits: [{ x, z, ux, uz, ramp, v }], loop }
  constructor(rider, plan, seed = 1) { this.r = rider; rider.brain = this; rider.input = idle(); this.rand = rng(seed * 131 + 7); this.skill = 0.6 + this.rand() * 0.4; this.phase = this.rand() * 6; this.set(plan) }
  set(plan) { this.plan = plan; this.i = 0; this.dist = 0; this.done = false; this.stuck = 0; this.hit = null; this.trick = null; this.s = 0; const [x, , z] = this.r.p; let b = 1e9; plan.line.forEach((q, i) => { const d = Math.hypot(q[0] - x, q[1] - z); if (d < b && i < plan.line.length * 0.8) { b = d; this.i = i } }) }
  think(dt) {
    if ((this.tk = (this.tk ?? 0) + 1) % 4) return; dt *= 4; const r = this.r, I = r.input, P = this.plan, L = P.line, [x, , z] = r.p, sp = r.speed
    I.edge = I.point = I.brake = I.bx = I.by = I.crouch = I.grabF = I.grabB = 0; if (this.done) { I.brake = 1; return }
    if (r.mode === 'crash' || r.mode === 'getup') { this.hit = null; return } if (r.mode === 'seat') return
    // progress along the line
    while (this.i < L.length - 2) { const a = L[this.i], b = L[this.i + 1], dx = b[0] - a[0], dz = b[1] - a[1]; if (((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz) > 1) { this.i++; this.dist += Math.hypot(dx, dz) } else break }
    if (this.i >= L.length - 2) { const e = L[L.length - 1]; if (Math.hypot(e[0] - x, e[1] - z) < 14 || (x - e[0]) * (e[0] - L[L.length - 2][0]) + (z - e[1]) * (e[1] - L[L.length - 2][1]) > 0) { this.done = true; return } }
    const near = L[this.i], off = Math.hypot(near[0] - x, near[1] - z); this.off = off; if (sp < 1) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt * 2)
    // knocked off the line: rejoin wherever it passes below
    if (off > 22 && (this.lost = (this.lost ?? 0) + dt) > 0.8) { let b = 1e9; this.lost = 0; for (let q = this.i > 8 ? this.i - 8 : 0; q < L.length - 1; q++) { const d = Math.hypot(L[q][0] - x, L[q][1] - z), y = L[q][2] ?? -1e9, c = d + Math.max(0, y - r.p[1] + d * 0.12) * 6; if (c < b) { b = c; this.i = q } } }
    if (r.mode === 'air') return this.airborne(I, r); if (r.mode === 'rail') return this.sliding(I, r)

    // aim ahead, weaving down the hill the way people do
    const look = 6 + sp * 0.85 + off * 0.8; let j = this.i, acc = 0; while (j < L.length - 2 && acc < look) { acc += Math.hypot(L[j + 1][0] - L[j][0], L[j + 1][1] - L[j][1]); j++ }
    let tx = L[j][0], tz = L[j][1]; const k = Math.max(0, j - 1), ux = L[k + 1][0] - L[k][0], uz = L[k + 1][1] - L[k][1], ul = Math.hypot(ux, uz) || 1; this.s += sp * dt; const swing = (P.swing ?? 0) * smooth(4, 9, sp) * Math.sin(this.s / (6 + sp * 0.55) + this.phase); tx += (-uz / ul) * swing; tz += (ux / ul) * swing
    // a jump or rail on the plan overrides the weave: line up, stay low, pop at the lip
    let vt = P.speed ?? 14; const H = this.hit ?? this.next(x, z)
    if (H) {
      this.hit = H; const a = (x - H.x) * H.ux + (z - H.z) * H.uz, lead = Math.min(a + 7 + sp * 0.5, 1.5); tx = H.x + H.ux * lead; tz = H.z + H.uz * lead; if (H.v) vt = H.v
      const tl = -a / Math.max(3, sp); if (tl < 0.75 && tl > 0.04) I.crouch = 1; if (tl < 0.75 && H.trick && !this.trick) this.trick = H.trick(this); if (this.trick && tl < 0.6) { I.bx = tl > 0.2 ? -this.trick.spin * 0.6 : this.trick.spin; I.by = tl < 0.15 ? this.trick.flip ?? 0 : 0 } if (a > 1.5) { this.hit = null; this.last = H } if (tl > 0.04 && tl < 0.9) tx += 0
    } else this.trick = null
    if (!H || H.x - x > 1e9) this.dodge(x, z, sp, r, (ax, az) => { tx += ax; tz += az })
    const vy = sp > 1.2 ? Math.atan2(r.v[0], r.v[2]) : r.yaw + (r.dir < 0 ? Math.PI : 0), er = wrapPi(vy - Math.atan2(tx - x, tz - z)), d = Math.hypot(tx - x, tz - z), kap = (2 * Math.sin(clamp(er, -1.5, 1.5))) / Math.max(4, d)
    const g = (r.n[0] * Math.cos(vy) - r.n[2] * Math.sin(vy)) * -9.81 // slope pulling us sideways, right positive
    const need = kap * sp * sp - g * 0.9; I.edge = clamp((Math.atan2(need, 9.5) / 0.92 / MAX_EDGE) * smooth(1, 5, sp) + kap * lerp(9, 1.2, smooth(2, 9, sp)), -1, 1); if (sp > 6 && Math.abs(er) > 0.5) I.bx = clamp(er, -0.5, 0.5)
    const s = r.snow; I.by = s.powder > 0.3 ? -0.35 : 0
    // scrub speed by drifting: part-way across the hill still steers towards the side the nose points
    if (sp > vt * (H ? 1.3 : 1.1) || (Math.abs(er) > 0.9 && sp > 4)) this.scrub = true; else if (sp < vt * 0.94) this.scrub = false
    if (this.scrub) { const want = Math.abs(er) > 0.12 ? Math.sign(er) : this.side ?? 1; if ((this.held = (this.held ?? 0) + dt) > 0.5 && want !== this.side) { this.side = want; this.held = 0 } this.side ??= 1; I.brake = clamp(0.42 + (sp - vt) / vt, 0.4, 0.9); I.edge = this.side; I.bx = 0 } else { this.side = undefined; this.held = 1 }
    // bogged down: walk until the hill falls away again
    I.hike = 0; if (this.stuck > 1.2 && !this.walk) this.walk = 3; if (this.walk > 0) { this.walk -= dt; const T = r.world.terrain, ex = (tx - x) / d, ez = (tz - z) / d; if (this.walk < 0.2 && (T.height(x, z) - T.height(x + ex * 9, z + ez * 9)) / 9 < 0.13) this.walk = 1; if (this.walk <= 0 || sp > 4) this.walk = 0; else { I.hike = 1; I.hikeYaw = Math.atan2(tx - x, tz - z); I.edge = I.brake = I.bx = I.point = 0; return } }
    if (sp < vt * 0.55 && Math.abs(er) < 0.8 && !H) I.point = 1; if (H && sp < vt * 0.95) I.point = 0.7; if (sp < 1.5 && this.stuck > 0.6) { I.point = 1; I.edge = clamp(er * 1.5, -1, 1) }
  }
  next(x, z) { for (const h of this.plan.hits ?? []) { if (h === this.last) continue; const dx = x - h.x, dz = z - h.z, a = dx * h.ux + dz * h.uz, b = Math.abs(-dx * h.uz + dz * h.ux); if (a < -3 && a > -(h.reach ?? 46) && b < 5 + -a * 0.3) return h } return null }
  dodge(x, z, sp, r, push) {
    const w = r.world, l = Math.hypot(r.v[0], r.v[2]) || 1, fx = r.v[0] / l, fz = r.v[2] / l, reach = 5 + sp * 1.25; if (sp < 1.5) return; let best = 1e9, side = 0
    w.eachSolid(x + fx * reach * 0.5, z + fz * reach * 0.5, reach * 0.6, (A, i, tree) => { const dx = A[i] - x, dz = A[i + 1] - z, a = dx * fx + dz * fz; if (a < 0.5 || a > reach) return false; const b = -dx * fz + dz * fx, rad = (tree ? 1.1 : 0.9 * A[i + 2] + 0.6) + 0.7; if (Math.abs(b) < rad && a < best) { best = a; side = b >= 0 ? -1 : 1; this.gap = rad - Math.abs(b) } return false })
    if (side) { const k = (this.gap + 1.2) * clamp(1.5 - best / reach, 0.4, 1.5) * 2.2; push(-fz * side * k, fx * side * k); r.input.dodge = 1 }
  }
  airborne(I, r) { const A = r.air, t = this.trick; if (t) { const goal = Math.abs(t.deg ?? 0) * 0.01745, done = Math.abs(A.spin) + Math.abs(r.spinR) * 0.25 > goal; I.bx = done ? clamp(r.spinR * 0.35, -1, 1) : t.spin; if (t.grab && A.t > 0.18 && A.tl > 0.4) { I.grabB = t.grab > 0 ? 1 : 0; I.grabF = t.grab < 0 ? 1 : 0; I.by = t.gy ?? 0 } } else if (!this.trick) { let o = wrapPi(Math.atan2(r.v[0], r.v[2]) - r.yawNow()); if (Math.abs(o) > 1.571) o = wrapPi(o + Math.PI); I.bx = clamp(r.spinR * 0.9 - o * 1.6, -1, 1) } if (A.tl < 0.35) I.crouch = 1 }
  sliding(I, r) { const B = r.bal[0]; I.bx = clamp(-B * 3.2, -1, 1); const L = r.rail.rail.len.at(-1); if (r.rail.s > L - 1.2 - Math.abs(r.rail.sp) * 0.3 && r.rail.s < L - 0.5) I.crouch = 1 }
}

export const TRICKS = [null, (b) => ({ spin: 0, grab: b.rand() < 0.5 ? 1 : -1, gy: 0 }), (b) => ({ spin: (b.rand() < 0.5 ? -1 : 1) * 0.55, deg: 180 }), (b) => ({ spin: b.rand() < 0.5 ? -1 : 1, deg: 360, grab: 1 }), (b) => ({ spin: b.rand() < 0.5 ? -1 : 1, deg: 540, grab: -1 })]
// park jumps and rails as things a brain can aim for
export function parkHits(world, lane, pick = () => null) {
  const F = world.features, P = world.head.park
  if (lane === 'jumps') return F.jumps.map((j) => ({ x: j.x, z: j.z + j.ramp, ux: 0, uz: 1, v: { Small: 9.6, Medium: 12, Large: 13.8, Pro: 16.6 }[j.name], reach: { Small: 40, Medium: 60, Large: 80, Pro: 110 }[j.name], trick: pick(j) }))
  return world.rails.list.filter((r) => r.zone === 'park').map((r) => ({ x: P.x + 6, z: r.pts[0][2] - 0.75, ux: 0, uz: 1, v: 8.2, reach: 40, rail: r.id }))
}
export const boosterHits = (world, route, pick = () => null) => world.features.booters.filter((b) => b.route === route).map((b) => ({ x: b.x, z: b.z, ux: b.ux, uz: b.uz, v: 13, reach: 34, trick: pick(b) }))
