// Everything that happens to the ground: weather, heat, ice, fire, smoke, snow, growth and sight.
import { BUILDINGS } from '../content/buildings.js'
import { UNITS } from '../content/units.js'
import { WEATHER } from '../content/weather.js'
import { CARRY, CLIFF, CS, DEEP, DIRS, HEAVY, LAND, VOID, look } from './grid.js'
import { clamp, dirOf, int, pick, rand, range, TAU } from './num.js'

const [DX, DZ] = DIRS

// ---------------------------------------------------------------- weather
export function startWeather(w) {
  const a = range(w.s, 0, TAU), [x, z] = dirOf(a)
  w.s.wx = { k: 'clear', temp: -6, t0: 0, wx: x, wz: z, list: [], last: 'clear' }
  if (!w.s.mode.calm) while (w.s.wx.list.length < 3) forecast(w)
}
const ODDS = { normal: { blizzard: 3, freeze: 3, thaw: 2, snow: 1 }, cold: { blizzard: 4, freeze: 4, thaw: 1, snow: 1 }, wet: { blizzard: 2, freeze: 3, thaw: 3, snow: 1 } }
function forecast(w) {
  const X = w.s.wx, prev = X.list.at(-1), from = prev ? prev.at + prev.dur : 70, last = prev?.k ?? 'clear', bag = []
  for (const [k, n] of Object.entries(ODDS[w.m.climate] ?? ODDS.normal)) for (let i = 0; i < n + (last === 'freeze' && k === 'thaw' ? 3 : 0); i++) if (k !== last) bag.push(k)
  const k = pick(w.s, bag), [x, z] = dirOf(range(w.s, 0, TAU))
  X.list.push({ k, at: from + range(w.s, 65, 115), dur: { blizzard: 50, freeze: 80, thaw: 65, snow: 45 }[k] + int(w.s, 16), wx: x, wz: z })
}
// Modes can write their own weather: k starts in `wait` seconds and lasts `dur`.
export function plan(w, k, wait, dur) { const [x, z] = dirOf(range(w.s, 0, TAU)); w.s.wx.list.push({ k, at: w.time + wait, dur, wx: x, wz: z }); w.s.wx.list.sort((a, b) => a.at - b.at || (a.k < b.k ? -1 : 1)) }
export const sky = (w) => WEATHER[w.s.wx.k]
function tickWeather(w) {
  const X = w.s.wx, t = w.time, e = X.list[0]
  if (e && t >= e.at && X.k !== e.k) { X.k = e.k; X.wx = e.wx; X.wz = e.wz; w.emit('weather', { to: e.k }) }
  if (e && t >= e.at + e.dur) { X.list.shift(); X.k = 'clear'; w.emit('weather', { to: 'clear', was: e.k }); if (!w.s.mode.calm) while (X.list.length < 3) forecast(w) }
  const to = WEATHER[X.k].temp; X.temp += clamp(to - X.temp, -1.6, 1.6)
}
// How hard the cold bites, 0 to about 1.3.
export const bite = (w) => { const X = w.s.wx; return clamp((-X.temp - 9) / 26, 0, 1) * (X.k === 'blizzard' ? 1.9 : 1) }

