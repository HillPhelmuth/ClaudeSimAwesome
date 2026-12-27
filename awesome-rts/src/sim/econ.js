// Three economies. The Foundry digs and hauls, the Drift grazes and trades, the Bloom simply covers ground.
// Also the housekeeping every side may leave to its people. None of it ever gives orders to army units.
import { BUILDINGS } from '../content/buildings.js'
import { UNITS } from '../content/units.js'
import { bite } from './cells.js'
import { gap } from './combat.js'
import { afford, buildStep, canPlace, enqueue, finishDeploy, pay } from './build.js'
import { CS, DEEP } from './grid.js'
import { heroXp } from './heroes.js'
import { clamp, len, rand } from './num.js'
import { give, goTo, goToEnt, next } from './units.js'

const own = (w, team, f) => { const out = []; for (const b of w.s.blds) if (b.team === team && !b.dead && b.done && f(BUILDINGS[b.t], b)) out.push(b); return out }
const closest = (list, x, z, f) => { let best = null, bd = 1e9; for (const e of list) { const d = f ? f(e, len(e.x - x, e.z - z)) : len(e.x - x, e.z - z); if (d < bd) { bd = d; best = e } } return best }
export function gain(w, team, a, b) { const T = w.s.teams[team]; T.res[0] += a; T.res[1] += b; T.got[0] += a; T.got[1] += b }

