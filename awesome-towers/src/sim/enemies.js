import { ENEMIES } from '../content/enemies.js'
import { BOSS } from './bosses.js'
import { center, damage, damageCore, damageHero, detach, kill} from './combat.js'
import { newStatus, speedMul, tickStatus } from './elements.js'
import { damageTower, towerBox } from './towers.js'
import { add, clamp, dist, distXZ, len, lerp, mul, norm, sub, turn, yawOf } from './vec.js'

export function spawnEnemy(w, type, spawnId, opt = {}) {
  const def = ENEMIES[type], sp = w.map.spawns.find((s) => s.id === spawnId) ?? w.map.spawns[0]
  const k = opt.hpK ?? 1
  const e = { id: w.nextId(), type, def, pos: opt.pos ? [...opt.pos] : add(sp.pos, [w.rng.range(-1, 1) * (sp.w ?? 1.6), 0.02, w.rng.range(-1, 1)]), vel: [0, 0, 0], yaw: sp.yaw ?? 0, r: def.r, h: def.h, hp: def.hp * k, maxHp: def.hp * k, st: newStatus(),
    weak: (def.weak ?? []).map((x) => ({ ...x })), prog: 999, cd: w.rng.range(0, 0.6), wind: 0, act: null, air: false, airT: 0, climb: null, slide: [0, 0], stride: w.rng.range(0, 6), flash: 0, focus: 0, ward: 0, wardBy: 0, hurtT: 0, stuck: 0, bob: w.rng.range(0, 6), spawnT: 0.6, off: [w.rng.range(-0.9, 0.9), w.rng.range(-0.9, 0.9)], sapT: 0 }
  if (def.climbs) { const c = w.map.climb.filter((p) => p.spawn === spawnId); if (c.length) { const p = w.rng.pick(c); e.route = p.pts; e.seg = 0; e.segT = 0; e.pos = [...p.pts[0].p]; e.climb = { n: p.pts[0].n } } }
  if (def.fly) { const p = w.map.air.find((x) => x.spawn === spawnId) ?? w.map.air[0]; e.route = p.pts; e.seg = 0; e.pos = add(p.pts[0], [w.rng.range(-2, 2), w.rng.range(-1, 1), w.rng.range(-2, 2)]) }
  if (def.boss) BOSS[type].init(w, e)
  w.enemies.push(e)
  w.seen.add(type)
  w.emit('spawn', { type, pos: e.pos, id: e.id })
  return e
}

export function tickEnemies(w, dt) {
  const E = w.enemies
  for (const e of E) { if (e.dead) continue; const p0 = e.pos[0], p2 = e.pos[2], y0 = e.pos[1]; step(w, e, dt); if (!e.air) { e.vel[0] = lerp(e.vel[0], (e.pos[0] - p0) / dt, 0.2); e.vel[2] = lerp(e.vel[2], (e.pos[2] - p2) / dt, 0.2); e.vel[1] = 0; e.stride += Math.hypot(e.pos[0] - p0, e.pos[1] - y0, e.pos[2] - p2) } }
  w.enemies = E.filter((e) => !e.dead)
}

function step(w, e, dt) {
  for (const k of ['flash', 'hurtT', 'focus', 'cd', 'spawnT', 'vaultCd']) if (e[k] > 0) e[k] -= dt
  tickStatus(w, e, dt)
  if (e.dead) return
  if (e.pos[1] < w.map.killY && !e.def.boss) { kill(w, e, { pit: true, hero: e.hurtBy }); return }
  if (w.map.water > -50 && !e.def.fly) { const d = w.map.water - e.pos[1]; if (d > 0.1) e.st.wet = Math.max(e.st.wet, 1); if (d > 1.7 && !e.def.boss && !e.climb) { damage(w, e, 30 * dt, { aoe: true, dot: true }); if (e.dead) return } }
  if (e.def.boss) { BOSS[e.type].tick(w, e, dt); return }
  if (e.air) { airStep(w, e, dt); return }
  const mul_ = speedMul(e), held = e.st.frozen > 0 || e.st.stun > 0
  if (held) { e.act = null; slideStep(w, e, dt); return }
  if (e.act) runAttack(w, e, dt)
  if (e.def.fly) return flyStep(w, e, dt, mul_)
  if (e.climb) return climbStep(w, e, dt, mul_)
  if (e.def.hex) hex(w, e, dt)
  groundStep(w, e, dt, mul_)
}