// ---------------------------------------------------------------- heat
const discs = new Map()
export function disc(r) { r = Math.round(r); if (!discs.has(r)) { const l = []; for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) if (x * x + z * z <= r * r + 0.5) l.push([x, z]); discs.set(r, l) } return discs.get(r) }
function stamp(g, a, x, z, metres, bit) {
  const W = g.W, H = g.H, cx = Math.floor(x / CS), cz = Math.floor(z / CS)
  for (const [dx, dz] of disc(metres / CS)) { const i = cx + dx, k = cz + dz; if (i >= 0 && k >= 0 && i < W && k < H) a[k * W + i] |= bit }
}
export const heatOf = (w, b) => (BUILDINGS[b.t].heat ?? (b.mod === 'pipe' ? 6 : 0)) * (1 + w.mod(b.team, 'heat')) * (w.s.teams[b.team].f === 'foundry' && w.s.teams[b.team].cold ? 0.5 : 1)
export function tickHeat(w) {
  const s = w.s, g = w.g, { heat, pow, fire } = s.g; heat.fill(0); pow.fill(0)
  for (const T of s.teams) {
    const mine = s.blds.filter((b) => b.team === T.id && !b.dead && b.done && heatOf(w, b) > 0)
    if (T.f !== 'foundry') { for (const b of mine) stamp(g, heat, b.x, b.z, heatOf(w, b), 1); continue }
    // the Foundry's heat runs from the furnace through relays; a relay out of reach of a live one is cold
    const live = mine.filter((b) => BUILDINGS[b.t].fuel), rest = mine.filter((b) => !BUILDINGS[b.t].fuel)
    for (let h = 0; h < live.length; h++) {
      const a = live[h], R = heatOf(w, a), ring = BUILDINGS[a.t].fuel || BUILDINGS[a.t].chain
      stamp(g, heat, a.x, a.z, R, 1); if (ring) stamp(g, pow, a.x, a.z, R, 1 << T.id)
      if (ring) for (let i = 0; i < rest.length; i++) { const b = rest[i], dx = b.x - a.x, dz = b.z - a.z; if (BUILDINGS[b.t].chain && dx * dx + dz * dz <= R * R) { live.push(b); rest.splice(i--, 1) } }
    }
    for (const b of rest) if (!BUILDINGS[b.t].chain && (BUILDINGS[b.t].warms || pow[g.cell(b.x, b.z)] & (1 << T.id))) stamp(g, heat, b.x, b.z, heatOf(w, b), 1)
  }
  for (const u of s.units) { const d = UNITS[u.t]; if (d.heat && !u.dead && !u.under && (u.fuel < 0 || u.fuel > 0)) stamp(g, heat, u.x, u.z, d.heat, 1) }
  for (const v of s.vents) stamp(g, heat, v.x, v.z, 9, 1)
  for (const t of s.towns) stamp(g, heat, t.x, t.z, 9, 1)
  const W = g.W; for (let i = W; i < g.N - W; i++) if (fire[i]) { heat[i] |= 1; heat[i - 1] |= 1; heat[i + 1] |= 1; heat[i - W] |= 1; heat[i + W] |= 1 }
}

// ---------------------------------------------------------------- fire and smoke
export function ignite(w, i, k = 70) {
  const s = w.s.g; if (w.m.kind[i] !== LAND || s.fire[i] || w.s.wx.k === 'thaw' && !s.tree[i]) return false
  if (!s.tree[i] && !(s.grow[i] > 30) && !w.g.occ[i]) k = Math.min(k, 26)
  s.fire[i] = Math.max(1, Math.round(k)); return true
}
export function igniteAt(w, x, z, r, p = 1) { let n = 0; const g = w.g, cx = Math.floor(x / CS), cz = Math.floor(z / CS); for (const [dx, dz] of disc(r / CS)) { const i = cx + dx, k = cz + dz; if (i > 0 && k > 0 && i < g.W && k < g.H && (p >= 1 || rand(w.s) < p) && ignite(w, k * g.W + i)) n++ } return n }
function tickFire(w) {
  const { g, s } = w, { fire, tree, burnt, grow, smoke, snow } = s.g, W = g.W, X = s.wx, wind = WEATHER[X.k].wind, damp = X.k === 'blizzard' ? 0.35 : X.k === 'thaw' ? 0.6 : 1
  for (let i = W + 1; i < g.N - W - 1; i++) {
    const f = fire[i]; if (!f) continue
    const fuel = tree[i] > 0 || grow[i] > 20
    if (tree[i]) { tree[i] = Math.max(0, tree[i] - 7); if (!tree[i]) { burnt[i] = 255; g.dirty = true } }
    if (grow[i]) grow[i] = Math.max(0, grow[i] - 24)
    if (burnt[i] < 200) burnt[i] = Math.min(255, burnt[i] + 30)
    snow[i] = 0
    fire[i] = fuel ? Math.min(100, f + 4) : Math.max(0, f - 9)
    const sx = Math.round(X.wx * wind * 2), sz = Math.round(X.wz * wind * 2), j = i + sz * W + sx
    smoke[i] = Math.min(255, smoke[i] + 30); if (j >= 0 && j < g.N) smoke[j] = Math.min(255, smoke[j] + 34)
    if (!fuel || f < 40) continue
    for (let d = 0; d < 8; d++) {
      const n = i + DZ[d] * W + DX[d]; if (fire[n] || (!tree[n] && grow[n] <= 30)) continue
      const l = d & 1 ? 0.7071 : 1, p = (tree[n] ? 0.06 : 0.045) * damp * (1 + 1.9 * wind * (DX[d] * X.wx + DZ[d] * X.wz) * l) * (1 - snow[n] * 0.003)
      if (p > 0 && rand(s) < p) ignite(w, n, 45)
    }
  }
}
function tickSmoke(w) { const a = w.s.g.smoke; for (let i = 0; i < a.length; i++) if (a[i]) a[i] = Math.floor(a[i] * 0.86) }

