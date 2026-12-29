// The valley as bullets, boots and eyes meet it. The shaders in render/ground.js add up exactly the same heights.
import { clamp, perlin } from './noise.js'

export function decodeWorld(buf) {
  const u8 = new Uint8Array(buf), hl = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + hl))), { N } = head, n = N * N; let o = 4 + hl
  const lo = u8.subarray(o, o + n), hi = u8.subarray(o + n, o + 2 * n); o += 2 * n; const H = new Float32Array(n), q = new Int32Array(n)
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = i + j * N, z = lo[k] | (hi[k] << 8), d = z & 1 ? -(z + 1) / 2 : z / 2; q[k] = d + (i && j ? q[k - 1] + q[k - N] - q[k - N - 1] : i ? q[k - 1] : j ? q[k - N] : head.q0); H[k] = head.lo + q[k] * head.q }
  const plane = () => { const p = u8.slice(o, o + n); o += n; return p }, wood = plane(), grass = plane(), rock = plane(), path = plane(), damp = plane()
  return { head, H, wood, grass, rock, path, damp, far: new Float32Array(buf.slice(o, o + 512 * 512 * 4)) }
}
// ---- tiling detail: tufts and hummocks, and broken rock ----
export const SOFT = { n: 256, period: 32, amp: 0.2 }, CRAG = { n: 256, period: 96, amp: 3.4 }
function tile({ n, period }, fn) {
  const h = new Float32Array(n * n), out = new Float32Array(n * n * 4), c = period / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[i + j * n] = fn(i / n, j / n)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = i + j * n, w = (a, b) => h[((i + a + n) % n) + ((j + b + n) % n) * n]; out[k * 4] = h[k]; out[k * 4 + 1] = (w(1, 0) - w(-1, 0)) / (2 * c); out[k * 4 + 2] = (w(0, 1) - w(0, -1)) / (2 * c) } return out
}
export const softTile = tile(SOFT, (u, v) => { let s = 0; for (const [f, a] of [[3, 0.6], [7, 0.45], [16, 0.26], [37, 0.12]]) s += a * perlin(u * f, v * f, f * 7, f); return s })
export const cragTile = tile(CRAG, (u, v) => { let s = 0, a = 1, n = 0, w = 1; for (const f of [3, 7, 15, 33, 67]) { let r = 1 - Math.abs(perlin(u * f, v * f, f * 3, f)); r *= r * w; w = clamp(r * 1.8); s += a * r; n += a; a *= 0.52 } return s / n - 0.42 })
const sample = (T, n, period, x, z) => { const u = (x / period) * n, v = (z / period) * n, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, m = n - 1, a = i & m, b = (i + 1) & m, c = (j & m) * n, d = ((j + 1) & m) * n; return (T[(a + c) * 4] * (1 - f) + T[(b + c) * 4] * f) * (1 - g) + (T[(a + d) * 4] * (1 - f) + T[(b + d) * 4] * f) * g }

export class Terrain {
  constructor(world) { Object.assign(this, world); const { N, cell, half } = world.head; this.N = N; this.cell = cell; this.half = half; this.size = half * 2 }
  // smooth ground: cubic B-spline through the 2 m heights
  base(x, z) {
    const { N, H } = this, u = clamp((x + this.half) / this.cell, 1, N - 2.001), v = clamp((z + this.half) / this.cell, 1, N - 2.001), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, f2 = f * f, f3 = f2 * f, g2 = g * g, g3 = g2 * g
    const a0 = (1 - 3 * f + 3 * f2 - f3) / 6, a1 = (4 - 6 * f2 + 3 * f3) / 6, a2 = (1 + 3 * f + 3 * f2 - 3 * f3) / 6, a3 = f3 / 6; let k = i - 1 + (j - 1) * N, s = ((1 - 3 * g + 3 * g2 - g3) / 6) * (a0 * H[k] + a1 * H[k + 1] + a2 * H[k + 2] + a3 * H[k + 3])
    k += N; s += ((4 - 6 * g2 + 3 * g3) / 6) * (a0 * H[k] + a1 * H[k + 1] + a2 * H[k + 2] + a3 * H[k + 3]); k += N; s += ((1 + 3 * g + 3 * g2 - 3 * g3) / 6) * (a0 * H[k] + a1 * H[k + 1] + a2 * H[k + 2] + a3 * H[k + 3]); k += N; return s + (g3 / 6) * (a0 * H[k] + a1 * H[k + 1] + a2 * H[k + 2] + a3 * H[k + 3])
  }
  // any of the cover maps, 0..1
  map(A, x, z) { const { N } = this, u = clamp((x + this.half) / this.cell, 0, N - 1.001), v = clamp((z + this.half) / this.cell, 0, N - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, k = i + j * N; return ((A[k] * (1 - f) + A[k + 1] * f) * (1 - g) + (A[k + N] * (1 - f) + A[k + N + 1] * f) * g) / 255 }
  height(x, z) { const r = this.map(this.rock, x, z), p = this.map(this.path, x, z); let h = this.base(x, z) + sample(softTile, SOFT.n, SOFT.period, x, z) * SOFT.amp * (1 - 0.88 * p); if (r > 0.004) h += sample(cragTile, CRAG.n, CRAG.period, x, z) * CRAG.amp * r; return h }
  normal(x, z, o = [0, 1, 0], e = 0.35) { const gx = (this.height(x + e, z) - this.height(x - e, z)) / (2 * e), gz = (this.height(x, z + e) - this.height(x, z - e)) / (2 * e), l = 1 / Math.sqrt(1 + gx * gx + gz * gz); o[0] = -gx * l; o[1] = l; o[2] = -gz * l; return o }
  canopy(x, z) { return this.map(this.wood, x, z) }
  inside(x, z, m = 60) { const h = this.half - m; return Math.abs(x) < h && Math.abs(z) < h }
  // surface of the river near a point, or null away from it
  water(x, z) { const R = this.head.river; if (this.map(this.damp, x, z) < 0.2) return null; let b = 1e9, y = 0; for (let i = 0; i < R.length; i++) { const d = (R[i][0] - x) ** 2 + (R[i][1] - z) ** 2; if (d < b) { b = d; y = R[i][2] } } return b < 900 ? y : null }
  // first meeting of a straight line with the ground: distance along it, or Infinity
  hit(p, d, max = 4000, lift = 0) {
    let t = 0, pt, pg = p[1] - this.height(p[0], p[2]) - lift; if (pg < 0) return 0
    for (let i = 0; i < 4000 && t < max; i++) { const step = Math.max(0.25 + t * 0.0012, pg * 0.42); pt = t; t = Math.min(max, t + step); const y = p[1] + d[1] * t; if (y > 1420 && d[1] >= 0) return Infinity; const x = p[0] + d[0] * t, z = p[2] + d[2] * t; if (!this.inside(x, z, 6)) return Infinity; const g = y - (pg > 14 ? this.base(x, z) : this.height(x, z)) - lift; if (g < 0) { let a = pt, b = t; for (let k = 0; k < 9; k++) { const m = (a + b) / 2; if (p[1] + d[1] * m - this.height(p[0] + d[0] * m, p[2] + d[2] * m) - lift < 0) b = m; else a = m } return (a + b) / 2 } pg = g } return Infinity
  }
  // is the straight line between two points free of ground?
  sees(a, b, lift = 0) { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz) || 1; return this.hit(a, [dx / L, dy / L, dz / L], L - 0.15, lift) === Infinity }
}