// Everyone moves with a body no wider than the nav grid's clearance, so any routed cell can really be walked.
const SLIM = 0.34
function moveBody(w, e, dx, dy, dz, stepH) {
  const r = e.r, h = e.h
  e.r = Math.min(r, SLIM); e.h = Math.min(h, 1.8); e.grounded = true
  const res = w.coll.move(e, dx, dy, dz, { stepH })
  e.r = r; e.h = h
  return res
}
export function airStep(w, e, dt) {
  e.airT += dt
  if (e.airT > 7) { e.air = false; e.airT = 0; e.vel = [0, 0, 0]; if (!e.def.fly) rescue(w, e); return }
  e.vel[1] -= 22 * dt
  const s = Math.hypot(e.vel[0], e.vel[2]), vy = e.vel[1]
  const res = moveBody(w, e, e.vel[0] * dt, e.vel[1] * dt, e.vel[2] * dt, 0.2)
  if ((res.hitX || res.hitZ) && s > 7) { w.stats.wallHits++; damage(w, e, (s - 5) * 8, { hero: e.hurtBy, aoe: true }); w.emit('thud', { pos: center(e), s }); e.st.stun = Math.max(e.st.stun, 0.7) }
  if (res.hitX) e.vel[0] *= -0.3
  if (res.hitZ) e.vel[2] *= -0.3
  if (res.ceiling && vy > 0) { if (vy > 8) damage(w, e, (vy - 6) * 7, { hero: e.hurtBy, aoe: true }); e.vel[1] = 0 }
  if (e.dead) return
  if (res.landed && vy <= 0) {
    if (vy < -13 && !e.noFall) { damage(w, e, (-vy - 11) * 9, { hero: e.hurtBy, aoe: true }); w.emit('thud', { pos: e.pos, s: -vy }) }
    if (e.dead) return
    e.noFall = false; e.air = false; e.airT = 0; e.slide = [e.vel[0], e.vel[2]]; e.vel = [0, 0, 0]
    if (!e.def.fly) e.st.stun = Math.max(e.st.stun, 0.35)
  }
  if (e.def.fly && e.st.frozen <= 0 && e.st.root <= 0 && e.airT > 0.9) { e.air = false }
}

// Knockback carries on along the floor; ice hardly slows it.
function slideStep(w, e, dt) {
  const s = Math.hypot(...e.slide)
  if (s > 0.1) {
    const k = Math.exp(-(e.onIce ? 0.5 : 7) * dt)
    e.slide[0] *= k; e.slide[1] *= k
    const res = moveBody(w, e, e.slide[0] * dt, 0, e.slide[1] * dt, 0.3)
    if ((res.hitX || res.hitZ) && s > 6) { damage(w, e, (s - 4) * 8, { hero: e.hurtBy, aoe: true }); e.slide = [0, 0] }
  }
  if (!e.climb && !e.def.fly) stick(w, e)
}
function stick(w, e) {
  const g = w.coll.groundBelow(e.pos[0], e.pos[1] + 0.35, e.pos[2], Math.min(e.r, SLIM) * 0.98, 1)
  if (g > -Infinity) { e.pos[1] = g; return true }
  e.air = true; e.airT = 0; e.vel = [e.vel[0], 0, e.vel[2]]
  return false
}

export function beginAttack(e, target, wind = 0.35) { if (e.cd > 0 || e.act) return false; e.act = { t: 0, wind, target }; return true }
function runAttack(w, e, dt) {
  const a = e.act
  a.t += dt
  if (a.t < a.wind || a.hit) { if (a.t > a.wind + 0.25) { e.act = null } return }
  a.hit = true; e.cd = e.def.cd
  const T = a.target
  if (T.kind === 'hero') { const h = T.h; if (!h.dead && dist(h.pos, e.pos) < e.def.reach + e.r + 0.9) damageHero(w, h, e.def.dmg, { pos: e.pos }) } else if (T.kind === 'tower') { if (w.towers.includes(T.t)) damageTower(w, T.t, e.def.dmg * (e.def.breaker && T.t.def.wall ? e.def.breaker : 1)) } else if (T.kind === 'core') damageCore(w, e.def.core, e.pos)
  else if (T.kind === 'lure') { T.z.hp -= e.def.dmg; if (T.z.hp <= 0) T.z.life = 0 }
  w.emit('swipe', { pos: center(e), type: e.type, big: !!e.def.big })
}

const boxGap = (e, t) => { const b = towerBox(t); return Math.hypot(Math.max(b.min[0] - e.pos[0], 0, e.pos[0] - b.max[0]), Math.max(b.min[2] - e.pos[2], 0, e.pos[2] - b.max[2])) }

