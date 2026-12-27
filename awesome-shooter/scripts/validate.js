// Checks every level: can it be finished, is every key needed, can everything be reached, is there a trap.
import { LEVELS } from '../src/levels/index.js'
import { checkLevel } from '../src/levels/check.js'
const only = process.argv[2]
let bad = 0
for (const l of LEVELS) {
  if (only && l.id !== only) continue
  const t = performance.now(), r = checkLevel(l); bad += r.bad.length
  console.log(`${r.bad.length ? 'FAIL' : 'ok  '} ${l.name}: ${r.reached}/${r.nodes} places reachable, ${r.foes} monsters, ${l.secrets.length} secrets, ${Math.round(performance.now() - t)} ms`)
  if (process.argv.includes('-v')) console.log('     ' + r.steps.join('\n     '))
  for (const b of r.bad) console.log('     - ' + b)
}
process.exit(bad ? 1 : 0)
