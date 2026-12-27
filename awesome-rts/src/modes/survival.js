// The Long Winter: one shared settlement, days to build and explore, nights to hold. The Rime come from the edges of
// the valley, more of them every night, and every fifth night they bring something large.
import { UNITS } from '../content/units.js'
import { BUILDINGS } from '../content/buildings.js'
import { recount } from '../sim/build.js'
import { plan } from '../sim/cells.js'
import { gain } from '../sim/econ.js'
import { CS } from '../sim/grid.js'
import { heroXp } from '../sim/heroes.js'
import { int, len, rand } from '../sim/num.js'
import { give, makeUnit } from '../sim/units.js'
import { fall } from './skirmish.js'

export const DAY = 165, NIGHT = 85, LAST = 20
export const HARD = { 1: { name: 'Mild', k: 0.8, desc: 'Fewer of them, and more time to learn.' }, 2: { name: 'Harsh', k: 1.55, desc: 'As the winter means it.' }, 3: { name: 'Merciless', k: 2.5, desc: 'For settlements that have seen a few winters.' } }
export const SIDES = ['north', 'east', 'south', 'west']
// what each kind costs the winter, and the first night it may send it
const KINDS = { shard: [40, 1], hound: [60, 2], hurler: [70, 3], burster: [75, 5], husk: [150, 6], warden: [330, 9] }
export const strength = (n, players, hard) => (110 + 90 * n + 48 * n * n) * HARD[hard].k * (0.4 + 0.6 * players)

