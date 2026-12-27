// Computer against computer: node scripts/balance.js [matches per pairing] [level]
// Every pairing plays every 1v1 map from both sides. The target: each faction wins 42 to 58 %, median 15 to 20 minutes.
import { arena, HANDS } from './arena.js'
import { PLAYABLE as F } from '../src/content/factions.js'

const N = +(process.argv[2] ?? 40), lv = +(process.argv[3] ?? 3), maps = ['fords', 'kettle', 'bridge'], list = []
for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) for (let i = 0; i < N; i++) { const flip = i % 2; list.push({ map: maps[Math.floor(i / 2) % 3], seed: 100 + i, trace: 60, teams: [{ f: F[flip ? b : a], ai: lv }, { f: F[flip ? a : b], ai: lv }] }) }
const t0 = Date.now(), R = await arena(list), good = R.filter((r) => !r.error), med = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : 0 }, pct = (a, b) => (b ? Math.round((a / b) * 100) : 0)
for (const r of R) if (r.error) console.log(r.error)
const won = (r, f) => r.winner >= 0 && r.stat[r.winner].f === f, has = (r, f) => r.stat.some((s) => s.f === f)
console.log(`${good.length} matches at level ${lv}, ${((Date.now() - t0) / 1000).toFixed(0)} s on ${HANDS} cores\n`)
for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const m = good.filter((r) => has(r, F[a]) && has(r, F[b])); console.log(`${F[a].padEnd(8)} v ${F[b].padEnd(8)} ${String(pct(m.filter((r) => won(r, F[a])).length, m.length)).padStart(3)} : ${String(pct(m.filter((r) => won(r, F[b])).length, m.length)).padEnd(3)} median ${(med(m.map((r) => r.time)) / 60).toFixed(1)} min   by map ${maps.map((k) => { const l = m.filter((r) => r.o.map === k); return `${k} ${pct(l.filter((r) => won(r, F[a])).length, l.length)}` }).join(', ')}`) }
let ok = true; console.log('')
for (const f of F) { const m = good.filter((r) => has(r, f)), p = (m.filter((r) => won(r, f)).length / m.length) * 100; if (p < 42 || p > 58) ok = false
  const at = (min, k) => med(good.flatMap((r) => { const i = r.stat.findIndex((s) => s.f === f), row = r.trace[min - 1]; return i >= 0 && row ? [k(row[i])] : [] })); console.log(`${f.padEnd(8)} wins ${p.toFixed(0).padStart(3)} %   earned by 3/6/10/15 min ${[3, 6, 10, 15].map((k) => at(k, (e) => e.got[0] + e.got[1])).join(' / ')}   army ${[3, 6, 10, 15].map((k) => at(k, (e) => e.army)).join('/')}   lost ${med(m.map((r) => r.stat.find((s) => s.f === f).lost))}`) }
const T = med(good.map((r) => r.time)) / 60, q = good.map((r) => r.time / 60).sort((a, b) => a - b), left = good.filter((r) => r.winner === 0).length; if (T < 15 || T > 20) ok = false
console.log(`\nmedian ${T.toFixed(1)} min, middle half ${q[q.length >> 2]?.toFixed(1)} to ${q[(q.length * 3) >> 2]?.toFixed(1)}, ended by resolve ${pct(good.filter((r) => r.why === 'resolve').length, good.length)} %, undecided ${good.filter((r) => r.winner < 0).length}, first seat wins ${pct(left, good.length)} %`)
console.log(ok ? 'Within the targets' : 'NOT within the targets'); process.exitCode = ok ? 0 : 1