// ---------------------------------------------------------------- ice, snow, grass
export function crack(w, x, z, r, amount) {
  const g = w.g, { ice } = w.s.g, cx = Math.floor(x / CS), cz = Math.floor(z / CS); let hit = 0
  for (const [dx, dz] of disc(r / CS)) {
    const i = cx + dx, k = cz + dz; if (i < 0 || k < 0 || i >= g.W || k >= g.H) continue
    const c = k * g.W + i; if (w.m.kind[c] !== DEEP || ice[c] <= 0) continue
    const was = ice[c]; ice[c] = Math.max(0, was - amount); if (crossed(was, ice[c])) g.dirty = true; if (was >= CARRY[0] && ice[c] < CARRY[0]) hit++
  }
  if (hit) w.emit('icebreak', { x, z, r, n: hit }); return hit
}
const crossed = (a, b) => (a >= CARRY[0]) !== (b >= CARRY[0]) || (a >= CARRY[HEAVY]) !== (b >= CARRY[HEAVY]) || (a >= 40) !== (b >= 40)
function tickIce(w) {
  const g = w.g, { ice, heat } = w.s.g, T = w.s.wx.temp; g.wets ??= Int32Array.from([...w.m.kind.keys()].filter((i) => w.m.kind[i] === DEEP || w.m.kind[i] === 3))
  for (const i of g.wets) {
    const to = heat[i] ? 0 : clamp((-T - 13) * 5 * g.iceK[i], 0, 100), was = ice[i], up = 2.7 * g.iceK[i], down = heat[i] ? 14 : T > 0 ? 7 : 2.4
    if (was === to) continue
    ice[i] = was < to ? Math.min(to, was + up) : Math.max(to, was - down)
    if (crossed(was, ice[i])) g.dirty = true
  }
}
function tickSnow(w) {
  const { snow, heat, grass, rubble, tree, burnt } = w.s.g, X = w.s.wx, d = WEATHER[X.k].snow, slow = w.s.tick % 100 === 17, mg = w.m.grass
  for (let i = 0; i < snow.length; i++) {
    if (heat[i]) { if (snow[i]) snow[i] = Math.max(0, snow[i] - 7) } else if (d > 0) snow[i] = Math.min(100, snow[i] + d); else if (d < 0 && snow[i]) snow[i] = Math.max(0, snow[i] + d)
    if (mg[i] && grass[i] < mg[i] && !tree[i] && (d < 0 || slow)) grass[i]++
    if (rubble[i]) { rubble[i] = Math.max(0, rubble[i] - (d < 0 ? 4 : 1)); if (!rubble[i]) w.g.dirty = true }
    if (burnt[i] && slow) burnt[i]--
  }
}

