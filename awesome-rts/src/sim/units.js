// Units: what they were told to do, how they get there, and staying out of each other's way.
import { UNITS } from '../content/units.js'
import { TICKERS, castOrder } from './abilities.js'
import { bite, crack } from './cells.js'
import { acquire, damage, fire, gap, kill, reach } from './combat.js'
import { WORK } from './econ.js'
import { CARRY, CS, DEEP, DIRS, FORD, HEAVY, MOVES, SLED, VOID, CLIFF } from './grid.js'
import { angDiff, clamp, cos, headingOf, len, sin, turnTo } from './num.js'

const [DX, DZ] = DIRS

export function maxHp(w, d, team) {
  const m = w.s.teams[team].mod; let k = 1
  if (d.heavy && m['hp.heavy']) k += m['hp.heavy']
  if ((d.role === 'hauler' || d.role === 'herd' || d.role === 'trade') && m['hp.haul']) k += m['hp.haul']
  if (m['hp.army'] && !d.hero) k += m['hp.army']
  return d.hp * k
}
export function makeUnit(w, t, team, x, z, o = {}) {
  const d = UNITS[t], T = w.s.teams[team], hp = o.hp ?? maxHp(w, d, team), [ox, oz] = w.g.inside(x, z) ? [x, z] : [clamp(x, 6, w.m.W * CS - 6), clamp(z, 6, w.m.H * CS - 6)]
  const u = {
    id: w.nextId(), t, team, ally: T.ally, b: 0, x: ox, z: oz, px: ox, pz: oz, hd: o.hd ?? 0, aim: o.hd ?? 0, vx: 0, vz: 0, hp, mhp: hp, warm: 100, fuel: d.fuel ? 100 : -1,
    o: null, q: [], tgt: 0, ax: ox, az: oz, hold: 0, cd: 0, ab: 0, abs: d.hero ? [0, 0, 0, 0] : null, want: 0, dx: 0, dz: 0, sx: ox, sz: oz, sn: 0, brk: 0, stuck: 0, gait: 0,
    xp: 0, lv: 0, hid: 0, rev: 0, loud: 0, still: 0, foe: 0, foeT: 0, hitT: 0, stun: 0, root: 0, slowT: 0, slowV: 1, fastT: 0, fastV: 1, dmgT: 0, dmgV: 1, armT: 0, armV: 1, rateT: 0, rateV: 1, focusT: 0,
    braceT: 0, wallT: 0, behind: 0, lanceT: 0, fireT: 0, rooted: 0, buried: 0, veil: 0, perch: 0, under: 0, kx: 0, kz: 0, load: 0, kind: '', life: o.life ?? -1, shotN: 0, pack: o.pack ?? null, home: 0, lost: 0, sink: 0, cold: 0, exit: null, spring: 0, lit: 0,
  }
  // never appear inside a wall or a cliff
  const c = w.g.cell(ox, oz), n = w.g.nearest(c, MOVES[d.mv], T.ally); if (n >= 0 && n !== c) { u.x = u.px = u.ax = w.g.cx(n); u.z = u.pz = u.az = w.g.cz(n) }
  if (o.raw) { u.x = u.px = u.ax = ox; u.z = u.pz = u.az = oz }
  w.add(u); T.stat.made++
  return u
}

