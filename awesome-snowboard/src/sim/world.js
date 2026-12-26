// The shared mountain: terrain, solids, rails, weather, tracks and riders, advanced in fixed steps.
import { clamp, lerp, rng, smooth } from './noise.js'
import { Terrain } from './terrain.js'
import { Tracks } from './tracks.js'
import { DT, Rider } from './rider.js'
import { BUILDINGS, buildFeatures, buildRails } from '../world/features.js'
import { scoreAir, scoreRail } from './tricks.js'
import { BOARD } from './board.js'
import { Lifts } from './lifts.js'
import { barriers, huts, lampPosts } from '../world/layout.js'

class Rails {
  constructor(list) { this.list = list; this.box = list.map((r) => r.pts.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[2]), Math.max(b[2], p[0]), Math.max(b[3], p[2])], [1e9, 1e9, -1e9, -1e9])) }
  at(r, s) { let i = 1; while (i < r.len.length - 1 && s > r.len[i]) i++; const a = r.pts[i - 1], b = r.pts[i], L = r.len[i] - r.len[i - 1], t = clamp((s - r.len[i - 1]) / L); return { p: [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], tan: [(b[0] - a[0]) / L, (b[1] - a[1]) / L, (b[2] - a[2]) / L] } }
  near(x, y, z, v) {
    for (let q = 0; q < this.list.length; q++) {
      const B = this.box[q]; if (x < B[0] - 0.6 || x > B[2] + 0.6 || z < B[1] - 0.6 || z > B[3] + 0.6) continue; const r = this.list[q], reach = 0.24 + r.w / 2
      for (let i = 1; i < r.pts.length; i++) {
        const a = r.pts[i - 1], b = r.pts[i], dx = b[0] - a[0], dz = b[2] - a[2], l2 = dx * dx + dz * dz, t = ((x - a[0]) * dx + (z - a[2]) * dz) / l2; if (t < -0.02 || t > 1.02) continue
        const ox = x - a[0] - dx * t, oz = z - a[2] - dz * t, d = Math.hypot(ox, oz), top = lerp(a[1], b[1], t), gap = y - top; if (d > reach || gap > 0.1 || gap < -0.32) continue
        const L = r.len[i] - r.len[i - 1], tan = [dx / L, (b[1] - a[1]) / L, dz / L], along = v[0] * tan[0] + v[1] * tan[1] + v[2] * tan[2]; if (v[1] - along * tan[1] > 0.9) continue
        return { rail: r, s: r.len[i - 1] + clamp(t) * L, tan, off: (-tan[2] * ox + tan[0] * oz) }
      }
    }
    return null
  }
}

