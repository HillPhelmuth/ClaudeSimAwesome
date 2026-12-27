// Who hits whom, and what is left afterwards.
import { BUILDINGS } from '../content/buildings.js'
import { FACTIONS } from '../content/factions.js'
import { ARMOUR, UNITS } from '../content/units.js'
import { crack, igniteAt } from './cells.js'
import { CS } from './grid.js'
import { headingOf, angDiff, clamp, len, rand, sin, cos } from './num.js'
import { heroXp } from './heroes.js'
import { makeUnit } from './units.js'

export const valueOf = (e) => { const d = e.b ? BUILDINGS[e.t] : UNITS[e.t]; return d.cost[0] + d.cost[1] * 1.5 || d.hp * 0.25 }
// Height that counts in a fight: ground level, plus one on a wall or tower.
export const heightOf = (w, e) => w.m.lvl[w.g.cell(e.x, e.z)] + (e.perch || (e.b && BUILDINGS[e.t].high) ? 1 : 0)
export const radiusOf = (e) => (e.b ? Math.min(e.w, e.h) * CS * 0.5 : UNITS[e.t].r)
// Distance from a point to the edge of something.
export function gap(e, x, z) {
  if (!e.b) return len(e.x - x, e.z - z) - UNITS[e.t].r
  const dx = Math.max(0, Math.abs(x - e.x) - (e.w * CS) / 2), dz = Math.max(0, Math.abs(z - e.z) - (e.h * CS) / 2)
  return len(dx, dz)
}
// How far this one can hit that one, from edge to edge.
export function reach(w, u, t) {
  const a = w.def(u).atk; let r = a.rng
  if (a.melee) return r + (u.b ? 0 : 0.25)
  if (u.b) r *= 1 + w.mod(u.team, 'rng.tower')
  if (a.arc) r *= 1 + w.mod(u.team, 'rng.siege')
  if (heightOf(w, u) > heightOf(w, t)) r *= 1.18
  if (u.focusT > 0) r *= 1.25
  return r
}

