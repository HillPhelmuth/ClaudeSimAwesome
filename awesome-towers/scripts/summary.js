// Win-rate table: node scripts/summary.js <map> <seeds> [class] [idle] [easy|normal|hard]. Run one per map in parallel.
import { mapById } from '../src/maps/index.js'
import { play } from './bot.js'
const [id, n, ...rest] = process.argv.slice(2), idle = rest.includes('idle'), difficulty = rest.find((x) => ['easy', 'normal', 'hard'].includes(x)) ?? 'normal'
const only = rest.find((x) => ['ranger', 'warden', 'alchemist', 'storm'].includes(x))
for (const cls of only ? [only] : idle ? ['ranger'] : ['ranger', 'warden', 'alchemist', 'storm']) {
  const r = []
  for (let s = 1; s <= Number(n); s++) { const { w } = play({ map: mapById(id), cls, seed: s, active: !idle, difficulty }); r.push(w.stalled ? 'S' + w.wave + '(' + w.stalled[0] + ')' : w.phase === 'won' ? 'W' + Math.round(w.core.hp) : 'L' + (w.wave + 1)) }
  console.log(`${id} ${idle ? 'IDLE' : cls} ${difficulty}: ${r.join(' ')}`)
}
