// The same matches must come out identical everywhere, or people on different browsers would drift apart.
// node tools/engines.mjs [url]   compares Node with every browser engine found on this computer. Needs `npm run dev`.
import { chromium, firefox, webkit } from 'playwright-core'
const url = process.argv[2] ?? 'http://localhost:5240/'
// Runs inside Node and inside every browser: computers of every faction on every map, a winter, a raid, with one save and reload in the middle.
const matches = async (base) => {
  const { World } = await import(base + 'sim/world.js'), { BASES } = await import(base + 'content/bases.js'), { raidOpts } = await import(base + 'play/raids.js'), F = ['foundry', 'drift', 'bloom'], out = {}
  const run = (name, o, secs, orders) => { let w = new World(o); for (let t = 1; t <= secs * 20; t++) { w.step(orders?.(w, t)); w.ev.length = 0; if (t === secs * 10) w = new World(structuredClone(w.save())); if (t % 600 === 0) out[`${name} ${t / 20} s`] = w.hash() } }
  ;['fords', 'kettle', 'bridge'].forEach((map, i) => run(`${F[i]} v ${F[(i + 1) % 3]}, ${map}`, { map, seed: 71 + i, mode: { k: 'skirmish' }, teams: [{ f: F[i], ai: 3 }, { f: F[(i + 1) % 3], ai: 4 }] }, 420))
  run('2 v 2, hearths', { map: 'hearths', seed: 9, mode: { k: 'skirmish' }, teams: [0, 1, 2, 3].map((i) => ({ f: F[i % 3], ally: i % 2, ai: 3 })) }, 240); run('winter', { map: 'valley', seed: 4, mode: { k: 'survival', hard: 2 }, teams: [{ f: 'foundry', ally: 0, ai: 3 }, { f: 'rime', ally: 1, empty: 1, hero: null }] }, 480)
  run('raid', raidOpts({ base: BASES[5].code ?? BASES[5], f: 'foundry', hero: 'voss', force: { rifles: 10, shield: 4, mortar: 4 }, seed: 7 }), 90, (w, t) => (t % 200 === 1 ? [{ p: 0, k: 'amove', ids: w.s.units.filter((u) => u.team === 0).map((u) => u.id), x: 90, z: 40 }] : undefined)); return out
}
const t0 = Date.now(), here = matches(new URL('../src/', import.meta.url).href), found = []
for (const [name, kind, o] of [['Chrome', chromium, { channel: 'chrome' }], ['Edge', chromium, { channel: 'msedge' }], ['Firefox', firefox, {}], ['WebKit (Safari)', webkit, {}]]) { try { found.push([name, await kind.launch({ headless: true, ...o })]) } catch { console.log(`${name}: not installed, skipped`) } }
const mine = await here, n = Object.keys(mine).length; console.log(`Node ${process.versions.node}: ${n} fingerprints from six matches`); let bad = 0
await Promise.all(found.map(async ([name, b]) => { const p = await b.newPage(); await p.goto(url + 'favicon.svg'); const r = await p.evaluate(`(${matches})(location.origin + '/src/')`), diff = Object.keys(mine).filter((k) => mine[k] !== r[k]); bad += diff.length; console.log(`${name} ${b.version()}: ${diff.length ? `${diff.length} DIFFERENT, first ${diff[0]}` : `all ${n} the same`}`); await b.close() }))
console.log(`${Math.round((Date.now() - t0) / 1000)} s`); process.exit(bad ? 1 : 0)
