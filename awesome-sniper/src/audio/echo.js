// Which slopes and cliffs of the real valley throw a bang back, how much later and how strongly.
import { clamp } from '../sim/noise.js'

export class Echo {
  constructor(T, step = 56) {
    this.T = T; this.list = []; const n = [0, 0, 0]; for (let x = -T.half + 90; x < T.half - 90; x += step) for (let z = -T.half + 90; z < T.half - 90; z += step) { T.normal(x, z, n, 14); const slope = 1 - n[1], rock = T.map(T.rock, x, z); if (slope < 0.1) continue; const hard = clamp(slope * 1.6) * (0.3 + 0.7 * rock) * (1 - 0.45 * T.canopy(x, z)); if (hard > 0.05) this.list.push([x, T.height(x, z) + 3, z, n[0], n[1], n[2], hard]) } this.memo = new Map() }
  // [{ delay seconds after the direct sound, gain relative to the bang at one metre, p }], strongest few, one per tenth of a second
  paths(s, e, c, max = 6) {
    const key = [...s, ...e].map((v) => Math.round(v / 25)).join(), old = this.memo.get(key); if (old) return old; const D = Math.hypot(s[0] - e[0], s[1] - e[1], s[2] - e[2]), bins = new Map()
    for (const r of this.list) {
      const ax = s[0] - r[0], ay = s[1] - r[1], az = s[2] - r[2], a = Math.hypot(ax, ay, az), bx = e[0] - r[0], by = e[1] - r[1], bz = e[2] - r[2], b = Math.hypot(bx, by, bz); if (a < 60 || b < 60) continue; const late = (a + b - D) / c; if (late < 0.12 || late > 6) continue
      const na = (ax * r[3] + ay * r[4] + az * r[5]) / a, nb = (bx * r[3] + by * r[4] + bz * r[5]) / b; if (na < 0.02 || nb < 0.02) continue; const hx = ax / a + bx / b, hy = ay / a + by / b, hz = az / a + bz / b, h = (hx * r[3] + hy * r[4] + hz * r[5]) / Math.hypot(hx, hy, hz); const g = (r[6] * h ** 5 * 30) / (a + b) ** 1.08, k = Math.round(late * 6), q = bins.get(k); if (!q || g > q.g) bins.set(k, { delay: late, g, p: [r[0], r[1], r[2]], a, b })
    }
    const out = []; for (const q of [...bins.values()].sort((m, w) => w.g - m.g).slice(0, max * 2)) { if (out.length >= max) break; const up = (p) => [p[0], p[1] + 2, p[2]]; if (!this.T.sees(up(s), q.p) || !this.T.sees(up(e), q.p)) continue; out.push({ delay: q.delay, gain: q.g, p: q.p }) }
    if (this.memo.size > 60) this.memo.clear(); this.memo.set(key, out); return out
  }
}
