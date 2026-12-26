// Bakes the mountain: shape, erosion, snow cover, pistes, park and village terraces, trees and rocks.
// Usage: node scripts/bake-world.js [--fresh]   (erosion is cached in assets-src)
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { clamp, fbm, lerp, perlin, ridged, rng, smooth } from '../src/sim/noise.js'
import { PARK_ISLES, PARK_X, SPINES, onIsle, parkGround } from '../src/world/features.js'

const ROOT = path.resolve(import.meta.dirname, '..'), CACHE = path.join(ROOT, 'assets-src/eroded.f32')
const N = 2048, CELL = 4, HALF = 4096, SEED = 7
const t0 = performance.now(), log = (...a) => console.log(((performance.now() - t0) / 1000).toFixed(1).padStart(5) + 's', ...a)
const X = (i) => -HALF + i * CELL
const gauss = (d, w) => Math.exp(-(d * d) / (2 * w * w))

// ---- massing: an east-west ridge with three summits, falling south to a village and north to a wild valley ----
function mass(x, z) {
  const wx = x + 260 * fbm(x / 1500, z / 1500, 3, 11), wz = z + 260 * fbm(x / 1500 + 9, z / 1500, 3, 12)
  const zr = -2150 + 330 * Math.sin(wx / 1700 + 0.7)
  const edge = smooth(4300, 7000, Math.abs(x)) * 500
  const top = 1560 + 420 * gauss(wx + 1950, 460) + 760 * gauss(wx + 250, 430) + 540 * gauss(wx - 1600, 520) + 130 * perlin(x / 600, 0.5, 21) - edge
  let h, up
  if (wz > zr) { const t = clamp((wz - zr) / (3350 - zr)); h = top * Math.pow(1 - t, 1.42); up = 1 - t }
  else { const t = clamp((zr - wz) / 3300); h = top * (1 - 0.72 * (1 - Math.pow(1 - t, 1.5))); up = 1 - t * 0.7 }
  const spur = ridged(wx / 1500 + 3.3, wz / 3400, 2, 5) - 0.45
  const crag = ridged(wx / 520, wz / 620, 5, 41) - 0.35
  const roll = fbm(x / 340, z / 340, 4, 61)
  h += spur * 520 * smooth(0.02, 0.5, up) * smooth(1.05, 0.7, up * 0.8)
  h += crag * 230 * smooth(0.28, 0.85, up) + roll * lerp(16, 48, smooth(0, 0.7, up))
  // opposite valley wall to the south, and hills east and west, so the horizon is never empty
  h += smooth(3500, 7500, z) * (700 + 700 * ridged(x / 2600, z / 2600, 5, 77))
  const far = Math.max(Math.abs(x), Math.abs(z)); h += smooth(5200, 11000, far) * (500 + 1500 * ridged(x / 5200 + 1.7, z / 5200, 6, 99)) * (0.35 + 0.65 * smooth(-2, 1, perlin(x / 7000, z / 7000, 3)))
  return h + 40
}

