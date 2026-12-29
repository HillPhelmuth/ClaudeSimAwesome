// Where every tree, bush, boulder and log stands. Worked out from the cover maps with a fixed seed, so the picture,
// the bullets and the enemy's eyes all deal with the very same trunk.
import { clamp, fbm, lerp, perlin, rng, smooth } from './noise.js'

export const TREES = ['fir_a', 'fir_b', 'pine_a', 'pine_b', 'young_a', 'young_b', 'sap_a', 'sap_b', 'shrub_a', 'shrub_b']
// height, crown reach, where the crown starts, trunk radius at the foot (metres, at scale 1)
export const SHAPE = [[18.9, 3.4, 0.1, 0.24], [14.1, 3, 0.1, 0.19], [20.4, 4.2, 0.45, 0.25], [14.9, 3.8, 0.4, 0.2], [8.8, 2.5, 0.04, 0.09], [7.8, 2.1, 0.04, 0.08], [1.3, 0.42, 0.05, 0.02], [1.3, 0.42, 0.05, 0.02], [1.7, 0.8, 0, 0.01], [1.3, 1, 0, 0.01]]
export const SOLIDS = { rock: ['rock0_0', 'rock0_1', 'rock0_2', 'rock0_3', 'rock0_4', 'rock0_5', 'rock1_0', 'rock1_1', 'rock1_2', 'rock1_4', 'rock1_5', 'rock1_6', 'boulder2_0'], wood: ['stump3_0', 'stump4_0', 'log5_0', 'log6_0'] }
export const SOLID = [...SOLIDS.rock, ...SOLIDS.wood], BLOCK = 64, GRID = 64
const STRIDE = 6

