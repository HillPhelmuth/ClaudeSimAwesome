// Armies of equal cost walk into each other on open ground. Shows which units pay for themselves: node scripts/duel.js [value]
import { UNITS } from '../src/content/units.js'
import { World } from '../src/sim/world.js'
import { makeUnit } from '../src/sim/units.js'

const V = +(process.argv[2] ?? 1200), price = (t) => UNITS[t].cost[0] + UNITS[t].cost[1] * 1.5
const MIX = {
  foundry: { early: { rifles: 5, shield: 3 }, mid: { rifles: 5, shield: 3, halftrack: 2, mortar: 1 }, late: { rifles: 4, shield: 2, halftrack: 2, crawler: 2, mortar: 1 } },
  drift: { early: { axe: 4, skier: 2, lancer: 1 }, mid: { axe: 3, lancer: 3, bowsled: 3, skier: 1 }, late: { axe: 2, lancer: 3, bowsled: 3, mammoth: 2 } },
  bloom: { early: { nibblers: 6, spitter: 4 }, mid: { nibblers: 4, spitter: 5, thornback: 3 }, late: { nibblers: 4, spitter: 4, thornback: 2, burrower: 2, elder: 2 } },
}
function army(w, mix, team, v, x, z, dir) {
  const list = [], tot = Object.entries(mix).reduce((n, [t, k]) => n + price(t) * k, 0), f = v / tot
  for (const [t, k] of Object.entries(mix)) for (let i = 0; i < Math.max(1, Math.round(k * f)); i++) list.push(t)
  list.sort((a, b) => (UNITS[a].atk?.rng ?? 0) - (UNITS[b].atk?.rng ?? 0))
  return list.map((t, i) => makeUnit(w, t, team, x + ((i % 8) - 3.5) * 2.6, z - dir * Math.floor(i / 8) * 2.8, { hd: dir > 0 ? 0 : 3.14 }))
}
export function duel(a, b, fa = 'foundry', fb = 'foundry', v = V, seed = 3) {
  const w = new World({ map: 'bridge', seed, mode: { k: 'yard', calm: 1, free: 1, maxPop: 400 }, teams: [{ f: fa, ally: 0, empty: 1 }, { f: fb, ally: 1, empty: 1 }] }); w.s.g.tree.fill(0); w.g.dirty = true
  const A = army(w, a, 0, v, 48, 170, 1), B = army(w, b, 1, v, 48, 212, -1)
  w.step([{ p: 0, k: 'amove', ids: A.map((u) => u.id), x: 48, z: 212 }, { p: 1, k: 'amove', ids: B.map((u) => u.id), x: 48, z: 170 }])
  for (let i = 0; i < 20 * 70 && A.some((u) => !u.dead) && B.some((u) => !u.dead); i++) { w.step(); w.ev.length = 0 }
  const left = (l) => l.reduce((n, u) => n + (u.dead ? 0 : price(u.t) * (u.hp / u.mhp)), 0) / l.reduce((n, u) => n + price(u.t), 0)
  return left(A) - left(B)
}
const mean = (a, b, fa, fb, v) => [3, 4, 5].reduce((n, s) => n + duel(a, b, fa, fb, v, s), 0) / 3, show = (v) => `${v >= 0 ? '+' : ''}${Math.round(v * 100)}`.padStart(5)
if (process.argv[1]?.endsWith('duel.js')) {
  console.log('Share of the army left over, first minus second\n')
  for (const [a, b] of [['foundry', 'drift'], ['drift', 'bloom'], ['bloom', 'foundry']]) console.log(`${a} v ${b}`.padEnd(20), ['early', 'mid', 'late'].map((k) => `${k} ${show(mean(MIX[a][k], MIX[b][k], a, b))}`).join('   '))
  const F = { foundry: ['rifles', 'shield', 'flamer', 'halftrack', 'mortar', 'crawler'], drift: ['skier', 'axe', 'lancer', 'bowsled', 'mammoth'], bloom: ['nibblers', 'spitter', 'thornback', 'burrower', 'elder'] }
  for (const [a, b] of [['foundry', 'drift'], ['foundry', 'bloom'], ['drift', 'bloom']]) { console.log(`\n${a} (down) against ${b} (across)\n${''.padEnd(11)}${F[b].map((t) => t.padStart(10)).join('')}`); for (const x of F[a]) console.log(x.padEnd(11) + F[b].map((y) => show(duel({ [x]: 1 }, { [y]: 1 }, a, b)).padStart(10)).join('')) }
}
