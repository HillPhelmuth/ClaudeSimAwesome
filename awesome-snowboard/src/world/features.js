// Everything built on the mountain: jumps, pipe, stairs and terraces as 25 cm height offsets; rails, ledges and walls as objects.
import { clamp, lerp, rng, smooth } from '../sim/noise.js'

const C = 0.25
const ATLAS_W = 1664

// A kicker with deck and landing. d runs down the hill from the start of the ramp, l is sideways.
function jump(d, l, { w, H, ramp, table, land, deck = 0.82, wide = 1.6 }) {
  const side = (half, h) => 1 - smooth(half, half + 0.5 + Math.abs(h) * 0.9, Math.abs(l)), Hd = H * deck
  if (d < 0 || d > ramp + table + land) return 0
  if (d < ramp) { const h = H * Math.pow(d / ramp, 1.8); return Math.max(h * side(w / 2, h), Hd * smooth(0.45, 1, d / ramp) * side((w * wide) / 2, Hd) * (Math.abs(l) > w / 2 + 0.4 ? 1 : 0)) }
  const e = d - ramp - table
  if (e < 0) return Hd * side((w * wide) / 2, Hd)
  const t = e / land, h = Hd * (1 - t) * (1 - 0.35 * t * (1 - t)) * smooth(1.0, 0.86, t); return h * side((w * wide) / 2 + 1, Hd)
}
const JUMPS = [
  { name: 'Small', z: 44, w: 5, H: 1.1, ramp: 5, table: 5, land: 9 },
  { name: 'Medium', z: 132, w: 6, H: 1.9, ramp: 7.5, table: 9, land: 14 },
  { name: 'Large', z: 252, w: 7, H: 2.9, ramp: 10.5, table: 14, land: 21 },
  { name: 'Pro', z: 418, w: 8, H: 3.8, ramp: 13, table: 19, land: 28 },
].map((j) => ({ ...j, x: -45 }))
// line of rails and boxes: along the park at x offset 6
const JIBS = [
  { z: 60, len: 8, kind: 'box', h0: 0.35, h1: 0.35 }, { z: 118, len: 10, kind: 'round', h0: 0.55, h1: 0.55 }, { z: 184, len: 12, kind: 'round', h0: 0.6, h1: 0.75, kink: 0.25 },
  { z: 256, len: 10, kind: 'box', h0: 0.45, h1: 0.45, arch: 0.55 }, { z: 330, len: 13, kind: 'flat', h0: 0.8, h1: 0.6 }, { z: 410, len: 16, kind: 'round', h0: 0.65, h1: 0.8, kink: 0.35 }, { z: 500, len: 9, kind: 'box', h0: 0.9, h1: 0.4 },
].map((j) => ({ ...j, x: 6 }))
// large shapes under the park, baked into the hill: raised banks on both sides and wooded ridges between the lanes
export const PARK_X = { spine: -19 }, SPINES = [[84, 196], [292, 398], [484, 592]]
export const PARK_ISLES = [[27, 106, 30, 5.6, 1.7], [27, 205, 20, 5, 1.5], [24, 474, 22, 5.6, 1.8], [54, 548, 28, 7.5, 2.3], [30, 620, 20, 5.5, 1.6]] // x, z, half length, half width, height
export const onIsle = (lx, lz) => { let e = 0; for (const [x, z, L, w] of PARK_ISLES) e = Math.max(e, 1 - smooth(0.45, 1.25, Math.hypot((lz - z) / L, (lx - x) / w))); return e }
export function parkGround(lx, lz) {
  let h = 0; for (const [a, b] of SPINES) h = Math.max(h, 2.7 * smooth(a - 18, a + 12, lz) * (1 - smooth(b - 1, b + 7, lz)) * (1 - smooth(3, 10, Math.abs(lx - PARK_X.spine))))
  for (const [x, z, L, w, H] of PARK_ISLES) h = Math.max(h, H * (1 - smooth(0.45, 1.25, Math.hypot((lz - z) / L, (lx - x) / w))))
  const end = smooth(-20, 40, lz) * (1 - smooth(600, 660, lz)); return h + end * (7.6 * smooth(-60, -94, lx) * (0.78 + 0.22 * Math.sin(lz / 44 + 0.6)) + 6.4 * smooth(76, 104, lx) * (0.78 + 0.22 * Math.sin(lz / 53 + 2)))
}
// other ways down the park: a kicker off the end of each ridge, and side hits that throw you off the left bank
const c30 = Math.cos(0.5), s30 = Math.sin(0.5)
const LINES = [...SPINES.map(([, b], i) => ({ name: ['First ridge', 'Second ridge', 'Last ridge'][i], kind: 'ridge', x: PARK_X.spine, z: b - 6.5, ux: 0, uz: 1, w: 4.4, H: 1.05 + i * 0.12, ramp: 6.5, table: 1.4, land: 6, deck: 0.6 })), ...[[-66, 184], [-67, 342]].map(([x, z], i) => ({ name: i ? 'Upper side hit' : 'Side hit', kind: 'hip', x, z, ux: s30, uz: c30, w: 4, H: 1.35, ramp: 6, table: 1, land: 4.5, deck: 0.7 }))]
const PIPE = { x: 48, z0: 250, z1: 424, flat: 3.2, R: 5.2, up: 3.4, dig: 1.8 }

