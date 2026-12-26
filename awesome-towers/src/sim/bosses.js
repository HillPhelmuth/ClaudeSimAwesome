import { center, damageCore, damageHero } from './combat.js'
import { damageTower } from './towers.js'
import { add, clamp, cross, dist, distXZ, lerp, mul, norm, sub, turn, yawOf } from './vec.js'

// Area hit on the player's side: heroes, towers and, if close enough, the core.
export function enemyBlast(w, at, r, dmg, o = {}) {
  w.emit('explode', { pos: [...at], r, el: o.el ?? 'enemy', heavy: true })
  for (const h of w.heroes) if (!h.dead && dist(add(h.pos, [0, 0.9, 0]), at) < r + 0.5) { damageHero(w, h, dmg * 0.6, { pos: at }); const n = norm([h.pos[0] - at[0], 0, h.pos[2] - at[2]]); if (!h.bubble) { h.vel = [n[0] * 9, 7, n[2] * 9]; h.grounded = false; h.perch = null; h.latch = null } }
  for (const t of [...w.towers]) if (dist(add(t.pos, t.n, 0.8), at) < r + 0.6) { damageTower(w, t, dmg * (o.towerK ?? 1.6)); if (o.sap) t.disabled = Math.max(t.disabled, o.sap) }
  if (dist(add(w.core.pos, [0, 1, 0]), at) < r) damageCore(w, dmg * 0.6, at)
}
const telegraph = (w, at, r, t, fn) => { w.emit('telegraph', { pos: [...at], r, t }); w.after(t, fn) }
const rot = (e, o) => { const c = Math.cos(e.yaw), s = Math.sin(e.yaw); return [e.pos[0] + o[0] * c + o[2] * s, e.pos[1] + o[1], e.pos[2] - o[0] * s + o[2] * c] }
const alive = (e) => e.weak.filter((k) => !k.dead)

function hitPart(w, e, amt, k, name) {
  k.hp -= amt
  if (k.hp > 0) return false
  k.dead = true; k.open = false
  w.stats.parts++
  w.emit('partBreak', { pos: k.at ? k.at() : center(e), name, left: alive(e).length, id: e.id })
  return true
}

const battery = {
  init(w, e) {
    e.weak = [[-0.75, 3.3, 1.35], [0.75, 3.3, 1.35], [0, 2.3, 1.5]].map((off, i) => ({ off, r: 0.62, mult: 1, any: true, hp: 300, id: i }))
    e.hold = () => [rot(e, [0, 3.0, 2.6])]
    e.mortar = 6
    e.modDamage = (ww, x, amt, src) => {
      if (src.weak) { if (hitPart(ww, x, amt * 2, src.weak, 'Powder keg')) { ww.emit('explode', { pos: center(x), r: 5, el: 'fire', heavy: true }); x.st.stun = 3.5; x.act = null; x.hp -= x.maxHp * 0.16; for (const h of ww.heroes) if (h.latch?.id === x.id) { h.latch = null; h.vel = [0, 12, 0] } if (x.hp <= 0) x.hp = 1 } return { amt: amt * 0.5 } }
      const open = alive(x).length === 0 || x.st.stun > 0
      if (open) return { amt }
      if (src.aoe) return { amt: amt * 0.55 }
      const f = [-Math.sin(x.yaw), 0, -Math.cos(x.yaw)], front = src.dir && src.dir[0] * f[0] + src.dir[2] * f[2] < -0.2
      return { amt: amt * (front ? 0.2 : 0.7), blocked: front }
    }
  },
  tick(w, e, dt) {
    if (e.st.stun > 0) return
    const slow = e.st.slow > 0 ? 0.6 : 1
    e.mortar -= dt
    if (e.mortar <= 0 && w.towers.length) {
      e.mortar = 7
      const t = w.rng.pick(w.towers), at = add(t.pos, t.n, 0.5)
      telegraph(w, at, 3, 1.6, () => { if (!e.dead) enemyBlast(w, at, 3, 55) })
      w.emit('mortar', { pos: rot(e, [0, 4.4, 0]), to: at, t: 1.6 })
    }
    if (e.act) {
      e.act.t += dt
      if (!e.act.hit && e.act.t > 1.1) { e.act.hit = true; const at = rot(e, [0, 1.2, -3]); enemyBlast(w, at, 3.2, e.def.dmg, { towerK: 5 }); if (e.act.core) damageCore(w, e.def.core, at) }
      if (e.act.t > 2) { e.act = null; e.cd = 1.4 }
      return
    }
    const n = w.nav.find(e.pos[0], e.pos[1] + 0.3, e.pos[2], 2, 4), to = n && w.nav.descend(w.distCore, n, 5, e.pos)
    e.prog = n ? w.distCore[n.id] : 0
    const core = distXZ(e.pos, w.core.pos) < 5.2, goal = core || !to || to === n ? w.core.pos : [to.x, to.y, to.z]
    const d = norm([goal[0] - e.pos[0], 0, goal[2] - e.pos[2]])
    e.yaw = turn(e.yaw, yawOf(d[0], d[2]), dt * 1.1)
    const front = rot(e, [0, 1, -2.6])
    const block = w.towers.find((t) => t.solid && dist(add(t.pos, [0, 1, 0]), front) < 2.3) || w.heroes.find((h) => !h.dead && !h.latch && dist(h.pos, front) < 2)
    if ((block || core) && e.cd <= 0) { e.act = { t: 0, core }; w.emit('ram', { pos: front, id: e.id }); return }
    if (!core) { const s = e.def.speed * slow * dt; e.pos[0] += d[0] * s; e.pos[2] += d[2] * s; const g = w.coll.groundBelow(e.pos[0], e.pos[1] + 0.9, e.pos[2], 0.6, 4); if (g > -Infinity) e.pos[1] += clamp(g - e.pos[1], -6 * dt, 4 * dt); else e.pos[1] -= 9 * dt }
    e.stepT = (e.stepT ?? 0) + dt; if (e.stepT > 0.9) { e.stepT = 0; w.emit('stomp', { pos: [...e.pos] }) }
  },
}