// ---------------------------------------------------------------- growth
// Growth creeps outwards from Hearts, Nodes and Rootwalkers. Whatever loses its way back to a Heart withers.
export const coldGrow = (w, team, c) => (w.s.wx.temp < -15 && !w.s.g.heat[c] && !w.mod(team, 'sap') ? 0.35 : w.s.wx.temp > 0 ? 1.7 : 1)
function tickGrowth(w, T) {
  const s = w.s, g = w.g, { grow, gteam, fed, ice, fire, tree } = s.g, W = g.W, id = T.id + 1, kind = w.m.kind, q = []
  const can = (i) => (kind[i] === LAND || kind[i] === 3 || (kind[i] === DEEP && (ice[i] >= 40 || (gteam[i] === id && grow[i] > 0)))) && !fire[i]
  for (let i = 0; i < g.N; i++) if (gteam[i] === id) fed[i] = 0
  for (const b of s.blds) if (b.team === T.id && !b.dead && BUILDINGS[b.t].hq && b.done) for (const c of b.cells) { if (!fed[c]) { gteam[c] = id; grow[c] = 100; fed[c] = 1; q.push(c) } }
  let h = 0; const flow = () => { for (; h < q.length; h++) { const i = q[h]; for (let d = 0; d < 8; d++) { const j = i + DZ[d] * W + DX[d]; if (gteam[j] === id && !fed[j] && grow[j] >= 20) { fed[j] = 1; q.push(j) } } } }
  flow()
  // a Root Node drinks from growth up to four cells away, which is also how far past the edge it may be planted
  const nodes = s.blds.filter((b) => b.team === T.id && !b.dead && b.done && BUILDINGS[b.t].near)
  for (let more = true; more;) { more = false; for (const b of nodes) { const c = b.cells[0]; if (fed[c] || fire[c]) continue; const cx = c % W, cz = (c - cx) / W; let ok = false; for (const [dx, dz] of disc(4)) if (fed[(cz + dz) * W + cx + dx] && gteam[(cz + dz) * W + cx + dx] === id) { ok = true; break } if (ok) { gteam[c] = id; grow[c] = Math.max(grow[c], 60); fed[c] = 1; q.push(c); flow(); more = true } } }
  const rate = 9 * (1 + w.mod(T.id, 'spread'))
  const src = []; for (const b of s.blds) { const d = BUILDINGS[b.t]; if (b.team === T.id && !b.dead && d.grows && b.done && fed[b.cells[0]]) src.push([b.x, b.z, d.grows]) }
  for (const u of s.units) { const d = UNITS[u.t]; if (d.spread && u.team === T.id && !u.dead && !u.under) { const c = g.cell(u.x, u.z); if (fed[c] || grow[c] >= 20) src.push([u.x, u.z, d.spread]) ; else if (gteam[c] !== id && can(c) && !g.occ[c]) for (let d2 = 0; d2 < 8; d2++) { const j = c + DZ[d2] * W + DX[d2]; if (gteam[j] === id && grow[j] >= 20) { src.push([u.x, u.z, d.spread]); break } } } }
  for (const [x, z, R] of src) {
    const cx = Math.floor(x / CS), cz = Math.floor(z / CS)
    for (const [dx, dz] of disc(R)) {
      const i = cx + dx, k = cz + dz; if (i < 1 || k < 1 || i >= W - 1 || k >= g.H - 1) continue
      const c = k * W + i; if (!can(c) || (grow[c] >= 100 && gteam[c] === id)) continue
      if (gteam[c] !== id) { if (grow[c] > 0) { grow[c] = Math.max(0, grow[c] - 12); continue } let ok = false; for (let d = 0; d < 8 && !ok; d++) { const j = c + DZ[d] * W + DX[d]; ok = gteam[j] === id && grow[j] >= 45 && fed[j] > 0 } if (!ok) continue; gteam[c] = id }
      grow[c] = Math.min(100, grow[c] + Math.max(1, Math.round(rate * coldGrow(w, T.id, c) * (tree[c] ? 0.7 : 1))))
      fed[c] = 1
    }
  }
  let n = 0
  for (let i = 0; i < g.N; i++) { if (gteam[i] !== id) continue; if (!grow[i]) { gteam[i] = 0; fed[i] = 0; continue } if (!fed[i]) grow[i] = Math.max(0, grow[i] - 5); else if (kind[i] === DEEP && ice[i] < 40) { if (s.tick % 80 < 20) grow[i]-- } else if (kind[i] === LAND) n++ }
  T.cover = n
}

// ---------------------------------------------------------------- sight
export function sight(w, ally) {
  const s = w.s, g = w.g, { vis, seen } = s.g, bit = 1 << ally, keep = 255 ^ bit, k = WEATHER[s.wx.k].sight * (s.mode.dark ? 0.8 : 1)
  for (let i = 0; i < vis.length; i++) vis[i] &= keep
  for (const u of s.units) { if (u.ally !== ally || u.dead || u.under) continue; const d = UNITS[u.t]; look(g, vis, seen, bit, g.cell(u.x, u.z), Math.max(4, d.sight * (d.detect ? Math.max(k, 0.75) : k) + (u.perch ? 2 : 0)), u.perch ? 1 : 0) }
  for (const b of s.blds) if (b.ally === ally && !b.dead) { const d = BUILDINGS[b.t]; look(g, vis, seen, bit, g.cell(b.x, b.z), b.done ? Math.max(3, d.sight * k) : 4, d.high ? 1 : 0) }
  for (const v of s.vents) if (v.own === ally) look(g, vis, seen, bit, g.cell(v.x, v.z), 7)
  for (const z of s.zones) if (z.k === 'flare' && z.ally === ally) for (const [dx, dz] of disc(z.r / CS)) { const i = Math.floor(z.x / CS) + dx, q = Math.floor(z.z / CS) + dz; if (i >= 0 && q >= 0 && i < g.W && q < g.H) { vis[q * g.W + i] |= bit; seen[q * g.W + i] |= bit } }
  for (const b of s.blds) if (b.ally !== ally && !(b.known & bit) && w.sees(ally, b)) b.known |= bit
}

export function tickCells(w) {
  const t = w.s.tick, m10 = t % 10, m20 = t % 20
  if (m20 === 1) tickWeather(w)
  if (m10 === 0) tickHeat(w)
  if (m10 === 3) tickFire(w)
  if (m10 === 6) tickSmoke(w)
  if (m20 === 7) tickIce(w)
  if (m20 === 17) tickSnow(w)
  if (m20 === 12) for (const T of w.s.teams) if (T.f === 'bloom') tickGrowth(w, T)
  if (t % 5 === 1) sight(w, 0)
  if (t % 5 === 3) sight(w, 1)
  if (m10 === 9 && w.g.dirty) { w.g.ver++; w.g.dirty = false }
}
export { CLIFF, VOID }
