// Sound over distance: when it arrives, how loud, and whether something louder arrives with it. Levels are decibels at one metre.
import { clamp, lerp } from './noise.js'

export const LOUD = { rifle: 158, heavy: 163, quiet: 128, quietHeavy: 133, sub: 112, mg: 158, mortar: 152, burst: 170, thunder: 180, blast: 172, saw: 112, generator: 98, truck: 100, helicopter: 138, jet: 152, shout: 100, talk: 72, step: 52, radio: 66, bolt: 78, hit: 96, fall: 68, plate: 110, dog: 105, bell: 118 }
const db = (e) => 10 * Math.log10(Math.max(1e-9, e)), en = (L) => 10 ** (L / 10)
export { db, en }
// loss along the way: spreading, air, trees and hills in between
export function loss(world, a, b, d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])) {
  const T = world.T; let L = 20 * Math.log10(Math.max(1, d)) + d * 0.0055; if (d > 60) { let w = 0; for (const k of [0.2, 0.5, 0.8]) w += T.canopy(a[0] + (b[0] - a[0]) * k, a[2] + (b[2] - a[2]) * k) / 3; L += Math.min(18, w * d * 0.016) } if (d > 40) { const up = (p) => [p[0], p[1] + 1, p[2]]; if (!world.near(a, b, 'hill', () => T.sees(up(a), up(b)))) L += 13 } return L
}
export const delay = (world, a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / world.air.c
// how loud everything else is at a point and time
export function background(world, p, t) {
  const w = world.env, v = Math.hypot(...world.wind.at([p[0], p[1] + 1.5, p[2]], t)); let E = en(33) + en(24 + v * 4.2) + (w.rain > 0 ? en(38 + 24 * w.rain) : 0); const y = world.T.map(world.T.damp, p[0], p[2]); if (y > 0.1) E += en(44 + 18 * y)
  for (const m of world.maskers) { const L = m.level(t); if (L > 0) E += en(L - loss(world, m.p, p)) } for (const n of world.noises) { const d = Math.hypot(n.p[0] - p[0], n.p[1] - p[1], n.p[2] - p[2]), a = t - n.t - d / world.air.c; if (a < -0.02 || a > n.dur) continue; E += en(n.db - 20 * Math.log10(Math.max(1, d)) - d * (n.low ? 0.002 : 0.0055) - 9 * clamp(a / n.dur)) } return db(E)
}
// The first moment the shock wave of a passing bullet reaches a point, and where on its path that came from.
export function crack(path, p, c, from = 0) {
  let best = null; for (let i = from; i < path.length; i++) { const q = path[i]; if (q.mach < 1.02) break; const d = Math.hypot(q.p[0] - p[0], q.p[1] - p[1], q.p[2] - p[2]), t = q.t + d / c; if (!best || t < best.t) best = { t, d, p: q.p, i } } if (!best || best.i === 0) return best && best.d < 3 ? { ...best, db: 112 } : null // behind the muzzle there is no crack
  return { ...best, db: 126 - 15 * Math.log10(Math.max(1.5, best.d)) - best.d * 0.004 }
}
// Inside a thunderclap or a blast one more bang is taken for part of it: decibels a crack loses to the ear just then
export function drowned(world, p, t) { let k = 0; for (const n of world.noises) { if (!n.low) continue; const d = Math.hypot(n.p[0] - p[0], n.p[1] - p[1], n.p[2] - p[2]), a = t - n.t - d / world.air.c; if (a < -0.05 || a > n.dur || n.db - 20 * Math.log10(Math.max(1, d)) - d * 0.002 < 96) continue; k = Math.max(k, 13 * clamp((1 - a / n.dur) * 2)) } return k }
// What one pair of ears makes of a sound. Returns 0 (nothing) to 1 (unmistakable)
export function clear(world, level, p, t, keen = 1) { const over = level - background(world, p, t); return clamp((over + 4 * keen) / 14) }
// report of a rifle: loudness at the muzzle for this load and suppressor
export function report(rifle, load, can) { const big = load.mass * load.v0 > 13; if (load.quiet && can) return LOUD.sub; if (can) return big ? LOUD.quietHeavy : LOUD.quiet; return big ? LOUD.heavy : LOUD.rifle }
// loudest thing around and when it peaks: what a careful shooter listens for
export function cover(world, p, t0, t1, step = 0.1) { let best = { t: t0, db: -99 }, low = 999; for (let t = t0; t < t1; t += step) { const L = background(world, p, t); if (L > best.db) best = { t, db: L }; low = Math.min(low, L) } return { ...best, low } }
export { lerp }
