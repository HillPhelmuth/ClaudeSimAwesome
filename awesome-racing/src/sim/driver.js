// Drives a car round the racing line. Rivals and the test laps use it, with the same pedals and wheel as the player.
import { clamp, lerp, rng, smooth } from './noise.js'
import { G, idleInput } from './car.js'

// Fastest speed at each metre: grip in the corners (with downforce, crests and dips), then braking worked backwards.
const plans = new Map()
export function speedPlan(track, spec) {
  const key = `${track.id}|${JSON.stringify(spec.choice)}`; if (plans.has(key)) return plans.get(key); const n = track.n, v = new Float32Array(n), y = new Float32Array(n), m = spec.mass, down = 0.6 * (spec.lift[0] + spec.lift[1]), mu0 = spec.tyre.grip * 0.985, at = (i) => (track.loop ? (i + n) % n : clamp(i, 0, n - 1)), grip = (V) => mu0 * (1 - 0.052 * ((m * G + down * V * V) / 4 - 3800) / 1000)
  for (let s = 0; s < n; s++) { let a = 0; for (let k = -5; k <= 5; k++) a += track.roadHeight(at(s + k), clamp(track.raceOffset(at(s + k)), -13, 13)); y[s] = a / 11 }
  const hold = track.loop ? 1 : 0.93, soft = track.loop ? 1 : 0.74 // an open road has no run-off: keep some grip in hand, most of all when braking in a bend
  const rise = (s, k = 9) => (y[at(s + k)] - 2 * y[s] + y[at(s - k)]) / (k * k)
  for (let s = 0; s < n; s++) { const c = Math.max(Math.abs(track.raceBend(s)), Math.abs(track.raceBend(at(s + 3))) * 0.98, 1e-5), kv = rise(s); let V = 60; for (let i = 0; i < 12; i++) { const mu = grip(V) * 0.965, d = c - mu * (kv + down / m); V = d > 1e-6 ? Math.min(98, Math.sqrt((mu * G) / d) * hold) * 0.5 + V * 0.5 : 98 } v[s] = V }
  for (let pass = 0; pass < (track.loop ? 2 : 1); pass++) for (let s = n - 1; s >= 0; s--) { const w = v[at(s + 1)], slope = (y[at(s + 6)] - y[at(s - 6)]) / 12, side = Math.min(0.96, (w * w * Math.abs(track.raceBend(s))) / (grip(w) * (G + (down * w * w) / m))), a = grip(w) * 0.83 * soft * Math.sqrt(1 - side * side) * (G + (down * w * w) / m + rise(s) * w * w * 0.7) + (0.6 * spec.cda * w * w) / m + slope * G; v[s] = Math.min(v[s], Math.sqrt(w * w + 2 * Math.max(1.5, a))) }
  plans.set(key, v); if (plans.size > 24) plans.delete(plans.keys().next().value); return v
}