// The crab follows a hand-laid route over walls. Its frame (right, up, forward) turns the body and vents with the surface.
const crab = {
  init(w, e) {
    e.route = w.map.bossPath; e.seg = 0; e.segT = 0; e.pos = [...e.route[0].p]; e.climb = { n: e.route[0].n }
    e.weak = [[-1.3, 1.9, 0.6], [1.3, 1.9, 0.6], [0, 2.1, 1.3]].map((off, i) => ({ off, r: 0.7, mult: 1, any: true, hp: 380, id: i, open: false }))
    e.frame = { r: [1, 0, 0], u: [0, 1, 0], f: [0, 0, -1] }
    const at = (o) => { const { r, u, f } = e.frame; return [0, 1, 2].map((a) => e.pos[a] + r[a] * o[0] + u[a] * o[1] - f[a] * o[2]) }
    e.at = at
    for (const k of e.weak) k.at = () => at(k.off)
    e.hold = () => [at([0, 3.2, 0.4])]
    e.vent = 0; e.atk = 5
    e.modDamage = (ww, x, amt, src) => {
      if (src.weak) { if (hitPart(ww, x, amt * 2, src.weak, 'Vent')) { x.st.stun = 2; x.hp = Math.max(1, x.hp - x.maxHp * 0.14) } return { amt: amt * 0.8 } }
      if (alive(x).length === 0) return { amt }
      return { amt: amt * (x.vent > 0 ? 0.6 : 0.18), blocked: x.vent <= 0 }
    }
  },
  tick(w, e, dt) {
    e.vent = Math.max(0, e.vent - dt)
    for (const k of e.weak) if (!k.dead) k.open = e.vent > 0
    if (e.st.stun > 0) return
    const a = e.route[e.seg], b = e.route[e.seg + 1]
    e.atk -= dt
    if (e.atk <= 0) {
      e.atk = b ? 7.5 : 5; e.vent = 4; e.act = { t: 0 }
      w.emit('crabSpit', { pos: center(e) })
      const goals = [...w.towers].sort((p, q) => dist(p.pos, e.pos) - dist(q.pos, e.pos)).slice(0, 2).map((t) => add(t.pos, t.n, 0.6))
      const h = w.heroes.find((x) => !x.dead && dist(x.pos, e.pos) < 30)
      if (h) goals.push(add(h.pos, [0, 0.4, 0]))
      goals.forEach((at, i) => telegraph(w, at, 2.8, 1.2 + i * 0.35, () => { if (!e.dead) { enemyBlast(w, at, 2.8, 45, { el: 'water' }); w.surfaces.paint(at, 3, 'water') } }))
      if (!b) w.after(1.4, () => { if (!e.dead && e.st.stun <= 0) damageCore(w, e.def.core, w.core.pos) })
    }
    if (e.act) { e.act.t += dt; if (e.act.t > 1.8) e.act = null; else { orient(e, a, b ?? e.route[e.seg - 1], dt); return } }
    if (!b) { e.prog = 0; orient(e, a, { p: w.core.pos }, dt); return }
    const L = dist(a.p, b.p)
    e.segT += e.def.speed * (e.st.slow > 0 ? 0.5 : 1) * dt / L
    if (e.segT >= 1) { e.seg++; e.segT = 0 }
    const A = e.route[e.seg], B = e.route[e.seg + 1]
    e.pos = B ? [0, 1, 2].map((i) => lerp(A.p[i], B.p[i], e.segT)) : [...A.p]
    e.prog = e.route.length - e.seg - e.segT
    e.climb = { n: A.n }
    orient(e, A, B ?? { p: w.core.pos }, dt)
  },
}
function orient(e, a, b, dt) {
  const u = norm(a.n), want = norm(sub(b.p, e.pos)), fr = e.frame, k = Math.min(1, dt * 4)
  const up = norm([0, 1, 2].map((i) => lerp(fr.u[i], u[i], k)))
  let f = norm([0, 1, 2].map((i) => lerp(fr.f[i], want[i], k)))
  f = norm(sub(f, mul(up, f[0] * up[0] + f[1] * up[1] + f[2] * up[2])))
  e.frame = { u: up, f, r: cross(f, up) }
}

