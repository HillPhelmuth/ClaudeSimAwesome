// Centreline geometry: stitching map ways into one road, resampling, smoothing, and moving between world and road space.
// Road space is s (metres along) and d (metres sideways, positive to the left of travel).
import { mod } from '../../src/sim/noise.js'

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])

// Join ways that share end points. One-way roads keep their direction.
export function stitch(ways, loop) {
  const left = ways.map((w) => w.pts.slice())
  const out = left.splice(left.indexOf(left.reduce((a, b) => (b.length > a.length ? b : a))), 1)[0]
  for (let grew = true; grew;) {
    grew = false
    for (let i = 0; i < left.length; i++) {
      const w = left[i], a = out[0], b = out.at(-1)
      if (dist(b, w[0]) < 0.5) out.push(...w.slice(1))
      else if (dist(a, w.at(-1)) < 0.5) out.unshift(...w.slice(0, -1))
      else if (!loop && dist(b, w.at(-1)) < 0.5) out.push(...w.reverse().slice(1))
      else if (!loop && dist(a, w[0]) < 0.5) out.unshift(...w.reverse().slice(0, -1))
      else continue
      left.splice(i, 1); grew = true; break
    }
  }
  const gap = dist(out[0], out.at(-1))
  if (loop) { if (gap > 0.5) throw new Error(`the circuit does not close: ${gap.toFixed(1)} m gap`); out.pop() }
  return out
}

// Even spacing. A loop comes back with a whole number of steps, so the last point joins the first.
export function resample(pts, step, loop) {
  const P = loop ? [...pts, pts[0]] : pts, L = [0]
  for (let i = 1; i < P.length; i++) L.push(L[i - 1] + dist(P[i], P[i - 1]))
  const total = L.at(-1), n = Math.round(total / step), out = []
  for (let i = 0, k = 0; i < (loop ? n : n + 1); i++) {
    const s = (i / n) * total
    while (k < L.length - 2 && L[k + 1] < s) k++
    const t = (s - L[k]) / (L[k + 1] - L[k] || 1)
    out.push([P[k][0] + (P[k + 1][0] - P[k][0]) * t, P[k][1] + (P[k + 1][1] - P[k][1]) * t])
  }
  return out
}

// Gaussian smoothing of any per-metre list of numbers or points.
export function blur(a, sigma, loop) {
  const r = Math.ceil(sigma * 3), n = a.length, w = []
  for (let k = -r; k <= r; k++) w.push(Math.exp((-k * k) / (2 * sigma * sigma)))
  const multi = Array.isArray(a[0]), m = multi ? a[0].length : 1
  const get = (i, c) => { const v = a[i]; return multi ? v[c] : v }
  return Array.from({ length: n }, (_, i) => {
    const o = new Array(m).fill(0)
    for (let c = 0; c < m; c++) {
      let s = 0, W = 0
      for (let k = -r; k <= r; k++) {
        let j = i + k, v
        if (loop) v = get(mod(j, n), c)
        // past an open end, continue in a straight line so the ends do not curl
        else if (j < 0) v = 2 * get(0, c) - get(Math.min(n - 1, -j), c)
        else if (j >= n) v = 2 * get(n - 1, c) - get(Math.max(0, 2 * (n - 1) - j), c)
        else v = get(j, c)
        s += v * w[k + r]; W += w[k + r]
      }
      o[c] = s / W
    }
    return multi ? o : o[0]
  })
}

export function median(a, r, loop) {
  const n = a.length
  return a.map((_, i) => {
    const v = []
    for (let k = -r; k <= r; k++) { const j = loop ? mod(i + k, n) : i + k; if (j >= 0 && j < n && Number.isFinite(a[j])) v.push(a[j]) }
    v.sort((x, y) => x - y)
    return v.length ? v[v.length >> 1] : NaN
  })
}

// Unit left-hand normals, [x, z]
export function normals(P, loop) {
  const n = P.length
  return P.map((_, i) => {
    const a = P[loop ? mod(i - 1, n) : Math.max(0, i - 1)], b = P[loop ? (i + 1) % n : Math.min(n - 1, i + 1)], l = dist(a, b) || 1
    return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]
  })
}

// Signed curvature in 1/m, positive when turning left
export function curvature(P, loop, h = 3) {
  const n = P.length, at = (i) => P[loop ? mod(i, n) : Math.min(n - 1, Math.max(0, i))]
  return P.map((_, i) => {
    const a = at(i - h), b = at(i), c = at(i + h), x1 = b[0] - a[0], z1 = b[1] - a[1], x2 = c[0] - b[0], z2 = c[1] - b[1]
    const l = (Math.hypot(x1, z1) + Math.hypot(x2, z2)) / 2 || 1
    return Math.atan2(x2 * z1 - z2 * x1, x1 * x2 + z1 * z2) / l
  })
}

// Finds the road position of world points. Works on any evenly spaced line.
export class Locator {
  constructor(P, N, loop, step = 1, cell = 16) {
    Object.assign(this, { P, N, loop, step, cell, map: new Map() })
    P.forEach((p, i) => { const k = this.key(p[0], p[1]); (this.map.get(k) ?? this.map.set(k, []).get(k)).push(i) })
  }
  key(x, z) { return `${Math.floor(x / this.cell)},${Math.floor(z / this.cell)}` }
  nearest(x, z, reach = 32) {
    const c = this.cell, R = Math.ceil(reach / c), I = Math.floor(x / c), J = Math.floor(z / c)
    let best = -1, bd = reach * reach
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) for (const k of this.map.get(`${I + i},${J + j}`) ?? []) {
      const dx = this.P[k][0] - x, dz = this.P[k][1] - z, d = dx * dx + dz * dz
      if (d < bd) { bd = d; best = k }
    }
    return best
  }
  // [s, d], or null when the point is further away than `reach`
  locate(x, z, reach = 32) {
    let i = this.nearest(x, z, reach)
    if (i < 0) return null
    const n = this.P.length, P = this.P, N = this.N
    let t = 0
    for (let k = 0; k < 4; k++) {
      const j = this.loop ? (i + 1) % n : Math.min(n - 1, i + 1)
      const cx = P[i][0] + (P[j][0] - P[i][0]) * t, cz = P[i][1] + (P[j][1] - P[i][1]) * t
      const nx = N[i][0] + (N[j][0] - N[i][0]) * t, nz = N[i][1] + (N[j][1] - N[i][1]) * t
      const d = (x - cx) * nx + (z - cz) * nz, along = ((x - cx) * -nz + (z - cz) * nx) / this.step
      const bend = (N[j][0] - N[i][0]) * -nz + (N[j][1] - N[i][1]) * nx
      t += along / Math.max(0.2, 1 + (d * bend) / this.step)
      if (t < 0 || t >= 1) {
        const m = Math.floor(t)
        if (!this.loop && (i + m < 0 || i + m >= n - 1)) { t = Math.min(1, Math.max(0, t)); if (i + m < 0) { i = 0; t = 0 } break }
        i = this.loop ? mod(i + m, n) : i + m; t -= m
      }
    }
    const j = this.loop ? (i + 1) % n : Math.min(n - 1, i + 1)
    const cx = P[i][0] + (P[j][0] - P[i][0]) * t, cz = P[i][1] + (P[j][1] - P[i][1]) * t
    const nx = N[i][0] + (N[j][0] - N[i][0]) * t, nz = N[i][1] + (N[j][1] - N[i][1]) * t
    return [(i + t) * this.step, (x - cx) * nx + (z - cz) * nz]
  }
}
