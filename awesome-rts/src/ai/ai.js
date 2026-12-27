// Computer players. They think inside the rules, so a match with them replays exactly; they act only through the same
// commands as people, and they know only what their side sees or has seen. Levels differ in how often they think, how
// much they do each time and how sensibly they fight. Nobody gets extra resources.
import { ARMOUR, UNITS } from '../content/units.js'
import { BUILDINGS } from '../content/buildings.js'
import { UPGRADES } from '../content/factions.js'
import { afford, canPlace, has, priceOf } from '../sim/build.js'
import { bite, disc } from '../sim/cells.js'
import { valueOf } from '../sim/combat.js'
import { run } from '../sim/commands.js'
import { CS, HEAVY, MOVES } from '../sim/grid.js'
import { PIVOT } from '../sim/heroes.js'
import { cos, dirOf, int, len, rand, range, sin } from '../sim/num.js'
import { tryAbilities } from './cast.js'

// every: ticks between thoughts. acts: things done per thought. late: how much slower than the plan it builds.
// brave: how much stronger it wants to be before it attacks. first: no attack before this many seconds.
export const LEVELS = {
  1: { name: 'Easy', every: 80, acts: 1, late: 1.9, brave: 1.5, first: 420, wave: 5, workers: 11, desc: 'Slow and forgiving.' },
  2: { name: 'Normal', every: 44, acts: 2, late: 1.35, brave: 1.3, first: 270, wave: 6, workers: 15, raids: 1, back: 1, cast: 1, desc: 'Expands, raids and uses its commander.' },
  3: { name: 'Hard', every: 26, acts: 4, late: 1.05, brave: 1.15, first: 190, wave: 6, workers: 20, raids: 1, back: 1, cast: 2, cold: 1, counter: 1, desc: 'Counters your army and minds the weather.' },
  4: { name: 'Brutal', every: 14, acts: 8, late: 0.85, brave: 1.05, first: 150, wave: 5, workers: 24, raids: 2, back: 1, cast: 4, cold: 1, counter: 1, micro: 1, desc: 'Does all of that at once.' },
}
// how many of each kind an army should have, roughly, and from which second on
const ARMY = {
  foundry: { rifles: [5, 0], shield: [3, 0], flamer: [1.5, 150], mortar: [2, 200], halftrack: [2.4, 0], crawler: [2, 330], engineer: [0.35, 200] },
  drift: { skier: [2, 0], axe: [3.6, 0], lancer: [3, 100], bowsled: [3, 120], shaman: [0.6, 260], mammoth: [1.7, 330] },
  bloom: { nibblers: [4, 0], spitter: [4, 40], thornback: [2.6, 90], leech: [0.7, 160], burrower: [1.4, 200], sporecaster: [1.2, 260], rootwalker: [0.4, 300], elder: [1.6, 360] },
}
// what to build, how many, and from which second on. Housing, mines, folds and nodes are decided as the need comes up.
const PLAN = {
  foundry: [['barracks', 1, 8], ['barracks', 2, 150], ['motorworks', 1, 215], ['guntower', 1, 260], ['arsenal', 1, 300], ['barracks', 3, 420], ['guntower', 2, 400], ['motorworks', 2, 540], ['howitzer', 1, 620], ['guntower', 3, 660]],
  drift: [['lodge', 1, 5], ['tradesled', 1, 60], ['fold', 1, 110], ['lodge', 2, 170], ['watchsled', 1, 230], ['pole', 1, 270], ['pen', 1, 320], ['lodge', 3, 380], ['fold', 2, 400], ['watchsled', 2, 480], ['tradesled', 2, 540], ['pen', 2, 600]],
  bloom: [['pod', 1, 5], ['pod', 2, 100], ['digester', 1, 120], ['spire', 1, 230], ['pit2', 1, 210], ['gland', 1, 250], ['pod', 3, 280], ['pit2', 2, 430], ['spire', 2, 420], ['digester', 2, 400], ['pod', 4, 520], ['spire', 3, 640]],
}
const MOST = { engineer: 2, shaman: 3, leech: 3, rootwalker: 2 } // helpers, not fighters
const SOFT = { worker: 1, hauler: 1, herd: 1, trade: 1, spread: 1, sled: 1 }
const FIGHT = { army: 1, siege: 1, support: 1, hero: 1 }
const RINGS = []; for (let r = 0; r <= 24; r++) for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) if (Math.max(Math.abs(x), Math.abs(z)) === r && (r < 12 || (x + z) % 2 === 0)) RINGS.push([x, z])
RINGS.sort((a, b) => a[0] * a[0] + a[1] * a[1] - b[0] * b[0] - b[1] * b[1] || a[1] - b[1] || a[0] - b[0])

const power = (u) => valueOf(u) * (0.35 + 0.65 * (u.hp / u.mhp)) * (1 + (u.lv ?? 0) * 0.1)
const near = (l, x, z, r) => l.filter((e) => len(e.x - x, e.z - z) < r)
const sum = (l) => l.reduce((n, e) => n + power(e), 0)
const closest = (l, x, z, f) => { let best = null, bd = 1e9; for (const e of l) { const d = f ? f(e, len(e.x - x, e.z - z)) : len(e.x - x, e.z - z); if (d < bd) { bd = d; best = e } } return best }
const middle = (l) => { let x = 0, z = 0; for (const e of l) { x += e.x; z += e.z } return { x: x / l.length, z: z / l.length } }

