import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'

const root = import.meta.dirname
const dist = join(root, 'dist')

// `atRoot` marks a game whose code asks for files from / at runtime. Its assets keep those paths and only its
// entry page moves to /<id>/. Every other game reads Vite's base setting, so its whole build lives in /<id>/.
const games = [
  { id: 'boxing', atRoot: true, notices: { 'CREDITS.txt': 'CREDITS.md' } },
  {
    id: 'fighter',
    notices: {
      'anton-LICENSE.txt': 'node_modules/@fontsource/anton/LICENSE',
      'barlow-condensed-LICENSE.txt': 'node_modules/@fontsource/barlow-condensed/LICENSE',
    },
  },
  { id: 'racing', notices: { 'CREDITS.txt': 'CREDITS.md' } },
  { id: 'rts' },
  { id: 'shooter' },
  { id: 'sniper', notices: { 'CREDITS.txt': 'CREDITS.md' } },
  { id: 'snowboard', notices: { 'CREDITS.txt': 'CREDITS.md' } },
  { id: 'towers' },
]

function add(source, target, id) {
  if (existsSync(target) && !readFileSync(target).equals(readFileSync(source))) {
    throw new Error(`Asset collision: ${id} has a different file for /${relative(dist, target).replaceAll('\\', '/')}`)
  }
  mkdirSync(dirname(target), { recursive: true })
  cpSync(source, target)
}

if (!process.env.npm_execpath) throw new Error('Run this with "npm run build".')
rmSync(dist, { recursive: true, force: true })
cpSync(join(root, 'site'), dist, { recursive: true })

for (const { id, atRoot, notices = {} } of games) {
  const cwd = resolve(root, '..', `awesome-${id}`)
  const npm = (...args) =>
    execFileSync(process.execPath, [process.env.npm_execpath, ...args], { cwd, stdio: 'inherit' })
  if (process.env.NETLIFY || !existsSync(join(cwd, 'node_modules/vite'))) npm('ci', '--include=dev')

  // Building straight into the portal leaves the game's own dist/ alone.
  const out = join(dist, id)
  npm('run', 'build', '--', `--base=${atRoot ? '/' : `/${id}/`}`, `--outDir=${relative(cwd, out)}`, '--emptyOutDir')

  if (atRoot) {
    for (const entry of readdirSync(out, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile()) continue
      const source = join(entry.parentPath, entry.name)
      const path = relative(out, source)
      if (path !== 'index.html') add(source, join(dist, path), id)
    }
    for (const name of readdirSync(out)) {
      if (name !== 'index.html') rmSync(join(out, name), { recursive: true })
    }
  }
  for (const [name, from] of Object.entries(notices)) add(join(cwd, from), join(out, name), id)
  if (!existsSync(join(out, 'index.html'))) throw new Error(`${id} did not produce an index.html`)
}
