// Where the lamps, signs and other furniture stand. Shared by the simulation (posts are solid) and the scenery.
import { TERRACES } from './features.js'

// kind: 'street' warm lantern, 'flood' tall cold light over the park and stations
export function lampPosts(head, lifts, T) {
  const P = head.park, out = [], add = (x, z, h, kind, yaw = 0) => out.push({ x, z, y: T.height(x, z), h, kind, yaw })
  for (const z of [30, 150, 270, 400, 520]) { add(P.x - 71, P.z + z, 11, 'flood', Math.PI / 2); add(P.x + 27, P.z + z + 40, 11, 'flood', -Math.PI / 2) }
  for (const t of TERRACES) for (let x = t.x0 + 8; x < t.x1 - 4; x += 27) if (t.stairs.every((s) => Math.abs(x - s.x) > s.w / 2 + 3)) add(x, t.z0 + 2.5, 4.4, 'street')
  for (const x of [60, 92, 122, 178, 212, 246, 282]) add(x, 2884.4, 4.8, 'street'); for (const x of [76, 108, 192, 230, 264]) add(x, 2898.4, 4.8, 'street')
  for (const l of lifts) for (const [a, s] of [[-3, 1], [l.D + 9, 0.9]]) add(l.from[0] + l.d[0] * a + l.r[0] * 6.4 * s, l.from[1] + l.d[1] * a + l.r[1] * 6.4 * s, 7, 'flood', Math.atan2(l.r[0] * -s, l.r[1] * -s))
  // hand-lit lanterns down both sides of the Lantern Run
  const L = head.routes.lantern.line; for (let i = 7, s = 1; i < L.length - 9; i += 6, s = -s) { const q = edge(head, T, L, i, s, 1.6); if (q) add(q.x, q.z, 3.1, 'lantern', q.yaw) }
  return out
}
// first point beside a run that the groomer never reaches
function edge(head, T, L, i, s, more) {
  const [x, z] = L[i], a = L[i - 2], b = L[i + 2], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l; for (let o = 10; o < 46; o++) if (T.mats(x - uz * o * s, z + ux * o * s).groomed < 0.25) return { x: x - uz * (o + more) * s, z: z + ux * (o + more) * s, ux, uz, nx: -uz * s, nz: ux * s, yaw: Math.atan2(uz * s, -ux * s), o: o + more }; return null
}
// slatted snow fences along the exposed Backbone, and banner walls round the outside of the Long Way's bends
export function barriers(head, T) {
  const out = [], B = head.routes.backbone.line; for (let i = 16, s = 1; i < B.length * 0.62; i += 31, s = -s) { const q = edge(head, T, B, i, s, 9); if (q && T.mats(q.x, q.z).rock < 0.4) out.push({ kind: 'fence', pts: Array.from({ length: 9 }, (_, k) => [q.x + (q.ux * 0.92 + q.nx * 0.39) * (k - 4) * 2.4, q.z + (q.uz * 0.92 + q.nz * 0.39) * (k - 4) * 2.4]) }) }
  for (const id of ['longway', 'parkway']) { const L = head.routes[id].line, turn = L.map((p, i) => { const a = L[Math.max(0, i - 6)], b = L[Math.min(L.length - 1, i + 6)], x1 = p[0] - a[0], z1 = p[1] - a[1], x2 = b[0] - p[0], z2 = b[1] - p[1]; return (x1 * z2 - z1 * x2) / (Math.hypot(x1, z1) * Math.hypot(x2, z2) || 1) }); let last = -99
    for (let i = 14; i < L.length - 14; i++) { const k = turn[i], m = Math.abs(k); if (m < 0.3 || i - last < 26 || Math.abs(turn[i - 1]) > m || Math.abs(turn[i + 1]) > m) continue; last = i; const s = -Math.sign(k), pts = []; for (let q = -3; q <= 3; q += 0.5) { const f = Math.floor(i + q), t = i + q - f, a = edge(head, T, L, f, s, 2.5), b = edge(head, T, L, f + 1, s, 2.5); if (a && b) pts.push([a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t]) } if (pts.length > 6) out.push({ kind: 'wall', side: s, pts }) } }
  return out
}
// huts beside each lift station, as circles for collision
export const huts = (lifts) => lifts.flatMap((l) => [[4, -8.4], [l.D + 9, -4.6]].map(([a, s]) => ({ x: l.from[0] + l.d[0] * a + l.r[0] * s, z: l.from[1] + l.d[1] * a + l.r[1] * s, yaw: Math.atan2(l.r[0], l.r[1]), lift: l.id })))
