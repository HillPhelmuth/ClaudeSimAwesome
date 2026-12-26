// Finds a two-lane highway in the scan: two white edge lines, a yellow centre line, dark asphalt between, all on one flat surface.
// The best sideways path along the whole road is chosen at once, so a dirt bank or a bridge parapet cannot pull it off for a few metres.
import { clamp } from '../../src/sim/noise.js'
import { blur, median } from './line.js'

const STEP = 0.25, SIDE = 6, K = (SIDE * 2) / STEP + 1, CELL = 0.5, HW = 12, HC = (HW * 2) / CELL + 1
export function trace(S, n, points, col, [lo, hi]) {
  // height across the road, averaged over 5 m along it
  const sum = new Float64Array(n * HC), cnt = new Float32Array(n * HC)
  for (const [s, d, y] of points) { const c = Math.round((d + HW) / CELL); if (c < 0 || c >= HC) continue; const i = Math.floor(s); for (let k = Math.max(0, i - 2); k <= Math.min(n - 1, i + 2); k++) { sum[k * HC + c] += y; cnt[k * HC + c]++ } }
  const H = (s, d) => { const c = s * HC + Math.round((d + HW) / CELL); return cnt[c] ? sum[c] / cnt[c] : NaN }
  // brightness across the road
  const N = Math.round((SIDE * 2 + 12) / STEP) + 1, at = (d) => Math.round((d + SIDE + 6) / STEP), I = new Float32Array(n * N); for (let s = 0; s < n; s++) for (let c = 0; c < N; c++) I[s * N + c] = S.at(s, col(c * STEP - SIDE - 6), 3, 0)
  const plane = (s, k) => { let w = 0, a = 0, b = 0, ab = 0, bb = 0; for (let d = -3; d <= 3.01; d += CELL) { const y = H(s, k + d); if (!Number.isFinite(y)) continue; w++; a += y; b += d; ab += d * y; bb += d * d } if (w < 5) return null; const m = (w * ab - a * b) / (w * bb - b * b || 1), c = (a - m * b) / w; let e = 0; for (let d = -3; d <= 3.01; d += CELL) { const y = H(s, k + d); if (Number.isFinite(y)) e += (y - c - m * d) ** 2 } return { m, c, e: Math.sqrt(e / w), miss: 1 - w / 13 } }
  const score = new Float32Array(n * K); let lines = 0
  for (let s = 0; s < n; s++) for (let q = 0; q < K; q++) {
    const k = q * STEP - SIDE, v = (d) => { const x = I[s * N + at(k + d)]; return Number.isFinite(x) ? x : 0 }, top = (d) => Math.max(v(d - STEP), v(d), v(d + STEP)); let inn = 0, m = 0; for (const d of [-2.75, -2.25, -1.75, -1.25, 1.25, 1.75, 2.25, 2.75]) { const x = v(d); if (x) { inn += x; m++ } }
    if (m < 4) { score[s * K + q] = -4; continue } inn /= m; const line = (d) => clamp(top(d) / inn - 1.05, 0, 0.8), out = clamp((v(4.75) + v(5.25) + v(-4.75) + v(-5.25)) / 4 / inn - 1, -0.3, 0.6), p = plane(s, k)
    score[s * K + q] = 1.1 * (Math.min(line(3.6), line(-3.6)) + 0.5 * (line(3.6) + line(-3.6)) * 0.5 + 0.6 * line(0)) + 0.5 * out - (p ? 9 * Math.min(p.e, 0.5) + 14 * Math.max(0, Math.abs(p.m) - 0.1) + 2 * p.miss : 4)
  }
  const best = new Float32Array(n * K), from = new Int8Array(n * K); for (let q = 0; q < K; q++) best[q] = score[q]
  for (let s = 1; s < n; s++) for (let q = 0; q < K; q++) { let b = -1e9, f = 0; for (let j = -1; j <= 1; j++) { const p = q + j; if (p < 0 || p >= K) continue; const v = best[(s - 1) * K + p] - 0.35 * Math.abs(j); if (v > b) { b = v; f = j } } best[s * K + q] = b + score[s * K + q]; from[s * K + q] = f }
  let q = 0; for (let k = 1; k < K; k++) if (best[(n - 1) * K + k] > best[(n - 1) * K + q]) q = k
  const c = new Array(n); for (let s = n - 1; s >= 0; s--) { c[s] = q * STEP - SIDE; if (score[s * K + q] > 0.35) lines++; q += from[s * K + q] }
  // shoulders: asphalt goes on as long as the surface stays flat and dark
  const L = [], R = []
  for (let s = 0; s < n; s++) { const p = plane(s, c[s]); let inn = 0; for (const d of [-2.25, -1.5, 1.5, 2.25]) inn += I[s * N + at(c[s] + d)] / 4; for (const [side, out] of [[1, L], [-1, R]]) { let w = lo; if (p) for (; w < hi; w += STEP) { const y = H(s, c[s] + side * w), v = I[s * N + at(c[s] + side * w)]; if (!Number.isFinite(y) || Math.abs(y - p.c - p.m * side * w) > 0.07 + 0.03 * (w - 3) || !(w < 3.95 || v < inn * 1.4)) break } out.push(w) } }
  const tidy = (a) => blur(median(median(a, 6, false), 24, false).map((v) => clamp(v, lo, hi)), 6, false)
  return { off: blur(median(c, 5, false), 3, false), L: tidy(L), R: tidy(R), found: lines / n }
}
