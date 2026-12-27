// A big mixed fight in changing weather, for the tests that compare one run with another.
import { plan } from '../src/sim/cells.js'
import { put, yard } from './helpers.js'

const MIX = { foundry: ['rifles', 'shield', 'mortar', 'halftrack', 'crawler', 'flamer'], drift: ['lancer', 'bowsled', 'axe', 'skier', 'mammoth'], bloom: ['nibblers', 'spitter', 'thornback', 'elder', 'burrower'] }
export const battle = (a, b, seed) => {
  const w = yard({ a, b, seed }); for (let i = 0; i < 40; i++) { put(w, MIX[a][i % MIX[a].length], 0, 90 + (i % 10) * 3, 150 + Math.floor(i / 10) * 4); put(w, MIX[b][i % MIX[b].length], 1, 160 - (i % 10) * 3, 100 - Math.floor(i / 10) * 4) }
  plan(w, 'blizzard', 8, 20); plan(w, 'freeze', 32, 20)
  const ids = (t) => w.s.units.filter((u) => u.team === t).map((u) => u.id)
  w.step([{ p: 0, k: 'amove', ids: ids(0), x: 200, z: 60 }, { p: 1, k: 'amove', ids: ids(1), x: 50, z: 200 }]); return w
}
