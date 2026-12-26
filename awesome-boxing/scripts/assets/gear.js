// Boxing gear modelled in code around the fitted body: gloves (signed-distance field), boots and trunks (lofted slices).
import { add, cross, dot, lerp, mul, norm, smooth, sub, at } from './mh.js'

// ---------- gloves ----------
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }
const ell = (p, c, r) => {
  const x = (p[0] - c[0]) / r[0], y = (p[1] - c[1]) / r[1], z = (p[2] - c[2]) / r[2]
  const k0 = Math.hypot(x, y, z), k1 = Math.hypot(x / r[0], y / r[1], z / r[2])
  return k1 < 1e-9 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1
}
const capsule = (p, a, b, ra, rb) => {
  const pa = sub(p, a), ba = sub(b, a)
  const h = Math.min(1, Math.max(0, dot(pa, ba) / dot(ba, ba)))
  return Math.hypot(...sub(pa, mul(ba, h))) - lerp(ra, rb, h)
}
// Canonical glove space, metres: +y towards the knuckles, +x thumb side, +z back of the hand.
function gloveSdf(p) {
  let d = ell(p, [0.002, 0.098, 0.004], [0.066, 0.066, 0.058])
  d = smin(d, ell(p, [0.0, 0.05, 0.004], [0.055, 0.066, 0.047]), 0.035)
  d = smin(d, ell(p, [0.004, 0.098, -0.028], [0.056, 0.047, 0.036]), 0.03)
  const thumb = capsule(p, [0.05, 0.022, -0.022], [0.052, 0.1, -0.04], 0.021, 0.0235)
  d = smin(d, thumb, 0.011)
  // cuff: slightly oval, flaring towards the elbow, with a rolled rim
  const t = (p[1] + 0.1) / 0.12
  const r = Math.hypot(p[0] / 1.08, p[2] / 0.94) - lerp(0.052, 0.044, Math.min(1, Math.max(0, t)))
  const cuff = Math.max(r, -0.1 - p[1], p[1] - 0.03)
  d = smin(d, cuff, 0.022)
  const rim = Math.hypot(Math.hypot(p[0] / 1.08, p[2] / 0.94) - 0.0515, p[1] + 0.097) - 0.0055
  d = smin(d, rim, 0.004)
  // palm crease
  d = -smin(-d, capsule(p, [-0.05, 0.045, -0.062], [0.045, 0.045, -0.062], 0.012, 0.012), 0.016)
  return d
}
export function buildGlove(cell = 0.0042) {
  const lo = [-0.085, -0.115, -0.085], n = [Math.ceil(0.18 / cell), Math.ceil(0.3 / cell), Math.ceil(0.165 / cell)]
  const [nx, ny, nz] = n.map((v) => v + 1)
  const g = new Float32Array(nx * ny * nz)
  const id = (x, y, z) => x + nx * (y + ny * z)
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) g[id(x, y, z)] = gloveSdf([lo[0] + x * cell, lo[1] + y * cell, lo[2] + z * cell])
  const vid = new Int32Array(nx * ny * nz).fill(-1), pos = [], faces = []
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    let c = 0; const s = [0, 0, 0]
    const v = (a, b, d) => g[id(x + a, y + b, z + d)]
    for (const [a, b] of EDGES) {
      const va = v(...a), vb = v(...b)
      if ((va < 0) === (vb < 0)) continue
      const t = va / (va - vb)
      for (let k = 0; k < 3; k++) s[k] += a[k] + (b[k] - a[k]) * t
      c++
    }
    if (!c) continue
    vid[id(x, y, z)] = pos.length / 3
    const p = [lo[0] + (x + s[0] / c) * cell, lo[1] + (y + s[1] / c) * cell, lo[2] + (z + s[2] / c) * cell]
    pos.push(...p)
  }
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const a = g[id(x, y, z)] < 0
    const q = (i, j, k, l, flip) => faces.push({ v: flip ? [i, l, k, j] : [i, j, k, l] })
    if (a !== g[id(x + 1, y, z)] < 0) q(vid[id(x, y - 1, z - 1)], vid[id(x, y, z - 1)], vid[id(x, y, z)], vid[id(x, y - 1, z)], !a)
    if (a !== g[id(x, y + 1, z)] < 0) q(vid[id(x - 1, y, z - 1)], vid[id(x - 1, y, z)], vid[id(x, y, z)], vid[id(x, y, z - 1)], !a)
    if (a !== g[id(x, y, z + 1)] < 0) q(vid[id(x - 1, y - 1, z)], vid[id(x, y - 1, z)], vid[id(x, y, z)], vid[id(x - 1, y, z)], !a)
  }
  // analytic normals from the field
  const nor = new Float64Array(pos.length), uv = new Float64Array((pos.length / 3) * 2), e = 0.002
  for (let i = 0; i < pos.length / 3; i++) {
    const p = at(pos, i)
    const q = norm([0, 1, 2].map((k) => { const a = [...p], b = [...p]; a[k] += e; b[k] -= e; return gloveSdf(a) - gloveSdf(b) }))
    nor.set(q, i * 3)
    uv[i * 2] = Math.atan2(p[0], p[2]) / (Math.PI * 2) + 0.5
    uv[i * 2 + 1] = (p[1] + 0.105) / 0.275
  }
  return { pos: Float64Array.from(pos), nor, uv, faces }
}
const EDGES = (() => {
  const e = []
  for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) e.push([[0, a, b], [1, a, b]], [[a, 0, b], [a, 1, b]], [[a, b, 0], [a, b, 1]])
  return e
})()

