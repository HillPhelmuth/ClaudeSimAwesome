import { TOWERS } from '../content/towers.js'
import { findGrapple } from '../sim/hero.js'
import { J, along, limb } from './batch.js'
import { shape } from './geo.js'
import { drawTower } from './towerModels.js'

export function defineProps(B) {
  B.define('fx.plank', shape((s) => s.box(1.3, 0.12, 0.35, '#8a5f3c')))
  B.define('flame', shape((s) => s.cone(0.17, 0.62, '#ff8a2a', { at: [0, 0.22, 0], n: 7, glow: 2.6, top: '#ffd060' }).ball(0.17, '#ff9a3a', { glow: 2.6, d: 1 })), 'glow')
  B.define('cone', shape((s) => s.cone(0.5, 1, '#ffffff', { n: 4 })), 'glow')
}

// The core, pads, hooks, levers, falling things, scrap and shots.
export function drawProps(B, w, time, view) {
  const c = w.core, k = c.hp / c.maxHp, hot = c.hitT > 0 ? 1 : 0, C = [0.5 + (1 - k) * 1.3 + hot * 2, 0.35 + k * 0.7, 0.35 + k * 0.7]
  B.put('core.base', J(null, ...c.pos))
  B.put('core.gem', J(null, c.pos[0], c.pos[1] + 2.5 + Math.sin(time * 1.4) * 0.12, c.pos[2], 0, time * 0.7, 0), C)
  for (let i = 0; i < 3; i++) B.put('core.ring', J(null, c.pos[0], c.pos[1] + 2.5, c.pos[2], time * (0.5 + i * 0.2), time * 0.6 + i * 2, 0, 1 + i * 0.16), [C[0] * 0.8, C[1] * 0.8, C[2] * 0.8])
  for (const p of w.map.pads) { const yaw = Math.atan2(-p.vel[0], -p.vel[2]); B.put('pad', J(null, ...p.pos)); const f = 0.6 + 0.6 * Math.abs(Math.sin(time * 3)); B.put('pad.glow', J(null, p.pos[0], p.pos[1] + 0.02, p.pos[2], 0, yaw), [f, f, f]) }
  const h = w.heroes[0], near = view.grapple
  for (const p of w.map.anchors) { const on = near && Math.hypot(near.pos[0] - p[0], near.pos[1] - p[1], near.pos[2] - p[2]) < 0.1; B.put('anchor', J(null, ...p, 0, time, Math.sin(time) * 0.2, on ? 1.45 : 1), on ? [2, 2, 2] : [0.8, 0.8, 0.8]) }
  for (const p of view.torches ?? []) for (let i = 0; i < 2; i++) { const f = 0.85 + 0.25 * Math.sin(time * (11 + i * 4) + p[0] * 3 + i * 2); B.put('flame', J(null, p[0], p[1], p[2], 0, time * 3 + i, 0, (i ? 0.7 : 1) * 0.9, f * (i ? 1.3 : 1), (i ? 0.7 : 1) * 0.9), i ? [1.2, 1.4, 1.2] : [1, 0.8, 0.7]) }
  for (const z of w.map.hazards) {
    const ready = z.state === 'ready', pulse = ready ? 0.7 + 0.5 * Math.sin(time * 4) : 0.2
    if (z.type === 'drop') {
      const y = ready ? z.at[1] : z.state === 'active' ? z.y ?? z.at[1] : z.floor, spent = z.state === 'spent', part = z.look
      if (part === 'chandelier') { const lift = spent ? 0.25 : 0; B.put('chandelier', J(null, z.at[0], y + lift, z.at[2], spent ? 0.22 : 0, time * (ready ? 0.1 : 0), ready ? Math.sin(time) * 0.03 : 0)); if (!spent) B.put('candles', J(null, z.at[0], y, z.at[2], 0, time * 0.1, 0)) } else if (part === 'bell') B.put('bell', J(null, z.at[0], y + (spent ? 0.8 : 0), z.at[2], spent ? 0.3 : 0, 0, ready ? Math.sin(time * 0.9) * 0.05 : 0)); else B.put('weight', J(null, z.at[0], y + (spent ? 1 : 0), z.at[2], 0, 0, spent ? 0.15 : 0))
      const top = z.floor + (z.chain ?? 14)
      if (!spent && top > y + 0.6) B.put('chainbit', limb([z.at[0], y + 0.5, z.at[2]], [z.at[0], Math.max(top, y + 1), z.at[2]], 1))
    } else if (z.type === 'pendulum') { const top = z.at, b = z.bob && z.state === 'active' ? z.bob : [top[0], top[1] - z.len, top[2]], ang = Math.atan2(b[z.axis] - top[z.axis], top[1] - b[1]); B.put('chainbit', limb(top, b, 2.6)); B.put('bob', J(null, ...b, z.axis ? -ang : 0, z.axis ? Math.PI / 2 : 0, z.axis ? 0 : ang)) } else if (z.look === 'sluice') { const s = Math.sign(z.at[z.axis]) || 1, off = [...z.at]; off[z.axis] -= s * 0.2; B.put('valve', J(null, ...off, 0, z.axis === 0 ? Math.PI / 2 : 0, z.state === 'active' ? time * 9 : 0), ready ? [1.1, 1.1, 1.1] : [0.5, 0.5, 0.6]) }
    if (z.front != null) { const q = z.box, a = z.axis, mid = [(q.min[0] + q.max[0]) / 2, q.min[1], (q.min[2] + q.max[2]) / 2], across = a === 0 ? q.max[2] - q.min[2] : q.max[0] - q.min[0], n = Math.ceil(across / 1.4); mid[a] = z.front; for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const p = [...mid]; p[a === 0 ? 2 : 0] += (i + 0.5) / n * across - across / 2; p[a] -= z.dir * j * 0.9; const hgt = (2.6 - j * 0.5) * (0.85 + 0.2 * Math.sin(time * 14 + i * 1.7 + j)); B.put('fx.ball', J(null, p[0], p[1] + hgt * 0.4, p[2], 0, 0, 0, 1.3, hgt * 0.6, 1.3), [0.1, 0.34, 0.42]) } }
    if (z.lever) { B.put('lever', J(null, ...z.lever, ready ? 0.35 : -0.35)); B.put('lever.top', J(null, z.lever[0], z.lever[1] + 1.25, z.lever[2] + (ready ? 0.4 : -0.4)), ready ? [1, 1, 1] : [0.2, 0.2, 0.2]) }
    if (ready && z.shoot && w.phase === 'combat') { const t = z.target ?? z.at, d = Math.hypot(t[0] - h.pos[0], t[2] - h.pos[2]); if (d < 34) B.put('fx.line', J(null, t[0], t[1], t[2], 1.57, h.yaw, 0, z.shoot * 0.9), [pulse, pulse * 0.6, pulse * 0.15]) }
  }
  for (const p of w.pickups) { const f = p.life < 4 ? (Math.sin(time * 18) > 0 ? 1 : 0.25) : 1; B.put('scrapbit', J(null, p.pos[0], p.pos[1] + 0.12 + Math.sin(time * 3 + p.id) * 0.07, p.pos[2], 0.4, time * 3 + p.id, 0, 0.8 + Math.min(0.7, p.val * 0.03)), [f, f, f]) }
  for (const m of w.mines) B.put('mine', J(null, ...m.pos, 0, time, 0, 1 + Math.sin(time * 8) * 0.06))
  for (const p of w.projectiles) drawShot(B, p, time)
}
const SHOT = { ember: ['orbshot', 0.15, [1.6, 0.6, 0.15]], fireball: ['orbshot', 0.27, [1.8, 0.65, 0.15]], coldball: ['orbshot', 0.25, [0.4, 1.1, 1.6]], fireburst: ['orbshot', 0.25, [1.8, 0.5, 0.1]], spark: ['orbshot', 0.12, [0.7, 1, 1.8]], gloom: ['orbshot', 0.19, [1.1, 0.35, 1.6]], hexbolt: ['orbshot', 0.24, [1.5, 0.3, 1.7]], thornshot: ['shardshot', 0.8, [1.2, 0.5, 0.8]], shard: ['shardshot', 1, [1, 1, 1]] }
function drawShot(B, p, time) {
  const s = SHOT[p.kind], v = Math.hypot(...p.vel) > 0.1 ? p.vel : [0, 1, 0], tint = { fire: [2, 0.7, 0.3], cold: [0.5, 1.2, 1.8], shock: [0.7, 0.9, 2.2] }[p.el]
  if (p.kind === 'arrow' || p.kind === 'pin') B.put('arrow', along(p.pos, v, p.kind === 'pin' ? 1.8 : 1.2), tint ?? (p.kind === 'pin' ? [1.6, 1.3, 0.5] : undefined))
  else if (p.kind === 'bolt') B.put('bolt', along(p.pos, v), tint)
  else if (p.kind === 'hammer') B.put('hammer', J(null, ...p.pos, 1.57, 0, time * 22, 1.15), [1.3, 1.2, 1])
  else if (p.kind === 'ball') B.put('ball', J(null, ...p.pos), p.el === 'fire' ? [2, 0.7, 0.3] : undefined)
  else if (p.kind === 'tarball') B.put('tarblob', J(null, ...p.pos, time * 5), p.el === 'fire' ? [4, 1.4, 0.5] : undefined)
  else if (p.kind === 'oilflask' || p.kind === 'overflask') B.put('flask', J(null, ...p.pos, time * 12, time * 5), p.kind === 'overflask' ? [1.8, 1.4, 0.4] : [0.55, 0.35, 0.8])
  else if (p.kind === 'sapbomb') B.put('sapcharge', J(null, ...p.pos, time * 9))
  else if (s) B.put(s[0], s[0] === 'shardshot' ? along(p.pos, v, s[1]) : J(null, ...p.pos, 0, 0, 0, s[1]), tint && s[0] === 'shardshot' ? tint : s[2])
  else B.put('orbshot', J(null, ...p.pos, 0, 0, 0, 0.15))
}

