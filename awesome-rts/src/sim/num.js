// Arithmetic that comes out the same in every browser. Only + - * / and Math.sqrt are exact by the standard, so the
// curves below are built from those. Headings: 0 looks along +z and grows towards +x, matching three.js rotation.y.
export const PI = 3.141592653589793, TAU = PI * 2, HALF = PI / 2

export function sin(a) {
  a -= TAU * Math.floor(a / TAU + 0.5)
  const y = 1.2732395447351628 * a - 0.4052847345693511 * a * (a < 0 ? -a : a)
  return 0.225 * (y * (y < 0 ? -y : y) - y) + y
}
export const cos = (a) => sin(a + HALF)
export function atan2(y, x) {
  const ax = x < 0 ? -x : x, ay = y < 0 ? -y : y, hi = ax > ay ? ax : ay
  if (hi === 0) return 0
  const a = (ax < ay ? ax : ay) / hi, s = a * a
  let r = ((-0.0464964749 * s + 0.15931422) * s - 0.327622764) * s * a + a
  if (ay > ax) r = HALF - r
  if (x < 0) r = PI - r
  return y < 0 ? -r : r
}
export const dirOf = (a) => [sin(a), cos(a)]
export const headingOf = (dx, dz) => atan2(dx, dz)
export const len = (x, z) => Math.sqrt(x * x + z * z)
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
export const lerp = (a, b, t) => a + (b - a) * t
// signed smallest turn from b to a
export const angDiff = (a, b) => { const d = a - b; return d - TAU * Math.floor(d / TAU + 0.5) }
export const turnTo = (from, to, max) => from + clamp(angDiff(to, from), -max, max)
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

// mulberry32 on a plain object, so the generator's state can live inside the saved world: o.rng
export function rand(o) {
  o.rng = (o.rng + 0x6d2b79f5) >>> 0
  let t = o.rng
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export const range = (o, a, b) => a + (b - a) * rand(o)
export const int = (o, n) => Math.floor(rand(o) * n)
export const pick = (o, list) => list[int(o, list.length)]

// Repeatable noise from integer hashing.
export function hash2(x, y, seed = 0) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
export function noise(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy)
  return lerp(lerp(hash2(xi, yi, seed), hash2(xi + 1, yi, seed), u), lerp(hash2(xi, yi + 1, seed), hash2(xi + 1, yi + 1, seed), u), v)
}
export const fbm = (x, y, seed = 0) => noise(x, y, seed) * 0.55 + noise(x * 2.1, y * 2.1, seed + 7) * 0.3 + noise(x * 4.3, y * 4.3, seed + 13) * 0.15
