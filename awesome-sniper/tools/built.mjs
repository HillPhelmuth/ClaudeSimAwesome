// Builds the game for a sub-path, serves it and runs the playthrough against the built version: `npm run built`.
import { spawn } from 'node:child_process'
import { build, preview } from 'vite'
const base = '/games/sniper/', out = '.shots/sub', port = 5251
await build({ base, build: { outDir: out, emptyOutDir: true }, logLevel: 'error' })
const s = await preview({ base, build: { outDir: out }, preview: { port, strictPort: true }, logLevel: 'error' })
const c = spawn(process.execPath, ['tools/run.mjs', 'playthrough', 'range', 'contract'], { stdio: 'inherit', env: { ...process.env, URL: `http://localhost:${port}${base}` } })
c.on('exit', async (code) => { await s.close(); process.exitCode = code })
