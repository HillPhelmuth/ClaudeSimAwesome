// Every mark in the snow is a short stroke. The renderer redraws strokes near the camera; physics asks how packed the snow is.
export const STRIDE = 12 // x0 z0 x1 z1 width depth edge churn time kind ax az
const CELL = 8
export class Tracks {
  constructor(cap = 90000) { this.cap = cap; this.d = new Float32Array(cap * STRIDE); this.n = 0; this.head = 0; this.cells = new Map(); this.version = 0 }
  key(x, z) { return (Math.floor(x / CELL) + 2048) * 4096 + Math.floor(z / CELL) + 2048 }
  add(x0, z0, x1, z1, width, depth, edge, churn, time, kind = 0, ax = 0, az = 0) {
    const i = this.head; if (this.n === this.cap) this.drop(i); const o = i * STRIDE, d = this.d
    d[o] = x0; d[o + 1] = z0; d[o + 2] = x1; d[o + 3] = z1; d[o + 4] = width; d[o + 5] = depth; d[o + 6] = edge; d[o + 7] = churn; d[o + 8] = time; d[o + 9] = kind; d[o + 10] = ax; d[o + 11] = az
    const k = this.key((x0 + x1) / 2, (z0 + z1) / 2); let c = this.cells.get(k); if (!c) this.cells.set(k, (c = [])); c.push(i)
    this.head = (i + 1) % this.cap; this.n = Math.min(this.cap, this.n + 1); this.version++; return i
  }
  drop(i) { const o = i * STRIDE, d = this.d, k = this.key((d[o] + d[o + 2]) / 2, (d[o + 1] + d[o + 3]) / 2), c = this.cells.get(k); if (c) { const q = c.indexOf(i); if (q >= 0) c.splice(q, 1); if (!c.length) this.cells.delete(k) } }
  near(x, z, r, fn) { for (let a = Math.floor((x - r) / CELL); a <= Math.floor((x + r) / CELL); a++) for (let b = Math.floor((z - r) / CELL); b <= Math.floor((z + r) / CELL); b++) { const c = this.cells.get((a + 2048) * 4096 + b + 2048); if (c) for (const i of c) fn(i) } }
  // 0 untouched .. 1 fully packed; the newest second is ignored so a rider never floats on their own live track
  packed(x, z, now) {
    let best = 0; const d = this.d
    this.near(x, z, 1, (i) => { const o = i * STRIDE; if (now - d[o + 8] < 1.5) return; const ax = d[o], az = d[o + 1], dx = d[o + 2] - ax, dz = d[o + 3] - az, l = dx * dx + dz * dz || 1e-6, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l)), q = Math.hypot(x - ax - dx * t, z - az - dz * t), w = d[o + 4] * 0.5 + 0.1; if (q < w) best = Math.max(best, Math.min(1, 0.55 + d[o + 5])) })
    return best
  }
  // the first stroke made after a moment; strokes sit in the ring in the order they were made
  after(t) { let a = 0, b = this.n; const f = this.head - this.n + this.cap; while (a < b) { const m = (a + b) >> 1; if (this.d[((f + m) % this.cap) * STRIDE + 8] <= t) a = m + 1; else b = m } return (f + a) % this.cap }
  clear() { this.n = 0; this.head = 0; this.cells.clear(); this.version++ }
}
