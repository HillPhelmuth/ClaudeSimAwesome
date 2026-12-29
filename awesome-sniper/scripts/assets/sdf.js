// Shapes as distance fields, and turning them into meshes. Used for clothes and gear.
import { MeshoptSimplifier } from 'meshoptimizer'
import { add, cross, lerp, norm, sub } from './mh.js'
await MeshoptSimplifier.ready
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }
export const smax = (a, b, k) => -smin(-a, -b, k)
export const ell = (p, c, r) => { const x = (p[0] - c[0]) / r[0], y = (p[1] - c[1]) / r[1], z = (p[2] - c[2]) / r[2], k0 = Math.hypot(x, y, z), k1 = Math.hypot(x / r[0], y / r[1], z / r[2]); return k1 < 1e-9 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1 }
export const seg = (p, a, b) => { const px = p[0] - a[0], py = p[1] - a[1], pz = p[2] - a[2], x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], t = clamp((px * x + py * y + pz * z) / (x * x + y * y + z * z)); return [Math.hypot(px - x * t, py - y * t, pz - z * t), t] }
export const cap = (p, a, b, ra, rb = ra) => { const [d, t] = seg(p, a, b); return d - lerp(ra, rb, t) }
export const box = (p, c, h, r) => { const q = [0, 1, 2].map((i) => Math.abs(p[i] - c[i]) - h[i] + r); return Math.hypot(...q.map((v) => Math.max(v, 0))) + Math.min(Math.max(...q), 0) - r }
// surface nets: an even quad mesh from a distance field
export function nets(sdf, lo, hi, cell) {
  const n = [0, 1, 2].map((k) => Math.ceil((hi[k] - lo[k]) / cell) + 1), [nx, ny, nz] = n, g = new Float32Array(nx * ny * nz), id = (x, y, z) => x + nx * (y + ny * z), p = [0, 0, 0], B = 4
  for (let z = 0; z < nz; z += B) for (let y = 0; y < ny; y += B) for (let x = 0; x < nx; x += B) { p[0] = lo[0] + (x + 1.5) * cell; p[1] = lo[1] + (y + 1.5) * cell; p[2] = lo[2] + (z + 1.5) * cell; const d = sdf(p), far = Math.abs(d) > cell * 8.5; for (let c = z; c < Math.min(nz, z + B); c++) for (let b = y; b < Math.min(ny, y + B); b++) for (let a = x; a < Math.min(nx, x + B); a++) { if (far) g[id(a, b, c)] = d; else { p[0] = lo[0] + a * cell; p[1] = lo[1] + b * cell; p[2] = lo[2] + c * cell; g[id(a, b, c)] = sdf(p) } } }
  const vid = new Int32Array(nx * ny * nz).fill(-1), pos = [], tri = [], E = []; for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) E.push([[0, a, b], [1, a, b]], [[a, 0, b], [a, 1, b]], [[a, b, 0], [a, b, 1]])
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) { let c = 0; const s = [0, 0, 0]; for (const [a, b] of E) { const va = g[id(x + a[0], y + a[1], z + a[2])], vb = g[id(x + b[0], y + b[1], z + b[2])]; if (va < 0 === vb < 0) continue; const t = va / (va - vb); for (let k = 0; k < 3; k++) s[k] += a[k] + (b[k] - a[k]) * t; c++ } if (!c) continue; vid[id(x, y, z)] = pos.length / 3; pos.push(lo[0] + (x + s[0] / c) * cell, lo[1] + (y + s[1] / c) * cell, lo[2] + (z + s[2] / c) * cell) }
  const q = (i, j, k, l, f) => (f ? tri.push(i, l, k, i, k, j) : tri.push(i, j, k, i, k, l))
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) { const a = g[id(x, y, z)] < 0; if (a !== g[id(x + 1, y, z)] < 0) q(vid[id(x, y - 1, z - 1)], vid[id(x, y, z - 1)], vid[id(x, y, z)], vid[id(x, y - 1, z)], !a); if (a !== g[id(x, y + 1, z)] < 0) q(vid[id(x - 1, y, z - 1)], vid[id(x - 1, y, z)], vid[id(x, y, z)], vid[id(x, y, z - 1)], !a); if (a !== g[id(x, y, z + 1)] < 0) q(vid[id(x - 1, y - 1, z)], vid[id(x, y - 1, z)], vid[id(x, y, z)], vid[id(x - 1, y, z)], !a) }
  const nor = new Float32Array(pos.length), e = cell * 0.5; for (let i = 0; i < pos.length; i += 3) { const v = [pos[i], pos[i + 1], pos[i + 2]], m = [0, 0, 0]; for (let k = 0; k < 3; k++) { const a = [...v], b = [...v]; a[k] += e; b[k] -= e; m[k] = sdf(a) - sdf(b) } const l = Math.hypot(...m) || 1; nor[i] = m[0] / l; nor[i + 1] = m[1] / l; nor[i + 2] = m[2] / l }
  return { pos: Float32Array.from(pos), nor, idx: Uint32Array.from(tri) }
}
const hullOf = (pts) => { const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (l) => { const h = []; for (const q of l) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q) } h.pop(); return h }; return [...half(p), ...half([...p].reverse())] }
// outline of a stack of slices as R(angle, height), smoothed both ways
export function polar(P, faces, y0, y1, step = 0.015, A = 48) {
  const rows = Math.ceil((y1 - y0) / step) + 1, R = new Float32Array(rows * A), C = new Float32Array(rows); let last = null
  for (let r = 0; r < rows; r++) { const h = y0 + r * step, pts = []; for (const f of faces) for (let i = 0; i < f.v.length; i++) { const a = f.v[i] * 3, b = f.v[(i + 1) % f.v.length] * 3, ya = P[a + 1] - h, yb = P[b + 1] - h; if (ya < 0 === yb < 0) continue; const t = ya / (ya - yb); pts.push([lerp(P[a], P[b], t), lerp(P[a + 2], P[b + 2], t)]) } const H = pts.length > 5 ? hullOf(pts) : last; if (!H) continue; if (!last) for (let q = 0; q < r; q++) C[q] = 0; last = H; let z0 = 1e9, z1 = -1e9; for (const p of H) { z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]) } C[r] = (z0 + z1) / 2; for (let k = 0; k < A; k++) { const a = (k / A) * Math.PI * 2, d = [Math.sin(a), Math.cos(a)]; let best = 0; for (let i = 0; i < H.length; i++) { const p = [H[i][0], H[i][1] - C[r]], w = H[(i + 1) % H.length], q = [w[0], w[1] - C[r]], e = [q[0] - p[0], q[1] - p[1]], den = d[0] * e[1] - d[1] * e[0]; if (Math.abs(den) < 1e-12) continue; const t = (p[0] * e[1] - p[1] * e[0]) / den, s = (p[0] * d[1] - p[1] * d[0]) / den; if (t > 0 && s >= -1e-6 && s <= 1.000001) best = Math.max(best, t) } R[r * A + k] = best } }
  for (let it = 0; it < 2; it++) { const S = R.slice(); for (let r = 0; r < rows; r++) for (let k = 0; k < A; k++) { let s = 0, w = 0; for (let a = -1; a <= 1; a++) for (let b = -2; b <= 2; b++) { const q = clamp(r + b, 0, rows - 1); s += S[q * A + ((k + a + A) % A)]; w++ } R[r * A + k] = s / w } }
  return (p) => { const u = clamp((p[1] - y0) / step, 0, rows - 1.001), r = Math.floor(u), f = u - r, c = lerp(C[r], C[r + 1], f), z = p[2] - c; let a = Math.atan2(p[0], z) / (Math.PI * 2); if (a < 0) a += 1; const v = a * A, k = Math.floor(v) % A, g = v - Math.floor(v), at2 = (i) => lerp(R[i * A + k], R[i * A + ((k + 1) % A)], g); return Math.hypot(p[0], z) - lerp(at2(r), at2(r + 1), f) }
}
// fewer triangles over the same surface; keeps every list of `keep` values per vertex
export function lower(m, ratio, error, keep) {
  const pos = Float32Array.from(m.pos), idx = MeshoptSimplifier.simplify(Uint32Array.from(m.idx), pos, 3, Math.floor((m.idx.length * ratio) / 3) * 3, error, ['Prune'])[0], ids = new Map(), V = { idx: [] }; for (const k of Object.keys(keep)) V[k] = []
  for (const i of idx) { let j = ids.get(i); if (j === undefined) { j = ids.size; ids.set(i, j); for (const [k, n] of Object.entries(keep)) for (let c = 0; c < n; c++) V[k].push(m[k][i * n + c]) } V.idx.push(j) } return V
}
export const frame = (a, b) => { const y = norm(sub(b, a)), x = norm(cross(y, [0, 0, 1])); return [x, cross(x, y)] }
export { add }
