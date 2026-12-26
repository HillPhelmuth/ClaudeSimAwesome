import { surfaceTop } from './collision.js'

// Walk grid: one node per standable surface per 1 m column, on any number of levels. Links are symmetric
// (steps and ramps only, no jumps), so a distance field flooded out from the core tells every walker where to go.
// Movers and collapses rebuild only the columns they touch; nodes that did not change keep their id.
const STEP = 0.62
const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]]
const solidForNav = (s) => !s.tower && !s.fake

export class Nav {
  constructor(coll, bounds) {
    this.coll = coll
    this.x0 = Math.floor(bounds.min[0]); this.z0 = Math.floor(bounds.min[2])
    this.nx = Math.ceil(bounds.max[0]) - this.x0; this.nz = Math.ceil(bounds.max[2]) - this.z0
    this.cols = Array.from({ length: this.nx * this.nz }, () => null)
    this.nodes = []
    this.free = []
    for (let i = 0; i < this.nx; i++) for (let k = 0; k < this.nz; k++) this.buildCol(i, k)
    for (const n of this.nodes) this.link(n)
    this.extra = new Float32Array(this.nodes.length + 4096)
  }
  buildCol(i, k) {
    const x = this.x0 + i + 0.5, z = this.z0 + k + 0.5, r = 0.32
    const tops = []
    this.coll.query(x - r, -1e4, z - r, x + r, 1e4, z + r, (s) => { tops.push([surfaceTop(s, x - 0.01, z - 0.01, x + 0.01, z + 0.01), s]) }, solidForNav)
    tops.sort((a, b) => a[0] - b[0])
    const old = this.cols[i * this.nz + k] ?? []
    const list = []
    let last = -Infinity
    for (const [t, s] of tops) {
      if (t - last < 0.3 || s.noWalk) continue
      const lift = s.kind === 'ramp' ? s.k * r + 0.05 : 0.05
      if (this.coll.boxBlocked(x - r, t + lift, z - r, x + r, t + 1.9, z + r, solidForNav)) continue
      last = t
      const same = old.find((id) => this.nodes[id] && Math.abs(this.nodes[id].y - t) < 0.05)
      let id = same
      if (id === undefined) { id = this.free.pop() ?? this.nodes.length; this.nodes[id] = { id, x, y: t, z, i, k, edges: [], wall: 0, lane: 0 } }
      list.push(id)
    }
    for (const id of old) if (!list.includes(id)) { this.nodes[id] = null; this.free.push(id) }
    this.cols[i * this.nz + k] = list.length ? list : null
  }
  col(i, k) { return i < 0 || k < 0 || i >= this.nx || k >= this.nz ? null : this.cols[i * this.nz + k] }
  at(i, k, y, tol = STEP) { const c = this.col(i, k); if (c) for (const id of c) if (Math.abs(this.nodes[id].y - y) <= tol) return this.nodes[id]; return null }
  link(n) {
    n.edges.length = 0
    let straight = 0
    for (const [di, dk, c] of DIRS) {
      const m = this.at(n.i + di, n.k + dk, n.y)
      if (!m) continue
      const hi = Math.max(n.y, m.y), mx = (n.x + m.x) / 2, mz = (n.z + m.z) / 2
      if (this.coll.boxBlocked(mx - 0.2, hi + 0.65, mz - 0.2, mx + 0.2, hi + 1.7, mz + 0.2, solidForNav)) continue
      if (di && dk && !(this.at(n.i + di, n.k, n.y) && this.at(n.i, n.k + dk, n.y))) continue
      n.edges.push(m.id, c)
      if (!di || !dk) straight++
    }
    n.wall = straight < 4 ? 1 : 0
  }
  // Rebuild the columns under a world-space box (after a mover moved or a bridge fell).
  rebuild(x0, z0, x1, z1) {
    const a = Math.floor(x0 - this.x0) - 1, b = Math.floor(x1 - this.x0) + 1, c = Math.floor(z0 - this.z0) - 1, d = Math.floor(z1 - this.z0) + 1
    for (let i = Math.max(0, a); i <= Math.min(this.nx - 1, b); i++) for (let k = Math.max(0, c); k <= Math.min(this.nz - 1, d); k++) this.buildCol(i, k)
    for (let i = Math.max(0, a - 1); i <= Math.min(this.nx - 1, b + 1); i++) for (let k = Math.max(0, c - 1); k <= Math.min(this.nz - 1, d + 1); k++) for (const id of this.col(i, k) ?? []) this.link(this.nodes[id])
  }
  // Node under a point: allows standing a bit below the surface or hovering up to maxDown above it.
  near(x, y, z, maxDown = 2.5, maxUp = 0.9) {
    const c = this.col(Math.floor(x - this.x0), Math.floor(z - this.z0))
    if (!c) return null
    let best = null, bd = Infinity
    for (const id of c) {
      const n = this.nodes[id], dy = y - n.y
      if (dy < -maxUp || dy > maxDown) continue
      if (Math.abs(dy) < bd) { bd = Math.abs(dy); best = n }
    }
    return best
  }
  find(x, y, z, maxDown = 12, rad = 4) {
    const n = this.near(x, y, z, maxDown, 1.2)
    if (n) return n
    for (let r = 1; r <= rad; r++) {
      let best = null, bd = Infinity
      for (let di = -r; di <= r; di++) for (let dk = -r; dk <= r; dk++) {
        if (Math.abs(di) !== r && Math.abs(dk) !== r) continue
        const m = this.near(x + di, y, z + dk, maxDown, 1.2)
        if (m) { const d = (m.x - x) ** 2 + (m.z - z) ** 2 + (m.y - y) ** 2; if (d < bd) { bd = d; best = m } }
      }
      if (best) return best
    }
    return null
  }
  // Dijkstra from source nodes. passable(node) = false blocks it. Returns a distance per node id.
  flood(sources, passable = null) {
    const nodes = this.nodes, D = new Float32Array(nodes.length).fill(Infinity)
    if (this.extra.length < nodes.length) { const e = new Float32Array(nodes.length + 4096); e.set(this.extra); this.extra = e }
    const heap = []
    const push = (id) => {
      let i = heap.length
      heap.push(id)
      while (i > 0) { const p = (i - 1) >> 1; if (D[heap[p]] <= D[id]) break; heap[i] = heap[p]; i = p }
      heap[i] = id
    }
    const pop = () => {
      const top = heap[0], v = heap.pop(), L = heap.length
      if (L) {
        let i = 0
        for (;;) {
          let c = i * 2 + 1
          if (c >= L) break
          if (c + 1 < L && D[heap[c + 1]] < D[heap[c]]) c++
          if (D[heap[c]] >= D[v]) break
          heap[i] = heap[c]; i = c
        }
        heap[i] = v
      }
      return top
    }
    for (const s of sources) if (s && D[s.id] !== 0) { D[s.id] = 0; push(s.id) }
    const done = new Uint8Array(nodes.length)
    while (heap.length) {
      const id = pop()
      if (done[id]) continue
      done[id] = 1
      const e = nodes[id].edges, d = D[id]
      for (let j = 0; j < e.length; j += 2) {
        const m = e[j], nm = nodes[m]
        if (done[m] || !nm || (passable && !passable(nm))) continue
        const nd = d + e[j + 1] + nm.wall * 0.7 + this.extra[m]
        if (nd < D[m]) { D[m] = nd; push(m) }
      }
    }
    return D
  }
  // Follow a distance field downhill for a few nodes. Returns the node to steer at, or null when there is no route.
  descend(D, n, steps = 3, from = null) {
    if (!n || !(D[n.id] < Infinity)) {
      // Standing on a cut-off node: hop to any neighbour that still has a route.
      let best = null
      if (n) for (let j = 0; j < n.edges.length; j += 2) if (D[n.edges[j]] < Infinity && (!best || D[n.edges[j]] < D[best.id])) best = this.nodes[n.edges[j]]
      return best
    }
    let cur = n, good = null
    for (let s = 0; s < steps; s++) {
      let best = null, bd = D[cur.id]
      for (let j = 0; j < cur.edges.length; j += 2) { const d = D[cur.edges[j]]; if (d < bd) { bd = d; best = this.nodes[cur.edges[j]] } }
      if (!best) break
      if (s > 0 && Math.abs(best.y - n.y) > 0.8) break
      cur = best
      if (!from || s === 0 || this.straight(from, cur)) good = cur
    }
    return good ?? cur
  }
  // Can a walker go straight there without leaving walkable columns?
  straight(p, m) {
    const dx = m.x - p[0], dz = m.z - p[2], L = Math.hypot(dx, dz) || 1, k = Math.ceil(L / 0.45), px = -dz / L * 0.32, pz = dx / L * 0.32
    for (const o of [-1, 0, 1]) {
      let y = p[1]
      for (let i = 0; i <= k; i++) {
        const n = this.near(p[0] + dx * i / k + px * o, y + 0.2, p[2] + dz * i / k + pz * o, 0.85, 0.45)
        if (!n) return false
        y = n.y
      }
    }
    return true
  }
  path(D, n, max = 400) {
    const out = []
    while (n && out.length < max) { out.push([n.x, n.y, n.z]); const m = this.descend(D, n, 1); if (!m || m === n) break; n = m }
    return out
  }
}
