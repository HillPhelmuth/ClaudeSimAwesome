// Finding a way: a coarse grid for the whole valley, a fine one inside each site, and the map of what can be seen from a place.
import { clamp } from './noise.js'

const G = 8, SITE_R = 92, COARSE = 32, FINE = 0.5, FN = (SITE_R * 2) / FINE // half a metre inside a site, so doors stay open
class Heap { // smallest key first
  constructor(n) { this.k = new Float32Array(n); this.v = new Int32Array(n); this.n = 0 }
  push(v, k) { if (this.n >= this.k.length) return; let i = this.n++; while (i > 0) { const p = (i - 1) >> 1; if (this.k[p] <= k) break; this.k[i] = this.k[p]; this.v[i] = this.v[p]; i = p } this.k[i] = k; this.v[i] = v }
  pop() { const r = this.v[0], n = --this.n, k = this.k[n], v = this.v[n]; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && this.k[c + 1] < this.k[c]) c++; if (this.k[c] >= k) break; this.k[i] = this.k[c]; this.v[i] = this.v[c]; i = c } this.k[i] = k; this.v[i] = v; return r }
}
// A* on a square grid. cost: Float32Array, 0 = closed. extra(cell) adds to the cost of standing there
function astar(cost, n, a, b, extra, limit = 90000) {
  const open = new Heap(limit), g = new Map([[a, 0]]), from = new Map(), done = new Set(), bx = b % n, by = (b / n) | 0, h = (c) => { const dx = Math.abs((c % n) - bx), dy = Math.abs(((c / n) | 0) - by); return Math.max(dx, dy) + 0.41 * Math.min(dx, dy) }; open.push(a, h(a)); let best = a, bh = h(a), it = 0
  while (open.n && it++ < limit) { const c = open.pop(); if (done.has(c)) continue; done.add(c); if (c === b) { best = b; break } const hc = h(c); if (hc < bh) { bh = hc; best = c } const x = c % n, y = (c / n) | 0, gc = g.get(c); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { if (!i && !j) continue; const u = x + i, v = y + j; if (u < 0 || v < 0 || u >= n || v >= n) continue; const k = u + v * n; if (cost[k] <= 0 || done.has(k)) continue; if (i && j && (cost[x + v * n] <= 0 || cost[u + y * n] <= 0)) continue; const q = gc + (i && j ? 1.41 : 1) * (cost[k] + (extra ? extra(k) : 0)); if (q < (g.get(k) ?? Infinity)) { g.set(k, q); from.set(k, c); open.push(k, q + h(k)) } } }
  const out = [best]; let c = best; while (from.has(c)) { c = from.get(c); out.push(c) } return { cells: out.reverse(), whole: best === b }
}
export class Nav {
  constructor(T, solids, plots) {
    this.T = T; this.solids = solids; const n = (this.n = Math.round(T.size / G)), H = (this.H = new Float32Array(n * n)), C = (this.C = new Float32Array(n * n)), P = (i) => (i + 0.5) * G - T.half; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) H[i + j * n] = T.base(P(i), P(j))
    for (let j = 2; j < n - 2; j++) for (let i = 2; i < n - 2; i++) { const k = i + j * n, s = Math.hypot(H[k + 1] - H[k - 1], H[k + n] - H[k - n]) / (2 * G), x = P(i), z = P(j), wet = T.map(T.damp, x, z), road = T.map(T.path, x, z); C[k] = s > 1.15 ? 0 : 1 + s * s * 9 + T.map(T.wood, x, z) * 0.35 + (wet > 0.55 ? 9 : 0) - road * 0.35 }
    // the bridge deck carries the road over the gorge
    const br = T.bridge; for (let u = -58; u <= 58; u += 2) C[this.cell(br.at[0] + u * br.dir[0], br.at[1] + u * br.dir[1])] = 0.8
    const c = (this.cn = Math.round(T.size / COARSE)), V = (this.V = new Float32Array(c * c)); for (let j = 0; j < c; j++) for (let i = 0; i < c; i++) V[i + j * c] = T.base((i + 0.5) * COARSE - T.half, (j + 0.5) * COARSE - T.half)
    this.sites = {}; for (const [k, p] of Object.entries(plots)) if (p.mid && ['mill', 'village', 'battery', 'bridge', 'range', 'cabin'].includes(k)) this.sites[k] = { at: [p.mid[0], p.mid[2]], grid: null }
  }
  cell(x, z) { const n = this.n; return clamp(Math.floor((x + this.T.half) / G), 0, n - 1) + clamp(Math.floor((z + this.T.half) / G), 0, n - 1) * n }
  site(x, z, r = SITE_R - 4) { for (const s of Object.values(this.sites)) if (Math.abs(x - s.at[0]) < r && Math.abs(z - s.at[1]) < r) return s; return null }
  // fine grid of a site: closed where something stands between knee and head height
  fine(s) {
    if (s.grid) return s.grid; const n = FN, g = (s.grid = new Float32Array(n * n).fill(1)), ox = s.at[0] - SITE_R, oz = s.at[1] - SITE_R, T = this.T, seen = new Set()
    this.solids.around(s.at[0], s.at[1], SITE_R * 1.42, (o) => { if (seen.has(o) || o.stuff === 'glass') return; seen.add(o); const low = o.c[1] - o.e[1], y = Math.max(this.level(o.c[0], o.c[2], low - 0.6), this.solids.floor(o.c[0], o.c[2], low, 0.25, o)); /* the floor it stands on or hangs over */ if (o.c[1] + o.e[1] < y + 0.5 || o.c[1] - o.e[1] > y + 1.65) return; const r = 0.21, i0 = Math.floor((o.c[0] - o.e[0] - r - ox) / FINE), i1 = Math.ceil((o.c[0] + o.e[0] + r - ox) / FINE), j0 = Math.floor((o.c[2] - o.e[2] - r - oz) / FINE), j1 = Math.ceil((o.c[2] + o.e[2] + r - oz) / FINE); for (let j = Math.max(0, j0); j < Math.min(n, j1); j++) for (let i = Math.max(0, i0); i < Math.min(n, i1); i++) { const x = ox + (i + 0.5) * FINE - o.c[0], z = oz + (j + 0.5) * FINE - o.c[2]; if (o.k === 'cyl') { if (Math.abs(o.u[1]) > 0.7 ? Math.hypot(x, z) < o.rr + r : true) g[i + j * n] = 0; continue } const q = o.q, yaw = q ? Math.atan2(2 * (q[3] * q[1] + q[0] * q[2]), 1 - 2 * (q[1] ** 2 + q[0] ** 2)) : 0, c = Math.cos(yaw), w = Math.sin(yaw), a = Math.abs(x * c - z * w), b = Math.abs(x * w + z * c); if (a < o.h[0] + r && b < o.h[2] + r) g[i + j * n] = 0 } })
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = i + j * n; if (!g[k]) continue; const x = ox + (i + 0.5) * FINE, z = oz + (j + 0.5) * FINE, sl = Math.hypot(T.base(x + 1, z) - T.base(x - 1, z), T.base(x, z + 1) - T.base(x, z - 1)) / 2; if (sl > 1.2 && this.level(x, z) - T.base(x, z) < 0.5) g[k] = 0; else for (const d of [1, -1, n, -n]) if (g[k + d] === 0) { g[k] = 1.5; break } } return g
  }
  // where one walks: the deck on the bridge, else the floor near this height
  level(x, z, y = 1e9) { const u = this.T.bridge.on(x, z), b = this.T.bridge; if (u !== null && Math.abs((z - b.at[1]) * b.dir[0] - (x - b.at[0]) * b.dir[1]) < 4.2) return b.deck; return this.ground(x, z, y) }
  // the floor a man stands on: ground, or whatever is built above it at about his height
  ground(x, z, y = 1e9, step = 0.6) { const h = this.T.height(x, z), f = this.solids.floor(x, z, y > 1e8 ? h : y, step); return Math.max(h, f) }
  inSite(s, a, b) {
    const g = this.fine(s), n = FN, ox = s.at[0] - SITE_R, oz = s.at[1] - SITE_R, C = (p) => { let i = clamp(Math.floor((p[0] - ox) / FINE), 0, n - 1), j = clamp(Math.floor((p[1] - oz) / FINE), 0, n - 1); if (g[i + j * n] > 0) return i + j * n; for (let r = 1; r < 12; r++) for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) { if (Math.max(Math.abs(u), Math.abs(v)) !== r) continue; const q = i + u, w = j + v; if (q >= 0 && w >= 0 && q < n && w < n && g[q + w * n] > 0) return q + w * n } return i + j * n }
    const shut = []; for (const v of this.parked?.() ?? []) { if (Math.abs(v.p[0] - s.at[0]) > SITE_R || Math.abs(v.p[2] - s.at[1]) > SITE_R) continue; const fx = Math.sin(v.yaw), fz = -Math.cos(v.yaw), [l, w] = v.size; for (let u = -l; u <= l; u += 0.4) for (let q = -w; q <= w; q += 0.4) { const i = Math.floor((v.p[0] + fx * u - fz * q - ox) / FINE), j = Math.floor((v.p[2] + fz * u + fx * q - oz) / FINE), k = i + j * n; if (i >= 0 && j >= 0 && i < n && j < n && g[k] > 0) { shut.push([k, g[k]]); g[k] = 0 } } }
    const { cells, whole } = astar(g, n, C(a), C(b)), P = cells.map((c) => { const q = [ox + ((c % n) + 0.5) * FINE, oz + (((c / n) | 0) + 0.5) * FINE]; if (g[c] === 1.5) q.push(1) /* beside something: no cutting corners */; return q }), free = (p, q) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), m = Math.ceil(L * 4); for (let i = 0; i <= m; i++) { const x = (p[0] + ((q[0] - p[0]) * i) / m - ox) / FINE, z = (p[1] + ((q[1] - p[1]) * i) / m - oz) / FINE; if (g[Math.floor(x) + Math.floor(z) * n] !== 1 && i > 1 && i < m - 1) return false } return true }
    const out = [P[0]]; let i = 0; while (i < P.length - 1) { let j = Math.min(P.length - 1, i + 50); while (j > i + 1 && !free(P[i], P[j])) j--; out.push(P[j]); i = j } for (const [k, c] of shut) g[k] = c; if (whole) out[out.length - 1] = [b[0], b[1]]; out.shift(); return out.length ? out : [[b[0], b[1]]]
  }
  // can a man stand here?
  open(x, z) { const s = this.site(x, z); if (!s) return this.C[this.cell(x, z)] > 0; return this.fine(s)[Math.floor((x - s.at[0] + SITE_R) / FINE) + Math.floor((z - s.at[1] + SITE_R) / FINE) * FN] > 0 }
  // list of [x, z] to walk through. danger: { map from sees(), weight }
  route(a, b, danger = null) {
    const sa = this.site(a[0], a[1]), sb = this.site(b[0], b[1]); if (sa && sa === sb) return this.inSite(sa, a, b); if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 14) return [[b[0], b[1]]]
    const n = this.n, h = this.T.half, D = danger, cn = this.cn, ex = D ? (k) => { const i = ((k % n) * G) / COARSE, j = (((k / n) | 0) * G) / COARSE; return D.map[(i | 0) + (j | 0) * cn] * D.weight } : null, { cells } = astar(this.C, n, this.cell(a[0], a[1]), this.cell(b[0], b[1]), ex); let P = cells.map((c) => [((c % n) + 0.5) * G - h, (((c / n) | 0) + 0.5) * G - h]); P = P.map((p, i) => (i === 0 || i === P.length - 1 ? p : [(P[i - 1][0] + p[0] * 2 + P[i + 1][0]) / 4, (P[i - 1][1] + p[1] * 2 + P[i + 1][1]) / 4])); for (const p of P) { const br = this.T.bridge, u = br.on(p[0], p[1]); if (u !== null) { const v = clamp((p[1] - br.at[1]) * br.dir[0] - (p[0] - br.at[0]) * br.dir[1], -2.4, 2.4); p[0] = br.at[0] + u * br.dir[0] - v * br.dir[1]; p[1] = br.at[1] + u * br.dir[1] + v * br.dir[0] } } P[P.length - 1] = [b[0], b[1]]; P.shift()
    if (sa) { let k = -1; while (k + 1 < P.length - 1 && this.site(P[k + 1][0], P[k + 1][1]) === sa) k++; if (k >= 0) P = [...this.inSite(sa, a, P[k]), ...P.slice(k + 1)] } if (sb) { let k = P.length - 1; while (k > 0 && this.site(P[k - 1][0], P[k - 1][1]) === sb) k--; if (k < P.length - 1) P = [...P.slice(0, k + 1), ...this.inSite(sb, P[k], b)] } return P
  }
  // coarse map of the ground in sight of a point: 1 where a man could be seen from there
  sees(p, eye = 1.5, man = 1.2, far = 1600) {
    const n = this.cn, V = this.V, h = this.T.half, out = new Uint8Array(n * n), u0 = (p[0] + h) / COARSE - 0.5, v0 = (p[1] + h) / COARSE - 0.5, y0 = (p[2] ?? this.T.height(p[0], p[1])) + eye, at = (u, v) => { const i = clamp(u | 0, 0, n - 2), j = clamp(v | 0, 0, n - 2), a = u - i, b = v - j, k = i + j * n; return (V[k] * (1 - a) + V[k + 1] * a) * (1 - b) + (V[k + n] * (1 - a) + V[k + n + 1] * a) * b }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const du = i - u0, dv = j - v0, L = Math.hypot(du, dv); if (L * COARSE > far) continue; const m = Math.ceil(L * 1.2), yt = V[i + j * n] + man; let ok = 1; for (let s = 1; s < m; s++) { const k = s / m; if (at(u0 + du * k, v0 + dv * k) > y0 + (yt - y0) * k + 1.2) { ok = 0; break } } out[i + j * n] = ok } return out
  }
}
export { COARSE, SITE_R }
