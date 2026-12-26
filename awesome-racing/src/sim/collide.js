// Cars against walls, posts and each other. Outlines are boxes seen from above; blows land at bumper height so cars pitch and spin properly.
import { clamp } from './noise.js'

const HALF = 0.26 // half the thickness of a wall
const PTS = [[1, 1], [-1, 1], [1, -1], [-1, -1], [0, 1], [0, -1], [1, 0], [-1, 0], [0.98, 0.5], [-0.98, 0.5], [0.98, -0.5], [-0.98, -0.5]]

// outline: centre, half width, half length, flat axes
function outline(c) { const S = c.spec, F = c.F, L = c.L, fl = Math.hypot(F[0], F[2]) || 1, ll = Math.hypot(L[0], L[2]) || 1, mz = (S.min[2] + S.max[2]) / 2, b = (c.box ??= {}); b.hw = S.max[0] - 0.06; b.hl = (S.max[2] - S.min[2]) / 2 - 0.05; b.fx = F[0] / fl; b.fz = F[2] / fl; b.lx = L[0] / ll; b.lz = L[2] / ll; b.x = c.o[0] + F[0] * mz + c.U[0] * 0.5; b.z = c.o[2] + F[2] * mz + c.U[2] * 0.5; b.y = c.o[1] + 0.5 * c.U[1] + F[1] * mz; return b }

export function hitWalls(c, solids) {
  const b = outline(c), cell = solids.at(b.x, b.z)
  for (const w of cell.w) {
    const dx = w.b[0] - w.a[0], dz = w.b[2] - w.a[2], L = Math.hypot(dx, dz), tx = dx / L, tz = dz / L; let nx = -tz, nz = tx, side = (b.x - w.a[0]) * nx + (b.z - w.a[2]) * nz; if (side < 0) { nx = -nx; nz = -nz; side = -side } if (side > 3.4 || b.y - 0.45 > w.y + w.h) continue
    let deep = 0, px = 0, pz = 0
    for (const [u, v] of PTS) { const x = b.x + b.lx * b.hw * u + b.fx * b.hl * v, z = b.z + b.lz * b.hw * u + b.fz * b.hl * v, k = (x - w.a[0]) * tx + (z - w.a[2]) * tz; if (k < -0.05 || k > L + 0.05) continue; const pen = HALF - ((x - w.a[0]) * nx + (z - w.a[2]) * nz); if (pen > deep) { deep = pen; px = x; pz = z } }
    if (!deep) { // the end of a wall poking into the side of the car
      for (const e of w.tips) { const ex = e[0] - b.x, ez = e[2] - b.z, u = ex * b.lx + ez * b.lz, v = ex * b.fx + ez * b.fz, pu = b.hw + HALF * 0.5 - Math.abs(u), pv = b.hl + HALF * 0.5 - Math.abs(v); if (pu <= 0 || pv <= 0) continue; const s = pu < pv ? [-Math.sign(u) * b.lx, -Math.sign(u) * b.lz] : [-Math.sign(v) * b.fx, -Math.sign(v) * b.fz]; c.impulse([e[0] - c.p[0], b.y - c.p[1] - 0.05, e[2] - c.p[2]], [s[0], 0, s[1]], 0.18, 0.3, Math.min(pu, pv), 'wall'); break }
      continue
    }
    c.impulse([px - c.p[0], b.y - c.p[1] - 0.05, pz - c.p[2]], [nx, 0, nz], w.soft ? 0.05 : 0.2, w.soft ? 0.5 : 0.28, deep, 'wall')
  }
  for (const p of cell.p) {
    if (b.y - 0.45 > p.y + p.h || b.y + 0.4 < p.y) continue; const ex = p.x - b.x, ez = p.z - b.z, u = ex * b.lx + ez * b.lz, v = ex * b.fx + ez * b.fz, cu = clamp(u, -b.hw, b.hw), cv = clamp(v, -b.hl, b.hl), du = u - cu, dv = v - cv, d2 = du * du + dv * dv; if (d2 > p.r * p.r) continue; let n, pen; if (d2 > 1e-6) { const d = Math.sqrt(d2); n = [-(du * b.lx + dv * b.fx) / d, 0, -(du * b.lz + dv * b.fz) / d]; pen = p.r - d } else { const pu = b.hw - Math.abs(u), pv = b.hl - Math.abs(v); n = pu < pv ? [-Math.sign(u) * b.lx, 0, -Math.sign(u) * b.lz] : [-Math.sign(v) * b.fx, 0, -Math.sign(v) * b.fz]; pen = Math.min(pu, pv) + p.r }
    const X = b.x + b.lx * cu + b.fx * cv, Z = b.z + b.lz * cu + b.fz * cv; if (p.hard) c.impulse([X - c.p[0], b.y - c.p[1] - 0.05, Z - c.p[2]], n, 0.1, 0.35, pen, p.tree ? 'tree' : 'wall'); else { const m = c.spec.mass, vn = c.v[0] * n[0] + c.v[2] * n[2], j = Math.min(m * 0.5, pen * 9000 + Math.max(0, -vn) * m * 0.1); if (vn < 1) { c.kick([X - c.p[0], b.y - c.p[1] - 0.1, Z - c.p[2]], [n[0] * j, 0, n[2] * j]); if (vn < -4 && !(c.time - (c.tyreHit ?? -1) < 0.3)) { c.tyreHit = c.time; c.events.push({ k: 'tyres', a: clamp(-vn / 25), at: [X, b.y, Z] }) } } }
  }
}

