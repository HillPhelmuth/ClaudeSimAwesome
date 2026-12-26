// Serves the built game and the shared mountain. `npm start` listens on this computer; add --lan to let your network in.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { attach } from './relay.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist'), lan = process.argv.includes('--lan'), port = Number(process.env.PORT ?? 5201)
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.bin': 'application/octet-stream', '.wasm': 'application/wasm', '.woff2': 'font/woff2' }
if (!fs.existsSync(path.join(root, 'index.html'))) { console.error('There is no build yet. Run "npm run build" first.'); process.exit(1) }
const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return } let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname) } catch { res.writeHead(400).end(); return } if (p.includes('\0')) { res.writeHead(400).end(); return }
  const file = path.resolve(root, `.${p === '/' ? '/index.html' : p}`); if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return }
  fs.stat(file, (e, s) => { if (e || !s.isFile()) { res.writeHead(404).end('Not found'); return } res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'content-length': s.size, 'x-content-type-options': 'nosniff', 'cache-control': p.startsWith('/assets/') && /-[\w-]{8,}\./.test(p) ? 'public, max-age=31536000, immutable' : 'no-cache' }); if (req.method === 'HEAD') res.end(); else fs.createReadStream(file).pipe(res) })
})
attach(server, { log: (m) => console.log(m) }); server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is already in use. Set PORT to another number.` : e.message); process.exit(1) })
server.listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => { console.log(`Awesome Snowboard: http://localhost:${port}`); if (lan) for (const l of Object.values(os.networkInterfaces()).flat()) if (l.family === 'IPv4' && !l.internal) console.log(`On your network:   http://${l.address}:${port}`) })