export class World {
  constructor(data, o = {}) {
    const base = new Terrain(data, null); this.head = data.head; this.features = buildFeatures(data.head, (x, z) => base.base(x, z)); this.terrain = new Terrain(data, this.features); this.rails = new Rails(buildRails(data.head, this.terrain)); this.tracks = new Tracks(o.trackCap)
    this.env = { wind: [2, 0, 1], warm: 0.1, fresh: 0, storm: 0 }; this.time = 0; this.riders = []; this.acc = 0; this.hazards = null; this.score = scoreAir; this.scoreRail = scoreRail; this.poles = []; this.offset = 0; this.until = Infinity; this.lifts = new Lifts(this); for (const l of this.lifts.list) for (const t of l.tw) if (t.mast) this.poles.push({ x: l.from[0] + l.d[0] * t.a, z: l.from[1] + l.d[1] * t.a, r: 0.45, top: t.y })
    this.lamps = lampPosts(data.head, this.lifts.list, this.terrain); this.barriers = barriers(data.head, this.terrain); for (const b of this.barriers) for (const [x, z] of b.pts) this.poles.push({ x, z, r: b.kind === 'fence' ? 0.9 : 0.5, top: this.terrain.height(x, z) + 1.5, kind: 'fence' }); this.huts = huts(this.lifts.list); for (const l of this.lamps) this.poles.push({ x: l.x, z: l.z, r: l.kind === 'flood' ? 0.16 : 0.09, top: l.y + l.h }); for (const h of this.huts) this.poles.push({ x: h.x, z: h.z, r: 1.75, top: this.terrain.height(h.x, h.z) + 3 }); for (const l of this.lifts.list) for (const a of [-1.2, l.D + 1.2]) this.poles.push({ x: l.from[0] + l.d[0] * a, z: l.from[1] + l.d[1] * a, r: 0.55, top: this.terrain.height(l.from[0] + l.d[0] * a, l.from[1] + l.d[1] * a) + 4 })
    this.solids(data)
  }
  // trees and rocks in a compact 32 m grid
  solids(d) {
    for (let i = 0; i < d.trees.length; i += 4) { const x = d.trees[i], z = d.trees[i + 1]; if (z > 2600 && z < 3060 && ((x > 0 && x < 340 && BUILDINGS.some((b) => Math.abs(x - b.x) < b.w / 2 + 3 && Math.abs(z - b.z) < b.d / 2 + 3)) || this.huts.some((h) => Math.hypot(h.x - x, h.z - z) < 4))) d.trees[i + 2] = 0 } // nothing grows through a house
    if (!d.planted) { d.planted = true; const A = d.trees, R = rng(909), far = []; for (let i = 0; i < A.length && far.length < 110; i += 4) if (Math.abs(A[i]) > 3700 || Math.abs(A[i + 1]) > 3700) far.push(i); for (const b of BUILDINGS) for (let k = 0; k < 4 && far.length; k++) { const a = R() * 6.283, q = 5 + R() * 6, x = b.x + Math.cos(a) * (b.w / 2 + q), z = b.z + Math.sin(a) * (b.d / 2 + q); if ((x > 108 && x < 216 && z < 2965) || (z > 2880 && z < 2902) || BUILDINGS.some((o) => Math.abs(x - o.x) < o.w / 2 + 2.6 && Math.abs(z - o.z) < o.d / 2 + 2.6)) continue; const i = far.pop(); A[i] = x; A[i + 1] = z; A[i + 2] = 0.55 + R() * 0.5 } } // firs between the houses, borrowed from the far corners of the map
    const n = 256, cell = 32, half = 4096, T = d.trees, R = d.rocks, count = new Uint32Array(n * n + 1), idx = (x, z) => clamp(Math.floor((x + half) / cell), 0, n - 1) + clamp(Math.floor((z + half) / cell), 0, n - 1) * n
    const total = (T.length + R.length) / 4; for (let i = 0; i < T.length; i += 4) count[idx(T[i], T[i + 1]) + 1]++; for (let i = 0; i < R.length; i += 4) count[idx(R[i], R[i + 1]) + 1]++; for (let i = 0; i < n * n; i++) count[i + 1] += count[i]
    const at = count.slice(), list = new Int32Array(total); for (let i = 0; i < T.length; i += 4) list[at[idx(T[i], T[i + 1])]++] = i; for (let i = 0; i < R.length; i += 4) list[at[idx(R[i], R[i + 1])]++] = -i - 1; this.grid = { n, cell, half, start: count, list }
  }
  eachSolid(x, z, r, fn) { const g = this.grid; for (let j = Math.floor((z - r + g.half) / g.cell); j <= Math.floor((z + r + g.half) / g.cell); j++) for (let i = Math.floor((x - r + g.half) / g.cell); i <= Math.floor((x + r + g.half) / g.cell); i++) { if (i < 0 || j < 0 || i >= g.n || j >= g.n) continue; const k = i + j * g.n; for (let q = g.start[k]; q < g.start[k + 1]; q++) { const e = g.list[q]; if (fn(e >= 0 ? this.terrain.trees : this.terrain.rocks, e >= 0 ? e : -e - 1, e >= 0)) return } } }
  solid(x, y, z, r, rider) {
    let out = null; const T = this.terrain
    this.eachSolid(x, z, 4, (A, i, tree) => {
      const dx = x - A[i], dz = z - A[i + 1], d = Math.hypot(dx, dz), s = A[i + 2], small = tree && A[i + 3] === 5, rad = tree ? 0.13 + 0.13 * s : s * 0.72, top = tree ? 13 * s : s * 0.62
      if (tree && rider && d < 1.5 * s + 0.4 && d > rad && rider.speed > 2 && y < T.height(x, z) + 5) rider.brush = 0.12
      if (small) { if (rider && d < 0.7 * s + 0.2 && y < T.height(A[i], A[i + 1]) + 1.6 * s && rider.speed > 2 && rider.twig !== i) { rider.twig = i; rider.v[0] *= 0.94; rider.v[2] *= 0.94; rider.emit('twigs', { k: Math.min(1, rider.speed / 12) }) } return false } // young firs bend
      if (d > rad + r || (y - T.height(A[i], A[i + 1]) > top)) return false; const l = d || 1; out = { nx: dx / l, nz: dz / l, push: rad + r - d, kind: tree ? 'tree' : 'rock' }; return true
    }); if (out) return out
    for (const p of this.poles) { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d < p.r + r && y < p.top) return { nx: dx / (d || 1), nz: dz / (d || 1), push: p.r + r - d, kind: p.kind ?? 'pole' } }
    if (x > 10 && x < 330 && z > 2730 && z < 3050) for (const b of BUILDINGS) { const ex = b.w / 2 + r - Math.abs(x - b.x), ez = b.d / 2 + r - Math.abs(z - b.z); if (ex > 0 && ez > 0 && y < T.base(b.x, b.z) + b.h) return ex < ez ? { nx: Math.sign(x - b.x), nz: 0, push: ex, kind: 'wall' } : { nx: 0, nz: Math.sign(z - b.z), push: ez, kind: 'wall' } }
    return null
  }
  remove(r) { const i = this.riders.indexOf(r); if (i >= 0) this.riders.splice(i, 1) }
  add(o) { const r = new Rider(this, { id: this.riders.length, seed: this.riders.length + 1, ...o }); this.riders.push(r); return r }
  // what a rider has just left the snow from: a park kicker, a pipe wall, a backcountry booter, the road gap, or nothing but the hill
  launch(x, z) {
    const F = this.features; for (const j of F.jumps) if (Math.abs(x - j.x) < j.w / 2 + 2 && z > j.z + j.ramp * 0.55 && z < j.z + j.ramp + j.table * 0.5 + 1.5) return { kind: 'kicker', name: `${j.name} kicker` }
    for (const j of F.lines) { const dx = x - j.x, dz = z - j.z, a = dx * j.ux + dz * j.uz; if (a > j.ramp * 0.5 && a < j.ramp + 3 && Math.abs(-dx * j.uz + dz * j.ux) < j.w / 2 + 2) return { kind: j.kind, name: j.name } }
    const p = F.pipe, c = Math.abs(x - p.x); if (z > p.z0 && z < p.z1 + 4 && c > 6 && c < 13) return { kind: 'pipe', name: 'Pipe' }
    for (const b of F.booters) if (Math.hypot(x - b.x, z - b.z) < 4.5) return { kind: 'booter', name: b.name ?? 'Booter' }
    return x > 146 && x < 154 && z > 2879 && z < 2888 ? { kind: 'gap', name: 'Road gap' } : null
  }
  // metres of true cliff under a straight line: ground falling away steeper than about 57 degrees
  cliff(x0, z0, x1, z1) { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / 1.5)), s = l / n, T = this.terrain; let h = T.height(x0, z0), sum = 0; if (l < 1) return 0; for (let i = 1; i <= n; i++) { const g = T.height(lerp(x0, x1, i / n), lerp(z0, z1, i / n)); if ((h - g) / s > 1.55) sum += h - g; h = g } return sum }
  // record what the board just did to the snow
  mark(r) {
    const live = (r.mode === 'ground' && r.load > 0.12) || (r.mode === 'crash' && r.contact); if (!live) { r.mk = null; return } const [x, , z] = r.p; if (!r.mk) { r.mk = [x, z]; return }
    const dx = x - r.mk[0], dz = z - r.mk[1], d = Math.hypot(dx, dz); if (d < 0.2) return; if (d > 3) { r.mk = [x, z]; return }
    if (r.mode === 'crash') this.tracks.add(r.mk[0], r.mk[1], x, z, 0.75, 0.06 + r.snow.depth * 0.22, 0, 1, this.time, 1)
    else {
      const hx = Math.sin(r.yaw), hz = Math.cos(r.yaw), al = Math.abs(dx * hx + dz * hz) / d, ac = Math.sqrt(Math.max(0, 1 - al * al)), E = r.ef.E ?? 0, side = Math.sign(r.phi) * r.dir, w = al * lerp(BOARD.waist + 0.03, 0.075, E * (1 - r.snow.powder)) + ac * BOARD.length * 0.92
      this.tracks.add(r.mk[0], r.mk[1], x, z, w, r.sink * 0.85 + 0.012 + 0.05 * E * r.load * (1 - 0.8 * r.snow.ice), side * E, clamp(ac * 1.6 + r.slipAmt * 0.12), this.time, 0, hx, hz)
    }
    r.mk[0] = x; r.mk[1] = z
  }
  // shared time: lifts, weather and the sun all read this, whatever moment a player joined
  get clock() { return this.view ?? this.time + this.offset } // a replay looks at an earlier moment
  tick() { this.time += DT; for (const r of this.riders) { if (r.remote) { if (r.seat) this.lifts.step(r, DT); continue } if (r.brain) r.brain.think(DT); r.step(r.input); if (r.seat) this.lifts.step(r, DT); this.mark(r) } this.hazards?.step(DT) }
  advance(dt) { this.acc = Math.min(this.acc + dt, 0.1); let n = 0; while (this.acc >= DT) { this.tick(); this.acc -= DT; n++ } return n }
}
export { DT, smooth }
