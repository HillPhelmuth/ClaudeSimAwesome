// The mountain as physics sees it. The vertex shader in render/terrain.js evaluates exactly the same sum,
// so the board touches the snow you see: baked height (cubic B-spline) + drift/crag detail + built features.
import { clamp, perlin, smooth } from './noise.js'

export function decodeWorld(buf) {
  const u8 = new Uint8Array(buf), hl = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + hl)))
  const { N } = head, n = N * N; let o = 4 + hl
  const lo = u8.subarray(o, o + n), hi = u8.subarray(o + n, o + 2 * n); o += 2 * n
  const H = new Float32Array(n), q = new Int32Array(n)
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = i + j * N, z = lo[k] | (hi[k] << 8), d = z & 1 ? -(z + 1) / 2 : z / 2
    q[k] = d + (i && j ? q[k - 1] + q[k - N] - q[k - N - 1] : i ? q[k - 1] : j ? q[k - N] : head.q0); H[k] = head.lo + q[k] * head.q
  }
  const plane = () => { const p = u8.slice(o, o + n); o += n; return p }, floats = (c) => { const f = new Float32Array(buf.slice(o, o + c * 4)); o += c * 4; return f }
  const depth = plane(), groomed = plane(), ice = plane(), rock = plane(), dens = plane(), wind = plane()
  return { head, H, depth, groomed, ice, rock, dens, wind, far: floats(head.far.N ** 2), trees: floats(head.trees * 4), rocks: floats(head.rocks * 4) }
}

// ---- tiling detail ----
export const SOFT = { n: 256, period: 64 }, CRAG = { n: 256, period: 256 }
function tile({ n, period }, fn) {
  const h = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[i + j * n] = fn(i / n, j / n)
  const out = new Float32Array(n * n * 4), c = period / n
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = i + j * n, w = (a, b) => h[((i + a + n) % n) + ((j + b + n) % n) * n]; out.set([h[k], (w(1, 0) - w(-1, 0)) / (2 * c), (w(0, 1) - w(0, -1)) / (2 * c), 0], k * 4) }
  return out
}
export const softTile = tile(SOFT, (u, v) => {
  // wind-packed drifts run across the storm wind, with finer ripples on top
  let s = 0; for (const [f, a] of [[3, 0.55], [6, 0.42], [13, 0.2], [29, 0.07]]) s += a * perlin(u * f, v * f, f * 7, f)
  const r = perlin(u * 24, v * 6, 91, 24); return s + 0.05 * Math.sign(r) * Math.pow(Math.abs(r), 0.7)
})
export const cragTile = tile(CRAG, (u, v) => {
  let s = 0, a = 1, n = 0, w = 1; for (const f of [4, 8, 17, 37, 71]) { let r = 1 - Math.abs(perlin(u * f, v * f, f * 3, f)); r *= r * w; w = clamp(r * 1.8); s += a * r; n += a; a *= 0.52 } return s / n - 0.42
})
const sample = (T, n, period, x, z) => {
  const u = (x / period) * n, v = (z / period) * n, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, m = n - 1, a = i & m, b = (i + 1) & m, c = (j & m) * n, d = ((j + 1) & m) * n
  return (T[(a + c) * 4] * (1 - f) + T[(b + c) * 4] * f) * (1 - g) + (T[(a + d) * 4] * (1 - f) + T[(b + d) * 4] * f) * g
}

// How strongly each detail layer shows, from the material maps. The shader repeats these two lines.
export const softAmp = (depth, groomed, ice) => (0.05 + 0.2 * depth) * (1 - 0.94 * groomed) * (1 - 0.55 * ice)
export const CRAG_AMP = 5.5