function groundStep(w, e, dt, sm) {
  const n = w.nav.near(e.pos[0], e.pos[1] + 0.2, e.pos[2], 1.6, 0.9)
  if (!n && w.coll.pointInSolid(e.pos[0], e.pos[1] + 0.3, e.pos[2])) { const up = w.nav.near(e.pos[0], e.pos[1], e.pos[2], 0, 2.5); if (up) e.pos[1] = up.y + 0.02; else rescue(w, e); return }
  const lure = e.def.saps ? null : w.zones.find((z) => z.type === 'lure' && dist(z.pos, e.pos) < z.r)
  if (standing(w, e, n, dt)) return
  const hunting = e.def.saps && !(e.noHunt > 0) && w.distTower && n && w.distTower[n.id] > 1.5 && w.distTower[n.id] < Infinity
  const D = hunting ? w.distTower : w.distCore
  e.prog = n && w.distCore[n.id] < Infinity ? w.distCore[n.id] : e.prog
  let goal = null, face = null
  // Who is worth hitting right now?
  const near = w.heroes.reduce((b, h) => (!h.dead && !h.perch && (!b || dist(h.pos, e.pos) < dist(b.pos, e.pos)) ? h : b), null)
  const hd = near ? dist(near.pos, e.pos) : 99
  if (e.st.blind <= 0 && !e.def.saps) {
    if (e.def.hex) { if (hd < e.def.reach && e.cd <= 0) { face = near.pos; hexbolt(w, e, add(near.pos, [0, 1, 0])) } } else if (near && hd < e.def.reach + e.r + 0.4 && Math.abs(near.pos[1] - e.pos[1]) < 1.8) { beginAttack(e, { kind: 'hero', h: near }, e.def.big ? 0.7 : 0.35); face = near.pos; if (!e.def.big) goal = [...e.pos] } else if (near && e.hurtBy === near && e.hurtT > 0 && hd < 7 && Math.abs(near.pos[1] - e.pos[1]) < 1.5 && !e.def.big && !e.def.vault) goal = near.pos
  }
  if (lure && !goal) { goal = lure.pos; if (dist(lure.pos, e.pos) < 1.6 + e.r) { beginAttack(e, { kind: 'lure', z: lure }); goal = [...e.pos] } }
  if (e.def.saps && sap(w, e, dt)) return
  if (!goal && dist(e.pos, w.core.pos) < 2.6 + e.r) { beginAttack(e, { kind: 'core' }, e.def.big ? 0.7 : 0.4); face = w.core.pos; goal = [...e.pos] }
  if (!goal) {
    const at = n ?? w.nav.find(e.pos[0], e.pos[1], e.pos[2], 6, 5)
    const to = at ? (n ? w.nav.descend(D, at, 4, e.pos) : at) : null
    if (to && (to !== at || !n)) { goal = [to.x, to.y, to.z]; e.stuck = 0; if (to.wall === 0 && n && Math.hypot(to.x - n.x, to.z - n.z) > 2.5 && w.nav.straight(e.pos, { x: to.x + e.off[0], y: to.y, z: to.z + e.off[1] })) { goal[0] += e.off[0]; goal[2] += e.off[1] } } else {
      if (n && D[n.id] === 0 && !hunting) goal = w.core.pos
      e.stuck += dt
      if (e.stuck > 4) { rescue(w, e); return }
    }
  }
  let dx = 0, dz = 0
  if (goal) { dx = goal[0] - e.pos[0]; dz = goal[2] - e.pos[2]; const L = Math.hypot(dx, dz); if (L > 0.15) { dx /= L; dz /= L } else { dx = dz = 0 } }
  // A solid tower in the way: runners vault walls, everyone else breaks it.
  if (dx || dz) for (const t of w.towers) {
    if (!t.solid || Math.abs(t.pos[1] - e.pos[1]) > 1.6 || boxGap(e, t) > e.r + 0.35) continue
    const b = towerBox(t), cx = clamp(e.pos[0], b.min[0], b.max[0]) - e.pos[0], cz = clamp(e.pos[2], b.min[2], b.max[2]) - e.pos[2]
    if (cx * dx + cz * dz < 0.02) continue
    if (e.def.vault && t.def.wall && !(e.vaultCd > 0) && sm > 0) { e.vaultCd = 2; e.air = true; e.airT = 0; e.vel = [dx * 6.5, 10.5, dz * 6.5]; w.emit('vault', { pos: e.pos }); return }
    beginAttack(e, { kind: 'tower', t }, e.def.big ? 0.7 : 0.4); face = t.pos
    if (e.def.saps) dx = dz = 0
    break
  }
  const sp = e.def.speed * sm * (e.act ? 0.25 : 1) * (e.spawnT > 0 ? 0.5 : 1) * (e.speedK ?? 1)
  let mx = dx * sp, mz = dz * sp
  if (dx || dz) e.yaw = turn(e.yaw, yawOf(dx, dz), dt * (e.def.big ? 3 : 8))
  if (face) e.yaw = turn(e.yaw, yawOf(face[0] - e.pos[0], face[2] - e.pos[2]), dt * 10)
  // Personal space.
  if (sm > 0) for (const o of w.enemies) { if (o === e || o.air || o.climb || o.def.fly || o.def.boss) continue; const ox = e.pos[0] - o.pos[0], oz = e.pos[2] - o.pos[2], m = (e.r + o.r) * 1.05, q = ox * ox + oz * oz; if (q < m * m && Math.abs(e.pos[1] - o.pos[1]) < 1.5) { const l = Math.sqrt(q) || 0.01, k = (1 - l / m) * 4 * Math.min(2, o.def.mass / e.def.mass); mx += (ox / l || 1) * k; mz += (oz / l) * k } }
  const s = Math.hypot(...e.slide)
  if (s > 0.1) { const k = Math.exp(-(e.onIce ? 0.5 : 7) * dt); e.slide[0] *= k; e.slide[1] *= k; mx += e.slide[0]; mz += e.slide[1] }
  moveBody(w, e, mx * dt, 0, mz * dt, 0.62)
  stick(w, e)
}

