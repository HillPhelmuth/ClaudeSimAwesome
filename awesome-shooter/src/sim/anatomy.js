import { add, clamp, dist, len, norm, sub } from './vec.js'
import { dropAmmo, dropArmor, dropHealth } from './drops.js'

// Enemies are built from parts. Each part is a sphere on the body with its own health; a part goes from
// whole to torn at half health, and comes off at zero. What is lost decides how the enemy fights on.
export const axes = (yaw) => ({ f: [-Math.sin(yaw), 0, -Math.cos(yaw)], r: [Math.cos(yaw), 0, -Math.sin(yaw)] })
export function toWorld(e, l) { const s = Math.sin(e.yaw), c = Math.cos(e.yaw), k = e.crawl ? 0.42 : 1; return [e.pos[0] + c * l[0] - s * l[2], e.pos[1] + l[1] * k, e.pos[2] - s * l[0] - c * l[2]] }
export const bodyMid = (e) => [e.pos[0], e.pos[1] + e.h * (e.crawl ? 0.24 : 0.55), e.pos[2]]

export function makeParts(def, k) { const o = {}; for (const id in def.parts) { const d = def.parts[id]; o[id] = { hp: (d.hp ?? Infinity) * k, max: (d.hp ?? Infinity) * k, state: 0 } } return o }

// First part hit by a ray. Returns { t, e, part } or null.
export function rayEnemy(e, o, d, max, pad = 0) {
  const c = [e.pos[0], e.pos[1] + e.h / 2, e.pos[2]], R = e.def.bound ?? Math.max(e.h * 0.62, e.r) + 0.5, m = sub(o, c), b = m[0] * d[0] + m[1] * d[1] + m[2] * d[2]
  if (m[0] * m[0] + m[1] * m[1] + m[2] * m[2] - (b < 0 ? b * b : 0) > (R + pad) ** 2) return null
  let best = null
  for (const id in e.def.parts) {
    const p = e.def.parts[id]
    if (e.parts[id].state === 2) continue
    const q = sub(o, toWorld(e, p.at)), r = p.r + pad, bb = q[0] * d[0] + q[1] * d[1] + q[2] * d[2], cc = q[0] * q[0] + q[1] * q[1] + q[2] * q[2] - r * r
    if (cc > 0 && bb > 0) continue
    const disc = bb * bb - cc
    if (disc < 0) continue
    const t = Math.max(0, -bb - Math.sqrt(disc))
    // Weak spots win against the flesh right behind or beside them.
    const score = t - (p.weak ? 0.35 : 0)
    if (t <= max && (!best || score < best.score)) best = { t, e, part: id, score }
  }
  return best
}
export function rayEnemies(w, o, d, max, { skip = null, pad = 0, all = false } = {}) {
  let best = null
  const list = []
  for (const e of w.enemies) { if (e.dead || e === skip || e.ghost) continue; const h = rayEnemy(e, o, d, best && !all ? best.t : max, pad); if (h) { if (all) list.push(h); else if (!best || h.t < best.t) best = h } }
  return all ? list.sort((a, b) => a.t - b.t) : best
}

// o: { src: 'player' | enemy | null, part, dir, pos, kind, dist, knock }
export function damage(w, e, amount, o = {}) {
  if (e.dead || e.ghost) return 0
  const def = e.def, mine = o.src === 'player', part = o.part && e.parts[o.part]?.state !== 2 ? o.part : null, pd = part ? def.parts[part] : null
  // A shot never hurts its own kind, so fireballs only start fights between different monsters.
  if (o.src?.type === e.type && o.kind === 'shot') return 0
  let d = amount
  if (e.ward && o.kind !== 'exec' && o.kind !== 'env') { d *= 0.15; w.emit('warded', { pos: o.pos ?? bodyMid(e) }) }
  if (def.guard) d = def.guard(w, e, d, o)
  if (d <= 0) return 0
  if (pd) d *= pd.mult ?? 1
  if (part && pd.hp) {
    const q = e.parts[part], was = q.state
    q.hp -= d
    if (q.hp <= 0 && was < 2) sever(w, e, part, o)
    else if (q.hp <= q.max * 0.5 && was === 0) { q.state = 1; w.emit('torn', { e, part, pos: o.pos, dir: o.dir }) }
    if (pd.plate && was < 2) d *= 0.3
  }
  if (part && e.wounds.length < 14 && o.pos) e.wounds.push({ part, n: norm(sub(o.pos, toWorld(e, pd.at))), yaw: e.yaw, s: clamp(d / 40, 0.5, 1.3) })
  e.hp -= d; e.flash = 0.09; e.lastHit = w.time
  if (o.knock && !e.pin) { const k = o.knock * (def.heavy ? 0.12 : 1) / (def.mass ?? 1), n = o.dir ?? [0, 0, 0]; e.vel[0] += n[0] * k; e.vel[2] += n[2] * k; e.vel[1] += Math.max(0, n[1]) * k + (def.heavy ? 0 : k * 0.2) }
  if (mine) { w.stats.dealt += d; w.wake(e) }
  w.emit('hit', { e, part, pos: o.pos ?? bodyMid(e), dir: o.dir ?? [0, 1, 0], dmg: d, kind: o.kind, crit: (pd?.mult ?? 1) > 1, plate: !!pd?.plate, mine })
  if (e.hp <= 0) { kill(w, e, o); return d }
  // Pain, stagger and grudges.
  e.pain += d / e.max
  if (e.pain > (def.painAt ?? 0.25)) { e.pain = 0; if (!def.boss) { e.stun = Math.max(e.stun, def.heavy ? 0.12 : 0.28); if (e.act && !def.heavy) w.director.release(e) } }
  if (!def.boss && !def.fodder && !e.staggered && e.hp < e.max * 0.24) { e.staggered = true; e.stagger = 3.4; w.director.release(e); w.emit('stagger', { e, pos: bodyMid(e) }) }
  w.director.grudge(e, o.src, d)
  return d
}

