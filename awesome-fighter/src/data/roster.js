// Everything the game knows about who can fight, compiled once and shared.
import { compile } from '../sim/moves.js'
import { SUB } from '../sim/state.js'
import { anims, system } from './common.js'
import mako from './fighters/mako.js'
import bruna from './fighters/bruna.js'
import wick from './fighters/wick.js'
import zuzu from './fighters/zuzu.js'
import sable from './fighters/sable.js'
import tock from './fighters/tock.js'
import raw from './boxes.gen.json' with { type: 'json' }

const wrap = (d) => ({ ...d, anims: { ...anims, ...d.anims }, moves: d.moves })
export const ROSTER = [mako, bruna, wick, zuzu, sable, tock].map(wrap)
export const byId = Object.fromEntries(ROSTER.map((d) => [d.id, d]))
export const IDS = ROSTER.map((d) => d.id)
export const COMP = Object.fromEntries(ROSTER.map((d) => [d.id, compile(d, system)]))
const px = (b) => b.map((v) => v * SUB)
export function unpack(r, comp) {
  const B = r.b.map(px), set = (l) => l.map((i) => B[i]); return { states: Object.fromEntries(Object.entries(r.s).map(([k, l]) => [k, set(l)])), moves: comp.list.map((m) => { const e = r.m[m.name]; if (!e) throw new Error(`No boxes for ${comp.id} ${m.name}. Run "npm run bake".`); const F = r.f; return { hurt: e.h.map((i) => (F._ ??= F.map(set))[i]), hit: e.a.map(([at, l]) => { const o = []; l.forEach((i, k) => { o[at - 1 + k] = [B[i]] }); return o }) } }) }
}
let cache = null
export const BOXES = () => (cache ??= Object.fromEntries(ROSTER.map((d) => [d.id, unpack({ ...raw[d.id] }, COMP[d.id])])))
export { system }
