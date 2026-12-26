// Top-down view: floors shaded by height, drawn once per layout, with live dots on top.
let cache = null
function ground(w, S) {
  const key = w.map.id + w.map.layout.name + (w.map.shifting > 0 ? Math.floor(w.time * 4) : '') + w.map.hazards.map((z) => z.state === 'spent').join() + S
  if (cache?.key === key && cache.nav === w.nav) return cache
  const c = document.createElement('canvas'); c.width = c.height = S
  const g = c.getContext('2d'), b = w.map.bounds, span = Math.max(b.max[0] - b.min[0], b.max[2] - b.min[2]), k = S / span, ox = (S - (b.max[0] - b.min[0]) * k) / 2, oz = (S - (b.max[2] - b.min[2]) * k) / 2, at = (x, z) => [ox + (x - b.min[0]) * k, oz + (z - b.min[2]) * k]
  const ns = w.nav.nodes.filter((n) => n && w.distCore[n.id] < Infinity).sort((p, q) => p.y - q.y), lo = ns[0]?.y ?? 0, hi = ns[ns.length - 1]?.y ?? 1
  for (const n of ns) { const t = (n.y - lo) / (hi - lo || 1), [x, z] = at(n.x - 0.5, n.z - 0.5); g.fillStyle = `hsl(${238 - t * 30} ${20 + t * 10}% ${24 + t * 34}%)`; g.fillRect(x, z, k + 0.6, k + 0.6) }
  cache = { key, nav: w.nav, c, at, k }
  return cache
}
export function drawMini(cv, game) {
  const w = game.w, g = cv.getContext('2d'), S = cv.width, m = ground(w, S), h = w.heroes[0], dot = (p, r, c) => { const [x, y] = m.at(p[0], p[2]); g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill() }, u = S / 190
  g.clearRect(0, 0, S, S); g.drawImage(m.c, 0, 0)
  if (w.phase === 'build') for (const r of game.view.view.routes ?? []) { g.strokeStyle = 'rgba(255,150,90,.75)'; g.lineWidth = 1.4 * u; g.setLineDash([4 * u, 3 * u]); g.lineDashOffset = -performance.now() / 60; g.beginPath(); r.pts.forEach((p, i) => { const [x, y] = m.at(p[0], p[2]); i ? g.lineTo(x, y) : g.moveTo(x, y) }); g.stroke(); g.setLineDash([]) }
  for (const z of w.map.hazards) if (z.state === 'ready') { const [x, y] = m.at(z.at[0], z.at[2]); g.strokeStyle = '#ffcf5a'; g.lineWidth = u; g.strokeRect(x - 2.5 * u, y - 2.5 * u, 5 * u, 5 * u) }
  for (const t of w.towers) dot(t.pos, (t.def.hybrid ? 3.2 : 2.3) * u, t.disabled > 0 ? '#ff5a5a' : t.def.color)
  for (const p of w.pickups) dot(p.pos, 1 * u, '#ffd34a')
  for (const e of w.enemies) dot(e.pos, (e.def.boss ? 5 : e.def.big ? 3.2 : 1.9) * u, e.type === 'sapper' ? '#fff' : '#ff5747')
  dot(w.core.pos, 4 * u, '#7fffe6')
  const [x, y] = m.at(h.pos[0], h.pos[2]); g.save(); g.translate(x, y); g.rotate(-h.yaw); g.fillStyle = '#fff'; g.strokeStyle = '#120d1c'; g.lineWidth = u; g.beginPath(); g.moveTo(0, -6 * u); g.lineTo(4 * u, 4 * u); g.lineTo(0, 2 * u); g.lineTo(-4 * u, 4 * u); g.closePath(); g.fill(); g.stroke(); g.restore()
}
