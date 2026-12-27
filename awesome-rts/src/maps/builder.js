// Draws a map from shapes. Everything is in cells. With sym 'turn' whatever is drawn is drawn again half a turn away,
// so both sides get exactly the same ground.
import { CLIFF, DEEP, FORD, LAND, LEVEL, VOID } from '../sim/grid.js'
import { clamp, fbm, hash2, len, noise } from '../sim/num.js'

export const circle = (x, z, r, rough = 0, seed = 1) => (px, pz) => len(px - x, pz - z) < r + (rough ? (fbm(px / 7, pz / 7, seed) - 0.5) * 2 * rough : 0)
export const box = (x0, z0, x1, z1, rough = 0, seed = 1) => (px, pz) => { const o = rough ? (fbm(px / 6, pz / 6, seed) - 0.5) * 2 * rough : 0; return px > x0 - o && px < x1 + o && pz > z0 - o && pz < z1 + o }
const segDist = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = clamp(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); return len(px - ax - dx * t, pz - az - dz * t) }
export const band = (pts, w, rough = 0, seed = 1) => (px, pz) => {
  let d = 1e9; for (let i = 1; i < pts.length; i++) d = Math.min(d, segDist(px, pz, ...pts[i - 1], ...pts[i]))
  return d < w / 2 + (rough ? (noise(px / 6, pz / 6, seed) - 0.5) * 2 * rough : 0)
}
export const any = (...f) => (x, z) => f.some((g) => g(x, z))
export const not = (f) => (x, z) => !f(x, z)
export const both = (f, g) => (x, z) => f(x, z) && g(x, z)

export class Builder {
  constructor({ id, name, W, H = W, seed = 1, sym = 'turn', edge = 3, desc = '', players = 2, climate = 'normal' }) {
    Object.assign(this, { id, name, W, H, seed, sym, edge, desc, players, climate })
    const V = (W + 1) * (H + 1), N = W * H
    this.vl = new Float32Array(V); this.ramps = new Uint8Array(N); this.wet = new Uint8Array(N); this.tree = new Uint8Array(N); this.grass = new Uint8Array(N); this.keep = new Uint8Array(N)
    this.starts = []; this.nodes = []; this.vents = []; this.towns = []; this.bridges = []; this.slabs = []; this.plots = []
  }
  flip(x, z) { return this.sym === 'turn' ? [this.W - x, this.H - z] : this.sym === 'mirror' ? [this.W - x, z] : null }
  test(f, x, z) { if (f(x, z)) return true; const m = this.flip(x, z); return m ? f(...m) : false }
  each(x, z, fn, once) { fn(x, z, 0); const m = this.flip(x, z); if (m && !once && (m[0] !== x || m[1] !== z)) fn(...m, 1) }
  raise(level, f) { const W1 = this.W + 1; for (let z = 0; z <= this.H; z++) for (let x = 0; x <= this.W; x++) if (this.test(f, x, z)) this.vl[z * W1 + x] = level; return this }
  // a slope from low ground (first point) to high ground (second), w cells wide
  ramp(a, b, w, lo, hi) {
    this.each(...a, (ax, az, m) => {
      const [bx, bz] = m ? this.flip(...b) : b, dx = bx - ax, dz = bz - az, L = len(dx, dz), W1 = this.W + 1
      for (let z = 0; z <= this.H; z++) for (let x = 0; x <= this.W; x++) { const t = ((x - ax) * dx + (z - az) * dz) / (L * L), p = Math.abs((x - ax) * dz - (z - az) * dx) / L; if (t >= -0.01 && t <= 1.01 && p <= w / 2 + 0.01) this.vl[z * W1 + x] = lo + (hi - lo) * clamp(t, 0, 1) }
      for (let z = 0; z < this.H; z++) for (let x = 0; x < this.W; x++) { const cx = x + 0.5, cz = z + 0.5, t = ((cx - ax) * dx + (cz - az) * dz) / (L * L), p = Math.abs((cx - ax) * dz - (cz - az) * dx) / L; if (t >= -0.15 && t <= 1.15 && p <= w / 2) { this.ramps[z * this.W + x] = 1; this.tree[z * this.W + x] = 0 } }
    })
    return this
  }
  water(f, kind = DEEP) { for (let z = 0; z < this.H; z++) for (let x = 0; x < this.W; x++) if (this.test(f, x + 0.5, z + 0.5)) this.wet[z * this.W + x] = kind; return this }
  ford(f) { for (let i = 0, z = 0; z < this.H; z++) for (let x = 0; x < this.W; x++, i++) if (this.wet[i] === DEEP && this.test(f, x + 0.5, z + 0.5)) this.wet[i] = FORD; return this }
  forest(f, amount = 0.85) { for (let i = 0, z = 0; z < this.H; z++) for (let x = 0; x < this.W; x++, i++) if (this.test(f, x + 0.5, z + 0.5) && this.even(x, z, 5) < amount) this.tree[i] = 100; return this }
  pasture(f, amount = 100) { for (let i = 0, z = 0; z < this.H; z++) for (let x = 0; x < this.W; x++, i++) if (this.test(f, x + 0.5, z + 0.5)) this.grass[i] = Math.max(this.grass[i], Math.round(amount * (0.7 + 0.3 * this.even(x, z, 9)))); return this }
  // the same random number for a cell and its twin on the other side
  even(x, z, k) { const m = this.flip(x + 0.5, z + 0.5), a = hash2(x, z, this.seed + k); return m ? Math.min(a, hash2(Math.floor(m[0]), Math.floor(m[1]), this.seed + k)) * 1.3 : a }
  clearing(x, z, r) { this.each(x, z, (cx, cz) => { for (let k = Math.floor(cz - r); k <= cz + r; k++) for (let i = Math.floor(cx - r); i <= cx + r; i++) if (i >= 0 && k >= 0 && i < this.W && k < this.H && len(i + 0.5 - cx, k + 0.5 - cz) < r) { this.tree[k * this.W + i] = 0; this.keep[k * this.W + i] = 1 } }); return this }
  start(x, z, o = {}) { this.each(x, z, (a, b, m) => this.starts.push({ x: a * 2, z: b * 2, side: (o.side ?? 0) ^ m, hd: 0 })); return this.clearing(x, z, o.r ?? 13) }
  node(k, x, z, amt = 2400) { this.each(x, z, (a, b) => this.nodes.push({ k, x: a * 2, z: b * 2, amt })); return this.clearing(x, z, 3.5) }
  vent(x, z, once) { this.each(x, z, (a, b) => this.vents.push({ x: a * 2, z: b * 2 }), once); return this.clearing(x, z, 4.5) }
  town(x, z, once) { this.each(x, z, (a, b) => this.towns.push({ x: a * 2, z: b * 2 }), once); return this.clearing(x, z, 5) }
  bridge(a, b, w = 4, once) { this.each(...a, (x, z, m) => { const e = m ? this.flip(...b) : b; this.bridges.push({ ax: x, az: z, bx: e[0], bz: e[1], w }) }, once); return this }
  // a loaded snow slope: a blast near (x, z) sends it down along (dx, dz)
  slab(x, z, dx, dz, L = 22, w = 12, once) { const n = len(dx, dz); this.each(x, z, (a, b, m) => this.slabs.push({ x: a * 2, z: b * 2, dx: (m ? -dx : dx) / n, dz: (m && this.sym === 'turn' ? -dz : dz) / n, len: L * 2, wid: w * 2 }), once); return this }

