// The only way to change a match from outside: people, computer players, replays and the network all come through here.
// Every command is checked against what its sender owns, so a bad or dishonest message does nothing.
import { BUILDINGS, MODULES } from '../content/buildings.js'
import { ABILITIES } from '../content/abilities.js'
import { UNITS } from '../content/units.js'
import { abilityOf, waiting } from './abilities.js'
import { afford, cancel, canPlace, demolish, deny, enqueue, has, line, pay, priceOf, recount, setupBuilding, short, startPack } from './build.js'
import { CS } from './grid.js'
import { PLAN } from '../modes/raid.js'
import { learn, pivot } from './heroes.js'
import { clamp, cos, headingOf, len, sin } from './num.js'
import { give, speedOf } from './units.js'

const num = (v, a, b) => typeof v === 'number' && v >= a && v <= b
const mine = (w, c) => { const out = []; if (!Array.isArray(c.ids)) return out; for (const id of c.ids.slice(0, 220)) { const u = w.ent(id); if (u && !u.b && u.team === c.p && !u.dead && !u.under && !u.wasT) out.push(u) } return out }
const spot = (w, c) => num(c.x, 0, w.m.W * CS) && num(c.z, 0, w.m.H * CS)
const myBld = (w, c) => { const b = w.ent(c.id); return b?.b && b.team === c.p && !b.dead ? b : null }

// ---------------------------------------------------------------- formations
// Every unit gets its own place around the goal: strong ones in front, long guns behind.
const RANK = { hero: 1.5, siege: 3, support: 2.5, hauler: 4, worker: 4, herd: 4, trade: 4, spread: 4, sled: 4 }
export function arrange(units, x, z, face, wide = 0, shape = 'line') {
  const rank = (u) => { const d = UNITS[u.t]; return RANK[d.role] ?? (d.atk?.melee || d.heavy || d.front ? 0 : 1) }
  const list = [...units].sort((a, b) => rank(a) - rank(b) || a.id - b.id), gapOf = (u) => UNITS[u.t].r * 2 + (shape === 'loose' ? 3.2 : 0.9), total = list.reduce((n, u) => n + gapOf(u), 0)
  const width = wide > 4 ? wide : shape === 'column' ? 4.5 : Math.max(5, Math.min(44, Math.sqrt(total * 5.5) * 1.15)), rows = []; let row = [], w = 0
  for (const u of list) { const g = gapOf(u); if (row.length && w + g > width) { rows.push(row); row = []; w = 0 } row.push(u); w += g }
  if (row.length) rows.push(row)
  const fx = sin(face), fz = cos(face), out = new Map(); let depth = 0
  for (const r of rows) {
    const W = r.reduce((n, u) => n + gapOf(u), 0), deep = Math.max(...r.map(gapOf)); let k = -W / 2
    // keep left on the left, so ranks do not cross over
    r.sort((a, b) => (a.x * fz - a.z * fx) - (b.x * fz - b.z * fx) || a.id - b.id)
    for (const u of r) { const g = gapOf(u), side = k + g / 2, wedge = shape === 'wedge' ? Math.abs(side) * 0.55 : 0, back = depth + wedge; out.set(u.id, [fz * side - fx * back, -fx * side - fz * back]); k += g }
    depth += deep
  }
  // centre the block on the goal
  for (const o of out.values()) { o[0] += (fx * depth) / 2 - (fx * (rows[0] ? gapOf(rows[0][0]) : 0)) / 2; o[1] += (fz * depth) / 2 - (fz * (rows[0] ? gapOf(rows[0][0]) : 0)) / 2 }
  return out
}
function march(w, c, k, extra) {
  const U = mine(w, c); if (!U.length || !spot(w, c)) return
  if (U.length === 1) { give(w, U[0], { k, x: c.x, z: c.z, ...(num(c.face, -7, 7) ? { face: c.face } : {}), ...extra }, c.q); return }
  let mx = 0, mz = 0; for (const u of U) { mx += u.x; mz += u.z } mx /= U.length; mz /= U.length
  const face = num(c.face, -7, 7) ? c.face : headingOf(c.x - mx, c.z - mz), at = arrange(U, c.x, c.z, face, num(c.wide, 0, 90) ? c.wide : 0, c.shape)
  const sp = c.pace ? Math.min(...U.map((u) => speedOf(w, u))) : 0
  for (const u of U) {
    let [ox, oz] = at.get(u.id); const cell = w.g.cell(c.x + ox, c.z + oz)
    if (w.m.kind[cell] === 1 || w.m.kind[cell] === 4 || w.g.occ[cell] || !w.g.clear(c.x, c.z, c.x + ox, c.z + oz, 0, u.ally)) { ox *= 0.35; oz *= 0.35 }
    give(w, u, { k, x: c.x, z: c.z, ox, oz, face, ...(sp ? { sp } : {}), ...extra }, c.q)
  }
}

