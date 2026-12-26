// What the board feels. Each surface has its own glide, edge hold, skid friction and bite distance.
import { clamp, lerp, smooth } from './noise.js'

//               glide  hold  skid  bite  spray  crunch
export const SNOW = {
  groomed: { glide: 0.043, hold: 1.7, skid: 0.7, bite: 0.16, spray: 0.55, name: 'Corduroy' },
  ice: { glide: 0.017, hold: 0.66, skid: 0.2, bite: 0.1, spray: 0.12, name: 'Ice' },
  slush: { glide: 0.088, hold: 1.25, skid: 0.8, bite: 0.26, spray: 0.9, name: 'Slush' },
  powder: { glide: 0.046, hold: 1.32, skid: 0.66, bite: 0.32, spray: 1, name: 'Powder' },
  hard: { glide: 0.04, hold: 1.4, skid: 0.6, bite: 0.18, spray: 0.4, name: 'Wind pack' },
  rock: { glide: 0.34, hold: 0.8, skid: 0.6, bite: 0.12, spray: 0, name: 'Rock' },
}
const KEYS = ['glide', 'hold', 'skid', 'bite', 'spray']
export const makeSnow = () => ({ glide: 0, hold: 0, skid: 0, bite: 0, spray: 0, depth: 0, powder: 0, groomed: 0, ice: 0, slush: 0, rock: 0, kind: 'groomed' })

// packed: how much earlier tracks have already pressed this snow (0..1). warm: 0 frozen .. 1 spring afternoon. fresh: metres of new snow.
export function surface(T, x, z, h, env, packed, o) {
  const m = T.mats(x, z), warm = clamp(env.warm * smooth(1500, 300, h) * 1.15), fresh = env.fresh ?? 0
  const depth = (m.depth * (1 - m.groomed) + fresh) * (1 - 0.8 * packed) * (1 - 0.65 * warm)
  const rock = smooth(0.45, 0.85, m.rock) * (depth < 0.25 ? 1 : 0.2), slush = warm * (1 - rock)
  const ice = clamp(m.ice * (1 - warm) * (1 - smooth(0.02, 0.2, fresh))), pow = smooth(0.06, 0.3, depth) * (1 - rock)
  let w = { rock, slush: slush * (1 - 0.5 * pow), ice: ice * (1 - pow), powder: pow * (1 - 0.6 * slush), groomed: m.groomed * (1 - pow) * (1 - ice) * (1 - slush), hard: 0 }
  let s = w.rock + w.slush + w.ice + w.powder + w.groomed; w.hard = Math.max(0, 1 - s); s = Math.max(1, s)
  for (const k of KEYS) { let v = 0; for (const n in w) v += SNOW[n][k] * w[n]; o[k] = v / s }
  o.depth = depth; o.powder = pow; o.groomed = w.groomed / s; o.ice = w.ice / s; o.slush = w.slush / s; o.rock = rock
  let b = 0; for (const n in w) if (w[n] > b) { b = w[n]; o.kind = n } return o
}
// How far the board sinks into loose snow: deep when slow, planing up as speed builds.
export const sinkFor = (depth, speed, load) => depth * lerp(0.5, 0.11, smooth(2, 15, speed)) * clamp(0.75 + 0.25 * load, 0.6, 1.5)
