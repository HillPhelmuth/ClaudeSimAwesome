// Bakes the valley: shape, erosion, river, terraces, roads, woods and ground cover into public/assets/world.bin.
// Usage: node scripts/bake-world.js [--fresh]   (the eroded shape is cached in assets-src)
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import os from 'node:os'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import sharp from 'sharp'
import { clamp, fbm, lerp, perlin, ridged, rng, smooth } from '../src/sim/noise.js'
import { EXITS, HIDES, MAP, RANGE, RIVER, ROADS, SITES, along, floorAt, smoothLine } from '../src/world/plan.js'

const ROOT = path.resolve(import.meta.dirname, '..'), CACHE = path.join(ROOT, 'assets-src/valley.f32'), { N, cell: CELL, half: HALF } = MAP, t0 = performance.now(), log = (...a) => console.log(((performance.now() - t0) / 1000).toFixed(1).padStart(5) + 's', ...a), X = (i) => -HALF + i * CELL
const river = smoothLine(RIVER, 12)
// ---- massing: a glacial valley running east to west, cliffs on the sunny north wall, woods on the south, a slot gorge in the west ----
function mass(x, z) {
  const wx = x + 70 * fbm(x / 420, z / 420, 3, 11), wz = z + 70 * fbm(x / 420 + 9, z / 420, 3, 12), [d0, , side] = along(RIVER, x, z), [d1] = along(RIVER, wx, wz), d = lerp(d0, d1, smooth(30, 200, d0)), f = floorAt(clamp(x, -2600, 2600)), north = side < 0
  const rough = ridged(wx / 640, wz / 640, 5, 41) - 0.4, roll = fbm(x / 210, z / 210, 4, 61), big = ridged(wx / 1700 + 3, wz / 1500, 3, 5) - 0.45, bump = fbm(x / 95 + 3, z / 95, 3, 27), gorge = smooth(-560, -1240, x + 190 * fbm(x / 500, z / 260, 3, 33))
  const u = north ? smooth(330, 1350, d) : smooth(240, 2000, d)
  let h = f + 2.2 + smooth(20, 330, d) * (north ? 15 : 13) + roll * 5 * smooth(40, 200, d) + bump * 5 * smooth(120, 420, d)
  h += u * (north ? 430 : 330) + big * (north ? 190 : 84) * smooth(0.02, 0.5, u) + rough * (north ? 120 : 58) * smooth(0.05, 0.6, u) + roll * lerp(6, 24, u)
  if (north) { const c = smooth(0.3, 0.42, u + 0.1 * rough) * smooth(0.9, 0.6, u), step = 34; h += c * (Math.floor((h + 22 * rough) / step) * step + smooth(0.55, 0.95, ((h + 22 * rough) / step) % 1) * step - h) * 0.55 } // cliff bands
  else { const c = smooth(0.12, 0.25, u) * smooth(0.95, 0.7, u) * smooth(-0.15, 0.25, roll + big * 0.4), step = 46; h += c * (Math.floor(h / step) * step + smooth(0.45, 1, (h / step) % 1) * step - h) * 0.5 } // benches
  const wall = f + (74 + 9 * bump) * smooth(12, 50, d + 7 * perlin(x / 26, z / 26, 3)) + smooth(50, 900, d) * (north ? 150 : 105) + rough * 40 * smooth(120, 500, d) + roll * 9 * smooth(60, 160, d); h = lerp(h, Math.max(h, wall), gorge)
  const far = Math.max(Math.abs(x), Math.abs(z)); h += smooth(1900, 5200, Math.abs(z)) * (520 + 900 * ridged(x / 2900 + 1.7, z / 2900, 6, 99)) + smooth(2300, 9000, far) * (260 + 900 * ridged(x / 5200 + 4.7, z / 5200, 6, 77)) * smooth(-0.2, 0.6, Math.abs(z) / 2600 - 0.5 + 0.4 * perlin(x / 5200, z / 5200, 3))
  return h
}
if (!isMainThread) { const { n, w, half, step, part, parts } = workerData, out = []; for (let j = part; j < n; j += parts) { const row = new Float32Array(w); for (let i = 0; i < w; i++) row[i] = mass(-half + i * step, -half + j * step); out.push([j, row]) } parentPort.postMessage(out); process.exit() }
const shape = async (n, half, step) => { const A = new Float32Array(n * n), parts = Math.max(2, os.cpus().length - 2); await Promise.all(Array.from({ length: parts }, (_, part) => new Promise((ok, no) => { const k = new Worker(new URL(import.meta.url), { workerData: { n, w: n, half, step, part, parts } }); k.on('message', (rows) => { for (const [j, r] of rows) A.set(r, j * n); ok() }); k.on('error', no) }))); return A }
function erode(H) {
  const R = rng(7), drops = 620000, rad = 3, brush = []; let bs = 0; for (let b = -rad; b <= rad; b++) for (let a = -rad; a <= rad; a++) { const w = Math.max(0, rad - Math.hypot(a, b)); if (w > 0) { brush.push([a, b, w]); bs += w } } const off = Int32Array.from(brush.map(([a, b]) => a + b * N)), bw = Float32Array.from(brush.map((b) => b[2] / bs)), nb = off.length
  for (let d = 0; d < drops; d++) {
    let px = 4 + R() * (N - 9), pz = 4 + R() * (N - 9), dx = 0, dz = 0, sp = 1, wat = 1, sed = 0
    for (let s = 0; s < 52; s++) {
      const ix = px | 0, iz = pz | 0, fx = px - ix, fz = pz - iz, k = ix + iz * N, a = H[k], b = H[k + 1], c = H[k + N], e = H[k + N + 1], h = a * (1 - fx) * (1 - fz) + b * fx * (1 - fz) + c * (1 - fx) * fz + e * fx * fz, gx = (b - a) * (1 - fz) + (e - c) * fz, gz = (c - a) * (1 - fx) + (e - b) * fx
      dx = dx * 0.3 - gx * 0.7; dz = dz * 0.3 - gz * 0.7; const l = Math.hypot(dx, dz); if (l < 1e-6) break; dx /= l; dz /= l; px += dx; pz += dz; if (px < 4 || pz < 4 || px > N - 6 || pz > N - 6) break
      const jx = px | 0, jz = pz | 0, gx2 = px - jx, gz2 = pz - jz, m = jx + jz * N, dh = H[m] * (1 - gx2) * (1 - gz2) + H[m + 1] * gx2 * (1 - gz2) + H[m + N] * (1 - gx2) * gz2 + H[m + N + 1] * gx2 * gz2 - h, cap = Math.max(-dh, 0.02) * sp * wat * 2.6
      if (sed > cap || dh > 0) { const dep = dh > 0 ? Math.min(dh, sed) : (sed - cap) * 0.3; sed -= dep; H[k] += dep * (1 - fx) * (1 - fz); H[k + 1] += dep * fx * (1 - fz); H[k + N] += dep * (1 - fx) * fz; H[k + N + 1] += dep * fx * fz } else { const er = Math.min((cap - sed) * 0.24, -dh); for (let i = 0; i < nb; i++) H[k + off[i]] -= er * bw[i]; sed += er }
      sp = Math.sqrt(Math.max(0.01, sp * sp - dh * 0.4)); wat *= 0.985
    }
  }
}
function thermal(H, its, talus) { const lim = talus * CELL; for (let it = 0; it < its; it++) for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = i + j * N, h = H[k]; let best = 0, at = 0; for (const o of [-1, 1, -N, N]) { const d = h - H[k + o]; if (d > best) { best = d; at = o } } if (best > lim) { const mv = (best - lim) * 0.4; H[k] -= mv; H[k + at] += mv } } }
function blur(A, r, passes = 2) { let a = Float32Array.from(A), b = new Float32Array(N * N); for (let p = 0; p < passes; p++) for (const [s, t] of [[1, N], [N, 1]]) { for (let j = 0; j < N; j++) { let sum = 0; const o = j * t, g = (i) => a[o + clamp(i, 0, N - 1) * s]; for (let i = -r; i <= r; i++) sum += g(i); for (let i = 0; i < N; i++) { b[o + i * s] = sum / (2 * r + 1); sum += g(i + r + 1) - g(i - r) } } [a, b] = [b, a] } return a }
const bil = (A, x, z) => { const u = clamp((x + HALF) / CELL, 0, N - 1.001), v = clamp((z + HALF) / CELL, 0, N - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, k = i + j * N; return (A[k] * (1 - f) + A[k + 1] * f) * (1 - g) + (A[k + N] * (1 - f) + A[k + N + 1] * f) * g }

let H = new Float32Array(N * N)
if (fs.existsSync(CACHE) && !process.argv.includes('--fresh')) { H = new Float32Array(fs.readFileSync(CACHE).buffer.slice(0)); log('eroded shape from cache') } else { H = await shape(N, HALF, CELL); log('massing'); erode(H); log('water'); thermal(H, 8, 1.5); log('scree'); fs.writeFileSync(CACHE, Buffer.from(H.buffer)) }

// ---- river bed: water keeps one smooth fall from east to west ----
const wet = new Float32Array(N * N), riverD = new Float32Array(N * N).fill(999), near = (P, w, fn) => { const done = new Map(); P.forEach(([px, pz], s) => { const i0 = Math.floor((px - w + HALF) / CELL), i1 = Math.ceil((px + w + HALF) / CELL), j0 = Math.floor((pz - w + HALF) / CELL), j1 = Math.ceil((pz + w + HALF) / CELL); for (let j = Math.max(0, j0); j <= Math.min(N - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(N - 1, i1); i++) { const k = i + j * N, a = P[Math.max(0, s - 1)], b = P[Math.min(P.length - 1, s + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, off = ((X(i) - px) * dz - (X(j) - pz) * dx) / l, t = ((X(i) - px) * dx + (X(j) - pz) * dz) / l, d = Math.hypot(X(i) - px, X(j) - pz); void t; const o = done.get(k); if (!o || d < o[0]) done.set(k, [d, Math.abs(d < 8 ? off : Math.min(d, Math.hypot(off, Math.min(Math.abs(t), 6) * 0))) || Math.abs(off), s]) } }); for (const [k, [d, off, s]] of done) fn(k, Math.min(d, Math.max(off, d > 9 ? d : 0)), s) }
near(river, 90, (k, d) => { const x = X(k % N), w = floorAt(x), wd = 7.5 + 3 * perlin(x / 90, 3, 8), rough = perlin(x / 7, X((k / N) | 0) / 7, 19); riverD[k] = d; const bed = w - 1.7 + 0.5 * rough + smooth(wd * 0.4, wd + 1, d) * 2.4, bank = bed + smooth(wd, wd + 26, d) * 3; H[k] = lerp(Math.min(H[k], bank), H[k], smooth(wd + 2, wd + 60, d)); if (H[k] < w + 0.4 && d > wd + 3) H[k] = lerp(H[k], w + 1.2, smooth(wd + 3, wd + 14, d)); wet[k] = smooth(wd + 9, wd, d) })
{ const S = blur(H, 14); for (let k = 0; k < N * N; k++) { const x = X(k % N), z = X((k / N) | 0), d = Math.hypot(x - 850, z - 1500); if (d < 520) H[k] = lerp(H[k], S[k] + 2.6 * fbm(x / 40, z / 40, 3, 91) + 1.2 * perlin(x / 13, z / 13, 92), 0.8 * smooth(520, 260, d)) } }
log('river')
// ---- level ground for the sites, easing back into the slope ----
const flat = new Float32Array(N * N), clear = new Float32Array(N * N)
for (const [id, s] of Object.entries(SITES)) { if (!s.size[0]) continue; const [cx, cz] = s.at, c = Math.cos(s.turn), n = Math.sin(s.turn), y = id === 'range' ? bil(H, cx, cz) : floorAt(cx) + s.lift, reach = Math.max(...s.size) + 140; let sum = 0, m = 0; for (let b = -20; b <= 20; b += 4) for (let a = -20; a <= 20; a += 4) { sum += bil(H, cx + a, cz + b); m++ } const lvl = lerp(sum / m, y, id === 'mill' ? 0.8 : 0.1); s.y = lvl
  for (let j = Math.floor((cz - reach + HALF) / CELL); j < (cz + reach + HALF) / CELL; j++) for (let i = Math.floor((cx - reach + HALF) / CELL); i < (cx + reach + HALF) / CELL; i++) { const dx = X(i) - cx, dz = X(j) - cz, u = Math.abs(dx * c - dz * n), v = Math.abs(dx * n + dz * c), q = Math.hypot(Math.max(0, u - s.size[0]), Math.max(0, v - s.size[1])) + 5 * perlin(X(i) / 22, X(j) / 22, 4), k = i + j * N; if (i < 0 || j < 0 || i >= N || j >= N) continue; const gap = Math.abs(H[k] - lvl), w = smooth(8 + gap * 1.25, 0, q); H[k] = lerp(H[k], lvl + 0.35 * perlin(X(i) / 17, X(j) / 17, 9), w); flat[k] = Math.max(flat[k], smooth(20, 0, q)); if (id !== 'forest') clear[k] = Math.max(clear[k], smooth(44, 12, q)) } }
{ // the shooting range: a mown strip that follows the ground gently
  const [ax, az] = RANGE.from, [bx, bz] = RANGE.to, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, S1 = blur(H, 22); for (let k = 0; k < N * N; k++) { const x = X(k % N) - ax, z = X((k / N) | 0) - az, t = x * ux + z * uz, d = Math.abs(-x * uz + z * ux); if (t < -30 || t > L + 70 || d > 130) continue; const w = smooth(100, RANGE.half + 8, d), y = lerp(bil(S1, ax, az), bil(S1, bx, bz), clamp(t / L)) + (t > L + 12 ? smooth(L + 12, L + 45, t) * 14 : 0) - 1.4 * Math.sin(clamp(t / L) * Math.PI); H[k] = lerp(H[k], y, w * smooth(-30, 0, t)); clear[k] = Math.max(clear[k], smooth(62, RANGE.half + 14, d)) } }
log('sites')
// ---- roads: a smoothed profile, cut and filled ----
const road = new Float32Array(N * N), lines = ROADS.map((r) => ({ ...r, line: smoothLine(r.pts, 5) }))
for (const r of lines) {
  let y = r.line.map(([x, z]) => bil(H, x, z)); const bridge = r.line.map(([x, z]) => (r.id === 'main' && Math.abs(x + 1320) < 14 && Math.abs(z - 245) < 50 ? 1 : 0)), ford = r.line.map(([x, z]) => (r.id === 'battery' && along(RIVER, x, z)[0] < 16 ? 1 : 0)); if (r.id === 'main') { const e = r.line.map((p, i) => i).filter((i) => bridge[i]); const a = y[e[0] - 2], b = y[e.at(-1) + 2], deck = Math.max(a, b); r.deck = deck; e.forEach((i) => { y[i] = deck }); for (let q = 1; q < 30; q++) { y[e[0] - q] = lerp(deck, y[e[0] - q], smooth(2, 30, q)); y[e.at(-1) + q] = lerp(deck, y[e.at(-1) + q], smooth(2, 30, q)) } }
  for (let it = 0; it < (r.kind === 'path' ? 8 : 40); it++) y = y.map((v, i) => (i && i < y.length - 1 && !bridge[i] ? (y[i - 1] + v * 2 + y[i + 1]) / 4 : v)); r.y = y; r.bridge = bridge
  near(r.line, 26, (k, d, s) => { if (bridge[s]) return; const soft = r.kind === 'path' ? 3 : 9, w = smooth(r.w + soft, r.w * 0.8, d), crown = r.kind === 'path' ? 0 : 0.07 * smooth(r.w, 0, d) - 0.16 * Math.exp(-(((d - r.w - 0.9) / 0.7) ** 2)); if (ford[s] && riverD[k] < 12) return; H[k] = lerp(H[k], y[s] + crown, w * (r.kind === 'path' ? 0.7 : 1)); road[k] = Math.max(road[k], smooth(r.w + 0.7, r.w - 0.5, d) * (r.kind === 'path' ? 0.7 : 1)); clear[k] = Math.max(clear[k], smooth(r.w + (r.kind === 'road' ? 7 : 3.5), r.w + 1, d)) })
}
log('roads')
// ---- hides: a small level lying-up spot and a wedge without tall trees ----
const wedge = new Float32Array(N * N), spots = [], TREE = 21
for (const [see, q] of Object.entries(HIDES)) {
  if (!q.n) continue; const site = SITES[see], [cx, cz] = site.at, marks = q.marks.map(([a, b, up]) => { const x = cx + a, z = cz + b; return [x, (see === 'bridge' ? lines[0].deck : bil(H, x, z)) + up, z] }), found = []
  for (let z = cz - q.to; z <= cz + q.to; z += 10) for (let x = cx - q.to; x <= cx + q.to; x += 10) {
    const D = Math.hypot(x - cx, z - cz); if (D < q.from || D > q.to || Math.max(Math.abs(x), Math.abs(z)) > MAP.edge - 80) continue; const y = bil(H, x, z), sl = Math.hypot(bil(H, x + 5, z) - bil(H, x - 5, z), bil(H, x, z + 5) - bil(H, x, z - 5)) / 10, [rd] = along(RIVER, x, z); if (sl > 0.5 || rd < 26 || (see === 'bridge' && Math.abs(x - cx) < 60)) continue
    let seen = 0, room = 0; for (const [tx, ty, tz] of marks) { let free = 9; for (let t = 6; t < D - 6 && free > 0; t += t < 60 ? 3 : 9) { const k = t / D, gap = lerp(y + 0.55, ty, k) - bil(H, lerp(x, tx, k), lerp(z, tz, k)); free = Math.min(free, gap - t * 0.0008); room += t > 40 && t < D - 60 && gap < TREE ? 1 : 0 } if (free > 0) seen++ }
    if (seen < marks.length * (see === 'bridge' ? 0.6 : 0.75)) continue; if (!marks.length) continue; const behind = Math.max(bil(H, x + ((x - cx) / D) * 90, z + ((z - cz) / D) * 90) - y, -10), up = (y - marks[0][1]) / D
    found.push({ x, z, D, a: Math.atan2(z - cz, x - cx), up, s: (seen / marks.length) * 3 + Math.min(up, 0.2) * 9 + Math.min(behind, 12) * 0.08 - sl * 2.5 - (room / marks.length) * 0.05 - Math.abs(D - q.best) / 260 })
  }
  found.sort((a, b) => b.s - a.s); const pick = []; for (const gap of [1, 0.7, 0.4, 0.2]) for (const f of found) { if (pick.length >= q.n) break; if (pick.every((p) => Math.abs(Math.atan2(Math.sin(p.a - f.a), Math.cos(p.a - f.a))) > gap || Math.hypot(p.x - f.x, p.z - f.z) > 420)) pick.push(f) }
  const used = {}; pick.forEach((p, i) => { const dir = ['East', 'South-east', 'South', 'South-west', 'West', 'North-west', 'North', 'North-east'][((Math.round(p.a / (Math.PI / 4)) % 8) + 8) % 8], kind = p.up > 0.14 ? 'crag' : p.up > 0.07 ? 'ledge' : p.up > 0.03 ? 'rise' : 'bank'; let name = dir + ' ' + kind; if (used[name]) name = 'Upper ' + name.toLowerCase(); used[name] = 1; spots.push({ id: see + i, see, name, at: [p.x, p.z], dist: Math.round(p.D), up: p.up }) })
  log(see, found.length, 'places;', pick.map((p) => Math.round(p.D) + 'm ' + p.s.toFixed(1)).join(', '))
}
for (const h of spots) { const [hx, hz] = h.at, [tx, tz] = SITES[h.see].at, L = Math.hypot(tx - hx, tz - hz), ux = (tx - hx) / L, uz = (tz - hz) / L, y = bil(H, hx, hz), ty = h.see === 'bridge' ? lines[0].deck : bil(H, tx, tz)
  for (let j = Math.floor((hz - 7 + HALF) / CELL); j <= (hz + 7 + HALF) / CELL; j++) for (let i = Math.floor((hx - 7 + HALF) / CELL); i <= (hx + 7 + HALF) / CELL; i++) { const d = Math.hypot(X(i) - hx, X(j) - hz), k = i + j * N; H[k] = lerp(H[k], y, smooth(6, 2, d) * 0.7) }
  for (let t = -6; t < L; t += 1) for (let o = -40; o <= 40; o += 1) { const x = hx + ux * t - uz * o, z = hz + uz * t + ux * o, i = Math.round((x + HALF) / CELL), j = Math.round((z + HALF) / CELL), k = i + j * N, room = lerp(y + 0.6, ty + 1.2, clamp(t / L)) - H[k]; if (room < TREE + 3) wedge[k] = Math.max(wedge[k], smooth(TREE + 3, TREE - 4, room) * smooth(1, 0, (Math.abs(o) - 3.5 - t * 0.022 - 5 * perlin(x / 13, z / 13, 21)) / 7)) } }
log('hides')

// ---- ground cover ----
const S1 = blur(H, 2, 1), S6 = blur(H, 9), slope = (A, k) => Math.hypot(A[k + 1] - A[k - 1], A[k + N] - A[k - N]) / (2 * CELL), wood = new Uint8Array(N * N), grass = new Uint8Array(N * N), rock = new Uint8Array(N * N), path_ = new Uint8Array(N * N), damp = new Uint8Array(N * N), B = (v) => Math.round(clamp(v) * 255)
for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
  const k = i + j * N, x = X(i), z = X(j), sl = slope(S1, k), h = H[k], hollow = S6[k] - h, f = floorAt(x), above = h - f, n1 = fbm(x / 170, z / 170, 4, 71), n2 = fbm(x / 46, z / 46, 3, 83), side = along(RIVER, x, z)[2] >= 0
  let r = smooth(0.85, 1.25, slope(H, k) * 0.6 + sl * 0.4 + n2 * 0.18); r = Math.max(r, smooth(5, 14, -hollow) * smooth(0.45, 0.8, sl) * 0.8)
  let w = side ? smooth(8, 45, above + n1 * 40) * (0.92 - 0.25 * smooth(0.25, 0.5, n1)) : smooth(18, 60, above + n1 * 60) * smooth(0.12, -0.22, n1 - 0.12) ; const duel = Math.exp(-((Math.hypot(x - 850, z - 1500) / 430) ** 4)); w *= smooth(side ? 600 : 480, side ? 450 : 340, above + n1 * 90); w = Math.max(w, 0.9 * duel) * smooth(1.15, 0.8, sl) * (1 - r); if (!side && above < 45) w = Math.max(w, 0.75 * smooth(0.18, 0.34, n1 + n2 * 0.3)) // river copses
  w *= 1 - clear[k]; w *= 1 - wedge[k] * 0.97; w *= smooth(8, 20, riverD[k])
  wood[k] = B(w); rock[k] = B(r); path_[k] = B(Math.max(road[k], flat[k] * 0)); damp[k] = B(Math.max(wet[k], smooth(0.5, 3, hollow) * 0.5))
  const g = (1 - r) * (1 - road[k]) * (1 - wet[k]) * smooth(1.05, 0.7, sl), mown = (() => { const [ax, az] = RANGE.from, [bx, bz] = RANGE.to, L = Math.hypot(bx - ax, bz - az), t = ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / L, d = Math.abs(-(x - ax) * (bz - az) + (z - az) * (bx - ax)) / L; return t > -20 && t < L + 40 ? smooth(RANGE.half + 6, RANGE.half - 2, d) : 0 })(); grass[k] = B(g * lerp(0.25 + 0.65 * smooth(-0.3, 0.25, n2 + n1 * 0.4), 0.16, Math.max(w * 0.85, mown)) * (1 - 0.72 * flat[k]))
}
// built-up earth of the mill and the battery
for (const id of ['mill', 'battery', 'village', 'quarry']) { const s = SITES[id], [cx, cz] = s.at; for (let j = Math.floor((cz - 160 + HALF) / CELL); j < (cz + 160 + HALF) / CELL; j++) for (let i = Math.floor((cx - 160 + HALF) / CELL); i < (cx + 160 + HALF) / CELL; i++) { const k = i + j * N, n = fbm(X(i) / 19, X(j) / 19, 3, 5); if (i > 0 && j > 0 && i < N && j < N) path_[k] = Math.max(path_[k], B(flat[k] * smooth(id === 'village' ? 0.25 : 0.05, id === 'village' ? 0.5 : -0.35, id === 'village' ? n * -1 + 0.2 : n) * 0.85)) } }
log('cover')
// ---- the land beyond, 64 m cells out to 16 km ----
const F = 512, far = await shape(F, 256 * 64, 64); for (let j = 0; j < F; j++) for (let i = 0; i < F; i++) { const x = (i - 256) * 64, z = (j - 256) * 64; if (Math.max(Math.abs(x), Math.abs(z)) < HALF - 40) far[i + j * F] = bil(H, x, z) } log('horizon')

// ---- pack: heights as small steps from their neighbours, then gzip ----
let lo = 1e9, hi = -1e9; for (const v of H) { if (v < lo) lo = v; if (v > hi) hi = v } const q = 0.02, Q = new Int32Array(N * N); for (let k = 0; k < N * N; k++) Q[k] = Math.round((H[k] - lo) / q); const a = Buffer.alloc(N * N), b = Buffer.alloc(N * N); let over = 0
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = i + j * N, p = i && j ? Q[k - 1] + Q[k - N] - Q[k - N - 1] : i ? Q[k - 1] : j ? Q[k - N] : Q[0], d = Q[k] - p, zz = d < 0 ? -d * 2 - 1 : d * 2; if (zz > 65535) over++; a[k] = zz & 255; b[k] = zz >> 8 } if (over) throw new Error('step too big')
const y = (at) => +bil(H, ...at).toFixed(2), head = { N, cell: CELL, half: HALF, lo, q, q0: Q[0], sites: Object.fromEntries(Object.entries(SITES).map(([k, s]) => [k, { ...s, y: y(s.at) }])), hides: spots.map((h) => ({ ...h, y: y(h.at) })), exits: Object.fromEntries(Object.entries(EXITS).map(([k, e]) => [k, { ...e, y: y(e.at) }])), river: river.map(([x, z]) => [+x.toFixed(1), +z.toFixed(1), +floorAt(clamp(x, -2600, 2600)).toFixed(2)]), roads: lines.map((r) => ({ id: r.id, w: r.w, kind: r.kind, deck: r.deck, line: r.line.map(([x, z], i) => [+x.toFixed(1), +z.toFixed(1), +r.y[i].toFixed(2)]) })) }
const J = Buffer.from(JSON.stringify(head)), pad = (4 - (J.length % 4)) % 4, L = Buffer.alloc(4); L.writeUInt32LE(J.length + pad); const out = Buffer.concat([L, J, Buffer.alloc(pad, 32), a, b, Buffer.from(wood), Buffer.from(grass), Buffer.from(rock), Buffer.from(path_), Buffer.from(damp), Buffer.from(far.buffer)]), gz = zlib.gzipSync(out, { level: 9 }); fs.mkdirSync(path.join(ROOT, 'public/assets'), { recursive: true }); fs.writeFileSync(path.join(ROOT, 'public/assets/world.bin'), gz); log('packed', (gz.length / 1e6).toFixed(1), 'MB, heights', lo.toFixed(0), 'to', hi.toFixed(0))
// a shaded map, for looking at and for the paper map in the game
const S = 1024, M = Buffer.alloc(S * S * 3), sun = [-0.55, 0.62, -0.56]; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = clamp(i * 2, 1, N - 2) + clamp(j * 2, 1, N - 2) * N, gx = (H[k + 1] - H[k - 1]) / 4, gz2 = (H[k + N] - H[k - N]) / 4, l = Math.hypot(gx, 1, gz2), s = clamp((-gx * sun[0] + sun[1] - gz2 * sun[2]) / l), w = wood[k] / 255, g = grass[k] / 255, r = rock[k] / 255; let c = [196, 186, 150]; c = c.map((v, m) => lerp(v, [150, 170, 105][m], g)); c = c.map((v, m) => lerp(v, [92, 118, 78][m], w)); c = c.map((v, m) => lerp(v, [168, 162, 156][m], r)); if (path_[k] > 100) c = [214, 190, 150]; if (H[k] < floorAt(X(i * 2)) && riverD[k] < 30) c = [92, 140, 176]; const con = Math.floor(H[k] / 20) !== Math.floor(H[k + 1] / 20) || Math.floor(H[k] / 20) !== Math.floor(H[k + N] / 20) ? 0.86 : 1; M.set(c.map((v) => clamp(v * (0.45 + 0.75 * s) * con, 0, 255)), (i + j * S) * 3) } await sharp(M, { raw: { width: S, height: S, channels: 3 } }).webp({ quality: 86 }).toFile(path.join(ROOT, 'public/assets/map.webp')); log('map')
