// Everything a car can hit, worked out from the survey. The renderer draws the same list, so nothing looks solid that is not.
import { rng } from '../sim/noise.js'

const CELL = 12
export class Solids {
  constructor(track) {
    this.track = track; this.walls = []; this.posts = []; this.tyres = []; this.grid = new Map(); const T = track, R = rng(41)
    for (const w of T.walls ?? []) for (let k = 0; k + 1 < w.pts.length; k++) {
      const [ax, az] = w.pts[k], [bx, bz] = w.pts[k + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.4) continue; const n = Math.max(1, Math.round(L / 4))
      for (let i = 0; i < n; i++) {
        const p = [ax + ((bx - ax) * i) / n, 0, az + ((bz - az) * i) / n], q = [ax + ((bx - ax) * (i + 1)) / n, 0, az + ((bz - az) * (i + 1)) / n], a = T.locate(p[0], p[2]), near = Math.abs(a.d); if (!w.on && (this.onRoad(a) || this.onRoad(T.locate(q[0], q[2])) || this.onRoad(T.locate((p[0] + q[0]) / 2, (p[2] + q[2]) / 2)))) continue // the map draws fences across bridges and gates
        p[1] = T.height(p[0], p[2]); q[1] = T.height(q[0], q[2]); const H = w.kind === 'fence' ? 0 : w.h ?? 0.95; this.walls.push({ a: p, b: q, kind: w.kind, H, h: H || 1.8, l0: (L * i) / n, l1: (L * (i + 1)) / n, near, soft: H ? 0 : 1, y: Math.min(p[1], q[1]) })
      }
    }
    // bridge piers stand clear of the road
    this.piers = []; const f = {}
    for (const o of T.over ?? []) { T.frame(o.s, f); const mid = T.point(o.s, 0), c = Math.hypot(1, o.slope), ax = [(f.nx + f.tx * o.slope) / c, 0, (f.nz + f.tz * o.slope) / c], fw = [-ax[2], 0, ax[0]], d0 = Math.min(-12, o.d0 - 1), d1 = Math.max(12, o.d1 + 1), wide = o.half > 3.5; for (const d of [Math.max(d0 + 0.8, -T.half(o.s, -1) - 5), Math.min(d1 - 0.8, T.half(o.s, 1) + 5)]) for (const s of o.half > 1.5 ? [1, -1] : [0]) { const x = mid[0] + ax[0] * d + fw[0] * o.half * 0.75 * s, z = mid[2] + ax[2] * d + fw[2] * o.half * 0.75 * s, g = T.height(x, z), h = (o.y - 0.6 - g) / 2; if (h > 0.5) { this.piers.push({ x, z, g, h, wide, ax, fw }); this.posts.push({ x, z, r: wide ? 0.55 : 0.2, y: g, h: h * 2, hard: 1 }) } } }
    for (const b of T.buildings ?? []) { const P = b.pts; for (let i = 0; i + 1 < P.length; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 8)); if (L < 0.5) continue; for (let k = 0; k < n; k++) { const p = [ax + ((bx - ax) * k) / n, 0, az + ((bz - az) * k) / n], q = [ax + ((bx - ax) * (k + 1)) / n, 0, az + ((bz - az) * (k + 1)) / n]; p[1] = T.landHeight(p[0], p[2]); q[1] = T.landHeight(q[0], q[2]); this.walls.push({ a: p, b: q, kind: 'building', H: 0, h: b.h, soft: 0, y: Math.min(p[1], q[1]) - 0.5, hidden: true }) } } }
    this.walls.forEach((w) => this.add(w, Math.min(w.a[0], w.b[0]), Math.min(w.a[2], w.b[2]), Math.max(w.a[0], w.b[0]), Math.max(w.a[2], w.b[2]), 'w'))
    // Walls are cut into short pieces. Only a loose end or a sharp corner can poke into a car; a joint in a straight run must let it slide by.
    for (const w of this.walls) { const dx = w.b[0] - w.a[0], dz = w.b[2] - w.a[2], L = Math.hypot(dx, dz); w.tips = [w.a, w.b].filter((e) => !this.at(e[0], e[2]).w.some((o) => { if (o === w || ![o.a, o.b].some((q) => Math.hypot(q[0] - e[0], q[2] - e[2]) < 0.6)) return false; const ox = o.b[0] - o.a[0], oz = o.b[2] - o.a[2]; return Math.abs(dx * ox + dz * oz) > 0.8 * L * Math.hypot(ox, oz) })) }
    // tyre stacks on the outside of tight corners, against the wall
    if (T.loop) for (let s = 0; s < T.n; s += 1.5) { const k = T.raceBend(s); if (Math.abs(k) < 0.016) continue; const side = k > 0 ? -1 : 1, p = T.point(s, side * (T.half(s, side) + 18.5)), w = this.wallNear(p[0], p[2], 5); if (w) { const y = T.height(w[0], w[1]); this.tyres.push([w[0], y, w[1], R() * 6]); this.posts.push({ x: w[0], z: w[1], r: 0.33, y, h: 0.8, hard: 0 }) } }
    // trunks close enough to reach
    const A = T.a.trees; if (A) for (let i = 0; i < A.length; i += 4) { const x = A[i], z = A[i + 1], q = T.locate(x, z); if (Math.abs(q.d) > 60 || A[i + 2] < 2.5 || this.onRoad(q)) continue; this.posts.push({ x, z, r: Math.min(0.5, 0.1 + A[i + 2] * 0.02), y: T.landHeight(x, z), h: A[i + 2], hard: 1, tree: 1 }) }
    this.posts.forEach((p) => this.add(p, p.x - p.r, p.z - p.r, p.x + p.r, p.z + p.r, 'p')); this.none = { w: [], p: [] }
  }
  onRoad(q) { const T = this.track; return Math.abs(q.d) < T.half(q.s, q.d > 0 ? 1 : -1) + 1.4 }
  key(i, j) { return (i + 8192) * 16384 + j + 8192 }
  add(o, x0, z0, x1, z1, k) { for (let j = Math.floor((z0 - 3) / CELL); j <= Math.floor((z1 + 3) / CELL); j++) for (let i = Math.floor((x0 - 3) / CELL); i <= Math.floor((x1 + 3) / CELL); i++) { const n = this.key(i, j); let c = this.grid.get(n); if (!c) this.grid.set(n, (c = { w: [], p: [] })); c[k].push(o) } }
  at(x, z) { return this.grid.get(this.key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? this.none }
  wallNear(x, z, reach) {
    let best = null, bd = reach * reach
    for (const w of this.walls) { if (w.kind === 'building' || w.soft) continue; const dx = w.b[0] - w.a[0], dz = w.b[2] - w.a[2], t = Math.min(1, Math.max(0, ((x - w.a[0]) * dx + (z - w.a[2]) * dz) / (dx * dx + dz * dz))), px = w.a[0] + dx * t, pz = w.a[2] + dz * t, d = (px - x) ** 2 + (pz - z) ** 2; if (d < bd) { bd = d; const l = Math.sqrt(d) || 1; best = [px + ((x - px) / l) * 0.62, pz + ((z - pz) / l) * 0.62] } }
    return best
  }
}