export function tickAI(w) {
  for (const T of w.s.teams) if (T.bot && !T.out && T.f !== 'rime') {
    const L = LEVELS[T.bot] ?? LEVELS[2]
    if (!T.ai) { const E = w.s.teams.find((t) => t.ally !== T.ally) ?? T, branch = int(w.s, 3); T.ai = { at: w.s.tick + T.id * 3 + 5, mem: [], st: 'gather', goal: null, raid: [], raidAt: 0, back: 0, doc: [branch, (branch + 1 + int(w.s, 2)) % 3], foe: { x: E.x, z: E.z }, shift: 0, moved: 0, seenArm: {}, sent: 0, pivoted: 0 } }
    if (w.s.tick >= T.ai.at) { T.ai.at = w.s.tick + L.every; think(w, T, L) }
  }
}
function think(w, T, L) {
  const s = w.s, A = T.ai, C = { w, T, L, A, left: L.acts, mine: [], army: [], work: [], sleds: [], blds: [], by: {}, foes: [], known: [], save: null }
  C.do = (c) => { run(w, { ...c, p: T.id }); C.left-- }
  C.t = w.time / L.late
  for (const u of s.units) if (!u.dead) { if (u.team === T.id) { C.mine.push(u); if (u.pack) C.sleds.push(u); else if (FIGHT[UNITS[u.t].role]) C.army.push(u); else C.work.push(u) } else if (u.ally !== T.ally && w.sees(T.ally, u)) C.foes.push(u) }
  for (const b of s.blds) if (!b.dead) { if (b.team === T.id) { C.blds.push(b); C.by[b.t] = (C.by[b.t] ?? 0) + 1 } else if (b.ally !== T.ally && b.known & (1 << T.ally) && !b.trap) C.known.push(b) }
  const hq = C.blds.find((b) => BUILDINGS[b.t].hq) ?? C.sleds.find((u) => BUILDINGS[u.pack.t].hq) ?? C.blds[0]; C.home = hq ? { x: hq.x, z: hq.z } : { x: T.x, z: T.z }
  const D = len(A.foe.x - C.home.x, A.foe.z - C.home.z) || 1; C.dir = { x: (A.foe.x - C.home.x) / D, z: (A.foe.z - C.home.z) / D }; C.rally = safeRally(C)
  remember(C); if (T.id !== undefined && T.pts > 0 && T.hero) doctrine(C)
  const threat = danger(C)
  if (L.cast) tryAbilities(C, L.cast)
  if (T.f === 'drift') camp(C)
  economy(C, threat); build(C, threat); produce(C, threat)
  if (!command(C, threat)) idleArmy(C)
}

// ---------------------------------------------------------------- what do we know
function remember(C) {
  const { w, T, A } = C, t = w.s.tick, bit = 1 << T.ally, seen = new Set(C.foes.map((u) => u.id))
  A.mem = A.mem.filter((m) => !seen.has(m[0]) && t - m[4] < 1500 && !(w.s.g.vis[w.g.cell(m[1], m[2])] & bit))
  for (const u of C.foes) if (FIGHT[UNITS[u.t].role] && u.t !== 'decoy') { A.mem.push([u.id, u.x, u.z, power(u), t]); const a = UNITS[u.t].arm; A.seenArm[a] = (A.seenArm[a] ?? 0) * 0.995 + valueOf(u) * 0.01 }
  C.foePower = (x, z, r) => { let n = 0; for (const m of A.mem) if (len(m[1] - x, m[2] - z) < r) n += m[3]; for (const b of C.known) if (b.done && BUILDINGS[b.t].atk && len(b.x - x, b.z - z) < r) n += valueOf(b) * 1.3; return n }
}
function safeRally(C) { // in front of home, on our side, on ground everyone can stand on
  const { w, home, dir, T } = C, g = w.g; for (const d of [30, 24, 18, 12]) { const x = home.x + dir.x * d, z = home.z + dir.z * d, c = g.nearest(g.cell(x, z), 1, T.ally, 4); if (c >= 0 && w.m.kind[c] === 0) return { x: g.cx(c), z: g.cz(c) } } return home
}
function danger(C) {
  let worst = null; for (const u of C.foes) { if (u.t === 'decoy') continue; const b = closest(C.blds.filter((e) => !e.trap), u.x, u.z), d = b ? len(b.x - u.x, b.z - u.z) : 99, r = FIGHT[UNITS[u.t].role] ? 34 : 14; if (d > r) continue; if (!worst) worst = { x: 0, z: 0, n: 0, p: 0 }; worst.x += u.x; worst.z += u.z; worst.n++; worst.p += power(u) }
  if (worst) { worst.x /= worst.n; worst.z /= worst.n } return worst
}
function doctrine(C) {
  const { T, A, L, w } = C, order = [A.doc[0], A.doc[0], A.doc[1], A.doc[0], A.doc[1], A.doc[0], A.doc[1], A.doc[1], 0, 1, 2], n = T.doc.reduce((a, b) => a + b, 0)
  let i = order[n] ?? 0; if (T.doc[i] >= 4) i = T.doc.findIndex((v) => v < 4); if (i >= 0) C.do({ k: 'learn', i })
  // things go badly: try something else, once
  if (L.counter && !A.pivoted && n >= 4 && w.time > 480 && T.stat.gone > T.stat.value * 1.6 + 500 && T.res[0] > PIVOT.cost[0] * 2 && T.res[1] > PIVOT.cost[1]) { A.pivoted = 1; A.doc = [(A.doc[0] + 1) % 3, A.doc[0]]; C.do({ k: 'pivot' }) }
}