export function sever(w, e, part, o = {}) {
  const q = e.parts[part], pd = e.def.parts[part]
  if (q.state === 2) return
  q.state = 2; q.hp = 0
  const pos = toWorld(e, pd.at)
  w.emit('sever', { e, part, pos, dir: o.dir ?? [0, 1, 0], plate: !!pd.plate })
  if (o.src === 'player' || o.src === null) { w.stats.severed++; dropArmor(w, pos, pd.armor ?? 1) }
  e.def.lost?.(w, e, part, o)
}

export function kill(w, e, o = {}) {
  if (e.dead) return
  e.dead = true; w.director.release(e)
  const c = bodyMid(e), mine = o.src === 'player', over = -e.hp, D = mine ? dist(w.player.pos, e.pos) : 99
  const gib = o.kind === 'exec' || o.kind === 'explosion' || o.kind === 'env' || over > (e.def.gibAt ?? e.max * 0.3) || (e.def.fodder && D < 6)
  if (mine || o.src === null || o.kind === 'env') { w.stats.kills++; w.lastKill = w.time }
  if (mine) {
    w.player.airDash = true; w.player.dj = true
    // The boot pays best, but any kill may leave a pack behind, so the shotgun never stays silent for long.
    if (o.kind === 'exec') dropAmmo(w, c, e.def.big ? 6 : 4); else if (o.kind === 'kick') dropAmmo(w, c, 2); else if (w.rng.next() < (e.def.fodder ? 0.5 : 0.85)) dropAmmo(w, c, 1)
    if (o.kind !== 'exec' && D < 11) dropHealth(w, c, Math.max(1, Math.round((e.def.fodder ? 1.6 : 3.4) * (1 - D / 14) * (e.def.big ? 2.2 : 1))))
  } else if (o.src?.type) w.stats.infight++
  w.emit(gib ? 'gib' : 'corpse', { e, pos: c, dir: o.dir ?? [0, 1, 0], force: clamp((o.knock ?? 6) + over * 0.05, 5, 22), kind: o.kind, mine })
  e.def.died?.(w, e, o)
}

// Everything within r is hurt, less towards the edge, and thrown outwards.
export function explode(w, pos, r, dmg, o = {}) {
  w.emit('explode', { pos: [...pos], r, look: o.look ?? 'fire' })
  for (const e of [...w.enemies]) {
    if (e.dead || e === o.skip) continue
    const c = bodyMid(e), L = Math.max(0, dist(c, pos) - e.r)
    if (L > r || !w.coll.lineClear(pos, c, (s) => !s.glass)) continue
    const k = 1 - 0.6 * L / r, dir = norm(add(sub(c, pos), [0, 0.6, 0]))
    let part = null, bd = 1e9
    for (const id in e.def.parts) if (e.parts[id].state !== 2 && e.def.parts[id].hp) { const q = dist(toWorld(e, e.def.parts[id].at), pos); if (q < bd) { bd = q; part = id } }
    damage(w, e, dmg * k, { src: o.src ?? null, dir, pos: add(c, dir, -e.r * 0.7), part, kind: 'explosion', knock: (o.knock ?? 13) * k, dist: dist(c, w.player.pos) })
  }
  for (const g of w.kegs) if (!g.dead && dist(g.pos, pos) < r) g.fuse = Math.min(g.fuse ?? 9, 0.08 + dist(g.pos, pos) * 0.03)
  w.level.blast(pos, r, dmg)
  const p = w.player, c = [p.pos[0], p.pos[1] + 0.9, p.pos[2]], q = sub(c, pos), L = Math.max(0, len(q) - 0.5)
  if (!p.dead && L < r && w.coll.lineClear(add(pos, norm(q), 0.05), c)) {
    const k = 1 - 0.55 * L / r, mine = o.src === 'player'
    if (!o.friendly) w.hurt(dmg * k * (mine ? (p.has('censer') ? 0.05 : 0.16) : 0.32), { from: pos, src: o.src, kind: 'explosion' })
    const n = norm([q[0], Math.max(q[1], 0.4) + 0.35, q[2]]), J = (o.jump ?? 15) * k
    if (p.vel[1] < 0) p.vel[1] = 0
    p.vel[0] += n[0] * J; p.vel[1] += n[1] * J; p.vel[2] += n[2] * J; p.grounded = false; p.launched = 0.2; p.dashT = 0
  }
}
