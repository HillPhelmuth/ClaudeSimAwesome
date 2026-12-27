// Builds the game for a sub-path, serves it and runs the playthrough against it.
import { spawn } from 'node:child_process'
import { build, preview } from 'vite'
const base = '/games/shooter/', out = '.shots/sub'
await build({ base, build: { outDir: out, emptyOutDir: true }, logLevel: 'error' })
const s = await preview({ base, build: { outDir: out }, preview: { port: 5239, strictPort: true }, logLevel: 'error' })
const c = spawn(process.execPath, ['tools/shot.mjs', 'tools/playthrough.mjs', 'http://localhost:5239' + base], { stdio: 'inherit' })
c.on('exit', async (code) => { await s.close(); process.exitCode = code })