export function speedOf(w, u) {
  const d = UNITS[u.t], s = w.s, g = w.g, i = g.cell(u.x, u.z), m = s.teams[u.team].mod, cls = MOVES[d.mv], X = s.wx, snow = s.g.snow[i] / 100, kind = w.m.kind[i]
  let v = d.sp
  if (d.arm === 'machine') { if (m['sp.machine']) v *= 1 + m['sp.machine'] } else if (cls === SLED) { if (m['sp.sled']) v *= 1 + m['sp.sled'] } else if (m['sp.foot']) v *= 1 + m['sp.foot']
  if (s.g.tree[i]) v *= cls === SLED ? 0.6 : 0.75
  else if (kind === FORD && s.g.ice[i] < 40) v *= 0.6
  else if (cls === SLED) v *= snow > 0.15 || s.g.ice[i] > 20 ? 1 + 0.12 * snow : 0.82
  else v *= 1 - (cls === HEAVY ? 0.16 : 0.24) * snow
  if (s.g.rubble[i]) v *= 0.45
  const gt = s.g.gteam[i]; if (gt && s.g.grow[i] > 30) v *= gt === u.team + 1 ? 1.15 : s.teams[gt - 1].ally === u.ally ? 1 : 0.9
  if (X.k === 'thaw' && cls !== 0) v *= cls === SLED ? 0.78 : 0.88
  if (X.k === 'blizzard') { if (m.storm) v *= 1 + m.storm; else if (cls === 0 && d.f !== 'rime') v *= 0.9 }
  if (u.warm < 35) v *= 0.72
  if (d.f === 'bloom' && X.temp < -15 && !s.g.heat[i] && !m.sap) v *= 0.86
  if (u.fuel === 0) v *= X.k === 'freeze' ? 0.18 : 0.35
  if (u.pack && m.camp) v *= 1.3
  if (u.slowT > 0) v *= u.slowV
  if (u.fastT > 0) v *= u.fastV
  if (u.buried) v *= 0.55
  if (u.lanceT > 0) v *= 1.5
  return v
}

// ---------------------------------------------------------------- finding the way
// Turn u towards a place for this tick. True once it is within `stop` metres.
export function goTo(w, u, x, z, stop = 0.5, key = null, seeds = null) {
  const dx = x - u.x, dz = z - u.z, d2 = dx * dx + dz * dz
  if (d2 <= stop * stop) return true
  if (w.s.tick >= u.sn) {
    const g = w.g, cls = MOVES[UNITS[u.t].mv]
    u.sn = w.s.tick + 4 + (u.id & 1); u.brk = 0
    if (d2 < 900 && g.clear(u.x, u.z, x, z, cls, u.ally)) { u.sx = x; u.sz = z } else {
      let k = key, sd = seeds; if (!k) { // from afar, everyone going to the same patch of ground shares one route
        let c = g.cell(x, z); if (d2 > 784) { const cx = c % g.W, cz = (c - cx) / g.W; c = Math.min(g.H - 2, (cz & ~3) + 2) * g.W + Math.min(g.W - 2, (cx & ~3) + 2) }
        const n = g.nearest(c, cls, u.ally); if (n >= 0) c = n; k = 'p' + c; sd = [c]
      }
      const dir = g.field(k, sd, cls, u.ally), p = dir ? g.follow(dir, u.x, u.z, cls, u.ally) : null
      if (p) { u.sx = p[0]; u.sz = p[1]; u.lost = 0 }
      else if (dir) { // nothing leads there from here: step out of whatever we stand in, or go as near as we can
        const c = g.cell(u.x, u.z), n = g.cost(cls, u.ally)[c] && !g.occ[c] ? -1 : g.nearest(c, cls, u.ally, 6), at = n < 0 ? g.bank(g.cell(x, z), g.zones(cls, u.ally)[c], cls, u.ally) : -1
        if (n >= 0) { u.sx = g.cx(n); u.sz = g.cz(n) }
        else if (at < 0 || len(g.cx(at) - u.x, g.cz(at) - u.z) < 7) { u.lost = (u.lost ?? 0) + 1; u.want = 0; return false }
        else { const f = g.field('p' + at, [at], cls, u.ally), q = f && g.follow(f, u.x, u.z, cls, u.ally); if (q) { u.sx = q[0]; u.sz = q[1] } else { u.want = 0; return false } }
      } else { u.sx = x; u.sz = z; u.sn = w.s.tick + 2 }
    }
    const L = len(u.sx - u.x, u.sz - u.z) || 1, r = UNITS[u.t].r + 1.3, o = g.occ[g.cell(u.x + ((u.sx - u.x) / L) * r, u.z + ((u.sz - u.z) / L) * r)]
    if (o) { const b = w.ent(o); if (b && b.ally !== u.ally) u.brk = o }
  }
  const ex = u.sx - u.x, ez = u.sz - u.z, L = len(ex, ez)
  if (L < 0.05) { u.sn = 0; u.want = 0; return false }
  u.dx = ex / L; u.dz = ez / L; u.want = 1
  return false
}
export function goToEnt(w, u, t, stop) {
  if (gap(t, u.x, u.z) <= stop) return true
  if (t.b) goTo(w, u, t.x, t.z, 0, 'b' + t.id, t.cells)
  else { // everyone after the same crowd shares one route
    const g = w.g, c = g.cell(t.x, t.z), n = w.s.tick >= u.sn ? g.nearest(c, MOVES[UNITS[u.t].mv], u.ally) : c, i = n < 0 ? c : n
    goTo(w, u, t.x, t.z, 0, `q${(i % g.W) >> 2}.${Math.floor(i / g.W) >> 2}`, [i])
  }
  return false
}

