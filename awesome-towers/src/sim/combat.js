import { SHATTER } from '../content/reactions.js'
import { applyElement } from './elements.js'
import { add, dist, dot, norm, rayBox, raySphere, rotY, sub } from './vec.js'

export const center = (e) => e.climb ? add(e.pos, e.climb.n, e.h * 0.5) : [e.pos[0], e.pos[1] + e.h * 0.5, e.pos[2]]
export const weakPos = (e, k) => { if (k.at) return k.at(); const o = rotY(k.off, e.yaw); return [e.pos[0] + o[0], e.pos[1] + o[1], e.pos[2] + o[2]] }

// Ray against one enemy: weak points first, then the body box. Returns { t, weak } or null.
export function rayEnemy(e, o, d, maxT, pad = 0) {
  let best = null
  for (const k of e.weak) {
    if (k.dead || k.open === false) continue
    const t = raySphere(o, d, maxT, weakPos(e, k), k.r + pad)
    if (t >= 0 && (!best || t < best.t)) best = { t, weak: k }
  }
  const c = center(e), rx = e.r + pad, hy = e.h * 0.5 + pad
  const t = e.def.hitBox === false ? -1 : rayBox(o, d, maxT, [c[0] - rx, c[1] - hy, c[2] - rx], [c[0] + rx, c[1] + hy, c[2] + rx])
  if (t >= 0 && (!best || t < best.t - 0.9)) return { t, weak: null }
  return best
}

export function damage(w, e, amt, src = {}) {
  if (e.dead || e.gone || amt <= 0) return 0
  const st = e.st
  let blocked = false
  if (st.crack > 0) amt *= 1.4
  if (st.mark > 0) amt *= 1.25
  // Shields only cover the front, and only against things that travel: go around, go above, or slam.
  if (e.def.shield && src.dir && !src.heavy && !src.aoe && !(st.frozen > 0 || st.stun > 0 || e.air)) {
    const f = [-Math.sin(e.yaw), 0, -Math.cos(e.yaw)]
    if (dot(f, src.dir) < -0.35 && src.dir[1] > -0.6) { amt *= 0.12; blocked = true }
  }
  if (e.modDamage) { const r = e.modDamage(w, e, amt, src); amt = r.amt; blocked = blocked || r.blocked }
  if (src.weak) { amt *= src.weak.mult ?? 2; w.stats.weak++ }
  if (src.heavy && st.frozen > 0) {
    st.frozen = 0; st.thaw = 2.5
    amt = amt * SHATTER.mult + SHATTER.bonus
    w.stats.reactions.shatter = (w.stats.reactions.shatter ?? 0) + 1
    w.emit('shatter', { pos: center(e), id: e.id, text: SHATTER.text })
    for (const o of w.enemiesNear(center(e), SHATTER.r)) if (o !== e) { damage(w, o, SHATTER.dmg, { hero: src.hero, aoe: true }); applyElement(w, o, 'cold', 0.6, src) }
  }
  if (e.ward > 0) { const a = Math.min(e.ward, amt); e.ward -= a; amt -= a; if (e.ward <= 0) w.emit('wardBreak', { pos: center(e) }) }
  if (amt <= 0) return 0
  e.hp -= amt
  e.flash = 0.12
  if (src.hero) { src.hero.dealt += amt; e.hurtBy = src.hero; e.hurtT = 2.5 }
  if (src.tower) src.tower.dealt = (src.tower.dealt ?? 0) + amt
  w.emit('hit', { pos: src.pos ?? center(e), amt, weak: !!src.weak, blocked, heavy: !!src.heavy, el: src.el, dot: !!src.dot, id: e.id, hero: !!src.hero })
  if (src.el) applyElement(w, e, src.el, src.elAmt ?? 1, src)
  if (e.hp <= 0) kill(w, e, src)
  return amt
}