// ---------- body slices ----------
// Every point where the plane y = h crosses an edge of the listed faces.
export function slice(pos, faces, h) {
  const out = []
  for (const f of faces) for (let i = 0; i < f.v.length; i++) {
    const a = f.v[i] * 3, b = f.v[(i + 1) % f.v.length] * 3
    const ya = pos[a + 1] - h, yb = pos[b + 1] - h
    if ((ya < 0) === (yb < 0)) continue
    const t = ya / (ya - yb)
    out.push([lerp(pos[a], pos[b], t), lerp(pos[a + 2], pos[b + 2], t)])
  }
  return out
}
function hull(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (list) => { const h = []; for (const q of list) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q) } h.pop(); return h }
  return [...half(p), ...half([...p].reverse())]
}
// Radius of the convex outline around a centre at angle a (a = 0 is +z, increasing towards +x).
function hullRadius(h, c, a) {
  const d = [Math.sin(a), Math.cos(a)]
  let best = 0
  for (let i = 0; i < h.length; i++) {
    const p = [h[i][0] - c[0], h[i][1] - c[1]], q = [h[(i + 1) % h.length][0] - c[0], h[(i + 1) % h.length][1] - c[1]]
    const e = [q[0] - p[0], q[1] - p[1]], den = d[0] * e[1] - d[1] * e[0]
    if (Math.abs(den) < 1e-12) continue
    const t = (p[0] * e[1] - p[1] * e[0]) / den, s = (p[0] * d[1] - p[1] * d[0]) / den
    if (t > 0 && s >= -1e-6 && s <= 1 + 1e-6) best = Math.max(best, t)
  }
  return best
}
const centre = (h) => { let a = [1e9, 1e9], b = [-1e9, -1e9]; for (const p of h) { a = [Math.min(a[0], p[0]), Math.min(a[1], p[1])]; b = [Math.max(b[0], p[0]), Math.max(b[1], p[1])] } return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }

// ---------- boots ----------
export function buildBoot(pos, faces, sign, top = 0.27) {
  const legFaces = faces.filter((f) => pos[f.v[0] * 3] * sign > 0 && pos[f.v[0] * 3 + 1] < top + 0.05)
  const N = 56, rings = [], out = [], uv = [], q = []
  const hs = [0.002, 0.008, 0.016, 0.024, 0.032, 0.04, 0.047, 0.053, 0.059, 0.065, 0.071, 0.078, 0.086, 0.096, 0.108, 0.122, 0.138, 0.156, 0.176, 0.198, 0.222, 0.246, top]
  const cs = hs.map((h) => { const H = hull(slice(pos, legFaces, Math.max(h, 0.004))); return { h, H, c: centre(H) } })
  cs.forEach(({ h, H, c }, r) => {
    const pad = h < 0.03 ? 0.0075 : lerp(0.0065, 0.0055, smooth(0.03, top, h))
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2
      const R = hullRadius(H, c, a) + pad + (r === cs.length - 1 ? 0.002 : 0)
      out.push(c[0] + Math.sin(a) * R, h, c[1] + Math.cos(a) * R); uv.push(i / N, 0.14 + 0.86 * (h / top))
    }
    rings.push(r)
  })
  const first = out.length / 3
  // outsole: a flat 9 mm slab with a slightly proud welt
  for (const [h, grow, v] of [[0.004, 0.002, 0.1], [-0.009, 0.0015, 0.03], [-0.0095, -0.004, 0.02]]) for (let i = 0; i <= N; i++) {
    const { c, H } = cs[1], a = (i / N) * Math.PI * 2, R = hullRadius(H, c, a) + 0.0075 + grow
    out.push(c[0] + Math.sin(a) * R, h, c[1] + Math.cos(a) * R); uv.push(i / N, v)
  }
  const W = N + 1
  const strip = (a, b) => { for (let i = 0; i < N; i++) q.push({ v: [a + i, a + i + 1, b + i + 1, b + i] }) }
  for (let r = 0; r < rings.length - 1; r++) strip(r * W, (r + 1) * W)
  strip(first + W, first); strip(first + 2 * W, first + W)
  const cap = out.length / 3
  out.push(cs[1].c[0], -0.0095, cs[1].c[1]); uv.push(0.5, 0.01)
  for (let i = 0; i < N; i++) q.push({ v: [cap, first + 2 * W + i + 1, first + 2 * W + i] })
  return { pos: Float64Array.from(out), uv: Float64Array.from(uv), faces: q }
}

