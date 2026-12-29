// One wind for everything: bullets, grass, trees, smoke, rain and mirage all read this field.
// The ground shapes it (faster over ridges, slack in the lee, turned along valleys, slowed by trees) and gusts travel through it.
import { clamp, lerp, perlin, smooth } from './noise.js'

export const GUST = { n: 128, period: 768 } // a tiling picture of gusts, 6 m a cell, carried along by the wind
export const gustTile = (() => { const { n } = GUST, o = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = i / n, v = j / n; o[i + j * n] = clamp(0.62 * perlin(u * 4, v * 4, 31, 4) + 0.38 * perlin(u * 11, v * 11, 57, 11) + 0.2 * perlin(u * 27, v * 27, 91, 27), -1, 1) } return o })()
const N = 96
export class Wind {
  // terrain: { size, height(x, z), canopy(x, z) } with size the full width of the map in metres
  constructor(terrain, { speed = 3, from = 270, gust = 0.35, veer = 0.12 } = {}) {
    const a = ((from + 180) * Math.PI) / 180; this.dir = [Math.sin(a), -Math.cos(a)]; this.speed = speed; this.gust = gust; this.veer = veer; this.T = terrain; this.half = terrain.size / 2; this.cell = terrain.size / N; this.F = new Float32Array(N * N * 2); this.solve(); this.carry = [this.dir[0] * Math.max(1.5, speed) * 0.9, this.dir[1] * Math.max(1.5, speed) * 0.9]
  }
  solve() {
    const { T, F, cell, half } = this, [dx, dz] = this.dir, H = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[i + j * N] = T.height((i + 0.5) * cell - half, (j + 0.5) * cell - half)
    const at = (i, j) => H[clamp(i, 0, N - 1) + clamp(j, 0, N - 1) * N]
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const h = at(i, j); let m = 0, n = 0; for (let b = -5; b <= 5; b++) for (let a = -5; a <= 5; a++) if (a * a + b * b <= 26) { m += at(i + a, j + b); n++ } const rise = (h - m / n) / 60 // how far this spot stands above its surroundings
      let lee = 0; for (let k = 1; k <= 9; k++) { const u = (at(Math.round(i - (dx * k)), Math.round(j - (dz * k))) - h) / (k * cell); if (u > lee) lee = u }
      const gx = (at(i + 1, j) - at(i - 1, j)) / (2 * cell), gz = (at(i, j + 1) - at(i, j - 1)) / (2 * cell), g = Math.hypot(gx, gz), s = clamp(1 + 1.15 * rise, 0.45, 1.9) * lerp(1, 0.32, smooth(0.12, 0.6, lee)); let x = dx, z = dz
      if (g > 0.01) { const nx = gx / g, nz = gz / g, d = x * nx + z * nz, k = smooth(0.12, 0.7, g) * 0.85 * smooth(0.6, 0, rise); x -= nx * d * k; z -= nz * d * k; const l = Math.hypot(x, z) || 1; x /= l; z /= l; const q = lerp(1, clamp(1.15 - Math.abs(d) * 0.35, 0.6, 1.2), k); x *= q; z *= q }
      F[(i + j * N) * 2] = x * s; F[(i + j * N) * 2 + 1] = z * s
    }
    // smooth and take out most of the divergence, so air that enters a gap also leaves it
    for (let it = 0; it < 2; it++) for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = (i + j * N) * 2, div = (F[k + 2] - F[k - 2] + F[k + N * 2 + 1] - F[k - N * 2 + 1]) * 0.125; F[k + 2] -= div; F[k - 2] += div; F[k + N * 2 + 1] -= div; F[k - N * 2 + 1] += div }
  }
  gustAt(x, z, t) { const { n, period } = GUST, u = ((x - this.carry[0] * t) / period) * n, v = ((z - this.carry[1] * t) / period) * n, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, g = (p, q) => gustTile[(((i + p) % n) + n) % n + ((((j + q) % n) + n) % n) * n]; return lerp(lerp(g(0, 0), g(1, 0), a), lerp(g(0, 1), g(1, 1), a), b) }
  // wind at a point in space, m/s
  at(p, t, o = [0, 0, 0]) {
    const u = clamp((p[0] + this.half) / this.cell - 0.5, 0, N - 1.001), v = clamp((p[2] + this.half) / this.cell - 0.5, 0, N - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = (i + j * N) * 2, F = this.F, f = (q) => (F[k + q] * (1 - a) + F[k + 2 + q] * a) * (1 - b) + (F[k + N * 2 + q] * (1 - a) + F[k + N * 2 + 2 + q] * a) * b
    const y = p[1] - this.T.height(p[0], p[2]), tr = this.T.canopy?.(p[0], p[2]) ?? 0, prof = Math.pow(clamp(y, 0.15, 60) / 10, 0.17), g = this.gustAt(p[0], p[2], t), s = this.speed * prof * lerp(1, 0.38, tr * smooth(22, 8, y)) * (1 + this.gust * 1.7 * g), w = this.veer * 1.6 * this.gustAt(p[2] * 0.7 + 311, p[0] * 0.7, t * 0.6), x = f(0), z = f(1)
    o[0] = (x - z * w) * s; o[1] = 0; o[2] = (z + x * w) * s; return o
  }
  get fn() { return (this._fn ??= (p, t, o) => this.at(p, t, o)) }
}