// two boxes: the axis they overlap least on is the way out
export function hitCars(a, b) {
  const dx0 = b.p[0] - a.p[0], dz0 = b.p[2] - a.p[2]; if (dx0 * dx0 + dz0 * dz0 > 30 || Math.abs(a.p[1] - b.p[1]) > 1.25) return false
  const A = outline(a), B = outline(b), dx = B.x - A.x, dz = B.z - A.z; let best = 1e9, nx = 0, nz = 0
  for (const [x, z] of [[A.lx, A.lz], [A.fx, A.fz], [B.lx, B.lz], [B.fx, B.fz]]) { const r = (o) => o.hw * Math.abs(o.lx * x + o.lz * z) + o.hl * Math.abs(o.fx * x + o.fz * z), d = dx * x + dz * z, pen = r(A) + r(B) - Math.abs(d); if (pen <= 0) return false; if (pen < best) { best = pen; const s = d > 0 ? 1 : -1; nx = x * s; nz = z * s } }
  // touch at the average of the corners that are inside the other car
  let X = 0, Z = 0, n = 0; for (const [P, Q] of [[A, B], [B, A]]) for (const [u, v] of PTS) { const x = P.x + P.lx * P.hw * u + P.fx * P.hl * v, z = P.z + P.lz * P.hw * u + P.fz * P.hl * v, ex = x - Q.x, ez = z - Q.z; if (Math.abs(ex * Q.lx + ez * Q.lz) < Q.hw + 0.02 && Math.abs(ex * Q.fx + ez * Q.fz) < Q.hl + 0.02) { X += x; Z += z; n++ } } if (n) { X /= n; Z /= n } else { X = (A.x + B.x) / 2; Z = (A.z + B.z) / 2 }
  const y = (A.y + B.y) / 2 - 0.05, ra = [X - a.p[0], y - a.p[1], Z - a.p[2]], rb = [X - b.p[0], y - b.p[1], Z - b.p[2]], ua = a.velAt(ra), ub = b.velAt(rb), vn = (ub[0] - ua[0]) * nx + (ub[2] - ua[2]) * nz, N = [nx, 0, nz], ma = b.spec.mass / (a.spec.mass + b.spec.mass)
  a.p[0] -= nx * best * ma * 0.6; a.p[2] -= nz * best * ma * 0.6; b.p[0] += nx * best * (1 - ma) * 0.6; b.p[2] += nz * best * (1 - ma) * 0.6; if (vn >= 0) return true
  const j = (-(1 + (vn < -1.5 ? 0.12 : 0)) * vn) / (a.give(ra, N) + b.give(rb, N)), tx = ub[0] - ua[0] - nx * vn, tz = ub[2] - ua[2] - nz * vn, tl = Math.hypot(tx, tz), J = [nx * j, 0, nz * j]; if (tl > 0.05) { const T = [tx / tl, 0, tz / tl], k = Math.min(0.22 * j, tl / (a.give(ra, T) + b.give(rb, T))); J[0] -= T[0] * k; J[2] -= T[2] * k } const K = [-J[0], 0, -J[2]]
  a.kick(ra, K); b.kick(rb, J); a.damage.hit(ra, K, -vn, tl, 'car'); b.damage.hit(rb, J, -vn, tl, 'car'); a.touched = b; b.touched = a; return true
}
