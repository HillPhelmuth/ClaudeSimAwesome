// Buildings: where they may stand, how each side puts them up, what they make, walls with modules, and traps.
import { BUILDINGS, MODULES, TRAPS } from '../content/buildings.js'
import { points } from '../modes/basecode.js'
import { DOCTRINES, FACTIONS, UPGRADES } from '../content/factions.js'
import { UNITS } from '../content/units.js'
import { coldGrow, crack, igniteAt } from './cells.js'
import { acquire, damage, explode, fire, from, gap, reach } from './combat.js'
import { CS, DEEP, LAND } from './grid.js'
import { headingOf, len, turnTo, angDiff } from './num.js'
import { give, makeUnit, maxHp } from './units.js'

// ---------------------------------------------------------------- paying
export const priceOf = (w, team, kind, id) => {
  if (w.s.mode.k === 'plan') return [points(id), 0]
  const d = kind === 'unit' ? UNITS[id] : kind === 'up' ? UPGRADES[id] : kind === 'mod' ? MODULES[id] : BUILDINGS[id], m = w.s.teams[team].mod
  const k = d.heavy ? 1 + (m['cost.heavy'] ?? 0) : 1; return [Math.round(d.cost[0] * k), Math.round(d.cost[1] * k)]
}
export const afford = (T, c) => T.res[0] >= c[0] && T.res[1] >= c[1]
export function pay(w, team, c) { const T = w.s.teams[team]; T.res[0] -= c[0]; T.res[1] -= c[1]; T.spent += c[0] + c[1] }
export const refund = (w, team, c, k = 1) => { const T = w.s.teams[team]; T.res[0] += c[0] * k; T.res[1] += c[1] * k }

