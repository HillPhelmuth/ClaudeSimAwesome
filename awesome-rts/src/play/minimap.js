import { UNITS } from '../content/units.js'
import { TEAM_COLORS } from '../content/factions.js'

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)], TINT = TEAM_COLORS.map(hex), RIME = [191, 233, 255]
// The small map in the corner, painted about six times a second onto a canvas with one pixel per cell, then dots on top.
export class Minimap {
  constructor(canvas) { this.c = canvas; this.x = canvas.getContext('2d'); this.t = 0; this.alarms = [] }
  setup(w) {
    const m = w.m; this.m = m; this.o = document.createElement('canvas'); this.o.width = m.W; this.o.height = m.H; this.ox = this.o.getContext('2d'); this.img = this.ox.createImageData(m.W, m.H); this.base = new Uint8Array(m.W * m.H * 3); this.alarms = []
    for (let i = 0; i < m.W * m.H; i++) { const k = m.kind[i], l = m.lvl[i]; let c = k === 4 ? [28, 32, 42] : k === 1 ? [74, 78, 92] : k === 2 ? [32, 74, 104] : k === 3 ? [70, 112, 128] : [98 + l * 26, 100 + l * 26, 96 + l * 28]; if (k === 0 && m.grass[i] > 40) c = [c[0] - 6, c[1] + 6, c[2] - 26]; this.base.set(c, i * 3) }
  }
  color(w, team) { const T = w.s.teams[team]; return T.f === 'rime' ? RIME : TINT[T.color % 4] }
  paint(g, dt) {
    this.t -= dt; for (const a of this.alarms) a.t -= dt; this.alarms = this.alarms.filter((a) => a.t > 0); if (this.t > 0) return; this.t = 0.16
    const w = g.match.w, { m, base, img } = this; if (!m) return
    const G = w.s.g, d = img.data, view = g.view, bit = view.all ? 3 : 1 << view.ally, N = m.W * m.H
    for (let i = 0, j = 0, b = 0; i < N; i++, j += 4, b += 3) {
      let r = base[b], q = base[b + 1], l = base[b + 2]; const s = G.snow[i] / 100, k = m.kind[i]
      if (k === 0) { const n = s * 0.55; r += (226 - r) * n; q += (234 - q) * n; l += (244 - l) * n } else if (k === 2 || k === 3) { const n = Math.min(1, G.ice[i] / 60); r += (190 - r) * n; q += (222 - q) * n; l += (240 - l) * n }
      if (G.tree[i]) { r = 38; q = 82 + s * 24; l = 62 + s * 20 } else if (G.burnt[i] > 60) { r *= 0.45; q *= 0.42; l *= 0.42 }
      if (G.gteam[i] && G.grow[i] > 20 && (G.vis[i] | G.seen[i]) & bit) { const c = this.color(w, G.gteam[i] - 1); r = r * 0.45 + c[0] * 0.5; q = q * 0.45 + c[1] * 0.32; l = l * 0.45 + c[2] * 0.5 }
      if (G.pow[i] & (1 << view.team)) { r += 26; q += 8; l -= 10 } if (G.fire[i]) { r = 255; q = 130; l = 30 }
      const v = G.vis[i] & bit ? 1 : G.seen[i] & bit ? 0.52 : 0.3; d[j] = r * v; d[j + 1] = q * v; d[j + 2] = l * v; d[j + 3] = 255
    }
    this.ox.putImageData(img, 0, 0); const c = this.c, k = window.devicePixelRatio > 1 ? 2 : 1, S = Math.round(c.clientWidth * k); if (c.width !== S) { c.width = S; c.height = Math.round((S * m.H) / m.W) }
    const x = this.x, f = c.width / (m.W * 2); x.imageSmoothingEnabled = true; x.drawImage(this.o, 0, 0, c.width, c.height)
    const dot = (e, r, col) => { x.fillStyle = `rgb(${col})`; x.fillRect(e.x * f - r, e.z * f - r, r * 2, r * 2) }
    for (const n of w.s.nodes) if (n.amt > 0) { x.fillStyle = n.k === 'iron' ? '#e39a66' : '#15171c'; x.beginPath(); x.arc(n.x * f, n.z * f, 1.9 * k, 0, 7); x.fill(); x.strokeStyle = 'rgba(255,255,255,.6)'; x.lineWidth = 0.6 * k; x.stroke() }
    for (const t of w.s.towns) { x.fillStyle = '#ffe39a'; x.beginPath(); x.moveTo(t.x * f, (t.z - 5) * f); x.lineTo((t.x + 5) * f, (t.z + 3.5) * f); x.lineTo((t.x - 5) * f, (t.z + 3.5) * f); x.fill() }
    for (const v of w.s.vents) { x.beginPath(); x.arc(v.x * f, v.z * f, 4 * k, 0, 7); const T = v.own < 0 ? null : w.s.teams.find((t) => t.ally === v.own); x.fillStyle = T ? `rgb(${this.color(w, T.id)})` : 'rgba(20,20,26,.7)'; x.fill(); x.lineWidth = 1.4 * k; x.strokeStyle = '#ff9a4a'; x.stroke() }
    for (const b of w.s.blds) if (!b.dead && (view.all || b.ally === view.ally || b.known & bit) && !(b.trap && b.ally !== view.ally && !w.sees(view.ally, b))) { x.fillStyle = `rgb(${this.color(w, b.team)})`; const a = Math.max(b.w * 2 * f, 2 * k), h = Math.max(b.h * 2 * f, 2 * k); x.fillRect(b.x * f - a / 2, b.z * f - h / 2, a, h) }
    for (const u of w.s.units) if (!u.dead && !u.under && (view.all || w.sees(view.ally, u))) { const e = UNITS[u.t], sel = view.sel.has(u.id); dot(u, (e.hero || e.boss ? 2.2 : e.r > 1.4 ? 1.5 : 1.1) * k, sel ? '255,255,255' : this.color(w, u.team)) }
    const C = w.s.mode.cache; if (C) { x.fillStyle = '#ffd75e'; x.strokeStyle = '#1a1206'; x.lineWidth = k; x.beginPath(); x.rect(C.x * f - 3 * k, C.z * f - 3 * k, 6 * k, 6 * k); x.fill(); x.stroke() }
    for (const a of this.alarms) { const q = (a.t * 1.6) % 1; x.strokeStyle = a.c; x.lineWidth = 1.6 * k; x.beginPath(); x.arc(a.x * f, a.z * f, (2 + q * 13) * k, 0, 7); x.stroke() }
    const S2 = g.scene, q = [[0, 0], [1, 0], [1, 0.8], [0, 0.8]].map(([a, b]) => S2.ground(a, b)); if (q.every(Boolean)) { x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = k; x.beginPath(); q.forEach((p, i) => (i ? x.lineTo(p.x * f, p.z * f) : x.moveTo(p.x * f, p.z * f))); x.closePath(); x.stroke() }
  }
  alarm(x, z, c = '#ff5a48') { this.alarms.push({ x, z, c, t: 4 }) }
  at(e) { const r = this.c.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * this.m.W * 2, z: ((e.clientY - r.top) / r.height) * this.m.H * 2 } }
}
