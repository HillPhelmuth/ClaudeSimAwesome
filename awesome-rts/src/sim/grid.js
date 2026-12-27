// The ground as cells: who can stand where, the way to a goal, and what each side can see.
import { clamp } from './num.js'

export const CS = 2 // metres per cell
export const LEVEL = 3.5 // metres per ground level
export const LAND = 0, CLIFF = 1, DEEP = 2, FORD = 3, VOID = 4
export const FOOT = 0, HEAVY = 1, SLED = 2
export const MOVES = { foot: FOOT, heavy: HEAVY, sled: SLED }
// ice this thick (0 to 100) carries each kind of mover
export const CARRY = [28, 55, 28]
const BREACH = 34 // walking through an enemy wall is worth this many open cells of detour
const DX = [1, 1, 0, -1, -1, -1, 0, 1], DZ = [0, 1, 1, 1, 0, -1, -1, -1]
export const DIRS = [DX, DZ]
const NONE = 255, GOAL = 8

export class Grid {
  // m: the finished map. s: the saved world state, which owns every grid that changes.
  constructor(m, s) {
    this.m = m; this.s = s; this.W = m.W; this.H = m.H; this.N = m.W * m.H
    this.occ = new Int32Array(this.N) // building id on each cell
    this.bridge = new Int16Array(this.N) // bridge index + 1
    this.gate = new Uint8Array(this.N) // 1 where a finished gate stands
    this.costs = new Map()
    this.fields = new Map()
    this.ver = 1; this.dirty = false; this.budget = 0
    this.heap = null
    this.iceK = Float32Array.from({ length: this.N }, (_, i) => m.iceK?.[i] ?? 1)
    this.heat = new Uint8Array(this.N)
    this.shoreMap()
  }
  cell(x, z) { return clamp(Math.floor(z / CS), 0, this.H - 1) * this.W + clamp(Math.floor(x / CS), 0, this.W - 1) }
  cx(i) { return ((i % this.W) + 0.5) * CS }
  cz(i) { return (Math.floor(i / this.W) + 0.5) * CS }
  inside(x, z) { return x >= CS && z >= CS && x < (this.W - 1) * CS && z < (this.H - 1) * CS }
  // Height of the ground (or water bed) at a point, between the four corners of its cell.
  height(x, z) {
    const W1 = this.W + 1, gx = clamp(x / CS, 0, this.W - 0.001), gz = clamp(z / CS, 0, this.H - 0.001), i = Math.floor(gx), k = Math.floor(gz), fx = gx - i, fz = gz - k, h = this.m.vh, a = k * W1 + i
    return (h[a] * (1 - fx) + h[a + 1] * fx) * (1 - fz) + (h[a + W1] * (1 - fx) + h[a + W1 + 1] * fx) * fz
  }
  level(i) { return this.m.lvl[i] }
  water(i) { return this.m.kind[i] === DEEP && !this.bridgeAt(i) }
  bridgeAt(i) { const b = this.bridge[i]; return b > 0 && this.s.bridges[b - 1].hp > 0 }

  // Where a floundering swimmer should head: one step towards the nearest land, for every water cell.
  shoreMap() {
    const { N, W, H, m } = this, out = (this.shore = new Uint8Array(N).fill(NONE)), q = []
    for (let i = 0; i < N; i++) if (m.kind[i] !== DEEP && m.kind[i] !== CLIFF && m.kind[i] !== VOID) { out[i] = GOAL; q.push(i) }
    for (let h = 0; h < q.length; h++) {
      const i = q[h], x = i % W, z = (i - x) / W
      for (let d = 0; d < 8; d++) { const nx = x + DX[d], nz = z + DZ[d]; if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue; const j = nz * W + nx; if (out[j] === NONE && m.kind[j] === DEEP) { out[j] = (d + 4) % 8; q.push(j) } }
    }
  }

