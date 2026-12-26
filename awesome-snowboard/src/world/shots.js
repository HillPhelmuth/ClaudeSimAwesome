// Finds where a picture of a rider can be taken: open, fairly level snow to stand on, a camera with nothing at all between
// the two, and something worth looking at behind them. Pure geometry, so the tests can check every scene.
import { clamp } from '../sim/noise.js'
import { BUILDINGS } from './features.js'
import { sunAt } from './sun.js'

export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const CROWN = [3.1, 2.6, 2.9, 1.8, 2.6, 1.05, 1.9] // how far each kind of tree reaches sideways, for a tree of size 1

// how far the nearest branch, rock, post or wall is from the straight line between two points on the ground
export function clearance(world, x0, z0, x1, z1) {
  const dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz || 1e-6, far = (x, z) => { const t = clamp(((x - x0) * dx + (z - z0) * dz) / l2); return Math.hypot(x - x0 - dx * t, z - z0 - dz * t) }; let gap = 12
  world.eachSolid((x0 + x1) / 2, (z0 + z1) / 2, Math.sqrt(l2) / 2 + 7, (A, i, tree) => { if (A[i + 2] > 0) gap = Math.min(gap, far(A[i], A[i + 1]) - A[i + 2] * (tree ? CROWN[A[i + 3]] ?? 3 : 1.1)); return false })
  for (const p of world.poles) gap = Math.min(gap, far(p.x, p.z) - p.r - 0.4); for (const l of world.lifts.list) for (const e of [l.from, l.to ?? l.from]) gap = Math.min(gap, far(e[0], e[1]) - 7)
  for (let k = 0; k <= 4; k++) { const x = x0 + (dx * k) / 4, z = z0 + (dz * k) / 4; for (const b of BUILDINGS) gap = Math.min(gap, Math.max(Math.abs(x - b.x) - b.w / 2, Math.abs(z - b.z) - b.d / 2) - 0.8) }
  for (const r of world.rails.list) for (const p of r.pts) gap = Math.min(gap, far(p[0], p[2]) - 0.6); return gap
}
// the lowest the line from lens to boots passes over the snow
export function overSnow(world, c, p) { let g = c[1] - world.terrain.height(c[0], c[2]); for (let k = 1; k < 8; k++) { const t = k / 8, x = c[0] + (p[0] - c[0]) * t, z = c[2] + (p[2] - c[2]) * t; g = Math.min(g, c[1] + (p[1] + 0.35 - c[1]) * t - world.terrain.height(x, z)) } return g }

// is this spot in direct sun, with no ridge in the way?
export function sunlit(world, p, sun) { if (sun[1] < 0.01) return false; for (let r = 4; r < 5200; r *= 1.22) if (world.terrain.height(p[0] + sun[0] * r, p[2] + sun[2] * r) > p[1] + 0.9 + sun[1] * r) return false; return true }

