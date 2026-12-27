import { dist } from './vec.js'

// What comes next in a level, in the order its author wrote down. Drives the marker on the map and the test bot.
export function goalDone(w, g, reached) {
  const L = w.level, p = w.player
  if (/^(weapon|key|relic):/.test(g)) return !L.items.some((i) => i.kind === g && !i.gone) && !(g.startsWith('key:') && !p.keys.includes(g.slice(4)))
  const a = L.arenas.find((x) => x.id === g); if (a) return !!a.done
  const l = L.levers.find((x) => x.id === g); if (l) return !!l.on
  const d = L.byId[g]; if (d?.height) return d.open > 0.9
  if (g.startsWith('at:')) return reached.has(g) || (dist(p.pos, g.slice(3).split(',').map(Number)) < 3 && (reached.add(g), true))
  return false
}
const mid = (b) => [(b[0] + b[3]) / 2, b[1], (b[2] + b[5]) / 2]
export function goalAt(w, g) {
  const L = w.level
  if (g === 'exit') return mid(w.def.exitBox)
  const i = L.items.find((x) => x.kind === g && !x.gone); if (i) return i.pos
  const a = L.arenas.find((x) => x.id === g); if (a) return mid(a.box)
  const l = L.levers.find((x) => x.id === g); if (l) return l.pos
  const d = L.byId[g]; if (d?.box) return mid(d.box)
  return g.startsWith('at:') ? g.slice(3).split(',').map(Number) : null
}
// The first thing not done yet: { id, pos }.
export function nextGoal(w) { const r = (w.reached ??= new Set()), g = w.def.goals.find((x) => !goalDone(w, x, r)) ?? 'exit'; return { id: g, pos: goalAt(w, g) } }