  // ---------------------------------------------------------------- walking costs
  // 0 is blocked, anything else is the cost of crossing the cell (2 is open ground).
  cost(cls, ally) {
    const key = cls * 8 + ally
    let c = this.costs.get(key)
    if (c?.ver === this.ver) return c.a
    if (!c) this.costs.set(key, (c = { a: new Uint8Array(this.N), ver: 0 }))
    c.ver = this.ver
    const a = c.a, { N, W, m, s, occ, bridge } = this, { kind } = m, { tree, ice, rubble } = s.g, carry = CARRY[cls]
    for (let i = 0; i < N; i++) {
      const k = kind[i]; let v = 2
      if (k === CLIFF || k === VOID) { a[i] = 0; continue }
      if (k === DEEP) v = bridge[i] && s.bridges[bridge[i] - 1].hp > 0 ? 2 : ice[i] >= carry ? 3 : 0
      else if (k === FORD) v = ice[i] >= 40 ? 2 : cls === SLED ? 5 : 4
      if (v && tree[i]) v = cls === HEAVY ? 0 : cls === SLED ? 5 : 3
      if (v && rubble[i]) v = cls === HEAVY ? 9 : 7
      a[i] = v
    }
    for (const b of s.blds) {
      if (b.dead || b.trap || b.ghost) continue
      const own = s.teams[b.team].ally === ally
      for (const i of b.cells) { if (occ[i] !== b.id) continue; a[i] = own ? (b.mod === 'gate' && b.done ? 2 : 0) : BREACH }
    }
    // keep a little away from walls and cliffs, so armies do not scrape along them
    for (let i = W; i < N - W; i++) if (a[i] && a[i] < 9 && (!a[i - 1] || !a[i + 1] || !a[i - W] || !a[i + W])) a[i] += cls === HEAVY ? 3 : 1
    for (let x = 0; x < W; x++) a[x] = a[N - 1 - x] = 0 // the rim is always closed; flood relies on it
    for (let i = 0; i < N; i += W) a[i] = a[i + W - 1] = 0
    return a
  }
  // Can this kind of mover stand here right now? Enemy buildings count as blocked.
  open(i, cls, ally) { const o = this.occ[i]; if (o && !(this.gate[i] && this.s.teams[this.team(o)].ally === ally)) return false; return this.cost(cls, ally)[i] > 0 }
  team(id) { return this.w.ent(id)?.team ?? 0 }
  // Is the straight line free of anything that would stop or slow this mover?
  clear(x0, z0, x1, z1, cls, ally) {
    const c = this.cost(cls, ally), dx = x1 - x0, dz = z1 - z0, n = Math.ceil(Math.sqrt(dx * dx + dz * dz) / 1.1)
    for (let k = 1; k <= n; k++) { const i = this.cell(x0 + (dx * k) / n, z0 + (dz * k) / n); if (!c[i] || c[i] >= 7) return false }
    return true
  }
  // The nearest cell this mover may stand on, searched in growing rings.
  nearest(i, cls, ally, max = 14) {
    const c = this.cost(cls, ally), ok = (j) => c[j] > 0 && !this.occ[j]
    if (ok(i)) return i
    const x = i % this.W, z = (i - x) / this.W
    for (let r = 1; r <= max; r++) {
      let best = -1, bd = 1e9
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue
        const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= this.W || nz >= this.H) continue
        const j = nz * this.W + nx, d = dx * dx + dz * dz; if (d < bd && ok(j)) { bd = d; best = j }
      }
      if (best >= 0) return best
    }
    return -1
  }

  // Which parts of the map hang together for this mover: cells with the same number can reach each other.
  zones(cls, ally) {
    const key = cls * 8 + ally, c = this.cost(cls, ally), { W, N } = this; this.zone ??= new Map(); let z = this.zone.get(key)
    if (z?.ver === this.ver) return z.a
    if (!z) this.zone.set(key, (z = { a: new Uint16Array(N), ver: 0, bank: new Map() })); z.ver = this.ver; z.a.fill(0); z.bank.clear()
    const a = z.a, q = (this.zq ??= new Int32Array(N)); let n = 0
    for (let i = 0; i < N; i++) {
      if (!c[i] || a[i]) continue; let h = 0, t = 0; a[i] = ++n; q[t++] = i
      while (h < t) { const j = q[h++]; for (let k = 0; k < 8; k++) { const o = j + DZ[k] * W + DX[k]; if (!c[o] || a[o] || (k & 1 && (!c[j + DX[k]] || !c[j + DZ[k] * W]))) continue; a[o] = n; q[t++] = o } }
    }
    return a
  }
  // The cell nearest to i that can be reached from zone n: the river bank, when the far side is out of reach.
  bank(i, n, cls, ally) {
    const a = this.zones(cls, ally), m = this.zone.get(cls * 8 + ally).bank, key = i * 512 + n; if (a[i] === n) return i
    if (m.has(key)) return m.get(key)
    const x = i % this.W, z = (i - x) / this.W; let best = -1, bd = 1e9
    for (let j = 0; j < this.N; j++) if (a[j] === n && !this.occ[j]) { const jx = j % this.W, d = (jx - x) * (jx - x) + ((j - jx) / this.W - z) * ((j - jx) / this.W - z); if (d < bd) { bd = d; best = j } }
    m.set(key, best); return best
  }

  // ---------------------------------------------------------------- flow fields
  // For one goal, the way there from everywhere: each cell names the neighbour to step to. Shared by everyone heading
  // there. Only a few are worked out per tick (a count, never a time limit), so every machine does the same work.
  field(key, seeds, cls, ally) {
    const k = `${key}:${cls}:${ally}`, tick = this.s.tick
    let f = this.fields.get(k)
    if (f) { f.used = tick; if (f.ver === this.ver || this.budget <= 0) return f.dir }
    else if (this.budget <= 0) return null
    this.budget--
    if (!f) {
      if (this.fields.size >= 72) { let old = null; for (const [n, x] of this.fields) if (!old || x.used < old[1].used) old = [n, x]; this.fields.delete(old[0]); f = { dir: old[1].dir, ver: 0, used: tick } } else f = { dir: new Uint8Array(this.N), ver: 0, used: tick }
      this.fields.set(k, f)
    }
    f.ver = this.ver
    this.flood(f.dir, seeds, this.cost(cls, ally))
    return f.dir
  }
  // Dijkstra with buckets, spreading out from the goal.
  flood(dir, seeds, c) {
    const { W, N } = this
    this.heap ??= { dist: new Int32Array(N), head: new Int32Array(512), cell: new Int32Array(N * 5), next: new Int32Array(N * 5), off: DX.map((x, k) => DZ[k] * W + x), ox: DX.map((x) => x), oz: DZ.map((z) => z * W) }
    const { dist, head, cell, next, off, ox, oz } = this.heap, most = cell.length; let free = 0, left = 0
    dist.fill(0x3fffffff); head.fill(-1); dir.fill(NONE)
    for (const i of seeds) { dist[i] = 0; dir[i] = GOAL; cell[free] = i; next[free] = head[0]; head[0] = free++; left++ }
    // the outermost cells always cost 0 (see cost), so no neighbour ever lies off the map
    for (let d = 0; left > 0; d++) {
      const b = d & 511
      while (head[b] >= 0) {
        const n = head[b], i = cell[n]; head[b] = next[n]; left--
        if (dist[i] !== d) continue
        for (let k = 0; k < 8; k++) {
          const j = i + off[k], v = c[j]; if (!v) continue
          const nd = d + v * (k & 1 ? 7 : 5); if (nd >= dist[j] || free >= most) continue
          if (k & 1 && (!c[i + ox[k]] || !c[i + oz[k]])) continue // no squeezing through corners
          dist[j] = nd; dir[j] = (k + 4) & 7; const q = nd & 511; cell[free] = j; next[free] = head[q]; head[q] = free++; left++
        }
      }
    }
  }
  // Follow a field a few cells on, and aim there: rounds off the staircase of eight directions.
  follow(dir, x, z, cls, ally) {
    let i = this.cell(x, z), d = dir[i]
    if (d === NONE) return null
    let tx = this.cx(i), tz = this.cz(i)
    for (let n = 0; n < 5 && d !== GOAL && d !== NONE; n++) {
      i += DZ[d] * this.W + DX[d]
      const nx = this.cx(i), nz = this.cz(i)
      if (n > 0 && !this.clear(x, z, nx, nz, cls, ally)) break
      tx = nx; tz = nz; d = dir[i]
    }
    return [tx, tz]
  }
}