function erode(H) {
  const R = rng(SEED), drops = 900000, rad = 3, brush = []
  let bs = 0
  for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) { const w = Math.max(0, rad - Math.hypot(dx, dz)); if (w > 0) { brush.push([dx, dz, w]); bs += w } }
  const off = Int32Array.from(brush.map(([a, b]) => a + b * N)), bw = Float32Array.from(brush.map((b) => b[2] / bs)), nb = off.length
  for (let d = 0; d < drops; d++) {
    let px = 4 + R() * (N - 9), pz = 4 + R() * (N - 9), dx = 0, dz = 0, sp = 1, wat = 1, sed = 0
    for (let s = 0; s < 42; s++) {
      const ix = px | 0, iz = pz | 0, fx = px - ix, fz = pz - iz, k = ix + iz * N
      const a = H[k], b = H[k + 1], c = H[k + N], e = H[k + N + 1], h = a * (1 - fx) * (1 - fz) + b * fx * (1 - fz) + c * (1 - fx) * fz + e * fx * fz
      const gx = (b - a) * (1 - fz) + (e - c) * fz, gz = (c - a) * (1 - fx) + (e - b) * fx
      dx = dx * 0.28 - gx * 0.72; dz = dz * 0.28 - gz * 0.72
      const l = Math.hypot(dx, dz); if (l < 1e-6) break
      dx /= l; dz /= l; px += dx; pz += dz
      if (px < 4 || pz < 4 || px > N - 6 || pz > N - 6) break
      const jx = px | 0, jz = pz | 0, gx2 = px - jx, gz2 = pz - jz, m = jx + jz * N
      const h2 = H[m] * (1 - gx2) * (1 - gz2) + H[m + 1] * gx2 * (1 - gz2) + H[m + N] * (1 - gx2) * gz2 + H[m + N + 1] * gx2 * gz2, dh = h2 - h
      const cap = Math.max(-dh, 0.04) * sp * wat * 3.2
      if (sed > cap || dh > 0) {
        const dep = dh > 0 ? Math.min(dh, sed) : (sed - cap) * 0.3; sed -= dep
        H[k] += dep * (1 - fx) * (1 - fz); H[k + 1] += dep * fx * (1 - fz); H[k + N] += dep * (1 - fx) * fz; H[k + N + 1] += dep * fx * fz
      } else { const er = Math.min((cap - sed) * 0.28, -dh); for (let i = 0; i < nb; i++) H[k + off[i]] -= er * bw[i]; sed += er }
      sp = Math.sqrt(Math.max(0.01, sp * sp - dh * 0.4)); wat *= 0.985
    }
  }
}
// loose material slides until it rests
function thermal(H, its, talus) {
  const lim = talus * CELL
  for (let it = 0; it < its; it++) for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
    const k = i + j * N, h = H[k]; let best = 0, at = 0
    for (const o of [-1, 1, -N, N]) { const d = h - H[k + o]; if (d > best) { best = d; at = o } }
    if (best > lim) { const mv = (best - lim) * 0.4; H[k] -= mv; H[k + at] += mv }
  }
}
function blur(A, r, passes = 2) {
  let a = Float32Array.from(A), b = new Float32Array(N * N)
  for (let p = 0; p < passes; p++) for (const [s, t] of [[1, N], [N, 1]]) {
    for (let j = 0; j < N; j++) { let sum = 0; const o = j * t, g = (i) => a[o + clamp(i, 0, N - 1) * s]; for (let i = -r; i <= r; i++) sum += g(i); for (let i = 0; i < N; i++) { b[o + i * s] = sum / (2 * r + 1); sum += g(i + r + 1) - g(i - r) } }
    [a, b] = [b, a]
  }
  return a
}
const bil = (A, x, z) => { const u = clamp((x + HALF) / CELL, 0, N - 1.001), v = clamp((z + HALF) / CELL, 0, N - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, k = i + j * N; return (A[k] * (1 - f) + A[k + 1] * f) * (1 - g) + (A[k + N] * (1 - f) + A[k + N + 1] * f) * g }

// ---------------------------------------------------------------- shape
let H = new Float32Array(N * N)
if (fs.existsSync(CACHE) && !process.argv.includes('--fresh')) { H = new Float32Array(fs.readFileSync(CACHE).buffer.slice(0)); log('eroded shape from cache') }
else {
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[i + j * N] = mass(X(i), X(j))
  log('massing'); erode(H); log('water erosion'); thermal(H, 14, 1.25); log('scree')
  fs.writeFileSync(CACHE, Buffer.from(H.buffer))
}

// ---------------------------------------------------------------- snow cover smooths hollows and gentle slopes, leaves crags bare
const slopeOf = (A, k) => Math.hypot(A[k + 1] - A[k - 1], A[k + N] - A[k - N]) / (2 * CELL)
const S1 = blur(H, 2), S2 = blur(H, 7)
const depth = new Float32Array(N * N), rock = new Float32Array(N * N)
for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
  const k = i + j * N, sl = slopeOf(S1, k), hollow = S2[k] - H[k]
  const hold = 1 - smooth(0.86, 1.3, sl)
  const h = lerp(H[k], S1[k], 0.35 + 0.65 * hold)
  depth[k] = clamp(hold * (1.15 + clamp(hollow * 0.09, -0.9, 1.1)) * lerp(0.62, 1, smooth(100, 1300, h)), 0, 2.4)
  rock[k] = clamp(smooth(0.98, 1.4, slopeOf(H, k) * 0.55 + sl * 0.45) + smooth(9, 26, -hollow) * smooth(0.55, 0.9, sl) * 0.8)
}
{ const A = Float32Array.from(H); for (let k = 0; k < N * N; k++) H[k] = lerp(A[k], S1[k], clamp(depth[k] / 1.1) * 0.9 + 0.08) }
log('snow cover')
// no dead ends: flood inwards from the border so every spot has a way down (filled hollows become level snowfields)
{
  const key = new Float32Array(N * N + 1), at = new Int32Array(N * N + 1), seen = new Uint8Array(N * N); let n = 0, filled = 0
  const push = (h, k) => { let i = n++; while (i) { const p = (i - 1) >> 1; if (key[p] <= h) break; key[i] = key[p]; at[i] = at[p]; i = p } key[i] = h; at[i] = k }
  const pop = () => { const r = at[0], h = key[--n], k = at[n]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && key[c + 1] < key[c]) c++; if (h <= key[c]) break; key[i] = key[c]; at[i] = at[c]; i = c } key[i] = h; at[i] = k; return r }
  for (let i = 0; i < N; i++) for (const k of [i, i + (N - 1) * N, i * N, i * N + N - 1]) if (!seen[k]) { seen[k] = 1; push(H[k], k) }
  while (n) { const k = pop(), x = k % N, z = (k / N) | 0; for (const [o, ok] of [[-1, x > 0], [1, x < N - 1], [-N, z > 0], [N, z < N - 1]]) { const q = k + o; if (!ok || seen[q]) continue; seen[q] = 1; const m = H[k] + 0.12; if (H[q] < m) { if (m - H[q] > 0.3) { filled++; depth[q] = Math.max(depth[q], 0.7); rock[q] *= 0.2 } H[q] = m } push(H[q], q) } }
  log('filled', filled, 'cells of dead ends')
}

