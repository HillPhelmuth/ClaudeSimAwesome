import { MAPS } from '../src/maps/index.js'
import { validateMap } from '../src/maps/validate.js'

let n = 0
for (const m of MAPS) {
  const t = performance.now(), bad = validateMap(m)
  n += bad.length
  console.log(`${bad.length ? 'FAIL' : 'ok  '} ${m.name}: ${m.boxes.length} boxes, ${m.waves.length} waves (${Math.round(performance.now() - t)} ms)`)
  for (const b of bad) console.log('   - ' + b)
}
process.exit(n ? 1 : 0)
