// Exterior ballistics. Point mass with the G7 drag curve, plus the small effects that matter past 600 m:
// spin drift, Coriolis, aerodynamic jump and the scatter of a bullet that drops through the speed of sound.
// World axes: x east, y up, z south. Units are SI throughout.
import { ICAO, density, soundSpeed } from './air.js'

const G = 9.80665, OMEGA = 7.292115e-5, LAT = (46.4 * Math.PI) / 180
const SD = 703.0696 // one lb/in^2 of sectional density in kg/m^2
const G7 = [[0, 0.1198], [0.05, 0.1197], [0.1, 0.1196], [0.15, 0.1194], [0.2, 0.1193], [0.25, 0.1194], [0.3, 0.1194], [0.35, 0.1194], [0.4, 0.1193], [0.45, 0.1193], [0.5, 0.1194], [0.55, 0.1193], [0.6, 0.1194], [0.65, 0.1197], [0.7, 0.1202], [0.725, 0.1207], [0.75, 0.1215], [0.775, 0.1226], [0.8, 0.1242], [0.825, 0.1266], [0.85, 0.1306], [0.875, 0.1368], [0.9, 0.1464], [0.925, 0.166], [0.95, 0.2054], [0.975, 0.2993], [1, 0.3803], [1.025, 0.4015], [1.05, 0.4043], [1.075, 0.4034], [1.1, 0.4014], [1.125, 0.3987], [1.15, 0.3955], [1.2, 0.3884], [1.25, 0.381], [1.3, 0.3732], [1.35, 0.3657], [1.4, 0.358], [1.5, 0.344], [1.55, 0.3376], [1.6, 0.3315], [1.65, 0.326], [1.7, 0.3209], [1.75, 0.316], [1.8, 0.3117], [1.85, 0.3078], [1.9, 0.3042], [1.95, 0.301], [2, 0.298], [2.05, 0.2951], [2.1, 0.2922], [2.15, 0.2892], [2.2, 0.2864], [2.25, 0.2835], [2.3, 0.2807], [2.35, 0.2779], [2.4, 0.2752], [2.45, 0.2725], [2.5, 0.2697], [2.55, 0.267], [2.6, 0.2643], [2.65, 0.2615], [2.7, 0.2588], [2.75, 0.2561], [2.8, 0.2533], [2.85, 0.2506], [2.9, 0.2479], [2.95, 0.2451], [3, 0.2424], [3.1, 0.2368], [3.2, 0.2313], [3.3, 0.2258], [3.4, 0.2205], [3.5, 0.2154], [4, 0.1935]]
// resampled at an even spacing so a lookup is one multiply
const CD = new Float64Array(802); for (let i = 0, k = 0; i < 802; i++) { const m = Math.min(4, i / 200); while (k < G7.length - 2 && G7[k + 1][0] < m) k++; const [a, p] = G7[k], [b, q] = G7[k + 1]; CD[i] = p + ((q - p) * (m - a)) / (b - a) }
export const g7 = (mach) => { const u = Math.min(799.99, mach * 200), i = u | 0; return CD[i] + (CD[i + 1] - CD[i]) * (u - i) }

// Miller stability factor from bullet mass, calibre, length and twist
export function stability(load, air = ICAO, v = load.v0) {
  const d = load.d / 0.0254, l = load.len / load.d, t = load.twist / load.d, gr = load.mass / 6.479891e-5
  return ((30 * gr) / (t * t * d ** 3 * l * (1 + l * l))) * Math.cbrt((v * 3.28084) / 2800) * (((air.tempC + 273.15) / 288.15) * (1013.25 / air.hPa))
}