// ---------------------------------------------------------------- fighting on the move
// Returns true while busy with a target. chase: may walk after it.
function engage(w, u, t, chase) {
  const d = UNITS[u.t], a = d.atk; if (!a) return false
  const g = gap(t, u.x, u.z) - (a.melee ? d.r : 0), R = reach(w, u, t)
  if (g <= R && !(a.min && g < a.min)) {
    const to = headingOf(t.x - u.x, t.z - u.z)
    if (d.turret) u.aim = turnTo(u.aim, to, 0.25); else if (!u.want || a.melee) { u.hd = turnTo(u.hd, to, d.heavy ? 0.12 : 0.45); u.aim = u.hd }
    const off = Math.abs(angDiff(to, d.turret ? u.aim : u.hd))
    if (u.cd <= 0 && off < 0.5 && !(u.want && a.arc)) fire(w, u, t)
    return true
  }
  if (chase && !(a.min && g < a.min)) { goToEnt(w, u, t, 0.1); if (u.brk && u.brk !== t.id) hitWay(w, u); return true }
  return false
}
// Something is built across the way: break through it.
function hitWay(w, u) { const b = w.ent(u.brk); if (b && !b.dead) { const a = UNITS[u.t].atk; if (a && gap(b, u.x, u.z) - (a.melee ? UNITS[u.t].r : 0) <= reach(w, u, b)) { u.want = 0; engage(w, u, b, false) } } }
const canHit = (w, u, t) => t && !t.dead && t.ally !== u.ally && w.sees(u.ally, t) && !(t.perch && UNITS[u.t].atk?.melee && !UNITS[u.t].heavy && gap(t, u.x, u.z) > 4)