// Nobody may stand around forever: a wave only ends when everyone is dealt with.
function standing(w, e, n, dt) {
  e.noHunt = Math.max(0, (e.noHunt ?? 0) - dt)
  const s = e.st, busy = e.act || e.cd > 0 || e.sapT > 0 || s.root > 0 || s.stun > 0 || s.frozen > 0
  if (busy || !e.spot || distXZ(e.pos, e.spot) > 0.7) { e.spot = [...e.pos]; e.still = 0; return false }
  e.still += dt
  if (e.still < 5) return false
  e.still = 0
  // A sapper that cannot see its target gives up on it for a while; anyone else is moved a few steps on.
  if (e.def.saps && !e.noHunt) { e.noHunt = 25; return false }
  const to = n && w.nav.descend(w.distCore, n, 6)
  if (!to || to === n) { rescue(w, e); return true }
  w.emit('poof', { pos: [...e.pos] }); e.pos = [to.x, to.y + 0.02, to.z]; w.emit('poof', { pos: [...e.pos] })
  return true
}

// Cut off from every route (knocked into a corner, bridge gone): climb out at the nearest place that has one.
export function rescue(w, e) {
  e.stuck = 0
  let best = null, bd = Infinity
  for (const n of w.nav.nodes) { if (!n || !(w.distCore[n.id] < Infinity)) continue; const d = (n.x - e.pos[0]) ** 2 + (n.z - e.pos[2]) ** 2 + ((n.y - e.pos[1]) * 1.5) ** 2; if (d < bd) { bd = d; best = n } }
  if (best) { w.emit('poof', { pos: [...e.pos] }); e.pos = [best.x, best.y + 0.02, best.z]; w.emit('poof', { pos: [...e.pos] }) }
}

function sap(w, e, dt) {
  if (!w.distTower) return false
  e.tick = (e.tick ?? 0) + dt
  if (e.tick > 0.9) { e.tick = 0; w.emit('sapTick', { pos: e.pos, id: e.id }) }
  const t = w.towers.filter((x) => x.disabled <= 0 && x.building <= 0 && x.carried == null && distXZ(x.pos, e.pos) < 3.4 && Math.abs(x.pos[1] - e.pos[1]) < 13 && (w.sapClaims[x.id] ?? e.id) === e.id && w.coll.lineClear(add(e.pos, [0, 1.2, 0]), add(x.pos, x.n, 0.5), (s) => !s.tower)).sort((a, b) => dist(a.pos, e.pos) - dist(b.pos, e.pos))[0]
  if (!t) { e.sapT = 0; return false }
  if (e.st.root > 0) return true
  w.sapClaims[t.id] = e.id
  e.yaw = turn(e.yaw, yawOf(t.pos[0] - e.pos[0], t.pos[2] - e.pos[2]), dt * 10)
  e.sapT += dt
  if (e.sapT > 1.7) {
    e.sapT = 0; delete w.sapClaims[t.id]
    const p = add(t.pos, t.n, 0.6)
    if (dist(p, e.pos) < 4) { t.disabled = 20; damageTower(w, t, t.maxHp * 0.15); w.emit('sapped', { id: t.id, pos: p }) } else { const from = add(e.pos, [0, 1.3, 0]); w.shoot({ kind: 'sapbomb', pos: from, vel: mul(norm(sub(p, from)), 15), dmg: t.maxHp * 0.15, sap: 20, owner: 'enemy', life: 2, r: 0.2 }) }
    w.distTowerDirty = true
  }
  return true
}

