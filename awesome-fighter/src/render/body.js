// Body parts every fighter is built from. All coordinates are the skeleton's own, facing right.
import { MAT, curve, rgb, shade } from './ink.js'

const lerp = (a, b, t) => a + (b - a) * t
export const mid = (a, b, t = 0.5) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]
// a frame riding on a segment: u along it, v across it (left-hand side), in pixels
export const along = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, x = dx / d, y = dy / d; return (u, v = 0) => [a[0] + x * u - y * v, a[1] + y * u + x * v] }
export const turn = (o, ang, k = 1) => { const c = Math.cos(ang) * k, s = Math.sin(ang) * k; return (x, y) => [o[0] + x * c - y * s, o[1] + x * s + y * c] }
// the bend at an elbow or knee, softened. Returns points for t0..t1 where 0 is the root, 1 the joint, 2 the end
export function bend(a, j, b, t0 = 0, t1 = 2, n = 13) { const o = [], r = 0.24; for (let i = 0; i < n; i++) { const t = lerp(t0, t1, i / (n - 1)); if (t < 1 - r) o.push(mid(a, j, t)); else if (t > 1 + r) o.push(mid(j, b, t - 1)); else { const k = (t - 1 + r) / (2 * r), p = mid(a, j, 1 - r), q = mid(j, b, r), u = 1 - k; o.push([u * u * p[0] + 2 * u * k * j[0] + k * k * q[0], u * u * p[1] + 2 * u * k * j[1] + k * k * q[1]]) } } return o }
const at = (prof, t) => { let i = 0; while (i < prof.length - 2 && prof[i + 1][0] <= t) i++; const a = prof[i], b = prof[i + 1], k = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))), s = k * k * (3 - 2 * k); return [lerp(a[1], b[1], s), lerp(a[2] ?? a[1], b[2] ?? b[1], s)] }
export const ARM = [[0, 1, 1.05], [0.35, 0.98, 1.06], [0.8, 0.7, 0.72], [1, 0.74, 0.72], [1.3, 0.92, 0.8], [1.7, 0.66, 0.62], [2, 0.5, 0.5]]
export const LEG = [[0, 1.2, 1.25], [0.4, 1.16, 1.12], [0.85, 0.82, 0.78], [1, 0.84, 0.76], [1.32, 0.72, 1.02], [1.75, 0.52, 0.6], [2, 0.5, 0.5]]
export function limb(k, a, j, b, w, col, { prof = ARM, t0 = 0, t1 = 2, grow = 0, mat = MAT.cloth, cap = 3, n = 13 } = {}) { k.tube(bend(a, j, b, t0, t1, n), (u) => { const [l, r] = at(prof, lerp(t0, t1, u)); return [l * w + grow, r * w + grow] }, col, { mat, cap }) }
// wrapped cloth: bands across a stretch of limb
export function wraps(k, a, j, b, w, prof, t0, t1, n, col) { if (k.mode === 0) return; const P = bend(a, j, b, 0, 2, 41), one = (t) => { const i = Math.min(39, Math.floor(t * 20)), f = along(P[i], P[i + 1]), [l, r] = at(prof, t); return [f(0, l * w * 0.96), f(3, 0), f(0, -r * w * 0.96)] }; for (let i = 0; i < n; i++) k.line(curve(one(lerp(t0, t1, i / (n - 1))), false, 3), 0.75, col) }

