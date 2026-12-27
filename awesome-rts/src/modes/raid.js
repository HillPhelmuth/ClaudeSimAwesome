// Raids: three minutes against a base somebody else built, and the workshop where bases are built.
import { BUILDINGS } from '../content/buildings.js'
import { UNITS } from '../content/units.js'
import { canPlace, deny, line, recount, setupBuilding } from '../sim/build.js'
import { tickHeat } from '../sim/cells.js'
import { arrange } from '../sim/commands.js'
import { CS, LAND } from '../sim/grid.js'
import { len } from '../sim/num.js'
import { give, makeUnit } from '../sim/units.js'
import { BUDGET, LINE, PARTS, decodeBase, okForce, points, raw, total } from './basecode.js'

export const TIME = 180, LOOK = 45, HERO_LV = 6
// Living ground around a Heart or a Root Node, there from the first moment.
function soil(w, team, x, z, R) { const g = w.s.g; for (let k = -R; k <= R; k++) for (let i = -R; i <= R; i++) if (k * k + i * i <= R * R) { const cx = x + i, cz = z + k; if (cx < 1 || cz < 1 || cx >= w.g.W - 1 || cz >= w.g.H - 1) continue; const c = cz * w.g.W + cx; if (w.m.kind[c] === LAND) { g.grow[c] = 100; g.gteam[c] = team + 1; g.fed[c] = 1 } } }
const spreadAt = (w, b) => { const d = BUILDINGS[b.t]; if (d.grows) soil(w, b.team, Math.floor(b.x / CS), Math.floor(b.z / CS), Math.min(8, d.grows)) }
const RISE = { relay: 1, node: 1 }
// Puts a list of items up. Main building first, then whatever carries heat or growth further, then the rest.
function raiseBase(w, team, items) {
  let lost = 0; const s = w.s, put = (e) => {
    if (UNITS[e.t]) { const x = e.cx * CS + 1, z = e.cz * CS + 1, c = e.cz * w.g.W + e.cx, on = w.g.occ[c] ? w.ent(w.g.occ[c]) : null; if (e.cz >= LINE || w.m.kind[c] !== LAND || (on && on.mod !== 'step')) return false; const u = makeUnit(w, e.t, team, x, z, { hd: 0 }); u.ax = u.x; u.az = u.z; if (on && UNITS[e.t].mv === 'foot' && UNITS[e.t].r < 1.3) give(w, u, { k: 'perch', id: on.id }); return true }
    if (canPlace(w, team, e.t, e.cx, e.cz, e.rot) !== true) return false
    const b = setupBuilding(w, e.t, team, e.cx, e.cz, e.rot, true); if (b.trap) b.hid = 1; if (e.mod) { b.mod = e.mod; if (e.mod === 'gate') for (const i of b.cells) w.g.gate[i] = 1 } spreadAt(w, b); return true
  }
  const hq = items.filter((e) => BUILDINGS[e.t]?.hq), rise = items.filter((e) => RISE[e.t]), rest = items.filter((e) => !BUILDINGS[e.t]?.hq && !RISE[e.t] && !UNITS[e.t]), men = items.filter((e) => UNITS[e.t])
  for (const e of hq) { if (BUILDINGS[e.t].grows) soil(w, team, e.cx + 2, e.cz + 2, 8); if (!put(e)) throw new Error('This base has no room for its main building') } tickHeat(w)
  let todo = rise; for (let again = true; again && todo.length;) { const no = todo.filter((e) => !put(e)); again = no.length < todo.length; todo = no; if (again) tickHeat(w) } lost += todo.length
  for (const e of [...rest, ...men]) if (!put(e)) lost++
  s.mode.line = 0; recount(w); return lost
}
const worth = (w, team) => w.s.blds.reduce((n, b) => (b.team === team && !b.dead && !b.trap && !BUILDINGS[b.t].wall ? n + raw(BUILDINGS[b.t]) : n), 0)