// ---------------------------------------------------------------- pistes: cheapest pleasant way down
const M = 512, MC = 16
const Hc = new Float32Array(M * M); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) Hc[i + j * M] = S2[Math.min(N - 1, i * 4 + 2) + Math.min(N - 1, j * 4 + 2) * N]
const used = new Float32Array(M * M), haz = new Float32Array(M * M) // bare rock and cliff faces to stay away from
for (let j = 1; j < M - 1; j++) for (let i = 1; i < M - 1; i++) { let r = 0, st = 0; for (let b = -3; b < 7; b += 1) for (let a = -3; a < 7; a += 1) { const k = i * 4 + a + (j * 4 + b) * N; r += rock[k] / 100; st = Math.max(st, slopeOf(H, k)) } haz[i + j * M] = r * 14 + Math.max(0, st - 0.8) * 9 }
// what the smoothed map hides: climbs out of hollows and sudden drops, measured on the real snow (q is uphill of k)
function hidden(q, k, d) { const qi = (q % M) * 4 + 2, qj = ((q / M) | 0) * 4 + 2, ki = (k % M) * 4 + 2, kj = ((k / M) | 0) * 4 + 2, n = Math.max(2, Math.round(d / 4)); let p = H[qi + qj * N], up = 0, dr = 0, cs = 0; const L = Math.hypot(ki - qi, kj - qj), ox = Math.round((-(kj - qj) / L) * 3), oj = Math.round(((ki - qi) / L) * 3), at = (i, j) => H[clamp(i, 0, N - 1) + clamp(j, 0, N - 1) * N]; for (let i = 1; i <= n; i++) { const h = H[Math.round(lerp(qi, ki, i / n)) + Math.round(lerp(qj, kj, i / n)) * N], s = ((p - h) * n) / d; if (s < 0.05) up += 0.05 - s + Math.max(0, -s - 0.02) * 14; else if (s > 0.92) dr += s - 0.92; const a = Math.round(lerp(qi, ki, i / n)), b = Math.round(lerp(qj, kj, i / n)); cs += Math.max(0, Math.abs(at(a + ox, b + oj) - at(a - ox, b - oj)) / (8 * Math.hypot(ox, oj)) - 0.34); p = h } return (up * 45 + dr * 30 + cs * 34) / n } // cs: hills that fall away sideways, where a line can't be held
function route(a, b, ideal = 0.3, avoid = 1, rounds = 60, fine = false) {
  const idx = ([x, z]) => clamp(Math.round((x + HALF) / MC), 1, M - 2) + clamp(Math.round((z + HALF) / MC), 1, M - 2) * M, s = idx(b), pick = typeof a === 'function' ? a : null; let e = pick ? -1 : idx(a) // searched uphill from the finish
  const cost = new Float64Array(M * M).fill(1e12), shut = new Uint8Array(M * M), from = new Int32Array(M * M).fill(-1), heap = [[0, s]]; cost[s] = 0
  const push = (n) => { heap.push(n); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p } }
  const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c } } return r }
  const nb = []; for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) if ((di || dj) && !(Math.abs(di) !== 1 && Math.abs(dj) !== 1 && (di % 2 === 0 && dj % 2 === 0))) nb.push([di + dj * M, Math.hypot(di, dj) * MC])
  while (heap.length) {
    const [c, k] = pop(); if (k === e) break; if (shut[k]) continue; shut[k] = 1
    const i = k % M, j = (k / M) | 0; if (i < 3 || j < 3 || i > M - 4 || j > M - 4) continue
    for (const [o, d] of nb) {
      const q = k + o; if (shut[q]) continue; const g = (Hc[q] - Hc[k]) / d, side = Math.hypot(Hc[k + 1] - Hc[k - 1], Hc[k + M] - Hc[k - M]) / (2 * MC)
      const w = d * (1 + (g < 0.06 ? (0.06 - g) ** 1 * 60 : 0) + Math.max(0, g - ideal) ** 2 * 60 + Math.max(0, side - 0.42) * 9 + used[q] * avoid + haz[q] + (fine ? hidden(q, k, d) : 0))
      if (c + w < cost[q]) { cost[q] = c + w; from[q] = k; push([c + w, q]) }
    }
  }
  if (pick) e = pick(cost)
  const pts = []; for (let k = e; k >= 0; k = from[k]) pts.push([X((k % M) * 4 + 2), X(((k / M) | 0) * 4 + 2)])
  if (pts.length < 3) throw new Error('no route')
  // resample evenly and round the corners
  const rs = (P, st) => { const o = [P[0]]; let acc = 0; for (let i = 1; i < P.length; i++) { let [ax, az] = P[i - 1]; const [bx, bz] = P[i]; let L = Math.hypot(bx - ax, bz - az); while (acc + L >= st) { const t = (st - acc) / L; ax += (bx - ax) * t; az += (bz - az) * t; o.push([ax, az]); L = Math.hypot(bx - ax, bz - az); acc = 0 } acc += L } o.push(P[P.length - 1]); return o }
  let P = rs(pts, 10); for (let it = 0; it < rounds; it++) P = P.map((p, i) => (i && i < P.length - 1 ? [(P[i - 1][0] + p[0] * 2 + P[i + 1][0]) / 4, (P[i - 1][1] + p[1] * 2 + P[i + 1][1]) / 4] : p)); P = rs(P, 8)
  for (const [x, z] of P) { const i = Math.round((x + HALF) / MC), j = Math.round((z + HALF) / MC); for (let b2 = -6; b2 <= 6; b2++) for (let a2 = -6; a2 <= 6; a2++) { const q = i + a2 + (j + b2) * M; if (q > 0 && q < M * M) used[q] = Math.max(used[q], (1 - Math.hypot(a2, b2) / 8.5) * 3) } }
  return P
}
const groomed = new Float32Array(N * N)
// Every run has a shape of its own, laid over the smoothed line. Places are given as fractions of its length.
//   bank: how strongly turns are tipped inwards, with a wall of snow outside   wide: how much the width breathes
//   roll: [from, to, wavelength, height] rollers   gully: [from, to, height] sides curling up like a natural half-pipe
//   isle: [at, side, half length, half width, height] a wooded knoll the run splits around
const plots = []
function carve(P, half, soft, keepCross, groom, C = {}) {
  const n = P.length, len = (n - 1) * 8, seed = Math.round(P[0][0] + P[n >> 1][0]), win = (f, a, b, e = 0.02) => smooth(a, a + e, f) * (1 - smooth(b - e, b, f))
  let kap = P.map((p, i) => { const a = P[Math.max(0, i - 5)], b = P[Math.min(n - 1, i + 5)], x1 = p[0] - a[0], z1 = p[1] - a[1], x2 = b[0] - p[0], z2 = b[1] - p[1], l = Math.hypot(x1, z1) * Math.hypot(x2, z2); return l > 1 ? (x1 * z2 - z1 * x2) / l / 40 : 0 }); for (let it = 0; it < 24; it++) kap = kap.map((k, i) => (kap[Math.max(0, i - 1)] + 2 * k + kap[Math.min(n - 1, i + 1)]) / 4)
  const isles = (C.isle ?? []).map(([f, side, L, w, h]) => ({ s: f * len, side, L, w, h, o: side * (half * 0.42 + w) }))
  // added height, half width on this side, and how wooded the spot is
  const form = (s, o, grade) => {
    const f = s / len, end = smooth(0, 0.03, f) * (1 - smooth(0.95, 1, f)), k = clamp(kap[Math.min(n - 1, Math.round(s / 8))] * 105 * (C.bank ?? 0), -1, 1) * end, out = -Math.sign(k) * o; let hw = half * (1 + (C.wide ?? 0) * perlin(s / 150, 0.5 + (o > 0 ? 3 : 0), seed & 255) * end), y = -k * clamp(o, -half - 8, half + 8) * 0.15 + Math.abs(k) * 3.8 * smooth(half * 0.5, half + 6, out), isle = 0
    for (const [a, b, l, A] of C.roll ?? []) { const w = win(f, a, b, 0.012); if (w > 0) y += w * Math.min(A, (0.62 * grade * l) / Math.PI) * (0.5 - 0.5 * Math.cos(((s - a * len) / l) * Math.PI * 2)) * (1 - 0.5 * smooth(half * 0.7, half * 1.3, Math.abs(o))) }
    for (const [a, b, A] of C.gully ?? []) { const w = win(f, a, b); if (w > 0) y += w * A * (smooth(half * 0.25, half * 1.15, Math.abs(o)) - 0.18) }
    for (const q of isles) { const ds = Math.abs(s - q.s); if (ds > q.L + 60) continue; if (Math.sign(o) === q.side) hw += (Math.abs(q.o) + q.w + 13 - half) * smooth(q.L + 56, q.L * 0.6, ds); const r = Math.hypot((s - q.s) / q.L, (o - q.o) / q.w), e = 1 - smooth(0.42, 1.12, r + 0.12 * perlin(s / 14, o / 9, 77)); isle = Math.max(isle, e); y += q.h * e }
    return [y, hw, isle]
  }
  let E = P.map(([x, z]) => bil(S2, x, z)); for (let it = 0; it < 420; it++) E = E.map((e, i) => (i && i < E.length - 1 ? (E[i - 1] + 2 * e + E[i + 1]) / 4 : e))
  for (let i = 1; i < E.length; i++) E[i] = Math.min(E[i], E[i - 1] - 0.045 * 8)
  for (let i = E.length - 2; i >= 0; i--) E[i] = Math.min(E[i], E[i + 1] + 0.54 * 8)
  const W = half + soft + (isles.length ? 34 : 6), best = new Map()
  for (let s = 0; s < P.length - 1; s++) {
    const [ax, az] = P[s], [bx, bz] = P[s + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1
    const i0 = Math.floor((Math.min(ax, bx) - W + HALF) / CELL), i1 = Math.ceil((Math.max(ax, bx) + W + HALF) / CELL), j0 = Math.floor((Math.min(az, bz) - W + HALF) / CELL), j1 = Math.ceil((Math.max(az, bz) + W + HALF) / CELL)
    for (let j = Math.max(1, j0); j <= Math.min(N - 2, j1); j++) for (let i = Math.max(1, i0); i <= Math.min(N - 2, i1); i++) {
      const x = X(i), z = X(j), t = clamp(((x - ax) * dx + (z - az) * dz) / L2), d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d > W) continue
      const k = i + j * N, o = best.get(k); if (!o || d < o[0]) best.set(k, [d, lerp(E[s], E[s + 1], t), bil(S2, ax + dx * t, az + dz * t), (s + t) * 8, (-(x - ax) * dz + (z - az) * dx) / Math.sqrt(L2), (E[s] - E[s + 1]) / 8])
    }
  }
  for (const [k, [d, e, c, s, o, grade]] of best) {
    const [y, hw, isle] = form(s, Math.abs(o) > d + 0.5 ? Math.sign(o) * d : o, Math.max(0.05, grade)), w = 1 - smooth(hw * 0.8, hw + soft, d), g = (1 - smooth(hw - 5, hw + 3, d)) * (1 - smooth(0.12, 0.5, isle)), cross = clamp(S2[k] - c, -14, 14) * keepCross; if (w <= 0) continue
    H[k] = lerp(H[k], e + cross + y, w); rock[k] *= 1 - smooth(0, 0.7, w)
    depth[k] = lerp(depth[k], Math.max(depth[k], 0.8), w); if (groom) { groomed[k] = Math.max(groomed[k], g); depth[k] = lerp(depth[k], 0.05, g) }
  }
  // where the knolls ended up, so they can be planted
  for (const q of isles) { const i = Math.min(n - 2, Math.round(q.s / 8)), dx = P[i + 1][0] - P[i][0], dz = P[i + 1][1] - P[i][1], l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l; plots.push({ x: P[i][0] - uz * q.o, z: P[i][1] + ux * q.o, ux, uz, L: q.L * 0.78, w: q.w * 0.72 }) }
  return P.map(([x, z], i) => [+x.toFixed(1), +z.toFixed(1), +(E[i] + form(i * 8, 0, 0.2)[0]).toFixed(1)])
}
const flatten = (x0, z0, x1, z1, soft, fn, o = {}) => {
  for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
    const x = X(i), z = X(j), d = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)); if (d > soft) continue
    const k = i + j * N, w = 1 - smooth(0, soft, d); H[k] = lerp(H[k], fn(x, z), w); rock[k] *= 1 - w; if (o.groom != null) { groomed[k] = Math.max(groomed[k], w > 0.97 ? o.groom : 0); depth[k] = lerp(depth[k], o.depth ?? 0.05, smooth(0.6, 1, w)) }
  }
}
// highest reachable point near a target
const peakNear = (x, z, r) => { let b = [x, z], bh = -1; for (let a = -r; a <= r; a += 16) for (let c = -r; c <= r; c += 16) { const h = bil(S2, x + a, z + c); if (Math.hypot(a, c) <= r && h > bh) { bh = h; b = [x + a, z + c] } } return b }