// ---------------------------------------------------------------- placing
export function cellsOf(w, t, cx, cz, rot) { const d = BUILDINGS[t], W = rot & 1 ? d.h : d.w, H = rot & 1 ? d.w : d.h, out = []; for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) out.push((cz + z) * w.g.W + cx + x); return out }
export const has = (w, team, t) => w.s.blds.some((b) => b.team === team && b.t === t && b.done && !b.dead)
// true, or the reason why not
export function canPlace(w, team, t, cx, cz, rot = 0, self = 0) {
  const d = BUILDINGS[t], g = w.g, s = w.s, G = s.g, T = s.teams[team], W = rot & 1 ? d.h : d.w, H = rot & 1 ? d.w : d.h
  if (cx < 3 || cz < 3 || cx + W > g.W - 3 || cz + H > g.H - 3) return 'Outside the map'
  if (s.mode.line && cz + H > s.mode.line) return 'Too close to the attackers'
  const bit = 1 << T.ally, cells = cellsOf(w, t, cx, cz, rot); let lv = -1, near = !d.near
  for (const i of cells) {
    if (d.water) { if (w.m.kind[i] !== DEEP) return 'Goes on a frozen river'; if (G.ice[i] < 28) return 'The ice is too thin' } else if (w.m.kind[i] !== LAND) return 'Needs open ground'
    if (g.occ[i]) return 'Something is in the way'
    if (d.trap || d.wall ? s.blds.some((b) => b.trap && b.team === team && !b.dead && b.cells[0] === i) : false) return 'Something is in the way'
    if (G.tree[i] && !d.trap) return 'Trees are in the way'
    if (G.fire[i]) return 'It is on fire'
    if (!(G.seen[i] & bit)) return 'Not explored yet'
    if (d.on === 'heat' && !s.mode.free && !(G.pow[i] & (1 << team))) return 'Outside the heat ring'
    if (d.on === 'growth' && !s.mode.free && !d.near && !(G.gteam[i] === team + 1 && G.fed[i] && G.grow[i] > 40)) return 'Needs living growth'
    if (lv < 0) lv = w.m.lvl[i]; else if (lv !== w.m.lvl[i]) return 'Ground is not level'
  }
  if (d.near) { // Root Nodes may reach a little past the edge
    const x = cx, z = cz, R = 4; for (let k = -R; k <= R && !near; k++) for (let i = -R; i <= R && !near; i++) { const c = (z + k) * g.W + x + i; if (k * k + i * i <= R * R && G.gteam[c] === team + 1 && G.fed[c] && G.grow[c] > 40) near = true }
    if (!near && !s.mode.free) return 'Too far from living growth'
  }
  if (!d.trap && !d.wall) {
    const x = (cx + W / 2) * CS, z = (cz + H / 2) * CS, r = Math.max(W, H)
    for (const n of s.nodes) if (n.amt > 0 && len(n.x - x, n.z - z) < r + 2.5) return 'Too close to a deposit'
    for (const n of [...s.vents, ...s.towns]) if (len(n.x - x, n.z - z) < r + 6) return 'Too close to a landmark'
  }
  for (const u of w.near((cx + W / 2) * CS, (cz + H / 2) * CS, Math.max(W, H) + 1.5)) if (u.id !== self && u.ally !== T.ally && w.sees(T.ally, u)) return 'An enemy is in the way'
  return true
}
export function setupBuilding(w, t, team, cx, cz, rot = 0, done = false, o = {}) {
  const d = BUILDINGS[t], T = w.s.teams[team], W = rot & 1 ? d.h : d.w, H = rot & 1 ? d.w : d.h, mhp = structHp(w, d, team)
  const b = {
    id: w.nextId(), b: 1, t, team, ally: T.ally, cx, cz, w: W, h: H, rot, x: (cx + W / 2) * CS, z: (cz + H / 2) * CS, cells: cellsOf(w, t, cx, cz, rot), hd: 0, aim: 0, hp: done ? mhp : mhp * 0.12, mhp, prog: done ? 1 : 0, done: done ? 1 : 0,
    q: [], rep: 0, rally: null, strain: '', hatch: 0, hatchN: 0, mod: '', modT: 0, on: 0, store: t === 'depot' ? [0, 0] : null, trap: d.trap ? 1 : 0, hid: 0, rev: 0, known: 0, cd: 0, tgt: 0, foe: 0, foeT: 0, hitT: 0, weak: 0, pack: 0, life: -1, born: w.s.tick, loud: 0, focusT: 0, rateT: 0, rateV: 1, dead: 0, ...o,
  }
  if (!b.trap) { for (const c of b.cells) w.g.occ[c] = b.id; w.g.dirty = true }
  w.add(b); return b
}
export const structHp = (w, d, team) => d.hp * (1 + w.mod(team, 'hp.struct'))
// Somebody with tools is standing next to it.
export function buildStep(w, u, b) {
  const d = BUILDINGS[b.t]; u.hd = turnTo(u.hd, headingOf(b.x - u.x, b.z - u.z), 0.3)
  if (b.done) { if (w.s.tick % 10 === 0 && b.hp < b.mhp) { const k = 16 * UNITS[u.t].builds, c = (k / b.mhp) * d.cost[0] * 0.35, T = w.s.teams[b.team]; if (T.res[0] >= c) { T.res[0] -= c; b.hp = Math.min(b.mhp, b.hp + k); if (w.s.tick % 40 === 0) w.emit('weld', { x: b.x, z: b.z }) } } return }
  raise(w, b, UNITS[u.t].builds / (d.time * 20)); if ((w.s.tick + u.id) % 24 === 0) w.emit('hammer', { x: u.x, z: u.z })
}
export function raise(w, b, k) {
  b.prog = Math.min(1, b.prog + k); b.hp = Math.min(b.mhp, b.hp + b.mhp * 0.88 * k)
  if (b.prog >= 1) { b.done = 1; for (const c of b.cells) if (b.mod === 'gate') w.g.gate[c] = 1; w.g.dirty = true; recount(w); w.emit('built', { id: b.id, t: b.t, x: b.x, z: b.z, team: b.team }) }
}
// Every cell a wall passes through, joined edge to edge so nothing slips between two segments.
export function line(x0, z0, x1, z1) {
  const out = [[x0, z0]], sx = Math.sign(x1 - x0), sz = Math.sign(z1 - z0), dx = Math.abs(x1 - x0), dz = Math.abs(z1 - z0); let e = dx - dz, x = x0, z = z0
  while ((x !== x1 || z !== z1) && out.length < 60) { if (e > 0 || (e === 0 && dx >= dz && x !== x1)) { x += sx; e -= 2 * dz } else { z += sz; e += 2 * dx } out.push([x, z]) }
  return out
}

