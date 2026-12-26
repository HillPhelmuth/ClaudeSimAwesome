// Keeps the last few seconds of both bodies exactly as posed, and plays them back in slow motion.
const SECS = 5
export class Replay {
  constructor(stage) { this.s = stage; this.frames = []; this.hits = [] }
  clear() { this.hold = undefined; this.frames.length = 0; this.hits.length = 0 }
  record(t, events) {
    // after a knockdown keep that moment: a ten count is longer than the buffer
    if (this.hold !== undefined) { if (t > this.hold + 1.7) return }
    const F = { t, a: this.s.actors.map((a) => { const n = a.rig.bones.length, q = new Float32Array(n * 4 + 3); a.rig.bones.forEach((b, i) => { q[i * 4] = b.quaternion.x; q[i * 4 + 1] = b.quaternion.y; q[i * 4 + 2] = b.quaternion.z; q[i * 4 + 3] = b.quaternion.w }); const p = a.rig.bones[0].position; q[n * 4] = p.x; q[n * 4 + 1] = p.y; q[n * 4 + 2] = p.z; return { q, w: a.model.blends[0].w.slice() } }), r: null }
    this.frames.push(F); while (this.frames.length && this.frames[0].t < t - SECS) this.frames.shift(); for (const e of events) if (e.type === 'hit') this.hits.push({ t, e }); while (this.hits.length && this.hits[0].t < t - SECS) this.hits.shift()
  }
  start(from, to) { const F = this.frames; if (F.length < 10) return false; this.t = Math.max(F[0].t, from); this.end = Math.min(F.at(-1).t, to); this.k = 0; return true }
  step(dt) {
    const F = this.frames, t0 = this.t; this.t += dt; while (this.k < F.length - 2 && F[this.k + 1].t < this.t) this.k++; while (this.k > 0 && F[this.k].t > this.t) this.k--; const A = F[this.k], B = F[this.k + 1], u = Math.min(1, Math.max(0, (this.t - A.t) / Math.max(1e-4, B.t - A.t)))
    this.s.actors.forEach((a, i) => { const x = A.a[i].q, y = B.a[i].q, n = a.rig.bones.length; a.rig.bones.forEach((b, j) => { const k = j * 4, s = x[k] * y[k] + x[k + 1] * y[k + 1] + x[k + 2] * y[k + 2] + x[k + 3] * y[k + 3] < 0 ? -u : u; b.quaternion.set(x[k] * (1 - u) + y[k] * s, x[k + 1] * (1 - u) + y[k + 1] * s, x[k + 2] * (1 - u) + y[k + 2] * s, x[k + 3] * (1 - u) + y[k + 3] * s).normalize() }); const p = a.rig.bones[0].position; p.set(x[n * 4] * (1 - u) + y[n * 4] * u, x[n * 4 + 1] * (1 - u) + y[n * 4 + 1] * u, x[n * 4 + 2] * (1 - u) + y[n * 4 + 2] * u); a.model.blends.forEach((m) => { for (let c = 0; c < m.w.length; c++) m.w[c] = A.a[i].w[c] * (1 - u) + B.a[i].w[c] * u }) })
    return this.hits.filter((h) => h.t > t0 && h.t <= this.t).map((h) => h.e)
  }
  get done() { return this.t >= this.end }
}