// One bullet in flight. `wind(p, t, out)` returns the air's velocity at a place; leave it out for still air.
export class Bullet {
  constructor(load, pos, vel, air, wind = null, { t = 0, coriolis = true, spin = true, kick = 0 } = {}) {
    this.load = load; this.p = [...pos]; this.v = [...vel]; this.t = 0; this.t0 = t; this.rho = air.rho ?? density(air); this.c = air.c ?? soundSpeed(air); this.wind = wind
    this.k = (Math.PI / 8) * this.rho / (load.bc * SD); this.w = [0, 0, 0]; this.a = [0, 0, 0]; this.cor = coriolis; this.sg = stability(load, air); this.drift = spin ? 1.25 * 0.0254 * (this.sg + 1.2) : 0; this.kick = kick; this.dist = 0; this.mach = Math.hypot(...vel) / this.c; this.fast = this.mach > 1.2
    const h = Math.hypot(vel[0], vel[2]) || 1; this.right = [-vel[2] / h, 0, vel[0] / h]
    // aerodynamic jump: a crosswind at the muzzle tips the shot up or down a little (Litz: minutes of angle per mile an hour)
    if (spin && wind) { wind(this.p, t, this.w); const cross = this.w[0] * this.right[0] + this.w[2] * this.right[2], s = Math.hypot(...vel), moa = -(0.01 * this.sg - 0.0024 * (load.len / load.d) + 0.032) * (cross / 0.44704); this.v[1] += s * (moa / 60) * (Math.PI / 180) }
  }
  acc(v, o) {
    const w = this.w, x = v[0] - w[0], y = v[1] - w[1], z = v[2] - w[2], s = Math.sqrt(x * x + y * y + z * z), d = this.k * s * g7(s / this.c); o[0] = -d * x; o[1] = -d * y - G; o[2] = -d * z
    if (this.cor) { const wy = OMEGA * Math.sin(LAT), wz = -OMEGA * Math.cos(LAT); o[0] -= 2 * (wy * v[2] - wz * v[1]); o[1] -= 2 * wz * v[0]; o[2] += 2 * wy * v[0] }
    return o
  }
  step(dt) {
    if (this.wind) this.wind(this.p, this.t0 + this.t, this.w)
    const { p, v } = this, a1 = this.acc(v, [0, 0, 0]), v2 = [v[0] + a1[0] * dt / 2, v[1] + a1[1] * dt / 2, v[2] + a1[2] * dt / 2], a2 = this.acc(v2, [0, 0, 0]), v3 = [v[0] + a2[0] * dt / 2, v[1] + a2[1] * dt / 2, v[2] + a2[2] * dt / 2], a3 = this.acc(v3, [0, 0, 0]), v4 = [v[0] + a3[0] * dt, v[1] + a3[1] * dt, v[2] + a3[2] * dt], a4 = this.acc(v4, [0, 0, 0])
    const side = this.drift ? this.drift * (Math.pow(this.t + dt, 1.83) - Math.pow(this.t, 1.83)) : 0; let l = 0
    for (let i = 0; i < 3; i++) { const d = (dt / 6) * (v[i] + 2 * v2[i] + 2 * v3[i] + v4[i]) + side * this.right[i]; p[i] += d; l += d * d; v[i] += (dt / 6) * (a1[i] + 2 * a2[i] + 2 * a3[i] + a4[i]) }
    this.t += dt; this.dist += Math.sqrt(l); const s = Math.hypot(v[0], v[1], v[2]); this.mach = s / this.c
    // crossing the sound barrier upsets the bullet once, by an amount fixed when it was fired
    if (this.fast && this.mach < 1.1) { this.fast = false; if (this.kick) { v[0] += this.right[0] * this.kick * s; v[2] += this.right[2] * this.kick * s; v[1] += this.kick * s * 0.6 } }
  }
  get speed() { return Math.hypot(this.v[0], this.v[1], this.v[2]) }
  get energy() { return 0.5 * this.load.mass * this.speed ** 2 }
}

// Path against distance for a rifle held so the bullet leaves at `angle` above the line of sight, along flat ground.
export function trace(load, air, { angle = 0, sight = 0, to = 1500, every = 100, wind = null, look = 0, coriolis = false, spin = false, v0 = load.v0, az = 0, dt = 1 / 1000 } = {}) {
  const el = look + angle, dir = [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)], up = [-Math.sin(az) * Math.sin(look), Math.cos(look), Math.cos(az) * Math.sin(look)], fwd = [Math.sin(az) * Math.cos(look), Math.sin(look), -Math.cos(az) * Math.cos(look)], right = [Math.cos(az), 0, Math.sin(az)]
  const b = new Bullet(load, up.map((u) => -u * sight), dir.map((d) => d * v0), air, wind, { coriolis, spin }), rows = [], on = (q, u) => q[0] * u[0] + q[1] * u[1] + q[2] * u[2]; let next = 0, px = 0, last = [...b.p], lt = 0, lv = v0
  for (let i = 0; i < 20000 && next <= to; i++) { const x = on(b.p, fwd); while (x >= next && next <= to) { const k = x > px ? (next - px) / (x - px) : 0, q = last.map((a, j) => a + (b.p[j] - a) * k); rows.push({ x: next, y: on(q, up), z: on(q, right), t: lt + (b.t - lt) * k, v: lv + (b.speed - lv) * k }); next += every } px = x; last = [...b.p]; lt = b.t; lv = b.speed; b.step(dt); if (b.speed < 60) break }
  return rows
}
// Bore angle over the line of sight that puts the bullet on it at `range`, by Newton steps
export function zeroAngle(load, air, range, sight, opt = {}) { let a = 0.001; for (let i = 0; i < 6; i++) { const r = trace(load, air, { ...opt, angle: a, sight, to: range, every: range, dt: 1 / 600 }).at(-1); if (!r || r.x < range) return NaN; a -= Math.atan2(r.y, range) } return a }
// Data card rows: come-up and drift per m/s of full crosswind, both in milliradians
export function card(load, air, { zero = 100, sight = 0.055, from = 100, to = 1200, every = 50, zeroAir = air } = {}) {
  const a = zeroAngle(load, zeroAir, zero, sight), calm = trace(load, air, { angle: a, sight, to, every, dt: 1 / 600 }), windy = trace(load, air, { angle: a, sight, to, every, dt: 1 / 600, wind: (p, t, o) => { o[0] = 1; o[1] = o[2] = 0; return o } })
  return calm.filter((r) => r.x >= from).map((r) => { const w = windy.find((q) => q.x === r.x); return { range: r.x, up: (-r.y / r.x) * 1000, wind: ((w?.z ?? 0) / r.x) * 1000, t: r.t, v: r.v, drift: ((1.25 * 0.0254 * (stability(load, air) + 1.2) * r.t ** 1.83) / r.x) * 1000 } })
}
