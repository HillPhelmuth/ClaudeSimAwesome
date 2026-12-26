import { removeTower, towerBox } from './towers.js'
import { makeSolid } from './collision.js'
import { applyElement } from './elements.js'
import { damage, damageHero, explode, launch } from './combat.js'
import { add, clamp, dist, sub } from './vec.js'

// Live state of a map: pieces that slide between waves, hazards you set off, and the water level.
export class MapRuntime {
  constructor(w, def) {
    this.w = w
    Object.assign(this, { def, id: def.id, name: def.name, bounds: def.bounds, killY: def.killY, du: def.du, heroSpawn: def.heroSpawn, spawns: def.spawns, climb: def.climb, air: def.air, pads: def.pads, anchors: def.anchors, bossPath: def.bossPath, bossSpots: def.bossSpots, waves: def.waves, layouts: def.layouts, plan: def.plan })
    this.solids = def.boxes.map((b) => w.coll.add(makeSolid(b.min, b.max, { ...b.props, mat: b.mat })))
    this.movers = def.movers.map((m) => {
      const o = { id: m.id, states: m.states, off: [0, 0, 0], state: m.start, start: m.start, boxes: m.boxes, look: m.look }
      o.solids = m.boxes.map((b) => w.coll.add(makeSolid(b.min, b.max, { ...b.props, dynamic: true, nav: true, mover: m.id, mat: b.mat })))
      o.sweep = m.boxes.map((b) => { const s = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] }; for (const k in m.states) for (let a = 0; a < 3; a++) { s.min[a] = Math.min(s.min[a], b.min[a] + m.states[k][a]); s.max[a] = Math.max(s.max[a], b.max[a] + m.states[k][a]) } return s })
      return o
    })
    this.hazards = def.hazards.map((z) => { const o = { ...z, state: 'ready', t: 0 }; if (z.boxes) o.solids = z.boxes.map((b) => w.coll.add(makeSolid(b.min, b.max, { ...b.props, dynamic: true, nav: true, noBuild: true, hazard: z.id, mat: b.mat }))); return o })
    this.water = def.water ?? -99
    this.waterTo = this.water
    this.layout = null
    this.shifting = 0
    for (const m of this.movers) this.jump(m, m.start)
  }
  jump(m, state) { const t = m.states[state]; for (const s of m.solids) this.w.coll.moveSolid(s, t[0] - m.off[0], t[1] - m.off[1], t[2] - m.off[2]); m.off = [...t]; m.state = state }
  layoutFor(i) { return this.layouts[this.plan[i % this.plan.length]] }
  // Begin sliding pieces to the layout of the coming wave. instant skips the animation (map start, tests).
  apply(layout, instant = false) {
    const same = this.layout === layout
    this.layout = layout
    this.waterTo = layout.water ?? this.def.water ?? -99
    for (const m of this.movers) m.want = layout.movers?.[m.id] ?? m.start ?? Object.keys(m.states)[0]
    if (instant) { for (const m of this.movers) this.jump(m, m.want); this.water = this.waterTo; this.settle(); return }
    const changed = this.movers.some((m) => m.want !== m.state) || Math.abs(this.water - this.waterTo) > 0.01
    if (!changed) { if (!same) this.settle(); return }
    this.shifting = 3
    this.from = this.movers.map((m) => [...m.off]); this.waterFrom = this.water
    this.w.emit('shift', { name: layout.name, desc: layout.desc })
  }
  settle() { this.shifting = 0; const w = this.w; for (const z of this.hazards) if (z.follow) { const o = this.movers.find((m) => m.id === z.follow).off, b = this.def.hazards.find((x) => x.id === z.id); z.at = add(b.at, o); z.target = add(b.target, o) } for (const m of this.movers) for (const s of m.sweep) w.nav.rebuild(s.min[0], s.min[2], s.max[0], s.max[2]); this.freeBuried(); w.reflood(); w.undo.length = 0; w.redo.length = 0 }
  // A piece that retracts into a wall takes its towers along. Those come back as scrap, in full.
  freeBuried() {
    const w = this.w, lost = (w.towers ?? []).filter((t) => { if (!t.mount || t.carried != null) return false; const b = towerBox(t, -0.1), lift = t.n[1] > 0.7 ? 0.1 : 0; return w.coll.boxBlocked(b.min[0], b.min[1] + lift, b.min[2], ...b.max, (s) => !s.tower && !s.dynamic) })
    for (const t of lost) { w.scrap += t.spent; removeTower(w, t) }
    if (lost.length) w.emit('freed', { n: lost.length, scrap: lost.reduce((a, t) => a + t.spent, 0) })
  }
  restoreHazards() {
    for (const z of this.hazards) { z.state = 'ready'; z.t = 0; if (z.solids) { let was = false; for (const s of z.solids) { if (!s.active) was = true; s.active = true } if (was) this.w.emit('rebuilt', { id: z.id, pos: z.at }); if (was) this.renav(z) } }
  }
  renav(z) { for (const s of z.solids) this.w.nav.rebuild(s.min[0], s.min[2], s.max[0], s.max[2]); this.w.reflood() }

  tick(dt) {
    const w = this.w
    if (this.shifting > 0) {
      this.shifting = Math.max(0, this.shifting - dt)
      let k = 1 - this.shifting / 3; k = k * k * (3 - 2 * k)
      const riders = [...w.heroes.filter((h) => !h.dead)]
      this.movers.forEach((m, i) => {
        const a = this.from[i], b = m.states[m.want], n = a.map((v, j) => v + (b[j] - v) * k), d = sub(n, m.off)
        if (d.every((v) => Math.abs(v) < 1e-9)) return
        for (const s of m.solids) w.coll.moveSolid(s, ...d, riders)
        for (const t of w.towers) if (t.mount === m.id) { t.pos = add(t.pos, d); if (t.solid) w.coll.moveSolid(t.solid, ...d) }
        m.off = n
      })
      this.water = this.waterFrom + (this.waterTo - this.waterFrom) * k
      if (this.shifting <= 0) { for (const m of this.movers) { this.jump(m, m.want) } this.water = this.waterTo; this.settle(); w.emit('settled', {}) }
    }
    for (const z of this.hazards) if (z.state === 'active') { z.t += dt; HAZARD[z.type](w, z, dt, this) } else if (z.state === 'cooling') { z.t -= dt; if (z.t <= 0) z.state = 'ready' }
  }
  trigger(id) {
    const z = this.hazards.find((x) => x.id === id)
    if (!z || z.state !== 'ready' || this.w.phase !== 'combat') { if (z && this.w.phase === 'build') this.w.emit('deny', { why: 'Save it for the wave', pos: z.at }); return false }
    z.state = 'active'; z.t = 0; z.hit = new Set()
    this.w.stats.hazards++
    this.w.emit('hazard', { id: z.id, type: z.type, pos: z.at })
    return true
  }
}
const inBox = (p, b, pad = 0) => p[0] > b.min[0] - pad && p[0] < b.max[0] + pad && p[1] > b.min[1] - pad && p[1] < b.max[1] + pad && p[2] > b.min[2] - pad && p[2] < b.max[2] + pad