// ---------------------------------------------------------------- a place for a building
function placeFor(C, t, at, { gap = 1, max = 400, good } = {}) {
  const { w, T } = C, d = BUILDINGS[t], g = w.g, cx = Math.floor(at.x / CS - d.w / 2), cz = Math.floor(at.z / CS - d.h / 2)
  for (let k = 0; k < RINGS.length && k < max; k++) {
    const x = cx + RINGS[k][0], z = cz + RINGS[k][1]; if (x < 4 || z < 4 || x + d.w > g.W - 4 || z + d.h > g.H - 4) continue
    let ok = true; for (let b = -gap; b < d.h + gap && ok; b++) for (let a = -gap; a < d.w + gap && ok; a++) if (g.occ[(z + b) * g.W + x + a]) ok = false
    if (ok && (!good || good(x, z)) && canPlace(w, T.id, t, x, z) === true) return [x, z]
  }
  return null
}
const back = (C, k) => ({ x: C.home.x - C.dir.x * k, z: C.home.z - C.dir.z * k }), side = (C, k, f = 0) => ({ x: C.home.x + C.dir.z * k + C.dir.x * f, z: C.home.z - C.dir.x * k + C.dir.z * f })
function put(C, t, at, o) {
  const { w, T } = C, d = BUILDINGS[t], cost = priceOf(w, T.id, 'bld', t); if (d.req && !has(w, T.id, d.req)) return false
  if (!afford(T, cost)) { C.save ??= cost; return false }
  if (T.f === 'drift' && d.mobile) { const h = C.blds.find((b) => b.done && !b.pack && BUILDINGS[b.t].sleds?.includes(t) && b.q.length < 2); if (!h) return false; C.do({ k: 'train', id: h.id, t, n: 1 }); return true }
  const p = placeFor(C, t, at, o); if (!p) return false
  C.do({ k: 'place', t, cx: p[0], cz: p[1], rot: 0 }); return true
}
const coming = (C, t) => (C.by[t] ?? 0) + C.sleds.filter((u) => u.pack.t === t).length + C.blds.reduce((n, b) => n + b.q.filter((q) => q.t === t).length, 0)

