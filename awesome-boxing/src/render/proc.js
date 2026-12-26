// Small procedural textures generated once at load: skin pores, sweat beads, noise.
import * as THREE from 'three'

export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

function normalFromHeight(h, n, strength) {
  const d = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const l = h[y * n + ((x + n - 1) % n)], r = h[y * n + ((x + 1) % n)], u = h[((y + n - 1) % n) * n + x], b = h[((y + 1) % n) * n + x]
    const nx = (l - r) * strength, ny = (u - b) * strength, k = 1 / Math.hypot(nx, ny, 1), i = (y * n + x) * 4
    d[i] = (nx * k * 0.5 + 0.5) * 255; d[i + 1] = (ny * k * 0.5 + 0.5) * 255; d[i + 2] = (k * 0.5 + 0.5) * 255
    d[i + 3] = Math.min(255, Math.max(0, h[y * n + x] * 255))
  }
  return tex(d, n)
}
function tex(d, n) {
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat)
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true
  return t
}
// Pores: jittered cells whose centres sink and whose borders form the fine criss-cross of real skin.
export function poreNormal(n = 512, cells = 46, seed = 3) {
  const r = rng(seed), px = [], h = new Float32Array(n * n)
  for (let i = 0; i < cells * cells; i++) px.push([r(), r(), 0.5 + r() * 0.5])
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x / n) * cells, v = (y / n) * cells, cx = Math.floor(u), cy = Math.floor(v)
    let a = 9, b = 9, w = 1
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const p = px[((cy + j + cells) % cells) * cells + ((cx + i + cells) % cells)], d = Math.hypot(cx + i + p[0] - u, cy + j + p[1] - v)
      if (d < a) { b = a; a = d; w = p[2] } else if (d < b) b = d
    }
    h[y * n + x] = Math.min(0.5, (b - a) * 1.1) - Math.exp(-a * a * 26) * 0.55 * w
  }
  return normalFromHeight(h, n, 1.7)
}
// Sweat: domed beads of mixed size plus a few runs. Height is kept in alpha.
export function sweatNormal(n = 512, seed = 9) {
  const r = rng(seed), h = new Float32Array(n * n)
  const bead = (cx, cy, rad, sy = 1) => {
    const R = Math.ceil(rad * Math.max(1, sy))
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
      const d = Math.hypot(x, y / sy) / rad; if (d >= 1) continue
      const i = ((Math.round(cy) + y + n * 4) % n) * n + ((Math.round(cx) + x + n * 4) % n)
      h[i] = Math.max(h[i], Math.sqrt(1 - d * d) * Math.min(1, rad / 7))
    }
  }
  for (let i = 0; i < 1500; i++) bead(r() * n, r() * n, 1.4 + r() ** 3 * 5.5)
  for (let i = 0; i < 26; i++) { let x = r() * n, y = r() * n; const l = 20 + r() * 70; for (let k = 0; k < l; k++) { bead(x, y, 1.8 + (k > l - 5 ? 2 : 0), 1.3); y += 1.4; x += (r() - 0.5) * 1.1 } }
  return normalFromHeight(h, n, 3.2)
}
export function noiseTexture(n = 256, seed = 5) {
  const r = rng(seed), d = new Uint8Array(n * n * 4), layers = []
  for (let o = 0; o < 4; o++) { const g = 8 << o; layers.push({ g, v: Array.from({ length: g * g * 3 }, r) }) }
  const sm = (t) => t * t * (3 - 2 * t)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 3; c++) {
    let s = 0, a = 0.5
    for (const { g, v } of layers) {
      const u = (x / n) * g, w = (y / n) * g, i = Math.floor(u), j = Math.floor(w), fu = sm(u - i), fw = sm(w - j)
      const q = (p, t) => v[(((t + g) % g) * g + ((p + g) % g)) * 3 + c]
      s += a * ((q(i, j) * (1 - fu) + q(i + 1, j) * fu) * (1 - fw) + (q(i, j + 1) * (1 - fu) + q(i + 1, j + 1) * fu) * fw); a *= 0.5
    }
    d[(y * n + x) * 4 + c] = (s / 0.9375) * 255; d[(y * n + x) * 4 + 3] = r() * 255
  }
  return tex(d, n)
}
let shared = null
export function procTextures() { return (shared ??= { pores: poreNormal(), sweat: sweatNormal(), noise: noiseTexture() }) }