export function hand(k, wrist, elbow, kind, r, col, line = [60, 24, 24]) {
  const f = turn(wrist, Math.atan2(wrist[1] - elbow[1], wrist[0] - elbow[0])), P = (l) => l.map(([x, y]) => f(x * r, y * r)), m = { mat: MAT.skin }
  if (kind === 'o') { k.tube(P([[0, 0.1], [0.7, 0.5], [1.25, 0.95]]), (t) => r * lerp(0.42, 0.24, t), col, m); for (const [y, l] of [[0.42, 1.75], [0.1, 1.95], [-0.22, 1.85], [-0.5, 1.55]]) k.tube(P([[0.5, y * 0.8], [l, y * 1.25]]), (t) => r * lerp(0.27, 0.2, t), col, m); k.blob(P([[-0.35, 0.5], [0.5, 0.72], [1.05, 0.4], [1.05, -0.5], [0.45, -0.72], [-0.35, -0.45]]), col, m) }
  else if (kind === 'c') { k.blob(P([[-0.35, 0.55], [0.6, 0.8], [1, 0.2], [0.8, -0.6], [-0.3, -0.5]]), col, m); for (const y of [0.55, 0.18, -0.2, -0.55]) k.tube(curve(P([[0.7, y], [1.45, y * 1.2 + 0.1], [1.6, y * 1.1 - 0.45]]), false, 3), (t) => r * lerp(0.27, 0.13, t), col, m) }
  else { k.blob(P([[-0.4, 0.55], [0.3, 0.86], [1.05, 0.78], [1.36, 0.2], [1.3, -0.5], [0.8, -0.82], [-0.35, -0.55]]), col, m); if (k.mode) { for (const y of [0.42, 0.02, -0.36]) k.line(P([[1.32, y], [0.78, y * 0.9]]), 0.7, line); k.line(P([[0.2, -0.15], [0.72, -0.34], [0.98, -0.08]]), 0.8, line) } }
}
export function shoe(k, an, to, sz, col, sole = '#f2ead8', style = 'shoe') {
  const d = along(an, to), L = Math.hypot(to[0] - an[0], to[1] - an[1]), h = sz; if (style === 'bare') { k.blob([d(-h * 0.7, h * 0.1), d(-h * 0.2, h * 0.75), d(L * 0.45, h * 0.62), d(L, h * 0.16), d(L * 1.08, -h * 0.28), d(L * 0.4, -h * 0.5), d(-h * 0.5, -h * 0.55)], col, { mat: MAT.skin }); if (k.mode) for (const u of [0.86, 0.96]) k.line([d(L * u, h * 0.1), d(L * (u + 0.08), -h * 0.22)], 0.6, [70, 30, 30]); return }
  k.blob([d(-h * 0.85, h * 0.2), d(-h * 0.35, h * 0.95), d(L * 0.35, h * 0.86), d(L * 0.85, h * 0.36), d(L * 1.14, -h * 0.2), d(L * 1.02, -h * 0.62), d(-h * 0.7, -h * 0.66)], col); k.tube([d(-h * 0.72, -h * 0.62), d(L * 0.5, -h * 0.66), d(L * 1.08, -h * 0.55)], () => h * 0.2, sole)
}
// torso as a spine with a front and a back; returns a mapper (t up the spine, v towards the front)
export function trunk(k, J, prof, col, o = {}) {
  const a = [J.hip[0], J.hip[1] - (o.drop ?? 6)], P = curve([a, J.hip, J.mid, J.chest], false, 5); k.tube(P, (t) => at(prof, t), col, { mat: o.mat ?? MAT.cloth, cap: o.cap ?? 3 }); return (t, v) => { const i = Math.min(P.length - 2, Math.max(0, Math.floor(t * (P.length - 1)))), f = along(P[i], P[i + 1]), g = f((t * (P.length - 1) - i) * 5, 0), w = at(prof, t), d = f(0, -v * (v > 0 ? w[1] : w[0])); return [g[0] + d[0] - P[i][0], g[1] + d[1] - P[i][1]] }
}
// a head in three-quarter view. f maps head units (1 = radius) to the page.
export const SKULL = [[-0.86, 0.1], [-0.72, 0.74], [-0.05, 1.04], [0.62, 0.86], [0.88, 0.36], [0.86, -0.08], [0.8, -0.5], [0.46, -0.98], [0.06, -0.92], [-0.5, -0.46]]
export function face(k, f, e, { eye = '#3b2a20', brow = '#2a1a16', lash = 1, skin = '#d99a6c', lip = null, scar = false, beard = null, blink = 0, r = 18, wide = 1 } = {}) {
  if (k.mode === 0) return; const P = (l) => l.map(([x, y]) => f(x, y)), ink = [38, 16, 24], hurt = e === 'hurt', shut = e === 'out' || hurt || blink, big = e === 'shout', px = r / 18
  k.line(P([[0.86, 0.02], [1.02, -0.2], [0.84, -0.27]]), 0.8 * px, ink); k.patch(P([[0.5, -0.3], [0.8, -0.16], [0.82, -0.42], [0.66, -0.6]]), shade(skin, -0.12), { mat: MAT.flat, n: 3 })
  for (const [x, w] of [[0.3, 0.27 * wide], [0.78, 0.15 * wide]]) {
    const y = 0.06; if (shut && e !== 'daze') { k.line(P(hurt ? [[x - w, y + 0.1], [x, y - 0.05], [x + w, y + 0.08]] : [[x - w, y], [x, y - 0.1], [x + w, y]]), 1.5 * px, ink); if (hurt) k.line(P([[x - w * 0.7, y - 0.12], [x + w * 0.6, y - 0.02]]), 0.8 * px, ink) }
    else { const h = big ? 0.2 : e === 'daze' ? 0.17 : e === 'smirk' ? 0.12 : 0.155; k.patch(P([[x - w, y - 0.02], [x - w * 0.4, y + h], [x + w * 0.5, y + h * 0.95], [x + w, y], [x + w * 0.3, y - h * 0.75], [x - w * 0.6, y - h * 0.65]]), '#fff8ec', { mat: MAT.flat, n: 3 }); if (e === 'daze') { k.dot(...f(x + w * 0.2, y), 1.1 * px, 1.1 * px, 0, ink) } else { const c = f(x + w * 0.28, y + 0.01); k.dot(...c, w * r * 0.44, h * r * 0.92, 0, eye); k.dot(...c, w * r * 0.2, h * r * 0.5, 0, ink) } k.line(P([[x - w * 1.25, y - 0.02], [x - w * 0.3, y + h * 1.18], [x + w * 1.1, y + h * 0.7]]), 1.35 * lash * px, ink) }
    const up = e === 'daze' ? 0.42 : big ? 0.31 : hurt ? 0.36 : 0.33, tilt = e === 'calm' ? 0.02 : e === 'smirk' ? (x > 0.5 ? -0.02 : 0.1) : hurt || e === 'daze' ? -0.07 : 0.13; k.line(P([[x - w * 1.3, y + up + tilt * 0.9], [x, y + up + 0.04], [x + w * 1.15, y + up - tilt]]), 2 * px, rgb(brow))
  }
  if (beard) beard(P); const M = { calm: [[0.42, -0.52], [0.62, -0.56], [0.8, -0.5]], smirk: [[0.38, -0.56], [0.64, -0.6], [0.86, -0.42]], daze: null, out: null }
  if (big || hurt || e === 'daze' || e === 'out') { const o = big ? 0.24 : hurt ? 0.17 : 0.1; k.patch(P([[0.4, -0.5], [0.62, -0.44], [0.84, -0.46], [0.8, -0.5 - o], [0.6, -0.56 - o * 1.1], [0.42, -0.52 - o * 0.6]]), [66, 14, 24], { mat: MAT.flat, n: 3 }); if (big) k.patch(P([[0.45, -0.49], [0.62, -0.45], [0.8, -0.48], [0.78, -0.54], [0.5, -0.56]]), '#fff8ec', { mat: MAT.flat, n: 3 }); if (big || hurt) k.line(P([[0.38, -0.48], [0.62, -0.42], [0.88, -0.45]]), 0.9 * px, ink) }
  else if (e === 'grit') { k.patch(P([[0.38, -0.48], [0.62, -0.46], [0.86, -0.42], [0.84, -0.58], [0.62, -0.64], [0.42, -0.62]]), '#fff8ec', { mat: MAT.flat, n: 3 }); k.line(P([[0.36, -0.47], [0.62, -0.45], [0.88, -0.4]]), 1.1 * px, ink); k.line(P([[0.4, -0.62], [0.62, -0.65], [0.86, -0.59]]), 0.9 * px, ink); k.line(P([[0.4, -0.55], [0.86, -0.51]]), 0.6 * px, ink) }
  else { k.line(P(M[e] ?? M.calm), 1.15 * px, lip ? rgb(lip) : ink) } if (scar) k.line(P([[0.1, 0.42], [0.2, -0.1], [0.34, -0.36]]), 1, shade(skin, 0.35))
}
export function ear(k, f, r, skin) { k.ell(...f(-0.32, -0.02), r * 0.16, r * 0.26, 0, skin, { mat: MAT.skin }); if (k.mode) k.line([f(-0.36, 0.1), f(-0.26, 0.02), f(-0.34, -0.12)], 0.7, [90, 40, 40]) }

