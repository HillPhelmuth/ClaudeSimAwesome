// Slab avalanches. A loaded slope of the right angle can fracture under a hard landing or turn; the slab breaks into
// flowing parcels that push each other downhill, pick up speed, and grind to a halt where the ground eases.
import { clamp, lerp, perlin, rng, smooth } from './noise.js'

const MAXP = 460, H = 7
export class Slide {
  constructor(world, x, z, seed, power = 1, dry = false) { // dry: a replay's re-run, which must not mark the snow again
    this.w = world; this.seed = seed; this.t = 0; this.x = x; this.z = z; this.live = true; this.front = [x, z]; this.speed = 0; const T = world.terrain, R = rng(seed), n = [0, 0, 0]; T.normal(x, z, n, 4); const l = Math.hypot(n[0], n[2]) || 1, dx = n[0] / l, dz = n[2] / l; this.down = [dx, dz]
    // the fracture runs across the slope and up to the crown while the angle and load hold
    const cells = [], seen = new Set(), q = [[0, 0]], S = 6, reach = 58 + 44 * power; let crown = 0
    while (q.length && cells.length < MAXP / 2) { const [i, j] = q.shift(), k = i * 1000 + j; if (seen.has(k)) continue; seen.add(k); const px = x + dz * i * S - dx * j * S, pz = z - dx * i * S - dz * j * S; if (Math.hypot(i * S, j * S) > reach * (0.8 + 0.4 * perlin(i * 0.4, j * 0.4, seed & 255)) || j < -3) continue; if (i || j) { if (loadAt(world, px, pz) < 0.16) continue } cells.push([px, pz, j]); crown = Math.max(crown, j); q.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]) }
    const N = (this.n = Math.min(MAXP, cells.length * 3)); this.p = new Float32Array(N * 3); this.v = new Float32Array(N * 3); this.m = new Float32Array(N); this.mk = new Float32Array(N * 2); this.go = new Float32Array(N); this.size = cells.length * S * S
    for (let i = 0; i < N; i++) { const c = cells[i % cells.length], a = c[0] + (R() - 0.5) * S, b = c[1] + (R() - 0.5) * S; this.p[i * 3] = a; this.p[i * 3 + 2] = b; this.p[i * 3 + 1] = T.height(a, b); this.m[i] = 0.7 + R() * 0.6; this.mk[i * 2] = a; this.mk[i * 2 + 1] = b; this.go[i] = Math.hypot(a - x, b - z) / 55 }
    // the crown: one jagged wall across the top, down both flanks, with the bed scoured smooth below it
    this.dry = dry; const col = new Map(); for (const [px, pz, j] of cells) { const i = Math.round(((px - x) * dz - (pz - z) * dx) / S), c = col.get(i) ?? { hi: -99, lo: 99 }; c.hi = Math.max(c.hi, j); c.lo = Math.min(c.lo, j); col.set(i, c) } const at = (i, j) => [x + dz * i * S - dx * j * S, z - dx * i * S - dz * j * S], ks = [...col.keys()].sort((a, b) => a - b), rim = []; if (ks.length) { rim.push(at(ks[0] - 0.6, col.get(ks[0]).lo)); for (const i of ks) rim.push(at(i - 0.25, col.get(i).hi + 0.5 + 0.35 * (R() - 0.5)), at(i + 0.25, col.get(i).hi + 0.5 + 0.35 * (R() - 0.5))); rim.push(at(ks.at(-1) + 0.6, col.get(ks.at(-1)).lo)) } this.crown = rim
    if (!dry && cells.length >= 8) { for (const [px, pz] of cells) world.tracks.add(px - dz * 3.2, pz + dx * 3.2, px + dz * 3.2, pz - dx * 3.2, 7.6, 0.42, 0, 0.5, world.time, 2); for (let i = 1; i < rim.length; i++) world.tracks.add(rim[i - 1][0], rim[i - 1][1], rim[i][0], rim[i][1], 1.3, 0.95, 0, 0.7, world.time, 2) } this.cells = cells; this.grid = new Map(); this.tk = 0
  }
  key(x, z) { return Math.floor(x / H) * 8192 + Math.floor(z / H) }
  step(dt) {
    this.t += dt; const { p, v, m, n, grid, go } = this, T = this.w.terrain, g = 9.81; grid.clear(); let vmax = 0, moving = 0, ex = 0, ez = 0, en = 0, best = -1e9
    for (let i = 0; i < n; i++) { const k = this.key(p[i * 3], p[i * 3 + 2]); let c = grid.get(k); if (!c) grid.set(k, (c = { m: 0, x: 0, z: 0, vx: 0, vz: 0 })); c.m += m[i]; c.x += p[i * 3] * m[i]; c.z += p[i * 3 + 2] * m[i]; c.vx += v[i * 3] * m[i]; c.vz += v[i * 3 + 2] * m[i] }
    for (let i = 0; i < n; i++) {
      if (this.t < go[i]) continue; const o = i * 3, x = p[o], z = p[o + 2], e = 2.5, gx = (T.base(x + e, z) - T.base(x - e, z)) / (2 * e), gz = (T.base(x, z + e) - T.base(x, z - e)) / (2 * e), ny = 1 / Math.sqrt(1 + gx * gx + gz * gz), c = grid.get(this.key(x, z)), dens = c.m
      let ax = -g * gx * ny * ny, az = -g * gz * ny * ny; const s = Math.hypot(v[o], v[o + 2]), start = smooth(0, 1.2, this.t - go[i]), mu = lerp(0.17, 0.27, smooth(9, 2, s)) * g * ny + 0.0036 * s * s // moving snow is slick, slowing snow locks up
      // crowded parcels shove outwards and share their speed
      const mx = c.x / dens, mz = c.z / dens, k = Math.min(3, dens) * 0.55; ax += (x - mx) * k; az += (z - mz) * k; ax += (c.vx / dens - v[o]) * 1.1; az += (c.vz / dens - v[o + 2]) * 1.1
      v[o] += ax * start * dt; v[o + 2] += az * start * dt; const s2 = Math.hypot(v[o], v[o + 2]), f = Math.max(0, 1 - (mu * dt) / Math.max(s2, 1e-3)); v[o] *= f; v[o + 2] *= f; p[o] = clamp(x + v[o] * dt, -3900, 3900); p[o + 2] = clamp(z + v[o + 2] * dt, -3900, 3900); const y = T.base(p[o], p[o + 2]); v[o + 1] = (y - p[o + 1]) / dt; p[o + 1] = y; const sp = s2 * f; if (sp > 0.6) moving++; if (sp > 7 && m[i] < 2.4) m[i] += sp * 0.006 * dt * m[i] // it feeds on the snow it crosses
       vmax = Math.max(vmax, sp); const al = (p[o] - this.x) * this.down[0] + (p[o + 2] - this.z) * this.down[1]; if (al > best) best = al; if (sp > 3) { ex += p[o]; ez += p[o + 2]; en++ }
      // every seventh parcel writes the scoured path into the snow
      if (i % 7 === 0) { const q = i * 2, dx = p[o] - this.mk[q], dz = p[o + 2] - this.mk[q + 1], d = Math.hypot(dx, dz); if (d > 5) { if (d < 20 && !this.dry) this.w.tracks.add(this.mk[q], this.mk[q + 1], p[o], p[o + 2], 4.5 + 3 * m[i], 0.16 + 0.1 * m[i], 0, 1, this.w.time, 2); this.mk[q] = p[o]; this.mk[q + 1] = p[o + 2] } }
    }
    this.speed = vmax; this.moving = moving; if (en) this.mid = [ex / en, ez / en]; if (this.t > 4 && moving < n * 0.03) this.live = false; if (this.t > 90) this.live = false
  }
  // thickness and speed of the flow at a point
  flow(x, z) { let d = 0, vx = 0, vz = 0; for (let i = 0; i < this.n; i++) { const o = i * 3, a = this.p[o] - x, b = this.p[o + 2] - z, q = a * a + b * b; if (q > 42) continue; const w = this.m[i] * (1 - q / 42); d += w; vx += this.v[o] * w; vz += this.v[o + 2] * w } return d > 0 ? { d, vx: vx / d, vz: vz / d } : null }
  gap(x, z) { let b = 1e9; for (let i = 0; i < this.n; i += 3) { const o = i * 3; if (Math.hypot(this.v[o], this.v[o + 2]) < 2) continue; b = Math.min(b, Math.hypot(this.p[o] - x, this.p[o + 2] - z)) } return b }
}
// 0 safe .. 1+ primed: the right angle, deep wind-packed snow, new load, and no trees holding it
export function loadAt(w, x, z) {
  const T = w.terrain; if (Math.abs(x) > 3800 || Math.abs(z) > 3800) return 0; const e = 5, gx = (T.base(x + e, z) - T.base(x - e, z)) / (2 * e), gz = (T.base(x, z + e) - T.base(x, z - e)) / (2 * e), a = Math.atan(Math.hypot(gx, gz)) * 57.3, m = T.mats(x, z)
  const angle = smooth(27, 34, a) * (1 - smooth(50, 58, a)), depth = smooth(0.35, 1.1, m.depth) * (1 - m.groomed), trees = T.dens ? 1 - 0.85 * smooth(0.1, 0.45, T.map(T.dens, x, z)) : 1, wind = T.wind ? T.map(T.wind, x, z) : 0.5
  return angle * depth * trees * (0.45 + 0.65 * wind + 2.2 * (w.env.fresh ?? 0) + 0.25 * (w.env.warm ?? 0)) * (1 - smooth(0.6, 0.9, m.rock))
}
export class Hazards {
  constructor(world) { this.w = world; this.list = []; this.tk = 0; this.cool = 0; this.local = true; world.hazards = this; this.on = true; this.events = [] }
  release(x, z, seed, power = 1, by = -1) { const s = new Slide(this.w, x, z, seed, power); if (s.n < 24) return null; s.by = by; this.list.push(s); if (this.list.length > 3) this.list.shift(); this.events.push({ type: 'slide', x, z, seed, power, by }); return s }
  // a rider's impact against the slope's strength; patchy weak layers mean it won't always go
  test(r, k) { const [x, , z] = r.p, L = loadAt(this.w, x, z); if (L < 0.3) return false; const weak = 0.62 + 0.38 * perlin(x * 0.021, z * 0.021, 77); return k * L * (1.25 - weak) > 0.62 }
  step(DT) {
    if (++this.tk % 4) return; const dt = DT * 4, w = this.w; this.cool -= dt; for (const s of this.list) if (s.live) s.step(dt)
    for (const r of w.riders) {
      if (r.remote || r.mode === 'seat') continue
      if (this.on && !r.brain && this.cool <= 0 && this.list.every((s) => !s.live)) { let k = 0; for (const e of r.events) if (e.type === 'land' && e.k > 2.5 && !e.seen) { e.seen = 1; k = Math.max(k, 0.5 + e.k * 0.24) } if (r.mode === 'ground' && r.load > 1.9 && r.slipAmt > 1.5 && r.speed > 9) k = Math.max(k, 0.7 + 0.25 * r.load); if (k > 0 && this.test(r, k)) { this.cool = 40; const n = r.n, up = 7; this.release(r.p[0] - n[0] * up, r.p[2] - n[2] * up, ((r.p[0] * 13.7 + r.p[2] * 7.1) | 0) >>> 0, clamp(k * 0.6, 0.6, 1.4), r.id) } }
      // hollows around buried trunks swallow a slow board
      if (this.tk % 24 === 0) { r.well = 0; if (r.mode === 'ground' && r.snow.depth > 0.6 && r.speed < 5) w.eachSolid(r.p[0], r.p[2], 2, (A, i, tree) => { if (tree && Math.hypot(A[i] - r.p[0], A[i + 1] - r.p[2]) < 0.8 + 0.5 * A[i + 2]) { r.well = 1; return true } return false }); if (r.well && !r.inWell) { r.inWell = 1; r.emit('well') } else if (!r.well) r.inWell = 0 }
      for (const s of this.list) {
        if (!s.live) continue; if (Math.abs(r.p[0] - s.p[0]) > 900) continue; const f = s.flow(r.p[0], r.p[2]); if (!f) continue; const gap = r.p[1] - w.terrain.height(r.p[0], r.p[2]), sp = Math.hypot(f.vx, f.vz); if (gap > 2.2 || sp < 1.5) continue
        const k = clamp(f.d * 0.35) * dt; r.v[0] += (f.vx - r.v[0]) * k * 2.2; r.v[2] += (f.vz - r.v[2]) * k * 2.2; if (r.mode === 'ground' || r.mode === 'rail') { const rel = Math.hypot(f.vx - r.v[0], f.vz - r.v[2]); r.bal[1] += clamp(f.d * 0.09) * (0.35 + rel * 0.12) * dt * 2.2; r.bal[0] += Math.sin(s.t * 5 + r.id) * f.d * 0.05 * dt; if (Math.hypot(...r.bal) > 0.98 || f.d > 13) { r.fall('Caught in the slide'); r.swept = 1 } } else if (r.mode === 'crash') { r.modeT = Math.min(r.modeT, 1); r.swept = 1 }
      }
    }
  }
}
