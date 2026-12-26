// Parts that must follow the frame rate: crosshair, floating numbers, threat markers. Plain DOM, no React.
export class Overlay {
  constructor(root) {
    this.root = root; root.innerHTML = '<div class="cross"><i class="ring"></i><i class="dot"></i><i class="hm"></i><i class="gr"></i></div><div class="hurt"></div>'
    this.cross = root.querySelector('.cross'); this.ring = root.querySelector('.ring'); this.hm = root.querySelector('.hm'); this.gr = root.querySelector('.gr'); this.hurt = root.querySelector('.hurt')
    this.texts = Array.from({ length: 36 }, () => root.appendChild(Object.assign(document.createElement('span'), { className: 'num' }))); this.bars = Array.from({ length: 24 }, () => { const el = root.appendChild(Object.assign(document.createElement('span'), { className: 'ebar' })); el.appendChild(document.createElement('i')); return el }); this.marks = Array.from({ length: 10 }, () => root.appendChild(Object.assign(document.createElement('span'), { className: 'mk' })))
  }
  frame(g) {
    const play = g.mode === 'play', w = g.w, h = w.heroes[0], v = g.view, W = this.root.clientWidth, H = this.root.clientHeight, now = performance.now()
    this.cross.style.opacity = play && !h.dead ? 1 : 0
    this.ring.style.setProperty('--c', h.cls === 'ranger' ? h.charge : 0); this.cross.className = 'cross ' + (h.scoped ? 'scoped ' : '') + (g.pick || g.moving ? 'building' : '')
    const m = g.hitMark && now - g.hitMark.t < 160 ? g.hitMark : null; this.hm.className = 'hm ' + (m ? 'on ' + m.k : ''); this.gr.className = 'gr' + (v.view.grapple && !g.pick && !h.grapple ? ' on' : '')
    const ago = now - (g.hurtAt ?? -9999)
    if (ago < 700 && g.hurtFrom) { const a = Math.atan2(-(g.hurtFrom[0] - h.pos[0]), -(g.hurtFrom[2] - h.pos[2])) - h.yaw; this.hurt.style.opacity = 1 - ago / 700; this.hurt.style.transform = `rotate(${-a}rad)` } else this.hurt.style.opacity = 0
    const list = g.save.opt.numbers ? v.fx.texts : v.fx.texts.filter((t) => typeof t.s === 'string'), from = Math.max(0, list.length - this.texts.length)
    this.texts.forEach((el, i) => { const t = list[from + i], p = t && v.project([t.p[0], t.p[1] + t.t * 1.3, t.p[2]]); if (!p) { if (el.on) { el.style.opacity = 0; el.on = false } return } if (el.of !== t || el.s !== t.s) { el.of = t; el.s = t.s; el.textContent = t.s; el.className = 'num ' + t.cls } const k = t.t / t.life; el.on = true; el.style.opacity = Math.min(1, (1 - k) * 2.5); el.style.transform = `translate(${p[0] * W}px,${p[1] * H}px) translate(-50%,-50%) scale(${1 + Math.max(0, 0.12 - t.t) * 5})` })
    let n = 0
    if (play && w.phase === 'combat') for (const e of w.enemies) {
      if (n >= this.bars.length) break
      if (e.def.boss || e.dead || e.hp >= e.maxHp || Math.hypot(e.pos[0] - h.pos[0], e.pos[2] - h.pos[2]) > 34) continue
      const p = v.project([e.pos[0], e.pos[1] + e.h + 0.35, e.pos[2]])
      if (!p || p[0] < 0 || p[0] > 1 || p[1] < 0 || p[1] > 1) continue
      const el = this.bars[n++], z = Math.max(0.55, Math.min(1, 12 / Math.hypot(e.pos[0] - v.cam.position.x, e.pos[1] - v.cam.position.y, e.pos[2] - v.cam.position.z)))
      el.style.opacity = 1; el.style.transform = `translate(${p[0] * W}px,${p[1] * H}px) translate(-50%,-50%) scale(${z})`; el.firstChild.style.transform = `scaleX(${Math.max(0, e.hp / e.maxHp)})`
    }
    for (; n < this.bars.length; n++) this.bars[n].style.opacity = 0
    const pts = []
    if (play && w.phase === 'combat') { for (const e of w.enemies) if (e.def.boss) pts.push([[e.pos[0], e.pos[1] + e.h, e.pos[2]], 'boss']); else if (e.type === 'sapper') pts.push([[e.pos[0], e.pos[1] + 2.1, e.pos[2]], 'sap']); for (const t of w.towers) if (t.disabled > 0) pts.push([[t.pos[0], t.pos[1] + 2, t.pos[2]], 'off']); if (w.core.hitT > 0) pts.push([[w.core.pos[0], w.core.pos[1] + 4, w.core.pos[2]], 'corehit']) }
    this.marks.forEach((el, i) => {
      const q = pts[i]
      if (!q) { el.style.opacity = 0; return }
      const d = [q[0][0] - v.cam.position.x, q[0][1] - v.cam.position.y, q[0][2] - v.cam.position.z], f = -(d[0] * Math.sin(h.yaw) + d[2] * Math.cos(h.yaw)), s = d[0] * Math.cos(h.yaw) - d[2] * Math.sin(h.yaw), p = f > 0.5 ? v.project(q[0]) : null
      let x = p ? p[0] : 0.5 + Math.sign(s || 1) * 0.6, y = p ? p[1] : 0.6; const out = x < 0.04 || x > 0.96 || y < 0.08 || y > 0.86
      x = Math.max(0.04, Math.min(0.96, x)); y = Math.max(0.08, Math.min(0.86, y)); el.className = 'mk ' + q[1] + (out ? ' edge' : ''); el.style.opacity = 1; el.style.transform = `translate(${x * W}px,${y * H}px) translate(-50%,-50%)`
    })
  }
}
