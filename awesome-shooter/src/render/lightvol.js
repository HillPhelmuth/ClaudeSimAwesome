import * as THREE from 'three'

// Light is worked out once per level on a coarse 3D grid: colour and main direction at every point in the air, with
// walls blocking it. Everything samples the same grid, so monsters are lit like the room they stand in.
export function bakeLight(def, coll, ambient, cell = 2) {
  const C = def.carved(), { min, max } = def.bounds, n = [0, 1, 2].map((a) => Math.max(2, Math.ceil((max[a] - min[a]) / cell))), [X, Y, Z] = n, size = [0, 1, 2].map((a) => (max[a] - min[a]) / n[a])
  const mid = (a, i) => min[a] + (i + 0.5) * size[a], look = [0, 1, 2].map((a) => { const P = C.P[a]; let q = 0; return Array.from({ length: n[a] }, (_, i) => { const v = mid(a, i); while (q < P.length - 2 && P[q + 1] <= v) q++; return q }) })
  const N = X * Y * Z, air = new Uint8Array(N), col = new Float32Array(N * 3), dir = new Float32Array(N * 3), at = (i, j, k) => (k * Y + j) * X + i
  for (let k = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) if (C.get(look[0][i], look[1][j], look[2][k]) < 0) air[at(i, j, k)] = 1
  const c = new THREE.Color(), still = (s) => !s.dynamic
  for (const l of def.lights) {
    c.set(l.color)
    const lo = [0, 1, 2].map((a) => Math.max(0, Math.floor((l.pos[a] - l.r - min[a]) / size[a]))), hi = [0, 1, 2].map((a) => Math.min(n[a] - 1, Math.floor((l.pos[a] + l.r - min[a]) / size[a])))
    for (let k = lo[2]; k <= hi[2]; k++) for (let j = lo[1]; j <= hi[1]; j++) for (let i = lo[0]; i <= hi[0]; i++) {
      const q = at(i, j, k)
      if (!air[q]) continue
      const p = [mid(0, i), mid(1, j), mid(2, k)], v = [l.pos[0] - p[0], l.pos[1] - p[1], l.pos[2] - p[2]], d = Math.hypot(...v)
      if (d > l.r) continue
      const f = l.k * (1 - (d / l.r) ** 2) ** 2 * 1.5
      if (f < 0.01 || (d > 2.5 && !coll.lineClear(p, l.pos, still))) continue
      const o = q * 3
      col[o] += c.r * f; col[o + 1] += c.g * f; col[o + 2] += c.b * f
      const w = f * Math.max(c.r, c.g, c.b) / (d || 1)
      dir[o] += v[0] * w; dir[o + 1] += v[1] * w; dir[o + 2] += v[2] * w
    }
  }
  // Bleed light into the rock next to the air, so filtering near walls does not pull in black.
  for (let pass = 0; pass < 2; pass++) {
    const add = []
    for (let k = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) {
      const q = at(i, j, k)
      if (air[q]) continue
      let m = 0; const s = [0, 0, 0, 0, 0, 0]
      for (const [a, b, d] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const x = i + a, y = j + b, z = k + d; if (x < 0 || y < 0 || z < 0 || x >= X || y >= Y || z >= Z) continue; const o = at(x, y, z); if (!air[o]) continue; m++; for (let e = 0; e < 3; e++) { s[e] += col[o * 3 + e]; s[e + 3] += dir[o * 3 + e] } }
      if (m) add.push([q, s.map((v) => v / m)])
    }
    for (const [q, s] of add) { air[q] = 1; for (let e = 0; e < 3; e++) { col[q * 3 + e] = s[e]; dir[q * 3 + e] = s[e + 3] } }
  }
  const A = new Uint8Array(N * 4), B = new Uint8Array(N * 4), amb = new THREE.Color(ambient ?? '#2c2838')
  for (let q = 0; q < N; q++) {
    const o = q * 3, w = q * 4, m = Math.max(col[o], col[o + 1], col[o + 2], 1e-4), rgb = [col[o] + amb.r, col[o + 1] + amb.g, col[o + 2] + amb.b]
    for (let e = 0; e < 3; e++) { A[w + e] = Math.min(255, Math.round(Math.max(0, rgb[e]) / 2.5 * 255)); B[w + e] = Math.max(0, Math.min(255, Math.round((dir[o + e] / m * 0.5 + 0.5) * 255))) }
    A[w + 3] = B[w + 3] = 255
  }
  const tex = (d) => { const t = new THREE.Data3DTexture(d, X, Y, Z); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t }
  return { col: tex(A), dir: tex(B), min: new THREE.Vector3(...min), inv: new THREE.Vector3(...[0, 1, 2].map((a) => 1 / (max[a] - min[a]))) }
}