// The garrison: whoever is free goes after the one that hurts the base, even from far off, then back to the old post.
function guard(w) {
  const s = w.s, M = s.mode, hurt = []; for (const e of [...s.blds, ...s.units]) if (e.team === 1 && !e.dead && e.foeT > 30) { const f = w.ent(e.foe); if (f && !f.dead && f.team === 0 && len(f.x - e.x, f.z - e.z) > 15) hurt.push(f) }
  for (const u of s.units) {
    const at = M.posts[u.id]; if (!at || u.dead || u.perch || u.foeT > 20 || u.tgt || (u.o && u.o.k !== 'amove') || !UNITS[u.t].atk) continue
    let best = null, bd = 48; for (const f of hurt) { const d = len(f.x - at[0], f.z - at[1]); if (d < bd) { bd = d; best = f } }
    if (best) { if (!u.o || len(u.o.x - best.x, u.o.z - best.z) > 8) give(w, u, { k: 'amove', x: best.x, z: best.z }) } else if (!u.o && len(u.x - at[0], u.z - at[1]) > 5) give(w, u, { k: 'amove', x: at[0], z: at[1] })
  }
}

export const raid = {
  start(w, o) {
    const s = w.s, M = s.mode, base = decodeBase(M.base), me = o.teams[0]; if (base.plot !== s.map || base.f !== o.teams[1]?.f) throw new Error('This raid does not fit its base'); if (!okForce(me.f, M.force)) throw new Error('This attack costs more than the rules allow')
    Object.assign(M, { calm: 1, maxPop: 300, line: LINE, name: base.name, left: TIME, look: LOOK, live: 0, stars: 0, pct: 0, hud: null }); s.wx.list = []
    s.g.seen.fill(3); for (const T of s.teams) for (const k in T.auto) T.auto[k] = 0
    const [A, D] = s.teams; A.res = [0, 0]; D.res = [0, 900]; M.lost = raiseBase(w, 1, base.items); M.all = worth(w, 1); for (const b of s.blds) if (!b.trap) b.known = 3
    M.posts = {}; for (const u of s.units) if (!u.o) M.posts[u.id] = [u.x, u.z]
    // the attackers, in a block at the south edge
    const U = []; for (const k in M.force) for (let i = 0; i < M.force[k]; i++) U.push(makeUnit(w, k, 0, A.x, A.z, { hd: 3.14159 }))
    if (A.hero) { A.hero.lv = HERO_LV; A.pts = 0; const u = makeUnit(w, A.hero.t, 0, A.x, A.z, { hd: 3.14159 }); A.hero.id = u.id; U.push(u) }
    const at = arrange(U, A.x, A.z, 3.14159, 44, 'line'); for (const u of U) { const p = at.get(u.id); u.x = Math.max(8, Math.min(w.m.W * CS - 8, A.x + p[0])); u.z = Math.min(w.m.H * CS - 7, A.z + p[1]); u.px = u.x; u.pz = u.z; u.ax = u.x; u.az = u.z }
  },
  tick(w) {
    const s = w.s, M = s.mode; if (s.tick % 20 !== 13) return; const [A] = s.teams, mine = s.units.filter((u) => u.team === 0 && !u.dead)
    if (!M.live) { M.look--; if (M.look <= 0 || s.units.some((u) => u.team === 0 && (u.o || u.foeT > 0))) M.live = 1 } else M.left--
    guard(w)
    const pct = M.all ? 100 * (1 - worth(w, 1) / M.all) : 100, hq = s.blds.some((b) => b.team === 1 && !b.dead && BUILDINGS[b.t].hq), stars = (pct >= 50 ? 1 : 0) + (hq ? 0 : 1) + (pct > 99.9 ? 1 : 0)
    if (stars > M.stars) w.emit('star', { n: stars }); M.stars = stars; M.pct = pct
    M.hud = { icon: 'star', a: `${stars} of 3`, b: M.live ? `${Math.floor(pct)} % destroyed, ${Math.floor(M.left / 60)}:${String(M.left % 60).padStart(2, '0')} left` : `have a look: the clock starts with your first order, or in ${M.look} s` }
    if (M.left > 0 && pct < 99.9 && mine.length && !A.quit) return
    s.over = 1; s.winner = stars ? 0 : 1; w.emit('over', { winner: s.winner, why: 'raid' })
  },
}

