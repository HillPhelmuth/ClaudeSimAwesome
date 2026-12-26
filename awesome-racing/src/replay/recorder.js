// The last few minutes of a session as packed car states. Playback fills in stand-in cars, so the picture and the sound run the same code as when driving.
import { clamp, lerp } from '../sim/noise.js'
import { Damage } from '../sim/damage.js'
import { CarSim } from '../sim/car.js'
import { COLS } from '../sim/water.js'

export const RATE = 60, SECS = 300, SOAK = 8 // frames a second, longest reel, seconds between pictures of the wet road
// one car, in order: body, controls, then four wheels
const BODY = 13, CTRL = 40, WHEEL = 19, N = BODY + CTRL + WHEEL * 4 // floats per car per frame
const ENV = 9 // hour storm rain mist windX windZ flash lights dampness
const HALF = COLS / 2

function pack(c, o, q, lights) {
  const E = c.engine, D = c.damage, I = c.input, sc = c.scraping && c.time - c.scraping.t < 0.05 ? c.scraping : null
  o[q++] = c.p[0]; o[q++] = c.p[1]; o[q++] = c.p[2]; o[q++] = c.q[0]; o[q++] = c.q[1]; o[q++] = c.q[2]; o[q++] = c.q[3]; o[q++] = c.v[0]; o[q++] = c.v[1]; o[q++] = c.v[2]; o[q++] = c.w[0]; o[q++] = c.w[1]; o[q++] = c.w[2]
  o[q++] = E.w; o[q++] = E.boost; o[q++] = E.load; o[q++] = E.throttle; o[q++] = E.pop; o[q++] = c.hand; o[q++] = c.rack; o[q++] = I.throttle; o[q++] = I.brake; o[q++] = c.dirt; o[q++] = c.wet; o[q++] = c.g[0]; o[q++] = c.g[1]; o[q++] = c.g[2]; o[q++] = c.fuel; o[q++] = D.temp; o[q++] = D.engine; o[q++] = D.scratch; o[q++] = D.loose.hood; o[q++] = D.loose.rear; o[q++] = D.loose.doorL; o[q++] = D.loose.doorR; o[q++] = c.d
  // from here on: values that switch rather than glide
  o[q++] = c.s; o[q++] = c.gear; o[q++] = c.shiftT > 0 ? (c.up ? 1 : -1) : 0; o[q++] = I.hand; o[q++] = lights; o[q++] = sc ? sc.v : 0; o[q++] = sc ? sc.at[0] : 0; o[q++] = sc ? sc.at[1] : 0; o[q++] = sc ? sc.at[2] : 0; o[q++] = c.lap ?? 0; o[q++] = c.rank ?? 1; o[q++] = c.lapAt ?? 0; o[q++] = c.best ?? -1; o[q++] = c.begun ? 1 : 0; o[q++] = c.out ? 1 : 0; o[q++] = c.damage.dead ? 1 : 0; o[q++] = c.run ?? 0
  for (const w of c.wheels) { o[q++] = w.y; o[q++] = w.steer; o[q++] = w.camber; o[q++] = w.heat ?? 0; o[q++] = w.Fz; o[q++] = w.slip; o[q++] = w.slipV; o[q++] = w.wet; o[q++] = w.depth; o[q++] = w.temp; o[q++] = w.press; o[q++] = w.cp[0]; o[q++] = w.cp[1]; o[q++] = w.cp[2]; o[q++] = w.wear; o[q++] = w.w; o[q++] = w.spin; o[q++] = w.c.surface; o[q++] = w.c.s }
}
const slerp = (a, i, b, j, k, o) => { let d = a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2] + a[i + 3] * b[j + 3]; const s = d < 0 ? -1 : 1; d = Math.abs(d); let x = 1 - k, y = k; if (d < 0.9995) { const t = Math.acos(d), n = Math.sin(t); x = Math.sin((1 - k) * t) / n; y = Math.sin(k * t) / n } let l = 0; for (let c = 0; c < 4; c++) { o[c] = a[i + c] * x + b[j + c] * y * s; l += o[c] * o[c] } l = Math.sqrt(l); for (let c = 0; c < 4; c++) o[c] /= l }

