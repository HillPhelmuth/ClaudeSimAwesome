// Headless bots play the maps. Usage: node scripts/autoplay.js [map] [class] [seed] [idle] [easy|normal|hard]
import { MAPS } from '../src/maps/index.js'
import { play } from './bot.js'

const args = process.argv.slice(2), maps = MAPS.filter((m) => !args[0] || args[0] === 'all' || m.id === args[0])
const classes = args[1] && args[1] !== 'all' ? [args[1]] : ['ranger', 'warden', 'alchemist', 'storm']
for (const map of maps) for (const cls of classes) {
  const t = performance.now(), idle = args.includes('idle'), difficulty = args.find((a) => ['easy', 'normal', 'hard'].includes(a)) ?? 'normal'
  const { w, worst } = play({ map, cls, seed: Number(args[2]) || 1, active: !idle, difficulty, log: args.includes('-v') ? console.log : null })
  const s = w.stats
  console.log(`${w.stalled ? 'STALL' : w.phase.toUpperCase()} ${map.id} ${cls}${idle ? ' idle' : ''} wave ${w.wave}/${map.waves.length} core ${Math.round(w.core.hp)} | ${Math.round(w.time)}s sim in ${((performance.now() - t) / 1000).toFixed(1)}s, worst tick ${worst.toFixed(1)}ms | kills ${s.kills} pits ${s.pits} merges ${s.merges} lost ${s.lost} deaths ${s.deaths} parts ${s.parts} react ${JSON.stringify(s.reactions)} syn ${JSON.stringify(s.syn)}`)
  if (w.stalled) console.log('   stuck: ' + w.stalled.slice(0, 6).join(' | '))
}
