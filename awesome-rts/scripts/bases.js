// Draws the twelve built-in bases, sends simulated raids against each, and writes them to src/content/bases.js from
// easiest to hardest. node scripts/bases.js [write]   Without "write" it only measures what is there.
import fs from 'node:fs'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { World } from '../src/sim/world.js'
import { decodeBase, total } from '../src/modes/basecode.js'
import { design } from '../src/modes/architect.js'

const PLANS = [
  { name: 'Lonely Furnace', f: 'foundry', plot: 'plotMarsh', style: 'front', towers: 2, walls: 9, traps: 3, core: 4, spend: 0.5 },
  { name: 'Summer Pasture', f: 'drift', plot: 'plotHill', style: 'camp', towers: 2, traps: 4, core: 5, spend: 0.55 },
  { name: 'Seedling', f: 'bloom', plot: 'plotBend', style: 'forts', towers: 3, traps: 4, core: 4, spend: 0.6 },
  { name: 'Coal Harbour', f: 'foundry', plot: 'plotBend', style: 'front', towers: 3, walls: 8, traps: 5, core: 5, spend: 0.75 },
  { name: 'Snow Maze', f: 'drift', plot: 'plotMarsh', style: 'maze', towers: 4, walls: 9, traps: 14, core: 5, spend: 0.8 },
  { name: 'The Thicket', f: 'bloom', plot: 'plotMarsh', style: 'ring', towers: 5, walls: 9, traps: 10, core: 5, spend: 0.85 },
  { name: 'Kill Funnel', f: 'foundry', plot: 'plotMarsh', style: 'funnel', towers: 5, walls: 9, traps: 12, core: 5, spend: 0.95 },
  { name: 'Mammoth Hill', f: 'drift', plot: 'plotHill', style: 'front', towers: 4, walls: 9, traps: 8, core: 5, beasts: 2, spend: 1 },
  { name: 'Root Cellar', f: 'bloom', plot: 'plotHill', style: 'maze', towers: 7, walls: 9, traps: 12, core: 6, beasts: 1, spend: 1 },
  { name: 'Iron Crown', f: 'foundry', plot: 'plotHill', style: 'ring', towers: 6, walls: 10, traps: 8, core: 5, spend: 1 },
  { name: 'Winter Quarters', f: 'drift', plot: 'plotBend', style: 'forts', towers: 6, traps: 10, core: 6, beasts: 1, spend: 1 },
  { name: 'Mother Tree', f: 'bloom', plot: 'plotBend', style: 'funnel', towers: 8, walls: 9, traps: 14, core: 6, beasts: 1, spend: 1 },
]
const ARMIES = [{ f: 'foundry', force: { rifles: 11, shield: 4, mortar: 4, engineer: 1 } }, { f: 'foundry', force: { crawler: 2, halftrack: 4, mortar: 3, rifles: 3 } }, { f: 'drift', force: { axe: 16, bowsled: 7, shaman: 1 } }, { f: 'drift', force: { mammoth: 3, axe: 12, skier: 6 } }, { f: 'bloom', force: { nibblers: 24, spitter: 16, thornback: 5 } }, { f: 'bloom', force: { elder: 2, sporecaster: 4, spitter: 14 } }]
const HEROES = { foundry: 'voss', drift: 'sarnai', bloom: 'matron' }
function attack(code, a, seed) { // march in, break what is closest, main building last: no finesse
  const b = decodeBase(code), w = new World({ map: b.plot, seed, mode: { k: 'raid', base: code, force: a.force }, teams: [{ f: a.f, hero: HEROES[a.f], start: 1, ally: 0, empty: 1 }, { f: b.f, start: 0, ally: 1, empty: 1, hero: null }] })
  while (!w.s.over && w.s.tick < 6000) { const c = []; if (w.s.tick % 40 === 5) { const U = w.s.units.filter((u) => u.team === 0); if (U.length) { const x = U.reduce((n, u) => n + u.x, 0) / U.length, z = U.reduce((n, u) => n + u.z, 0) / U.length, l = w.s.blds.filter((e) => e.team === 1 && !e.dead && !e.trap && !w.def(e).wall).sort((p, q) => (p.x - x) ** 2 + (p.z - z) ** 2 + (w.def(p).hq ? 900 : 0) - ((q.x - x) ** 2 + (q.z - z) ** 2 + (w.def(q).hq ? 900 : 0))), idle = U.filter((u) => !u.o && !u.foeT); if (l[0]) { if (w.s.tick < 10) c.push({ p: 0, k: 'amove', ids: U.map((u) => u.id), x: l[0].x, z: l[0].z + 5 }); else if (idle.length) c.push({ p: 0, k: 'atk', ids: idle.map((u) => u.id), id: l[0].id }) } } } w.step(c); w.ev.length = 0 }
  return { stars: w.s.mode.stars, pct: w.s.mode.pct, left: w.s.mode.left, lost: w.s.mode.lost, men: w.s.units.filter((u) => u.team === 0).length }
}
if (!isMainThread) { const { code } = workerData; parentPort.postMessage(ARMIES.map((a) => attack(code, a, 3))) } else {
  const write = process.argv[2] === 'write', list = write ? PLANS.map((p, i) => ({ name: p.name, code: design({ seed: 11 + i, ...p }) })) : (await import('../src/content/bases.js')).BASES.map((e) => ({ name: decodeBase(e.code).name, code: e.code })), jobs = [...list]
  await Promise.all(Array.from({ length: 9 }, async () => { for (let j; (j = jobs.shift());) j.r = await new Promise((ok, no) => new Worker(new URL(import.meta.url), { workerData: { code: j.code } }).on('message', ok).on('error', no)) }))
  for (const e of list) { e.stars = e.r.reduce((n, r) => n + r.stars, 0) / e.r.length; e.pct = e.r.reduce((n, r) => n + r.pct, 0) / e.r.length } if (write) list.sort((a, b) => b.stars - a.stars || b.pct - a.pct)
  for (const e of list) { const b = decodeBase(e.code); console.log(`${e.name.padEnd(16)} ${b.f.padEnd(8)} ${b.plot.padEnd(10)} ${String(total(b.items)).padStart(4)} pts ${String(e.code.length).padStart(3)} chars, ${e.r[0].lost} lost   stars ${e.stars.toFixed(1)}  ${e.r.map((r) => `${r.stars}★${Math.round(r.pct)}%`).join('  ')}`) }
  if (write) fs.writeFileSync('src/content/bases.js', `// Written by scripts/bases.js, easiest first. Each code holds a whole base.\nexport const BASES = [\n${list.map((e) => `  { code: '${e.code}' }, // ${e.name}`).join('\n')}\n]\n`)
}