function parkDelta(lx, lz) {
  let h = 0
  for (const j of JUMPS) h = Math.max(h, jump(lz - j.z, lx - j.x, j))
  for (const j of LINES) { const dx = lx - j.x, dz = lz - j.z; if (dx * dx + dz * dz < 400) h = Math.max(h, jump(dx * j.ux + dz * j.uz, -dx * j.uz + dz * j.ux, j)) }
  for (const j of JIBS) h = Math.max(h, jump(lz - (j.z - 3.2), lx - j.x, { w: 2.2, H: Math.max(0.32, j.h0 * 0.8), ramp: 2.4, table: 0.1, land: 0.5, wide: 1.15 }))
  if (lx > 30 && lx < 68) {
    if (lz > 40 && lz < 40 + 14 * 6) h += 0.75 * Math.sin(((lz - 40) / 14) * Math.PI * 2 - Math.PI / 2) * smooth(9, 5, Math.abs(lx - 48)) + 0.75 * smooth(9, 5, Math.abs(lx - 48))
    h = Math.max(h, jump(lz - 168, lx - 48, { w: 7, H: 2.1, ramp: 8, table: 7, land: 16 }))
  }
  const { x, z0, z1, flat, R, up, dig } = PIPE, c = Math.abs(lx - x)
  if (lz > z0 - 20 && lz < z1 + 34 && c < 24) {
    const in0 = smooth(z0 - 14, z0 + 4, lz), wall = in0 * (1 - smooth(z1 - 2, z1 + 6, lz)), floor = in0 * (1 - smooth(z1, z1 + 30, lz))
    const rise = c < flat ? 0 : c < flat + R - 0.12 ? R - Math.sqrt(Math.max(0, R * R - (c - flat) ** 2)) : 1e3
    const inner = Math.min(-dig * floor + rise, up * wall), outer = up * wall * (1 - smooth(flat + R + 3, flat + R + 11, c)); h += c < flat + R + 3 ? Math.min(inner, up * wall) : outer
  }
  return h
}

