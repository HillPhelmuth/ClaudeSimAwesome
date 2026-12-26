// The morning's other riders: tracks already in the snow when you arrive, so the hill never looks untouched by people.
// They are ordinary strokes with a time before the start of play, the same on every computer.
import { clamp, perlin, rng, smooth } from '../sim/noise.js'

// [run, how many lines, piste or powder, first and last part of the run]
const LINES = [['backbone', 5, 0, 0, 1], ['longway', 4, 0, 0, 1], ['lantern', 5, 0, 0, 1], ['parkway', 4, 0, 0, 1], ['parkout', 3, 0, 0, 1], ['corvane', 3, 1, 0.004, 0.42], ['eastspine', 2, 1, 0.004, 0.3], ['westface', 2, 1, 0.004, 0.2], ['hush', 2, 1, 0.01, 0.8]]
export function oldTracks(world) {
  const T = world.tracks, G = world.terrain, R = rng(4021), all = []
  const blocked = (x, z) => { let b = false; world.eachSolid(x, z, 2.5, (A, i, tree) => (b = A[i + 2] > 0 && Math.hypot(A[i] - x, A[i + 1] - z) < (tree ? 0.9 : 0.4 + A[i + 2]))); return b }
  LINES.forEach(([id, count, powder, a, b], q) => {
    const r = world.head.routes[id]; if (!r) return; const L = r.line, n = L.length - 1
    for (let k = 0; k < count; k++) {
      // turn size drifts slowly along each rider's line; some carve hard, some barely tip the board
      const wide = powder ? 3 + R() * 2.6 : 2.4 + R() * R() * 6, len = powder ? 17 + R() * 9 : 26 + wide * 5 * (0.8 + R() * 0.5), off = (R() - 0.5) * (powder ? 13 : r.half * 1.1), hard = R(), ph0 = R() * 6.28, s0 = a * n * 8 + R() * 30, s1 = b * n * 8 - R() * 40; let px = null, pz = 0, ph = ph0
      for (let s = s0; s < s1; s += 1.7) {
        const at = (g) => { const f = clamp(g, 0, n - 0.01), i = Math.floor(f), t = f - i; return [L[i][0] + (L[i + 1][0] - L[i][0]) * t, L[i][1] + (L[i + 1][1] - L[i][1]) * t] }, f = s / 8, p = at(f), o = at(f - 2.5), e = at(f + 2.5), l = Math.hypot(e[0] - o[0], e[1] - o[1]) || 1, nx = -(e[1] - o[1]) / l, nz = (e[0] - o[0]) / l; ph += (1.7 / len) * 6.283 * (0.8 + 0.5 * perlin(s / 60, k * 7 + 0.5, 31 + q)); const u = Math.sin(ph) * wide * (0.75 + 0.5 * perlin(s / 90, k * 5 + 0.5, 57 + q)) + off + perlin(s / 170, k * 3 + 0.5, 90 + q) * r.half * 0.8, x = p[0] + nx * u, z = p[1] + nz * u
        if (px !== null) { const m = G.mats(x, z), g = m.groomed, lean = Math.sin(ph), E = Math.abs(lean) ** 0.6 * (0.35 + 0.65 * hard); if (m.rock < 0.4 && !blocked(x, z)) all.push(powder && g < 0.4 ? [px, pz, x, z, 0.3, clamp(m.depth * 0.42, 0.05, 0.3), lean * 0.7, 0.12] : [px, pz, x, z, 0.09 + (1 - E) * 0.17, 0.016 + 0.045 * E, Math.sign(lean) * E, 0.04 + 0.1 * smooth(0.4, 0, E)]) } px = x; pz = z
      }
    }
  })
  // the park has been busy: lines into every kicker and rail with nothing under the airs, zigzags up the pipe walls, scuffed landings
  const F = world.features, P = world.head.park, put = (x0, z0, x1, z1, w, d, e, c) => all.push([x0, z0, x1, z1, w, d, e, c]), swing = () => (R() - 0.5) * 2
  const path = (pts, gaps, sway = 1.2) => { const ph = R() * 6.28, hard = R(), l = 24 + R() * 16; let q = null; for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], n = Math.max(1, Math.round((bz - az) / 1.6)); for (let k = 0; k <= n; k++) { const t = k / n, z = az + (bz - az) * t, e = Math.sin(Math.PI * t) * sway * Math.sin(z / l * 6.28 + ph), x = ax + (bx - ax) * smooth(0, 1, t) + e; if (q && z > q[1] && !gaps.some(([a, b]) => z > a && z < b) && !blocked(x, z)) { const lean = Math.sin((z / l) * 6.28 + ph), E = Math.abs(lean) * (0.3 + 0.6 * hard) * Math.min(1, sway); put(q[0], q[1], x, z, 0.1 + (1 - E) * 0.16, 0.014 + 0.035 * E, Math.sign(lean) * E, 0.05) } q = [x, z] } } }
  const land = (j, r) => [j.z + j.ramp - 0.1, j.z + j.ramp + j.table + j.land * r]
  for (let k = 0; k < 9; k++) { const pts = [[P.x - 20 + swing() * 9, P.z - 14]], gaps = []; for (const j of F.jumps) { if (R() < 0.22) { const s = R() < 0.5 ? -1 : 1; pts.push([j.x + s * (j.w + 5), j.z], [j.x + s * (j.w + 5), j.z + j.ramp + j.table + j.land]); continue } const o = swing() * j.w * 0.24, g = land(j, 0.15 + R() * 0.5); gaps.push(g); pts.push([j.x + o, j.z - 6], [j.x + o * 1.1, g[1] + 4]) } pts.push([P.x - 20 + swing() * 30, P.z + 640]); path(pts, gaps, 2.2) }
  const rails = world.rails.list.filter((r) => r.zone === 'park'); for (let k = 0; k < 7; k++) { const pts = [[P.x - 12 + swing() * 8, P.z - 14]], gaps = []; for (const r of rails) { const a = r.pts[0], b = r.pts.at(-1); if (R() < 0.25) { pts.push([a[0] + (R() < 0.5 ? -4 : 4), a[2]]); continue } gaps.push([a[2] - 0.9, b[2] + 1.2 + R()]); pts.push([a[0] + swing() * 0.12, a[2] - 5], [b[0] + swing() * 0.12, b[2] + 4]) } pts.push([P.x + 8 + swing() * 12, P.z + 650]); path(pts, gaps, 1.6) }
  for (let k = 0; k < 3; k++) path([[P.x - 20 + swing() * 5, P.z - 14], ...F.lines.filter((l) => l.kind === 'ridge').flatMap((l) => [[l.x + swing(), l.z - 100], [l.x + swing() * 0.8, l.z - 4], [l.x + swing(), l.z + 24]])], F.lines.filter((l) => l.kind === 'ridge').map((l) => [l.z + l.ramp - 0.1, l.z + l.ramp + 7 + R() * 4]), 1)
  const p = F.pipe; for (let k = 0; k < 6; k++) { const pts = [[P.x + 10 + swing() * 14, P.z + 6], [p.x + swing() * 2, P.z + 60], [p.x + swing() * 2, P.z + 160]]; let s = R() < 0.5 ? -1 : 1; for (let z = p.z0 - 4 + R() * 10; z < p.z1; z += 17 + R() * 7) { pts.push([p.x + s * (5.5 + R() * 2.6), z]); s = -s } pts.push([p.x + swing() * 6, p.z1 + 30], [P.x + 6 + swing() * 20, P.z + 650]); path(pts, [[P.z + 175.8, P.z + 188 + R() * 5]], 0.4) }
  for (const j of F.jumps) for (let k = 0; k < 16; k++) { const x = j.x + swing() * j.w * 0.55, z = j.z + j.ramp + j.table + j.land * (0.1 + R() * 0.6), a = swing() * 0.7, l = 1.2 + R() * 3.4; put(x, z, x + Math.sin(a) * l, z + Math.cos(a) * l, 0.3 + R() * 0.9, 0.012 + R() * 0.03, swing() * 0.7, 0.35 + R() * 0.5) }
  all.forEach((s, i) => T.add(...s, -9000 + i * 0.05, 3)); return all.length
}