export class Driver {
  constructor(car, { pace = 1, seed = 1, line = 0 } = {}) { this.car = car; this.pace = pace; this.plan = speedPlan(car.track, car.spec); this.I = idleInput(); this.random = rng(seed * 97 + 5); this.off = line; this.shift = line; this.want = 0; this.slip = 0; this.mood = 1; this.moodT = 0; this.lost = 0; car.assist = { abs: true, tc: true, esc: false, auto: true } }
  // others: cars nearby, for passing and not hitting
  step(h, others = [], race = null) {
    const c = this.car, T = c.track, I = this.I, n = T.n, vz = Math.max(c.vz ?? 0, 0), s = c.s, wetK = c.wheels.reduce((a, w) => a + w.wet, 0) / 4, env = c.env; void n
    this.moodT -= h; if (this.moodT < 0) { this.moodT = 2 + this.random() * 5; this.mood = 1 - this.random() * this.random() * 0.035 * (1.6 - this.pace) }
    // grip now against the grip the plan assumed
    const mu = Math.min(c.wheels[0].mu + c.wheels[1].mu, c.wheels[2].mu + c.wheels[3].mu) / 2, dry = c.spec.tyre.grip * 0.95, known = lerp(c.spec.tyre.grip, c.spec.tyre.grip * c.spec.tyre.wet, smooth(0, 0.7, Math.max(wetK, env.wetness ? env.wetness(T.wrap(s + 40), T.raceOffset(s + 40)) : 0))) * 0.95; this.mu = lerp(this.mu ?? dry, Math.min(known, lerp(known, mu, 0.45)), 0.02); const k = Math.sqrt(clamp(this.mu / dry, 0.25, 1.02)) * (T.loop ? 1 : 1 - 0.07 * smooth(0.4, 0.9, wetK)) * this.pace * this.mood * (1 - 0.12 * c.damage.engine) * (1 - 0.014 * Math.min(3.5, Math.abs(this.shift - this.off))) * (race && race.mode === 'race' && race.time < 30 && others.length > 2 ? lerp(0.945, 1, smooth(18, 30, race.time)) : 1)
    // standing water ahead: slow to what the tyres can still cut through
    if (env.depth) { this.look2 = ((this.look2 ?? 0) + 1) % 6; if (!this.look2) { let D = 0; for (const a of [6, 18, 34, 55]) { const q = T.wrap(s + a); D = Math.max(D, env.depth(q, T.raceOffset(q) + this.shift)) } const w = Math.min(...c.wheels.map((x) => x.wear)); this.dry = D > 0.4 ? (c.spec.tyre.aqua * (1 - 0.35 * w) * 0.86) / Math.sqrt(D) : 200 } }
    this.traffic(h, others, race)
    // aim ahead on the line, further when faster
    const look = 4.5 + vz * 0.36, sl = T.wrap(s + look), lim = (q, d) => clamp(d, -T.half(q, -1) + 1.05, T.half(q, 1) - 1.05), p = T.point(sl, lim(sl, T.raceOffset(sl) + this.shift), (this.a ??= [0, 0, 0])), hub = c.o, dx = p[0] - hub[0], dz = p[2] - hub[2], fx = c.F[0], fz = c.F[2], ahead = dx * fx + dz * fz, left = dx * c.L[0] + dz * c.L[2], ang = Math.atan2(left, ahead), dist = Math.hypot(dx, dz), slide = Math.atan2(c.vx ?? 0, Math.max(vz, 4)), yaw = c.w[1], curve = (2 * Math.sin(ang)) / Math.max(dist, 3)
    let st = Math.atan(c.spec.base * curve * (1 + (vz * vz) / 5200)); st += slide * 0.62 * smooth(0.03, 0.14, Math.abs(slide)) + clamp((curve * vz - yaw) * 0.035, -0.09, 0.09); const steer = clamp(st / c.spec.lock, -1, 1); I.steer += clamp(steer - I.steer, -5.5 * h, 5.5 * h)
    // pedals: match the plan a moment ahead
    const V = (q) => this.plan[Math.floor(T.wrap(q))] * k, t0 = V(s + 2 + vz * 0.05), t1 = Math.min(t0, V(s + 5 + vz * 0.16)), target = Math.min(this.cap ?? 200, this.dry ?? 200, t1), err = target - vz, busy = Math.abs(slide) > 0.12 ? clamp(1 - (Math.abs(slide) - 0.12) * 6, 0.1, 1) : 1, turn = clamp(1.12 - Math.max(0, c.wheels[2].slip + c.wheels[3].slip - 1.5) * 0.55, 0.12, 1)
    if (err > -0.4) { I.throttle += (clamp(0.25 + err * 0.7) * busy * turn - I.throttle) * 0.16; I.brake *= 0.7 } else { I.throttle *= 0.6; I.brake += (clamp(-err * 0.34 - 0.06, 0, 1) * clamp(1.15 - Math.abs(I.steer) * 1.2, 0.35, 1) - I.brake) * 0.22 } I.hand = 0; I.lights = 0
    // stuck or facing the wrong way: back out
    const stopped = vz < 1.2 && (c.vz ?? 0) < 1.2; this.lost = stopped && this.go !== false ? this.lost + h : Math.max(0, this.lost - h * 2); if (this.lost > 2.2) this.back = 1.6; if (this.back > 0) { this.back -= h; this.lost = 0; I.steer = -clamp(ang * 1.5, -1, 1); if (c.gear !== -1) { I.throttle = 0; I.brake = 1 } else { I.brake = 0.75; I.throttle = 0 } } if (this.go === false) { I.throttle = 0.25 * (race?.grid ? 1 : 0); I.brake = 0.2; I.steer = 0; I.hand = 1; I.brake = 0 }
    return I
  }
  // pick a side to pass on, hold station when there is no room
  traffic(h, others, race) {
    const c = this.car, T = c.track; let cap = 200, want = this.off; const vz = c.vz ?? 0
    for (const o of others) { if (o === c || Math.abs(o.p[1] - c.p[1]) > 4) continue; let ds = o.s - c.s; if (T.loop) { if (ds > T.n / 2) ds -= T.n; else if (ds < -T.n / 2) ds += T.n } if (ds < -7 || ds > 46) continue; const dv = vz - (o.vz ?? 0), gap = ds - 4.7, lat = o.d - c.d
      if (ds > 4.2) { if (gap < 7 + Math.max(0, dv) * 1.9) { const s0 = T.wrap(c.s + 18), line = T.raceOffset(s0), L = T.half(s0, 1) - 1.3 - o.d, R = T.half(s0, -1) - 1.3 + o.d, b = T.raceBend(T.wrap(c.s + 60)), pick = this.side ?? (L > 2.6 && (R <= 2.6 || L + b * 90 > R) ? 1 : R > 2.6 ? -1 : 0); this.side = pick; this.sideT = 1.1; if (pick) want = o.d + pick * 2.75 - line; if (Math.abs(lat) < 2.3) cap = Math.min(cap, (o.vz ?? 0) + Math.max(0, gap - 1) * 0.95) } }
      else if (Math.abs(lat) < 3.1) { want = o.d - Math.sign(lat || 1) * 2.75 - T.raceOffset(T.wrap(c.s + 10)); if (Math.abs(lat) < 1.9 && ds > 0) cap = Math.min(cap, (o.vz ?? 0) - 0.5) } }
    this.sideT = (this.sideT ?? 0) - h; if (this.sideT <= 0) this.side = null; const start = race && race.time < 6 ? this.off + (c.gridD ?? 0) * (1 - smooth(1.5, 6, race.time)) : null; const T2 = start !== null && want === this.off ? start : want; this.shift += clamp(T2 - this.shift, -2.8 * h, 2.8 * h); this.cap = cap
  }
}
