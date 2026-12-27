// How long does a computer player hold the valley? node scripts/survive.js [level]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { World } from '../src/sim/world.js'
import { PLAYABLE } from '../src/content/factions.js'
if (!isMainThread) {
  const { f, hard, ai, seed, n } = workerData, w = new World({ map: 'valley', seed, mode: { k: 'survival', hard }, teams: [...Array.from({ length: n }, (_, i) => ({ f: PLAYABLE[(PLAYABLE.indexOf(f) + i) % 3], ally: 0, ai })), { f: 'rime', ally: 1, empty: 1, hero: null }] }); let most = 0, ms = 0; const log = []
  while (!w.s.over && w.s.mode.day <= (n > 1 ? 7 : 15)) { const t = performance.now(); w.step(); const d = performance.now() - t; if (d > ms) ms = d; for (const e of w.ev) if (e.k === 'dawn') log.push(`${e.day - 1}:${w.s.units.filter((u) => u.team === 0).length}/${w.s.blds.filter((b) => b.team === 0).length}`); w.ev.length = 0; most = Math.max(most, w.s.units.length) }
  parentPort.postMessage({ f, hard, n, nights: w.s.mode.day - 1, most, ms: Math.round(ms), log })
} else {
  const ai = +(process.argv[2] ?? 3), jobs = []; for (const f of PLAYABLE) for (const hard of [1, 2, 3]) jobs.push({ f, hard, ai, seed: 5, n: 1 }); jobs.unshift({ f: 'foundry', hard: 2, ai, seed: 5, n: 3 }); jobs.splice(1, 1)
  const run = () => { const j = jobs.shift(); if (!j) return; new Worker(new URL(import.meta.url), { workerData: j }).on('message', (r) => { console.log(`${r.f.padEnd(8)} x${r.n} hard ${r.hard}: ${r.nights} nights, most units ${r.most}, worst step ${r.ms} ms   ${r.log.join(' ')}`); run() }).on('error', (e) => { console.log(j.f, String(e.stack).slice(0, 600)); run() }) }; for (let i = 0; i < 9; i++) run()
}
