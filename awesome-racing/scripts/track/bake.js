// Turns survey data into one track file the game can load. node scripts/track/bake.js laguna
// Writes public/assets/<id>.json (layout), <id>.bin (arrays) and <id>_photo.webp (ground colour).
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { PLACES, centre, loadGrid, roads } from './survey.js'
import { extract } from './extract.js'
import { trace } from './trace.js'
import { Locator, blur, curvature, median, normals, resample } from './line.js'
import { clamp, lerp, mod, rng, smooth } from '../../src/sim/noise.js'

const id = process.argv[2], P = PLACES[id]
if (!P) throw new Error(`Unknown place "${id}"`)
const OUT = path.resolve(import.meta.dirname, '../../public/assets'), t0 = Date.now()
const say = (...a) => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s`, ...a)

const ways = roads(id), loop = P.loop
const isPit = (r) => /Pit/.test(r.tags.name ?? '')
let line = centre(id, ways)
const [survey, dem, photo] = await Promise.all([extract(id, line), loadGrid(id, 'dem'), loadGrid(id, 'photo')])
const pts = survey.pts, count = pts.length / 5
say(`${count} lidar points near the road, line ${line.length} m`)

const demAt = (x, z) => {
  const u = clamp((x - dem.x0) / dem.res - 0.5, 0, dem.w - 1.001), v = clamp((z - dem.z0) / dem.res - 0.5, 0, dem.h - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, D = dem.data, k = i + j * dem.w
  return (D[k] * (1 - a) + D[k + 1] * a) * (1 - b) + (D[k + dem.w] * (1 - a) + D[k + dem.w + 1] * a) * b
}

// ---------------------------------------------------------------- where the asphalt really is
// Lidar brightness in road space: dark is asphalt, bright is paint, dirt and dry grass.
const PX = 0.25, HALF = 20, COLS = (HALF * 2) / PX
function strip(L, n) {
  const sum = new Float32Array(n * COLS), cnt = new Float32Array(n * COLS), where = new Float32Array(count * 2).fill(NaN)
  for (let i = 0; i < count; i++) {
    const q = L.locate(pts[i * 5], pts[i * 5 + 2], 28)
    if (q) { where[i * 2] = q[0]; where[i * 2 + 1] = q[1] }
  }
  decks(L, where)
  for (let i = 0; i < count; i++) {
    const s = where[i * 2], d = where[i * 2 + 1]
    if (!use[i] || !Number.isFinite(s) || Math.abs(d) >= HALF - 0.01) continue
    const k = (Math.floor(s) % n) * COLS + Math.floor((d + HALF) / PX)
    sum[k] += pts[i * 5 + 4]; cnt[k]++
  }
  const at = (s, c, ls, lc) => { // mean brightness in a window
    let a = 0, b = 0
    for (let j = -ls; j <= ls; j++) { const y = loop ? mod(s + j, n) : s + j; if (y < 0 || y >= n) continue; for (let i = Math.max(0, c - lc); i <= Math.min(COLS - 1, c + lc); i++) { a += sum[y * COLS + i]; b += cnt[y * COLS + i] } }
    return b ? a / b : NaN
  }
  return { at, where }
}
// Bridge decks are missing from a bare-earth survey, but the scanner did hit them. Take the points at deck level instead of ground points there.
let spans = [], use = new Uint8Array(count)
function decks(L, where) {
  spans = ways.filter((r) => P.bridges && r.tags.highway && r.tags.bridge).map((r) => {
    const a = L.locate(...r.pts[0], 40), b = L.locate(...r.pts.at(-1), 40); if (!a || !b) return null
    const s0 = Math.floor(Math.min(a[0], b[0])), s1 = Math.ceil(Math.max(a[0], b[0])); return s1 - s0 < 12 ? null : { name: r.tags.name, s0, s1, ...P.bridges[r.tags.name] }
  }).filter(Boolean).sort((a, b) => a.s0 - b.s0)
  for (let i = 0; i < count; i++) use[i] = pts[i * 5 + 3] % 100 === 2 ? 1 : 0
  for (const b of spans) for (let go = 0; go < 2; go++) {
    const rows = Array.from({ length: b.s1 - b.s0 + 1 }, () => []), ends = [[], []], mine = []
    for (let i = 0; i < count; i++) { const s = where[i * 2], d = where[i * 2 + 1]; if (!Number.isFinite(s) || s < b.s0 - 12 || s > b.s1 + 12) continue; const c = pts[i * 5 + 3] % 100, y = pts[i * 5 + 1]; if (c === 7 || c === 18) { use[i] = 0; continue } if (Math.abs(d) < 3 && c === 2 && s < b.s0 - 3) ends[0].push(y); if (Math.abs(d) < 3 && c === 2 && s > b.s1 + 3) ends[1].push(y); if (s >= b.s0 && s <= b.s1) mine.push(i) }
    const mid = (v) => v.sort((p, q) => p - q)[v.length >> 1], ya = mid(ends[0]), yb = mid(ends[1]), at = (s) => lerp(ya, yb, clamp((s - b.s0) / (b.s1 - b.s0)))
    for (const i of mine) { const s = where[i * 2], y = pts[i * 5 + 1]; if (Math.abs(where[i * 2 + 1]) < 5 && Math.abs(y - at(s)) < 1.6) rows[Math.floor(s) - b.s0].push(y) }
    const lvl = blur(median(rows.map((r) => (r.length > 1 ? mid(r) : NaN)), 6, false).map((v, k) => (Number.isFinite(v) ? v : at(b.s0 + k))), 3, false); b.level = lvl; let n = 0
    for (const i of mine) { const s = where[i * 2]; use[i] = Math.abs(pts[i * 5 + 1] - lvl[Math.floor(s) - b.s0]) < 0.5 && Math.abs(where[i * 2 + 1]) < 7 ? 1 : 0; n += use[i] } b.points = n
    // the map's idea of where a bridge ends can be metres short: go on until there is ground at deck level
    if (go) break; let grew = false; for (const dir of [-1, 1]) { const e = dir < 0 ? b.s0 : b.s1, y0 = dir < 0 ? lvl[0] : lvl.at(-1), m = dir < 0 ? (lvl[0] - lvl[20]) / 20 : (lvl.at(-1) - lvl.at(-21)) / 20, g = [1, -1].map(() => Array.from({ length: 45 }, () => [])); for (let i = 0; i < count; i++) { const k = Math.floor((where[i * 2] - e) * dir), d = where[i * 2 + 1]; if (k >= 0 && k < 45 && Math.abs(d) > 3.2 && Math.abs(d) < 4.6 && pts[i * 5 + 3] % 100 === 2) g[d > 0 ? 0 : 1][k].push(pts[i * 5 + 1]) } const firm = (k) => g.every((q) => { const v = [...q[k], ...q[k + 1], ...q[k + 2]]; return v.length > 4 && Math.abs(mid(v) - y0 - m * k) < 0.8 }); let k = 1; while (k < 40 && !firm(k)) k++; if (k > 2 && k < 40) { if (dir < 0) b.s0 = Math.max(0, b.s0 - k - 2); else b.s1 += k + 2; grew = true } } if (!grew) break
  }
}
const bridgeAt = (s) => spans.find((b) => s >= b.s0 && s <= b.s1)
const col = (d) => clamp(Math.floor((d + HALF) / PX), 0, COLS - 1)

function edges(S, n) {
  const L = [], R = []
  for (let s = 0; s < n; s++) {
    const base = S.at(s, col(0), 5, 10)
    const find = (side) => {
      for (let d = 3; d < 11; d += PX) if (S.at(s, col(side * d), 4, 0) > base * 1.42 + 1500 && S.at(s, col(side * (d + 0.3)), 4, 1) > base * 1.25) return d
      return NaN
    }
    L.push(find(1)); R.push(find(-1))
  }
  const tidy = (a) => blur(median(median(a, 9, loop), 41, loop).map((v) => clamp(Number.isFinite(v) ? v : P.lane ?? 6, ...(P.widths ?? [3, 8.5]))), 6, loop)
  return { L: tidy(L), R: tidy(R), found: (L.filter(Number.isFinite).length + R.filter(Number.isFinite).length) / (2 * n) }
}

let N, L, S, E
for (let pass = 0; pass < 3; pass++) {
  N = normals(line, loop); L = new Locator(line, N, loop); S = strip(L, line.length); if (loop) E = edges(S, line.length); else { const p = []; for (let i = 0; i < count; i++) if (use[i] && Math.abs(S.where[i * 2 + 1]) < 12) p.push([S.where[i * 2], S.where[i * 2 + 1], pts[i * 5 + 1]]); E = trace(S, line.length, p, col, P.widths) }
  const off = E.off ?? E.L.map((l, i) => (l - E.R[i]) / 2)
  say(`pass ${pass}: edges found on ${(E.found * 100).toFixed(0)}%, width ${Math.min(...E.L.map((l, i) => l + E.R[i])).toFixed(1)} to ${Math.max(...E.L.map((l, i) => l + E.R[i])).toFixed(1)} m, centre off by ${(off.reduce((a, b) => a + Math.abs(b), 0) / off.length).toFixed(2)} m`)
  if (pass < 2) line = blur(resample(blur(line.map((p, i) => [p[0] + N[i][0] * off[i], p[1] + N[i][1] * off[i]]), 4, loop), 1, loop), 2, loop)
}
const n = line.length

// ---------------------------------------------------------------- road surface height
// Every cell gets a small tilted plane fitted to the ground points around it. The kernel is wide enough to average out
// the scanner's own noise of a few centimetres and narrow enough to keep real bumps, dips and camber.
const STEP = 0.5, REACH = 14, W = (REACH * 2) / STEP + 1, bins = Array.from({ length: n }, () => [])
for (let i = 0; i < count; i++) {
  const s = S.where[i * 2], d = S.where[i * 2 + 1]
  if (use[i] && Number.isFinite(s) && Math.abs(d) < REACH + 1.5) bins[Math.floor(s) % n].push(s, d, pts[i * 5 + 1])
}
// Bridges over the track are sometimes labelled as ground. Compare every point with the road level a little way before and after.
const level = bins.map((b) => { const y = []; for (let i = 0; i < b.length; i += 3) if (Math.abs(b[i + 1]) < 4) y.push(b[i + 2]); y.sort((p, q) => p - q); return y.length ? y[Math.floor(y.length * 0.1)] : NaN })
const mid = (s, a, b) => { const v = []; for (let k = a; k <= b; k++) { const y = level[loop ? mod(s + k, n) : clamp(s + k, 0, n - 1)]; if (Number.isFinite(y)) v.push(y) } v.sort((p, q) => p - q); return v[v.length >> 1] }
let dropped = 0
const wrong = new Uint8Array(count)
for (let i = 0; i < count; i++) {
  const s = S.where[i * 2], d = S.where[i * 2 + 1]
  if (!loop || !use[i] || !Number.isFinite(s) || Math.abs(d) > 9) continue // the coast road has steep banks and nothing overhead
  const k = Math.floor(s) % n
  if (pts[i * 5 + 1] - (mid(k, -22, -12) + mid(k, 12, 22)) / 2 > 2.4) { wrong[i] = 1; dropped++ }
}
for (const b of bins) b.length = 0
for (let i = 0; i < count; i++) {
  const s = S.where[i * 2], d = S.where[i * 2 + 1]
  if (!wrong[i] && use[i] && Number.isFinite(s) && Math.abs(d) < REACH + 1.5) bins[Math.floor(s) % n].push(s, d, pts[i * 5 + 1])
}
say(`${dropped} overhead bridge points were labelled as ground and left out`)
const road = new Float32Array(n * W)
let sq = 0, m2 = 0, holes = 0
for (let s = 0; s < n; s++) {
  const near = []
  for (let k = -4; k <= 4; k++) { const j = loop ? mod(s + k, n) : s + k; if (j < 0 || j >= n) continue; const b = bins[j]; for (let i = 0; i < b.length; i += 3) { let u = b[i] - s; if (loop) u = mod(u + n / 2, n) - n / 2; near.push(u, b[i + 1], b[i + 2]) } }
  for (let c = 0; c < W; c++) {
    const d = c * STEP - REACH, on = Math.abs(d) < E.L[s] + 1, ss = on ? 1.5 : 1.1, sd = on ? 0.75 : 0.6
    let w = 0, a = 0, b = 0, aa = 0, ab = 0, bb = 0, h = 0, ah = 0, bh = 0
    for (let i = 0; i < near.length; i += 3) {
      const v = near[i + 1] - d
      if (v > 2 || v < -2) continue
      const u = near[i], q = Math.exp(-(u * u) / (2 * ss * ss) - (v * v) / (2 * sd * sd)), y = near[i + 2]
      w += q; a += q * u; b += q * v; aa += q * u * u; ab += q * u * v; bb += q * v * v; h += q * y; ah += q * u * y; bh += q * v * y
    }
    let y = NaN
    if (w > 1.2) {
      const m = [[w, a, b], [a, aa + 0.05 * w, ab], [b, ab, bb + 0.02 * w]], det = (M) => M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0])
      y = det([[h, a, b], [ah, m[1][1], ab], [bh, ab, m[2][2]]]) / det(m)
    }
    if (!Number.isFinite(y)) { holes++; y = demAt(line[s][0] + N[s][0] * d, line[s][1] + N[s][1] * d) }
    road[s * W + c] = y
  }
}
for (const b of spans) for (let s = b.s0; s <= b.s1; s++) { // the deck ends at its parapets; beyond them carry its edge out level
  const y = (d) => road[s * W + Math.round((d + REACH) / STEP)], ok = (d) => Math.abs(y(d) - b.level[s - b.s0]) < 0.5
  let l = 2, r = -2; while (l < 3.5 && ok(l + STEP)) l += STEP; while (r > -3.5 && ok(r - STEP)) r -= STEP
  const yl = y(l), yr = y(r); for (let c = 0; c < W; c++) { const d = c * STEP - REACH; if (d > l) road[s * W + c] = yl; else if (d < r) road[s * W + c] = yr; else if (!ok(d)) road[s * W + c] = lerp(yr, yl, (d - r) / (l - r)) }
}
// Beside a cliff the averaging lets the asphalt sag towards the drop. Hold it to its own plane out to the edge and a narrow shoulder,
// which also flattens the odd car that was driving along when the scanner passed.
if (!loop) for (let s = 0; s < n; s++) if (!bridgeAt(s)) {
  let w = 0, a = 0, b = 0, ab = 0, bb = 0; for (let d = -3; d <= 3; d += STEP) { const y = road[s * W + Math.round((d + REACH) / STEP)]; w++; a += y; b += d; ab += d * y; bb += d * d } const m = (w * ab - a * b) / (w * bb - b * b), c0 = (a - m * b) / w
  for (let c = 0; c < W; c++) { const d = c * STEP - REACH, h = d > 0 ? E.L[s] : E.R[s], u = Math.abs(d); if (u > h + 1.6) continue; const k = 1 - smooth(h + 0.6, h + 1.6, u), y = road[s * W + c], q = c0 + m * d, z = u <= 3 ? 0.055 : 0.04; road[s * W + c] = lerp(y, clamp(y, q - z, q + z), k) }
}
// Whatever sharp step is left in the lanes gets bridged from 5 m before to 5 m after.
if (!loop) for (let c = Math.round((REACH - 4) / STEP); c <= Math.round((REACH + 4) / STEP); c++) for (let s = 6; s < n - 6; s++) { const y = (k) => road[(s + k) * W + c]; if (bridgeAt(s) || Math.abs(y(1) - 2 * y(0) + y(-1)) < 0.045) continue; const a = y(-5), b = y(5); for (let k = -4; k <= 4; k++) road[(s + k) * W + c] = lerp(a, b, (k + 5) / 10) }
const roadAt = (s, d) => {
  const i = Math.floor(s), t = s - i, u = clamp((d + REACH) / STEP, 0, W - 1.001), c = Math.floor(u), f = u - c, a = (loop ? mod(i, n) : clamp(i, 0, n - 1)) * W + c, b = (loop ? mod(i + 1, n) : clamp(i + 1, 0, n - 1)) * W + c
  return lerp(lerp(road[a], road[a + 1], f), lerp(road[b], road[b + 1], f), t)
}
const err = []
for (let i = 0; i < count; i++) {
  const s = S.where[i * 2], d = S.where[i * 2 + 1]
  if (wrong[i] || !use[i] || !Number.isFinite(s) || Math.abs(d) > (loop ? 5 : 3.2)) continue
  const e = pts[i * 5 + 1] - roadAt(s, d); err.push(Math.abs(e)); sq += e * e; m2++
}
err.sort((a, b) => a - b)
const fit = { points: m2, rms: Math.sqrt(sq / m2), median: err[m2 >> 1], p95: err[Math.floor(m2 * 0.95)] }
say(`road surface against ${m2} raw points: rms ${(fit.rms * 100).toFixed(1)} cm, median ${(fit.median * 100).toFixed(1)} cm, 95% within ${(fit.p95 * 100).toFixed(1)} cm, ${((holes / road.length) * 100).toFixed(1)}% filled from the 1 m grid`)

// the outermost column meets the terrain exactly
for (let s = 0; s < n; s++) if (!bridgeAt(s)) for (let c = 0; c < W; c++) {
  const d = c * STEP - REACH, k = smooth(REACH - 3.5, REACH, Math.abs(d))
  if (k > 0) road[s * W + c] = lerp(road[s * W + c], demAt(line[s][0] + N[s][0] * d, line[s][1] + N[s][1] * d), k)
}

// ---------------------------------------------------------------- what the surface is made of
const RC = 64, rubber = new Uint8Array(n * RC), VC = 80, verge = new Uint8Array(n * VC), kerb = [[], []]
for (let s = 0; s < n; s++) {
  const base = median([-3, -2, -1, 0, 1, 2, 3].map((d) => S.at(s, col(d), 25, 3)), 3)[3]
  for (let c = 0; c < RC; c++) { const d = ((c + 0.5) / RC - 0.5) * 16; rubber[s * RC + c] = clamp((base - S.at(s, col(d), 2, 1)) / (base * 0.34) * 0.5 + 0.35) * 255 || 0 }
  for (let c = 0; c < VC; c++) { const d = (c + 0.5) * 0.5 - 20, v = S.at(s, col(d), 2, 2); verge[s * VC + c] = Number.isFinite(v) ? clamp((v / base - 1.05) / 1.1) * 255 : 128 }
  for (const [k, side] of [[0, 1], [1, -1]]) { const e = side > 0 ? E.L[s] : E.R[s]; kerb[k].push(S.at(s, col(side * (e + 0.35)), 4, 2) / base) }
}
// a kerb is a broad bright band along the edge, at least 14 m long, and only where the road bends or a bend is close
const K = curvature(line, loop, 6), bend = blur(K.map(Math.abs), 25, loop)
const kerbs = new Uint8Array(n * 2)
for (const k of [0, 1]) {
  const v = blur(kerb[k].map((x) => (Number.isFinite(x) ? x : 1)), 3, loop), on = v.map((x, i) => loop && x > 1.95 && bend[i] > 0.0022)
  for (let i = 0; i < n; i++) if (on[i] && !on[mod(i - 1, n)]) { let e = i; while (on[mod(e, n)] && e - i < n) e++; if (e - i >= 14) for (let j = i - 2; j < e + 2; j++) kerbs[mod(j, n) * 2 + k] = 1 }
}
say('kerbs', kerbs.reduce((a, b) => a + b, 0), 'm in total')

// ---------------------------------------------------------------- the quick way round
// Minimum-curvature line inside the real edges, solved by relaxing sideways offsets.
function racingLine() {
  const a = new Float64Array(n), lim = (i, s) => (s > 0 ? E.L[i] : -E.R[i]) - s * (loop ? 1.25 : 1.35)
  for (const h of [24, 12, 6, 3, 2]) for (let it = 0; it < 900; it++) for (let i = it % h; i < n; i += h) {
    const f = (k) => { const j = loop ? mod(i + k * h, n) : clamp(i + k * h, 0, n - 1); return [line[j][0] + N[j][0] * a[j], line[j][1] + N[j][1] * a[j]] }
    if (!loop && (i < 2 * h || i > n - 1 - 2 * h)) continue
    const p = [f(-2), f(-1), f(1), f(2)], g = (c) => (-p[0][c] + 4 * p[1][c] + 4 * p[2][c] - p[3][c]) / 6
    a[i] = clamp((g(0) - line[i][0]) * N[i][0] + (g(1) - line[i][1]) * N[i][1], lim(i, -1), lim(i, 1))
    if (it % h === h - 1 || h < 4) continue
  }
  return blur([...a], 3, loop)
}
const race = racingLine(), raceP = line.map((p, i) => [p[0] + N[i][0] * race[i], p[1] + N[i][1] * race[i]]), raceK = blur(curvature(raceP, loop, 5), 3, loop)
let onLine = 0, offLine = 0
for (let s = 0; s < n; s++) { onLine += rubber[s * RC + clamp(Math.floor((race[s] / 16 + 0.5) * RC), 0, RC - 1)]; offLine += rubber[s * RC + clamp(Math.floor((-race[s] / 16 + 0.5) * RC), 0, RC - 1)] }
say(`racing line: tightest ${(1 / Math.max(...raceK.map(Math.abs))).toFixed(0)} m radius; real rubber is ${(onLine / offLine).toFixed(2)}x darker on it than on its mirror image`)

// ---------------------------------------------------------------- terrain
const lo = P.sea !== undefined ? P.sea - 4 : dem.data.reduce((a, b) => (b > -100 && b < a ? b : a), 1e9), base = Math.floor(lo) - 2, hi = dem.data.reduce((a, b) => Math.max(a, b), -1e9), scale = (hi + 2 - base) / 65535
if (P.sea !== undefined) { let k = 0; for (let i = 0; i < dem.data.length; i++) if (dem.data[i] < P.sea + 0.35) { dem.data[i] = P.sea - 4; k++ } say(`sea covers ${((k / dem.data.length) * 100).toFixed(0)}% of the map`) }
const land = new Uint16Array(dem.w * dem.h), cut = new Float32Array(dem.w * dem.h)
for (let k = 0; k < land.length; k++) land[k] = Math.round((clamp(dem.data[k], lo, hi) - base) / scale)
// under the road strip the terrain drops out of sight, so the two never fight for the same pixels
for (let s = 0; s < n; s++) for (let d = -REACH + 2.2; d <= REACH - 2.2; d += 0.5) for (const f of [0, 0.5]) {
  if (bridgeAt(s) && (d > E.L[s] + 1.6 || d < -E.R[s] - 1.6)) continue // on a bridge only what would come up through the deck
  const j = loop ? (s + 1) % n : Math.min(n - 1, s + 1), x = lerp(line[s][0] + N[s][0] * d, line[j][0] + N[j][0] * d, f), z = lerp(line[s][1] + N[s][1] * d, line[j][1] + N[j][1] * d, f)
  const u = Math.floor((x - dem.x0) / dem.res), v = Math.floor((z - dem.z0) / dem.res), k = u + v * dem.w, y = roadAt(s + f, d) - 0.5 - 0.5 * smooth(REACH - 2.2, REACH - 6, Math.abs(d))
  if (!cut[k] || y < cut[k]) cut[k] = y
}
for (let k = 0; k < land.length; k++) if (cut[k]) land[k] = Math.max(0, Math.round((Math.min(cut[k], dem.data[k]) - base) / scale))

// ---------------------------------------------------------------- trees, from the gap between the highest return and the ground
const houses = ways.filter((r) => r.tags.building && r.pts.length > 3), inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c }
const boxes = houses.map((h) => { const x = h.pts.map((p) => p[0]), z = h.pts.map((p) => p[1]); return [Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z)] })
const built = (x, z, m = 2) => boxes.some((b, i) => x > b[0] - m && x < b[2] + m && z > b[1] - m && z < b[3] + m && (m > 1 || inside(houses[i].pts, x, z)))
const rgb = (x, z) => { const u = clamp(Math.floor((x - photo.x0) / photo.res), 0, photo.w - 1), v = clamp(Math.floor((z - photo.z0) / photo.res), 0, photo.h - 1), k = (u + v * photo.w) * 3; return [photo.data[k], photo.data[k + 1], photo.data[k + 2]] }
const green = (x, z) => { let g = 0; for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const [r, G, B] = rgb(x + a, z + b); g += G >= r - 2 && (r + G + B) / 3 < 112 ? 1 : 0 } return g / 5 }
const R = rng(77), w = survey.w, h = survey.h, chm = new Float32Array(w * h), trees = []
let seen = 0
for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = i + j * w; if (survey.top[k] > -9000) { seen++; chm[k] = Math.max(0, survey.top[k] - demAt(i + 0.5 + survey.x0, j + 0.5 + survey.z0)) } else chm[k] = -1 }
const clearOf = (x, z, m) => { const q = L.locate(x, z, 32); return !q || Math.abs(q[1]) > m }
for (let j = 3; j < h - 3; j++) for (let i = 3; i < w - 3; i++) {
  const k = i + j * w, y = chm[k]
  if (y < (P.scrub ?? 2.4) || y > (P.tallest ?? 32)) continue
  const r = clamp(Math.round(y * 0.28), 2, 5), x = i + 0.5 + survey.x0, z = j + 0.5 + survey.z0; if (demAt(x, z) < (P.sea ?? -1e9) + 1.5 || (y < 2.4 && clearOf(x, z, 32))) continue // low scrub only beside the road
  let peak = true, full = 0, all = 0
  for (let b = -r; b <= r && peak; b++) for (let a = -r; a <= r; a++) { const v = chm[(i + a) + (j + b) * w] ?? 0; if (v > y || (v === y && (b < 0 || (b === 0 && a < 0)))) { peak = false; break } all++; if (v > y * 0.4) full++ }
  if (!peak || full / all < 0.35 || green(x, z) < 0.35 || built(x, z) || !clearOf(x, z, y < 2.4 ? 6.5 : loop ? 10 : 8)) continue
  trees.push(x, z, y, clamp(Math.sqrt((full / all) * (2 * r + 1) ** 2 / Math.PI) * 1.05, y < 2.4 ? 0.8 : 1.2, 7))
}
const scanned = trees.length / 4
// outside the scanned tiles, plant where the photo shows dark woodland
for (let z = survey.z0 + 4; z < -survey.z0 - 4; z += 6.5) for (let x = survey.x0 + 4; x < -survey.x0 - 4; x += 6.5) {
  const X = x + (R() - 0.5) * 5, Z = z + (R() - 0.5) * 5, k = clamp(Math.floor(X - survey.x0), 0, w - 1) + clamp(Math.floor(Z - survey.z0), 0, h - 1) * w
  if (chm[k] >= 0 || demAt(X, Z) < (P.sea ?? -1e9) + 2.5 || green(X, Z) < 0.75 || R() < 0.25 || built(X, Z) || !clearOf(X, Z, 12)) continue
  trees.push(X, Z, 3 + R() * 5.5, 2 + R() * 2.2)
}
say(`trees: ${scanned} measured, ${trees.length / 4 - scanned} planted from the photo; lidar covers ${((seen / chm.length) * 100).toFixed(0)}% of the map`)

// ---------------------------------------------------------------- walls and buildings from the map
const heightOver = (x, z, r) => { let m = 0; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) m = Math.max(m, chm[clamp(Math.floor(x - survey.x0) + a, 0, w - 1) + clamp(Math.floor(z - survey.z0) + b, 0, h - 1) * w]); return m }
const r2 = (v) => Math.round(v * 100) / 100
const walls = ways.filter((r) => /wall|fence|guard/.test(r.tags.barrier ?? '')).map((r) => ({ kind: r.tags.barrier, pts: r.pts.map((p) => p.map(r2)) }))
const buildings = houses.map((b) => {
  const c = [0, 1].map((i) => b.pts.reduce((a, p) => a + p[i], 0) / b.pts.length), hs = []
  for (let z = Math.min(...b.pts.map((p) => p[1])); z < Math.max(...b.pts.map((p) => p[1])); z++) for (let x = Math.min(...b.pts.map((p) => p[0])); x < Math.max(...b.pts.map((p) => p[0])); x++) if (inside(b.pts, x, z)) { const v = chm[clamp(Math.floor(x - survey.x0), 0, w - 1) + clamp(Math.floor(z - survey.z0), 0, h - 1) * w]; if (v > 1) hs.push(v) }
  hs.sort((p, q) => p - q)
  return { pts: b.pts.map((p) => p.map(r2)), y: r2(demAt(...c)), h: r2(hs.length > 3 ? clamp(hs[hs.length >> 1], 2.6, 14) : 3.5) }
})
// Guard rails: wherever the ground falls away beside an open road, and parapets along every bridge.
if (!loop) {
  for (const [side, w] of [[1, E.L], [-1, E.R]]) {
    const need = [], where = []
    for (let s = 0; s < n; s++) {
      const e = w[s], y0 = roadAt(s, side * e); let low = 1e9, d = e + 0.9; for (let q = e + 1; q < REACH - 0.5; q += 0.5) low = Math.min(low, roadAt(s, side * q)); for (const q of [17, 21]) low = Math.min(low, demAt(line[s][0] + N[s][0] * side * q, line[s][1] + N[s][1] * side * q) + 1.5)
      while (d < e + 5 && y0 - roadAt(s, side * (d + 0.6)) < 0.45 && y0 - roadAt(s, side * (d + 0.6)) > -0.6) d += 0.25; need.push(y0 - low > 3.2 && !bridgeAt(s) ? 1 : 0); where.push(d)
    }
    const near = (k, r) => { for (let i = -r; i <= r; i++) if (need[clamp(k + i, 0, n - 1)] && !bridgeAt(clamp(k + i, 0, n - 1))) return true; return false }, grown = need.map((_, s) => near(s, 9) && !bridgeAt(s)), off = blur(median(where, 6, false), 5, false)
    // rails lead into every parapet, so nobody meets its end head on
    for (const b of spans) for (const [end, dir] of [[b.s0, -1], [b.s1, 1]]) for (let k = 1; k <= 34; k++) { const s = end + dir * k; if (s < 0 || s >= n || bridgeAt(s)) break; grown[s] = true; off[s] = lerp(w[end] + 0.38, Math.max(off[s], w[s] + 0.9), smooth(2, 30, k)) }
    const lay = (i, e) => { const p = [], put = (s) => { let d = off[s]; for (const q of [i, e]) if (!bridgeAt(clamp(q + (q === i ? -1 : 1), 0, n - 1))) d += 2.2 * (1 - smooth(0, 14, Math.abs(s - q))); p.push([line[s][0] + N[s][0] * side * d, line[s][1] + N[s][1] * side * d].map(r2)) }; for (let s = i; s < e - 1; s += 4) put(s); put(e); return p } // free ends bend away from the road
    for (let i = 0; i < n; i++) if (grown[i] && !grown[i - 1]) { let e = i; while (e < n - 1 && grown[e + 1]) e++; if (e - i > 26) walls.push({ kind: 'rail', h: 0.75, pts: lay(i, e), on: true }); i = e }
    for (const b of spans) { const p = []; for (let s = b.s0 - 1; s <= b.s1 + 1; s += 2) p.push([line[s][0] + N[s][0] * side * (w[s] + 0.45), line[s][1] + N[s][1] * side * (w[s] + 0.45)].map(r2)); walls.push({ kind: 'parapet', h: 0.95, pts: p, on: true }) }
  }
  say('guard rail', walls.filter((w) => w.kind === 'rail').reduce((a, w) => a + w.pts.length * 4, 0), 'm; bridges', spans.map((b) => `${b.name} ${b.s0}-${b.s1} (${b.points} deck points)`).join(', '))
}
const pit = ways.filter(isPit).map((r) => r.pts.map((p) => p.map(r2)))
void heightOver

// ---------------------------------------------------------------- bridges and gantries over the track, straight from the scan
const over = []
{
  const cells = !loop ? [] : Array.from({ length: n }, () => ({ set: new Set(), y: [] })), high = []
  if (loop) for (let i = 0; i < count; i++) {
    const s = S.where[i * 2], d = S.where[i * 2 + 1], c = pts[i * 5 + 3] % 100
    if (!Number.isFinite(s) || c === 7 || (c === 2 && !wrong[i]) || Math.abs(d) > 26) continue
    const y = pts[i * 5 + 1], up = y - roadAt(s, clamp(d, -6, 6))
    if (up < 3.6 || up > 13) continue
    high.push([s, d, y])
    if (Math.abs(d) < 5) { const k = cells[Math.floor(s) % n]; k.set.add(Math.floor(d)); k.y.push(y) }
  }
  const wide = cells.map((_, i) => { const u = new Set(); for (let k = -1; k <= 1; k++) for (const v of cells[mod(i + k, n)].set) u.add(v); return u.size >= 7 })
  if (loop) for (let i = 0; i < n; i++) if (wide[i] && !wide[mod(i - 1, n)]) {
    let e = i
    while (wide[mod(e, n)] || wide[mod(e + 1, n)]) e++
    const ys = []; for (let k = i; k < e; k++) ys.push(...cells[mod(k, n)].y)
    ys.sort((a, b) => a - b)
    const y = ys[Math.floor(ys.length * 0.6)], mine = high.filter((p) => { const u = mod(p[0] - i + 30, n) - 30; return u > -14 && u < e - i + 14 && Math.abs(p[2] - y) < 1.6 })
    // the deck may cross at an angle, so fit s against d
    let q = [0, 0, 0, 0, 0]
    for (const p of mine) if (Math.abs(p[1]) < 9) { const u = mod(p[0] - i + 30, n) - 30; q = [q[0] + 1, q[1] + p[1], q[2] + u, q[3] + p[1] * p[1], q[4] + p[1] * u] }
    const slope = (q[0] * q[4] - q[1] * q[2]) / (q[0] * q[3] - q[1] * q[1] || 1), mid0 = (q[2] - slope * q[1]) / q[0], on = mine.filter((p) => Math.abs(mod(p[0] - i + 30, n) - 30 - mid0 - slope * p[1]) < 9)
    const side = on.map((p) => Math.abs(mod(p[0] - i + 30, n) - 30 - mid0 - slope * p[1])).sort((a, b) => a - b), ds = on.map((p) => p[1]).sort((a, b) => a - b)
    if (on.length > 20 && Math.abs(slope) < 1.2) over.push({ s: r2(mod(i + mid0, n)), slope: r2(slope), half: r2(side[Math.floor(side.length * 0.93)]), y: r2(y), up: r2(y - roadAt(mod(i + mid0, n), 0)), d0: r2(ds[Math.floor(ds.length * 0.02)]), d1: r2(ds[Math.floor(ds.length * 0.98)]), points: on.length })
    i = e
  }
}
say('overhead:', over.map((o) => `s=${o.s} up ${o.up} m, ${(o.half * 2).toFixed(1)} m wide, d ${o.d0}..${o.d1}, slant ${o.slope}`).join(' | '))

// ---------------------------------------------------------------- far hills
let far = null
if (fs.existsSync(path.resolve(import.meta.dirname, '../../assets-src/track', id, 'far.json'))) {
  const f = await loadGrid(id, 'far'); if (P.sea !== undefined) for (let i = 0; i < f.data.length; i++) if (f.data[i] < P.sea + 0.35) f.data[i] = P.sea - 4
  const flo = Math.max(-5, f.data.reduce((a, b) => (b > -100 && b < a ? b : a), 1e9)), fhi = f.data.reduce((a, b) => Math.max(a, b), -1e9), fs2 = (fhi - flo + 1) / 65535
  far = { w: f.w, h: f.h, res: f.res, x0: f.x0, z0: f.z0, base: flo, scale: fs2, data: Uint16Array.from(f.data, (v) => Math.round((clamp(v, flo, fhi) - flo) / fs2)) }
}

// ---------------------------------------------------------------- write
const arrays = {
  line: Float32Array.from(line.flatMap((p, i) => [p[0], p[1], N[i][0], N[i][1]])),
  width: Float32Array.from(E.L.flatMap((l, i) => [l, E.R[i]])),
  road, race: Float32Array.from(race.flatMap((d, i) => [d, raceK[i]])),
  rubber, verge, kerbs, land, trees: Float32Array.from(trees), ...(far ? { far: far.data } : {}),
}
const chunks = [], list = {}
let at = 0
for (const [k, a] of Object.entries(arrays)) {
  list[k] = { type: a.constructor.name, at, length: a.length }
  const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - (b.length % 4)) % 4
  chunks.push(b, Buffer.alloc(pad)); at += b.length + pad
}
const head = {
  id, name: P.name, loop, length: n, start: P.start ?? 0, roadStep: STEP, roadReach: REACH, roadCols: W, rubberCols: RC, vergeCols: VC, fit,
  land: { w: dem.w, h: dem.h, res: dem.res, x0: dem.x0, z0: dem.z0, base, scale }, far: far && { ...far, data: undefined },
  photo: { x0: photo.x0, z0: photo.z0, w: photo.w * photo.res, h: photo.h * photo.res }, walls, buildings, pit, over, sea: P.sea, bridges: spans.map((b) => ({ ...b, level: undefined })), arrays: list,
}
fs.writeFileSync(path.join(OUT, `${id}.bin`), Buffer.concat(chunks))
fs.writeFileSync(path.join(OUT, `${id}.json`), JSON.stringify(head))
await sharp(photo.data, { raw: { width: photo.w, height: photo.h, channels: 3 } }).resize(...(P.photoSize ?? [2560, 2560]), { fit: 'fill' }).webp({ quality: 82 }).toFile(path.join(OUT, `${id}_photo.webp`))
say(`wrote ${(at / 1e6).toFixed(1)} MB; ${walls.length} walls, ${buildings.length} buildings`)