// ---------------------------------------------------------------- sight
// Every offset within reach, nearest first, each naming the offset one step closer to the eye.
const MAXR = 26, fans = new Map()
export function fan(r) {
  r = Math.min(MAXR, Math.max(1, Math.round(r)))
  if (fans.has(r)) return fans.get(r)
  const list = []
  for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) if (x * x + z * z <= r * r + r) list.push([x, z, x * x + z * z])
  list.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0])
  const at = new Map(list.map((o, i) => [o[1] * 100 + o[0], i])), n = list.length, dx = new Int8Array(n), dz = new Int8Array(n), up = new Int16Array(n)
  list.forEach(([x, z], i) => {
    dx[i] = x; dz[i] = z; const m = Math.max(Math.abs(x), Math.abs(z)) || 1
    up[i] = i ? at.get(Math.round(z - z / m) * 100 + Math.round(x - x / m)) ?? 0 : 0
  })
  const f = { n, dx, dz, up }; fans.set(r, f)
  return f
}
const clearness = new Float32Array(4000)
// Mark what an eye at cell i sees. Trees and smoke use sight up; ground above the eye ends it.
export function look(g, bits, seen, bit, i, r, high = 0) {
  const { W, H } = g, f = fan(r), x0 = i % W, z0 = (i - x0) / W, { tree, smoke } = g.s.g, lvl = g.m.lvl, eye = lvl[i] + high
  clearness[0] = 2.6; bits[i] |= bit; seen[i] |= bit
  for (let n = 1; n < f.n; n++) {
    const c = clearness[f.up[n]]; if (c <= 0) { clearness[n] = 0; continue }
    const x = x0 + f.dx[n], z = z0 + f.dz[n]; if (x < 0 || z < 0 || x >= W || z >= H) { clearness[n] = 0; continue }
    const j = z * W + x
    bits[j] |= bit; seen[j] |= bit
    clearness[n] = lvl[j] > eye ? 0 : c - (tree[j] ? 1 : 0) - (smoke[j] > 40 ? 1.5 : 0)
  }
}