function shootFree(w, u) { // fire at whatever is in range without changing course
  const a = UNITS[u.t].atk; if (!a) return
  let t = w.ent(u.tgt); if (!canHit(w, u, t) || gap(t, u.x, u.z) > a.rng * 1.25) { t = (w.s.tick + u.id) % 7 === 0 ? acquire(w, u, a.rng) : null; u.tgt = t ? t.id : 0 }
  if (t) engage(w, u, t, false)
}
const ORDER = {
  cast(w, u, o) { castOrder(w, u, o) },
  // walk there and ignore everything; turreted units still shoot
  move(w, u, o) {
    const [x, z] = slot(w, u, o); if (UNITS[u.t].turret) shootFree(w, u)
    if (goTo(w, u, x, z, 0.6) || arrived(w, u, o, x, z)) next(w, u, o)
    else if (u.brk) hitWay(w, u)
  },
  // walk there and fight whatever turns up
  amove(w, u, o) {
    const [x, z] = slot(w, u, o); if (fightNear(w, u, 7)) return
    if (goTo(w, u, x, z, 0.8) || arrived(w, u, o, x, z)) next(w, u, o)
    else if (u.brk) hitWay(w, u)
  },
  atk(w, u, o) {
    const t = w.ent(o.id); if (!canHit(w, u, t)) { if (t && !t.dead && t.ally !== u.ally && !goTo(w, u, t.x, t.z, 5)) return; next(w, u, o); return }
    u.tgt = t.id; engage(w, u, t, !u.hold)
  },
  patrol(w, u, o) { if (fightNear(w, u, 7)) return; const [x, z] = o.back ? [o.x0, o.z0] : [o.x, o.z]; if (goTo(w, u, x, z, 1.5) || arrived(w, u, o, x, z)) { o.back = o.back ? 0 : 1; u.stuck = 0 } },
  // break the ice, a bridge or anything else that has no owner
  ground(w, u, o) { const a = UNITS[u.t].atk; if (!a) return next(w, u, o); const D = len(o.x - u.x, o.z - u.z); if (D > a.rng * 0.96) { goTo(w, u, o.x, o.z, a.rng * 0.94); return } u.hd = turnTo(u.hd, headingOf(o.x - u.x, o.z - u.z), 0.3); u.aim = u.hd; if (u.cd <= 0) { fire(w, u, { x: o.x, z: o.z, id: 0, b: 0, t: u.t, hp: 1, mhp: 1, hd: 0, team: -1, dead: 1 }); if (o.n && --o.n <= 0) next(w, u, o) } },
}
export function fightNear(w, u, leash) {
  const a = UNITS[u.t].atk; if (!a) return false
  let t = w.ent(u.tgt)
  if (!canHit(w, u, t) || (gap(t, u.x, u.z) > a.rng + leash + 3)) { t = null; if ((w.s.tick + u.id) % 6 === 0) t = acquire(w, u, u.hold ? a.rng * 1.2 : Math.max(a.rng, 3) + leash); u.tgt = t ? t.id : 0 }
  else if ((w.s.tick + u.id) % 30 === 0) { const n = acquire(w, u, a.rng); if (n) { t = n; u.tgt = n.id } }
  return t ? engage(w, u, t, !u.hold && !u.rooted && UNITS[u.t].sp > 0) : false
}
const slot = (w, u, o) => (o.ox === undefined ? [o.x, o.z] : [o.x + o.ox, o.z + o.oz])
// Close enough: friends are already standing where we meant to stand, or nothing leads any closer.
function arrived(w, u, o, x, z) {
  if (u.lost > 6) { u.lost = 0; w.emit('noway', { id: u.id, team: u.team, x: u.x, z: u.z }); return true }
  const d = len(x - u.x, z - u.z); if (d > 9 && len(u.sx - u.x, u.sz - u.z) > 2.5) { u.stuck = 0; return false }
  u.stuck += len(u.vx, u.vz) < speedOf(w, u) * 0.25 ? 1 : -1; if (u.stuck < 0) u.stuck = 0
  return u.stuck > (d < 5 ? 14 : 60)
}
export function next(w, u, o) {
  if (o && o.face !== undefined) u.face = o.face
  u.o = u.q.shift() ?? null; u.stuck = 0; u.sn = 0; u.ax = u.x; u.az = u.z; u.lost = 0
}
export function give(w, u, o, queue) {
  if (u.perch && o.k !== 'cast') { const b = w.ent(u.perch); if (b) b.on = 0; u.perch = 0 }
  if (u.rooted && o.k !== 'cast') u.rooted = 0
  if (u.buried && !w.mod(u.team, 'deep') && o.k !== 'cast' && o.k !== 'stay') { u.buried = 0; u.spring = w.s.tick + 70 }
  if (queue && u.o) { if (u.q.length < 12) u.q.push(o); return }
  u.o = o; u.q.length = 0; u.tgt = 0; u.stuck = 0; u.sn = 0; u.face = undefined; u.lost = 0
}