export function kill(w, e, src = {}) {
  if (e.dead) return
  if (e.def.boss && e.onDeath && e.onDeath(w, e) === false) return
  e.dead = true
  w.stats.kills++
  if (src.pit) w.stats.pits++
  w.emit('kill', { id: e.id, type: e.type, pos: center(e), src: src.hero ? 'hero' : 'tower', frozen: e.st.frozen > 0, burn: e.st.burn > 0, pit: !!src.pit, r: e.r, h: e.h, yaw: e.yaw })
  if (e.type === 'hexer') for (const o of w.enemies) if (o.wardBy === e.id) o.ward = 0
  const n = Math.max(1, Math.round(e.def.scrap / 6))
  if (src.pit) { w.scrap += e.def.scrap; w.stats.scrap += e.def.scrap } else for (let i = 0; i < n; i++) w.dropScrap(center(e), e.def.scrap / n)
  const c = center(e)
  if (e.st.burn > 0 && w.heroes.some((h) => h.has('livingember'))) explode(w, c, 3, 40, { el: 'fire', hero: w.heroes.find((h) => h.has('livingember')) })
  if (w.has('thornbloom') && src.tower?.def.thorn && w.zones.filter((z) => z.type === 'spores').length < 6) w.addZone({ type: 'spores', pos: [...e.pos], r: 1, life: 14 })
}

// Let go of a wall or ceiling, stepping clear of the surface first.
export function detach(e) {
  if (!e.climb) return
  const n = e.climb.n
  e.climb = null
  e.pos = [e.pos[0] + n[0] * (e.r + 0.08), e.pos[1] + (n[1] < -0.5 ? -e.h - 0.08 : 0), e.pos[2] + n[2] * (e.r + 0.08)]
}
// Throw an enemy. Weight matters; bosses never leave the ground.
export function launch(w, e, v, src) {
  if (e.def.boss || e.dead) return false
  const k = 1 / e.def.mass
  const lift = Math.hypot(...v) * k
  if (lift < 2.2) return false
  detach(e)
  e.air = true
  e.airT = 0
  e.vel = [e.vel[0] * 0.3 + v[0] * k, Math.max(e.vel[1] * 0.3, 0) + v[1] * k, e.vel[2] * 0.3 + v[2] * k]
  if (src?.hero) e.hurtBy = src.hero
  return true
}

// Area blast on enemies, with falloff and knockback away from the centre.
export function explode(w, pos, r, dmg, src = {}) {
  w.emit('explode', { pos: [...pos], r, el: src.el, heavy: !!src.heavy })
  for (const e of w.enemiesNear(pos, r)) {
    const c = center(e), d = Math.max(0, dist(c, pos) - e.r), k = 1 - 0.5 * Math.min(1, d / r)
    if (src.knock) { const n = norm(sub(c, pos)); launch(w, e, [n[0] * src.knock * k, (src.up ?? src.knock * 0.6) * k, n[2] * src.knock * k], src) }
    damage(w, e, dmg * k, { ...src, aoe: true })
  }
  if (src.el) w.surfaces.paint(pos, Math.max(1, r * 0.6), src.el, 0, src.paint ?? false)
}

export function damageHero(w, h, amt, src = {}) {
  if (h.dead || h.iframes > 0 || h.bubble > 0 || w.god) return
  h.hp -= amt * w.diff.dmg
  h.hurtT = 5
  w.emit('heroHurt', { hero: h.i, amt, pos: src.pos })
  if (h.hp <= 0) {
    h.hp = 0; h.dead = true; h.respawn = 6; h.perch = null; h.latch = null; h.grapple = null; h.vel = [0, 0, 0]
    w.stats.deaths++
    w.emit('heroDown', { hero: h.i, pos: [...h.pos] })
  }
}
export function damageCore(w, amt, pos) {
  if (w.core.hp <= 0 || w.god) return
  w.core.hp = Math.max(0, w.core.hp - amt * w.diff.dmg)
  w.core.hitT = 1
  w.emit('coreHit', { pos: pos ?? w.core.pos, amt })
  if (w.core.hp <= 0) w.lose()
}