  done() {
    const { W, H, vl, wet } = this, W1 = W + 1, N = W * H, kind = new Uint8Array(N), lvl = new Uint8Array(N), vh = new Float32Array(W1 * (H + 1)), iceK = new Float32Array(N)
    for (let i = 0; i < vh.length; i++) vh[i] = Math.fround(vl[i] * LEVEL)
    for (let i = 0, z = 0; z < H; z++) for (let x = 0; x < W; x++, i++) {
      const a = z * W1 + x, q = [vl[a], vl[a + 1], vl[a + W1], vl[a + W1 + 1]], hi = Math.max(...q), lo = Math.min(...q)
      kind[i] = hi - lo > 0.3 && !this.ramps[i] ? CLIFF : LAND
      lvl[i] = kind[i] === CLIFF ? Math.ceil(hi - 0.01) : Math.round((hi + lo) / 2 + 0.001)
      if (wet[i] && hi < 0.01) kind[i] = wet[i]
      const e = Math.min(x, z, W - 1 - x, H - 1 - z); if (e < this.edge) { kind[i] = VOID; lvl[i] = 3 }
      if (kind[i] !== LAND) { this.tree[i] = 0; this.grass[i] = 0 } else if (this.tree[i]) this.grass[i] = 0
    }
    const wetAt = (x, z, k) => x >= 0 && z >= 0 && x < W && z < H && kind[z * W + x] === k
    for (let z = 0; z <= H; z++) for (let x = 0; x <= W; x++) {
      const i = z * W1 + x, near = (k) => wetAt(x, z, k) + wetAt(x - 1, z, k) + wetAt(x, z - 1, k) + wetAt(x - 1, z - 1, k), d = near(DEEP), f = near(FORD)
      if (d) vh[i] = d === 4 ? -2.6 : -1.5; else if (f) vh[i] = -1; else if (vl[i] >= 0) vh[i] += Math.fround((fbm(x / 9, z / 9, this.seed + 3) - 0.5) * 0.7)
      const e = Math.min(x, z, W - x, H - z); if (e <= this.edge) vh[i] = Math.fround(Math.max(vh[i], 0) + (this.edge - e + 0.4) * 3.4 + hash2(x, z, 3) * 2.4)
    }
    // rivers freeze from the banks inwards, faster in still corners
    const dist = new Int16Array(N).fill(99), q = []
    for (let i = 0; i < N; i++) if (kind[i] !== DEEP) { dist[i] = 0; q.push(i) }
    for (let h = 0; h < q.length; h++) { const i = q[h], x = i % W; for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < N && dist[j] === 99) { dist[j] = dist[i] + 1; q.push(j) } }
    for (let i = 0; i < N; i++) iceK[i] = Math.fround(clamp(1.35 - dist[i] * 0.09, 0.55, 1.3) * (0.85 + 0.3 * hash2(i % W, Math.floor(i / W), 21)))
    const bridges = this.bridges.map((b) => {
      const cells = [], L = len(b.bx - b.ax, b.bz - b.az)
      for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) { const i = z * W + x; if ((kind[i] === DEEP || kind[i] === FORD) && segDist(x + 0.5, z + 0.5, b.ax, b.az, b.bx, b.bz) < b.w / 2) { cells.push(i); kind[i] = DEEP } }
      return { x: b.ax + b.bx, z: b.az + b.bz, dx: (b.bx - b.ax) / L, dz: (b.bz - b.az) / L, len: L * 2, w: b.w * 2, cells }
    })
    const at = (s) => { const c = [W, H]; return { ...s, hd: 0, cx: c[0], cz: c[1] } }
    return { id: this.id, name: this.name, desc: this.desc, players: this.players, climate: this.climate, seed: this.seed, W, H, vh, lvl, kind, tree: this.tree, grass: this.grass, iceK, starts: this.starts.map(at), nodes: this.nodes, vents: this.vents, towns: this.towns, bridges, slabs: this.slabs }
  }
}
