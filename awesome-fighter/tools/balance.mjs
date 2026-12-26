// The computer plays itself: every matchup, many times. npm run balance -- [matches per pairing] [level]
// Also: npm run balance -- loops  looks for combos that never end by pressing random buttons a great many times.
import os from 'node:os'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { BOXES, COMP, IDS, byId } from '../src/data/roster.js'
import { World } from '../src/sim/world.js'
import { Brain, press } from '../src/sim/ai.js'
import { BAR, F, FB, G, HURT, PH, ST, SUB } from '../src/sim/state.js'

const world = (a, b, o) => new World([COMP[a], COMP[b]], [BOXES()[a], BOXES()[b]], o)
export function match(a, b, level, seed) {
  const w = world(a, b, { seed, rounds: 2 }), A = new Brain(level, seed * 7 + 1, byId[a].ai), B = new Brain(level, seed * 13 + 5, byId[b].ai), log = {}; let f = 0
  for (; f < 60 * 60 * 6 && w.s[G.phase] !== PH.DONE; f++) { w.step(A.act(w, 0), B.act(w, 1)); for (const e of w.ev) if (e.type === 'hit' || e.type === 'grabhit') { const k = e.type === 'hit' ? COMP[e.who ? b : a].list[w.s[FB(e.who) + F.mv]]?.name ?? 'shot' : 'throws'; const L = (log[e.who ? b : a] ??= {}); L[k] = (L[k] ?? 0) + e.a } }
  return { win: w.s[G.winner], w0: w.s[G.w0], w1: w.s[G.w1], f, log }
}
// random button presses from every fighter's own list, in the corner and in the open
export function loops(id, foe, n, seed) {
  let s = seed, best = { hits: 0 }, big = { dmg: 0 }; const r = (k) => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) % k }, c = COMP[id], pool = ['5L', '5M', '5H', '2L', '2M', '2H', '6H', '6M', '5S', '6S', '4S', '2S', '5S+', '6S+', '4S+', '2S+', 'su1', 'su3', 'cancel', 'jumpF', 'dash', 'jL', 'jM', 'jH', 'jS', 'j2S', 'j2H'].filter((k) => !/\d|^j[LMHS]/.test(k) || c.ix[k] != null || /^su/.test(k)), w = world(id, foe, { rules: 1 }), base = w.save()
  for (let t = 0; t < n; t++) {
    w.load(base); w.s[G.phase] = PH.FIGHT; w.s[G.pt] = 0; const corner = t & 1, x = corner ? 520 : 0; w.s[FB(0) + F.x] = (x - 30) * SUB; w.s[FB(1) + F.x] = (x + 50) * SUB; w.s[FB(0) + F.meter] = 300; w.s[FB(1) + F.hp] = 60000; const list = [], q = FB(1), o = FB(0); let hold = 0, inp = 0, quiet = 0, burst = r(5) + 2
    for (let f = 0; f < 1500; f++) {
      if (hold-- <= 0) { const n1 = pool[r(pool.length)]; inp = press(n1, w.s[o + F.face]); hold = r(burst) + (n1 === 'jumpF' ? 3 : 0); list.push(n1) } w.step(hold > 0 && !(inp & 0xf) ? 0 : inp, 0)
      const st = w.s[q + F.st], hurt = HURT.has(st) || st === ST.HELD; if (hurt) { quiet = 0; if (w.s[q + F.hitN] > best.hits) best = { hits: w.s[q + F.hitN], dmg: w.s[q + F.hitD], corner }; if (w.s[q + F.hitD] > big.dmg) big = { hits: w.s[q + F.hitN], dmg: w.s[q + F.hitD], corner } } else if (++quiet > 90 && f > 200) break
    }
  }
  return { id, best, big }
}
if (!isMainThread && workerData?.jobs) { for (const j of workerData.jobs) parentPort.postMessage({ ...j, r: j.loop ? loops(j.a, j.b, j.n, j.seed) : match(j.a, j.b, j.level, j.seed) }); parentPort.close() }
else if (isMainThread && process.argv[1]?.endsWith('balance.mjs')) {
  const arg = process.argv[2], N = Number(arg) || 24, level = Number(process.argv[3]) || 7, jobs = []
  if (arg === 'loops') for (const a of IDS) for (let k = 0; k < 8; k++) jobs.push({ loop: 1, a, b: IDS[k % IDS.length], n: Number(process.argv[3]) || 600, seed: 77 + k * 1001 })
  else IDS.forEach((a, i) => IDS.slice(i + 1).forEach((b) => { for (let k = 0; k < N; k++) jobs.push(k & 1 ? { a: b, b: a, level, seed: 100 + k } : { a, b, level, seed: 100 + k }) }))
  const T = Math.max(1, Math.min(8, os.cpus().length - 3)), out = [], t0 = performance.now(); await Promise.all(Array.from({ length: T }, (_, i) => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { jobs: jobs.filter((_, j) => j % T === i) } }); w.on('message', (m) => out.push(m)); w.on('error', no); w.on('exit', ok) })))
  if (arg === 'loops') { for (const id of IDS) { const R = out.filter((o) => o.a === id).map((o) => o.r), b = R.reduce((m, r) => (r.best.hits > m.hits ? r.best : m), { hits: 0 }), g = R.reduce((m, r) => (r.big.dmg > m.dmg ? r.big : m), { dmg: 0 }); console.log(id.padEnd(7), `longest ${b.hits} hits (${b.dmg} damage)`.padEnd(38), `biggest ${g.dmg} damage in ${g.hits} hits`) } }
  else {
    const W = {}, tot = {}, dmg = {}; let draws = 0, frames = 0; for (const o of out) { frames += o.r.f; if (o.r.f >= 60 * 60 * 6) { draws++; continue } const x = o.r.win === 0 ? o.a : o.b, y = x === o.a ? o.b : o.a; (W[x] ??= {})[y] = (W[x][y] ?? 0) + 1; for (const id in o.r.log) for (const k in o.r.log[id]) { const d = (dmg[id] ??= {}); d[k] = (d[k] ?? 0) + o.r.log[id][k] } }
    console.log(`level ${level}, ${N} matches a pairing, ${(frames / out.length / 60).toFixed(0)} s each, ${draws} unfinished\n`, ''.padEnd(7), ...IDS.map((i) => i.padStart(6)), '   all'); let bad = 0
    for (const a of IDS) { let w = 0, n = 0; const row = IDS.map((b) => { if (a === b) return '     -'; const x = W[a]?.[b] ?? 0, y = W[b]?.[a] ?? 0, p = (100 * x) / Math.max(1, x + y); w += x; n += x + y; if (a < b && (p < 40 || p > 60)) bad++; return `${p.toFixed(0)}%`.padStart(6) }); tot[a] = (100 * w) / n; console.log('', a.padEnd(7), ...row, `${tot[a].toFixed(0)}%`.padStart(6)) }
    console.log(`${bad} of 15 pairings outside 40-60%`); for (const a of IDS) { const L = Object.entries(dmg[a] ?? {}).sort((x, y) => y[1] - x[1]), S = L.reduce((n, l) => n + l[1], 0); console.log(' ', a.padEnd(6), L.slice(0, 12).map(([k, v]) => `${k} ${((100 * v) / S).toFixed(0)}`).join(' · ')) }
  }
  console.log(`${((performance.now() - t0) / 1000).toFixed(1)} s`)
}
