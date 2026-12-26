// Small deterministic maths kit shared by the bake script, the simulation and the renderer.
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
export const lerp = (a, b, t) => a + (b - a) * t
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt))
export const wrapPi = (a) => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI }

// Seeded generator: same seed, same mountain, same run.
export function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const hash2 = (x, y, s) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
// Gradient noise in about [-1, 1]. `wrap` makes it tile with that many cells.
export function perlin(x, y, seed = 0, wrap = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi
  const g = (ix, iy) => {
    let gx = xi + ix, gy = yi + iy
    if (wrap) { gx = ((gx % wrap) + wrap) % wrap; gy = ((gy % wrap) + wrap) % wrap }
    const a = hash2(gx, gy, seed) * Math.PI * 2
    return Math.cos(a) * (fx - ix) + Math.sin(a) * (fy - iy)
  }
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
  return lerp(lerp(g(0, 0), g(1, 0), u), lerp(g(0, 1), g(1, 1), u), v) * 1.5
}
export function fbm(x, y, oct, seed = 0, gain = 0.5, lac = 2) {
  let s = 0, a = 1, n = 0
  for (let i = 0; i < oct; i++) { s += a * perlin(x, y, seed + i * 17); n += a; a *= gain; x = x * lac + 13.7; y = y * lac - 7.3 }
  return s / n
}
export function ridged(x, y, oct, seed = 0, gain = 0.5) {
  let s = 0, a = 1, n = 0, w = 1
  for (let i = 0; i < oct; i++) { let r = 1 - Math.abs(perlin(x, y, seed + i * 31)); r *= r * w; w = clamp(r * 1.7); s += r * a; n += a; a *= gain; x = x * 2.03 + 5.1; y = y * 2.03 + 1.9 }
  return s / n
}
