// One track, as the simulation and the renderer both see it. Pure data and maths: no graphics in here.
// Road space: s = metres along the centre line, d = metres to the left of it.
import { clamp, lerp, mod, smooth } from '../sim/noise.js'

export const SURFACE = { asphalt: 0, kerb: 1, grass: 2, dirt: 3, gravel: 4, paved: 5 }
const TYPES = { Float32Array, Uint8Array, Uint16Array }
const KERB_W = 1.15, KERB_H = 0.055

export function unpack(head, buffer) {
  const out = {}
  for (const [k, a] of Object.entries(head.arrays)) out[k] = new TYPES[a.type](buffer, a.at, a.length)
  return out
}

export class Track {
  constructor(head, buffer) {
    Object.assign(this, head)
    this.a = unpack(head, buffer)
    this.n = head.length
    this.cell = 32
    this.map = new Map()
    const L = this.a.line
    for (let i = 0; i < this.n; i += 2) {
      const k = this.key(Math.floor(L[i * 4] / this.cell), Math.floor(L[i * 4 + 1] / this.cell))
      if (this.map.has(k)) this.map.get(k).push(i); else this.map.set(k, [i])
    }
    this.q = { s: 0, d: 0, i: 0, t: 0 }
    this.deck = new Uint8Array(this.n); for (const b of this.bridges ?? []) this.deck.fill(1, Math.max(0, b.s0), b.s1 + 1)
  }
  key(i, j) { return (i + 4096) * 8192 + j + 4096 }
  // where the clock starts and stops on an open road; the rest is room to brake
  get finish() { return this.n - 420 }
  wrap(s) { return this.loop ? mod(s, this.n) : clamp(s, 0, this.n - 1.001) }
  next(i) { return i + 1 < this.n ? i + 1 : this.loop ? 0 : i }

