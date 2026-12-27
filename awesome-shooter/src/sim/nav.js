import { surfaceTop } from './collision.js'

// Walk grid: one node per standable surface per 1 m column, on any number of levels. Walking links are symmetric.
// Jump and drop links go one way, so distance fields (flooded outwards from a target) follow them backwards.
// Adapted from awesome-towers. Doors are not walls here: their nodes carry the door's id and close with it.
const STEP = 0.62
const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]]
const solid = (s) => !s.door && !s.mover

export class Nav {
  constructor(coll, bounds, { up = 2.2, gap = 4, drop = 14, glide = 0.25, air = [] } = {}) {
    this.coll = coll; this.air = air; this.glide = glide; this.off = null // links that lead nowhere right now
    this.x0 = Math.floor(bounds.min[0]); this.z0 = Math.floor(bounds.min[2])
    this.nx = Math.ceil(bounds.max[0]) - this.x0; this.nz = Math.ceil(bounds.max[2]) - this.z0
    this.cols = new Array(this.nx * this.nz).fill(null); this.nodes = []
    for (let i = 0; i < this.nx; i++) for (let k = 0; k < this.nz; k++) this.buildCol(i, k)
    for (const n of this.nodes) this.walkLinks(n)
    this.jumpLinks(up, gap, drop)
    this.D0 = new Float32Array(this.nodes.length); this.done = new Uint8Array(this.nodes.length)
  }
  buildCol(i, k) {
    const x = this.x0 + i + 0.5, z = this.z0 + k + 0.5, r = 0.36, tops = []
    this.coll.query(x - r, -1e4, z - r, x + r, 1e4, z + r, (s) => { tops.push([surfaceTop(s, x - 0.01, z - 0.01, x + 0.01, z + 0.01), s]) }, solid)
    tops.sort((a, b) => a[0] - b[0])
    const list = [], on = tops.filter(([, q]) => !q.noWalk && q.max[0] > x && q.min[0] < x && q.max[2] > z && q.min[2] < z)
    for (let q = 0; q < on.length; q++) {
      const [t, s] = on[q]
      // Two surfaces within a step of each other: you stand on the upper one.
      if (q + 1 < on.length && on[q + 1][0] - t < STEP) continue
      const lift = s.kind === 'ramp' ? s.k * r + 0.05 : 0.4
      if (this.coll.boxBlocked(x - r, t + lift, z - r, x + r, t + 1.8, z + r, (q) => solid(q) && surfaceTop(q, x - r, z - r, x + r, z + r) > t + STEP - 0.04)) continue // the next stair is not a wall
      if (this.air.some((b) => x > b[0] && x < b[3] && z > b[2] && z < b[5] && t < b[4] && t > b[1] - 0.6)) continue
      const id = this.nodes.length
      this.nodes.push({ id, x, y: t, z, i, k, edges: [], out: [], in: [], rim: false, door: null })
      list.push(id)
    }
    if (list.length) this.cols[i * this.nz + k] = list
  }
  col(i, k) { return i < 0 || k < 0 || i >= this.nx || k >= this.nz ? null : this.cols[i * this.nz + k] }
  at(i, k, y, tol = STEP) { const c = this.col(i, k); if (c) for (const id of c) if (Math.abs(this.nodes[id].y - y) <= tol) return this.nodes[id]; return null }
  walkLinks(n) {
    let straight = 0
    for (const [di, dk, c] of DIRS) {
      let m = this.at(n.i + di, n.k + dk, n.y)
      // Steep stairs climb more than one riser from cell to cell.
      if (!m) { m = this.at(n.i + di, n.k + dk, n.y, 0.95); if (m && !(m.y > n.y ? this.climbs(n, m) : this.climbs(m, n))) m = null }
      if (!m) continue
      const hi = Math.max(n.y, m.y), mx = (n.x + m.x) / 2, mz = (n.z + m.z) / 2
      if (this.coll.boxBlocked(mx - 0.25, hi + 0.65, mz - 0.25, mx + 0.25, hi + 1.7, mz + 0.25, solid)) continue
      if (di && dk && !(this.at(n.i + di, n.k, n.y, 0.95) && this.at(n.i, n.k + dk, n.y, 0.95))) continue
      // The side of a ramp can be a knee-high edge even where the middle of the cell is low: hop, do not walk.
      if (m.y - n.y > 0.3 && !this.climbs(n, m)) { this.link(n, m, c + 2, 'jump'); continue }
      if (n.y - m.y > 0.3 && !this.climbs(m, n)) { this.link(n, m, c + 0.5, 'drop'); continue }
      n.edges.push(m.id, c)
      if (!di || !dk) straight++
    }
    n.rim = straight < 4
  }
  climbs(a, b) {
    const top = (x, z, y) => { let t = -Infinity; this.coll.query(x - 0.4, y - 3, z - 0.4, x + 0.4, y, z + 0.4, (s) => { const q = surfaceTop(s, x - 0.4, z - 0.4, x + 0.4, z + 0.4); if (q <= y && q > t) t = q }, solid); return t }
    let y = Math.max(a.y, top(a.x, a.z, a.y + 0.6))
    for (let i = 1; i <= 8; i++) { const t = top(a.x + (b.x - a.x) * i / 8, a.z + (b.z - a.z) * i / 8, y + 1.6); if (t - y > STEP - 0.02) return false; y = Math.max(t, y - 0.5) }
    return true
  }
  link(a, b, cost, kind) { a.out.push({ to: b.id, cost, kind }); b.in.push({ from: a.id, cost, kind }) }
  // From every rim: off the edge, up on a ledge, or over a gap, wherever the flight path is clear.
  jumpLinks(up, gap, drop) {
    const rims = this.nodes.filter((n) => n.rim)
    for (const n of rims) for (const [di, dk, c] of DIRS) {
      { const q = this.at(n.i + di, n.k + dk, n.y, 0.95); if (q && (Math.abs(q.y - n.y) <= STEP || n.edges.some((v, j) => j % 2 === 0 && v === q.id))) continue }
      for (let s = 1; s <= gap / c + 1; s++) {
        const list = this.col(n.i + di * s, n.k + dk * s)
        if (!list) continue
        let hit = false
        for (const id of list) {
          const m = this.nodes[id], dy = m.y - n.y
          if (dy > up || dy < -drop || (Math.abs(dy) <= STEP && s < 2) || (dy < -STEP && s > 2 + -dy * this.glide)) continue
          if (dy > STEP && s * c > gap * 0.75 + 1) continue
          if (!this.arc(n, m, dy < -STEP && s <= 2)) continue
          this.link(n, m, s * c + (dy > STEP ? 3 + dy : 1.5) + Math.max(0, -dy) * 0.25, dy < -STEP && s <= 2 ? 'drop' : 'jump'); hit ||= dy >= -STEP
        }
        if (hit) break
      }
    }
  }
  arc(a, b, drop) {
    const top = Math.max(a.y, b.y) + (drop ? 0.1 : 1.1), r = 0.3, n = Math.max(3, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z)))
    const blocked = (x, y, z, h = 1.6) => this.coll.boxBlocked(x - r, y, z - r, x + r, y + h, z + r, (s) => solid(s) || s.tall) // nobody jumps through a shut door
    if (blocked(a.x, a.y + 0.45, a.z, top - a.y + 1.2) || blocked(b.x, b.y + 0.45, b.z, top - b.y + 1.2)) return false
    for (let i = 1; i < n; i++) if (blocked(a.x + (b.x - a.x) * i / n, top, a.z + (b.z - a.z) * i / n)) return false
    return true
  }
  // Node under a point: allows hovering up to maxDown above it.
  near(x, y, z, maxDown = 2.5, maxUp = 0.9) {
    const c = this.col(Math.floor(x - this.x0), Math.floor(z - this.z0))
    let best = null, bd = Infinity
    if (c) for (const id of c) { const n = this.nodes[id], dy = y - n.y; if (dy >= -maxUp && dy <= maxDown && Math.abs(dy) < bd) { bd = Math.abs(dy); best = n } }
    return best
  }
  find(x, y, z, maxDown = 12, rad = 3) {
    const n = this.near(x, y, z, maxDown, 1.2)
    if (n) return n
    let best = null, bd = Infinity
    for (let di = -rad; di <= rad; di++) for (let dk = -rad; dk <= rad; dk++) { const m = this.near(x + di, y, z + dk, maxDown, 1.2); if (m) { const d = (m.x - x) ** 2 + (m.z - z) ** 2 + (m.y - y) ** 2 * 0.5; if (d < bd) { bd = d; best = m } } }
    return best
  }
  // Distance from every node to the sources, no further than `max`. closed(node) = true blocks it.
  flood(sources, { max = Infinity, closed = null, into = null } = {}) {
    const nodes = this.nodes, D = (into?.length === nodes.length ? into : new Float32Array(nodes.length)).fill(Infinity), done = this.done.fill(0), heap = []
    const push = (id) => { let i = heap.length; heap.push(id); while (i > 0) { const p = (i - 1) >> 1; if (D[heap[p]] <= D[id]) break; heap[i] = heap[p]; i = p } heap[i] = id }
    const pop = () => {
      const top = heap[0], v = heap.pop(), L = heap.length
      if (L) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= L) break; if (c + 1 < L && D[heap[c + 1]] < D[heap[c]]) c++; if (D[heap[c]] >= D[v]) break; heap[i] = heap[c]; i = c } heap[i] = v }
      return top
    }
    const relax = (m, nd) => { if (nd < D[m] && nd <= max && !done[m] && !(closed && closed(nodes[m]))) { D[m] = nd; push(m) } }
    for (const s of sources) if (s) { D[s.id] = 0; push(s.id) }
    while (heap.length) {
      const id = pop()
      if (done[id]) continue
      done[id] = 1
      const n = nodes[id], d = D[id]
      for (let j = 0; j < n.edges.length; j += 2) relax(n.edges[j], d + n.edges[j + 1] + (nodes[n.edges[j]].rim ? 0.6 : 0))
      for (const l of n.in) if (!this.off?.(l)) relax(l.from, d + l.cost)
    }
    return D
  }
  // Best next hop from n. Returns { node, kind } or null when there is no way.
  next(D, n) {
    let best = null, bd = Infinity, kind = 'walk'
    for (let j = 0; j < n.edges.length; j += 2) { const d = D[n.edges[j]] + n.edges[j + 1] * 0.98; if (d < bd) { bd = d; best = n.edges[j]; kind = 'walk' } }
    for (const l of n.out) { if (this.off?.(l)) continue; const d = D[l.to] + l.cost; if (d < bd) { bd = d; best = l.to; kind = l.kind } }
    return best === null || bd === Infinity ? null : { node: this.nodes[best], kind }
  }
  // Where to steer from p: looks a few nodes ahead while the straight line stays walkable.
  steer(D, n, p, ahead = 4) {
    if (!n) return null
    let cur = this.next(D, n)
    if (!cur || cur.kind !== 'walk') return cur
    for (let s = 1; s < ahead; s++) { const m = this.next(D, cur.node); if (!m || m.kind !== 'walk' || D[m.node.id] >= D[cur.node.id] || !this.straight(p, m.node)) break; cur = m }
    return cur
  }
  straight(p, m) {
    const dx = m.x - p[0], dz = m.z - p[2], L = Math.hypot(dx, dz) || 1, k = Math.ceil(L / 0.5), px = -dz / L * 0.36, pz = dx / L * 0.36
    for (const o of [-1, 1]) { let y = p[1]; for (let i = 0; i <= k; i++) { const n = this.near(p[0] + dx * i / k + px * o, y + 0.2, p[2] + dz * i / k + pz * o, 0.85, 0.25); if (!n) return false; y = n.y } }
    return true
  }
}