// Village terrace, then the park where a straight 640 m strip needs least earth moved.
const VIL = { x0: 40, z0: 2720, x1: 296, z1: 2976 }
const vy = bil(S2, 168, 2720), vs = 0.085
const vil = (x, z) => vy - (z - VIL.z0) * vs
let park = null
for (let x = -900; x <= 1200; x += 40) for (let z = 1080; z <= 1980; z += 40) {
  const a = bil(S2, x, z), b = bil(S2, x, z + 640), g = (a - b) / 640; if (g < 0.19 || g > 0.31 || (a - g * 640 - vy) / Math.hypot(x - 168, z + 640 - 2720) < 0.11) continue
  let e = 0; for (let dz = 0; dz <= 640; dz += 40) for (let dx = -80; dx <= 80; dx += 40) e += Math.abs(bil(S2, x + dx, z + dz) - (a - g * dz)); e += Math.abs(x - 168) * 0.12 + Math.abs(g - 0.25) * 900
  if (!park || e < park.e) park = { x, z, g, a, e }
}
if (!park) throw new Error('no park site')
const PARK = { x0: park.x - 80, z0: park.z - 20, x1: park.x + 80, z1: park.z + 660, top: park.a, grade: park.g, x: park.x, z: park.z }
log('park site', PARK)
const upTop = peakNear(420, -1500, 220), mid = [clamp(park.x + 60, -500, 900), park.z - 330], base = [168, 2690]
const peaks = [peakNear(-250, -1900, 380), peakNear(-1950, -2000, 380), peakNear(1600, -1950, 420)], heli = []
// a landing zone is a high shoulder with the friendliest line down, not the pointy top
const shoulder = (p, r = 520, below = 330) => (cost) => { const hp = bil(S2, ...p); let best = 1e12, at = -1; for (let j = 4; j < M - 4; j++) for (let i = 4; i < M - 4; i++) { const k = i + j * M, x = X(i * 4 + 2), z = X(j * 4 + 2), h = Hc[k], d = Math.hypot(x - p[0], z - p[1]); if (d > r || h < hp - below || cost[k] > 1e11) continue; const c = cost[k] + (hp - h) * 5 + haz[k] * 60; if (c < best) { best = c; at = k } } return at }
log('stations', upTop, mid, base, 'summits', peaks.map((h) => bil(S2, ...h).toFixed(0)).join(' '))
const named = {}
const go = (id, name, a, b, half, soft, cross, groom, ideal, avoid, C) => { const P = route(a, b, ideal, avoid); named[id] = { name, groomed: groom, half, line: carve(P, half, soft, cross, groom, C) }; const L = named[id].line; log(id, 'length', (L.length * 8) + 'm', 'drop', (L[0][2] - L[L.length - 1][2]).toFixed(0) + 'm') }
go('backbone', 'Backbone', upTop, mid, 20, 34, 0.3, true, 0.3, 1, { bank: 0.9, wide: 0.42, roll: [[0.07, 0.17, 74, 2.8], [0.5, 0.58, 58, 2.1]], gully: [[0.26, 0.4, 5.5]], isle: [[0.45, 1, 34, 9, 3.4], [0.66, -1, 40, 10, 3.2], [0.77, 1, 32, 8, 2.6], [0.89, -1, 44, 10, 3]] })
go('longway', 'The Long Way', [upTop[0] + 30, upTop[1] + 10], [mid[0] + 30, mid[1]], 17, 30, 0.3, true, 0.22, 1.4, { bank: 1.5, wide: 0.38, roll: [[0.2, 0.27, 50, 1.6], [0.6, 0.67, 62, 2.2]], gully: [[0.36, 0.45, 4.2]], isle: [[0.31, -1, 36, 9, 3], [0.52, 1, 42, 10, 3], [0.73, -1, 34, 9, 2.8], [0.86, 1, 46, 11, 3.2]] })
go('lantern', 'Lantern Run', mid, base, 20, 32, 0.25, true, 0.26, 1, { bank: 1.2, wide: 0.36, roll: [[0.16, 0.31, 60, 2]], gully: [[0.52, 0.68, 4]], isle: [[0.4, 1, 34, 9, 2.6], [0.75, -1, 38, 9, 2.6]] })
go('parkway', 'Parkway', mid, [park.x, park.z - 14], 16, 26, 0.25, true, 0.26, 0.2, { bank: 1.4, roll: [[0.28, 0.82, 46, 1.2]] })
go('parkout', 'Park Exit', [park.x, park.z + 652], [base[0] - 20, base[1]], 14, 26, 0.25, true, 0.26, 0.2, { bank: 1.2, gully: [[0.12, 0.9, 5.2]] })
flatten(PARK.x0 - 16, PARK.z0, PARK.x1 + 20, PARK.z1, 46, (x, z) => PARK.top - (z - PARK.z) * PARK.grade + parkGround(x - PARK.x, z - PARK.z), { groom: 1 })
// loose snow on the wooded ridges and up the banks; the groomer only works the floor
for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const lx = X(i) - PARK.x, lz = X(j) - PARK.z; if (lx < -110 || lx > 115 || lz < -30 || lz > 700) continue; const k = i + j * N, side = Math.max(smooth(-66, -76, lx), smooth(82, 92, lx)), top = SPINES.some(([a, b]) => lz > a && lz < b) ? smooth(8.5, 5, Math.abs(lx - PARK_X.spine)) : 0, w = Math.max(side, top * 0.75, onIsle(lx, lz) * 0.9); groomed[k] *= 1 - w; depth[k] = lerp(depth[k], 0.45, w) }
flatten(VIL.x0, VIL.z0, VIL.x1, VIL.z1, 70, vil, { groom: 0.35, depth: 0.12 })
const pad = (p, r, d = 0.05) => { const h = bil(H, ...p); flatten(p[0] - r, p[1] - r, p[0] + r, p[1] + r, r * 1.6, () => h, { groom: 1, depth: d }) }
pad(upTop, 14); pad(mid, 16)
for (let z = PARK.z0 - 40; z <= PARK.z1 + 40; z += 12) for (let x = PARK.x0 - 40; x <= PARK.x1 + 40; x += 12) used[Math.round((x + HALF) / MC) + Math.round((z + HALF) / MC) * M] = 40
// natural lines keep their shape; the bot and other riders use them
const free = {}
const fr = (id, name, a, b, ideal) => { const P = route(a, b, ideal, 0.6, 8, true); free[id] = { name, groomed: false, half: 14, line: P.map(([x, z]) => [+x.toFixed(1), +z.toFixed(1), +bil(H, x, z).toFixed(1)]) }; log(id, 'length', P.length * 8 + 'm') }
fr('corvane', 'Corvane Bowl', shoulder(peaks[0]), [mid[0] - 40, mid[1] - 20], 0.62)
fr('westface', 'West Face', shoulder(peaks[1]), [-1416, 2360], 0.6)
fr('eastspine', 'East Spine', shoulder(peaks[2]), [mid[0] + 200, mid[1] + 60], 0.6)
fr('hush', 'The Hush', [mid[0] - 420, mid[1] - 260], [base[0] - 60, base[1] - 20], 0.42)
for (const id of ['corvane', 'westface', 'eastspine']) { const [x, z] = free[id].line[0]; heli.push([x, z]); const h = bil(H, x, z); flatten(x - 5, z - 5, x + 5, z + 5, 14, () => h); log(id, 'landing zone', x, z, h.toFixed(0) + 'm') }
Object.assign(named, free)