export class Recorder {
  // cars: the session's cars. Memory is reserved now and only used as frames arrive
  begin(race, secs = SECS) { this.race = race; this.cars = race.cars; this.K = race.cars.length; const c = (this.cap = Math.ceil(secs * RATE)); this.d = new Float32Array(c * this.K * N); this.env = new Float32Array(c * ENV); this.t = new Float64Array(c); this.head = 0; this.n = 0; this.last = -1e9; this.notes = []; this.wear = race.cars.map(() => []); this.soaks = []; this.stand = race.cars.map((c0) => this.standIn(c0)) }
  // a car that is told where to be instead of being simulated
  standIn(c) { const s = new CarSim(c.spec, c.track, {}); s.id = c.id; s.name = c.name; s.player = c.player; s.real = c; s.input = { steer: 0, throttle: 0, brake: 0, hand: 0, lights: 0 }; return s }
  get empty() { return !this.n || this.n < 3 }
  at(i) { return (this.head - this.n + i + this.cap * 2) % this.cap }
  get span() { return this.n ? [this.t[this.at(0)], this.t[this.at(this.n - 1)]] : [0, 0] }
  // called after every simulated step; keeps one in four
  take(lights, wetK) {
    const R = this.race, t = R.time; if (t - this.last < 1 / RATE - 1e-4) return; this.last = t; const h = this.head; this.head = (h + 1) % this.cap; this.n = Math.min(this.cap, this.n + 1); this.t[h] = t; const W = R.weather
    this.env.set([W.hour, W.storm, W.rain, W.mist, W.wind[0], W.wind[2], W.flash, lights, wetK ?? 0], h * ENV); for (let i = 0; i < this.K; i++) { const c = this.cars[i]; pack(c, this.d, (h * this.K + i) * N, c.player ? lights : -1); this.keepWear(i, c, t) }
    const s = this.soaks[this.soaks.length - 1]; if ((R.water.any || s?.any) && (!s || t - s.t >= SOAK)) this.soaks.push(this.soak(t)); const t0 = this.span[0]; while (this.notes.length && this.notes[0].t < t0) this.notes.shift(); while (this.soaks.length > 1 && this.soaks[1].t < t0) this.soaks.shift()
  }
  // damage changes rarely, so it is kept as a list of moments
  keepWear(i, c, t) { const D = c.damage, L = this.wear[i], key = `${D.version}|${D.off}|${D.lamps}|${Object.values(D.panels)}|${D.dead}`; if (L.length && L[L.length - 1].key === key) return; L.push({ key, t, D: { version: D.version, dents: D.dents.map((d) => ({ at: [...d.at], R: d.R, push: [...d.push], crumple: d.crumple })), cracks: D.cracks.map((k) => ({ at: [...k.at], r: k.r })), lamps: [...D.lamps], panels: { ...D.panels }, off: [...D.off], loose: { hood: 0, rear: 0, doorL: 0, doorR: 0 }, scratch: 0, temp: 88, engine: 0, dead: D.dead, turbo: D.turbo, brakes: [...D.brakes] } }) }
  soak(t) { const W = this.race.water, n = W.n, a = new Uint8Array(n * HALF * 2); for (let i = 0, o = 0; i < n * COLS; i += 2) { a[o++] = Math.min(255, (W.film[i] + W.pool[i] + W.film[i + 1] + W.pool[i + 1]) * 10.6); a[o++] = (W.wet[i] + W.wet[i + 1]) * 127.5 } return { t, a, any: W.any } }
  note(id, e) { this.notes.push({ t: this.race.time, id, e: { ...e, at: e.at ? [...e.at] : undefined } }) }
  // the two frames around a moment
  find(t) { let a = 0, b = this.n - 1; if (b < 1) return null; while (b - a > 1) { const m = (a + b) >> 1; if (this.t[this.at(m)] <= t) a = m; else b = m } const i = this.at(a), j = this.at(b), dt = this.t[j] - this.t[i]; return { i, j, dt, k: clamp((t - this.t[i]) / (dt || 1)) } }
  // put stand-in car i where it was at time t
  pose(i, t, f = this.find(t)) {
    const s = this.stand[i]; if (!f) return s; const D = this.d, A = (f.i * this.K + i) * N, B = (f.j * this.K + i) * N, k = f.k, h = f.dt, jump = Math.hypot(D[A] - D[B], D[A + 2] - D[B + 2]) > 4 + Math.hypot(D[A + 7], D[A + 9]) * h * 2, near = k < 0.5 ? A : B, L = jump ? (x) => D[near + x] : (x) => D[A + x] + (D[B + x] - D[A + x]) * k, H = (x) => D[near + x]
    if (jump) { for (let c = 0; c < 3; c++) s.p[c] = H(c); for (let c = 0; c < 4; c++) s.q[c] = H(3 + c) } else { const k2 = k * k, k3 = k2 * k; for (let c = 0; c < 3; c++) s.p[c] = (2 * k3 - 3 * k2 + 1) * D[A + c] + (k3 - 2 * k2 + k) * h * D[A + 7 + c] + (3 * k2 - 2 * k3) * D[B + c] + (k3 - k2) * h * D[B + 7 + c]; slerp(D, A + 3, D, B + 3, k, s.q) }
    for (let c = 0; c < 3; c++) { s.v[c] = L(7 + c); s.w[c] = L(10 + c) } let q = BODY; const E = s.engine, I = s.input; E.w = L(q++); E.boost = L(q++); E.load = L(q++); E.throttle = L(q++); E.pop = L(q++); s.hand = L(q++); s.rack = L(q++); I.throttle = L(q++); I.brake = L(q++); s.dirt = L(q++); s.wet = L(q++); for (let c = 0; c < 3; c++) s.g[c] = L(q++); s.fuel = L(q++); const M = this.wearAt(i, t); M.temp = L(q++); M.engine = L(q++); M.scratch = L(q++); for (const n of ['hood', 'rear', 'doorL', 'doorR']) M.loose[n] = L(q++); s.damage = M; s.d = L(q++)
    s.s = H(q++); s.gear = H(q++); const sh = H(q++); s.shiftT = sh ? 0.05 : 0; s.up = sh > 0; I.hand = H(q++); s.lights = H(q++); const sv = H(q++), sx = H(q++), sy = H(q++), sz = H(q++); s.time = t; s.scraping = sv ? { v: sv, at: [sx, sy, sz], t } : null; s.lap = H(q++); s.rank = H(q++); s.lapAt = H(q++); const best = H(q++); s.best = best < 0 ? null : best; s.begun = H(q++) > 0; s.out = H(q++) > 0; q++; s.run = H(q++)
    for (const w of s.wheels) { w.y = L(q++); w.steer = L(q++); w.camber = L(q++); w.heat = L(q++); w.Fz = L(q++); w.slip = L(q++); w.slipV = L(q++); w.wet = L(q++); w.depth = L(q++); w.temp = L(q++); w.press = L(q++); for (let c = 0; c < 3; c++) w.cp[c] = L(q++); w.wear = L(q++); w.w = L(q++); const w0 = D[A + q - 1], w1 = D[B + q - 1], miss = Math.sin((D[B + q] - D[A + q] - (w0 + w1) * 0.5 * h) / 2); w.spin = D[A + q] + (w0 + (w1 - w0) * k * 0.5) * h * k + (jump ? 0 : 2 * Math.asin(miss) * k * Math.sign(Math.cos((D[B + q] - D[A + q] - (w0 + w1) * 0.5 * h) / 2) || 1)); q++; w.c.surface = H(q++); w.c.s = H(q++) }
    s.speed = Math.hypot(...s.v); s.basis(); s.vz = s.v[0] * s.F[0] + s.v[1] * s.F[1] + s.v[2] * s.F[2]; s.vx = s.v[0] * s.L[0] + s.v[1] * s.L[1] + s.v[2] * s.L[2]; return s
  }
  wearAt(i, t) { const L = this.wear[i]; let a = L[0]; for (const w of L) if (w.t <= t + 1e-6) a = w; else break; return a?.D ?? new Damage(this.stand[i]) }
  envAt(t, o = new Float32Array(ENV), f = this.find(t)) { if (!f) return o; for (let i = 0; i < ENV; i++) o[i] = lerp(this.env[f.i * ENV + i], this.env[f.j * ENV + i], f.k); if (Math.abs(this.env[f.i * ENV] - this.env[f.j * ENV]) > 1) o[0] = this.env[f.i * ENV]; o[7] = this.env[f.i * ENV + 7]; return o }
  // the wet road at time t, into the same texture the race paints
  paint(out, s0, s1, t) {
    const S = this.soaks; if (!S.length) return false; let i = 0; while (i < S.length - 1 && S[i + 1].t <= t) i++; const a = S[i], b = S[Math.min(S.length - 1, i + 1)], k = b === a ? 0 : clamp((t - a.t) / (b.t - a.t)), T = this.race.track, n = T.n
    for (let s = s0; s <= s1; s++) { const q = T.loop ? ((s % n) + n) % n : clamp(s, 0, n - 1); for (let c = 0; c < COLS; c++) { const o = (q * COLS + c) * 4, x = clamp((c - 0.5) / 2, 0, HALF - 1), x0 = Math.floor(x), x1 = Math.min(HALF - 1, x0 + 1), u = x - x0; for (let z = 0; z < 2; z++) { const g = (P) => lerp(P[(q * HALF + x0) * 2 + z], P[(q * HALF + x1) * 2 + z], u); out[o + z] = lerp(g(a.a), g(b.a), k) } } } return true
  }
  // bytes in use, for the readme and the tests
  get size() { return this.n * (this.K * N * 4 + ENV * 4 + 8) }
}
export { N as FLOATS }