// ---------------------------------------------------------------- the workshop
export const planner = {
  start(w) { const s = w.s, M = s.mode; Object.assign(M, { calm: 1, maxPop: 999, line: LINE }); s.wx.list = []; s.g.seen.fill(3); for (const T of s.teams) for (const k in T.auto) T.auto[k] = 0; if (M.base) PLAN.load(w, { p: 0, code: M.base }); else fresh(w); count(w) },
  tick(w) { if (w.s.tick % 4 === 0) count(w) },
}
function fresh(w) { // the first level spot near the middle
  const T = w.s.teams[0], d = BUILDINGS[PARTS[T.f][0]], x0 = Math.floor(T.x / CS - d.w / 2), z0 = Math.floor(T.z / CS - d.h / 2); if (d.grows) soil(w, 0, x0 + 2, z0 + 2, 14)
  let at = [x0, z0], bd = 1e9; for (let k = -12; k <= 12; k++) for (let i = -12; i <= 12; i++) if (i * i + k * k < bd && canPlace(w, 0, d.id, x0 + i, z0 + k) === true) { bd = i * i + k * k; at = [x0 + i, z0 + k] }
  if (d.grows) { w.s.g.grow.fill(0); w.s.g.gteam.fill(0); w.s.g.fed.fill(0) } spreadAt(w, setupBuilding(w, d.id, 0, at[0], at[1], 0, true)); tickHeat(w)
}
export function itemsOf(w) { return [...w.s.blds.filter((b) => !b.dead && b.team === 0).map((b) => ({ t: b.t, mod: b.mod || '', rot: b.rot, cx: b.cx, cz: b.cz })), ...w.s.units.filter((u) => !u.dead && u.team === 0).map((u) => ({ t: u.t, mod: '', rot: 0, cx: Math.floor(u.x / CS), cz: Math.floor(u.z / CS) }))] }
function count(w) { const T = w.s.teams[0]; T.res = [BUDGET - total(itemsOf(w)), 900]; T.got = [0, 0]; w.s.mode.spent = BUDGET - T.res[0] }
function put(w, t, cx, cz, rot, quiet) {
  const T = w.s.teams[0], n = points(t); if (!PARTS[T.f].includes(t)) return false; const ok = canPlace(w, 0, t, cx, cz, rot); if (ok !== true) { if (!quiet) deny(w, 0, ok); return false } if (T.res[0] < n) { if (!quiet) deny(w, 0, 'Not enough points left'); return false }
  const b = setupBuilding(w, t, 0, cx, cz, rot, true); spreadAt(w, b); T.res[0] -= n; if (BUILDINGS[t].heat) tickHeat(w); return true
}
function clear(w, keep) { for (const b of w.s.blds) if (!keep || !keep(b)) { b.dead = 1; if (!b.trap) for (const c of b.cells) { w.g.occ[c] = 0; w.g.gate[c] = 0 } } for (const u of w.s.units) if (!keep || !keep(u)) u.dead = 1; w.g.dirty = true }
const int = (v, m) => Number.isInteger(v) && v >= 0 && v < m
export const PLAN = {
  place(w, c) { const d = BUILDINGS[c.t]; if (!d || d.wall || !int(c.cx, w.g.W) || !int(c.cz, w.g.H)) return; const rot = c.rot ? 1 : 0
    if (d.hq) { const old = w.s.blds.find((b) => b.t === c.t && !b.dead), was = old && [old.cx, old.cz, old.rot]; if (old) for (const i of old.cells) w.g.occ[i] = 0; const g = w.s.g, was2 = g.fed.slice(); if (w.s.teams[0].f === 'bloom') soil(w, 0, c.cx + 2, c.cz + 2, 8); const ok = canPlace(w, 0, c.t, c.cx, c.cz, rot); if (ok !== true) { deny(w, 0, ok); g.fed.set(was2); if (was) for (const i of old.cells) w.g.occ[i] = old.id; return } if (old) old.dead = 1; spreadAt(w, setupBuilding(w, c.t, 0, c.cx, c.cz, rot, true)); tickHeat(w); return }
    if (put(w, c.t, c.cx, c.cz, rot)) w.emit('placed', { x: c.cx * CS, z: c.cz * CS, team: 0 }) },
  wall(w, c) { if (!BUILDINGS[c.t]?.wall || ![c.x0, c.z0, c.x1, c.z1].every((v) => int(v, 200))) return; let n = 0; for (const [x, z] of line(c.x0, c.z0, c.x1, c.z1)) if (put(w, c.t, x, z, 0, n > 0)) n++; if (n) w.emit('placed', { x: c.x0 * CS, z: c.z0 * CS, team: 0 }) },
  module(w, c) { const T = w.s.teams[0], n = points(c.mod); if (!Array.isArray(c.ids)) return; for (const id of c.ids.slice(0, 60)) { const b = w.ent(id); if (!b?.b || !BUILDINGS[b.t].mods?.includes(c.mod)) continue; const off = b.mod === c.mod; if (!off && T.res[0] < n) return deny(w, 0, 'Not enough points left'); for (const i of b.cells) w.g.gate[i] = !off && c.mod === 'gate' ? 1 : 0; b.mod = off ? '' : c.mod; T.res[0] -= off ? -n : n; w.g.dirty = true; w.emit('module', { x: b.x, z: b.z, mod: b.mod, team: 0 }) } },
  station(w, c) { const T = w.s.teams[0], cx = Math.floor(c.x / CS), cz = Math.floor(c.z / CS); if (!UNITS[c.t] || !PARTS[T.f].includes(c.t) || !int(cx, w.g.W) || !int(cz, w.g.H)) return; const i = cz * w.g.W + cx, on = w.g.occ[i] ? w.ent(w.g.occ[i]) : null, foot = UNITS[c.t].mv === 'foot' && UNITS[c.t].r < 1.3
    if (cz >= LINE) return deny(w, 0, 'Too close to the attackers'); if (w.m.kind[i] !== LAND || (on && !(on.mod === 'step' && foot))) return deny(w, 0, 'No room there'); if (T.res[0] < points(c.t)) return deny(w, 0, 'Not enough points left')
    const u = makeUnit(w, c.t, 0, cx * CS + 1, cz * CS + 1, { hd: 0 }); u.ax = u.x; u.az = u.z; if (on) give(w, u, { k: 'perch', id: on.id }); T.res[0] -= points(c.t) },
  sell(w, c) { for (const id of (c.ids ?? []).slice(0, 220)) { const e = w.ent(id); if (!e || (e.b && BUILDINGS[e.t].hq)) continue; e.dead = 1; if (e.b && !e.trap) for (const i of e.cells) { w.g.occ[i] = 0; w.g.gate[i] = 0 } w.g.dirty = true } tickHeat(w) },
  clear(w) { clear(w, (e) => e.b && BUILDINGS[e.t].hq) },
  load(w, c) { let b; try { b = decodeBase(c.code) } catch { return } if (b.f !== w.s.teams[0].f || b.plot !== w.s.map) return; clear(w); w.s.mode.line = LINE; w.s.mode.lost = raiseBase(w, 0, b.items); w.s.mode.line = LINE; w.s.mode.name = b.name },
}
