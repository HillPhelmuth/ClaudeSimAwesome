import { Rng } from './vec.js'

const COST = { grunt: 1, runner: 1, shield: 2, creeper: 1.6, sapper: 2.4, flyer: 1.6, hexer: 3, ogre: 7 }
const FROM = { grunt: 0, runner: 0, shield: 1, flyer: 1, creeper: 2, sapper: 3, hexer: 4, ogre: 5 }
// Endless waves: a growing budget spent on groups, always the same for the same seed and wave.
export function endlessWave(w, i) {
  const r = new Rng(w.seed * 7919 + i * 104729 + 13), def = w.map.def
  const walk = def.endless[w.map.plan[i % w.map.plan.length]]
  const budget = 12 + i * 5 + i * i * 0.35
  const out = [], n = 3 + Math.min(5, Math.floor(i / 2))
  for (let g = 0; g < n; g++) {
    const kinds = Object.keys(COST).filter((k) => FROM[k] <= i && (k !== 'creeper' || w.map.climb.length)), k = r.pick(kinds)
    const count = Math.max(1, Math.min(26, Math.floor(budget / n / COST[k])))
    const spawn = k === 'creeper' ? r.pick(w.map.climb).spawn : k === 'flyer' ? r.pick(w.map.air).spawn : r.pick(walk)
    out.push([k, count, spawn, g * 5 + r.range(0, 3), k === 'ogre' ? 5 : r.range(0.5, 1.2)])
  }
  if ((i + 1) % 6 === 0) out.push([def.boss, 1, def.bossSpawn ?? walk[0], 12, 1])
  return out
}
