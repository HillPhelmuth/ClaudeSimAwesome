// Runs one browser tool several times at once, a part each, and prints the results in order. Usage: node tools/run.mjs <tool> <part> [part...]
import { spawn } from 'node:child_process'
const [tool, ...parts] = process.argv.slice(2), res = await Promise.all(parts.map((part) => new Promise((ok) => { let out = ''; const p = spawn(process.execPath, ['tools/shot.mjs', `tools/${tool}.mjs`], { env: { ...process.env, PART: part } }); p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d)); p.on('close', (code) => ok({ part, out, code })) })))
for (const r of res) console.log(`--- ${r.part}\n${r.out.trim()}`); process.exit(res.some((r) => r.code) ? 1 : 0)
