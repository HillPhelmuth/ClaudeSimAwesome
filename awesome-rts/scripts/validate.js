// Checks every map: fair distances, reachable resources, bridges that lead somewhere, and another way round when a river freezes.
import { ALL_MAPS, MAP_IDS, PLOTS, mapById } from '../src/maps/index.js'
import { World } from '../src/sim/world.js'

let bad = 0
const say = (ok, id, text) => { if (!ok) bad++; console.log(`${ok ? '  ok  ' : ' FAIL '} ${id.padEnd(10)} ${text}`) }
// walking distance in metres from one place to every cell
function reach(w, x, z, cls, block) {
  const g = w.g, c = g.cost(cls, 0), d = new Float64Array(g.N).fill(Infinity), q = [[0, g.nearest(g.cell(x, z), cls, 0)]]; if (q[0][1] < 0) return d
  d[q[0][1]] = 0
  while (q.length) { let k = 0; for (let i = 1; i < q.length; i++) if (q[i][0] < q[k][0]) k = i; const [v, i] = q[k]; q[k] = q.at(-1); q.pop(); if (v > d[i]) continue; const cx = i % g.W, cz = (i - cx) / g.W; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { if (!a && !b) continue; const nx = cx + a, nz = cz + b, j = nz * g.W + nx; if (nx < 0 || nz < 0 || nx >= g.W || nz >= g.H || !c[j] || block?.[j] || (a && b && (!c[cz * g.W + nx] || !c[nz * g.W + cx]))) continue; const e = v + (a && b ? 2.83 : 2) * (c[j] > 6 ? 3 : 1); if (e < d[j] - 1e-9) { d[j] = e; q.push([e, j]) } } }
  return d
}
const at = (w, d, p) => { let best = Infinity; const g = w.g, cx = Math.floor(p.x / 2), cz = Math.floor(p.z / 2); for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) best = Math.min(best, d[(cz + b) * g.W + cx + a] ?? Infinity); return best }
const spread = (l) => (Math.max(...l) - Math.min(...l)) / Math.max(...l)
for (const id of ALL_MAPS) {
  const m = mapById(id), duel = MAP_IDS.includes(id), plot = PLOTS.includes(id), n = m.starts.length, w = new World({ map: id, seed: 1, mode: { k: 'yard', calm: 1 }, teams: duel ? m.starts.map((_, i) => ({ f: 'foundry', ally: i % 2, empty: 1 })) : [{ f: 'foundry', ally: 0, empty: 1 }] })
  console.log(`\n${m.name} (${m.W} x ${m.H})`)
  const D = m.starts.map((s) => reach(w, s.x, s.z, 0)), Hv = m.starts.map((s) => reach(w, s.x, s.z, 1))
  // everything can be walked to, by foot and by machine
  for (const [k, l] of [['deposits', m.nodes], ['vents', m.vents], ['towns', m.towns], ['homes', m.starts]]) { if (!l.length) continue; const lost = l.filter((e) => at(w, D[0], e) === Infinity || at(w, Hv[0], e) === Infinity); say(!lost.length, id, `${k} reachable on foot and by machine${lost.length ? ': ' + JSON.stringify(lost.map((e) => [e.x / 2, e.z / 2])) : ''}`) }
  for (const v of [...m.vents, ...m.nodes, ...m.towns]) { const k = m.kind[w.g.cell(v.x, v.z)]; if (k === 1 || k === 4) say(false, id, `something stands on a cliff at ${v.x / 2}, ${v.z / 2}`) }
  if (duel) {
    const sums = (list, k) => m.starts.map((_, i) => list.map((e) => at(w, D[i], e)).sort((a, b) => a - b).slice(0, k).reduce((a, b) => a + b, 0)), iron = m.nodes.filter((e) => e.k === 'iron'), coal = m.nodes.filter((e) => e.k === 'coal')
    const pairs = n === 2 ? [[0, 1]] : [[0, 1], [2, 3]]
    for (const [name, list, k] of [['iron', iron, 2], ['coal', coal, 2], ['vents', m.vents, 3], ['towns', m.towns, 1]]) { const s = sums(list, k), worst = Math.max(...pairs.map(([a, b]) => spread([s[a], s[b]]))), all = spread(s); say(worst < 0.05 && all < 0.3, id, `${name}: the two sides differ by ${(worst * 100).toFixed(1)} %, all homes by ${(all * 100).toFixed(1)} % (${s.map((v) => v.toFixed(0)).join(', ')} m)`) }
    for (const [i, s] of m.starts.entries()) { const near = (l) => l.some((e) => Math.hypot(e.x - s.x, e.z - s.z) < 36), W2 = new World({ map: id, seed: 1, mode: { k: 'yard', calm: 1 }, teams: m.starts.map((_, j) => ({ f: 'foundry', ally: j % 2 })) }), room = roomFor(W2, i); say(near(iron) && near(coal) && room >= 12, id, `home ${i + 1} has iron and coal next to it and room for ${room} medium buildings`) }
    const cross = m.starts.map((s, i) => m.starts.filter((_, j) => j % 2 !== i % 2).map((e) => at(w, D[i], e))).flat(); say(Math.min(...cross) > 120 && Math.max(...cross) < 420, id, `enemy homes are ${Math.min(...cross).toFixed(0)} to ${Math.max(...cross).toFixed(0)} m apart`)
  }
  for (const [i, b] of m.bridges.entries()) { const a = reach(w, b.x - b.dx * (b.len / 2 + 3), b.z - b.dz * (b.len / 2 + 3), 1), e = at(w, a, { x: b.x + b.dx * (b.len / 2 + 3), z: b.z + b.dz * (b.len / 2 + 3) }); say(e < b.len * 1.6 + 12, id, `bridge ${i + 1} carries machines across (${e.toFixed(0)} m for a ${b.len.toFixed(0)} m bridge)`) }
  if (m.kind.includes(2) && !plot) {
    // with the ice in, there must be a way that uses none of the summer crossings
    const f = new World({ map: id, seed: 1, mode: { k: 'yard', calm: 1 }, teams: [{ f: 'foundry', ally: 0, empty: 1 }] }); f.s.g.ice.fill(100); f.s.bridges.forEach((b) => { b.hp = 0 }); f.g.ver++
    const block = new Uint8Array(f.g.N); for (let i = 0; i < f.g.N; i++) if (m.kind[i] === 3) block[i] = 1; for (const b of m.bridges) for (const c of b.cells) block[c] = 1
    const s = m.starts[0], t = duel ? m.starts[1] : m.nodes.reduce((a, e) => (Math.hypot(e.x - s.x, e.z - s.z) > Math.hypot(a.x - s.x, a.z - s.z) ? e : a)), ice = at(f, reach(f, s.x, s.z, 0, block), t), dry = at(w, D[0], t), wet = at(w, reach(w, s.x, s.z, 0, block), t)
    say(ice < Infinity, id, `frozen, there is a second way of ${ice.toFixed(0)} m (summer way ${dry.toFixed(0)} m, without bridges and fords ${wet === Infinity ? 'none' : wet.toFixed(0) + ' m'})`)
  }
  for (const q of m.slabs) { const e = w.g.cell(q.x + q.dx * q.len, q.z + q.dz * q.len); say(m.kind[e] !== 4, id, `the slope at ${q.x / 2}, ${q.z / 2} runs out on open ground`) }
}
// how many 3 x 2 buildings fit inside the first heat ring
function roomFor(w, team) { let n = 0; const T = w.s.teams[team], g = w.g, used = new Set(); w.s.g.seen.fill(3); for (let z = -16; z <= 16; z += 1) for (let x = -16; x <= 16; x += 1) { const cx = Math.floor(T.x / 2) + x, cz = Math.floor(T.z / 2) + z, cells = []; let ok = true; for (let b = -1; b <= 2 && ok; b++) for (let a = -1; a <= 3 && ok; a++) { const i = (cz + b) * g.W + cx + a; if (used.has(i) || g.occ[i] || g.m.kind[i] !== 0 || !(w.s.g.pow[i] & (1 << team)) || w.s.g.tree[i] || g.m.lvl[i] !== g.m.lvl[cz * g.W + cx]) ok = false; cells.push(i) } if (!ok) continue; cells.forEach((i) => used.add(i)); n++ } return n }

console.log(bad ? `\n${bad} problem${bad > 1 ? 's' : ''}` : '\nAll maps are fine'); process.exit(bad ? 1 : 0)
