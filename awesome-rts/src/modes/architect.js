// Draws up a base from a plan in words: which side, which plot, what kind of walls, how much to spend. Used for the
// built-in bases and for the one that changes every day. It builds in the same workshop as a person, under the same rules.
import { BUILDINGS } from '../content/buildings.js'
import { canPlace } from '../sim/build.js'
import { run } from '../sim/commands.js'
import { World } from '../sim/world.js'
import { int, rand } from '../sim/num.js'
import { BUDGET, LINE, PLOTS, SIDES3, decodeBase, encodeBase, points } from './basecode.js'
import { itemsOf } from './raid.js'

const KIT = {
  foundry: { hq: 'furnace', reach: 'relay', core: ['barracks', 'motorworks', 'arsenal', 'depot', 'bunkhouse', 'bunkhouse'], tower: 'guntower', big: 'howitzer', wall: 'steelwall', traps: ['mine', 'mine', 'oilline'], men: ['rifles', 'rifles', 'shield', 'flamer', 'mortar', 'halftrack'], step: 'rifles', beast: 'crawler' },
  drift: { hq: 'hearth', reach: '', core: ['lodge', 'pen', 'pole', 'fold', 'yurt', 'tradesled'], tower: 'watchsled', big: '', wall: 'snowwall', traps: ['pit', 'snare'], men: ['axe', 'axe', 'skier', 'bowsled', 'lancer', 'shaman'], step: '', beast: 'mammoth' },
  bloom: { hq: 'heart', reach: 'node', core: ['pod', 'pit2', 'gland', 'digester', 'pod', 'mouth'], tower: 'spire', big: '', wall: 'thornwall', traps: ['sporemine', 'grasproot'], men: ['nibblers', 'spitter', 'thornback', 'burrower', 'leech', 'sporecaster'], step: 'spitter', beast: 'elder' },
}
export const STYLES = ['ring', 'funnel', 'front', 'camp', 'maze', 'forts']
export function design({ f, plot, seed = 1, style = 'ring', towers = 4, walls = 9, traps = 8, core = 5, beasts = 0, spend = 1, name = '' }) {
  const K = KIT[f], w = new World({ map: plot, seed: 1, teams: [{ f, empty: 1, hero: null }], mode: { k: 'plan' } }), T = w.s.teams[0], R = { rng: (Math.imul(seed, 2654435761) >>> 0) || 1 }, floor = BUDGET * (1 - spend), H = w.s.blds[0], cx = H.cx + (H.w >> 1), cz = H.cz + (H.h >> 1)
  const rich = (t) => T.res[0] - points(t) >= floor, can = (t, x, z, rot = 0) => rich(t) && canPlace(w, 0, t, x, z, rot) === true
  // the closest free spot to where it was wanted
  const near = (t, x, z, far = 7) => { const d = BUILDINGS[t], rot = d.w === d.h ? 0 : int(R, 2); let best = null, bd = 1e9; for (let k = -far; k <= far; k++) for (let i = -far; i <= far; i++) { const a = Math.round(x) + i, b = Math.round(z) + k, q = i * i + k * k + rand(R) * 0.4; if (q < bd && b + 1 < LINE && can(t, a, b, rot)) { bd = q; best = [a, b] } } if (!best) return null; run(w, { p: 0, k: 'place', t, cx: best[0], cz: best[1], rot }); return best }
  const wall = (x0, z0, x1, z1) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0)) + 1; if (T.res[0] - points(K.wall) * n >= floor) run(w, { p: 0, k: 'wall', t: K.wall, x0, z0, x1, z1 }) }
  const mod = (m, x, z) => { const b = w.s.blds.find((e) => !e.dead && e.t === K.wall && e.cx === x && e.cz === z && !e.mod); if (b && BUILDINGS[K.wall].mods.includes(m) && rich(m)) { run(w, { p: 0, k: 'module', ids: [b.id], mod: m }); return b } return null }
  const post = (t, x, z) => { if (rich(t)) run(w, { p: 0, k: 'station', t, x: x * 2 + 1, z: z * 2 + 1 }) }
  if (K.reach) for (const [i, k] of f === 'bloom' ? [[-8, 5], [8, 5], [0, 9], [-6, -6], [7, -6]] : [[-9, 6], [9, 6], [0, -8]]) near(K.reach, cx + i, cz + k, 4)
  // guns first, then the houses that hide behind them
  for (let i = 0; i < towers; i++) { const a = towers > 1 ? i / (towers - 1) - 0.5 : 0; near(K.tower, cx + a * 21, cz + 9 - Math.abs(a) * 9 + (rand(R) - 0.5) * 3, 6) }
  if (K.big && towers > 2) near(K.big, cx + (rand(R) - 0.5) * 8, cz - 8, 6)
  for (let i = 0; i < core; i++) { const a = 3.4 + (i / Math.max(1, core - 1)) * 2.6, d = 8 + rand(R) * 3, s = w.dir(a); near(K.core[i % K.core.length], cx - s[0] * d * 1.1, cz + s[1] * -d * 0.35 - 3, 8) }
  const r = walls, steps = []
  if (style === 'ring') { wall(cx - r, cz + r, cx + r, cz + r); wall(cx - r, cz - r + 2, cx - r, cz + r - 1); wall(cx + r, cz - r + 2, cx + r, cz + r - 1); for (const i of [0, 1]) mod('gate', cx + i, cz + r); for (const i of [-6, -3, 4, 7]) steps.push([cx + i, cz + r]) }
  if (style === 'funnel') { wall(cx - r - 4, cz + r + 3, cx - 3, cz + r - 2); wall(cx + r + 4, cz + r + 3, cx + 4, cz + r - 2); wall(cx - r - 4, cz + r - 6, cx - r - 4, cz + r + 2); wall(cx + r + 4, cz + r - 6, cx + r + 4, cz + r + 2); for (const e of w.s.blds.filter((b) => b.t === K.wall)) if ((e.cx * 3 + e.cz) % 5 === 0) steps.push([e.cx, e.cz]) }
  if (style === 'front') { wall(cx - r - 6, cz + r, cx - 1, cz + r); wall(cx + 2, cz + r, cx + r + 6, cz + r); wall(cx - 3, cz + r + 3, cx + 4, cz + r + 3); for (const i of [-10, -7, -4, 5, 8, 11]) steps.push([cx + i, cz + r]) }
  if (style === 'maze') for (let k = 0; k < 3; k++) { const s = k % 2 ? 1 : -1, z = cz + r - 2 + k * 4; wall(cx - 12 + (s > 0 ? 7 : 0), z, cx + 12 - (s < 0 ? 7 : 0), z); steps.push([cx + s * 4, z]) }
  if (style === 'forts') for (const b of w.s.blds.filter((e) => e.t === K.tower)) { const x = b.cx - 2, z = b.cz - 2, s = b.w + 3; wall(x, z + s, x + s, z + s); wall(x, z + 1, x, z + s - 1); wall(x + s, z + 1, x + s, z + s - 1) }
  for (const [x, z] of steps) { const b = mod('step', x, z); if (b && K.step) post(K.step, x, z); mod('spikes', x + 1, z) }
  // traps where people will walk: in front of openings and on the way up
  for (let i = 0; i < traps; i++) near(K.traps[int(R, K.traps.length)], cx + (rand(R) - 0.5) * (style === 'funnel' ? 7 : 20), cz + r + 3 + rand(R) * 7, 3)
  for (let i = 0; i < beasts; i++) post(K.beast, cx + (i ? 6 : -5), cz + 6)
  // whatever is left stands guard
  for (let i = 0; i < 60; i++) { const t = K.men[int(R, K.men.length)]; if (rich(t)) post(t, Math.round(cx + (rand(R) - 0.5) * 18), Math.round(cz + 3 + rand(R) * (style === 'camp' ? 14 : 5))) }
  w.step(); return encodeBase({ f, plot, name, items: itemsOf(w) })
}
const WORDS = [['Grey', 'Last', 'Broken', 'Silent', 'High', 'Red', 'Hollow', 'Long', 'Iron', 'White'], ['Post', 'Gate', 'Camp', 'Hold', 'Watch', 'Crossing', 'Shelter', 'Yard', 'Den', 'Rest']]
// The same for everybody on the same day.
export function daily(day) {
  const R = { rng: (Math.imul(day + 17, 2654435761) >>> 0) || 1 }; rand(R)
  const o = { f: SIDES3[int(R, 3)], plot: PLOTS[int(R, 3)], seed: 1 + int(R, 1e6), style: STYLES[int(R, STYLES.length)], towers: 3 + int(R, 4), walls: 8 + int(R, 4), traps: 5 + int(R, 8), core: 4 + int(R, 3), beasts: int(R, 2), spend: 0.8 + rand(R) * 0.2, name: `${WORDS[0][int(R, 10)]} ${WORDS[1][int(R, 10)]}` }
  const code = design(o); return { code, ...decodeBase(code) }
}