// ---------------------------------------------------------------- maps: wind, ice, trees
const R = rng(SEED + 1), ice = new Float32Array(N * N), wind = new Float32Array(N * N), dens = new Float32Array(N * N)
const Hb = blur(H, 9)
for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
  const k = i + j * N, x = X(i), z = X(j), gx = (H[k + 1] - H[k - 1]) / 8, gz = (H[k + N] - H[k - N]) / 8, sl = Math.hypot(gx, gz), crest = H[k] - Hb[k], n = fbm(x / 90, z / 90, 3, 201)
  const lee = clamp((-gx * 0.9 + -gz * 0.3) / 0.7, -1, 1) // the storm wind blows from the west
  wind[k] = clamp(0.45 + lee * 0.4 - crest * 0.02 + n * 0.25) * smooth(0.45, 0.62, sl) * (1 - smooth(1.05, 1.35, sl)) * smooth(520, 800, H[k]) * (1 - groomed[k]) * (1 - rock[k])
  ice[k] = clamp(smooth(3, 13, crest) * smooth(900, 1400, H[k]) * (0.55 + 0.5 * n - lee * 0.3) + groomed[k] * smooth(0.28, 0.42, sl) * smooth(0.05, 0.5, n) * 0.85)
  depth[k] = clamp(depth[k] * (1 - 0.8 * ice[k]) * (0.85 + 0.35 * lee), 0, 2.4)
  if (!(groomed[k] > 0.1)) depth[k] = lerp(Math.min(depth[k], 0.1), depth[k], smooth(0.05, 0.15, slopeOf(Hb, k))) // wind packs the level snowfields, so nobody wades for minutes
  let d = smooth(1080, 820, H[k] + n * 160) * smooth(0.95, 0.72, sl) * lerp(0.18, 1, smooth(-0.5, 0.05, fbm(x / 210, z / 210, 3, 301)))
  d *= 1 - smooth(0, 0.05, groomed[k]); d *= 1 - smooth(0, 0.4, rock[k]); dens[k] = d
}
const clear = (px, pz, r) => { const c = Math.ceil(r / CELL), i0 = Math.round((px + HALF) / CELL), j0 = Math.round((pz + HALF) / CELL); for (let b = -c; b <= c; b++) for (let a = -c; a <= c; a++) if (Math.hypot(a, b) * CELL <= r) { const k = i0 + a + (j0 + b) * N; if (k >= 0 && k < N * N) dens[k] = 0 } }
for (const r of Object.values(named)) for (const [x, z] of r.line) clear(x, z, r.groomed ? r.half + 5 : 8)
for (let z = VIL.z0 - 20; z <= VIL.z1 + 20; z += 8) for (let x = VIL.x0 - 20; x <= VIL.x1 + 20; x += 8) clear(x, z, 10)
for (let z = PARK.z0; z <= PARK.z1; z += 8) for (let x = PARK.x0 + 16; x <= PARK.x1; x += 8) clear(x, z, 9)
// lift lines
const lifts = [{ id: 'lantern', name: 'Lantern Chair', from: [base[0] - 44, base[1] - 6], to: [mid[0] + 26, mid[1] + 14] }, { id: 'corvane', name: 'Corvane Chair', from: [mid[0] - 30, mid[1] + 6], to: [upTop[0] + 8, upTop[1] + 16] }]
for (const l of lifts) for (let t = 0; t <= 1; t += 0.002) clear(lerp(l.from[0], l.to[0], t), lerp(l.from[1], l.to[1], t), 9)
// how close each 32 m square is to somewhere people ride: woods are planted thickest there, and painted beyond
const near = new Float32Array(256 * 256).fill(1e9); for (const r of Object.values(named)) for (const [x, z] of r.line) { const i0 = Math.floor((x + HALF) / 32), j0 = Math.floor((z + HALF) / 32); for (let j = Math.max(0, j0 - 26); j <= Math.min(255, j0 + 26); j++) for (let i = Math.max(0, i0 - 26); i <= Math.min(255, i0 + 26); i++) { const d = Math.hypot(i * 32 + 16 - HALF - x, j * 32 + 16 - HALF - z), k = i + j * 256; if (d < near[k]) near[k] = d } }
const trees = [], taken = new Uint8Array(N * N)
// what grows where: birch in the valley, dark spruce and larch above it, rime-plastered snow ghosts at the treeline
// 0 spruce, 1 narrow spruce, 2 larch, 3 snow ghost, 4 birch, 5 sapling, 6 snag
const kindAt = (x, z, h) => { const a = fbm(x / 270, z / 270, 3, 411), b = fbm(x / 130 + 7, z / 130, 2, 412); if (h > 850 - a * 170) return R() < 0.8 ? 3 : R() < 0.6 ? 5 : 1; if (h < 400 + a * 190 && b > -0.06) return R() < 0.74 ? 4 : R() < 0.5 ? 0 : 1; if (a > 0.2 && b > -0.16) return R() < 0.7 ? 2 : 1; return R() < 0.035 ? 6 : R() < 0.55 ? 0 : 1 }
const hushL = named.hush.line, old = (x, z) => hushL.some((p, i) => i % 6 === 0 && Math.hypot(p[0] - x, p[1] - z) < 95)
const plant = (x, z, s, kind) => trees.push([x, z, s, kind]), groundAt = (x, z) => H[Math.round((x + HALF) / CELL) + Math.round((z + HALF) / CELL) * N]
for (const q of plots) for (let i = 0, m = Math.round(q.L * q.w * 0.085) + 5; i < m; i++) { const a = R() * 6.283, r = Math.sqrt(R()), u = Math.cos(a) * r * q.L, v = Math.sin(a) * r * q.w, x = q.x + q.ux * u - q.uz * v, z = q.z + q.uz * u + q.ux * v, kd = kindAt(x, z, groundAt(x, z)); plant(x, z, (0.5 + R() * 0.55) * (r > 0.75 ? 0.7 : 1), r > 0.8 && R() < 0.5 ? 5 : kd) }
// the park: firs along both flanks of each ridge leave an aisle down its top; the banks fade up into the wood
for (const [a, b] of SPINES) for (let z = a + 5; z < b - 27; z += 3.4 + R() * 3) for (const s of [-1, 1]) if (R() < 0.86) plant(PARK.x + PARK_X.spine + s * (6.3 + R() * 1.9), PARK.z + z, 0.32 + R() * 0.5, R() < 0.24 ? 5 : R() < 0.6 ? 1 : 0)
for (const [x, z, L, w] of PARK_ISLES) for (let i = 0; i < L * 0.42; i++) { const a = R() * 6.283, r = Math.sqrt(R()) * 0.8; plant(PARK.x + x + Math.cos(a) * r * w, PARK.z + z + Math.sin(a) * r * L, 0.34 + R() * 0.5, R() < 0.3 ? 5 : R() < 0.35 ? 4 : R() < 0.5 ? 0 : 1) }
for (let i = 0; i < 620; i++) { const lz = -10 + R() * 690, s = R() < 0.5 ? -1 : 1, o = R(), lx = s < 0 ? -75 - o * 34 : 86 + o * 30; plant(PARK.x + lx, PARK.z + lz, (0.35 + R() * 0.55) * lerp(0.75, 1.35, o), o < 0.25 && R() < 0.65 ? 5 : R() < 0.2 ? 4 : R() < 0.5 ? 0 : 1) }
for (let it = 0; it < 6000000 && trees.length < 64000; it++) {
  const x = (R() * 2 - 1) * 4000, z = (R() * 2 - 1) * 4000, k = Math.round((x + HALF) / CELL) + Math.round((z + HALF) / CELL) * N
  if (taken[k] || R() > dens[k] * lerp(1, 0.05, smooth(180, 760, near[Math.floor((x + HALF) / 32) + Math.floor((z + HALF) / 32) * 256]))) continue
  taken[k] = 1; const high = smooth(650, 1080, H[k]), s = lerp(0.75 + R() * 0.75, 0.35 + R() * 0.4, high); const kd = kindAt(x, z, H[k]), grown = kd < 2 && H[k] < 700 && old(x, z); trees.push([x, z, kd === 5 ? 0.5 + R() * 0.5 : grown ? s * (1.15 + R() * 0.45) : s, kd])
}
// young firs and brush crowd the edges of runs and the gaps in the woods, so no run ends in a straight line
for (let it = 0, n = 0; it < 3000000 && n < 11000; it++) {
  const x = (R() * 2 - 1) * 3900, z = (R() * 2 - 1) * 3900, i = Math.round((x + HALF) / CELL), j = Math.round((z + HALF) / CELL), k = i + j * N; if (taken[k] || groomed[k] > 0.02 || H[k] > 1000 || rock[k] > 0.3 || near[Math.floor((x + HALF) / 32) + Math.floor((z + HALF) / 32) * 256] > 130 || (x > VIL.x0 - 24 && x < VIL.x1 + 24 && z > VIL.z0 - 24 && z < VIL.z1 + 24)) continue
  let edge = 0; for (const [a, b] of [[3, 0], [-3, 0], [0, 3], [0, -3], [2, 2], [-2, 2], [2, -2], [-2, -2]]) edge = Math.max(edge, groomed[k + a + b * N]); if (R() > (edge > 0.3 ? 0.5 : dens[k] * 0.12)) continue
  taken[k] = 1; n++; plant(x + (R() - 0.5) * 3, z + (R() - 0.5) * 3, 0.45 + R() * 0.6, R() < 0.86 ? 5 : H[k] < 420 ? 4 : 1)
}
const rocks = []
for (let it = 0; it < 400000 && rocks.length < 5200; it++) {
  const x = (R() * 2 - 1) * 3900, z = (R() * 2 - 1) * 3900, k = Math.round((x + HALF) / CELL) + Math.round((z + HALF) / CELL) * N, sl = slopeOf(H, k)
  if (groomed[k] > 0 || (x > VIL.x0 - 30 && x < VIL.x1 + 30 && z > VIL.z0 - 30 && z < VIL.z1 + 30) || (x > PARK.x0 - 20 && x < PARK.x1 + 20 && z > PARK.z0 - 20 && z < PARK.z1 + 20)) continue
  if (R() < rock[k] * 0.35 + smooth(0.55, 0.9, sl) * 0.05 + 0.0035) rocks.push([x, z, 0.35 + R() ** 2.4 * 3.2, R() * 6.28])
}
// boulders and rock steps shouldering onto the high pistes
for (const [id, m] of [['backbone', 260], ['longway', 90]]) for (let i = 0; i < m; i++) { const L = named[id].line, p = L[8 + Math.floor(R() * (L.length - 30))], q = L[L.indexOf(p) + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, s = R() < 0.5 ? -1 : 1, o = s * (named[id].half + 7 + R() * R() * 34), x = p[0] - ((q[1] - p[1]) / l) * o, z = p[1] + ((q[0] - p[0]) / l) * o, k = Math.round((x + HALF) / CELL) + Math.round((z + HALF) / CELL) * N; if (groomed[k] > 0.02 || H[k] < 620) continue; rocks.push([x, z, 0.6 + R() ** 2 * 3.4, R() * 6.28]) }
log('trees', trees.length, 'kinds', trees.reduce((a, t) => { a[t[3]]++; return a }, [0, 0, 0, 0, 0, 0, 0]).join(' '), 'rocks', rocks.length, 'knolls', plots.length)

// ---------------------------------------------------------------- distant ranges on a coarse grid
const FN = 512, FC = 64, far = new Float32Array(FN * FN)
for (let j = 0; j < FN; j++) for (let i = 0; i < FN; i++) { const x = (i - FN / 2) * FC, z = (j - FN / 2) * FC, m = Math.max(Math.abs(x), Math.abs(z)); far[i + j * FN] = m < HALF - 40 ? bil(H, x, z) : mass(x, z) }
// near the border the detailed map eases onto the coarse one so the two meet without a step
const farAt = (x, z) => { const u = clamp(x / FC + FN / 2, 0, FN - 1.001), v = clamp(z / FC + FN / 2, 0, FN - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, k = i + j * FN; return (far[k] * (1 - f) + far[k + 1] * f) * (1 - g) + (far[k + FN] * (1 - f) + far[k + FN + 1] * f) * g }
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = X(i), z = X(j), m = Math.max(Math.abs(x), Math.abs(z)), w = smooth(HALF - 420, HALF - 60, m); if (w > 0) H[i + j * N] = lerp(H[i + j * N], farAt(x, z), w) }

// ---------------------------------------------------------------- pack
const Q = 0.01, lo = H.reduce((a, b) => Math.min(a, b), 1e9), q = Int32Array.from(H, (h) => Math.round((h - lo) / Q)), res = Buffer.alloc(N * N * 2)
// second-order prediction leaves small numbers that compress well; split into byte planes
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = i + j * N, a = i ? q[k - 1] : 0, b = j ? q[k - N] : 0, c = i && j ? q[k - N - 1] : 0, p = i && j ? a + b - c : i ? a : j ? b : q[0]; let d = q[k] - p; d = d < 0 ? -2 * d - 1 : 2 * d; if (d > 65535) throw new Error('residual overflow ' + d + ' at ' + i + ',' + j); res[k] = d & 255; res[k + N * N] = d >> 8 }
const by = (v) => clamp(Math.round(v * 255), 0, 255), planes = [res]
for (const [A, s] of [[depth, 1 / 2.4], [groomed, 1], [ice, 1], [rock, 1], [dens, 1], [wind, 1]]) planes.push(Buffer.from(Uint8Array.from(A, (v) => by(v * s))))
planes.push(Buffer.from(Float32Array.from(far).buffer))
planes.push(Buffer.from(Float32Array.from(trees.flat()).buffer), Buffer.from(Float32Array.from(rocks.flat()).buffer))
fs.mkdirSync(path.join(ROOT, '.shots'), { recursive: true })
const head = { version: 2, N, cell: CELL, half: HALF, lo, q: Q, q0: q[0], far: { N: FN, cell: FC }, trees: trees.length, rocks: rocks.length, routes: named, lifts, heli, stations: { top: upTop, mid, base }, park: PARK, village: { ...VIL, top: vy, grade: vs } }
const hj = Buffer.from(JSON.stringify(head)), pad4 = (4 - (hj.length % 4)) % 4, hl = Buffer.alloc(4); hl.writeUInt32LE(hj.length + pad4)
const out = zlib.gzipSync(Buffer.concat([hl, hj, Buffer.alloc(pad4, 32), ...planes]), { level: 6 })
fs.writeFileSync(path.join(ROOT, 'public/assets/world.bin'), out); log('world.bin', (out.length / 1e6).toFixed(1) + ' MB')