// ---------- trunks ----------
export function buildTrunks(pos, trunkFaces, { waist, crotch, hem }) {
  const N = 72, half = N / 2, B = 14, out = [], uv = [], q = []
  const push = (p, u, v) => { out.push(...p); uv.push(u, v); return out.length / 3 - 1 }
  const upper = []
  const nU = 14
  for (let r = 0; r <= nU; r++) {
    const t = r / nU, h = lerp(waist, crotch, t)
    const H = hull(slice(pos, trunkFaces, h)), c = [0, centre(H)[1]]
    const ring = []
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2
      const fold = Math.sin(a * 11 + 1.3) * 0.5 + Math.sin(a * 17 + t * 2) * 0.5
      const band = t < 0.18 ? 0.004 + 0.0012 * Math.sin(a * 60) : 0.006 + 0.03 * smooth(0.15, 1, t) + fold * 0.0045 * smooth(0.16, 0.5, t)
      const R = hullRadius(H, c, a) + band
      ring.push(push([Math.sin(a) * R, h, c[1] + Math.cos(a) * R], (i / N) * 4, 1 - t * 0.45))
    }
    upper.push(ring)
  }
  for (let r = 0; r < nU; r++) for (let i = 0; i < N; i++) q.push({ v: [upper[r + 1][i], upper[r + 1][i + 1], upper[r][i + 1], upper[r][i]] })
  // each leg: half of the last ring plus a shared bridge through the crotch
  const last = upper[nU], P = (i) => [out[i * 3], out[i * 3 + 1], out[i * 3 + 2]]
  const front = P(last[0]), back = P(last[half])
  for (const s of [1, -1]) {
    const loop = []
    for (let i = 0; i <= half; i++) loop.push(P(last[s > 0 ? i : (N - i) % N]))
    for (let i = 1; i < B; i++) { const t = i / B; loop.push([0, crotch - 0.012 * Math.sin(Math.PI * t), lerp(back[2], front[2], t)]) }
    const legFaces = trunkFaces.filter((f) => f.v.every((k) => pos[k * 3] * s > -0.002))
    const M = loop.length, nL = 16, rows = []
    const Hh = hull(slice(pos, legFaces, hem)), cH = centre(Hh)
    const ang = loop.map((p) => { let a = Math.atan2((p[0] - loopC(loop)[0]) * s, p[2] - loopC(loop)[1]); if (a < -0.02) a += Math.PI * 2; return a })
    for (let r = 0; r <= nL; r++) {
      const t = r / nL, h = lerp(crotch, hem, t), H = r ? hull(slice(pos, legFaces, Math.min(h, crotch - 0.015))) : Hh, c = r ? centre(H) : cH
      const row = []
      for (let i = 0; i <= M; i++) {
        const k = i % M, a = ang[k]
        const fold = Math.sin(a * 6 + 0.7 + s) * 0.6 + Math.sin(a * 9 + 2.1) * 0.4
        const R = hullRadius(H, c, a * s) + lerp(0.022, 0.052, t) + fold * lerp(0.004, 0.013, t)
        const p = [c[0] + Math.sin(a * s) * R, h, c[1] + Math.cos(a * s) * R]
        const w = smooth(0, 0.42, t)
        const l = loop[k]
        row.push(push([lerp(l[0], p[0], w), lerp(l[1] + (h - crotch), p[1], w), lerp(l[2], p[2], w)], ((i === M ? Math.PI * 2 : a) / (Math.PI * 2)) * 3 * s, 0.55 - t * 0.55))
      }
      rows.push(row)
    }
    for (let r = 0; r < nL; r++) for (let i = 0; i < M; i++) {
      const f = [rows[r + 1][i], rows[r + 1][i + 1], rows[r][i + 1], rows[r][i]]
      q.push({ v: s > 0 ? f : f.reverse() })
    }
  }
  return { pos: Float64Array.from(out), uv: Float64Array.from(uv), faces: q }
}
const loopC = (l) => [l.reduce((s, p) => s + p[0], 0) / l.length, l.reduce((s, p) => s + p[2], 0) / l.length]

// Orthonormal hand frame from the rest skeleton: x = thumb side, y = knuckles, z = back of the hand.
export function handFrame(J, side) {
  const w = J[`wrist.${side}`], idx = J[`finger2-1.${side}`], pinky = J[`finger5-1.${side}`], mid = J[`finger3-1.${side}`]
  const y = norm(sub(mid, w))
  let x = sub(idx, pinky); x = norm(sub(x, mul(y, dot(x, y))))
  const z = cross(x, y)
  return { o: add(w, mul(y, 0.012)), x, y, z }
}