// ---------------------------------------------------------------- the economy, three ways
function economy(C, threat) {
  const { w, T, L, A, by } = C, s = w.s
  if (T.f === 'foundry') {
    const want = Math.min(L.workers, 8 + Math.floor(C.t / 16)); if (T.want !== want) run(w, { p: T.id, k: 'want', n: want })
const spare = T.res[1] - T.res[0] * 0.5, ratio = T.res[1] < 60 ? 0.5 : spare > 500 ? 0.06 : spare > 180 ? 0.16 : 0.3; if (Math.abs(ratio - T.ratio) > 0.05 && s.tick - A.shift > 300) { A.shift = s.tick; run(w, { p: T.id, k: 'ratio', v: ratio }) }
    if (!C.left) return
    const depots = C.blds.filter((b) => b.t === 'depot' && b.done), trucks = C.work.filter((u) => u.t === 'truck').length + C.blds.reduce((n, b) => n + b.q.filter((q) => q.t === 'truck').length, 0)
    if (trucks < depots.length * (L.workers > 15 ? 2 : 1) && T.pop < T.cap) { const m = C.blds.find((b) => b.done && !b.weak && BUILDINGS[b.t].train?.includes('truck') && b.q.length < 2); if (m && afford(T, UNITS.truck.cost)) C.do({ k: 'train', id: m.id, t: 'truck', n: 1 }) }
    if (!threat && C.left) mines(C)
  } else if (T.f === 'drift') {
    const want = Math.min(Math.round(L.workers * 0.6), 5 + Math.floor(C.t / 28)); if (T.want !== want) run(w, { p: T.id, k: 'want', n: want })
    const cars = C.work.filter((u) => u.t === 'caravan').length + C.blds.reduce((n, b) => n + b.q.filter((q) => q.t === 'caravan').length, 0), most = Math.min(L.workers / 4, 1 + C.t / 100)
    const m = C.blds.find((b) => b.t === 'tradesled' && b.done && !b.q.length); const scared = Object.values(T.fear ?? {}).some((t) => s.tick - t < 1000); if (m && cars < (scared ? 2 : most) && T.pop < T.cap && afford(T, UNITS.caravan.cost)) C.do({ k: 'train', id: m.id, t: 'caravan', n: 1 })
    // the ground is bare: move the pasture that has least left
    if (C.left && T.bare && s.tick - T.bare < 300 && s.tick - A.moved > 1300) { const f = C.blds.filter((b) => b.t === 'fold' && b.done && !b.pack && !b.q.length).sort((a, b) => grassAt(w, a.x, a.z) - grassAt(w, b.x, b.z) || a.id - b.id)[0]; if (f && grassAt(w, f.x, f.z) < 700) { A.moved = s.tick; C.do({ k: 'pack', ids: [f.id] }) } else if (!f && coming(C, 'fold') < 3) put(C, 'fold') }
  } else {
    const nodes = by.node ?? 0, most = Math.min(L.workers * 1.15, 2 + C.t / 21), young = C.blds.filter((b) => b.t === 'node' && !b.done).length
    if (nodes < most && young < 1 + L.acts / 2 && !(threat && nodes > 4)) spread(C)
    for (const u of C.work) if (u.t === 'creeper' && !u.o && C.left > 0) { const n = by.node ?? 0; if (n < 3 && s.g.fed[w.g.cell(u.x, u.z)] === 0) C.do({ k: 'cast', ids: [u.id], slot: 0 }); else { const e = edge(C); if (e) C.do({ k: 'move', ids: [u.id], x: e.x, z: e.z }) } }
  }
  // room for more
  const room = { foundry: 'bunkhouse', drift: 'yurt' }[T.f]
  if (room && C.left && T.cap < (s.mode.maxPop ?? 110) && T.pop + 5 + T.cap * 0.08 > T.cap && C.blds.filter((b) => b.t === room && !b.done).length + (T.f === 'drift' ? C.sleds.filter((u) => u.pack.t === room).length + C.blds.reduce((n, b) => n + b.q.filter((q) => q.t === room).length, 0) : 0) < (T.cap > 40 ? 2 : 1)) put(C, room, back(C, 16), { good: (x, z) => !s.nodes.some((n) => n.amt > 0 && len(n.x / CS - x, n.z / CS - z) < 7) })
}
const grassAt = (w, x, z) => { let n = 0; const g = w.g; for (const [dx, dz] of disc(12)) if (!((dx + dz) & 1)) { const cx = Math.floor(x / CS) + dx, cz = Math.floor(z / CS) + dz; if (cx > 0 && cz > 0 && cx < g.W && cz < g.H) n += w.s.g.grass[cz * g.W + cx] } return n / 10 }
// The next deposit worth reaching: carry the heat there with relays, then put a depot beside it.
function mines(C) {
  const { w, T, L, A } = C, s = w.s, drops = C.blds.filter((b) => BUILDINGS[b.t].drop), served = s.nodes.filter((n) => n.amt > 0 && drops.some((d) => len(d.x - n.x, d.z - n.z) < 32)), left = (k) => served.filter((n) => n.k === k).reduce((a, n) => a + n.amt, 0)
  const lean = left('iron') < 4500 ? 'iron' : left('coal') < 1500 ? 'coal' : null, most = Math.floor(C.t / 170); if (!lean && drops.filter((d) => d.t === 'depot').length >= Math.min(most, L.acts + 1)) return
  if (C.blds.some((b) => (b.t === 'relay' || b.t === 'depot') && !b.done)) return
  // how far the warm ground is from each deposit, and which deposit is worth it
  const g = w.g, bit = 1 << T.id, warm = []; for (let z = 4; z < g.H - 5; z++) for (let x = 4 + (z & 1); x < g.W - 5; x += 2) if (s.g.pow[z * g.W + x] & bit) warm.push([x, z])
  const cold = (e) => { let d = 1e9; for (const [x, z] of warm) d = Math.min(d, len(x * CS - e.x, z * CS - e.z)); return d }; A.skip ??= {}
  const n = closest(s.nodes.filter((e) => e.amt > 300 && !served.includes(e) && !(A.skip[e.id] > s.tick) && (!lean || e.k === lean) && !C.known.some((b) => len(b.x - e.x, b.z - e.z) < 34)), C.home.x, C.home.z, (e, D) => cold(e) + D * 0.4 - (e.k === 'iron' ? 12 : 0)); if (!n) return
  // nobody has been there yet: send someone to look before anything is built
  if (!(s.g.seen[w.g.cell(n.x, n.z)] & (1 << T.ally))) { if (s.tick > (A.look ?? 0)) { A.look = s.tick + 500; const u = closest([...C.army.filter((e) => !UNITS[e.t].hero && !e.foeT), ...C.work.filter((e) => e.t === 'stoker')], n.x, n.z, (e, D) => D + (FIGHT[UNITS[e.t].role] ? 0 : 40)); if (u) { A.eye = u.id; C.do({ k: 'move', ids: [u.id], x: n.x, z: n.z }) } } return }
  const p = placeFor(C, 'depot', n, { max: 260 }); if (p && len(p[0] * CS - n.x, p[1] * CS - n.z) < 24) { if (afford(T, BUILDINGS.depot.cost)) C.do({ k: 'place', t: 'depot', cx: p[0], cz: p[1], rot: 0 }); else C.save ??= BUILDINGS.depot.cost; return }
  if (!afford(T, BUILDINGS.relay.cost)) { C.save ??= BUILDINGS.relay.cost; return }
  const tx = n.x / CS, tz = n.z / CS, had = C.blds.filter((b) => b.t === 'relay' || b.t === 'furnace').reduce((d, b) => Math.min(d, len(b.x / CS - tx, b.z / CS - tz)), 1e9); let best = null, bd = had - (had > 16 ? 6 : 2)
  for (const [x, z] of warm) { const d = len(x - tx, z - tz); if (d < bd && d > 3 && canPlace(w, T.id, 'relay', x, z) === true) { bd = d; best = [x, z] } }
  if (best) C.do({ k: 'place', t: 'relay', cx: best[0], cz: best[1], rot: 0 }); else A.skip[n.id] = s.tick + 2400
}
// Bloom: the spot at the edge that would cover most new ground.
function spread(C) {
  const { w, T } = C, g = w.g, G = w.s.g, src = C.blds.filter((b) => BUILDINGS[b.t].grows && b.done), cost = priceOf(w, T.id, 'bld', 'node'); if (!src.length) return; if (!afford(T, cost)) { C.save ??= cost; return }
  let best = null, bv = 40
  for (let i = 0; i < 26; i++) {
    const b = src[int(w.s, src.length)], [dx, dz] = dirOf(range(w.s, 0, 6.283)), r = BUILDINGS[b.t].grows + int(w.s, 4) - 1, x = Math.floor(b.x / CS + dx * r), z = Math.floor(b.z / CS + dz * r); if (x < 5 || z < 5 || x > g.W - 6 || z > g.H - 6) continue
    let v = 0; for (const [a, c] of disc(9)) { if ((a + c) & 1) continue; const q = (z + c) * g.W + x + a; if (w.m.kind[q] === 0 && G.gteam[q] !== T.id + 1) v += 2 } v -= len(x * CS - C.home.x, z * CS - C.home.z) * 0.45; if (C.known.some((e) => len(e.x - x * CS, e.z - z * CS) < 40)) v -= 90
    if (v > bv && canPlace(w, T.id, 'node', x, z) === true) { bv = v; best = [x, z] }
  }
  if (best) C.do({ k: 'place', t: 'node', cx: best[0], cz: best[1], rot: 0 })
}
function edge(C) { const { w, T } = C, g = w.g, G = w.s.g; for (let i = 0; i < 14; i++) { const [dx, dz] = dirOf(range(w.s, 0, 6.283)), r = 24 + int(w.s, 60), x = C.home.x + dx * r, z = C.home.z + dz * r; if (!g.inside(x, z)) continue; const c = g.cell(x, z); if (w.m.kind[c] !== 0 || G.gteam[c] === T.id + 1) continue; for (const [a, b] of disc(3)) if (G.gteam[c + b * g.W + a] === T.id + 1) return { x, z } } return null }
// Drift: decide where a finished sled sets up.
function camp(C) {
  const { w, T } = C, s = w.s
  for (const u of C.sleds) {
    if (u.o || !C.left) continue
    const t = u.pack.t; let at = side(C, (u.id % 2 ? 1 : -1) * 18, 4), o = {}
    if (t === 'fold') { let bv = 0; for (let i = 0; i < 40; i++) { const [dx, dz] = dirOf(range(s, 0, 6.283)), r = 24 + rand(s) * 85, x = C.home.x + dx * r, z = C.home.z + dz * r; if (!w.g.inside(x, z) || w.m.kind[w.g.cell(x, z)] !== 0) continue; const v = grassAt(w, x, z) - r * 4 - (len(x - C.A.foe.x, z - C.A.foe.z) < 100 ? 500 : 0) - (C.blds.some((b) => b.t === 'fold' && len(b.x - x, b.z - z) < 40) ? 900 : 0) - C.foePower(x, z, 50); if (v > bv) { bv = v; at = { x, z } } } o = { gap: 1 } }
    else if (t === 'yurt') at = back(C, 18); else if (t === 'watchsled') at = { x: C.home.x + C.dir.x * 20, z: C.home.z + C.dir.z * 20 }; else if (t === 'bonfire') at = C.rally; else if (t === 'hearth') at = { x: T.x, z: T.z }
    // the best pasture may lie in the dark; walk there first and look again
    let p = placeFor(C, t, at, o); if (!p && t === 'fold' && len(at.x - u.x, at.z - u.z) > 12) { C.do({ k: 'move', ids: [u.id], x: at.x, z: at.z }); continue } p ??= placeFor(C, t, C.home, { gap: 1 }) ?? placeFor(C, t, u, { gap: 0 })
    if (p) C.do({ k: 'deploy', id: u.id, cx: p[0], cz: p[1], rot: 0 })
  }
}

