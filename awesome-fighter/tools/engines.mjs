// The same fights must come out identical everywhere, or players on different browsers would drift apart.
// node tools/engines.mjs [url]   compares Node with every browser engine found on this computer. Needs `npm run dev`.
import { chromium, firefox, webkit } from 'playwright-core'
const url = process.argv[2] ?? 'http://localhost:5220/'
// every pairing, computer against computer with a rollback of one to eight frames at every step; returns one number per fight
const fights = async (base) => {
  const [{ BOXES, COMP, IDS, byId }, { World }, { Brain }, { G, PH, hash }] = await Promise.all(['data/roster.js', 'sim/world.js', 'sim/ai.js', 'sim/state.js'].map((f) => import(base + f))), out = {}, B = BOXES()
  IDS.forEach((a, i) => IDS.slice(i).forEach((b, j) => { const seed = 31 + i * 17 + j, w = new World([COMP[a], COMP[b]], [B[a], B[b]], { seed, rounds: 2 }), A = new Brain(7, seed, byId[a].ai), C = new Brain(8, seed + 3, byId[b].ai), past = []; let h = 0
    for (let f = 0; f < 3600 && w.s[G.phase] !== PH.DONE; f++) { past.push([w.save(), A.act(w, 0), C.act(w, 1)]); if (past.length > 9) past.shift(); w.step(past.at(-1)[1], past.at(-1)[2]); const back = Math.min(past.length, 1 + (f % 8)); w.load(past.at(-back)[0]); for (const p of past.slice(-back)) w.step(p[1], p[2]); if (f % 60 === 0) h = (Math.imul(h, 31) + hash(w.s)) | 0 } out[`${a} ${b}`] = (Math.imul(h, 31) + hash(w.s)) | 0 })); return out
}
const mine = await fights(new URL('../src/', import.meta.url).href), n = Object.keys(mine).length; console.log(`Node ${process.versions.node}: ${n} fights worked out`); let bad = 0
for (const [name, kind, o] of [['Chrome', chromium, { channel: 'chrome' }], ['Edge', chromium, { channel: 'msedge' }], ['Firefox', firefox, {}], ['WebKit (Safari)', webkit, {}]]) {
  let b; try { b = await kind.launch({ headless: true, ...o }) } catch { console.log(`${name}: not installed, skipped`); continue }
  const p = await b.newPage(); await p.goto(url); const r = await p.evaluate(`(${fights})(location.origin + '/src/')`), diff = Object.keys(mine).filter((k) => mine[k] !== r[k]); bad += diff.length; console.log(`${name} ${b.version()}: ${diff.length ? `${diff.length} of ${n} DIFFER: ${diff.slice(0, 5).join(', ')}` : `all ${n} identical`}`); await b.close()
}
process.exit(bad ? 1 : 0)