export class Terrain {
  constructor(world, features) {
    Object.assign(this, world); const { N, cell, half } = world.head; this.N = N; this.cell = cell; this.half = half; this.features = features
    // built features live in one atlas of 25 cm height offsets, found through a coarse index grid
    this.patches = features?.patches ?? []; this.atlas = features?.atlas ?? null; this.pindex = new Uint8Array(256 * 256)
    this.patches.forEach((p, q) => { for (let j = Math.floor((p.z0 + half) / 32); j <= Math.floor((p.z0 + p.h * p.cell - 0.01 + half) / 32); j++) for (let i = Math.floor((p.x0 + half) / 32); i <= Math.floor((p.x0 + p.w * p.cell - 0.01 + half) / 32); i++) this.pindex[i + j * 256] = q + 1 })
    this.m = { depth: 0, groomed: 0, ice: 0, rock: 0 }
  }
  base(x, z) {
    const { N, H } = this, u = clamp((x + this.half) / this.cell, 1, N - 2.001), v = clamp((z + this.half) / this.cell, 1, N - 2.001), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j
    const f2 = f * f, f3 = f2 * f, g2 = g * g, g3 = g2 * g
    const a0 = (1 - 3 * f + 3 * f2 - f3) / 6, a1 = (4 - 6 * f2 + 3 * f3) / 6, a2 = (1 + 3 * f + 3 * f2 - 3 * f3) / 6, a3 = f3 / 6
    const b0 = (1 - 3 * g + 3 * g2 - g3) / 6, b1 = (4 - 6 * g2 + 3 * g3) / 6, b2 = (1 + 3 * g + 3 * g2 - 3 * g3) / 6, b3 = g3 / 6
    let k = i - 1 + (j - 1) * N, s = b0 * (a0 * H[k] + a1 * H[k + 1] + a2 * H[k + 2] + a3 * H[k + 3])
    k += N; s += b1 * (a0 * H[k] + a1 * H[k + 1] + a2 * H[k + 2] + a3 * H[k + 3])
    k += N; s += b2 * (a0 * H[k] + a1 * H[k + 1] + a2 * H[k + 2] + a3 * H[k + 3])
    k += N; return s + b3 * (a0 * H[k] + a1 * H[k + 1] + a2 * H[k + 2] + a3 * H[k + 3])
  }
  map(A, x, z) {
    const { N } = this, u = clamp((x + this.half) / this.cell, 0, N - 1.001), v = clamp((z + this.half) / this.cell, 0, N - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, k = i + j * N
    return ((A[k] * (1 - f) + A[k + 1] * f) * (1 - g) + (A[k + N] * (1 - f) + A[k + N + 1] * f) * g) / 255
  }
  // depth in metres of loose snow; the rest are 0..1
  mats(x, z, o = this.m) { o.depth = this.map(this.depth, x, z) * 2.4; o.groomed = this.map(this.groomed, x, z); o.ice = this.map(this.ice, x, z); o.rock = this.map(this.rock, x, z); return o }
  patch(x, z) {
    const i = Math.floor((x + this.half) / 32), j = Math.floor((z + this.half) / 32); if (i < 0 || j < 0 || i > 255 || j > 255) return 0
    const q = this.pindex[i + j * 256]; if (!q) return 0
    const p = this.patches[q - 1], A = this.atlas, u = (x - p.x0) / p.cell - 0.5, v = (z - p.z0) / p.cell - 0.5; if (u < 0 || v < 0 || u > p.w - 1.001 || v > p.h - 1.001) return 0
    const a = u | 0, b = v | 0, f = u - a, g = v - b, k = p.ax + a + (p.ay + b) * A.w, D = A.data
    return (D[k] * (1 - f) + D[k + 1] * f) * (1 - g) + (D[k + A.w] * (1 - f) + D[k + A.w + 1] * f) * g
  }
  height(x, z) {
    const d = this.map(this.depth, x, z), g = this.map(this.groomed, x, z), c = this.map(this.ice, x, z), r = this.map(this.rock, x, z)
    let h = this.base(x, z) + sample(softTile, SOFT.n, SOFT.period, x, z) * softAmp(d * 2.4, g, c)
    if (r > 0.004) h += sample(cragTile, CRAG.n, CRAG.period, x, z) * CRAG_AMP * r
    return h + this.patch(x, z)
  }
  // unit normal from central differences; e is half the footprint in metres
  normal(x, z, o, e = 0.3) {
    const gx = (this.height(x + e, z) - this.height(x - e, z)) / (2 * e), gz = (this.height(x, z + e) - this.height(x, z - e)) / (2 * e), l = 1 / Math.sqrt(1 + gx * gx + gz * gz)
    o[0] = -gx * l; o[1] = l; o[2] = -gz * l; return o
  }
  inside(x, z) { const m = this.half - 450; return Math.abs(x) < m && Math.abs(z) < m }
}
export { smooth }