const colossus = {
  init(w, e) {
    e.stage = 0; e.spots = w.map.bossSpots; e.pos = add(e.spots[0].pos, [0, -14, 0]); e.yaw = e.spots[0].yaw; e.stageT = 0; e.rise = 3
    e.climbT = 0
    e.weak = [0, 1, 2].map((i) => ({ off: [[0, 9.2, -2.3], [-2.6, 10.6, -1.4], [2.6, 10.6, -1.4]][i], r: 1.05, mult: 1, any: true, hp: 1150, id: i, open: i === 0 }))
    e.hold = () => { const k = e.weak.find((x) => !x.dead && x.open !== false); return k ? [rot(e, add(k.off, [0, 0.4, -1.9]))] : [] }
    e.atk = 4; e.shake = 0
    e.modDamage = (ww, x, amt, src) => {
      if (src.weak) { if (hitPart(ww, x, amt * 1.5, src.weak, 'Core')) { x.hp = Math.max(alive(x).length ? 1 : 0.1, x.hp - x.maxHp * 0.3); x.st.stun = 3; x.stageT = Math.max(x.stageT, 40); if (!alive(x).length) x.hp = 0.1 } return { amt: alive(x).length ? 0 : amt * 50 } }
      return { amt: Math.max(0, Math.min(amt * 0.04, x.hp - x.maxHp * 0.3 * alive(x).length)), blocked: !src.aoe }
    }
  },
  tick(w, e, dt) {
    const spot = e.spots[e.stage]
    e.prog = 10 - e.stage
    e.pos = [0, 1, 2].map((i) => e.pos[i] + clamp(spot.pos[i] - e.pos[i], -6 * dt, 6 * dt))
    e.yaw = turn(e.yaw, spot.yaw, dt)
    const settled = dist(e.pos, spot.pos) < 0.3
    if (e.st.stun > 0 || !settled) return
    e.stageT += dt; e.atk -= dt
    if (e.stageT > 46 && e.stage < 2) {
      e.stage++; e.stageT = 0; e.atk = 5
      for (const h of w.heroes) if (h.latch?.id === e.id) { h.latch = null; h.vel = [0, 9, 0] }
      const next = e.weak.find((k) => !k.dead && !k.open)
      if (next) next.open = true
      w.emit('colossusClimb', { stage: e.stage, pos: center(e) })
      return
    }
    const hung = w.heroes.filter((h) => h.latch?.id === e.id)
    e.shake = hung.length ? e.shake + dt : 0
    if (e.shake > 6.5) { e.shake = 0; for (const h of hung) { h.latch = null; h.vel = [-Math.sin(e.yaw) * 14, 9, -Math.cos(e.yaw) * 14]; h.dj = true } w.emit('shakeOff', { pos: center(e) }) }
    if (e.atk <= 0) {
      e.atk = 5.2 - e.stage * 0.6
      const fwd = [-Math.sin(e.yaw), 0, -Math.cos(e.yaw)], lvl = e.pos[1] + 0
      const reach = w.towers.filter((t) => Math.abs(t.pos[1] - lvl) < 7 && distXZ(t.pos, e.pos) < 26)
      const h = w.heroes.find((x) => !x.dead && !x.latch && Math.abs(x.pos[1] - lvl) < 7)
      const at = reach.length && w.rng.next() < 0.6 ? [...w.rng.pick(reach).pos] : h ? [...h.pos] : add(e.pos, fwd, 12)
      if (e.stage === 2 && e.stageT > 30) { e.act = { t: 0 }; telegraph(w, w.core.pos, 5, 2, () => { if (!e.dead && e.st.stun <= 0) { damageCore(w, e.def.core, w.core.pos); enemyBlast(w, add(w.core.pos, [0, 1, 0]), 5, 40) } }) } else telegraph(w, at, 3.8, 1.5, () => { if (!e.dead && e.st.stun <= 0) enemyBlast(w, add(at, [0, 0.6, 0]), 3.8, e.def.dmg, { sap: 5 }) })
      e.act = { t: 0, at, hand: w.rng.int(2) }
      w.emit('colossusSwing', { pos: center(e) })
    }
    if (e.act) { e.act.t += dt; if (e.act.t > 2.6) e.act = null }
  },
}
export const BOSS = { battery, crab, colossus }