// ---------------------------------------------------------------- orders for people who work
export const WORK = {
  // dig, carry, repeat
  gather(w, u, o) {
    const d = UNITS[u.t], T = w.s.teams[u.team]
    if (shelter(w, u)) return
    if (u.load >= d.carry * 0.99 || (u.load > 0 && !w.s.nodes[o.id]?.amt)) {
      const home = closest(own(w, u.team, (b) => b.drop), u.x, u.z, (b, D) => D + (b.t === 'depot' && b.store[0] + b.store[1] > BUILDINGS.depot.store ? 200 : 0))
      if (!home) return
      if (goToEnt(w, u, home, d.r + 0.9)) { drop(w, u, home); u.sn = 0 }
      return
    }
    const n = w.s.nodes[o.id]
    if (!n || n.amt <= 0) { const m = closest(w.s.nodes.filter((e) => e.amt > 0 && e.k === n?.k), u.x, u.z); if (m && len(m.x - u.x, m.z - u.z) < 50) o.id = m.id; else next(w, u, o); return }
    const a = (u.id * 2.399) % 6.283, r = 2.6
    if (o.t > 0 || goTo(w, u, n.x + Math.floor(a - 3) * 0.7, n.z + ((u.id % 5) - 2) * 0.8, r)) {
      o.t = (o.t ?? 0) + 1
      if (o.t >= 52) { const k = Math.min(n.amt, d.carry); n.amt -= k; u.load = k * (1 + (T.mod.gather ?? 0)); u.kind = n.k; o.t = 0; u.sn = 0; w.emit('dig', { x: n.x, z: n.z }); if (n.amt <= 0) w.emit('spent', { x: n.x, z: n.z }) }
    }
  },
  // from the fullest depot to the nearest furnace, for ever
  haul(w, u, o) {
    const cap = UNITS[u.t].carry * (1 + (w.mod(u.team, 'haul') ?? 0))
    if (!u.load) {
      let b = w.ent(o.id)
      if (!b || b.dead || b.t !== 'depot' || (!o.fix && b.store[0] + b.store[1] < 4 && (w.s.tick + u.id) % 40 === 0)) {
        const busy = {}; for (const e of w.s.units) if (e.team === u.team && e !== u && e.o?.k === 'haul' && !e.load) busy[e.o.id] = (busy[e.o.id] ?? 0) + cap
        b = closest(own(w, u.team, (q) => q.store).filter((q) => q.store[0] + q.store[1] - (busy[q.id] ?? 0) > 0), u.x, u.z, (q, D) => D - (q.store[0] + q.store[1] - (busy[q.id] ?? 0)) * 0.7)
        o.id = b?.id ?? 0
      }
      if (!b) { const f = closest(own(w, u.team, (q) => q.fuel), u.x, u.z); if (f) goToEnt(w, u, f, 7); return }
      if (goToEnt(w, u, b, 3)) { o.t = (o.t ?? 0) + 1; const full = b.store[0] + b.store[1]; if (o.t > 30 && (full >= cap || o.t > 160) && full > 0) { const a = Math.min(b.store[0], (cap * b.store[0]) / full), c = Math.min(b.store[1], cap - a); b.store[0] -= a; b.store[1] -= c; u.loads = [a, c]; u.load = a + c; o.t = 0; u.sn = 0 } }
      return
    }
    const f = closest(own(w, u.team, (q) => q.fuel), u.x, u.z); if (!f) return
    if (goToEnt(w, u, f, 3)) { o.t = (o.t ?? 0) + 1; if (o.t > 24) { gain(w, u.team, u.loads[0], u.loads[1]); w.s.teams[u.team].stat.supply += u.load; w.emit('gain', { x: f.x, z: f.z, team: u.team, a: u.loads[0], b: u.loads[1] }); heroXp(w, u.team, 3); u.load = 0; u.loads = null; o.t = 0; u.sn = 0 } }
  },
  // from market to town and back
  trade(w, u, o) {
    if (shelter(w, u, 1)) return
    let m = w.ent(o.id); if (!m || m.dead || !m.done || !BUILDINGS[m.t].market) { m = closest(own(w, u.team, (b) => b.market), u.x, u.z); if (!m) { const h = closest(own(w, u.team, (b) => b.hq), u.x, u.z); if (h) goToEnt(w, u, h, 8); return } o.id = m.id }
    if (o.town === undefined || o.town < 0) o.town = bestTown(w, u, m)?.id ?? -1
    const t = w.s.towns[o.town]; if (!t) return
    if (!u.load) {
      if (goTo(w, u, t.x, t.z, 5)) { o.t = (o.t ?? 0) + 1; if (o.t > 50) { const D = len(m.x - t.x, m.z - t.z); u.load = Math.min(110, 12 + D * 0.36) * (1 + w.mod(u.team, 'trade')); o.t = 0; u.sn = 0 } }
    } else if (goToEnt(w, u, m, 2.5)) { o.t = (o.t ?? 0) + 1; if (o.t > 24) { const v = u.load; gain(w, u.team, v * 0.55, v * 0.5); w.s.teams[u.team].stat.supply += v; w.emit('gain', { x: m.x, z: m.z, team: u.team, a: v * 0.55, b: v * 0.5 }); heroXp(w, u.team, 5); u.load = 0; o.t = 0; o.trips = (o.trips ?? 0) + 1; u.sn = 0; if (!o.fix) o.town = -1 } }
  },
  // eat the ground bare around a Fold, then complain
  graze(w, u, o) {
    if (shelter(w, u, 1)) return
    const g = w.g, G = w.s.g, T = w.s.teams[u.team]
    if (!o.c || (o.eat > 0 && G.grass[o.c] < 4) || o.n > 400) {
      const f = closest(own(w, u.team, (b) => b.fold), u.x, u.z); o.eat = 0; o.n = 0
      if (!f) { o.c = 0; return }
      let best = 0, bv = 6; const R = BUILDINGS[f.t].fold
      for (let i = 0; i < 18; i++) { const x = f.x + (rand(w.s) * 2 - 1) * R, z = f.z + (rand(w.s) * 2 - 1) * R; if (len(x - f.x, z - f.z) > R || !g.inside(x, z)) continue; const c = g.cell(x, z); if (g.occ[c] || !g.cost(2, u.ally)[c]) continue; const v = G.grass[c] + G.grass[c + 1] + G.grass[c + g.W] - len(x - u.x, z - u.z) * 1.5 - (o.not === c ? 90 : 0); if (v > bv) { bv = v; best = c } }
      o.c = best; if (!best) { T.bare = w.s.tick; o.n = 380 }
      return
    }
    o.n = (o.n ?? 0) + 1
    if (!o.eat) { if (goTo(w, u, g.cx(o.c), g.cz(o.c), 1.6)) o.eat = 1; else if (o.n > 200) { o.not = o.c; o.c = 0 } return }
    if ((w.s.tick + u.id) % 20 === 0) {
      let got = 0; const x = o.c % g.W, z = (o.c - x) / g.W
      for (let k = -1; k <= 1; k++) for (let i = -1; i <= 1; i++) { const c = (z + k) * g.W + x + i, e = Math.min(G.grass[c], 2.4); if (e >= 1) { G.grass[c] -= Math.floor(e); got += e } }
      const food = Math.min(got, 16) * 0.088 * (G.snow[o.c] > 75 ? 0.75 : 1) * (1 + (T.mod.graze ?? 0)); gain(w, u.team, food, 0); if (got < 5) G.grass[o.c] = Math.min(G.grass[o.c], 3)
    }
  },
  // strip a wreck
  salv(w, u, o) {
    const t = w.s.wrecks.find((e) => e.id === o.id); if (!t) { const n = closest(w.s.wrecks, u.x, u.z); if (n && len(n.x - u.x, n.z - u.z) < 20) o.id = n.id; else next(w, u, o); return }
    if (goTo(w, u, t.x, t.z, 2.6) && (w.s.tick + u.id) % 10 === 0) { const k = Math.min(t.amt, 6), f = w.s.teams[u.team].f; t.amt -= k; if (f === 'drift') gain(w, u.team, k * 0.2, k * 0.8); else gain(w, u.team, k, 0); w.emit('strip', { x: t.x, z: t.z }) }
  },
  build(w, u, o) {
    const b = w.ent(o.id); if (!b || b.dead || (b.done && b.hp >= b.mhp)) { next(w, u, o); return }
    if (gap(b, u.x, u.z) <= UNITS[u.t].r + 1.7) buildStep(w, u, b); else { goToEnt(w, u, b, UNITS[u.t].r + 0.8); if (u.lost > 6) next(w, u, o) }
  },
  // put a broken bridge back
  span(w, u, o) {
    const b = w.s.bridges[o.id], m = w.m.bridges[o.id]; if (!b || b.hp >= b.mhp) { next(w, u, o); return }
    const side = (u.x - b.x) * m.dx + (u.z - b.z) * m.dz < 0 ? -1 : 1, x = b.x + m.dx * side * (m.len / 2), z = b.z + m.dz * side * (m.len / 2)
    if (goTo(w, u, x, z, 5) && w.s.tick % 10 === 0 && afford(w.s.teams[u.team], [2, 0])) { pay(w, u.team, [2, 0]); const was = b.hp; b.hp = Math.min(b.mhp, b.hp + 22 * (UNITS[u.t].builds ?? 1)); if (b.hp >= b.mhp * 0.99) { b.hp = b.mhp; w.g.dirty = true; w.emit('bridge', { id: b.id, x: b.x, z: b.z, up: 1 }) } else if (was <= 0) { b.fix = (b.fix ?? 0) + b.hp; b.hp = 0; if (b.fix >= b.mhp) { b.hp = b.mhp; b.fix = 0; w.g.dirty = true; w.emit('bridge', { id: b.id, x: b.x, z: b.z, up: 1 }) } } }
  },
  // climb onto a firing step
  perch(w, u, o) {
    const b = w.ent(o.id); if (!b || b.dead || b.mod !== 'step' || !b.done || (b.on && w.ent(b.on) && b.on !== u.id)) { next(w, u, o); return }
    if (gap(b, u.x, u.z) <= 1.9) { b.on = u.id; u.perch = b.id; u.x = u.px = u.ax = b.x; u.z = u.pz = u.az = b.z; u.vx = u.vz = 0; u.o = null } else goToEnt(w, u, b, 1.6)
  },
  // down one Mouth and out of another
  enter(w, u, o) {
    const a = w.ent(o.id), b = w.ent(o.to); if (!a || !b || a.dead || b.dead || !a.done || !b.done) { next(w, u, o); return }
    if (goToEnt(w, u, a, UNITS[u.t].r + 1)) { const D = len(a.x - b.x, a.z - b.z); u.under = Math.round((20 + (D / 16) * 20) / (w.mod(u.team, 'deep') ? 3 : 1)); const k = (u.id * 0.7) % 6.283; u.exit = [b.x + clamp(k - 3.1, -1, 1) * 3.4, b.z + (u.id % 2 ? 3.4 : -3.4)]; next(w, u, o) }
  },
  // sleds: drive to a spot and set up
  deploy(w, u, o) {
    const d = BUILDINGS[u.pack?.t]; if (!d) { next(w, u, o); return }
    const x = (o.cx + (o.rot & 1 ? d.h : d.w) / 2) * CS, z = (o.cz + (o.rot & 1 ? d.w : d.h) / 2) * CS
    if (len(x - u.x, z - u.z) < 2.6 || (len(x - u.x, z - u.z) < 7 && u.stuck > 30)) { if (canPlace(w, u.team, u.pack.t, o.cx, o.cz, o.rot, u.id) === true) finishDeploy(w, u, o); else { w.emit('deny', { team: u.team, why: 'No room to deploy', x, z }); next(w, u, o) } return }
    goTo(w, u, x, z, 2.2); u.stuck = len(u.vx, u.vz) < 0.6 ? u.stuck + 1 : 0
  },
}
function drop(w, u, b) {
  const d = BUILDINGS[b.t], i = u.kind === 'coal' ? 1 : 0
  if (d.fuel) { const v = [0, 0]; v[i] = u.load; gain(w, u.team, ...v) } else b.store[i] += u.load
  u.load = 0
}
// In a storm people who are not soldiers go and stand by the nearest fire until they are warm.
function shelter(w, u, animals = 0) {
  if (!w.s.teams[u.team].auto.shelter) { u.home = 0; return false }
  if (u.home) { if (u.warm > 92 || bite(w) < 0.1) { u.home = 0; return false } const c = u.home; if (w.s.g.heat[w.g.cell(u.x, u.z)] && u.warm < 100) return true; if (goTo(w, u, w.g.cx(c), w.g.cz(c), 2)) { if (!w.s.g.heat[c]) u.home = 0 } return true }
  if (u.warm > (animals ? 22 : 34)) return false
  const h = w.s.blds.filter((b) => b.ally === u.ally && b.done && !b.dead && BUILDINGS[b.t].heat), b = closest(h, u.x, u.z), v = closest(w.s.vents, u.x, u.z), t = b && (!v || len(b.x - u.x, b.z - u.z) < len(v.x - u.x, v.z - u.z)) ? b : v
  if (!t) return false
  const c = w.g.nearest(w.g.cell(t.x + ((u.id % 5) - 2) * 2, t.z + (b === t ? (BUILDINGS[t.t].h + 1) * 1.1 : 3)), 0, u.ally); if (c < 0) return false
  u.home = c; return true
}
function bestTown(w, u, m) { // the best paying road that is not too often taken, and where nobody was killed lately
  const used = {}; for (const e of w.s.units) if (e.team === u.team && e.o?.k === 'trade' && e !== u) used[e.o.town] = (used[e.o.town] ?? 0) + 1
  let best = null, bv = -1; for (const t of w.s.towns) { const D = len(m.x - t.x, m.z - t.z), enemy = w.s.blds.some((b) => b.ally !== u.ally && b.known & (1 << u.ally) && !b.dead && len(b.x - t.x, b.z - t.z) < 30), v = (12 + D * 0.36) / (D / 3 + 6) * 10 + D * 0.02 - (enemy ? 30 : 0) - (w.s.tick - (w.s.teams[u.team].fear?.[t.id] ?? -9999) < 2400 ? 12 : 0) - (used[t.id] ?? 0); if (v > bv) { bv = v; best = t } } return best
}