// Village: each terrace cancels the hill's fall until it ends in a stair set and a drop.
export const TERRACES = [
  { x0: 112, x1: 224, z0: 2744, z1: 2774, stairs: [{ x: 150, w: 7, len: 5.2 }, { x: 196, w: 5, len: 4.6 }] },
  { x0: 92, x1: 214, z0: 2804, z1: 2842, stairs: [{ x: 128, w: 8, len: 6.4 }, { x: 178, w: 6, len: 6.4, landing: true }] },
  { x0: 72, x1: 250, z0: 2924, z1: 2954, stairs: [{ x: 110, w: 8, len: 5.4 }] },
]
const ROAD = { z0: 2886, z1: 2896 }
function villageDelta(x, z, grade) {
  let h = 0
  for (const t of TERRACES) {
    const top = grade * (t.z1 - t.z0), ex = 1 - smooth(t.x0 - 7, t.x0, x) + smooth(t.x1, t.x1 + 7, x); if (ex >= 1) continue
    let d = 0
    if (z >= t.z0 && z <= t.z1) d = grade * (z - t.z0)
    else if (z > t.z1) for (const s of t.stairs) if (Math.abs(x - s.x) < s.w / 2 + 0.6 && z < t.z1 + s.len) {
      let q = (z - t.z1) / s.len; if (s.landing) q = q < 0.4 ? q * 1.25 : q < 0.6 ? 0.5 : 0.5 + (q - 0.6) * 1.25
      const n = Math.round(top / 0.16), step = Math.abs(x - s.x) < s.w / 2 ? 1 - Math.floor(q * n + 1) / n : 1 - q + 0.16; d = Math.max(d, top * clamp(lerp(step, 1 - q, 0.35)))
    }
    h = Math.max(h, d * (1 - ex))
  }
  // plowed road with banks, a kicker to clear it and a landing pile
  const bank = Math.exp(-(((z - ROAD.z0 + 1.6) / 1.1) ** 2)) + Math.exp(-(((z - ROAD.z1 - 1.6) / 1.1) ** 2)); h += bank * 0.8 * (1 - Math.exp(-(((x - 150) / 9) ** 2))) - 0.14 * smooth(ROAD.z0 - 0.4, ROAD.z0 + 0.4, z) * smooth(ROAD.z1 + 0.4, ROAD.z1 - 0.4, z)
  h = Math.max(h, jump(z - 2874, x - 150, { w: 6, H: 2.3, ramp: 9, table: 0.2, land: 0.6 })); if (z > ROAD.z1 && z < 2922) h = Math.max(h, 1.7 * smooth(ROAD.z1 + 0.5, ROAD.z1 + 3, z) * smooth(2920, ROAD.z1 + 3, z) * smooth(9, 5.5, Math.abs(x - 150)))
  // banked snow against the brewery wall: a quarter pipe you can ride up
  { const c = 236 - x; if (c > 0 && c < 6.2 && z > 2802 && z < 2826) h = Math.max(h, (5 - Math.sqrt(Math.max(0, 25 - (6.2 - c) ** 2 * 0.62))) * smooth(2802, 2805, z) * smooth(2826, 2823, z)) }
  // winch run-up kicker on the lower terrace, pointing east
  h += jump(x - 150, z - 2938, { w: 3.4, H: 1.0, ramp: 4.2, table: 0.1, land: 0.4 })
  return h
}

export function buildFeatures(head, base) {
  const P = head.park, V = head.village, patches = [], stamps = []
  const place = (x0, z0, w, h, ax, ay, fn) => { patches.push({ x0, z0, w, h, cell: C, ax, ay }); stamps.push(fn) }
  place(P.x0, P.z0, 640, 2720, 0, 0, (x, z) => parkDelta(x - P.x, z - P.z))
  place(V.x0, V.z0, 1024, 1024, 640, 0, (x, z) => villageDelta(x, z, V.grade))
  // backcountry booters: on natural lines, where the hill below is steep enough to land on
  const booters = [], R = rng(41), taken = [[P.x, P.z + 320, 460], [168, 2850, 260]]
  for (const id of ['corvane', 'westface', 'eastspine', 'hush']) {
    const L = head.routes[id].line; let n = 0
    for (let i = 24; i < L.length - 12 && n < 4; i++) {
      const [x, z] = L[i], dx = L[i + 3][0] - L[i - 3][0], dz = L[i + 3][1] - L[i - 3][1], l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, g = (a) => base(x + ux * a, z + uz * a)
      const before = (g(-22) - g(0)) / 22, after = (g(8) - g(34)) / 26; if (before < 0.2 || before > 0.55 || after < 0.42 || after > 0.75) continue
      if (taken.some(([a, b, r]) => Math.hypot(a - x, b - z) < r) || R() < 0.3) continue
      const H = 1.3 + R() * 1.1, ramp = 6.5 + H, x0 = Math.round((x - 20) / C) * C, z0 = Math.round((z - 20) / C) * C, q = booters.length
      taken.push([x, z, 150]); booters.push({ x, z, ux, uz, H, ramp, route: id }); n++; i += 14
      place(x0, z0, 160, 160, 640 + (q % 6) * 160, 1024 + Math.floor(q / 6) * 160, (px, pz) => { const a = (px - x) * ux + (pz - z) * uz, b = -(px - x) * uz + (pz - z) * ux; return jump(a + ramp, b, { w: 5.5, H, ramp, table: 1.2, land: 3.5, deck: 0.7 }) })
    }
  }
  const hgt = 2720, data = new Float32Array(ATLAS_W * hgt)
  patches.forEach((p, q) => { const f = stamps[q]; for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) data[p.ax + i + (p.ay + j) * ATLAS_W] = f(p.x0 + (i + 0.5) * C, p.z0 + (j + 0.5) * C) })
  return { patches, atlas: { w: ATLAS_W, h: hgt, data }, booters, jumps: JUMPS.map((j) => ({ ...j, x: P.x + j.x, z: P.z + j.z })), lines: LINES.map((j) => ({ ...j, x: P.x + j.x, z: P.z + j.z })), pipe: { ...PIPE, x: P.x + PIPE.x, z0: P.z + PIPE.z0, z1: P.z + PIPE.z1 } }
}

