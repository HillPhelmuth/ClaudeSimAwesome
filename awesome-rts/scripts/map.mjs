// Draws maps as pictures: node scripts/map.mjs [id ...]  ->  .shots/map-<id>.png
import fs from 'node:fs'
import zlib from 'node:zlib'
import { ALL_MAPS, mapById } from '../src/maps/index.js'

const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1 } return ~c >>> 0 }
const chunk = (t, d) => { const h = Buffer.alloc(8); h.writeUInt32BE(d.length); h.write(t, 4, 'latin1'); const e = Buffer.alloc(4); e.writeUInt32BE(crc(Buffer.concat([h.subarray(4), d]))); return Buffer.concat([h, d, e]) }
export function png(W, H, rgb) { const raw = Buffer.alloc(H * (W * 3 + 1)); for (let y = 0; y < H; y++) Buffer.from(rgb.buffer, rgb.byteOffset + y * W * 3, W * 3).copy(raw, y * (W * 3 + 1) + 1); const h = Buffer.alloc(13); h.writeUInt32BE(W, 0); h.writeUInt32BE(H, 4); h[8] = 8; h[9] = 2; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]) }
const ids = process.argv.slice(2); fs.mkdirSync('.shots', { recursive: true })
for (const id of ids.length ? ids : ALL_MAPS) {
  const m = mapById(id), K = 6, W = m.W * K, H = m.H * K, a = new Uint8Array(W * H * 3), set = (x, y, c) => { if (x >= 0 && y >= 0 && x < W && y < H) a.set(c, (y * W + x) * 3) }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const cx = Math.floor(x / K), cz = Math.floor(y / K), i = cz * m.W + cx, k = m.kind[i], l = m.lvl[i]; let c = k === 4 ? [25, 28, 36] : k === 1 ? [60, 62, 76] : k === 2 ? [40, 90, 130] : k === 3 ? [90, 140, 160] : [120 + l * 45, 125 + l * 42, 120 + l * 45]; if (k === 0 && m.grass[i] > 55) c = [c[0] - 25, c[1] + 12, c[2] - 45]; if (m.tree[i] && (x + y) % 3) c = [28, 80, 54]; if ((x % (K * 10) === 0 || y % (K * 10) === 0) && (x + y) % 2) c = c.map((v) => v * 0.8); set(x, y, c) }
  for (const b of m.bridges) for (const c of b.cells) for (let y = 1; y < K; y++) for (let x = 1; x < K; x++) set((c % m.W) * K + x, Math.floor(c / m.W) * K + y, [150, 105, 60])
  const dot = (e, r, c) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) set(Math.round(e.x / 2 * K + x), Math.round(e.z / 2 * K + y), c) }
  for (const s of m.slabs) for (let i = 0; i < 20; i++) dot({ x: s.x + s.dx * s.len * i / 20, z: s.z + s.dz * s.len * i / 20 }, 3, [240, 240, 255])
  for (const n of m.nodes) dot(n, 10, n.k === 'iron' ? [235, 130, 60] : [10, 10, 10]); for (const v of m.vents) { dot(v, 14, [255, 90, 30]); dot(v, 8, [90, 30, 20]) } for (const t of m.towns) dot(t, 13, [255, 225, 120]); m.starts.forEach((s, i) => dot(s, 24, [[242, 162, 44], [47, 155, 224], [91, 194, 54], [216, 69, 62]][i]))
  fs.writeFileSync(`.shots/map-${id}.png`, png(W, H, a))
}