// src: { id, team, x, z }, or null for the weather and the ground
export function damage(w, t, amount, kind, src = null, o = {}) {
  if (t.dead || t.under || (t.b && t.ghost)) return 0
  const d = w.def(t), S = src ? w.ent(src.id) : null, byTeam = src ? src.team : -1
  let v = amount * (ARMOUR[kind]?.[t.b ? 'struct' : d.arm] ?? 1)
  if (src) {
    const T = w.s.teams[byTeam].mod
    if (kind === 'shot' && T['dmg.shot']) v *= 1 + T['dmg.shot']
    if (kind === 'acid' && T['dmg.acid']) v *= 1 + T['dmg.acid']
    if (S && !S.b) {
      const a = UNITS[S.t]
      if (a.atk?.melee && T['dmg.melee']) v *= 1 + T['dmg.melee']
      if (a.cav && T['dmg.cav']) v *= 1 + T['dmg.cav']
      if (T.desperate && S.hp < S.mhp * 0.5) v *= 1 + T.desperate
      if (T.home && w.s.g.gteam[w.g.cell(S.x, S.z)] === byTeam + 1) v *= 1 + T.home
      if (S.lv) v *= 1 + S.lv * 0.1
      if (S.dmgT > 0) v *= S.dmgV
      if (S.warm < 35) v *= 0.85
    }
    if (S) { const up = heightOf(w, S) - heightOf(w, t); if (up > 0) v *= 1.2; else if (up < 0 && !UNITS[S.t]?.atk?.arc) v *= 0.8 }
  }
  if (t.b) {
    if (t.trap) v *= kind === 'blast' || kind === 'crush' ? 1 : 0.4
    if (!t.done) v *= 1.4
    if (o.bld) v *= o.bld
    if (t.mod === 'glaze') v *= kind === 'fire' ? 1.6 : 0.62
  } else {
    if (src && !o.flat) {
      const side = Math.abs(angDiff(headingOf(src.x - t.x, src.z - t.z), t.hd)), front = t.wallT > 0 ? 0.15 : d.front ?? 1
      const soft = d.arm === 'machine' || d.front || d.arm === 'plate' ? 1 : 0.4 // squads turn more easily than machines
      v *= side < 1.05 ? front : side < 2.1 ? 1 + 0.25 * soft : 1 + 0.6 * soft
      if (side >= 1.05) o.flank = side >= 2.1 ? 2 : 1
    }
    const M = w.s.teams[t.team].mod
    if (M.armour) v *= 1 - M.armour
    if (t.armT > 0) v *= t.armV
    if (t.perch && kind !== 'blast' && kind !== 'fire') v *= 0.55
    if (t.rooted) v *= 0.5
    if (t.behind > 0 && (kind === 'shot' || kind === 'acid' || kind === 'pierce')) v *= 0.6
    if (w.s.g.tree[w.g.cell(t.x, t.z)] && (kind === 'shot' || kind === 'blast')) v *= 0.8
    if (t.lv) v *= 1 - t.lv * 0.04
  }
  if (t.team >= 0 && w.s.teams[t.team].bot && w.s.teams[t.team].tough) v /= w.s.teams[t.team].tough
  t.hp -= v
  if (v > 0) { t.hitT = 10; if (src && byTeam !== t.team) { t.foe = src.id; t.foeT = 60; if (t.b) w.s.teams[t.team].alarm = { x: t.x, z: t.z, t: w.s.tick } } }
  if (src && S && t.b && BUILDINGS[t.t].wall && UNITS[S.t]?.atk?.melee && !o.echo) { const th = (BUILDINGS[t.t].thorns ? BUILDINGS[t.t].thorns * (1 + w.mod(t.team, 'thorns')) : 0) + (t.mod === 'spikes' ? 14 : 0); if (th) damage(w, S, th, 'pierce', null, { echo: 1 }) }
  if (S && !t.b && t.t === 'thornback' && UNITS[S.t]?.atk?.melee && !o.echo) damage(w, S, 6 * (1 + w.mod(t.team, 'thorns')), 'pierce', { id: t.id, team: t.team, x: t.x, z: t.z }, { echo: 1, flat: 1 })
  if (t.hp <= 0) kill(w, t, src)
  return v
}
export const from = (e) => ({ id: e.id, team: e.team, x: e.x, z: e.z })

export function kill(w, t, src, how = '') {
  if (!t.b && t.o?.k === 'trade' && t.o.town >= 0) (w.s.teams[t.team].fear ??= {})[t.o.town] = w.s.tick
  if (t.dead) return
  t.dead = 1; t.hp = 0
  const s = w.s, d = w.def(t), T = s.teams[t.team], v = valueOf(t), mine = src && src.team === t.team
  w.emit('die', { id: t.id, t: t.t, b: t.b, x: t.x, z: t.z, hd: t.hd, team: t.team, w: t.w, h: t.h, how, big: d.heavy || t.b || d.hero })
  if (t.b) { clearBuilding(w, t); if (!t.trap && !d.wall) T.stat.razed++ } else { T.stat.lost++; T.stat.gone = (T.stat.gone ?? 0) + v }
  if (T.hero?.id === t.id) { T.hero.id = 0; T.hero.back = s.tick + 20 * (30 + T.hero.lv * 6); w.emit('herodown', { team: t.team }) }
  if (src && !mine) {
    const K = s.teams[src.team], S = w.ent(src.id); K.stat.killed++; K.stat.value += v
    heroXp(w, src.team, v * 0.22, t.x, t.z)
    if (K.f === 'drift') {
      const loot = Math.round(v * 0.13 * (1 + w.mod(src.team, 'loot'))); K.res[1] += loot; K.res[0] += loot * 0.7; K.got[1] += loot; K.stat.supply += loot
      if (loot > 3) w.emit('loot', { x: t.x, z: t.z, n: loot, team: src.team })
      if (S && !S.b && !UNITS[S.t].hero && UNITS[S.t].atk) { S.xp += v * (1 + w.mod(src.team, 'learn')); const lv = S.xp > 620 ? 3 : S.xp > 280 ? 2 : S.xp > 110 ? 1 : 0; if (lv > S.lv) { S.lv = lv; S.mhp *= 1.08; S.hp = Math.min(S.mhp, S.hp + S.mhp * 0.25); w.emit('rank', { id: S.id, lv, x: S.x, z: S.z, team: S.team }) } }
    }
    if (K.hero && UNITS[t.t]?.hero) heroXp(w, src.team, 90, t.x, t.z)
  }
  // what stays on the ground
  if (how !== 'sunk' && t.life < 0) {
    const metal = d.scrap ?? (t.b ? Math.round(d.cost[0] * 0.3) : 0)
    if (metal >= 12 && !t.trap && !d.wall) s.wrecks.push({ id: w.nextId(), x: t.x, z: t.z, amt: metal, max: metal, t: t.t, hd: t.hd ?? 0, big: d.heavy ? 1 : 0, b: t.b ? 1 : 0 })
    else if (!t.b && FACTIONS[d.f] && d.arm !== 'machine') s.remains.push({ id: w.nextId(), x: t.x, z: t.z, amt: Math.max(6, Math.round(v * 0.16)), t: s.tick + 1600 })
  }
  const p = w.mod(t.team, 'restless'); if (p && !t.b && t.t !== 'nibblers' && t.life < 0 && how !== 'sunk' && rand(s) < p) makeUnit(w, 'nibblers', t.team, t.x, t.z, { life: 900 })
}
export function clearBuilding(w, b) {
  if (!b.trap) { for (const c of b.cells) if (w.g.occ[c] === b.id) { w.g.occ[c] = 0; w.g.gate[c] = 0 } w.g.dirty = true }
  if (b.on) { const u = w.ent(b.on); if (u) u.perch = 0 }
}