// a shaded picture for checking the layout and for the in-game map
const sharp = (await import('sharp')).default, img = Buffer.alloc(N * N * 3)
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const k = i + j * N, a = clamp(i, 1, N - 2) + clamp(j, 1, N - 2) * N, gx = (H[a + 1] - H[a - 1]) / 8, gz = (H[a + N] - H[a - N]) / 8, l = 1 / Math.hypot(gx, 1, gz), sh = clamp((-gx * -0.55 + 0.62 + -gz * -0.56) * l, 0, 1)
  let c = [lerp(96, 250, sh), lerp(118, 251, sh), lerp(158, 253, sh)]; const mix = (d, w) => { c = c.map((v, q2) => lerp(v, d[q2] * (0.45 + 0.55 * sh), w)) }
  mix([118, 110, 104], rock[k] * 0.85); mix([44, 72, 62], clamp(dens[k] * 1.1) * 0.8); mix([222, 236, 255], groomed[k] * 0.6)
  for (let q2 = 0; q2 < 3; q2++) img[k * 3 + q2] = clamp(c[q2], 0, 255)
}
await sharp(img, { raw: { width: N, height: N, channels: 3 } }).resize(1024, 1024).webp({ quality: 80 }).toFile(path.join(ROOT, 'public/assets/map.webp'))
const col = { backbone: '#d33', longway: '#36c', lantern: '#2a8', parkway: '#e80', parkout: '#e80' }, svg = Object.entries(named).map(([id, r]) => `<polyline points="${r.line.map(([x, z]) => `${(x + HALF) / 8},${(z + HALF) / 8}`).join(' ')}" fill="none" stroke="${col[id] ?? '#a0f'}" stroke-width="2.5"/>`).join('') + lifts.map((l) => `<line x1="${(l.from[0] + HALF) / 8}" y1="${(l.from[1] + HALF) / 8}" x2="${(l.to[0] + HALF) / 8}" y2="${(l.to[1] + HALF) / 8}" stroke="#000" stroke-width="1.5" stroke-dasharray="6 3"/>`).join('') + `<rect x="${(PARK.x0 + HALF) / 8}" y="${(PARK.z0 + HALF) / 8}" width="20" height="85" fill="none" stroke="#f0f"/><rect x="${(VIL.x0 + HALF) / 8}" y="${(VIL.z0 + HALF) / 8}" width="32" height="32" fill="none" stroke="#f00"/>`
await sharp(path.join(ROOT, 'public/assets/map.webp')).composite([{ input: Buffer.from(`<svg width="1024" height="1024">${svg}</svg>`) }]).jpeg({ quality: 88 }).toFile(path.join(ROOT, '.shots/layout.jpg')); log('done')
