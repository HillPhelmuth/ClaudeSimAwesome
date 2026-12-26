// Traces contour lines from the baked mountain for the interface: public/contours.svg. Run after bake-world.js if the terrain changes.
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { decodeWorld, Terrain } from '../src/sim/terrain.js'

const root = path.resolve(import.meta.dirname, '..'), z = zlib.gunzipSync(fs.readFileSync(path.join(root, 'public/assets/world.bin'))), T = new Terrain(decodeWorld(z.buffer.slice(z.byteOffset, z.byteOffset + z.length)))
const N = 230, C = 7600 / N, X0 = -3800, STEP = 90, H = new Float32Array((N + 1) ** 2), G = (i, j) => H[i + j * (N + 1)], B = 34
for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { let s = 0; for (const [a, b] of [[0, 0], [B, 0], [-B, 0], [0, B], [0, -B], [B, B], [-B, -B], [B, -B], [-B, B]]) s += T.height(X0 + i * C + a, X0 + j * C + b); H[i + j * (N + 1)] = s / 9 }
// marching squares, then join the pieces end to end
const lines = (h) => {
  const E = new Map(), key = (p) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`, add = (a, b) => { for (const [p, q] of [[a, b], [b, a]]) { const k = key(p); if (!E.has(k)) E.set(k, []); E.get(k).push(q) } }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = G(i, j), b = G(i + 1, j), c = G(i + 1, j + 1), d = G(i, j + 1), t = (p, q) => (h - p) / (q - p), P = []; if (a > h !== b > h) P.push([i + t(a, b), j]); if (b > h !== c > h) P.push([i + 1, j + t(b, c)]); if (d > h !== c > h) P.push([i + t(d, c), j + 1]); if (a > h !== d > h) P.push([i, j + t(a, d)]); if (P.length >= 2) add(P[0], P[1]); if (P.length === 4) add(P[2], P[3]) }
  const out = [], used = new Set(), pair = (a, b) => [key(a), key(b)].sort().join('|'); for (const [k, list] of E) for (const q0 of list) { const p0 = k.split(',').map(Number); if (used.has(pair(p0, q0))) continue; const L = [p0]; let p = p0, q = q0; for (;;) { used.add(pair(p, q)); L.push(q); const nx = (E.get(key(q)) ?? []).find((r) => !used.has(pair(q, r))); if (!nx) break; p = q; q = nx } out.push(L) } return out
}
const thin = (L, e) => { if (L.length < 3) return L; const [a, b] = [L[0], L.at(-1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); let m = 0, k = 0; for (let i = 1; i < L.length - 1; i++) { const d = l < 1e-6 ? Math.hypot(L[i][0] - a[0], L[i][1] - a[1]) : Math.abs(dy * (L[i][0] - a[0]) - dx * (L[i][1] - a[1])) / l; if (d > m) { m = d; k = i } } return m < e ? [a, b] : [...thin(L.slice(0, k + 1), e).slice(0, -1), ...thin(L.slice(k), e)] }
const S = 1600 / N, paths = ['', '']; let n = 0
for (let h = 180, i = 0; h < 2200; h += STEP, i++) for (const L of lines(h)) { if (L.length < 14) continue; const q = thin(L, 0.22).map(([x, y]) => [Math.round(x * S), Math.round(y * S)]); let s = `M${q[0].join(' ')}`; for (let k = 1; k < q.length; k++) s += `l${q[k][0] - q[k - 1][0]} ${q[k][1] - q[k - 1][1]}`; paths[i % 5 ? 0 : 1] += s.replaceAll(' -', '-'); n++ }
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1600" fill="none" stroke="#dfeaf2" stroke-linejoin="round"><path stroke-width="1" d="${paths[0]}"/><path stroke-width="2.2" d="${paths[1]}"/></svg>`
fs.writeFileSync(path.join(root, 'public/contours.svg'), svg); console.log(n, 'lines,', (svg.length / 1024).toFixed(0), 'KB, zipped', (zlib.gzipSync(svg).length / 1024).toFixed(0), 'KB')