// A blast: hurts enemies, breaks ice and bridges, thins trees and can bring down a loaded slope.
export function explode(w, x, z, r, dmg, kind, src, o = {}) {
  const ally = src ? w.s.teams[src.team].ally : -1, R = r + 2.2
  if (o.ignite) igniteAt(w, x, z, Math.max(CS, r * 0.7), o.ignite)
  for (const u of [...w.near(x, z, R + 1.5, 2)]) {
    if (u.dead || u.ally === ally) continue
    const g = gap(u, x, z); if (g > r) continue
    const got = damage(w, u, dmg * (1 - 0.55 * clamp(g / r, 0, 1)), kind, src, { ...o, flat: o.flat })
    if (got && !u.dead) { if (o.slow) { u.slowT = 50; u.slowV = 1 - o.slow } if (o.stun) u.stun = Math.max(u.stun, o.stun) ; if (o.root) u.root = Math.max(u.root, o.root); if (o.chill) u.warm = Math.max(0, u.warm - o.chill) }
  }
  for (const b of w.s.blds) if (!b.dead && b.ally !== ally && Math.abs(b.x - x) < r + 5 && Math.abs(b.z - z) < r + 5 && gap(b, x, z) <= r) damage(w, b, dmg * (1 - 0.4 * clamp(gap(b, x, z) / r, 0, 1)), kind, src, o)
  if (kind === 'blast' || kind === 'crush' || o.breaks) shake(w, x, z, r, dmg * (kind === 'blast' ? 1 : 0.6), src, o)
  w.emit('boom', { x, z, r, kind, d: dmg })
}
export function shake(w, x, z, r, dmg, src, o = {}) {
  const s = w.s
  crack(w, x, z, r, o.breaks ?? dmg * 0.5)
  if (kindOf(o) !== 'soft') for (const b of s.bridges) { if (b.hp <= 0) continue; const m = w.m.bridges[b.id], ax = (x - b.x) * m.dx + (z - b.z) * m.dz, ac = Math.abs((x - b.x) * m.dz - (z - b.z) * m.dx); if (Math.abs(ax) < m.len / 2 + r && ac < m.w / 2 + r) hurtBridge(w, b, dmg * (o.bridge ?? 1)) }
  const { tree } = s.g; if (dmg > 60) { const i = w.g.cell(x, z); if (tree[i]) { tree[i] = Math.max(0, tree[i] - 45); if (!tree[i]) w.g.dirty = true } }
  if (dmg >= 60) for (const q of s.slabs) { const m = w.m.slabs[q.id]; if (q.ready === 1 && len(x - m.x, z - m.z) < m.wid * 0.7 + r) release(w, q, src) }
}
const kindOf = (o) => (o.gentle ? 'soft' : 'hard')
export function hurtBridge(w, b, dmg) {
  if (b.hp <= 0) return
  b.hp -= dmg
  if (b.hp <= 0) { b.hp = 0; w.g.dirty = true; w.emit('bridge', { id: b.id, x: b.x, z: b.z, up: 0 }) }
}
export function release(w, q, src) { const m = w.m.slabs[q.id]; q.ready = -3600; w.s.slides.push({ id: w.nextId(), n: q.id, d: 0, team: src?.team ?? -1, hit: [] }); w.emit('slide', { x: m.x, z: m.z, id: q.id }) }

