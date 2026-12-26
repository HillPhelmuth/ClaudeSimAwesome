// Rain on the road. Water runs downhill over the scanned surface, so it collects where the real track would puddle.
// Each cell holds a flowing film, a standing pool and how damp the tarmac is. Passing tyres push water aside and dry a line.
import { clamp } from './noise.js'

export const COLS = 56, CELL = 0.5
export class Water {
  constructor(track) {
    this.track = track; const n = (this.n = track.n), N = n * COLS; this.film = new Float32Array(N); this.pool = new Float32Array(N); this.wet = new Float32Array(N); this.rubber = new Float32Array(N); this.at = 0; this.any = false; this.shape()
  }
  // Fill every hollow to its rim (priority flood), then count how much road drains through each cell.
  shape() {
    const { track: T, n } = this, N = n * COLS, H = new Float32Array(N), R = T.a.road, W = T.roadCols; for (let s = 0; s < n; s++) for (let c = 0; c < COLS; c++) H[s * COLS + c] = (R[s * W + c] + R[s * W + c + 1]) * 0.5
    const F = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), order = new Int32Array(N), heap = [], up = (i) => { const v = heap[i]; while (i) { const p = (i - 1) >> 1; if (F[heap[p]] <= F[v]) break; heap[i] = heap[p]; i = p } heap[i] = v }, pop = () => { const top = heap[0], v = heap.pop(); if (heap.length) { let i = 0; for (;;) { let k = i * 2 + 1; if (k >= heap.length) break; if (k + 1 < heap.length && F[heap[k + 1]] < F[heap[k]]) k++; if (F[heap[k]] >= F[v]) break; heap[i] = heap[k]; i = k } heap[i] = v } return top }
    for (let s = 0; s < n; s++) for (const c of [0, COLS - 1]) { const i = s * COLS + c; F[i] = H[i]; heap.push(i); up(heap.length - 1) } let k = 0; const done = new Uint8Array(N)
    while (heap.length) { const i = pop(); if (done[i]) continue; done[i] = 1; order[k++] = i; const s = (i / COLS) | 0, c = i - s * COLS; for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { let q = s + a; const d = c + b; if (d < 0 || d >= COLS) continue; if (q < 0 || q >= n) { if (!T.loop) continue; q = (q + n) % n } const j = q * COLS + d, f = Math.max(H[j], F[i]); if (!done[j] && f < F[j]) { F[j] = f; from[j] = i; heap.push(j); up(heap.length - 1) } } }
    const A = new Float32Array(N).fill(1); for (let i = k - 1; i >= 0; i--) { const j = order[i]; if (from[j] >= 0) A[from[j]] += A[j] }
    this.bowl = new Float32Array(N); this.run = new Float32Array(N); for (let i = 0; i < N; i++) { this.bowl[i] = Math.min(18, (F[i] - H[i]) * 1000); const s = (i / COLS) | 0, c = i - s * COLS, a = H[s * COLS + Math.max(0, c - 1)], b = H[s * COLS + Math.min(COLS - 1, c + 1)], slope = Math.max(0.004, Math.abs(b - a) / (2 * CELL)); this.run[i] = Math.min(3.2, (0.15 * Math.min(A[i], 90) ** 0.4) / slope ** 0.25) }
  }
  idx(s, d) { return clamp(s | 0, 0, this.n - 1) * COLS + clamp(((d + 14) * 2) | 0, 0, COLS - 1) }
  depth(s, d) { if (!this.any) return 0; const i = this.idx(s, d); return this.film[i] + this.pool[i] }
  wetness(s, d) { return this.any ? this.wet[this.idx(s, d)] : 0 }
  // set the whole road at once, for starting a session in the wet
  soak(wet, rain) { this.any = wet > 0; for (let i = 0; i < this.film.length; i++) { this.wet[i] = wet; this.film[i] = this.run[i] * Math.sqrt(rain); this.pool[i] = this.bowl[i] * Math.min(1, wet * 0.8) * smoothRain(rain) } }
  // rain 0..1, sun 0..1. The road is worked through in strips, once around every second.
  step(h, rain, sun, temp) {
    if (rain > 0.001) this.any = true; if (!this.any) return; const N = this.film.length, m = Math.max(COLS, Math.ceil(N * h)); let { at } = this; const { film, pool, wet, run, bowl } = this, eq = Math.sqrt(rain), fill = rain * 0.022, dry = (0.0028 + 0.0075 * sun) * clamp(temp / 20, 0.4, 1.8); let left = 0
    for (let k = 0; k < m; k++) { const i = at; at = at + 1 === N ? 0 : at + 1; const f = run[i] * eq; film[i] += (f - film[i]) * (f > film[i] ? 0.055 : 0.075); if (film[i] < 0.004) film[i] = 0; pool[i] = clamp(pool[i] + (bowl[i] * fill * 1.6 - (0.004 + 0.02 * sun) * (rain > 0.02 ? 0 : 1)), 0, bowl[i]); const water = film[i] + pool[i]; wet[i] = clamp(wet[i] + rain * 0.13 + (water > 0.12 ? 0.05 : 0) - (rain > 0.02 || water > 0.12 ? 0 : dry)); if (wet[i] > 0.01) left++; if (i === 0) { this.any = rain > 0 || this.seen; this.seen = false } if (left) this.seen = true }
    this.at = at; this.from = (this.from ?? 0) + 0
  }
  // a tyre rolls over: water goes sideways and the strip behind dries sooner
  sweep(s, d, w, speed, h, hot) { if (!this.any) return; const i = this.idx(s, d), k = Math.min(1, speed * h) ; for (const [q, m] of [[0, 1], [w > 0.28 ? 1 : 0, 0.4]]) { const j = i + q; const f = film01(speed) * k * m; this.film[j] *= 1 - 0.55 * f; this.pool[j] *= 1 - 0.3 * f; this.wet[j] = Math.max(0, this.wet[j] - k * m * (this.film[j] < 0.25 ? 0.014 + 0.02 * hot : 0)) } }
  mark(s, d, k) { const i = this.idx(s, d); this.rubber[i] = Math.min(1, this.rubber[i] + k) }
  // copy a stretch of road into the picture's texture: depth, dampness, fresh rubber
  paint(out, s0, s1) { const { film, pool, wet, rubber, n } = this; for (let s = s0; s <= s1; s++) { const q = this.track.loop ? ((s % n) + n) % n : clamp(s, 0, n - 1); for (let c = 0, i = q * COLS; c < COLS; c++, i++) { const o = i * 4; out[o] = Math.min(255, (film[i] + pool[i]) * 21.25); out[o + 1] = wet[i] * 255; out[o + 2] = rubber[i] * 255 } } }
}
const film01 = (v) => Math.min(1, v / 25), smoothRain = (r) => Math.min(1, 0.25 + r)