// ---------------------------------------------------------------- one unit, one tick
const TIMERS = ['cd', 'ab', 'foeT', 'hitT', 'stun', 'root', 'slowT', 'fastT', 'dmgT', 'armT', 'rateT', 'focusT', 'braceT', 'wallT', 'behind', 'lanceT', 'fireT', 'loud', 'veil']
function tickUnit(w, u) {
  const d = UNITS[u.t], s = w.s
  for (let i = 0; i < TIMERS.length; i++) if (u[TIMERS[i]] > 0) u[TIMERS[i]]--
  if (u.abs) for (let i = 0; i < 4; i++) if (u.abs[i] > 0) u.abs[i]--
  if (u.life > 0 && --u.life === 0) { kill(w, u, null, 'fade'); return }
  u.want = 0
  if (u.under) { if (--u.under <= 0) { u.under = 0; const [x, z] = u.exit; u.x = u.px = u.ax = x; u.z = u.pz = u.az = z; u.exit = null; const n = w.g.nearest(w.g.cell(x, z), MOVES[d.mv], u.ally); if (n >= 0) { u.x = u.px = u.ax = w.g.cx(n); u.z = u.pz = u.az = w.g.cz(n) } w.emit('surface', { x: u.x, z: u.z, team: u.team }) } return }
  if ((s.tick + u.id) % 10 === 0) slowTick(w, u, d)
  if (u.dead) return
  TICKERS[u.t]?.(w, u, d)
  if (u.dead || swim(w, u, d)) return
  if (u.stun > 0) return
  if (u.perch) { const a = d.atk; if (a) fightNear(w, u, 0); u.want = 0; if (u.o && u.o.k === 'cast') ORDER.cast(w, u, u.o); return }
  if (u.buried) { if (!u.o) { const t = d.atk && (s.tick + u.id) % 4 === 0 ? acquire(w, u, 4.5) : null; if (t) { u.tgt = t.id; u.hid = 1; engage(w, u, t, true) } return } }
  const o = u.o
  if (o) (ORDER[o.k] ?? WORK[o.k] ?? next)(w, u, o)
  else if (d.atk && d.role !== 'worker' && d.role !== 'herd') {
    // on guard: answer whatever comes close, then go back to the post
    if (!fightNear(w, u, u.hold ? 0 : u.foeT > 0 ? 9 : 5)) { const far = len(u.ax - u.x, u.az - u.z); if (far > 2.5 && !u.hold && !u.rooted) goTo(w, u, u.ax, u.az, 1.2); else if (u.face !== undefined) { u.hd = turnTo(u.hd, u.face, 0.2); u.aim = u.hd } else if (d.turret) u.aim = turnTo(u.aim, u.hd, 0.08) }
    else if (len(u.ax - u.x, u.az - u.z) > 20 && !u.foeT) { u.tgt = 0; goTo(w, u, u.ax, u.az, 1.2) }
  } else if (d.role === 'worker' && u.foeT > 0 && d.atk) { const t = w.ent(u.foe); if (t && !t.b && gap(t, u.x, u.z) < 3) engage(w, u, t, false) }
}
// Things that need no more than two looks a second: cold, hiding, fire underfoot, trampling.
function slowTick(w, u, d) {
  const s = w.s, i = w.g.cell(u.x, u.z), G = s.g, m = s.teams[u.team].mod, mates = w.near(u.x, u.z, 5), b = bite(w); let n = 0
  for (const e of mates) if (e.ally === u.ally && e !== u) n += UNITS[e.t].n > 2 ? 2 : 1
  if (d.chill > 0) {
    if (G.heat[i]) u.warm = Math.min(100, u.warm + 5)
    else {
      let k = b * d.chill * (1 - Math.min(0.72, n * 0.09)) * (G.tree[i] ? 0.72 : 1) * (1 - Math.min(0.8, m.warm ?? 0)); if (m.storm && s.wx.k === 'blizzard') k = 0
      if (u.cold > 0) { k += 1.2; u.cold-- }
      u.warm = k > 0 ? Math.max(0, u.warm - k * 1.9) : Math.min(100, u.warm + 1)
    }
    if (u.warm <= 0) { u.hp -= u.mhp * 0.014; if (u.hp <= 0) { kill(w, u, null, 'frozen'); return } }
  }
  if (u.fuel >= 0) { const moving = len(u.vx, u.vz) > 0.5; u.fuel = Math.max(0, u.fuel - (moving ? 0.2 : 0.04) * (s.wx.k === 'freeze' ? 3 : 1) * (1 - (m.fuel ?? 0))) }
  if (G.fire[i] > 0 && d.f !== 'rime') { damage(w, u, d.arm === 'machine' ? 5 : 9, 'fire', null); u.warm = 100; u.loud = 30; if (u.dead) return } else if (G.fire[i] > 0) damage(w, u, 22, 'fire', null)
  if (u.dead) return
  const gt = G.gteam[i]; if (gt && s.teams[gt - 1].ally !== u.ally && d.role !== 'worker' && G.grow[i] > 0) { const c = Math.floor(u.x / CS), r = Math.floor(u.z / CS); for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) { const j = (r + z) * w.g.W + c + x; if (G.gteam[j] === gt) G.grow[j] = Math.max(0, G.grow[j] - (d.heavy ? 26 : 15)) } }
  // hiding: woods, cloaks, clouds, and being underground
  const still = len(u.vx, u.vz) < 0.3; u.still = still ? Math.min(40, u.still + 1) : 0
  const veiled = u.buried || u.veil > 0 || (G.tree[i] > 0 && d.r < 1.9) || (m.still && u.still >= 6 && !d.heavy && d.arm !== 'machine') || (m.sabotage && u.t === 'engineer') || (m.trails && (d.role === 'herd' || d.role === 'trade' || d.role === 'sled'))
  u.hid = veiled && !u.loud && !G.fire[i] ? 1 : 0; u.rev = 0
  if (u.hid) for (const e of w.near(u.x, u.z, 18)) if (e.ally !== u.ally) { const r = UNITS[e.t].detect ?? (u.buried ? 2.5 : 5.5), dx = e.x - u.x, dz = e.z - u.z; if (dx * dx + dz * dz < r * r) u.rev |= 1 << e.ally }
  // a fire shows whoever stands in it to anyone in the area, smoke or no smoke
  u.lit = 0; if (G.fire[i]) for (const e of w.near(u.x, u.z, 40)) u.lit |= 1 << e.ally
  // stoves and stables look after the hurt
  if (d.mends || (u.t === 'halftrack' && m.workshop)) heal(w, u, d.mends ?? 12, d.mends ? 'bloom' : 'machine')
}
export function heal(w, u, amount, arm, r = 8) {
  let k = 0
  for (const e of w.near(u.x, u.z, r)) if (e.ally === u.ally && e.hp < e.mhp && e !== u && (arm === 'machine' ? UNITS[e.t].arm === 'machine' : UNITS[e.t].f === 'bloom')) { e.hp = Math.min(e.mhp, e.hp + amount * 0.5); if (++k >= 5) break }
}
// On a river that no longer carries: heavy things go down, everyone else struggles for the bank.
function swim(w, u, d) {
  const g = w.g, i = g.cell(u.x, u.z); if (w.m.kind[i] !== DEEP || g.bridgeAt(i)) { u.sink = 0; return false }
  const ice = w.s.g.ice, big = d.mv === 'heavy'
  if (ice[i] >= CARRY[0] * 0.7 && !(big && ice[i] < CARRY[HEAVY] * 0.62)) {
    if (big && (u.vx || u.vz || d.heavy)) { ice[i] -= d.heavy ? 0.9 : 0.35; if (ice[i] < CARRY[HEAVY] * 0.62) crack(w, u.x, u.z, 3, 60) }
    u.sink = 0; return false
  }
  if (!u.sink) w.emit('splash', { x: u.x, z: u.z, big, team: u.team, id: u.id })
  u.sink = (u.sink ?? 0) + 1
  if (big) { if (u.sink > 24) kill(w, u, null, 'sunk'); return true }
  u.warm = Math.max(0, u.warm - 1.5); u.hp -= u.mhp * 0.0055; if (u.hp <= 0) { kill(w, u, null, 'sunk'); return true }
  const k = g.shore[i]; if (k < 8) { const L = k & 1 ? 0.7071 : 1; u.dx = DX[k] * L; u.dz = DZ[k] * L; u.want = 0.6 }
  return true
}