// o: x, z where to look; R how far to roam; d, h distance and height of the lens; yaw and spread the directions allowed;
// sun its bearing; side how far off centre the rider stands (radians, positive to the right of the picture)
export function findShot(world, o) {
  const T = world.terrain, { x, z, R = 24, d = 4.3, h = 1.15, side = 0.27, yaw = null, spread = Math.PI } = o, n = [0, 1, 0], N = o.dirs ?? 24, step = o.step ?? 6; let best = null
  for (let i = -Math.floor(R / step); i <= R / step; i++) for (let j = -Math.floor(R / step); j <= R / step; j++) {
    const px = x + i * step, pz = z + j * step; if (Math.hypot(i, j) * step > R || Math.abs(px) > 3900 || Math.abs(pz) > 3900) continue; T.normal(px, pz, n, 2); if (n[1] < (o.flat ?? 0.95)) continue; const m = T.mats(px, pz); if (m.rock > 0.25) continue; const py = T.height(px, pz); if (clearance(world, px, pz, px, pz) < 1.2) continue; const lit = !o.sun || sunlit(world, [px, py, pz], o.sun); if (o.lit && !lit) continue; const sunny = lit ? 0.9 : 0
    for (let k = 0; k < N; k++) {
      const a = yaw === null ? (k / N) * Math.PI * 2 : yaw + ((k + 0.5) / N - 0.5) * 2 * spread, cx = px - Math.sin(a) * d, cz = pz - Math.cos(a) * d, cy = Math.max(py + h, T.height(cx, cz) + 0.75); if (cy > py + h + 0.9 || overSnow(world, [cx, cy, cz], [px, py, pz]) < 0.18) continue
      const mid = a + side; let s = sunny - Math.abs(cy - py - h) * 1.2 - (1 - n[1]) * 8 - (Math.hypot(i, j) * step) / R * 0.25
      for (let q = -2; q <= 2; q++) { const b = mid + q * 0.24, sx = Math.sin(b), sz = Math.cos(b); let near = -1, sky = -1; for (const r of [10, 20, 40, 80, 160, 320, 640, 1300, 2600, 5200]) { const e = Math.atan2(T.height(cx + sx * r, cz + sz * r) - cy, r); if (r <= 200) near = Math.max(near, e); else sky = Math.max(sky, e) } s -= Math.max(0, near + 0.04) * 5; s += Math.min(0.25, Math.max(0, -near)) * 1.6 + 0.4 * (1 - Math.min(2, Math.abs(sky - 0.07) * 9)) }
      if (o.sun) { const g = Math.abs(wrap(Math.atan2(o.sun[0], o.sun[2]) - mid)); s += 1.1 * (1 - Math.abs(g - 1.25)) - (g < 0.6 ? 1.5 : 0) } if (o.want !== undefined) s -= Math.abs(wrap(o.want - mid)) * 1.3
      if (best && s <= best.score) continue; const gap = clearance(world, cx, cz, px, pz); if (gap < (o.gap ?? 0.8)) continue; best = { p: [px, py, pz], cam: [cx, cy, cz], a, mid, score: s, gap, tilt: o.tilt ?? 0 }
    }
  }
  return best
}

// the same, asking for less and less until something fits, so there is always a picture
export function scene(world, o) { const y = world.terrain.height(o.x, o.z), a = o.want ?? 0, d = o.d ?? 5; return findShot(world, o) ?? findShot(world, { ...o, lit: false, flat: 0.82, R: (o.R ?? 24) * 2 }) ?? { p: [o.x, y, o.z], cam: [o.x - Math.sin(a) * d, y + 2.4, o.z - Math.cos(a) * d], a, mid: a + 0.27, tilt: -0.08, score: -9, gap: 0 } }
// each scene the menu can show. The first is the title picture, with its own hour of the day; the rest are live views of a place.
export function scenes(world) {
  const H = world.head, P = H.park, along = (id, i, k = 6) => { const L = H.routes[id].line, a = L[i], b = L[Math.min(L.length - 1, i + k)]; return { x: a[0], z: a[1], want: Math.atan2(b[0] - a[0], b[1] - a[1]) } }
  const sun = sunAt(17.15), line = { d: 6, h: 2.3, tilt: -0.13, flat: 0.86 }, S = {
    home: { x: -1900, z: -340, R: 14, lit: true },
    corvane: { ...along('corvane', 2), ...line, R: 40 }, westface: { ...along('westface', 2), ...line, R: 40 }, eastspine: { ...along('eastspine', 2), ...line, R: 40 }, hush: { x: -318, z: 1329, want: 0.2, R: 40, d: 4.8, h: 1.7, gap: 0.3, tilt: -0.03, flat: 0.9 },
    top: { ...along('backbone', 9), R: 24, d: 5.5, h: 1.9, flat: 0.88, tilt: -0.09 }, longway: { ...along('longway', 58), R: 24, d: 5.5, h: 1.9, flat: 0.86, tilt: -0.09 }, mid: { ...along('lantern', 22), R: 24, d: 5.5, h: 1.9, tilt: -0.07, hour: 18.62 }, base: { x: 160, z: 2660, want: 0, R: 30, d: 5, h: 1.8, tilt: -0.03 },
    park: { x: P.x - 24, z: P.z + 316, want: 0.1, R: 6, step: 2, d: 5.8, h: 2.8, tilt: -0.07 }, village: { x: 170, z: 2781, want: 0.75, R: 6, step: 2, d: 5.2, h: 1.9, tilt: 0, hour: 18.68 },
  }; for (const [k, o] of Object.entries(S)) { o.sun = sun; if (k !== 'home') o.side ??= 0.17 } return S
}
