// Commanders: experience, levels, doctrine points, and changing your mind halfway through.
import { DOCTRINES } from '../content/factions.js'
import { deny, remod } from './build.js'
import { len } from './num.js'
import { makeUnit } from './units.js'

export const MAXLV = 10
export const PIVOT = { cost: [150, 40], wait: 60 * 20 }
export const needXp = (lv) => 55 + lv * 45
export const newHero = (t) => ({ t, id: 0, lv: 1, xp: 0, back: 0 })
export function heroXp(w, team, v, x, z) {
  const T = w.s.teams[team], H = T?.hero; if (!H || H.lv >= MAXLV) return
  const u = w.ent(H.id); if (!u) v *= 0.35; else if (x !== undefined && len(u.x - x, u.z - z) > 45) v *= 0.55
  H.xp += v
  while (H.lv < MAXLV && H.xp >= needXp(H.lv)) { H.xp -= needXp(H.lv); H.lv++; T.pts++; if (u) { u.mhp *= 1.07; u.hp = Math.min(u.mhp, u.hp + u.mhp * 0.3); u.lv = Math.min(5, Math.floor(H.lv / 2)) } w.emit('level', { team, lv: H.lv, x: u?.x, z: u?.z }) }
}
export function tickHeroes(w) {
  const s = w.s
  for (const T of s.teams) {
    const H = T.hero; if (!H || T.out) continue
    if (T.pts === undefined) T.pts = 0
    if (s.tick === 1) T.pts = 1
    if (s.tick % 20 === T.id) heroXp(w, T.id, 0.75)
    if (!H.id && H.back && s.tick >= H.back) {
      const b = s.blds.find((e) => e.team === T.id && e.done && !e.dead && w.def(e).hq); if (!b) continue
      const u = makeUnit(w, H.t, T.id, b.x + 6, b.z + 6, {}); for (let i = 1; i < H.lv; i++) u.mhp *= 1.07; u.hp = u.mhp; u.lv = Math.min(5, Math.floor(H.lv / 2)); H.id = u.id; H.back = 0; w.emit('heroback', { team: T.id, x: u.x, z: u.z })
    }
  }
}
export function learn(w, T, i) {
  if (!T.hero || !(i >= 0 && i < 3) || T.doc[i] >= 4) return false
  if (T.pts < 1) return deny(w, T.id, 'No doctrine points left')
  T.pts--; T.doc[i]++; remod(w, T); w.emit('doctrine', { team: T.id, name: DOCTRINES[T.f][i].tiers[T.doc[i] - 1].name }); return true
}
// Take every point back and choose again. Points spent earlier are never lost.
export function pivot(w, T) {
  const n = T.doc[0] + T.doc[1] + T.doc[2]; if (!n) return false
  if (T.pivot > 0) return deny(w, T.id, 'Your officers need a minute')
  if (T.res[0] < PIVOT.cost[0] || T.res[1] < PIVOT.cost[1]) return deny(w, T.id, 'Not enough to Pivot')
  if (!s_hq(w, T)) return deny(w, T.id, 'Needs a main building')
  T.res[0] -= PIVOT.cost[0]; T.res[1] -= PIVOT.cost[1]; T.pts += n; T.doc = [0, 0, 0]; T.pivot = PIVOT.wait; remod(w, T); w.emit('pivot', { team: T.id }); return true
}
const s_hq = (w, T) => w.s.blds.some((b) => b.team === T.id && b.done && !b.dead && w.def(b).hq)