// ---------------------------------------------------------------- moving
export function tickUnits(w) {
  const U = w.s.units
  for (const u of U) { if (u.dead) continue; u.px = u.x; u.pz = u.z; tickUnit(w, u) }
  for (const u of U) {
    if (u.dead || u.under) continue
    const d = UNITS[u.t]; let vx = 0, vz = 0
    if (u.want && !u.perch && !u.rooted && u.root <= 0 && u.stun <= 0 && !(u.braceT > 0 && u.braceT !== 1)) {
      let v = speedOf(w, u) * u.want; if (u.o?.sp) v = Math.min(v, Math.max(u.o.sp, 2))
      if (d.turn) { // vehicles and beasts steer: they slow down for a sharp turn
        const to = headingOf(u.dx, u.dz), off = Math.abs(angDiff(to, u.hd)); u.hd = turnTo(u.hd, to, d.turn * 0.05 * 1.6); const k = off > 1.4 ? 0.12 : off > 0.6 ? 0.55 : 1; vx = sin(u.hd) * v * k; vz = cos(u.hd) * v * k
      } else { vx = u.dx * v; vz = u.dz * v; u.hd = turnTo(u.hd, headingOf(u.dx, u.dz), 0.32) }
      if (!d.turret && !(u.tgt && d.atk && u.cd > 0)) u.aim = u.hd; else if (d.turret && !u.tgt) u.aim = turnTo(u.aim, u.hd, 0.12)
    }
    const k = d.turn ? 0.2 : 0.38; u.vx += (vx - u.vx) * k; u.vz += (vz - u.vz) * k
    if (u.vx * u.vx + u.vz * u.vz < 0.0025) { u.vx = 0; u.vz = 0 }
    let mx = u.vx * 0.05, mz = u.vz * 0.05
    if (u.kx || u.kz) { mx += u.kx * 0.25; mz += u.kz * 0.25; u.kx *= 0.75; u.kz *= 0.75; if (Math.abs(u.kx) + Math.abs(u.kz) < 0.05) { u.kx = 0; u.kz = 0 } }
    if (mx || mz) { slide(w, u, d, mx, mz); u.gait += len(mx, mz) }
  }
  // shoulders: overlapping units push each other apart, the lighter one more
  for (const u of U) {
    if (u.dead || u.under || u.perch || u.buried) continue
    const d = UNITS[u.t], cx = Math.floor(u.x / 4), cz = Math.floor(u.z / 4); let px = 0, pz = 0, k = 0
    for (let z = Math.max(0, cz - 1); z <= Math.min(w.hh - 1, cz + 1); z++) for (let j = w.hs[z * w.hw + Math.max(0, cx - 1)], e = w.hs[z * w.hw + Math.min(w.hw - 1, cx + 1) + 1]; j < e; j++) {
      const v = U[w.hi[j]]; if (v === u || !v || v.dead || v.under || v.perch || v.buried) continue
      const f = UNITS[v.t], R = d.r + f.r, x = u.x - v.x, z2 = u.z - v.z, q = x * x + z2 * z2; if (q >= R * R) continue
      const L = Math.sqrt(q), mass = (f.r * f.r) / (d.r * d.r + f.r * f.r), give = u.ally !== v.ally ? 1 : u.want && !v.want ? 0.5 : !u.want && v.want ? 1.3 : 1, p = Math.min(0.35, (R - L) * 0.5) * mass * give
      if (L > 0.01) { px += (x / L) * p; pz += (z2 / L) * p; if (u.want && v.ally === u.ally) { px += (-z2 / L) * p * 0.35; pz += (x / L) * p * 0.35 } } else { px += u.id > v.id ? 0.1 : -0.1; pz += u.id & 1 ? 0.05 : -0.05 }
      if (++k > 7) break
    }
    if (k && !u.rooted && d.sp > 0 && !(u.root > 0)) slide(w, u, d, clamp(px, -0.4, 0.4), clamp(pz, -0.4, 0.4))
  }
}
// Move, or slide along whatever is in the way.
function slide(w, u, d, mx, mz) {
  const g = w.g, cls = MOVES[d.mv], here = g.cell(u.x, u.z), to = g.cell(u.x + mx, u.z + mz)
  if (to === here) { u.x += mx; u.z += mz; return }
  const ok = (i) => { const k = w.m.kind[i]; if (k === VOID || k === CLIFF) return false; if (k === DEEP && w.m.kind[here] === DEEP) return !g.occ[i]; return g.open(i, cls, u.ally) }
  if (ok(to)) { u.x += mx; u.z += mz; return }
  if (!ok(here)) { const n = g.nearest(here, cls, u.ally, 5); if (n >= 0) { const x = g.cx(n) - u.x, z = g.cz(n) - u.z, L = len(x, z) || 1; u.x += (x / L) * 0.25; u.z += (z / L) * 0.25 } return }
  if (ok(g.cell(u.x + mx, u.z))) u.x += mx; else if (ok(g.cell(u.x, u.z + mz))) u.z += mz
}
export { ORDER }