// things on the ground, grouped in 64 m blocks: x, y, z, scale, kind + turn (fraction), rank inside the block
class Layer {
  constructor(list, half) {
    const n = list.length, B = GRID * GRID, count = new Uint32Array(B + 1), blk = new Uint16Array(n); this.half = half; this.n = n; this.data = new Float32Array(n * STRIDE); this.at = count
    for (let i = 0; i < n; i++) { const b = clamp(Math.floor((list[i][0] + half) / BLOCK), 0, GRID - 1) + clamp(Math.floor((list[i][2] + half) / BLOCK), 0, GRID - 1) * GRID; blk[i] = b; count[b + 1]++ } for (let b = 0; b < B; b++) count[b + 1] += count[b]
    const put = count.slice(); for (let i = 0; i < n; i++) { const b = blk[i], k = put[b]++, t = list[i]; this.data.set(t, k * STRIDE); this.data[k * STRIDE + 5] = (k - count[b] + 0.5) / Math.max(1, count[b + 1] - count[b]) }
  }
  // calls fn(index into data) for everything within r of a point
  near(x, z, r, fn) { const h = this.half, i0 = clamp(Math.floor((x - r + h) / BLOCK), 0, GRID - 1), i1 = clamp(Math.floor((x + r + h) / BLOCK), 0, GRID - 1), j0 = clamp(Math.floor((z - r + h) / BLOCK), 0, GRID - 1), j1 = clamp(Math.floor((z + r + h) / BLOCK), 0, GRID - 1), D = this.data; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const b = i + j * GRID; for (let k = this.at[b]; k < this.at[b + 1]; k++) { const o = k * STRIDE, dx = D[o] - x, dz = D[o + 2] - z; if (dx * dx + dz * dz < r * r) fn(o) } } }
}
export class Woods {
  constructor(T, avoid = []) {
    const h = T.half, trees = [], small = [], solid = [], R = rng(4401), free = (x, z, m) => avoid.every((a) => Math.hypot(x - a[0], z - a[1]) > a[2] + m), steep = (x, z) => Math.hypot(T.base(x + 2, z) - T.base(x - 2, z), T.base(x, z + 2) - T.base(x, z - 2)) / 4
    const put = (list, x, z, s, k, sink) => list.push([x, T.height(x, z) - sink, z, s, k + R() * 0.998, 0])
    const c = 6.4, m = Math.floor((2 * h - 60) / c); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
      const x = 30 - h + (i + 0.08 + 0.84 * R()) * c, z = 30 - h + (j + 0.08 + 0.84 * R()) * c, w = T.map(T.wood, x, z), r = R(); if (w < 0.03 || r > smooth(0.02, 0.8, w) * 0.86) continue
      const age = fbm(x / 130, z / 130, 2, 201), edge = smooth(0.7, 0.3, w), dry = perlin(x / 210, z / 210, 77) + (z < -200 ? 0.35 : -0.1), q = R(), pine = q < clamp(0.32 + dry * 0.8, 0.06, 0.85), young = R() < lerp(0.16, 0.55, edge) + age * 0.3
      put(trees, x, z, young ? lerp(0.65, 1.2, R()) : lerp(0.78, 1.16, R()) * lerp(1, 0.82, edge), young ? (R() < 0.5 ? 4 : 5) : pine ? (R() < 0.55 ? 2 : 3) : R() < 0.55 ? 0 : 1, 0.12 + steep(x, z) * 0.25) }
    const c2 = 7.5, m2 = Math.floor((2 * h - 60) / c2); for (let j = 0; j < m2; j++) for (let i = 0; i < m2; i++) {
      const x = 30 - h + (i + R()) * c2, z = 30 - h + (j + R()) * c2, w = T.map(T.wood, x, z), g = T.map(T.grass, x, z), pt = T.map(T.path, x, z), rk = T.map(T.rock, x, z), wet = T.map(T.damp, x, z), n = perlin(x / 34, z / 34, 151); if (pt > 0.1 || !free(x, z, 1.4)) continue; const q = R()
      const bush = smooth(0.05, 0.3, w) * smooth(0.95, 0.4, w) * 0.55 + smooth(0.25, 0.6, n) * 0.4 * g + wet * 0.2 * smooth(0.95, 0.5, wet) + 0.02; if (q < bush * (1 - rk)) { const u = R(); put(small, x, z, lerp(0.7, 1.7, R()), u < 0.32 ? 6 : u < 0.5 ? 7 : u < 0.8 ? 8 : 9, 0.03) }
      const sl = steep(x, z), stone = smooth(0.1, 0.5, rk) * smooth(0.95, 0.6, rk) * 0.4 + smooth(0.42, 0.7, sl) * 0.14 + smooth(0.3, 0.8, wet) * 0.28 + smooth(0.35, 0.65, perlin(x / 60, z / 60, 19)) * 0.08 + 0.008; if (R() < stone) { const u = Math.floor(R() * SOLIDS.rock.length), s = lerp(0.35, 1.35, R() ** 2) * (R() < 0.05 ? 2.1 : 1); put(solid, x + R() * 3, z + R() * 3, s, u, 0.12 * s) } else if (w > 0.4 && R() < 0.055 && sl < 0.6) put(solid, x, z, lerp(0.8, 1.7, R()), SOLIDS.rock.length + Math.floor(R() * 4), 0.05)
    }
    // each hide was picked for its view, so nothing leafy hangs across the way to what it looks at
    const lanes = (T.head.hides ?? []).filter((q) => T.head.sites[q.see]).map((q) => { const s = T.head.sites[q.see].at, dx = s[0] - q.at[0], dz = s[1] - q.at[1], L = Math.hypot(dx, dz), a = T.height(...q.at) + 0.5; return { x: q.at[0], z: q.at[1], dx: dx / L, dz: dz / L, L, a, up: (T.height(...s) + 1.2 - a) / L, w: q.see === 'forest' ? 0.012 : 0.08 } }); for (const { a, b } of T.mown ?? []) { const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz); lanes.push({ x: a[0], z: a[2], dx: dx / L, dz: dz / L, L, a: a[1], up: (b[1] - a[1]) / L, w: 0.003 }) }
    const open = (list) => list.filter((o) => { const k = Math.floor(o[4]), [H, r, lo] = SHAPE[k], s = o[3]; return !lanes.some((l) => { const ex = o[0] - l.x, ez = o[2] - l.z, a = ex * l.dx + ez * l.dz; if (a < 0 || a > l.L) return false; const c = Math.abs(ex * l.dz - ez * l.dx), w = 1 + Math.min(a * l.w, 30); if (c > w + r * s * 0.6) return false; const y = l.a + l.up * a - o[1], m = 0.3 + a * 0.006; return y + m > lo * H * s && y - m < H * s }) })
    const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
    this.trees = new Layer(shuffle(open(trees)), h); this.small = new Layer(shuffle(open(small)), h); this.solid = new Layer(shuffle(solid), h)
  }
}
export const kindOf = (v) => Math.floor(v), turnOf = (v) => ((v % 1) / 0.998) * Math.PI * 2