// ---------------------------------------------------------------- the whole side, twice a second
export function tickEconomy(w) {
  const s = w.s, t = s.tick
  for (const T of s.teams) if ((t + T.id * 3) % 10 === 0 && T.f !== 'rime') side(w, T)
  if (t % 10 === 5) { vents(w); s.wrecks = s.wrecks.filter((e) => e.amt > 0.5); s.remains = s.remains.filter((e) => e.amt > 0.5 && e.t > t) }
}
function side(w, T) {
  const s = w.s, X = s.wx, t = s.tick
  if (T.pivot > 0) T.pivot = Math.max(0, T.pivot - 10)
  T.held = 0; for (const v of s.vents) if (v.own === T.ally) T.held++
  if (T.held && !T.out) gain(w, T.id, 0, 0.26 * T.held * (T.f === 'foundry' ? 1.1 : 1))
  if (T.f === 'foundry') {
    const on = s.blds.some((b) => b.team === T.id && BUILDINGS[b.t].fuel && b.done && !b.dead)
    if (on && !s.mode.free) { const burn = 0.24 * (1 + (T.mod.burn ?? 0)) * (X.k === 'freeze' || X.k === 'blizzard' ? 1.6 : 1); if (T.res[1] >= burn) { T.res[1] -= burn; if (T.cold) { T.cold = 0; w.emit('relit', { team: T.id }) } } else if (!T.cold) { T.cold = 1; w.emit('nocoal', { team: T.id }) } }
    refuel(w, T)
  }
  if (T.f === 'bloom') {
    // every further stretch of ground is worth a little less
    const c = T.cover, v = (Math.min(c, 700) * 0.0064 + Math.max(0, Math.min(c, 1800) - 700) * 0.0042 + Math.max(0, c - 1800) * 0.0024) * 0.5
    gain(w, T.id, v, c * 0.00016); digest(w, T)
  }
  const idle = s.units.filter((u) => u.team === T.id && !u.o && !u.dead && !u.under)
  for (const u of idle) {
    const r = UNITS[u.t].role
    if (r === 'hauler') give(w, u, { k: 'haul', id: 0 })
    else if (r === 'trade') give(w, u, { k: 'trade', id: 0, town: -1 })
    else if (r === 'herd') give(w, u, { k: 'graze', c: 0, eat: 0, n: 0 })
  }
  if (T.auto.work && T.f === 'foundry') { assign(w, T, idle.filter((u) => u.t === 'stoker')); if ((t + T.id * 3) % 100 === 0) shiftOne(w, T) }
  if (T.auto.repair) { mend(w, T, idle); if ((t + T.id * 3) % 40 === 0) finish(w, T) }
  if (T.auto.queue) staff(w, T)
}
// Send idle workers where the ratio is furthest off, to the least crowded place near a drop-off.
export function assign(w, T, idle) {
  if (!idle.length) return
  const s = w.s, homes = own(w, T.id, (b) => b.drop), count = { iron: 0, coal: 0 }, at = {}
  for (const u of s.units) if (u.team === T.id && u.o?.k === 'gather') { const n = s.nodes[u.o.id]; if (n) { count[n.k]++; at[n.id] = (at[n.id] ?? 0) + 1 } }
  for (const u of idle) {
    if (T.auto.salvage) { const k = closest(s.wrecks, u.x, u.z); if (k && len(k.x - u.x, k.z - u.z) < 26 && homes.some((h) => len(h.x - k.x, h.z - k.z) < 45)) { give(w, u, { k: 'salv', id: k.id }); continue } }
    const kinds = count.coal < (count.iron + count.coal + 1) * T.ratio ? ['coal', 'iron'] : ['iron', 'coal']
    for (const k of kinds) {
      const n = closest(s.nodes.filter((e) => e.k === k && e.amt > 0), u.x, u.z, (e, D) => { const h = closest(homes, e.x, e.z), H = h ? gap(h, e.x, e.z) : 999; return H > 34 ? 1e9 : H * 1.5 + D * 0.25 + (at[e.id] ?? 0) * 5 })
      if (!n) continue
      const h = closest(homes, n.x, n.z); if (!h || gap(h, n.x, n.z) > 34) continue
      give(w, u, { k: 'gather', id: n.id, t: 0 }); count[k]++; at[n.id] = (at[n.id] ?? 0) + 1; break
    }
  }
}
// Something is half built and nobody is on it: the nearest worker drops what they do and goes.
function finish(w, T) {
  const s = w.s; if (T.f === 'bloom') return
  const b = s.blds.find((e) => e.team === T.id && !e.dead && !e.done && !BUILDINGS[e.t].mobile && s.tick - (e.hurt ?? -200) > 100 && !s.units.some((u) => u.team === T.id && (u.o?.id === e.id || u.q.some((q) => q.id === e.id)))); if (!b) return
  const u = closest(s.units.filter((e) => e.team === T.id && !e.dead && UNITS[e.t].builds && UNITS[e.t].role !== 'hero' && e.o?.k !== 'build' && !e.home), b.x, b.z, (e, D) => D + (e.load ? 15 : 0)); if (u) give(w, u, { k: 'build', id: b.id })
}
// The mix is off although everyone is busy: one worker with empty hands changes over.
function shiftOne(w, T) {
  const s = w.s, l = s.units.filter((u) => u.team === T.id && u.t === 'stoker' && u.o?.k === 'gather' && s.nodes[u.o.id] && !u.o.fix); if (l.length < 4) return
  const coal = l.filter((u) => s.nodes[u.o.id].k === 'coal').length, off = coal - l.length * T.ratio; if (Math.abs(off) < 1) return
  const u = l.find((e) => !e.load && !e.o.t && s.nodes[e.o.id].k === (off > 0 ? 'coal' : 'iron')); if (u) { const was = u.o; u.o = null; assign(w, T, [u]); if (!u.o) u.o = was }
}
// Idle builders look after unfinished and damaged buildings close by.
function mend(w, T, idle) {
  const hands = idle.filter((u) => UNITS[u.t].builds && u.t !== 'creeper' && !u.o), s = w.s; if (!hands.length || T.f === 'bloom') return
  const todo = s.blds.filter((b) => b.team === T.id && !b.dead && (!b.done ? !BUILDINGS[b.t].mobile : b.hp < b.mhp * 0.95 && s.tick - (b.hurt ?? -200) > 60))
  for (const u of hands) { const b = closest(todo, u.x, u.z, (e, D) => D + (e.done ? 8 : 0)); if (b && len(b.x - u.x, b.z - u.z) < (b.done ? 45 : 70)) give(w, u, { k: 'build', id: b.id }) }
  if (UNITS.engineer.f === T.f) for (const u of hands) if (!u.o && u.t === 'engineer') { const m = closest(s.units.filter((e) => e.team === T.id && UNITS[e.t].arm === 'machine' && e.hp < e.mhp * 0.92 && e.life < 0), u.x, u.z); if (m && len(m.x - u.x, m.z - u.z) < 14) { m.hp = Math.min(m.mhp, m.hp + 14); w.emit('weld', { x: m.x, z: m.z }) } }
}
// Keep ordering workers until there are as many as wanted.
function staff(w, T) {
  const t = { foundry: 'stoker', drift: 'herder', bloom: 'creeper' }[T.f]; if (!t || T.f === 'bloom') return
  let n = 0; for (const u of w.s.units) if (u.team === T.id && u.t === t) n++
  const makers = own(w, T.id, (d) => d.train?.includes(t)); for (const b of makers) for (const q of b.q) if (q.t === t) n++
  if (n >= T.want) return
  const b = makers.find((e) => e.q.length === 0); if (b && !T.wish && afford(T, UNITS[t].cost) && T.pop + UNITS[t].pop <= T.cap) enqueue(w, b, t)
}
function refuel(w, T) {
  const src = own(w, T.id, (d) => d.refuel || d.fuel).map((b) => [b.x, b.z, 16]); for (const u of w.s.units) if (u.team === T.id && !u.dead && (u.t === 'truck' || u.t === 'halftrack')) src.push([u.x, u.z, 10])
  for (const u of w.s.units) { if (u.team !== T.id || u.fuel < 0 || u.fuel >= 100) continue; if (src.some(([x, z, r]) => (x !== u.x || z !== u.z) && len(x - u.x, z - u.z) < r) && T.res[1] > 1) { const k = Math.min(100 - u.fuel, 7); if (u.fuel === 0) w.emit('fuelled', { id: u.id }); u.fuel += k; T.res[1] -= k * 0.05 } }
}
function digest(w, T) {
  const s = w.s, G = s.g, bonus = 1 + (T.mod.compost ?? 0); let got = 0
  for (const r of s.remains) { const c = w.g.cell(r.x, r.z); let k = G.gteam[c] === T.id + 1 ? 0.35 : 0; for (const u of w.near(r.x, r.z, 5)) if (u.team === T.id && UNITS[u.t].eats) k += 1.6; if (k) { k = Math.min(k, r.amt); r.amt -= k; got += k * 0.55 * bonus } }
  for (const b of own(w, T.id, (d) => d.digests)) {
    const R = BUILDINGS[b.t].digests; let left = 2.4
    for (const r of s.remains) if (left > 0 && len(r.x - b.x, r.z - b.z) < R) { const k = Math.min(r.amt, left); r.amt -= k; left -= k; got += k * 0.8 * bonus }
    for (const r of s.wrecks) if (left > 0 && len(r.x - b.x, r.z - b.z) < R) { const k = Math.min(r.amt, left); r.amt -= k; left -= k; got += k * 0.35 }
    if (left > 0) { const [cx, cz] = [Math.floor(b.x / CS), Math.floor(b.z / CS)], n = Math.floor(R / CS); if (b.eat === undefined || !G.tree[b.eat]) { b.eat = -1; let bd = 1e9; for (let z = -n; z <= n; z++) for (let x = -n; x <= n; x++) { const i = (cz + z) * w.g.W + cx + x, D = x * x + z * z; if (D < bd && D <= n * n && G.tree[i]) { bd = D; b.eat = i } } } if (b.eat >= 0) { G.tree[b.eat] = Math.max(0, G.tree[b.eat] - 2); got += 0.13; if (!G.tree[b.eat]) { w.g.dirty = true; b.eat = undefined } } }
  }
  if (got) gain(w, T.id, got * 0.3, got)
}
const FIGHTS = { army: 1, siege: 1, support: 1, hero: 1 }
// Heat vents belong to the fighters who stand on them alone.
function vents(w) {
  for (const v of w.s.vents) {
    // a vent under a fallen bridge is nobody's until somebody can stand there again
    const c = w.g.cell(v.x, v.z); if (w.m.kind[c] === DEEP && !w.g.cost(0, 0)[c]) { if (v.own >= 0) w.emit('vent', { id: v.id, x: v.x, z: v.z, own: -1, was: v.own }); v.own = v.by = -1; v.p = 0; continue }
    let a = 0; for (const u of w.near(v.x, v.z, 10)) if (FIGHTS[UNITS[u.t].role] && u.t !== 'decoy' && UNITS[u.t].f !== 'rime') a |= 1 << u.ally
    if (a !== 1 && a !== 2) continue
    const ally = a === 1 ? 0 : 1
    if (v.own === ally) { v.p = 100; continue }
    if (v.own >= 0) { v.p -= 8; if (v.p <= 0) { w.emit('vent', { id: v.id, x: v.x, z: v.z, own: -1, was: v.own }); v.own = -1; v.by = ally; v.p = 0 } continue }
    if (v.by !== ally) { v.by = ally; v.p = 0 }
    v.p += 8
    if (v.p >= 100) { v.own = ally; v.p = 100; w.emit('vent', { id: v.id, x: v.x, z: v.z, own: ally, was: -1 }); for (const T of w.s.teams) if (T.ally === ally) heroXp(w, T.id, 25) }
  }
}
