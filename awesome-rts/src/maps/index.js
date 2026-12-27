import fords from './fords.js'
import { bridge, hearths, kettle } from './skirmish.js'
import { plotBend, plotHill, plotMarsh } from './raids.js'
import valley from './valley.js'

const MAKERS = { fords, kettle, bridge, hearths, valley, plotHill, plotBend, plotMarsh }
const made = new Map()
// Maps are drawn once, on first use, and never changed afterwards: a match keeps its own copy of whatever can change.
export function mapById(id) {
  if (!made.has(id)) { const f = MAKERS[id]; if (!f) throw new Error(`No map called ${id}`); made.set(id, f()) }
  return made.get(id)
}
export const ALL_MAPS = Object.keys(MAKERS), MAP_IDS = ['fords', 'kettle', 'bridge', 'hearths'], PLOTS = ['plotHill', 'plotBend', 'plotMarsh']