// A building that cannot be paid for yet is remembered, one at a time. Until it is paid, automatic training waits, so
// Repeat and hatching never eat what somebody is saving. Computer players do their own sums.
function wish(w, T, c, cost) { if (T.bot) return deny(w, T.id, short(T, cost)); T.wish = { c: { ...c, q: 0 }, t: w.s.tick }; w.emit('wish', { team: T.id, t: c.t }) }
export function tickWishes(w) {
  if (w.s.tick % 10 !== 4) return
  for (const T of w.s.teams) if (T.wish) { const { c, t } = T.wish; if (T.out || T.bot || w.s.tick - t > 2400) T.wish = null; else if (afford(T, priceOf(w, T.id, 'bld', c.t))) { T.wish = null; run(w, c) } }
}
const RUN = {
  move: (w, c) => march(w, c, 'move'),
  amove: (w, c) => march(w, c, 'amove'),
  patrol(w, c) { if (!spot(w, c)) return; for (const u of mine(w, c)) give(w, u, { k: 'patrol', x: c.x, z: c.z, x0: u.x, z0: u.z, back: 0 }, c.q) },
  atk(w, c) { const t = w.ent(c.id); if (!t) return; for (const u of mine(w, c)) if (t.ally !== u.ally && UNITS[u.t].atk) give(w, u, { k: 'atk', id: t.id }, c.q) },
  ground(w, c) { if (!spot(w, c)) return; for (const u of mine(w, c)) if (UNITS[u.t].atk?.aoe && !UNITS[u.t].atk.melee) give(w, u, { k: 'ground', x: c.x, z: c.z, n: 0 }, c.q) },
  stop(w, c) { for (const u of mine(w, c)) { give(w, u, { k: 'stay' }); u.o = null; u.hold = 0; u.ax = u.x; u.az = u.z } },
  hold(w, c) { for (const u of mine(w, c)) { give(w, u, { k: 'stay' }); u.o = null; u.hold = 1; u.ax = u.x; u.az = u.z } },
  unhold(w, c) { for (const u of mine(w, c)) u.hold = 0 },
  // whatever a worker's right click means
  gather(w, c) { const n = w.s.nodes[c.id]; if (!n || n.amt <= 0) return; for (const u of mine(w, c)) if (UNITS[u.t].carry && UNITS[u.t].role === 'worker') give(w, u, { k: 'gather', id: n.id, t: 0 }, c.q) },
  haul(w, c) { const b = myBld(w, c); if (b?.t !== 'depot') return; for (const u of mine(w, c)) if (UNITS[u.t].role === 'hauler') give(w, u, { k: 'haul', id: b.id, fix: 1 }, c.q) },
  trade(w, c) { if (!w.s.towns[c.town]) return; for (const u of mine(w, c)) if (UNITS[u.t].role === 'trade') give(w, u, { k: 'trade', id: 0, town: c.town, fix: 1 }, c.q) },
  graze(w, c) { for (const u of mine(w, c)) if (UNITS[u.t].graze) give(w, u, { k: 'graze', c: 0, eat: 0, n: 0 }, c.q) },
  salv(w, c) { if (!w.s.wrecks.some((e) => e.id === c.id)) return; for (const u of mine(w, c)) if (UNITS[u.t].role === 'worker' || UNITS[u.t].builds > 1 || UNITS[u.t].salvage) give(w, u, { k: 'salv', id: c.id }, c.q) },
  repair(w, c) { const b = w.ent(c.id); if (!b?.b || b.ally !== w.s.teams[c.p].ally) return; for (const u of mine(w, c)) if (UNITS[u.t].builds) give(w, u, { k: 'build', id: b.id }, c.q) },
  span(w, c) { if (!w.s.bridges[c.id]) return; for (const u of mine(w, c)) if (UNITS[u.t].builds) give(w, u, { k: 'span', id: c.id }, c.q) },
  perch(w, c) { const b = myBld(w, c); if (b?.mod !== 'step') return; const free = w.s.blds.filter((e) => e.team === c.p && e.mod === 'step' && e.done && !e.on).sort((x, y) => len(x.x - b.x, x.z - b.z) - len(y.x - b.x, y.z - b.z) || x.id - y.id); for (const u of mine(w, c)) if (UNITS[u.t].mv === 'foot' && UNITS[u.t].r < 1.3 && UNITS[u.t].sp && free.length) give(w, u, { k: 'perch', id: free.shift().id }, c.q) },
  enter(w, c) { const a = myBld(w, c), b = w.ent(c.to); if (!a || !b || a === b || b.team !== c.p || !BUILDINGS[a.t].tunnel || !BUILDINGS[b.t].tunnel) return; for (const u of mine(w, c)) give(w, u, { k: 'enter', id: a.id, to: b.id }, c.q) },
  // one unit per click by default, so ten squads do not waste ten charges
  cast(w, c) {
    const U = mine(w, c), slot = c.slot | 0; let best = null, bd = 1e9
    for (const u of U) {
      const k = abilityOf(w, u, slot), A = ABILITIES[k]; if (!A || (c.k && k !== c.ab && c.ab) || waiting(u, slot) > 0) continue
      if (A.aim === 'none') { give(w, u, { k: 'cast', slot, x: u.x, z: u.z, was: 0 }, 0); continue }
      if (!spot(w, c)) return
      const d = len(u.x - c.x, u.z - c.z); if (d < bd) { bd = d; best = u }
    }
    if (best) { if (c.q) give(w, best, { k: 'cast', slot, x: c.x, z: c.z }, 1); else { const rest = best.o; give(w, best, { k: 'cast', slot, x: c.x, z: c.z }, 0); if (rest && rest.k !== 'cast' && UNITS[best.t].role !== 'army') best.q.push(rest) } }
  },
  // ---------------------------------------------------------------- building
  place(w, c) {
    const d = BUILDINGS[c.t], T = w.s.teams[c.p]; if (!d || d.wall || d.f !== T.f || !num(c.cx, 0, w.g.W) || !num(c.cz, 0, w.g.H)) return
    const cx = c.cx | 0, cz = c.cz | 0, rot = c.rot ? 1 : 0; if (d.mobile) return
    if (d.hq && T.f !== 'foundry' && T.f !== 'bloom') return
    if (d.req && !has(w, c.p, d.req)) return deny(w, c.p, `Needs a ${BUILDINGS[d.req].name}`)
    const hands = T.f === 'bloom' ? [] : builders(w, c, cx * CS, cz * CS); if (T.f !== 'bloom' && !hands.length) return deny(w, c.p, 'Nobody is free to build it')
    const ok = canPlace(w, c.p, c.t, cx, cz, rot); if (ok !== true) return deny(w, c.p, ok)
    const cost = priceOf(w, c.p, 'bld', c.t); if (!afford(T, cost)) return wish(w, T, c, cost)
    pay(w, c.p, cost); const b = setupBuilding(w, c.t, c.p, cx, cz, rot); if (d.trap) b.hid = 1
    for (const u of hands) give(w, u, { k: 'build', id: b.id }, c.q || u.o?.k === 'build'); w.emit('placed', { id: b.id, x: b.x, z: b.z, team: c.p })
  },
  wall(w, c) {
    const T = w.s.teams[c.p], d = BUILDINGS[c.t]; if (!d?.wall || d.f !== T.f || ![c.x0, c.z0, c.x1, c.z1].every((v) => num(v, 0, 400))) return
    const cost = priceOf(w, c.p, 'bld', c.t), hands = T.f === 'bloom' ? [] : builders(w, c, c.x0 * CS, c.z0 * CS); if (T.f !== 'bloom' && !hands.length) return deny(w, c.p, 'Nobody is free to build it')
    let n = 0, why = ''; const made = []
    for (const [x, z] of line(c.x0 | 0, c.z0 | 0, c.x1 | 0, c.z1 | 0)) { const ok = canPlace(w, c.p, c.t, x, z); if (ok !== true) { why = ok; continue } if (!afford(T, cost)) { why = short(T, cost); break } pay(w, c.p, cost); made.push(setupBuilding(w, c.t, c.p, x, z)); n++ }
    if (!n) return deny(w, c.p, why || 'Nothing to build')
    hands.forEach((u, i) => { const list = i % 2 ? [...made].reverse() : made; list.forEach((b, k) => { if (k < 12) give(w, u, { k: 'build', id: b.id }, k > 0 || c.q || u.o?.k === 'build') }) })
    w.emit('placed', { x: made[0].x, z: made[0].z, team: c.p })
  },
  module(w, c) {
    const T = w.s.teams[c.p], m = MODULES[c.mod]; if (!m || !Array.isArray(c.ids)) return; let done = 0
    for (const id of c.ids.slice(0, 60)) { const b = w.ent(id); if (!b?.b || b.team !== c.p || !b.done || b.mod === c.mod || b.modT || !BUILDINGS[b.t].mods?.includes(c.mod)) continue; if (c.mod === 'glaze' && w.s.wx.temp > -5) return deny(w, c.p, 'Too warm for ice'); if (!afford(T, m.cost)) { deny(w, c.p, short(T, m.cost)); break } pay(w, c.p, m.cost); if (b.mod === 'gate') { for (const i of b.cells) w.g.gate[i] = 0; w.g.dirty = true } if (b.on) { const u = w.ent(b.on); if (u) u.perch = 0; b.on = 0 } b.next = c.mod; b.modT = 30; done = 1 }
    return done
  },
  train(w, c) { const b = myBld(w, c); if (!b) return; if (BUILDINGS[b.t].sleds?.includes(c.t)) { const T = w.s.teams[c.p], cost = priceOf(w, c.p, 'bld', c.t); if (!afford(T, cost)) return wish(w, T, c, cost) } const n = clamp(c.n | 0, 1, 5); for (let i = 0; i < n; i++) if (!enqueue(w, b, c.t)) break; if (UNITS[c.t]) b.last = c.t },
  cancel(w, c) { const b = myBld(w, c); if (b) { if (!b.done && !b.pack) demolish(w, b); else cancel(w, b, c.i | 0) } },
  repeat(w, c) { const b = myBld(w, c); if (b) { b.rep = c.on ? 1 : 0; if (UNITS[c.t] && BUILDINGS[b.t].train?.includes(c.t)) b.last = c.t } },
  strain(w, c) { const b = myBld(w, c); if (!b || !(c.t === '' || BUILDINGS[b.t].hatch?.includes(c.t))) return; if (b.hatch > 0 && b.strain) { const p = priceOf(w, c.p, 'unit', b.strain), T = w.s.teams[c.p]; T.res[0] += p[0]; T.res[1] += p[1]; b.hatch = 0 } b.strain = c.t; b.hatchN = 0; b.limit = clamp(c.n | 0, 0, 40); recount(w) },
  rally(w, c) { if (!spot(w, c)) return; for (const id of (c.ids ?? []).slice(0, 40)) { const b = w.ent(id); if (b?.b && b.team === c.p) b.rally = { x: c.x, z: c.z, ...(w.s.nodes[c.node] ? { node: c.node } : {}) } } },
  sell(w, c) { for (const id of (c.ids ?? []).slice(0, 60)) { const b = w.ent(id); if (b?.b && b.team === c.p && !b.dead && !b.pack && !(BUILDINGS[b.t].hq && w.s.teams[c.p].alive < 2)) demolish(w, b) } recount(w) },
  pack(w, c) { for (const id of (c.ids ?? []).slice(0, 40)) { const b = w.ent(id); if (b?.b && b.team === c.p && !b.dead) startPack(w, b) } },
  deploy(w, c) { const u = w.ent(c.id); if (!u?.pack || u.team !== c.p || !num(c.cx, 0, w.g.W) || !num(c.cz, 0, w.g.H)) return; const ok = canPlace(w, c.p, u.pack.t, c.cx | 0, c.cz | 0, c.rot ? 1 : 0, u.id); if (ok !== true) return deny(w, c.p, ok); give(w, u, { k: 'deploy', cx: c.cx | 0, cz: c.cz | 0, rot: c.rot ? 1 : 0 }, c.q) },
  // ---------------------------------------------------------------- the side as a whole
  auto(w, c) { const T = w.s.teams[c.p]; if (c.key in T.auto) T.auto[c.key] = c.on ? 1 : 0 },
  want(w, c) { if (num(c.n, 0, 40)) w.s.teams[c.p].want = c.n | 0 },
  ratio(w, c) { if (num(c.v, 0, 1)) w.s.teams[c.p].ratio = c.v; for (const u of w.s.units) if (u.team === c.p && u.o?.k === 'gather' && !u.load && u.id % 2) u.o = null },
  learn(w, c) { learn(w, w.s.teams[c.p], c.i | 0) },
  pivot(w, c) { pivot(w, w.s.teams[c.p]) },
  ping(w, c) { if (spot(w, c)) w.emit('ping', { x: c.x, z: c.z, team: c.p }) },
  wish(w, c) { w.s.teams[c.p].wish = null }, // stop saving
  resign(w, c) { const T = w.s.teams[c.p]; T.quit = 1 },
  // online play: a computer player sits in for somebody who left, and hands back when they return
  bot(w, c) { const T = w.s.teams[c.p]; T.bot = clamp(c.lv | 0, 0, 4); T.ai = null; w.emit('stand', { team: c.p, on: T.bot }) },
}
export const COMMANDS = Object.keys(RUN)
function builders(w, c, x, z) {
  const U = mine(w, c).filter((u) => UNITS[u.t].builds && (w.s.teams[c.p].f !== 'drift' || UNITS[u.t].role !== 'hero')); if (U.length) return U.slice(0, 8)
  const all = w.s.units.filter((u) => u.team === c.p && !u.dead && !u.under && UNITS[u.t].builds && !UNITS[u.t].hero && u.o?.k !== 'build').sort((a, b) => len(a.x - x, a.z - z) - UNITS[a.t].builds * 14 - (len(b.x - x, b.z - z) - UNITS[b.t].builds * 14) || a.id - b.id)
  return all.slice(0, BUILDINGS[c.t].cost[0] > 100 ? 3 : 1)
}
export function run(w, c) {
  if (!c || typeof c !== 'object' || !w.s.teams[c.p] || !(Object.hasOwn(RUN, c.k) || (w.s.mode.k === 'plan' && Object.hasOwn(PLAN, c.k))) || (w.s.over && c.k !== 'ping') || (w.s.teams[c.p].out && c.k !== 'ping' && c.k !== 'bot')) return
  if (!w.s.teams[c.p].bot) w.s.teams[c.p].acts = (w.s.teams[c.p].acts ?? 0) + 1
  if (w.s.mode.k === 'plan' && PLAN[c.k]) PLAN[c.k](w, c); else RUN[c.k]?.(w, c)
}