  // Road coordinates of a point. A `hint` from last time makes it nearly free; without one the whole map is searched.
  locate(x, z, hint = -1, out = this.q) {
    const L = this.a.line, n = this.n
    let i = hint >= 0 ? Math.floor(hint) % n : -1
    if (i >= 0) { // walk downhill to the closest node
      const D = (k) => { const a = L[k * 4] - x, b = L[k * 4 + 1] - z; return a * a + b * b }
      let best = D(i)
      for (let step = 16; step >= 1; step >>= 2) for (let m = 0; m < 40; m++) {
        const f = this.loop ? mod(i + step, n) : Math.min(n - 1, i + step), b = this.loop ? mod(i - step, n) : Math.max(0, i - step), df = D(f), db = D(b)
        if (df < best && df <= db) { i = f; best = df } else if (db < best) { i = b; best = db } else break
      }
      if (best > 1600) i = -1
    }
    if (i < 0) {
      const I = Math.floor(x / this.cell), J = Math.floor(z / this.cell)
      let bd = Infinity
      for (let R = 1; R <= 40 && i < 0; R = R === 1 ? 3 : R * 2) for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) for (const k of this.map.get(this.key(I + a, J + b)) ?? []) {
        const dx = L[k * 4] - x, dz = L[k * 4 + 1] - z, q = dx * dx + dz * dz
        if (q < bd) { bd = q; i = k }
      }
      if (i < 0) i = 0
    }
    let t = 0, d = 0
    for (let k = 0; k < 4; k++) {
      const j = this.next(i), a = i * 4, b = j * 4
      const nx = lerp(L[a + 2], L[b + 2], t), nz = lerp(L[a + 3], L[b + 3], t), dx = x - lerp(L[a], L[b], t), dz = z - lerp(L[a + 1], L[b + 1], t)
      d = dx * nx + dz * nz
      const along = dx * -nz + dz * nx, bend = (L[b + 2] - L[a + 2]) * -nz + (L[b + 3] - L[a + 3]) * nx
      t += along / Math.max(0.2, 1 + d * bend)
      if (t < 0 || t >= 1) {
        const m = Math.floor(t)
        if (!this.loop && (i + m < 0 || i + m >= n - 1)) { i = clamp(i + m, 0, n - 2); t = clamp(t - m); break }
        i = this.loop ? mod(i + m, n) : i + m; t -= m
      }
    }
    out.s = i + t; if (out.s >= n) out.s = this.loop ? 0 : n - 1.001 // rounding can land exactly on the seam
    out.d = d; out.i = i; out.t = t
    return out
  }

  // world point of (s, d); `up` lifts it off the road
  point(s, d, out = [0, 0, 0], up = 0) {
    const L = this.a.line, w = this.wrap(s), i = Math.floor(w), t = w - i, a = i * 4, b = this.next(i) * 4
    const nx = lerp(L[a + 2], L[b + 2], t), nz = lerp(L[a + 3], L[b + 3], t)
    out[0] = lerp(L[a], L[b], t) + nx * d; out[2] = lerp(L[a + 1], L[b + 1], t) + nz * d
    out[1] = Math.abs(d) < this.reach(w, d) ? this.roadHeight(w, d) + up : this.height(out[0], out[2], w) + up
    return out
  }
  // unit left normal and forward tangent at s
  frame(s, out = { nx: 0, nz: 0, tx: 0, tz: 0 }) {
    const L = this.a.line, w = this.wrap(s), i = Math.floor(w), t = w - i, a = i * 4, b = this.next(i) * 4, nx = lerp(L[a + 2], L[b + 2], t), nz = lerp(L[a + 3], L[b + 3], t), l = Math.hypot(nx, nz)
    out.nx = nx / l; out.nz = nz / l; out.tx = -out.nz; out.tz = out.nx
    return out
  }
  half(s, side) { const w = this.wrap(s), i = Math.floor(w), t = w - i, k = side > 0 ? 0 : 1; return lerp(this.a.width[i * 2 + k], this.a.width[this.next(i) * 2 + k], t) }
  // how far the surveyed strip reaches sideways: to the parapet on a bridge, 14 m elsewhere
  reach(s, side) { return this.deck[Math.floor(s)] ? this.half(s, side) + 0.7 : this.roadReach }
  hasKerb(s, side) { return this.a.kerbs[Math.floor(this.wrap(s)) * 2 + (side > 0 ? 0 : 1)] }

  // scanned surface, plus the painted kerbs that are too fine for the scanner to see
  roadHeight(s, d) {
    const R = this.a.road, W = this.roadCols, i = Math.floor(s), t = s - i, u = clamp((d + this.roadReach) / this.roadStep, 0, W - 1.001), c = Math.floor(u), f = u - c, a = i * W + c, b = this.next(i) * W + c
    return (R[a] * (1 - f) + R[a + 1] * f) * (1 - t) + (R[b] * (1 - f) + R[b + 1] * f) * t + this.kerbHeight(s, d)
  }
  kerbHeight(s, d) {
    const side = d > 0 ? 1 : -1, e = Math.abs(d) - this.half(s, side)
    if (e <= 0 || e >= KERB_W + 0.25 || !this.hasKerb(s, side)) return 0
    const p = e < KERB_W ? smooth(0, KERB_W * 0.8, e) : 1 - (e - KERB_W) / 0.25
    return KERB_H * p * (0.86 + 0.14 * Math.sin(s * 12.566)) // shallow ribs, half a metre apart
  }
  landHeight(x, z) {
    const m = this.land, u = (x - m.x0) / m.res - 0.5, v = (z - m.z0) / m.res - 0.5
    if (u < 0 || v < 0 || u >= m.w - 1 || v >= m.h - 1) return this.farHeight(x, z)
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, H = this.a.land, k = i + j * m.w
    return m.base + m.scale * ((H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + m.w] * (1 - a) + H[k + m.w + 1] * a) * b)
  }
  farHeight(x, z) {
    const m = this.far
    if (!m) return 0
    const u = clamp((x - m.x0) / m.res - 0.5, 0, m.w - 1.001), v = clamp((z - m.z0) / m.res - 0.5, 0, m.h - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, H = this.a.far, k = i + j * m.w
    return m.base + m.scale * ((H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + m.w] * (1 - a) + H[k + m.w + 1] * a) * b)
  }
  height(x, z, hint = -1) {
    const q = this.locate(x, z, hint)
    return Math.abs(q.d) < this.reach(q.s, q.d) - 0.05 && Math.hypot(...this.miss(q, x, z)) < 1.5 ? this.roadHeight(q.s, q.d) : this.landHeight(x, z)
  }
  // leftover distance after locating: large only past the ends of an open road
  miss(q, x, z) { const L = this.a.line, a = q.i * 4, b = this.next(q.i) * 4; return [lerp(L[a], L[b], q.t) + lerp(L[a + 2], L[b + 2], q.t) * q.d - x, lerp(L[a + 1], L[b + 1], q.t) + lerp(L[a + 3], L[b + 3], q.t) * q.d - z] }

  // What a tyre feels at a point: height, normal, surface and road coordinates. Written into `o` to avoid garbage.
  contact(x, z, hint, o) {
    const q = this.locate(x, z, hint), s = q.s, d = q.d
    o.s = s; o.d = d
    if (Math.abs(d) < this.reach(s, d) - 0.05) {
      const e = 0.12, y = this.roadHeight(s, d), ds = (this.roadHeight(this.wrap(s + e), d) - this.roadHeight(this.wrap(s - e), d)) / (2 * e), dd = (this.roadHeight(s, d + e) - this.roadHeight(s, d - e)) / (2 * e), f = this.frame(s, (this.fr ??= {}))
      // slope along the road and across it, turned back into world axes
      const gx = f.tx * ds + f.nx * dd, gz = f.tz * ds + f.nz * dd, l = 1 / Math.hypot(gx, 1, gz)
      o.y = y; o.nx = -gx * l; o.ny = l; o.nz = -gz * l
      const side = d > 0 ? 1 : -1, out = Math.abs(d) - this.half(s, side)
      o.surface = out < 0 ? SURFACE.asphalt : out < KERB_W + 0.2 && this.hasKerb(s, side) ? SURFACE.kerb : this.verge(s, d)
    } else {
      const e = 0.5, y = this.landHeight(x, z), gx = (this.landHeight(x + e, z) - this.landHeight(x - e, z)) / (2 * e), gz = (this.landHeight(x, z + e) - this.landHeight(x, z - e)) / (2 * e), l = 1 / Math.hypot(gx, 1, gz)
      o.y = y; o.nx = -gx * l; o.ny = l; o.nz = -gz * l; o.surface = this.verge(s, d)
    }
    return o
  }
  // dark in the lidar means tarmac run-off, bright means dirt or dry grass
  verge(s, d) {
    if (Math.abs(d) > 19.9) return SURFACE.grass
    const v = this.a.verge[Math.floor(s) * this.vergeCols + clamp(Math.floor((d + 20) * 2), 0, this.vergeCols - 1)]
    return v < 60 ? SURFACE.paved : v < 175 ? SURFACE.dirt : SURFACE.grass
  }
  raceOffset(s) { const w = this.wrap(s), i = Math.floor(w); return lerp(this.a.race[i * 2], this.a.race[this.next(i) * 2], w - i) }
  raceBend(s) { const w = this.wrap(s), i = Math.floor(w); return lerp(this.a.race[i * 2 + 1], this.a.race[this.next(i) * 2 + 1], w - i) }
}

export async function loadTrack(id, base = `${import.meta.env?.BASE_URL ?? '/'}assets/`) {
  const [h, b] = await Promise.all([fetch(`${base}${id}.json`).then((r) => r.json()), fetch(`${base}${id}.bin`).then((r) => r.arrayBuffer())])
  return new Track(h, b)
}
