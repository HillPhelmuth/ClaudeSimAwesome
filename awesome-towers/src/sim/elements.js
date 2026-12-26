import { PLAIN, REACTIONS } from '../content/reactions.js'
import { center, damage, detach } from './combat.js'
import { addZone } from './zones.js'

const BOSS_STUN = 0.35

// Apply an element to an enemy and resolve the reaction table. Returns the reaction id, if any.
export function applyElement(w, e, el, amt = 1, src = {}) {
  if (!el || e.dead) return null
  const st = e.st
  const r = REACTIONS.find((x) => x.el === el && st[x.has] > 0)
  const rule = r ?? PLAIN[el]
  if (!rule) return null
  if (rule.chill) {
    if (st.thaw > 0) return null
    st.chill = Math.min(1.2, st.chill + amt * (e.def.boss ? 0.2 : e.def.big ? 0.45 : 1))
    st.chillT = 3
    if (st.chill >= 1) { freeze(w, e, 2.6); return 'freeze' }
    return null
  }
  for (const k of rule.clear ?? []) st[k] = 0
  if (rule.burnDps) st.burnDps = Math.max(st.burn > 0 ? st.burnDps : 0, rule.burnDps)
  for (const k in rule.set ?? {}) {
    if (k === 'frozen') freeze(w, e, rule.set[k])
    else st[k] = Math.max(st[k], rule.set[k] * (k === 'stun' && e.def.boss ? BOSS_STUN : 1))
  }
  if (!r) return null
  w.stats.reactions[r.id] = (w.stats.reactions[r.id] ?? 0) + 1
  w.emit('reaction', { id: r.id, text: r.text, pos: center(e) })
  const by = { hero: src.hero, tower: src.tower, aoe: true }
  if (r.zone) addZone(w, { ...r.zone, pos: [...e.pos], tower: src.tower, hero: src.hero })
  if (r.burst) for (const o of w.enemiesNear(center(e), r.burst.r)) { damage(w, o, r.burst.dmg, by); if (o !== e && !(o.st.burn > 2)) applyElement(w, o, r.burst.el, 1, by) }
  if (r.conduct) conduct(w, e, r.conduct, src)
  return r.id
}

export function freeze(w, e, t) {
  if (e.st.frozen > 0 || e.st.thaw > 0) return
  if (e.def.boss) { e.st.slow = Math.max(e.st.slow, t); e.st.chill = 0; return }
  e.st.frozen = t * (e.def.big ? 0.6 : 1); e.st.chill = 0; e.st.burn = 0
  if (e.def.fly && !e.air) { e.air = true; e.vel = [0, 0, 0] }
  if (e.climb) knockOff(e)
  w.emit('freeze', { pos: center(e), id: e.id })
}
export function knockOff(e) { detach(e); e.air = true; e.airT = 0; e.vel = [0, 0, 0] }

// Lightning jumping through everything wet near the first target.
export function conduct(w, first, { r, dmg, stun }, src) {
  const seen = new Set([first.id]), q = [first]
  while (q.length && seen.size < 14) {
    const a = q.shift()
    for (const o of w.enemiesNear(center(a), r)) {
      if (seen.has(o.id) || !(o.st.wet > 0)) continue
      seen.add(o.id); q.push(o)
      w.emit('arc', { a: center(a), b: center(o) })
    }
  }
  for (const id of seen) { const o = w.enemies.find((x) => x.id === id); if (!o) continue; o.st.stun = Math.max(o.st.stun, stun * (o.def.boss ? BOSS_STUN : 1)); damage(w, o, dmg, { hero: src.hero, tower: src.tower, aoe: true }) }
}

export function tickStatus(w, e, dt) {
  const st = e.st
  const wasFrozen = st.frozen > 0
  for (const k of ['oil', 'burn', 'wet', 'frozen', 'stun', 'blind', 'root', 'crack', 'thaw', 'slow', 'mark']) if (st[k] > 0) st[k] = Math.max(0, st[k] - dt)
  if (wasFrozen && st.frozen <= 0) st.thaw = 2.5
  if (st.chillT > 0) st.chillT -= dt; else if (st.chill > 0) st.chill = Math.max(0, st.chill - dt * 0.5)
  if (st.burn > 0) {
    e.burnAcc = (e.burnAcc ?? 0) + dt
    if (e.burnAcc > 0.5) { e.burnAcc -= 0.5; damage(w, e, st.burnDps * 0.5, { aoe: true, dot: true }) }
  }
}
export const speedMul = (e) => {
  const st = e.st
  if (st.frozen > 0 || st.stun > 0 || st.root > 0) return 0
  return (1 - Math.min(0.6, st.chill * 0.6)) * (st.slow > 0 ? 0.45 : 1) * (st.oil > 0 ? 0.75 : 1) * (st.blind > 0 ? 0.5 : 1)
}
export const newStatus = () => ({ oil: 0, burn: 0, burnDps: 0, wet: 0, chill: 0, chillT: 0, frozen: 0, stun: 0, blind: 0, root: 0, crack: 0, thaw: 0, slow: 0, mark: 0 })
