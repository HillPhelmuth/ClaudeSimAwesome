// Driving help for the player. It never takes over: it leans on the steering and the pedals, and a held key or a full stick always wins.
import { clamp, lerp, smooth } from '../sim/noise.js'
import { speedPlan } from '../sim/driver.js'

const EDGE = 1.7 // how far from the edge of the road the help starts to push back
const ALIGN = 1.4 // how briskly the car lines up with the road when the keys are let go
const f = {}

// Steering: follows part of the bend for you and pushes back near the edges. Added to the wish of the stick or the keys, -1 to 1.
export function lane(car, x) {
  const T = car.track, v = car.vz; if (!T.half || v < 4) return 0
  T.frame(car.s, f); const along = car.F[0] * f.tx + car.F[2] * f.tz; if (along < 0.5) return 0 // facing the wrong way or across the road
  const out = car.v[0] * f.nx + car.v[2] * f.nz, mu = (car.wheels[0].mu + car.wheels[1].mu) / 2, full = (mu * 9.81) / (v * v) // the tightest bend the tyres can hold at this speed
  const bend = T.raceBend(T.wrap(car.s + 3 + v * 0.22)), L = T.half(car.s, 1) - EDGE, R = T.half(car.s, -1) - EDGE, soon = car.d + out * 0.75, over = soon - clamp(soon, -R, L)
  const follow = clamp(bend / full, -1, 1) * 0.6, push = clamp(-over * 0.42 - (over ? out * 0.1 : 0), -0.75, 0.75), wins = push * x < 0 ? 1 - 0.6 * Math.abs(x) : 1
  const tilt = Math.asin(clamp(car.F[2] * f.nz + car.F[0] * f.nx, -1, 1)), even = clamp((-tilt * ALIGN) / (full * v), -0.4, 0.4) * (1 - Math.abs(x)) ** 2 // hands off: line up with the road again
  return (follow + push * wins + even) * smooth(4, 12, v)
}

// The fastest sensible speed at any point ahead, for the grip there is now
export function pace(car) {
  const T = car.track, P = speedPlan(T, car.spec), W = car.wheels, S = car.spec.tyre, dry = S.grip * 0.95, wet = W.reduce((n, w) => n + w.wet, 0) / 4, known = lerp(S.grip, S.grip * S.wet, smooth(0, 0.7, wet)) * 0.95, now = Math.min(W[0].mu + W[1].mu, W[2].mu + W[3].mu) / 2, k = Math.sqrt(clamp(Math.min(known, lerp(known, now, 0.45)) / dry, 0.25, 1)) * 0.93
  return (s) => P[Math.floor(T.wrap(T.loop ? s : clamp(s, 0, T.n - 1)))] * k
}

// Pedals: lifts and brakes in time for the next corner, and for a car close ahead in the same lane.
export function slow(car, I, others = []) {
  const T = car.track, v = car.vz; car.helpBrake = 0; if (!T.raceBend || v < 6) return
  const at = pace(car); T.frame(car.s, f); const out = car.v[0] * f.nx + car.v[2] * f.nz, off = car.d + out * 0.7, b = T.raceBend(T.wrap(car.s + v * 0.3)), side = b > 0 ? -1 : 1, wide = Math.abs(b) > 0.003 ? clamp((off * side - T.half(car.s, side) + 1.2) * 0.12, 0, 0.3) : 0 // running wide: slower still
  let aim = Math.min(at(car.s + 2 + v * 0.05), at(car.s + 6 + v * 0.2)) * (1 - wide)
  for (const o of others) { if (o === car) continue; let ds = o.s - car.s; if (T.loop) { if (ds > T.n / 2) ds -= T.n; else if (ds < -T.n / 2) ds += T.n } const u = Math.max(0, o.vz); if (ds < 3 || ds > 90 || v - u < 1.5 || Math.abs(o.p[1] - car.p[1]) > 4) continue; const t = Math.min(1.2, ds / Math.max(3, v - u)); if (Math.abs(o.d - car.d - out * t * 0.6) < 1.95) aim = Math.min(aim, Math.sqrt(u * u + 13 * Math.max(0, ds - 5.6)) + 0.8) }
  const err = aim - v; if (err > 2.5) return
  I.throttle = Math.min(I.throttle, clamp(0.3 + err * 0.4)); if (err < -0.5) { const b2 = clamp((-err - 0.5) * 0.3); I.brake = Math.max(I.brake, b2); car.helpBrake = b2 }
}
