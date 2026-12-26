// The last minute and a half of the mountain, kept as packed rider states in one ring of memory.
import { N, arc } from '../sim/state.js'
import { clamp, lerp } from '../sim/noise.js'

export const RATE = 40, SLOTS = 16, ENV = 20 // env: hour storm snow warm wind mist fresh windX windZ clock heliOn heli xyz heli quat rotor
const tmp = new Float32Array(N)
export class Recorder {
  constructor(secs = 90) { const c = (this.cap = Math.ceil(secs * RATE)); this.d = new Float32Array(c * SLOTS * N); this.ids = new Int16Array(c * SLOTS).fill(-1); this.t = new Float64Array(c); this.env = new Float32Array(c * ENV); this.head = 0; this.n = 0; this.cast = []; this.index = new Map(); this.notes = []; this.last = -1 }
  // start a fresh reel
  clear() { this.n = 0; this.head = 0; this.cast = []; this.index.clear(); this.notes = []; this.last = -1 }
  get empty() { return this.n < 3 }
  get span() { return this.n ? [this.t[this.at(0)], this.t[this.at(this.n - 1)]] : [0, 0] }
  at(i) { return (this.head - this.n + i + this.cap * 2) % this.cap }
  due(t) { return t - this.last >= 1 / RATE - 0.002 }
  // begin a frame, then put() each rider's state into it
  open(t, env) { const h = (this.w = this.head); this.head = (h + 1) % this.cap; this.n = Math.min(this.cap, this.n + 1); this.t[h] = t; this.last = t; this.slot = 0; this.ids.fill(-1, h * SLOTS, (h + 1) * SLOTS); this.env.set(env, h * ENV) }
  put(r, s) { if (this.slot >= SLOTS) return; let i = this.index.get(r); if (i === undefined) { i = this.cast.length; this.cast.push(r); this.index.set(r, i) } const k = this.w * SLOTS + this.slot++; this.ids[k] = i; this.d.set(s, k * N) }
  note(n) { this.notes.push(n); const t0 = this.span[0]; while (this.notes.length && this.notes[0].t < t0) this.notes.shift() }
  // the two frames around a moment
  find(t) { let a = 0, b = this.n - 1; if (b < 1) return null; while (b - a > 1) { const m = (a + b) >> 1; if (this.t[this.at(m)] <= t) a = m; else b = m } const i = this.at(a), j = this.at(b), dt = this.t[j] - this.t[i]; return { i, j, k: dt > 0.3 ? 0 : clamp((t - this.t[i]) / (dt || 1)) } } // a long gap means recording stopped, so hold still
  slotOf(f, id) { for (let q = f * SLOTS; q < (f + 1) * SLOTS; q++) if (this.ids[q] === id) return q * N; return -1 }
  sample(t, id, o = tmp) {
    const f = this.find(t); if (!f) return null; const a = this.slotOf(f.i, id), b = this.slotOf(f.j, id); if (a < 0 && b < 0) return null; const D = this.d; if (a < 0 || b < 0) { const q = a < 0 ? b : a; if ((a < 0) !== f.k > 0.5) return null; for (let i = 0; i < N; i++) o[i] = D[q + i]; return o }
    if (Math.hypot(D[a] - D[b], D[a + 2] - D[b + 2]) > 6) { const q = f.k < 0.5 ? a : b; for (let i = 0; i < N; i++) o[i] = D[q + i]; return o } // respawned: cut, don't glide
    return arc(D, a, D, b, f.k, this.t[f.j] - this.t[f.i], o)
  }
  envAt(t, o = new Float32Array(ENV)) { const f = this.find(t); if (!f) return o; for (let i = 0; i < ENV; i++) o[i] = lerp(this.env[f.i * ENV + i], this.env[f.j * ENV + i], f.k); if (Math.abs(this.env[f.i * ENV] - this.env[f.j * ENV]) > 1) o[0] = this.env[f.i * ENV]; o[10] = this.env[f.i * ENV + 10]; return o }
}
