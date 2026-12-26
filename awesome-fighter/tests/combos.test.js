// Every combo the game teaches or uses must work, on everyone, and none may go on for ever.
import { expect, test } from 'vitest'
import { IDS, make, put, ready } from './helpers.js'
import { ROSTER } from '../src/data/roster.js'
import { prove } from '../src/modes/performer.js'
import { loops } from '../tools/balance.mjs'

test.each(ROSTER.map((d) => [d.id, d]))('%s: written combos connect on the whole roster', (id, d) => {
  const bad = []; for (const c of [...d.ai.combos, d.ai.punish, d.auto, ...(d.autoT ? [d.autoT] : [])]) for (const foe of IDS) { const w = ready(make(id, foe, { rules: 1 }), d.stats.push[0] + 44); if (c[0][0] === 't') put(w, 0, 'stance', 1); const r = prove(w, c); if (!r.ok) bad.push(`${c.join(' > ')} on ${foe}: ${r.why}`) }
  expect(bad).toEqual([])
})
test.each(IDS)('%s: random pressing never finds an endless combo', (id) => { for (const foe of ['zuzu', 'bruna']) { const r = loops(id, foe, 160, 4242); expect(r.best.hits).toBeLessThan(32); expect(r.big.dmg).toBeLessThan(760) } })