// ---------------------------------------------------------------- production
export function recount(w) {
  for (const T of w.s.teams) { T.cap = 0; T.pop = 0; T.alive = 0 }
  for (const b of w.s.blds) { if (b.dead) continue; const T = w.s.teams[b.team], d = BUILDINGS[b.t]; if (b.done && d.pop) T.cap += d.pop; if (d.hq && b.done) T.alive++; for (const q of b.q) if (!q.up && UNITS[q.t]) T.pop += UNITS[q.t].pop; if (b.hatch > 0) T.pop += UNITS[b.strain]?.pop ?? 0 }
  for (const u of w.s.units) if (!u.dead) { w.s.teams[u.team].pop += UNITS[u.t].pop; if (u.pack && BUILDINGS[u.pack.t].hq) w.s.teams[u.team].alive++; if (u.pack && BUILDINGS[u.pack.t].pop) w.s.teams[u.team].cap += Math.round(BUILDINGS[u.pack.t].pop * 0.75) }
  for (const T of w.s.teams) T.cap = Math.min(T.cap, w.s.mode.maxPop ?? 110)
}
export function enqueue(w, b, t) {
  const d = BUILDINGS[b.t], T = w.s.teams[b.team], sled = d.sleds?.includes(t), up = d.research?.includes(t)
  if (!b.done || b.q.length >= 8 || (!sled && !up && !d.train?.includes(t))) return false
  if (sled && BUILDINGS[t].req && !has(w, b.team, BUILDINGS[t].req)) return deny(w, b.team, `Needs a ${BUILDINGS[BUILDINGS[t].req].name}`)
  if (up && (T.up.includes(t) || w.s.blds.some((x) => x.team === b.team && x.q.some((q) => q.t === t)))) return false
  const cost = priceOf(w, b.team, up ? 'up' : sled ? 'bld' : 'unit', t); if (!afford(T, cost)) return deny(w, b.team, short(T, cost))
  if (!up && !sled) { if (T.pop + UNITS[t].pop > T.cap) return deny(w, b.team, T.cap >= (w.s.mode.maxPop ?? 110) ? 'Army is at its limit' : `Needs more room: build a ${{ foundry: 'Bunkhouse', drift: 'Yurt', bloom: 'Root Node or pod' }[T.f]}`); T.pop += UNITS[t].pop }
  pay(w, b.team, cost)
  const time = up ? UPGRADES[t].time : sled ? BUILDINGS[t].time : UNITS[t].time
  b.q.push({ t, left: time, time, cost, up: up ? 1 : 0, sled: sled ? 1 : 0 }); return true
}
export const deny = (w, team, why) => { w.emit('deny', { team, why }); return false }
export const short = (T, c) => `Not enough ${T.res[0] < c[0] ? FACTIONS[T.f].res[0] : FACTIONS[T.f].res[1]}`
export function cancel(w, b, i) { const q = b.q[i]; if (!q) return false; b.q.splice(i, 1); refund(w, b.team, q.cost); recount(w); return true }
export function exitOf(w, b, r = 1) { // the first free place around the building, on the side of its rally point
  const to = b.rally ?? { x: (w.m.W * CS) / 2, z: (w.m.H * CS) / 2 }, L = len(to.x - b.x, to.z - b.z) || 1, x = b.x + ((to.x - b.x) / L) * (b.w + r + 0.6), z = b.z + ((to.z - b.z) / L) * (b.h + r + 0.6)
  const n = w.g.nearest(w.g.cell(x, z), r > 1.3 ? 1 : 0, b.ally); return n >= 0 ? [w.g.cx(n) + ((w.s.ids % 3) - 1) * 0.5, w.g.cz(n) + ((w.s.ids % 5) - 2) * 0.3] : [x, z]
}
export function release(w, b, t, pack) {
  const d = UNITS[t], [x, z] = exitOf(w, b, d.r), hp = pack ? structHp(w, BUILDINGS[pack.t], b.team) * 0.55 : undefined, u = makeUnit(w, t, b.team, x, z, { hd: headingOf(x - b.x, z - b.z), pack, hp })
  if (b.rally && !(d.role === 'herd' || d.role === 'trade' || d.role === 'hauler')) {
    const n = b.rally.node; if (d.role === 'worker' && n !== undefined && w.s.nodes[n]?.amt > 0) give(w, u, { k: 'gather', id: n, t: 0 })
    else if (d.role !== 'worker' || !w.s.teams[b.team].auto.work) give(w, u, { k: d.role === 'worker' || pack ? 'move' : 'amove', x: b.rally.x + ((u.id * 1.7) % 5) - 2.5, z: b.rally.z + ((u.id * 2.3) % 5) - 2.5 })
  }
  w.emit('trained', { id: u.id, t, x, z, team: b.team, pack: pack?.t }); return u
}
function produce(w, b, d) {
  const T = w.s.teams[b.team], q = b.q[0]
  if (q) {
    q.left -= 0.05 * (1 + w.mod(b.team, 'train') * (q.up ? 0 : 1)) * (b.weak ? 0.25 : 1)
    if (q.left <= 0) {
      b.q.shift()
      if (q.up) { T.up.push(q.t); remod(w, T); w.emit('upgraded', { team: b.team, t: q.t, x: b.x, z: b.z }) } else if (q.sled) release(w, b, 'sled', { t: q.t }); else { T.pop -= UNITS[q.t].pop; const u = release(w, b, q.t); T.pop += UNITS[q.t].pop; if (u && b.rep && !b.q.length && !T.wish) enqueue(w, b, q.t) }
    }
  } else if (b.rep && b.last && !T.wish && w.s.tick % 20 === b.id % 20) { const c = priceOf(w, b.team, 'unit', b.last); if (afford(T, c) && T.pop + UNITS[b.last].pop <= T.cap) enqueue(w, b, b.last) }
  if (d.hatch && b.strain) {
    const u = UNITS[b.strain]
    if (b.hatch <= 0) { if ((w.s.tick + b.id) % 10 === 0) { const c = priceOf(w, b.team, 'unit', b.strain); if (!T.wish && afford(T, c) && T.pop + u.pop <= T.cap && (!b.limit || b.hatchN < b.limit)) { pay(w, b.team, c); T.pop += u.pop; b.hatch = u.time } } } else {
      b.hatch -= 0.05 * (1 + w.mod(b.team, 'train')) * (coldGrow(w, b.team, b.cells[0]) < 1 ? 0.65 : 1) * (b.weak ? 0 : 1)
      if (b.hatch <= 0) { b.hatch = 0; T.pop -= u.pop; release(w, b, b.strain); T.pop += u.pop; b.hatchN++ }
    }
  }
}
// Add up everything a side has learned.
export function remod(w, T) {
  const m = (T.mod = {}), add = (mods) => { for (const k in mods) m[k] = (m[k] ?? 0) + mods[k] }
  for (const u of T.up) add(UPGRADES[u].mods)
  DOCTRINES[T.f]?.forEach((b, i) => { for (let k = 0; k < T.doc[i]; k++) add(b.tiers[k].mods) })
  for (const k in T.gift ?? {}) m[k] = (m[k] ?? 0) + T.gift[k]
  for (const u of w.s.units) if (u.team === T.id && !u.dead) { const was = u.mhp, now = maxHp(w, UNITS[u.t], T.id) * (1 + u.lv * 0.08); if (!u.pack && Math.abs(now - was) > 0.5 && !UNITS[u.t].boss) { u.hp *= now / was; u.mhp = now } }
  for (const b of w.s.blds) if (b.team === T.id && !b.dead) { const now = structHp(w, BUILDINGS[b.t], T.id); if (Math.abs(now - b.mhp) > 0.5) { b.hp *= now / b.mhp; b.mhp = now } }
}

