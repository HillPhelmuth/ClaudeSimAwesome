// The day and its weather, computed from the shared clock so everyone rides through the same storm.
import { clamp, damp, lerp, smooth, rng } from './noise.js'

//                storm snow  warm  wind mist
export const SKIES = {
  clear: { name: 'Bluebird', storm: 0, snow: 0, warm: 0.12, wind: 2, mist: 0 },
  inversion: { name: 'Cloud sea', storm: 0.03, snow: 0, warm: 0.1, wind: 1, mist: 1 },
  flurries: { name: 'Light snow', storm: 0.32, snow: 0.35, warm: 0.02, wind: 4, mist: 0.15 },
  storm: { name: 'Storm day', storm: 0.62, snow: 0.75, warm: 0, wind: 9, mist: 0.2 },
  whiteout: { name: 'Whiteout', storm: 1, snow: 1, warm: 0, wind: 16, mist: 0.2 },
  spring: { name: 'Spring slush', storm: 0.05, snow: 0, warm: 0.95, wind: 2, mist: 0 },
}
const CYCLE = ['clear', 'inversion', 'flurries', 'storm', 'clear', 'clear', 'flurries', 'whiteout', 'storm', 'clear', 'spring', 'clear'], SEG = 420
// every new mountain opens on a blue sky; where the cycle goes from there depends on the seed
const CLEAR = CYCLE.flatMap((k, i) => (k === 'clear' ? [i] : []))
export const plan = (t, seed) => { const i = Math.floor(t / SEG), R = rng(seed * 97 + 5), off = CLEAR[Math.floor(R() * CLEAR.length)]; return [CYCLE[(i + off) % CYCLE.length], CYCLE[(i + off + 1) % CYCLE.length], smooth(SEG - 110, SEG, t - i * SEG)] }
export class Weather {
  constructor(world, seed = 1) { this.w = world; this.seed = seed; this.kind = 'auto'; this.hour0 = 10.2; this.rate = 1 / 150; this.now = { ...SKIES.clear }; this.fall = 0; this.log = [[0, 0]]; world.snowfall = 0; world.freshSince = (t) => this.since(t); this.frozen = false; this.dir = [0.88, 0.47] }
  hourAt(t) { return this.fixed ?? (this.hour0 + (this.frozen ? 0 : t * this.rate)) % 24 }
  since(t) { const L = this.log; let a = 0, b = L.length - 1; if (t >= L[b][0]) return 0; while (a < b) { const m = (a + b + 1) >> 1; if (L[m][0] <= t) a = m; else b = m - 1 } return Math.max(0, this.w.snowfall - L[a][1]) }
  target(t) { if (this.kind !== 'auto') return SKIES[this.kind]; const [a, b, k] = plan(t, this.seed), A = SKIES[a], B = SKIES[b], o = { name: k > 0.5 ? B.name : A.name }; for (const q of ['storm', 'snow', 'warm', 'wind', 'mist']) o[q] = lerp(A[q], B[q], k); return o }
  update(dt, instant) {
    const w = this.w, T = this.target(w.clock), N = this.now; N.name = T.name; for (const q of ['storm', 'snow', 'warm', 'wind', 'mist']) N[q] = instant ? T[q] : damp(N[q], T[q], 0.12, dt); this.hour = this.hourAt(w.clock)
    const day = smooth(7, 13, this.hour) * (1 - smooth(15, 20, this.hour)), E = w.env; E.warm = N.warm * lerp(0.35, 1.05, day); E.storm = N.storm; const gust = 1 + 0.45 * Math.sin(w.clock * 0.37) * Math.sin(w.clock * 0.113 + 1); E.wind[0] = N.wind * this.dir[0] * gust; E.wind[2] = N.wind * this.dir[1] * gust
    // a heavy storm lays down about 25 cm in ten minutes here, quick enough to watch tracks fill in
    const add = 0.00042 * N.snow * N.snow * dt; w.snowfall += add; E.fresh = clamp(E.fresh + add - dt * (0.000012 + 0.0004 * E.warm), 0, 0.6); const L = this.log, last = L[L.length - 1]; if (w.snowfall - last[1] > 0.002) L.push([w.time, w.snowfall])
  }
  // what the renderer needs
  look(o) { const N = this.now; o.hour = this.hour; o.storm = N.storm; o.snow = N.snow; o.warm = this.w.env.warm; o.fresh = this.w.env.fresh; o.mist = N.mist; o.mistY = lerp(380, 900, smooth(0.3, 1, N.mist)); return o }
}
export const clockText = (h) => { const m = Math.floor((h % 1) * 60); return `${String(Math.floor(h)).padStart(2, '0')}:${String(m).padStart(2, '0')}` }