function hex(w, e, dt) {
  e.hexT = (e.hexT ?? 1.5) - dt
  if (e.hexT > 0) return
  e.hexT = 4.5
  let n = 0
  for (const o of w.enemiesNear(center(e), 10)) if (o !== e && n < 4 && !(o.ward > 0) && !o.def.boss && o.type !== 'hexer') { o.ward = 70; o.wardBy = e.id; n++; w.emit('ward', { a: center(e), b: center(o) }) }
  if (n) e.act = null
}
function hexbolt(w, e, to) { e.cd = e.def.cd; const from = add(e.pos, [0, 1.7, 0]); w.shoot({ kind: 'hexbolt', pos: from, from, vel: mul(norm(sub(to, from)), 13), dmg: e.def.dmg, owner: 'enemy', r: 0.25, life: 3 }); w.emit('hexbolt', { pos: from }) }

function flyStep(w, e, dt, sm) {
  e.bob += dt * 3
  const last = e.route.length - 1
  let goal = e.seg <= last ? e.route[e.seg] : add(w.core.pos, [Math.sin(e.bob * 0.3 + e.id) * 3.5, 3.2, Math.cos(e.bob * 0.3 + e.id) * 3.5])
  e.prog = dist(e.pos, w.core.pos) + (e.seg <= last ? 4 : 0)
  if (e.seg <= last && dist(e.pos, goal) < 2.5) e.seg++
  const d = norm(sub(goal, e.pos)), s = e.def.speed * sm
  e.pos = add(e.pos, [d[0], d[1] + Math.sin(e.bob) * 0.25, d[2]], s * dt)
  for (const o of w.enemies) if (o !== e && o.def.fly) { const q = sub(e.pos, o.pos), l = len(q); if (l < 1.3 && l > 0.01) e.pos = add(e.pos, q, dt * 2 / l) }
  let face = d
  if (e.cd <= 0 && e.st.blind <= 0) {
    const from = center(e), clear = (p) => w.coll.lineClear(from, p, (x) => !x.tower)
    const h = w.heroes.find((x) => !x.dead && dist(x.pos, e.pos) < e.def.reach && clear(add(x.pos, [0, 1, 0])))
    const to = h ? add(h.pos, [0, 1, 0]) : e.seg > last ? add(w.core.pos, [0, 1.5, 0]) : (() => { const t = w.towers.find((x) => x.carried == null && dist(x.pos, e.pos) < 9 && clear(add(x.pos, x.n, 1))); return t && add(t.pos, t.n, 0.8) })()
    if (to) { e.cd = e.def.cd; face = sub(to, from); w.shoot({ kind: 'gloom', pos: from, from, vel: mul(norm(face), 15), dmg: h ? e.def.dmg : e.seg > last ? 5 : e.def.dmg, owner: 'enemy', r: 0.2, life: 2.5 }); w.emit('gloom', { pos: from }) }
  }
  e.yaw = turn(e.yaw, yawOf(face[0], face[2]), dt * 5)
}

function climbStep(w, e, dt, sm) {
  const a = e.route[e.seg], b = e.route[e.seg + 1]
  if (!b) { e.climb = null; return }
  e.climb = { n: a.n, d: norm(sub(b.p, a.p)) }
  let rest = 0
  for (let i = e.seg; i < e.route.length - 1; i++) rest += dist(e.route[i].p, e.route[i + 1].p)
  const L = dist(a.p, b.p)
  e.prog = rest - e.segT * L
  const t = w.towers.find((x) => x.carried == null && x.type !== 'thorn' && dist(add(x.pos, x.n, 0.5), e.pos) < e.def.reach + 0.8)
  if (t) { beginAttack(e, { kind: 'tower', t }); return }
  e.segT += e.def.speed * sm * dt / Math.max(L, 0.01)
  if (e.segT >= 1) { e.seg++; e.segT = 0; if (e.seg >= e.route.length - 1) { e.pos = [...b.p]; detach(e); e.noFall = true; e.air = true; e.airT = 0; e.vel = [0, 0, 0]; return } }
  const A = e.route[e.seg], B = e.route[e.seg + 1]
  e.pos = [lerp(A.p[0], B.p[0], e.segT), lerp(A.p[1], B.p[1], e.segT), lerp(A.p[2], B.p[2], e.segT)]
  e.climb = { n: A.n, d: norm(sub(B.p, A.p)) }
}
