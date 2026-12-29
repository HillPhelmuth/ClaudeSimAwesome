// What an enemy's eyes can make of you: light on you, what is behind you, what is between, how you move. No visibility number is ever shown.
import { clamp, lerp, smooth } from './noise.js'
import { leaves, trunk } from './solids.js'

// how light cloth and ground look (reflectance), and how well a suit suits the ground: rows suits, columns forest floor, meadow, rock, bare earth
export const SUITS = {
  none: { name: 'Field uniform', lum: 0.13, odd: [0.34, 0.38, 0.45, 0.4], shape: 1, mass: 1.4, hot: 0 }, forest: { name: 'Forest ghillie', lum: 0.075, odd: [0.07, 0.3, 0.42, 0.22], shape: 0.5, mass: 3.2, hot: 0.12 },
  meadow: { name: 'Meadow ghillie', lum: 0.17, odd: [0.28, 0.07, 0.34, 0.2], shape: 0.5, mass: 3.1, hot: 0.12 }, rock: { name: 'Rock ghillie', lum: 0.18, odd: [0.36, 0.3, 0.08, 0.17], shape: 0.55, mass: 2.6, hot: 0.08 },
}
export function groundAt(T, x, z) { const w = T.map(T.wood, x, z), g = T.map(T.grass, x, z), r = T.map(T.rock, x, z), p = T.map(T.path, x, z), f = smooth(0.25, 0.6, w) * (1 - r), m = smooth(0.12, 0.5, g) * (1 - f) * (1 - r) * (1 - p), k = [f, m, r, Math.max(0, 1 - f - m - r)], s = k[0] + k[1] + k[2] + k[3] || 1; return k.map((v) => v / s) }
const LUM = [0.055, 0.1, 0.19, 0.12]
export const groundLum = (k) => k.reduce((s, v, i) => s + v * LUM[i], 0)
// height of the grass that hides a lying man
export const grassHigh = (T, x, z) => { const k = groundAt(T, x, z), g = T.map(T.grass, x, z); return k[1] * 0.42 * smooth(0.1, 0.6, g) + k[0] * 0.22 }
// sunlight reaching a point, 0 to 1, through the same trees that throw the shadows you see
export function sunOn(world, p) { const s = world.sun; if (s.up < 0.01) return 0; const d = s.dir; if (world.T.hit([p[0], p[1] + 0.15, p[2]], d, 2600) !== Infinity) return 0; if (world.solids.ray(p, d, 45, true).length) return 0; const L = leaves(world.woods, p, d, 60); return Math.exp(-1.25 * L) }
// light falling on a point: sun and sky together, roughly in units of a clear noon
export function lightOn(world, p, sun = sunOn(world, p)) { const s = world.sun; return sun * s.power + s.sky * lerp(1, 0.35, world.T.canopy(p[0], p[2])) + (world.lampOn?.(p) ?? 0) }
// how far one can see: metres to a contrast of 2 percent, from fog, rain and haze between two points
export function clearAir(world, a, b) { const w = world.env, d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); let k = 0.00016 * w.haze + w.rain * 0.0016; if (w.fog > 0) { let f = 0; for (let i = 0; i < 6; i++) { const y = lerp(a[1], b[1], (i + 0.5) / 6); f += smooth(w.fogTop + w.fogSoft, w.fogTop - w.fogSoft, y) / 6 } k += w.fog * f } for (const s of world.smokes) { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], u = clamp(((s.p[0] - a[0]) * dx + (s.p[1] - a[1]) * dy + (s.p[2] - a[2]) * dz) / (d * d)), q = Math.hypot(a[0] + dx * u - s.p[0], a[1] + dy * u - s.p[1], a[2] + dz * u - s.p[2]); if (q < s.r) k += ((s.r - q) / s.r) * s.thick * 9 / Math.max(d, 1) } return Math.exp(-k * d) }
// share of a body that a line from the eye reaches. b: { p, stance, lean }
const POINTS = { prone: [[0, 0.16], [0, 0.3]], sit: [[0, 0.25], [0, 0.6], [0, 0.95]], kneel: [[0, 0.3], [0, 0.75], [0, 1.15]], stand: [[0, 0.4], [0, 1], [0, 1.4], [0, 1.68]], crouch: [[0, 0.3], [0, 0.65], [0, 1]] }
export const AREA = { prone: 0.13, sit: 0.42, kneel: 0.48, stand: 0.68, crouch: 0.45 }
export function exposed(world, eye, b, grass = true) {
  const pts = POINTS[b.stance] ?? POINTS.stand, T = world.T; let s = 0; for (const [, h] of pts) { const q = [b.p[0], b.p[1] + h, b.p[2]], d = [q[0] - eye[0], q[1] - eye[1], q[2] - eye[2]], L = Math.hypot(...d) || 1, u = d.map((v) => v / L); if (!T.sees(eye, q)) continue; if (!world.solids.clear(eye, q)) continue; if (trunk(world.woods, eye, u, L - 0.3)) continue; let k = Math.exp(-1.5 * leaves(world.woods, eye, u, L)); if (grass) { const g = grassHigh(T, b.p[0] - u[0] * 1.2, b.p[2] - u[2] * 1.2), rise = Math.max(0.02, -u[1]), over = h + rise * 1.5; k *= lerp(0.12, 1, smooth(g * 0.55, g * 1.25 + 0.02, over)) } s += k } return s / pts.length
}
// strength of the picture of one person in another's eye, before looking time. who: { p, eye, mag }, b: { p, stance, suit, plants, speed, height }
export function strength(world, who, b, seen = exposed(world, who.eye, b)) {
  if (seen < 0.01) return 0; const T = world.T, e = who.eye, c = [b.p[0], b.p[1] + 0.4, b.p[2]], d = Math.hypot(c[0] - e[0], c[1] - e[1], c[2] - e[2]), u = [(c[0] - e[0]) / d, (c[1] - e[1]) / d, (c[2] - e[2]) / d], S = SUITS[b.suit] ?? SUITS.none, k = groundAt(T, b.p[0], b.p[2]), green = clamp(b.plants ?? 0)
  // what is behind: open sky, or ground lit by the same sun
  const beyond = T.hit([c[0] + u[0] * 1.5, c[1] + u[1] * 1.5 + 0.1, c[2] + u[2] * 1.5], u, 900); let back, sky = 0; if (beyond === Infinity) { back = world.sun.sky * 0.9 + 0.05; sky = 1 } else { const q = [c[0] + u[0] * (1.5 + beyond), 0, c[2] + u[2] * (1.5 + beyond)]; q[1] = T.height(q[0], q[2]) + 0.2; back = lightOn(world, q) * groundLum(groundAt(T, q[0], q[2])) }
  const me = lightOn(world, c) * lerp(S.lum, groundLum(k), 0.35 + 0.45 * green), lum = Math.abs(me - back) / (back + me * 0.5 + 0.0015), odd = k.reduce((s, v, i) => s + v * S.odd[i], 0) * lerp(1, 0.6, green) * (sky ? 2 : 1), sig = Math.hypot(Math.min(lum, 1.6) * 0.5, odd) * lerp(S.shape, 1, sky * 0.7) * clearAir(world, e, c)
  const size = (Math.sqrt((AREA[b.stance] ?? 0.6) * seen) / d) * 1000 * (who.mag ?? 1), dim = smooth(0.0002, 0.06, lightOn(world, c)), stir = 1 + Math.min(1.6, (b.speed ?? 0) * 0.95) * 1.5; return sig * size * lerp(0.12, 1, dim) * stir
}
// chance per second of picking it out once it is that strong
export const rate = (v) => 0.42 * Math.pow(Math.max(0, v - 0.13), 1.45)
// sun caught by the front glass: the sun must stand before the lens and the watcher near the line of aim
export function glint(world, eye, from, dir, hood) { if (world.sun.up < 0.03 || hood) return 0; const s = world.sun.dir, a = dir[0] * s[0] + dir[1] * s[1] + dir[2] * s[2]; if (a < 0.5) return 0; const d = [eye[0] - from[0], eye[1] - from[1], eye[2] - from[2]], L = Math.hypot(...d), c = (d[0] * dir[0] + d[1] * dir[1] + d[2] * dir[2]) / L; return c < 0.985 ? 0 : smooth(0.985, 0.998, c) * smooth(0.5, 0.85, a) * sunOn(world, from) * world.sun.power }