export const survival = {
  start(w, o) {
    const s = w.s, M = s.mode, n = o.teams.filter((t) => t.f !== 'rime').length
    Object.assign(M, { k: 'survival', calm: 1, hard: HARD[M.hard] ? M.hard : 2, day: 1, dark: 0, left: DAY + 60, players: n, maxPop: [130, 100, 80, 70][n - 1] ?? 70, from: [], pools: [], best: 0, won: 0, hud: null })
    const R = s.teams.find((T) => T.f === 'rime'); R.bot = 1; R.tough = 1; M.rime = R.id
    omen(w)
  },
  tick(w) {
    const s = w.s, M = s.mode; if (s.tick % 20 !== 13) return
    recount(w); M.left--
    if (!M.dark && M.left === 45) w.emit('dusk', { from: M.from, boss: M.boss })
    if (M.left <= 0) { if (M.dark) dawn(w); else dusk(w) }
    if (M.dark) { while (M.pools.length && M.pools[0].at >= M.left) send(w, M.pools.shift()) } else thaw(w)
    if (s.tick % 100 === 13) press(w)
    if (M.cache) cache(w)
    const left = s.units.filter((u) => u.team === M.rime).length; M.hud = M.dark ? { icon: 'skull', a: `Night ${M.day}`, b: left ? `${left} out there, dawn in ${clock(M.left)}` : `dawn in ${clock(M.left)}` } : { icon: 'clear', a: `Day ${M.day}`, b: `night in ${clock(M.left)}, from the ${M.from.map((i) => SIDES[i]).join(' and ')}` }
    for (const T of s.teams) if (T.id !== M.rime && !T.out && (T.quit || !s.blds.some((b) => b.team === T.id && !b.dead && BUILDINGS[b.t].hq) && !s.units.some((u) => u.team === T.id && u.pack && BUILDINGS[u.pack.t].hq))) fall(w, T)
    if (s.teams.every((T) => T.id === M.rime || T.out)) { s.over = 1; s.winner = 1; w.emit('over', { winner: 1, why: 'winter' }) }
  },
}
const clock = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
// Decided at dawn, so there is a whole day to prepare for it.
function omen(w) {
  const s = w.s, M = s.mode, d = M.day, n = d >= 14 ? 3 : d >= 5 ? 2 : 1, l = [0, 1, 2, 3]; M.from = []; while (M.from.length < n) M.from.push(l.splice(int(s, l.length), 1)[0]); M.from.sort((a, b) => a - b)
  M.boss = d % 5 === 0 ? (d >= 20 ? 'both' : (d / 5) % 2 ? 'glacier' : 'widow') : ''
  // the weather keeps its own calendar: storms on some nights, ice on others, a thaw now and then by day
  const night = M.left; if (d % 7 === 6) plan(w, 'thaw', Math.max(20, night - 120), 80)
  if (d > 1) { const k = d % 5 === 0 || d % 3 === 2 ? 'blizzard' : d % 3 === 0 ? 'freeze' : ''; if (k) plan(w, k, k === 'freeze' ? night - 30 : night + 8, k === 'freeze' ? NIGHT + 25 : NIGHT - 30) }
}
function dusk(w) {
  const s = w.s, M = s.mode; M.dark = 1; M.left = NIGHT; w.emit('nightfall', { day: M.day, from: M.from, boss: M.boss })
  let B = strength(M.day, M.players, M.hard); const waves = [NIGHT - 2, NIGHT - 22, NIGHT - 42]
  s.teams[M.rime].tough = 1 + Math.max(0, M.day - 8) * 0.12
  M.pools = waves.map((at, i) => ({ at, list: [], i })); if (M.boss) { const l = M.boss === 'both' ? ['glacier', 'widow'] : [M.boss]; for (const b of l) M.pools[1].list.push(b); B *= 0.6 }
  const kinds = Object.keys(KINDS).filter((k) => KINDS[k][1] <= M.day); let guard = 200; B = Math.min(B, 17000)
  while (B > 30 && guard--) { const k = kinds[Math.min(int(s, kinds.length), int(s, kinds.length + 1))] ?? 'shard', c = KINDS[k][0]; if ((c > B * 0.6 || (c < 80 && B > 5000 && rand(s) < 0.6)) && k !== 'shard') { B -= 8; continue } B -= c; const r = rand(s); M.pools[r < 0.4 ? 0 : r < 0.72 ? 1 : 2].list.push(k) }
}
function gateOf(w, side) { // open ground near one edge, from where the settlement can be reached
  const g = w.g, Z = g.zones(0, 1), home = heart(w), z0 = Z[g.nearest(g.cell(home.x, home.z), 0, 1)], W = g.W, H = g.H
  for (let i = 0; i < 90; i++) { const a = 6 + int(w.s, 9), b = Math.floor((side % 2 ? H : W) * (0.18 + rand(w.s) * 0.64)), x = side === 3 ? a : side === 1 ? W - 1 - a : b, z = side === 0 ? a : side === 2 ? H - 1 - a : b, c = z * W + x; if (Z[c] === z0 && !g.occ[c]) return { x: x * CS, z: z * CS } }
  return null
}
function heart(w) { const M = w.s.mode, l = w.s.blds.filter((b) => b.team !== M.rime && !b.dead && BUILDINGS[b.t].hq); if (!l.length) { const u = w.s.units.find((e) => e.team !== M.rime); return u ?? { x: w.m.W, z: w.m.H } } return l[int(w.s, l.length)] }
function send(w, pool) {
  const M = w.s.mode; if (!pool.list.length) return; const gates = M.from.map((d) => gateOf(w, d)).filter(Boolean); if (!gates.length) return
  pool.list.forEach((k, i) => { const p = gates[i % gates.length], a = rand(w.s) * 6.28, r = 2 + Math.sqrt(i) * 2, d = w.dir(a), h = heart(w); const u = makeUnit(w, k, M.rime, p.x + d[0] * r, p.z + d[1] * r, {}); give(w, u, { k: 'amove', x: h.x, z: h.z }); u.home = 0 })
  for (const p of gates) w.emit('horde', { x: p.x, z: p.z, n: pool.list.length })
}
// Whoever ran out of orders goes for the nearest thing that stands or works.
function press(w) {
  const s = w.s, M = s.mode; for (const u of s.units) {
    if (u.team !== M.rime || (u.o && !(u.o.k === 'amove' && u.stuck > 20))) continue
    let best = null, bd = 1e9; for (const b of s.blds) if (b.team !== M.rime && !b.dead && !b.trap) { const d = len(b.x - u.x, b.z - u.z) + (BUILDINGS[b.t].wall ? 40 : 0); if (d < bd) { bd = d; best = b } }
    if (UNITS[u.t].hunts) for (const e of s.units) if (e.team !== M.rime && ['worker', 'hauler', 'herd', 'trade'].includes(UNITS[e.t].role)) { const d = len(e.x - u.x, e.z - u.z) - 30; if (d < bd) { bd = d; best = e } }
    if (best) give(w, u, { k: 'amove', x: best.x, z: best.z })
  }
}
// daylight wears them down, except the large ones
function thaw(w) { const s = w.s, M = s.mode; for (const u of s.units) if (u.team === M.rime && !UNITS[u.t].boss) { u.hp -= u.mhp * 0.035; if (u.hp <= 0) { u.dead = 1; w.emit('die', { id: u.id, t: u.t, b: 0, x: u.x, z: u.z, hd: u.hd, team: u.team, how: 'melt' }) } } }
function dawn(w) {
  const s = w.s, M = s.mode; M.dark = 0; M.left = DAY; M.best = M.day; M.day++
  for (const T of s.teams) if (T.id !== M.rime && !T.out) { gain(w, T.id, 90 + M.best * 14, 40 + M.best * 9); heroXp(w, T.id, 40 + M.best * 6) }
  w.emit('dawn', { day: M.day }); if (M.best === LAST && !M.won) { M.won = 1; w.emit('spring', {}) }
  omen(w); if (M.day % 2 === 0) drop(w)
}
// Every other day somebody else's lost sled turns up somewhere out in the valley. First come, first served.
function drop(w) {
  const s = w.s, g = w.g, M = s.mode, Z = g.zones(0, 0), h = heart(w), z0 = Z[g.nearest(g.cell(h.x, h.z), 0, 0)]
  for (let i = 0; i < 60; i++) { const x = 10 + int(s, g.W - 20), z = 10 + int(s, g.H - 20), c = z * g.W + x; if (Z[c] !== z0 || g.occ[c] || s.g.tree[c] || len(x * CS - h.x, z * CS - h.z) < 80) continue; M.cache = { x: x * CS, z: z * CS, a: 120 + M.day * 14, b: 70 + M.day * 9, till: s.tick + DAY * 20 }; w.emit('cache', { x: x * CS, z: z * CS, on: 1 }); return }
}
function cache(w) {
  const s = w.s, M = s.mode, C = M.cache; if (s.tick > C.till) { M.cache = null; w.emit('cache', { x: C.x, z: C.z, on: 0 }); return }
  const u = w.near(C.x, C.z, 5).find((e) => e.team !== M.rime); if (!u) return
  for (const T of s.teams) if (T.id !== M.rime && !T.out) { const k = T.id === u.team ? 1 : 0.5; gain(w, T.id, C.a * k, C.b * k) } heroXp(w, u.team, 60); w.emit('cache', { x: C.x, z: C.z, on: 2, team: u.team, a: C.a, b: C.b }); M.cache = null
}
