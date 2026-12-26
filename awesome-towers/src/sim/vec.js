// Small vector helpers on plain [x, y, z] arrays, plus the seeded random generator.
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const len = (a) => Math.hypot(a[0], a[1], a[2])
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
export const distXZ = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2])
export const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const lerp = (a, b, t) => a + (b - a) * t
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
export const dirOf = (yaw, pitch) => { const c = Math.cos(pitch); return [-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c] }
export const yawOf = (dx, dz) => Math.atan2(-dx, -dz)
export const angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d }
export const turn = (a, b, max) => a + clamp(angDiff(b, a), -max, max)
// Rotate a direction around the vertical axis.
export const rotY = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c] }

export class Rng {
  constructor(seed = 1) { this.s = seed >>> 0 || 1 }
  next() { this.s = (this.s + 0x6d2b79f5) >>> 0; let t = this.s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  range(a, b) { return a + (b - a) * this.next() }
  int(n) { return Math.floor(this.next() * n) }
  pick(a) { return a[this.int(a.length)] }
}

// Closest approach of a segment (o + d*t, 0..maxT) to a sphere. Returns entry t or -1.
export function raySphere(o, d, maxT, c, r) {
  const m = sub(o, c), b = dot(m, d), q = dot(m, m) - r * r
  if (q <= 0) return 0
  if (b > 0) return -1
  const disc = b * b - q
  if (disc < 0) return -1
  const t = -b - Math.sqrt(disc)
  return t <= maxT ? Math.max(0, t) : -1
}
export function rayBox(o, d, maxT, min, max) {
  let t0 = 0, t1 = maxT
  for (let a = 0; a < 3; a++) {
    if (Math.abs(d[a]) < 1e-9) { if (o[a] < min[a] || o[a] > max[a]) return -1; continue }
    let x = (min[a] - o[a]) / d[a], y = (max[a] - o[a]) / d[a]
    if (x > y) { const z = x; x = y; y = z }
    if (x > t0) t0 = x
    if (y < t1) t1 = y
    if (t0 > t1) return -1
  }
  return t0
}