// hanging things: scarves, tails, coats. Simple rope physics in world space; purely decorative.
export class Chain {
  constructor(n, len, { grav = 0.5, drag = 0.86, stiff = 0, wind = 0 } = {}) { this.n = n; this.len = len; this.o = { grav, drag, stiff, wind }; this.p = null }
  reset(x, y, dx = -1, dy = -0.4) { this.p = Array.from({ length: this.n }, (_, i) => [x + dx * i * this.len, y + dy * i * this.len, x + dx * i * this.len, y + dy * i * this.len]) }
  step(x, y, dirx = 0, diry = 0, t = 0, floor = 2) {
    if (!this.p || Math.abs(this.p[0][0] - x) > 160 || Math.abs(this.p[0][1] - y) > 160) this.reset(x, y, dirx || -1, diry); const { grav, drag, stiff, wind } = this.o, P = this.p; P[0][0] = x; P[0][1] = y
    for (let i = 1; i < this.n; i++) { const q = P[i], vx = (q[0] - q[2]) * drag, vy = (q[1] - q[3]) * drag; q[2] = q[0]; q[3] = q[1]; q[0] += vx + wind * (Math.sin(t * 0.09 + i * 0.7) + 0.6) + dirx * stiff * (1 - i / this.n); q[1] += vy - grav + diry * stiff * (1 - i / this.n) + wind * 0.5 * Math.sin(t * 0.13 + i) }
    for (let it = 0; it < 4; it++) for (let i = 1; i < this.n; i++) { const a = P[i - 1], b = P[i]; let dx = b[0] - a[0], dy = b[1] - a[1]; const d = Math.hypot(dx, dy) || 1e-3, k = (d - this.len) / d; dx *= k; dy *= k; if (i === 1) { b[0] -= dx; b[1] -= dy } else { a[0] += dx / 2; a[1] += dy / 2; b[0] -= dx / 2; b[1] -= dy / 2 } if (b[1] < floor) b[1] = floor }
  }
  local(k) { return (this.p ?? [[k.x, k.y], [k.x, k.y - 1]]).map((p) => k.local(p)) }
}