// ---------------------------------------------------------------- buildings, upgrades, soldiers
function build(C, threat) {
  const { w, T, L } = C
  for (const [t, n, at] of PLAN[T.f]) {
    if (!C.left) return; if (C.t < at || coming(C, t) >= n) continue
    const d = BUILDINGS[t]; if (threat && threat.p > 500 && !d.atk && (C.by[t] ?? 0) > 0) continue
    if (d.req && !has(w, T.id, d.req)) continue
    const front = d.atk ? 26 : d.train || d.hatch ? 14 : 0, k = ((n * 7 + t.length) % 3) - 1
    if (put(C, t, d.digests ? digestAt(C) : front ? side(C, k * 14, front) : side(C, k * 16 || 14, -10))) return
    if (C.save) break
  }
  // money to burn: more places to train
  if (C.left && T.res[0] > 700 && C.t > 300 && !C.save) { const t = { foundry: rand(w.s) < 0.5 ? 'barracks' : 'motorworks', drift: 'lodge', bloom: 'pod' }[T.f]; if (coming(C, t) < 5) put(C, t, side(C, rand(w.s) < 0.5 ? 20 : -20, 8)) }
  // repairs need no orders. Upgrades:
  const lab = C.blds.find((b) => b.done && !b.weak && !b.q.length && BUILDINGS[b.t].research); if (lab && C.left && !(threat && threat.p > 400)) { const u = BUILDINGS[lab.t].research.filter((k) => !T.up.includes(k)).sort((a, b) => rankUp(C, b) - rankUp(C, a) || (a < b ? -1 : 1))[0]; if (u) { const c = UPGRADES[u].cost; if (T.res[0] > c[0] * 1.5 && T.res[1] >= c[1]) C.do({ k: 'train', id: lab.id, t: u, n: 1 }) } }
  void L
}
const rankUp = (C, k) => ({ ap: 5, plating: 4, engines: 2, insul: 2, optics: 1, edges: 5, hides: 4, waxed: 3, firepots: 3, furs: 1, caustic: 5, chitin: 4, legs: 3, antifreeze: 3, spores: 1 }[k] ?? 0)
function digestAt(C) { const { w } = C, g = w.g; let best = C.home, bv = 0; for (let i = 0; i < 12; i++) { const b = C.blds[int(w.s, C.blds.length)]; let v = 0; for (const [a, c] of disc(9)) if (w.s.g.tree[Math.floor(b.z / CS + c) * g.W + Math.floor(b.x / CS + a)]) v++; if (v > bv) { bv = v; best = { x: b.x, z: b.z } } } return best }
function wants(C, list) { // the most needed unit out of a list
  const { T, A, L, w } = C, plan = ARMY[T.f], have = {}; for (const u of C.army) have[u.t] = (have[u.t] ?? 0) + 1; for (const b of C.blds) for (const q of b.q) have[q.t] = (have[q.t] ?? 0) + 1
  const all = Object.values(A.seenArm).reduce((a, b) => a + b, 0)
  return list.filter((t) => plan[t] && C.t >= plan[t][1] && !(MOST[t] <= (have[t] ?? 0)) && !(MOST[t] && C.army.length < 5)).map((t) => {
    const d = UNITS[t]; let k = plan[t][0]
    if (L.counter && all > 5 && d.atk) { let m = 0; for (const a in A.seenArm) m += ((ARMOUR[d.atk.kind][a] ?? 1) * A.seenArm[a]) / all; k *= 0.35 + m * 0.65 }
    if (T.f === 'foundry' && t === 'flamer' && C.known.some((b) => BUILDINGS[b.t].f === 'bloom')) k *= 2.4
    if (w.s.wx.k === 'thaw' && T.f === 'bloom') k *= 1.1
    return [t, k / ((have[t] ?? 0) * Math.max(1, d.pop * 0.6) + 0.6)]
  }).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map((e) => e[0])
}
function produce(C, threat) {
  const { w, T, L } = C, keep = C.save && !threat ? C.save : [0, 0]
  for (const b of C.blds) {
    if (!b.done || b.weak || b.pack || !C.left) continue; const d = BUILDINGS[b.t]
    if (d.hatch) {
      if (d.hq) { const n = C.work.filter((u) => u.t === 'creeper').length, s = n < 2 && T.cover < 1500 ? 'creeper' : ''; if (b.strain !== s) C.do({ k: 'strain', id: b.id, t: s, n: 0 }); continue }
      // a pod changes strain now and then; when saving for something it stops
      if (keep[0] > T.res[0] * 1.6 && C.army.length > 5) { if (b.strain && b.hatch <= 0) C.do({ k: 'strain', id: b.id, t: '', n: 0 }); continue }
      if (b.strain && b.hatchN < 2 && !(b.hatch <= 0 && T.res[1] < UNITS[b.strain].cost[1])) continue
      const best = wants(C, d.hatch).find((t) => T.res[1] >= priceOf(w, T.id, 'unit', t)[1] * 0.7); if (best && (best !== b.strain || b.hatchN > 6)) C.do({ k: 'strain', id: b.id, t: best, n: 0 }); continue
    }
    if (!d.train || b.q.length >= (L.acts > 3 ? 2 : 1)) continue
    const list = wants(C, d.train); let pick = null
    for (const t of list) { const c = priceOf(w, T.id, 'unit', t); if (T.pop + UNITS[t].pop > T.cap) continue; if (T.res[0] >= c[0] + keep[0] * 0.8 && T.res[1] >= c[1] + keep[1] * 0.8) { pick = t; break } if (!threat && T.res[0] > c[0] * 0.55 && T.res[1] > c[1] * 0.55 && list.length > 1 && rand(w.s) < 0.7) break }
    if (pick) C.do({ k: 'train', id: b.id, t: pick, n: 1 })
  }
}

