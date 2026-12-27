import { inBox } from '../levels/builder.js'

// The map is the floor itself: every square metre you could stand on, in the rooms you have been in.
export function planOf(w) {
  if (w._plan) return w._plan
  const digs = w.def.ops.map((o, i) => [o, i]).filter(([o]) => o.dig), nodes = [...w.nav.nodes]
  const op = new Int16Array(nodes.length)
  for (const n of nodes) { let q = -1; for (const [o, i] of digs) if (inBox(o.box, [n.x, n.y + 0.5, n.z], 0.01)) q = i; op[n.id] = q }
  const near = (n, di, dk) => w.nav.at(n.i + di, n.k + dk, n.y, 0.95)
  return (w._plan = { nodes: nodes.sort((a, b) => a.y - b.y), op, edge: nodes.map((n) => [near(n, 0, -1), near(n, 1, 0), near(n, 0, 1), near(n, -1, 0)].map((q) => !q)) })
}
const mixc = (a, b, k) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join()})`
const INK = [26, 21, 32], PAPER = [239, 230, 210]
export const KEYC = { cog: '#ff3348', moon: '#a86bff', eye: '#f4f0e6' }

// v: { x, z, y, s } centre, height that is drawn brightest, pixels per metre.
export function drawPlan(c, w, v, goal, t) {
  const g = c.getContext('2d'), W = c.width, H = c.height, P = planOf(w), seen = w.level.visited, s = v.s, X = (x) => W / 2 + (x - v.x) * s, Z = (z) => H / 2 + (z - v.z) * s
  g.clearRect(0, 0, W, H)
  const on = (x, z) => { const a = X(x), b = Z(z); return a > -s * 2 && a < W + s * 2 && b > -s * 2 && b < H + s * 2 }
  for (const above of [false, true]) for (const [q, n] of P.nodes.entries()) {
    if (!seen.has(P.op[n.id]) || !on(n.x, n.z)) continue
    const d = n.y - v.y, up = d > 2.6
    if (up !== above) continue
    g.globalAlpha = up ? 0.16 : 1
    g.fillStyle = up ? '#8fa0b8' : mixc(PAPER, INK, d < -2.6 ? Math.min(0.86, 0.5 - d * 0.018) : 0.08 - Math.min(0, d) * 0.1)
    g.fillRect(X(n.x - 0.5) - 0.3, Z(n.z - 0.5) - 0.3, s + 0.6, s + 0.6)
    if (up || d < -2.6) continue
    const e = P.edge[q]; g.strokeStyle = '#0e0b14'; g.lineWidth = Math.max(1.2, s * 0.22); g.beginPath()
    if (e[0]) { g.moveTo(X(n.x - 0.5), Z(n.z - 0.5)); g.lineTo(X(n.x + 0.5), Z(n.z - 0.5)) } if (e[1]) { g.moveTo(X(n.x + 0.5), Z(n.z - 0.5)); g.lineTo(X(n.x + 0.5), Z(n.z + 0.5)) } if (e[2]) { g.moveTo(X(n.x - 0.5), Z(n.z + 0.5)); g.lineTo(X(n.x + 0.5), Z(n.z + 0.5)) } if (e[3]) { g.moveTo(X(n.x - 0.5), Z(n.z - 0.5)); g.lineTo(X(n.x - 0.5), Z(n.z + 0.5)) }
    g.stroke()
  }
  g.globalAlpha = 1
  const L = w.level, known = (p) => [...seen].some((i) => inBox(w.def.ops[i].box, [p[0], p[1] + 0.5, p[2]], 1.4)), dim = (y) => (Math.abs(y - v.y) < 4 ? 1 : 0.35)
  for (const d of L.doors) {
    const b = d.box, m = [(b[0] + b[3]) / 2, b[1], (b[2] + b[5]) / 2]
    if (!known(m) || (d.secret && !d.want) || d.height < 1) continue
    g.globalAlpha = dim(b[1]); g.fillStyle = d.key ? KEYC[d.key] : d.locked || (d.after && !d.want) || (d.lever && !d.unlocked) ? '#ff7a2a' : '#6d6478'; if (d.open > 0.5 && !d.key) g.globalAlpha *= 0.4
    g.fillRect(X(b[0]), Z(b[2]), Math.max(3, (b[3] - b[0]) * s), Math.max(3, (b[5] - b[2]) * s))
    if (d.key && d.open < 0.5) { g.lineWidth = 2; g.strokeStyle = '#0e0b14'; g.beginPath(); g.arc(X(m[0]), Z(m[2]), Math.max(6, s * 1.5), 0, 6.3); g.fill(); g.stroke() }
  }
  const dot = (p, col, r) => { g.globalAlpha = dim(p[1]); g.fillStyle = col; g.strokeStyle = '#0e0b14'; g.lineWidth = 1.5; g.beginPath(); g.arc(X(p[0]), Z(p[2]), r, 0, 6.3); g.fill(); g.stroke() }
  for (const q of w.def.pads) if (known(q.pos)) dot(q.pos, '#25d8ff', Math.max(3, s * 0.7))
  for (const i of L.items) if (!i.gone && known(i.pos)) { const k = i.kind.split(':'); dot(i.pos, k[0] === 'key' ? KEYC[k[1]] : { hp: '#2be27a', armor: '#3f9bff', ammo: '#ffd21f' }[k[0]] ?? '#ff8a3a', k[0] === 'key' || k[0] === 'weapon' ? Math.max(6, s * 1.2) : Math.max(2.5, s * 0.5)) }
  if (w.def.exitBox && known([w.def.exitBox[0] + 1, w.def.exitBox[1], w.def.exitBox[2] + 1])) { const b = w.def.exitBox; g.globalAlpha = 1; g.fillStyle = '#fff'; g.font = `${Math.max(13, s * 2.4)}px Impact, sans-serif`; g.textAlign = 'center'; g.fillText('EXIT', X((b[0] + b[3]) / 2), Z((b[2] + b[5]) / 2) + s) }
  if (goal?.pos) {
    // Kept inside the frame, so it always says at least which way.
    const a = Math.max(26, Math.min(W - 26, X(goal.pos[0]))), b = Math.max(26, Math.min(H - 26, Z(goal.pos[2]))), r = 11 + Math.sin(t * 5) * 2.5, dy = goal.pos[1] - v.y
    g.globalAlpha = 1; g.strokeStyle = '#0e0b14'; g.lineWidth = 6; g.beginPath(); g.moveTo(a, b - r); g.lineTo(a + r, b); g.lineTo(a, b + r); g.lineTo(a - r, b); g.closePath(); g.stroke(); g.strokeStyle = '#ff3b2a'; g.lineWidth = 3.4; g.stroke()
    if (Math.abs(dy) > 4) { g.fillStyle = '#ff3b2a'; g.font = '700 15px "Segoe UI", sans-serif'; g.textAlign = 'left'; const m = `${dy > 0 ? '▲' : '▼'} ${Math.round(Math.abs(dy))} m`; g.lineWidth = 4; g.strokeStyle = '#0e0b14'; g.strokeText(m, a + r + 5, b + 5); g.fillText(m, a + r + 5, b + 5) }
  }
  const p = w.player, a = X(p.pos[0]), b = Z(p.pos[2]), r = 12
  g.save(); g.globalAlpha = 1; g.translate(a, b); g.rotate(-p.yaw); g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.72, r * 0.8); g.lineTo(0, r * 0.4); g.lineTo(-r * 0.72, r * 0.8); g.closePath(); g.lineWidth = 5; g.strokeStyle = '#0e0b14'; g.stroke(); g.fillStyle = '#ff3b2a'; g.fill(); g.restore()
}
// A small silhouette of a level for the list, straight from the rooms it is dug from.
export function silhouette(def) { const b = def.bounds, w = b.max[0] - b.min[0], h = b.max[2] - b.min[2]; return { box: `${b.min[0]} ${b.min[2]} ${w} ${h}`, d: def.ops.filter((o) => o.dig).map(({ box: q }) => `M${q[0]} ${q[2]}h${q[3] - q[0]}v${q[5] - q[2]}h${q[0] - q[3]}z`).join('') } }