// ---------------------------------------------------------------- packing up (Drift)
export function finishDeploy(w, u, o) {
  const d = BUILDINGS[u.pack.t], hp = u.hp / u.mhp, b = setupBuilding(w, u.pack.t, u.team, o.cx, o.cz, o.rot, false, u.pack.keep ?? {})
  b.hp = Math.max(1, b.mhp * hp); b.setup = d.hq ? 5 : 3.5; b.prog = 0.05
  if (u.pack.known) b.known = 0
  u.dead = 1; u.gone = 1; w.emit('deploy', { x: b.x, z: b.z, team: b.team })
}
export function startPack(w, b) { if (!BUILDINGS[b.t].mobile || !b.done || b.pack) return false; b.pack = w.mod(b.team, 'camp') ? 24 : 70; w.emit('packing', { x: b.x, z: b.z, team: b.team }); return true }
function finishPack(w, b) {
  for (const q of b.q) refund(w, b.team, q.cost)
  const k = b.hp / b.mhp; b.dead = 1; for (const c of b.cells) if (w.g.occ[c] === b.id) w.g.occ[c] = 0
  w.g.dirty = true
  const u = makeUnit(w, 'sled', b.team, b.x, b.z, { pack: { t: b.t, keep: { rally: null, rep: b.rep, last: b.last ?? '' } }, hp: structHp(w, BUILDINGS[b.t], b.team) * 0.55, raw: 1 }); u.hp = u.mhp * k
  w.emit('packed', { id: u.id, was: b.id, x: b.x, z: b.z, team: b.team })
}