// ---------------------------------------------------------------- shooting
export function fire(w, u, t, k = 1) {
  const d = w.def(u), a = d.atk, s = w.s, T = s.teams[u.team], src = from(u); let mul = k
  const cold = !u.b && u.warm < 35 ? 1.25 : 1, off = u.b && u.weak ? 2.2 : 1
  u.cd = Math.round(a.cd * 20 * cold * off * (u.rateT > 0 ? u.rateV : 1)); u.shotN = (u.shotN ?? 0) + 1
  if (!u.b) {
    if (u.hid || u.spring > s.tick) { if (T.mod.ambush) mul *= 1 + T.mod.ambush; if (u.buried || u.spring > s.tick) { mul *= 2.6; u.buried = u.spring = 0 } if (mul > 1) w.emit('ambush', { x: u.x, z: u.z, id: t.id }) }
    if (u.lanceT > 0 && a.melee) { mul *= 2.2; u.lanceT = 0; if (!t.b && !(t.braceT > 0) && !UNITS[t.t].heavy) { t.stun = Math.max(t.stun, w.mod(u.team, 'lance') ? 34 : 18); push(w, t, u, 2.5) } w.emit('lance', { x: t.x, z: t.z }) }
    // riding onto braced spears and bayonets goes badly
    if (d.cav && a.melee && t.braceT > 0 && Math.abs(angDiff(headingOf(u.x - t.x, u.z - t.z), t.hd)) < 1.1) { damage(w, u, 60, 'pierce', from(t), { flat: 1 }); u.stun = Math.max(u.stun, 16); mul *= 0.35 }
    u.loud = 44; u.still = 0
  }
  const dmg = a.dmg * mul, o = { bld: a.bld, slow: a.slow }
  w.emit('fire', { id: u.id, t: u.t, b: u.b, x: u.x, z: u.z, tx: t.x, tz: t.z, to: t.id, kind: a.kind, melee: a.melee, stream: a.stream, arrow: a.arrow, team: u.team, arc: a.arc, high: heightOf(w, u) })
  if (a.arc) { const far = len(t.x - u.x, t.z - u.z), n = 1 + (T.mod.twin ? 1 : 0); for (let i = 0; i < n; i++) lob(w, src, t.x + (rand(s) - 0.5) * far * 0.09 * (i + 1), t.z + (rand(s) - 0.5) * far * 0.09 * (i + 1), a.arc + i * 0.35, { dmg: dmg * (i ? 0.7 : 1), kind: a.kind, aoe: a.aoe, bld: a.bld }) ; return }
  if (a.suicide) { explode(w, u.x, u.z, a.aoe, dmg, a.kind, src, { ...o, chill: 60 }); kill(w, u, null, 'burst'); return }
  if (a.bolt || a.shell) { const D = len(t.x - u.x, t.z - u.z), n = Math.max(2, Math.round((D / (a.bolt ?? a.shell)) * 20)); s.shots.push({ id: w.nextId(), k: a.shell ? 'shell' : a.kind, x: u.x, z: u.z, ax: u.x, az: u.z, tx: t.x, tz: t.z, to: t.id, n: 0, N: n, dmg, kind: a.kind, aoe: a.aoe ?? 0, slow: a.slow ?? 0, bld: a.bld ?? 1, team: u.team, src: u.id, y0: heightOf(w, u) }); return }
  if (a.stream) { const L = len(t.x - u.x, t.z - u.z) || 1, dx = (t.x - u.x) / L, dz = (t.z - u.z) / L; if (rand(s) < a.ignite) igniteAt(w, t.x, t.z, 1, 1); const ally = u.ally; for (const e of [...w.near(u.x + dx * a.rng * 0.55, u.z + dz * a.rng * 0.55, a.rng * 0.75, 2)]) { if (e.ally === ally) continue; const f = (e.x - u.x) * dx + (e.z - u.z) * dz, c = Math.abs((e.x - u.x) * dz - (e.z - u.z) * dx); if (f > 0 && f < a.rng + 1.5 && c < a.aoe + UNITS[e.t].r) damage(w, e, dmg, 'fire', src, { ...o, flat: 0 }) } if (t.b) damage(w, t, dmg, 'fire', src, o); return }
  if (a.aoe) explode(w, t.b ? u.x + (t.x - u.x) * 0.6 : t.x, t.b ? u.z + (t.z - u.z) * 0.6 : t.z, a.aoe, dmg, a.kind, src, { ...o, gentle: 1, breaks: d.heavy ? 20 : 0 })
  else { const got = damage(w, t, dmg, a.kind, src, o); if (got && !t.dead && a.slow && !t.b) { t.slowT = 50; t.slowV = 1 - a.slow } if (a.drain && got) u.hp = Math.min(u.mhp, u.hp + got * 0.6) }
  if (a.arrow && (T.mod.firebow || u.fireT > 0) && rand(s) < (u.fireT > 0 ? 0.5 : 0.12)) igniteAt(w, t.x, t.z, 1, 1)
}
// A shell in a high arc. Its landing point is visible to everybody from the moment it is fired.
export function lob(w, src, x, z, secs, o) { w.s.shots.push({ id: w.nextId(), k: 'arc', x: src.x, z: src.z, ax: src.x, az: src.z, tx: x, tz: z, to: 0, n: 0, N: Math.round(secs * 20), team: src.team, src: src.id, slow: 0, bld: 1, aoe: 3, y0: 0, ...o }) }
export function push(w, t, by, d) { const dx = t.x - by.x, dz = t.z - by.z, L = len(dx, dz) || 1; t.kx = (dx / L) * d; t.kz = (dz / L) * d }