// Grindable lines. pts are the top of the metal; kind sets the look, sound and balance.
export function buildRails(head, T) {
  const P = head.park, rails = [], add = (r) => { r.id = rails.length; r.len = [0]; for (let i = 1; i < r.pts.length; i++) r.len.push(r.len[i - 1] + Math.hypot(...r.pts[i].map((v, k) => v - r.pts[i - 1][k]))); rails.push(r) }
  const line = (kind, x0, z0, x1, z1, h0, h1, o = {}) => {
    const n = o.n ?? 1, a = T.height(x0, z0) + h0, b = T.height(x1, z1) + h1, pts = []
    for (let i = 0; i <= n; i++) { const t = i / n; let y = lerp(a, b, t); if (o.arch) y += o.arch * 4 * t * (1 - t); if (o.kink) y += o.kink * (t < 0.5 ? smooth(0, 0.5, t) : 1) * (t > 0.62 ? 1 - smooth(0.62, 1, t) : 1); pts.push([lerp(x0, x1, t), y, lerp(z0, z1, t)]) }
    add({ kind, w: kind === 'box' ? 0.5 : kind === 'ledge' ? 0.7 : kind === 'flat' ? 0.09 : 0.06, pts, zone: o.zone ?? 'park' })
  }
  for (const j of JIBS) line(j.kind, P.x + j.x, P.z + j.z, P.x + j.x, P.z + j.z + j.len, j.h0, j.h1, { arch: j.arch, kink: j.kink, n: j.arch || j.kink ? 10 : 1 })
  // village: handrails down the stairs, ledges beside them
  const v = { zone: 'village' }
  for (const t of TERRACES) for (const s of t.stairs) {
    const z0 = t.z1 - 1.2, z1 = t.z1 + s.len + 1.4
    if (s.landing) { const a = T.height(s.x, z0) + 0.85, m = t.z1 + s.len * 0.4, m2 = t.z1 + s.len * 0.6, y = (z, h) => T.height(s.x, z) + h; add({ kind: 'round', w: 0.06, zone: 'village', pts: [[s.x, a, z0], [s.x, a - 0.05, t.z1], [s.x, y(m + 0.3, 0.85), m], [s.x, y(m2 - 0.3, 0.85), m2], [s.x, y(z1, 0.8), z1]] }) }
    else line('round', s.x, z0, s.x, z1, 0.85, 0.8, v)
    line('ledge', s.x - s.w / 2 - 1.1, z0 - 1.5, s.x - s.w / 2 - 1.1, z1 - 0.6, 0.5, 0.75, v)
  }
  { const y = T.height(156, 2938) + 0.62; add({ kind: 'flat', w: 0.09, zone: 'village', pts: [[156.4, y, 2938], [170, y - 0.1, 2938]] }) } // winch rail
  line('ledge', 128, 2812, 128, 2826, 0.5, 0.5, v); line('flat', 104, 2750, 104, 2762, 0.5, 0.5, v)
  return rails
}