export function drawTowers(B, w, time) {
  for (const t of w.towers) {
    if (t.carried != null) { const h = w.heroes[t.carried]; if (h.dead) continue; const p = t.pos; t.pos = [h.pos[0] + Math.sin(h.face) * 0.35, h.pos[1] + 1.35, h.pos[2] + Math.cos(h.face) * 0.35]; drawTower(B, t, time, (i) => w.has(i)); t.pos = p; continue }
    drawTower(B, t, time, (i) => w.has(i))
  }
}
// Placement preview: the tower itself, its reach, what it would fuse with, and why it can't go there.
export function drawGhost(B, w, g, time) {
  if (!g?.pos) return
  const def = TOWERS[g.show ?? g.type], p = 0.75 + Math.sin(time * 6) * 0.2, col = !g.ok ? [1.5 * p, 0.25, 0.25] : g.fuse ? [1.5 * p, 1.1 * p, 0.45] : [0.45, 1.35 * p, 1.1 * p]
  const t = g.tower ??= { id: -1 }
  Object.assign(t, { type: g.show ?? g.type, def, pos: g.at, n: g.dn, yaw: g.dyaw, hp: 1, maxHp: 1, building: 0, disabled: 0, over: 0, lit: 0, charge: 0, flame: 0, emp: 0, kick: 0, cd: 0, hitT: 0, carried: null, stream: 0, aim: null })
  if (t.last !== t.type) { t.view = null; t.last = t.type }
  if (g.dyaw !== t.ly) { t.view = null; t.ly = g.dyaw }
  drawTower(B, t, time, null, { tint: col, ghost: true })
  const flat = Math.abs(g.dn[1]) > 0.7, y = t.pos[1] + g.dn[1] * 0.12
  if (def.range && flat) { B.put('fx.line', J(null, t.pos[0], y, t.pos[2], 0, 0, 0, def.range), col.map((v) => v * 0.5)); if (def.min) B.put('fx.line', J(null, t.pos[0], y, t.pos[2], 0, 0, 0, def.min), [0.6, 0.2, 0.1]) } else if (def.range) B.put('fx.line', along(t.pos, g.dn, def.range), col.map((v) => v * 0.5))
  if (g.fuse) B.put('fx.seg', limb([g.pos[0] + g.n[0], g.pos[1] + g.n[1], g.pos[2] + g.n[2]], [g.fuse.t.pos[0] + g.fuse.t.n[0], g.fuse.t.pos[1] + g.fuse.t.n[1], g.fuse.t.pos[2] + g.fuse.t.n[2]], 0.05), [2, 1.4, 0.5])
}
export function drawSelect(B, t, time, bad) {
  if (!t) return
  const d = t.def, r = Math.max(d.size[0], d.size[1]) * 0.72 + Math.sin(time * 6) * 0.05
  B.put('fx.line', along([t.pos[0] + t.n[0] * 0.12, t.pos[1] + t.n[1] * 0.12, t.pos[2] + t.n[2] * 0.12], t.n, r), bad ? [2, 0.5, 0.3] : [1.6, 1.5, 0.6])
  if (d.range && Math.abs(t.n[1]) > 0.7) B.put('fx.line', J(null, t.pos[0], t.pos[1] + t.n[1] * 0.14, t.pos[2], 0, 0, 0, d.range), [0.35, 0.33, 0.12])
}
// Marching arrows along the ways the next wave will come.
export function drawRoutes(B, view, time) {
  const col = [[1.5, 0.5, 0.3], [1.4, 0.8, 0.25], [1.2, 0.35, 0.8]]
  view.routes.forEach((r, i) => { const n = r.pts.length; for (let k = (time * 2.2) % 3; k < n - 1; k += 3) { const j = Math.floor(k), f = k - j, a = r.pts[j], b = r.pts[j + 1], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], fade = Math.min(1, k / 4, (n - 1 - k) / 4); B.put('fx.chev', J(null, a[0] + d[0] * f, a[1] + d[1] * f + 0.18, a[2] + d[2] * f, Math.atan2(d[1], Math.hypot(d[0], d[2])), Math.atan2(-d[0], -d[2]), 0, 1.05), col[i % 3].map((v) => v * 0.55 * fade)) } })
  for (const r of view.climbs) for (let i = 0; i < r.length - 1; i++) { const a = r[i].p, b = r[i + 1].p, L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), m = Math.max(1, Math.floor(L / 3)), n = r[i].n; for (let j = 0; j < m; j++) { const f = (j + (time * 0.7) % 1) / m, p = [0, 1, 2].map((q) => a[q] + (b[q] - a[q]) * f + n[q] * 0.1), e = [0, 1, 2].map((q) => p[q] + (b[q] - a[q]) / L * 0.8); B.put('fx.seg', limb(p, e, 0.05), [0.5, 1.2, 0.4]) } }
}
export const grappleTarget = (w, h) => (h.dead || h.grapple ? null : findGrapple(w, h))