// ---------------------------------------------------------------- every building, every tick
export function tickBuildings(w) {
  const s = w.s
  for (const b of s.blds) {
    if (b.dead) continue
    const d = BUILDINGS[b.t], T = s.teams[b.team], slow = (s.tick + b.id) % 10 === 0
    if (b.cd > 0) b.cd--
    if (b.hitT > 0) { b.hitT--; b.hurt = s.tick }
    if (b.foeT > 0) b.foeT--
    if (b.rateT > 0) b.rateT--
    if (b.pack > 0) { if (--b.pack === 0) finishPack(w, b); continue }
    if (!b.done) {
      if (d.mobile) raise(w, b, (w.mod(b.team, 'camp') ? 3 : 1) / ((b.setup ?? 3.5) * 20))
      else if (T.f === 'bloom') { if (slow) raise(w, b, (10 / (d.time * 20)) * (coldGrow(w, b.team, b.cells[0]) < 1 ? 0.55 : 1) * (d.near || s.g.fed[b.cells[0]] || s.mode.free ? 1 : 0)) }
      continue
    }
    if (slow) condition(w, b, d, T)
    if (b.dead) continue
    if (b.trap) { if ((s.tick + b.id) % 3 === 0) spring(w, b); continue }
    if (d.train || d.research || d.hatch || d.sleds) produce(w, b, d)
    if (d.atk) shoot(w, b, d)
  }
}
function condition(w, b, d, T) {
  const s = w.s, G = s.g, c = b.cells[0]
  // cut off: a Foundry building without heat, a Bloom building without a way back to the Heart
  b.weak = s.mode.free ? 0 : T.f === 'foundry' && d.on === 'heat' ? (b.cells.some((i) => G.pow[i] & (1 << b.team)) ? 0 : 1) : T.f === 'bloom' && d.on === 'growth' && !d.hq ? (b.cells.some((i) => G.fed[i] && G.gteam[i] === b.team + 1) ? 0 : 1) : 0
  if (T.f === 'bloom' && !d.trap) { if (b.weak) damage(w, b, b.mhp * 0.011, 'acid', null); else if (b.hp < b.mhp && s.tick - (b.hurt ?? -200) > 80) b.hp = Math.min(b.mhp, b.hp + (d.regen ?? b.mhp * 0.004) * 0.5 * (coldGrow(w, b.team, c) < 1 ? 0.5 : 1)) ; if (b.dead) return }
  if (b.cells.some((i) => G.fire[i])) damage(w, b, 7, 'fire', null)
  if (b.dead) return
  if (d.melts) { if (s.wx.temp > 0 || (G.heat[c] && w.mod(b.team, 'camp') === 0 && G.fire[c])) damage(w, b, b.mhp * 0.022 * (b.mod === 'glaze' ? 2 : 1), 'crush', null); else if (s.wx.temp < -15 && b.hp < b.mhp) b.hp = Math.min(b.mhp, b.hp + 4) }
  if (b.mod === 'glaze' && s.wx.temp > 1) { b.mod = ''; w.emit('melt', { x: b.x, z: b.z }) }
  if (b.modT > 0) { b.modT -= 10; if (b.modT <= 0) { b.modT = 0; b.mod = b.next; if (b.mod === 'gate') for (const i of b.cells) w.g.gate[i] = 1; w.g.dirty = true; w.emit('module', { x: b.x, z: b.z, mod: b.mod, team: b.team }) } }
  if (b.on && !(w.ent(b.on)?.perch === b.id)) b.on = 0
  if (d.trap) { b.hid = 1; b.rev = 0; for (const u of w.near(b.x, b.z, 18)) if (u.ally !== b.ally) { const r = UNITS[u.t].detect; if (r && len(u.x - b.x, u.z - b.z) < r) b.rev |= 1 << u.ally } if (b.t === 'icecharge' && G.ice[c] < 10) b.dead = 1 }
}
function spring(w, b) {
  const t = TRAPS[BUILDINGS[b.t].trap], foes = w.near(b.x, b.z, t.r + 1).filter((u) => u.ally !== b.ally && gap(u, b.x, b.z) < t.r && u.t !== 'decoy' && !u.perch); if (!foes.length) return
  const src = { ...from(b), trap: 1 }, k = 1 + w.mod(b.team, 'trap'); b.dead = 1
  w.emit('trap', { x: b.x, z: b.z, t: b.t, team: b.team, name: t.name })
  explode(w, b.x, b.z, t.aoe, t.dmg * k * (t.heavy && UNITS[foes[0].t].r > 1.3 ? t.heavy : 1), t.kind, src, { flat: 1, ignite: t.ignite ?? 0, root: t.root ? t.root * 20 : 0, breaks: t.breaks ?? 0, gentle: t.kind !== 'blast' })
  if (t.breaks) crack(w, b.x, b.z, t.aoe, 100)
  if (t.cloud) w.s.zones.push({ id: w.nextId(), k: 'spore', x: b.x, z: b.z, r: t.aoe, t: w.s.tick + t.cloud * 20, team: b.team, ally: b.ally, v: 11 * k })
  if (t.ignite) igniteAt(w, b.x, b.z, t.aoe * 0.8, 1)
}
function shoot(w, b, d) {
  if (b.weak && w.s.tick % 2) return
  let t = w.ent(b.tgt); const R = d.atk.rng * 1.2 * (1 + w.mod(b.team, 'rng.tower')) * (d.atk.arc ? 1 + w.mod(b.team, 'rng.siege') : 1)
  if (!t || t.dead || !w.sees(b.ally, t) || gap(t, b.x, b.z) > R) { t = (w.s.tick + b.id) % 8 === 0 ? acquire(w, b, R) : null; b.tgt = t ? t.id : 0; if (!t) return }
  const to = headingOf(t.x - b.x, t.z - b.z); b.aim = turnTo(b.aim, to, 0.2); const D = gap(t, b.x, b.z)
  if (b.cd <= 0 && Math.abs(angDiff(b.aim, to)) < 0.3 && D <= reach(w, b, t) && !(d.atk.min && D < d.atk.min)) fire(w, b, t)
}
export function demolish(w, b) { const d = BUILDINGS[b.t]; refund(w, b.team, d.cost, (b.done ? 0.5 : 1 - b.prog * 0.5) * (b.hp / b.mhp)); for (const q of b.q) refund(w, b.team, q.cost); b.dead = 1; if (!b.trap) for (const c of b.cells) if (w.g.occ[c] === b.id) { w.g.occ[c] = 0; w.g.gate[c] = 0 } w.g.dirty = true; w.emit('sold', { x: b.x, z: b.z, team: b.team }) }
