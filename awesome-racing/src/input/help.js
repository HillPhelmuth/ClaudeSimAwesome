// Driving help for the player. It never takes over: it leans on the steering and the pedals, and a held key or a full stick always wins.
import { clamp, lerp, smooth } from '../sim/noise.js'
import { speedPlan } from '../sim/driver.js'

// What each level does. follow: share of the bend it steers for you. align: how briskly the car lines up with the road, hands off. edge: metres from the edge
// where it pushes back, soon: how many seconds ahead it looks, most: how hard it pushes. share: of the best possible cornering speed. gas: throttle left at that speed.
// late: how much too fast (m/s) before it brakes. look, ahead: how far down the road it reads the speed. room: how early it brakes for a car ahead.
export const HELP = {
  full: { follow: 0.6, align: 1.4, edge: 1.7, soon: 0.75, most: 0.75, share: 0.93, gas: 0.3, late: 0.5, look: 6, ahead: 0.2, room: [13, 0.8] },
  light: { follow: 0, align: 0.6, edge: 1.6, soon: 0.75, most: 0.75, share: 0.975, gas: 1.5, late: 1.2, look: 5, ahead: 0.17, room: [17, 3] },
  open: { follow: 0.45, align: 1.4, edge: 1.7, soon: 0.75, most: 0.75, share: 0.96, gas: 1, late: 1, look: 6, ahead: 0.2, room: [17, 3] }, // light, on a road with rock and rails instead of run-off
}
export const levelOf = (name, track) => (name === 'full' ? HELP.full : track.loop ? HELP.light : HELP.open)
const f = {}

// Steering: follows part of the bend for you and pushes back near the edges. Added to the wish of the stick or the keys, -1 to 1.
export function lane(car, x, H = HELP.full) {
  const T = car.track, v = car.vz; if (!T.half || v < 4) return 0
  T.frame(car.s, f); const along = car.F[0] * f.tx + car.F[2] * f.tz; if (along < 0.5) return 0 // facing the wrong way or across the road
  const out = car.v[0] * f.nx + car.v[2] * f.nz, mu = (car.wheels[0].mu + car.wheels[1].mu) / 2, full = (mu * 9.81) / (v * v) // the tightest bend the tyres can hold at this speed
  const bend = T.raceBend(T.wrap(car.s + 3 + v * 0.22)), L = T.half(car.s, 1) - H.edge, R = T.half(car.s, -1) - H.edge, soon = car.d + out * H.soon, over = soon - clamp(soon, -R, L)
  const follow = clamp(bend / full, -1, 1) * H.follow, push = clamp(-over * 0.42 - (over ? out * 0.1 : 0), -H.most, H.most), wins = push * x < 0 ? 1 - 0.6 * Math.abs(x) : 1
  const tilt = Math.asin(clamp(car.F[2] * f.nz + car.F[0] * f.nx, -1, 1)), even = clamp((-tilt * H.align) / (full * v), -0.4, 0.4) * (1 - Math.abs(x)) ** 2 // hands off: line up with the road again
  return (follow + push * wins + even) * smooth(4, 12, v)
}

// The fastest sensible speed at any point ahead, for the grip there is now
export function pace(car, share = 0.93) {
  const T = car.track, P = speedPlan(T, car.spec), W = car.wheels, S = car.spec.tyre, dry = S.grip * 0.95, wet = W.reduce((n, w) => n + w.wet, 0) / 4, known = lerp(S.grip, S.grip * S.wet, smooth(0, 0.7, wet)) * 0.95, now = Math.min(W[0].mu + W[1].mu, W[2].mu + W[3].mu) / 2, k = Math.sqrt(clamp(Math.min(known, lerp(known, now, 0.45)) / dry, 0.25, 1)) * share
  return (s) => P[Math.floor(T.wrap(T.loop ? s : clamp(s, 0, T.n - 1)))] * k
}

// The speed at which a car close ahead in the same lane can still be avoided. decel: the braking it counts on, spare: m/s of contact it accepts, react: seconds before braking starts.
function traffic(car, others, out, decel, spare, react = 0) {
  const T = car.track, v = car.vz; let aim = Infinity
  for (const o of others) {
    if (o === car) continue; let ds = o.s - car.s; if (T.loop) { if (ds > T.n / 2) ds -= T.n; else if (ds < -T.n / 2) ds += T.n } const u = Math.max(0, o.vz); if (ds < 3 || ds > 90 || v - u < 1.5 || Math.abs(o.p[1] - car.p[1]) > 4) continue
    const t = Math.min(1.2, ds / Math.max(3, v - u)); if (Math.abs(o.d - car.d - out * t * 0.6) < 1.95) aim = Math.min(aim, Math.sqrt(u * u + decel * Math.max(0, ds - 5.6 - (v - u) * react)) + spare)
  }
  return aim
}
const drift = (car) => { car.track.frame(car.s, f); return car.v[0] * f.nx + car.v[2] * f.nz } // sideways speed across the road

// Pedals: lifts and brakes for the next corner, and for a car close ahead. The light level only acts when the corner would otherwise be missed.
export function slow(car, I, others = [], H = HELP.full) {
  const T = car.track, v = car.vz; car.helpBrake = 0; if (!T.raceBend || v < 6) return
  const at = pace(car, H.share), out = drift(car), off = car.d + out * 0.7, b = T.raceBend(T.wrap(car.s + v * 0.3)), side = b > 0 ? -1 : 1, wide = Math.abs(b) > 0.003 ? clamp((off * side - T.half(car.s, side) + 1.2) * 0.12, 0, 0.3) : 0 // running wide: slower still
  const aim = Math.min(Math.min(at(car.s + 2 + v * 0.05), at(car.s + H.look + v * H.ahead)) * (1 - wide), traffic(car, others, out, ...H.room)), err = aim - v; if (err > 2.5) return
  I.throttle = Math.min(I.throttle, clamp(H.gas + err * 0.4)); if (err < -H.late) { const b2 = clamp((-err - H.late) * 0.3); if (b2 > I.brake) { I.brake = b2; car.helpBrake = b2 } }
}

// The warning shown when brake help is off. It comes early enough to read it and press the key, and goes out when the speed is right again. True or false.
export function warn(car, I, others = []) {
  const T = car.track, v = car.vz; if (!T.raceBend || v < 8) return false
  const at = pace(car), on = car.brakeWarn, t = I.brake > 0.3 ? 0.25 : 0.6, aim = Math.min(at(car.s + 4 + v * t * 0.5), at(car.s + 4 + v * t), traffic(car, others, drift(car), 13, 0.8, I.brake > 0.3 ? 0 : 0.6))
  return v - aim > (on ? -1 : 0.5)
}