// Buildings are solid boxes: x, z centre, size, height above the snow, roof kind.
export const BUILDINGS = [
  { id: 'lodge', x: 78, z: 2752, w: 34, d: 18, h: 9, roof: 'gable', wall: 'planks' }, { id: 'brewery', x: 250, z: 2814, w: 28, d: 30, h: 11, roof: 'flat', wall: 'brick' },
  { id: 'hotel', x: 262, z: 2752, w: 30, d: 34, h: 16, roof: 'gable', wall: 'plaster' }, { id: 'shop', x: 62, z: 2806, w: 22, d: 16, h: 6.5, roof: 'gable', wall: 'plaster' }, { id: 'chalet1', x: 58, z: 2850, w: 14, d: 12, h: 7, roof: 'gable', wall: 'planks' },
  { id: 'chalet2', x: 66, z: 2912, w: 15, d: 12, h: 7, roof: 'gable', wall: 'planks' }, { id: 'garage', x: 268, z: 2872, w: 22, d: 14, h: 5, roof: 'flat', wall: 'concrete' }, { id: 'chalet3', x: 274, z: 2926, w: 16, d: 14, h: 8, roof: 'gable', wall: 'planks' },
  { id: 'chalet4', x: 226, z: 2908, w: 13, d: 11, h: 6.5, roof: 'gable', wall: 'planks' }, { id: 'chapel', x: 100, z: 2966, w: 10, d: 16, h: 9, roof: 'gable', wall: 'plaster', spire: 1 }, { id: 'chalet5', x: 196, z: 2966, w: 16, d: 12, h: 7, roof: 'gable', wall: 'planks' },
  { id: 'c6', x: 220, z: 2784, w: 11, d: 10, h: 7.5, roof: 'gable', wall: 'plaster' }, { id: 'c7', x: 206, z: 2866, w: 14, d: 10, h: 7, roof: 'gable', wall: 'planks' }, { id: 'c8', x: 100, z: 2866, w: 13, d: 11, h: 8.5, roof: 'gable', wall: 'plaster' }, { id: 'c9', x: 34, z: 2776, w: 14, d: 13, h: 9, roof: 'gable', wall: 'planks' }, { id: 'c10', x: 30, z: 2830, w: 13, d: 15, h: 8, roof: 'gable', wall: 'plaster' },
  { id: 'c11', x: 32, z: 2880, w: 15, d: 12, h: 7, roof: 'gable', wall: 'planks' }, { id: 'c12', x: 34, z: 2944, w: 14, d: 14, h: 10, roof: 'gable', wall: 'plaster' }, { id: 'c13', x: 304, z: 2780, w: 16, d: 14, h: 11, roof: 'gable', wall: 'plaster' }, { id: 'c14', x: 306, z: 2836, w: 14, d: 16, h: 9, roof: 'gable', wall: 'planks' }, { id: 'c15', x: 312, z: 2900, w: 15, d: 12, h: 8, roof: 'gable', wall: 'plaster' },
  { id: 'c16', x: 62, z: 2992, w: 16, d: 12, h: 8, roof: 'gable', wall: 'planks' }, { id: 'c17', x: 140, z: 3000, w: 17, d: 13, h: 10, roof: 'gable', wall: 'plaster' }, { id: 'c18', x: 176, z: 3014, w: 14, d: 12, h: 7, roof: 'gable', wall: 'planks' }, { id: 'c19', x: 226, z: 2998, w: 15, d: 14, h: 9.5, roof: 'gable', wall: 'plaster' }, { id: 'c20', x: 268, z: 2978, w: 18, d: 13, h: 9, roof: 'gable', wall: 'planks' }, { id: 'c21', x: 100, z: 3032, w: 15, d: 12, h: 8, roof: 'gable', wall: 'planks' },
]
export const WINCHES = [{ id: 'terrace', name: 'Terrace rail winch', from: [96, 2938], to: [155, 2938], speed: 9.2 }, { id: 'road', name: 'Road gap winch', from: [150, 2847], to: [150, 2873], speed: 11.5 }]
export { smooth }