// ---------------------------------------------------------------- the army
function command(C, threat) {
  const { w, T, L, A } = C, s = w.s, t = s.tick, X = s.wx; let army = C.army.filter((u) => !A.raid.includes(u.id) && !(u.id === A.eye && u.o?.k === 'move') && !u.under && UNITS[u.t].sp > 0 && u.life < 0); if (!army.length) return false
  // people fresh from home wait until a few of them can walk together
  const out = army.filter((u) => len(u.x - C.home.x, u.z - C.home.z) > 58), fresh = out.length && out.length < army.length ? army.filter((u) => !out.includes(u)) : []
  if (L.back && !threat && fresh.length && sum(fresh) < Math.min(420, sum(out) * 0.6)) { army = out; const w8 = fresh.filter((u) => len(u.x - C.rally.x, u.z - C.rally.z) > 14 && u.o?.k !== 'cast'); if (w8.length) C.do({ k: 'amove', ids: w8.map((u) => u.id), x: C.rally.x, z: C.rally.z }) }
  const P = sum(army), c = middle(army), night = s.mode.night, send = (k, at, list = army, o = {}) => { const ids = list.filter((u) => !(u.o?.k === 'cast')).map((u) => u.id); if (ids.length) C.do({ k, ids, x: at.x, z: at.z, ...o }) }
  const go = (st, at, k = 'amove') => { const same = A.st === st && A.goal && len(A.goal.x - at.x, A.goal.z - at.z) < 9; if (!same || t - A.sent > 200) { A.st = st; A.goal = { x: at.x, z: at.z }; A.sent = t; send(k, at, same ? army.filter((u) => !u.o || len(u.x - at.x, u.z - at.z) > 24) : army) } return true }
  C.left = Math.max(C.left, 1)
  if (L.micro) micro(C, army)
  // somebody is at the door
  if (threat && (threat.p > 60 || L.acts > 1)) { if (threat.p < P * 1.7 || len(c.x - C.home.x, c.z - C.home.z) < 60) return go('defend', threat) }
  if (s.mode.k === 'survival') { const N = C.home, d = s.mode.from?.length && s.mode.left < 40 | s.mode.dark ? s.mode.from[0] : -1; return go('gather', d < 0 ? C.rally : { x: N.x + [0, 1, 0, -1][d] * 34, z: N.z + [-1, 0, 1, 0][d] * 34 }) }
  // is this fight going well?
  const foes = near(C.foes, c.x, c.z, 34).filter((u) => u.t !== 'decoy'), here = sum(near(army, c.x, c.z, 32)), there = sum(foes) + near(C.known, c.x, c.z, 26).reduce((n, b) => n + (b.done && BUILDINGS[b.t].atk ? valueOf(b) * 1.2 : 0), 0)
  if (A.back > t) return go('back', C.rally, 'move')
  if (L.back && foes.length && there > here * 1.5 && len(c.x - C.home.x, c.z - C.home.z) > 55) { A.back = t + 260; return go('back', C.rally, 'move') }
  if (foes.length && there > here * 0.15) return true
  // frozen soldiers lose fights: wait by the fire
  const warm = army.reduce((n, u) => n + u.warm, 0) / army.length, soon = X.list[0] && (X.list[0].k === 'blizzard' || X.list[0].k === 'freeze') && X.list[0].at - w.time < 15
  if (L.cold && T.f !== 'drift' && !T.mod.storm && ((bite(w) > 0.5 && warm < 52) || (A.st === 'warm' && warm < 88 && bite(w) > 0.2) || (soon && A.st === 'gather'))) { const v = closest(s.vents.filter((e) => e.own === T.ally || len(e.x - c.x, e.z - c.z) < 30), c.x, c.z, (e, D) => D + C.foePower(e.x, e.z, 30) * 0.1), h = closest(C.blds.filter((b) => BUILDINGS[b.t].heat && b.done), c.x, c.z), at = v && h ? (len(v.x - c.x, v.z - c.z) < len(h.x - c.x, h.z - c.z) ? v : h) : v ?? h; if (at) return go('warm', { x: at.x + C.dir.x * 5, z: at.z + C.dir.z * 5 }, 'amove') }
  if (L.raids && C.t > 240) raid(C)
  // only go where most of the army can walk; if a fallen bridge is all that is in the way, mend it
  const cls = army.filter((u) => MOVES[UNITS[u.t].mv] === HEAVY).length * 3 > army.length ? HEAVY : 0, Z = w.g.zones(cls, T.ally), from = Z[w.g.nearest(w.g.cell(army[0].x, army[0].z), cls, T.ally)], can = (x, z) => { const i = w.g.nearest(w.g.cell(x, z), cls, T.ally, 4); return i >= 0 && Z[i] === from }
  const hole = !can(A.foe.x, A.foe.z) && s.bridges.find((b) => b.hp <= 0 && !C.foePower(b.x, b.z, 45)); if (hole) { const hands = C.mine.filter((u) => UNITS[u.t].builds && !UNITS[u.t].hero && u.o?.k !== 'build'); if (!hands.some((u) => u.o?.k === 'span')) { hands.sort((a, b) => len(a.x - hole.x, a.z - hole.z) - len(b.x - hole.x, b.z - hole.z) || a.id - b.id); if (hands.length) C.do({ k: 'span', ids: hands.slice(0, 2).map((u) => u.id), id: hole.id }) } }
  // where next: a vent that is not ours, or their buildings
  const strong = army.length >= L.wave * (0.75 + Math.min(1.6, C.t / 420)) || T.pop > T.cap * 0.85 && T.cap > 70 || (night && P > 900)
  if (w.time < 55 * L.late || army.length < 2) return go('gather', C.rally)
  const vents = s.vents.map((v) => { const need = C.foePower(v.x, v.z, 40); if ((v.own === T.ally && !need) || !can(v.x, v.z)) return null; if (need * L.brave > P) return null; const D = len(v.x - c.x, v.z - c.z), H = len(v.x - C.home.x, v.z - C.home.z), F = len(v.x - A.foe.x, v.z - A.foe.z); return { x: v.x, z: v.z, v: (v.own >= 0 && v.own !== T.ally ? 130 : 100) - D * 0.35 - H * 0.2 + Math.min(F, 120) * 0.12 - need * 0.02 } }).filter(Boolean).sort((a, b) => b.v - a.v)
  const held = s.vents.filter((v) => v.own === T.ally).length, most = Math.ceil(s.vents.length * (L.acts > 1 ? 0.62 : 0.34))
  const known = A.mem.reduce((n, m) => n + m[3], 0), bold = strong && w.time > L.first && can(A.foe.x, A.foe.z) && (P > known * 1.6 * L.brave && P > 1400 || T.pop > 95)
  if (vents.length && !bold && held < most && !(strong && held > s.vents.length / 2 && w.time > L.first)) return go('vent', vents[0])
  if (w.time > L.first && strong) {
    const b = closest(C.known.filter((e) => !BUILDINGS[e.t].wall), c.x, c.z, (e, D) => D - (BUILDINGS[e.t].hq ? (P > known * 2 ? 150 : 15) : BUILDINGS[e.t].train || BUILDINGS[e.t].hatch ? 10 : 0) + C.foePower(e.x, e.z, 26) * 0.05), at = b ?? A.foe, need = C.foePower(at.x, at.z, 48)
    if (P > need * L.brave && can(at.x, at.z)) {
      // go together: wait for the slow ones on the way
      const wide = army.reduce((m, u) => Math.max(m, len(u.x - c.x, u.z - c.z)), 0); if (L.back && wide > 42 && A.st !== 'attack') return go('group', C.rally)
      if (!b && len(c.x - at.x, c.z - at.z) < 16) A.foe = nextGuess(C)
      return go('attack', { x: at.x, z: at.z })
    }
  }
  if (vents.length && P > 300) return go('vent', vents[0])
  // otherwise stand by the vent that matters most
  const v = closest(s.vents.filter((e) => e.own === T.ally), A.foe.x, A.foe.z); if (v && P > 260 && L.acts > 1) return go('hold', { x: v.x + C.dir.x * 3, z: v.z + C.dir.z * 3 })
  return go('gather', C.rally)
}
function nextGuess(C) { const { w, T } = C, E = w.s.teams.filter((t) => t.ally !== T.ally && !t.out), l = [...E.map((t) => ({ x: t.x, z: t.z })), ...w.s.nodes.map((n) => ({ x: n.x, z: n.z }))]; const p = l[int(w.s, l.length)]; return { x: p.x, z: p.z } }
function idleArmy(C) { void C }
// A few fast ones go after whatever feeds the enemy.
function raid(C) {
  const { w, T, L, A } = C, s = w.s, U = A.raid.map((id) => w.ent(id)).filter((u) => u && !u.dead)
  if (U.length < 2) { A.raid = []; if (s.tick < A.raidAt) return; const fast = C.army.filter((u) => UNITS[u.t].sp >= 5.5 && !UNITS[u.t].hero && u.hp > u.mhp * 0.6 && !UNITS[u.t].heavy).sort((a, b) => UNITS[b.t].sp - UNITS[a.t].sp || a.id - b.id); if (fast.length < 6 || C.army.length < 9) return; A.raid = fast.slice(0, L.raids > 1 ? 5 : 3).map((u) => u.id); A.raidAt = s.tick + 1500; return }
  const c = middle(U), prey = closest(C.foes.filter((u) => SOFT[UNITS[u.t].role] && C.foePower(u.x, u.z, 22) < sum(U) * 0.8), c.x, c.z), foe = C.foePower(c.x, c.z, 26)
  if (foe > sum(U) * 1.1 || U.some((u) => u.hp < u.mhp * 0.3)) { C.do({ k: 'move', ids: A.raid, x: C.rally.x, z: C.rally.z }); A.raid = []; A.raidAt = s.tick + 1400; return }
  if (prey && len(prey.x - c.x, prey.z - c.z) < 60) { if (U.some((u) => u.o?.k !== 'atk')) C.do({ k: 'atk', ids: A.raid, id: prey.id }); return }
  if (U.every((u) => !u.o)) { const E = w.s.teams.find((t) => t.ally !== T.ally && !t.out); if (!E) return; const spots = [...s.nodes.filter((n) => n.amt > 0 && len(n.x - E.x, n.z - E.z) < 130 && len(n.x - E.x, n.z - E.z) > 40), ...s.towns, ...C.known.filter((b) => ['depot', 'relay', 'node', 'fold', 'digester'].includes(b.t))]; if (!spots.length) return; const p = spots[int(s, spots.length)]; if (C.foePower(p.x, p.z, 30) < sum(U)) C.do({ k: 'amove', ids: A.raid, x: p.x, z: p.z }) }
}
// Step out from under shells, and take the badly hurt out of the line.
function micro(C, army) {
  const { w, T } = C, ally = T.ally
  for (const p of w.s.shots) { if (p.k !== 'arc' || w.s.teams[p.team].ally === ally || p.N - p.n < 12) continue; const hit = army.filter((u) => len(u.x - p.tx, u.z - p.tz) < p.aoe + 0.5 && u.o?.k !== 'cast').slice(0, 6); if (!hit.length || C.left < 1) continue; const a = (p.id ?? p.n) % 6; C.do({ k: 'move', ids: hit.map((u) => u.id), x: p.tx + sin(a) * (p.aoe + 4), z: p.tz + cos(a) * (p.aoe + 4) }); C.A.sent = 0 }
  const weak = army.filter((u) => u.hp < u.mhp * 0.27 && u.foeT > 0 && !UNITS[u.t].heavy && u.o?.k !== 'move').slice(0, 3); if (weak.length && army.length > 5 && C.left > 0) C.do({ k: 'move', ids: weak.map((u) => u.id), x: C.rally.x, z: C.rally.z })
}
