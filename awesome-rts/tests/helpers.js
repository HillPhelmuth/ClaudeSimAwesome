import { makeUnit } from '../src/sim/units.js'
import { World } from '../src/sim/world.js'

export const yard = (o = {}) => new World({ map: o.map ?? 'fords', seed: o.seed ?? 1, mode: { k: 'yard', calm: 1, ...o.mode }, teams: o.teams ?? [{ f: o.a ?? 'foundry', ally: 0 }, { f: o.b ?? 'foundry', ally: 1 }] })
export const run = (w, secs, each) => { const n = Math.round(secs * 20); for (let i = 0; i < n; i++) w.step(each?.(i)) ; return w }
export const put = (w, t, team, x, z, o) => makeUnit(w, t, team, x, z, o)
export const rich = (w, n = 5000) => { for (const T of w.s.teams) T.res = [n, n]; return w }
export const count = (w, team, t) => w.s.units.filter((u) => u.team === team && (!t || u.t === t)).length