const HAZARD = {
  // Drops out after a short creak and stays down for the wave. Walkers find another way round.
  bridge(w, z, dt, m) {
    if (z.t < 0.7) return
    for (const s of z.solids) s.active = false
    z.state = 'spent'
    w.emit('collapse', { id: z.id, boxes: z.solids.map((s) => ({ min: [...s.min], max: [...s.max] })) })
    m.renav(z)
  },
  // Something heavy on a chain. Falls, crushes, and the chandeliers leave a fire.
  drop(w, z) {
    const T = Math.sqrt(2 * (z.at[1] - z.floor) / 26)
    z.y = Math.max(z.floor, z.at[1] - 13 * z.t * z.t)
    if (z.t < T) return
    z.state = 'spent'
    const at = [z.at[0], z.floor + 0.4, z.at[2]]
    explode(w, at, z.r ?? 4, z.dmg ?? 320, { heavy: true, knock: 9, el: z.el, paint: !!z.el })
    for (const h of w.heroes) if (!h.dead && dist(h.pos, at) < 1.8) damageHero(w, h, 40, { pos: at })
    w.emit('crash', { id: z.id, pos: at })
  },
  // A wall of water runs down the lane, soaking and carrying everything along.
  flood(w, z) {
    const T = z.time ?? 3.2, k = z.t / T, a = z.axis, L = z.box.max[a] - z.box.min[a], f = z.dir > 0 ? z.box.min[a] + L * k : z.box.max[a] - L * k
    z.front = f
    const band = { min: [...z.box.min], max: [...z.box.max] }
    band.min[a] = f - 2; band.max[a] = f + 2
    for (const e of w.enemies) {
      if (e.def.fly || !inBox(e.pos, band, 0.3)) continue
      applyElement(w, e, 'water', 1)
      const v = [0, 3, 0]; v[a] = z.dir * 11
      if (!z.hit.has(e.id)) { z.hit.add(e.id); damage(w, e, 35, { aoe: true }); launch(w, e, v.map((x) => x * e.def.mass ** 0.6)) } else if (e.air) e.vel[a] = Math.abs(e.vel[a]) < 9 ? z.dir * 9 : e.vel[a]
    }
    const cols = a === 0 ? 2 : 0, mid = [0, z.box.min[1] + 0.2, 0]
    mid[a] = f
    for (let q = z.box.min[cols] + 1; q < z.box.max[cols]; q += 2) { mid[cols] = q; w.surfaces.paint(mid, 1.2, 'water', 10) }
    for (const h of w.heroes) if (!h.dead && inBox(h.pos, band)) h.vel[a] = z.dir * 10
    if (k >= 1) { z.state = 'cooling'; z.t = z.cool ?? 30; z.front = null }
  },
  // Swings through its arc for a while, batting enemies aside.
  pendulum(w, z) {
    const a = z.axis, s = Math.sin(z.t * 2.4) * z.swing
    z.bob = [z.at[0], z.at[1] - Math.sqrt(Math.max(0, z.len ** 2 - s * s)), z.at[2]]
    z.bob[a] += s
    const v = Math.cos(z.t * 2.4) * z.swing * 2.4
    for (const e of w.enemiesNear(z.bob, 1.7)) { const key = e.id + ':' + Math.floor(z.t * 2.4 / Math.PI + 0.5); if (z.hit.has(key)) continue; z.hit.add(key); const n = [0, 5, 0]; n[a] = clamp(v, -16, 16); launch(w, e, n.map((x) => x * Math.min(2, e.def.mass ** 0.5))); damage(w, e, 90, { heavy: true, aoe: true }) }
    if (z.t > 10) { z.state = 'cooling'; z.t = z.cool ?? 28 }
  },
}
