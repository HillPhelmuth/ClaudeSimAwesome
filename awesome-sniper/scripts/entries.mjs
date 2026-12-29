// Works out where the walk to each firing position starts and which ways out there are, and writes src/world/entries.js.
// `npm run entries`, again after the terrain, a site or a position changes. One process per contract.
import fs from 'node:fs'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const id = process.argv[2], me = fileURLToPath(import.meta.url), file = new URL('../src/world/entries.js', import.meta.url)
if (!id) {
  const { CONTRACTS } = await import('../src/sim/contracts.js'), res = await Promise.all(CONTRACTS.map((c) => new Promise((ok, no) => { let out = '', err = ''; const p = spawn(process.execPath, [me, c.id]); p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (err += d)); p.on('close', (k) => (k ? no(new Error(err)) : ok(JSON.parse(out)))) }))), n = (p) => `[${p.map((v) => v.toFixed(1)).join(', ')}]`, all = (k) => res.flatMap((r) => r[k])
  fs.writeFileSync(file, `// written by scripts/entries.mjs. Where the walk to each firing position starts, [x, z]\nexport const ENTRIES = {\n${all('walks').map(([k, p]) => `  ${k}: ${n(p)},`).join('\n')}\n}\n// ways out of each site\nexport const EXITS = {\n${res.map((r) => `  ${r.site}: [${r.exits.map(n).join(', ')}],`).join('\n')}\n}\n// the way out that suits each position best\nexport const OUT = { ${all('best').map(([k, i]) => `${k}: ${i}`).join(', ')} }\n`)
  for (const r of res) console.log(`${r.id}: ${r.walks.length} walks in, ${r.exits.length} ways out; length plus time in the open: ${r.best.map((b) => `${b[0]} ${b[2]}`).join(', ')}`)
} else { const { setup, world } = await import('../tools/headless.mjs'), { CONTRACTS, findEntry, findExits } = await import('../src/sim/contracts.js'), { ENTRIES } = await import('../src/world/entries.js'), { T } = setup(), w = world({}), c = CONTRACTS.find((q) => q.id === id), walks = T.head.hides.filter((h) => h.see === c.site).map((h) => [h.id, findEntry(w, h)]); for (const [k, p] of walks) ENTRIES[k] = p; const E = findExits(w, c, c.exits); console.log(JSON.stringify({ id, site: c.site, walks, exits: E.at, best: E.best })) }
