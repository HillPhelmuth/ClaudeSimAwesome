import { SURFACE, SURFACE_LIFE } from '../content/reactions.js'
import { applyElement } from './elements.js'
import { addZone } from './zones.js'

// Oil, fire, water and ice lying on the floor. Stored per nav node, so it works on every level of a map.
const EL = { oil: 'oil', fire: 'fire', water: 'water', ice: 'cold' }

export class Surfaces {
  constructor(w) { this.w = w; this.cells = new Map(); this.acc = 0; this.steamT = 0 }
  // Bring an element to the floor in a radius. spread=false only reacts with what is there, without painting.
  paint(pos, r, el, life = 0, spread = true) {
    const nav = this.w.nav
    let hits = 0
    for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++) for (let dz = -Math.ceil(r); dz <= Math.ceil(r); dz++) {
      if (dx * dx + dz * dz > r * r + 0.3) continue
      const n = nav.near(pos[0] + dx, pos[1] + 0.3, pos[2] + dz, 2, 1)
      if (n) { this.touch(n, el, life, spread); hits++ }
    }
    return hits
  }
  touch(n, el, life = 0, spread = true) {
    const c = this.cells.get(n.id)
    const base = el === 'cold' ? null : el === 'shock' ? null : el
    if (!c) { if (spread && base) this.cells.set(n.id, { t: base, life: life || SURFACE_LIFE[base], n }); return }
    const rule = SURFACE[c.t]?.[el]
    if (!rule) { if (c.t === el) c.life = Math.max(c.life, life || SURFACE_LIFE[el]); return }
    if (rule.steam) { this.cells.delete(n.id); if (this.steamT <= 0) { this.steamT = 0.4; addZone(this.w, { type: 'steam', r: 2.2, life: 3, pos: [n.x, n.y, n.z] }) } return }
    if (rule.conduct) { this.electrify(n); return }
    if (!rule.to) { this.cells.delete(n.id); return }
    if (rule.to !== c.t && rule.to === 'fire') this.w.emit('surfaceIgnite', { pos: [n.x, n.y, n.z] })
    c.t = rule.to; c.life = rule.life ?? c.life
  }
  at(pos) { const n = this.w.nav.near(pos[0], pos[1] + 0.2, pos[2], 0.9, 0.9); return n ? this.cells.get(n.id) : null }
  // Shock every enemy standing in the connected puddle.
  electrify(n) {
    if (this.shockT > 0) return
    this.shockT = 0.3
    const seen = new Set([n.id]), q = [n]
    while (q.length && seen.size < 90) { const a = q.shift(); for (let j = 0; j < a.edges.length; j += 2) { const id = a.edges[j]; if (!seen.has(id) && this.cells.get(id)?.t === 'water') { seen.add(id); q.push(this.w.nav.nodes[id]) } } }
    this.w.emit('electrify', { cells: [...seen].map((id) => { const m = this.w.nav.nodes[id]; return [m.x, m.y, m.z] }) })
    for (const e of this.w.enemies) { const m = e.air ? null : this.w.nav.near(e.pos[0], e.pos[1] + 0.2, e.pos[2], 0.9); if (m && seen.has(m.id)) { e.st.wet = Math.max(e.st.wet, 1); applyElement(this.w, e, 'shock', 1) } }
  }
  tick(dt) {
    this.steamT -= dt; this.shockT = (this.shockT ?? 0) - dt
    this.acc += dt
    if (this.acc < 0.25) return
    this.acc -= 0.25
    const w = this.w, spread = []
    for (const [id, c] of this.cells) {
      c.life -= 0.25
      if (c.life <= 0 || w.nav.nodes[id] !== c.n) { this.cells.delete(id); continue }
      if (c.t === 'fire') for (let j = 0; j < c.n.edges.length; j += 2) if (this.cells.get(c.n.edges[j])?.t === 'oil') spread.push(c.n.edges[j])
    }
    for (const id of spread) if (w.nav.nodes[id]) this.touch(w.nav.nodes[id], 'fire')
    if (this.cells.size) for (const e of w.enemies) {
      if (e.air || e.climb || e.def.fly) continue
      const c = this.at(e.pos)
      e.onIce = c?.t === 'ice'
      if (!c) continue
      if (c.t === 'ice') { applyElement(w, e, 'cold', 0.06) } else if (c.t !== 'fire' || !(e.st.burn > 1)) applyElement(w, e, EL[c.t], 0.5)
      if (c.t === 'fire') e.st.burnDps = Math.max(e.st.burnDps, 16)
    } else for (const e of w.enemies) e.onIce = false
  }
}