// ---------------------------------------------------------------- choosing a target
const WORTH = { hero: -1, siege: -2, support: 0, army: 0, boss: 0, worker: 5, hauler: 4, herd: 5, trade: 4, spread: 4, sled: 3 }
export function acquire(w, u, r) {
  const d = w.def(u), a = d.atk; if (!a) return null
  let best = null, bs = 1e9; const hunts = d.hunts
  for (const e of w.near(u.x, u.z, r + 2, 1)) {
    if (e.ally === u.ally || !w.sees(u.ally, e)) continue
    const g = gap(e, u.x, u.z); if (g > r || (a.min && g < a.min)) continue
    const e2 = UNITS[e.t], role = e2.role
    let v = g + (hunts && (role === 'worker' || role === 'hauler' || role === 'herd') ? -12 : WORTH[role] ?? 0) - (e.id === u.foe && u.foeT > 0 ? 3 : 0) + (1 - (ARMOUR[a.kind]?.[e2.arm] ?? 1)) * 5
    if (e.t === 'decoy') v -= 2
    if (e.perch && a.melee) v += 8
    if (v < bs) { bs = v; best = e }
  }
  if (best && !a.arc) return best
  let bb = null
  for (const e of w.s.blds) {
    if (e.dead || e.ally === u.ally || Math.abs(e.x - u.x) > r + 6 || Math.abs(e.z - u.z) > r + 6) continue
    const g = gap(e, u.x, u.z); if (g > r || (a.min && g < a.min) || !w.sees(u.ally, e)) continue
    const b = BUILDINGS[e.t], v = g + (b.atk && e.done ? -4 : b.wall ? 9 : e.trap ? 6 : 3) + (best ? 6 : 0)
    if (v < bs) { bs = v; bb = e }
  }
  return bb ?? best
}
export const swing = (a, r) => [sin(a) * r, cos(a) * r]
