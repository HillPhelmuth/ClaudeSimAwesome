// Draws the road straightened out: lidar intensity on the left, aerial photo on the right, 30 m either side.
// node scripts/track/strip.js laguna
import sharp from 'sharp'
import { PLACES, centre, loadGrid } from './survey.js'
import { extract } from './extract.js'
import { Locator, normals } from './line.js'

const id = process.argv[2], P = PLACES[id]
const line = centre(id), N = normals(line, P.loop), L = new Locator(line, N, P.loop)
console.log('length', line.length, 'm')
const t0 = Date.now()
const E = await extract(id, line), A = E.pts, n = A.length / 5
console.log('tiles', E.tiles, 'points', E.total, 'near road', n, `${Date.now() - t0} ms`, 'coordinate error under', E.worst.toFixed(4), 'm')
const W = 160, H = line.length, sum = new Float32Array(W * H), cnt = new Uint16Array(W * H), px = 0.25
for (let i = 0; i < A.length; i += 5) {
  if (P.loop && A[i + 3] % 100 !== 2) continue
  const q = L.locate(A[i], A[i + 2], 24)
  if (!q || Math.abs(q[1]) > 19.9) continue
  const k = (Math.floor(q[0]) % H) * W + Math.floor(q[1] / px + W / 2)
  sum[k] += A[i + 4]; cnt[k]++
}
const photo = await loadGrid(id, 'photo'), out = Buffer.alloc(W * 2 * H * 3)
const vals = [...sum].map((s, k) => (cnt[k] ? s / cnt[k] : NaN)).filter(Number.isFinite).sort((a, b) => a - b), top = vals[Math.floor(vals.length * 0.97)]
console.log('ground points per m2', (cnt.reduce((a, b) => a + b, 0) / (H * 40)).toFixed(2), 'intensity 3/50/97%', vals[Math.floor(vals.length * 0.03)], vals[vals.length >> 1], top)
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  let s = 0, n = 0
  for (let b = -3; b <= 3; b++) for (let a = -1; a <= 1; a++) { const y = j + b, x = i + a; if (y >= 0 && y < H && x >= 0 && x < W) { s += sum[y * W + x]; n += cnt[y * W + x] } }
  const v = n ? Math.min(255, (s / n / top) * 255) : 0, o = (j * W * 2 + (W - 1 - i)) * 3
  out[o] = out[o + 1] = out[o + 2] = v
  const d = (i - W / 2 + 0.5) * px, x = line[j][0] + N[j][0] * d, z = line[j][1] + N[j][1] * d
  const u = Math.round((x - photo.x0) / photo.res), w = Math.round((z - photo.z0) / photo.res), q = (w * photo.w + u) * 3, r = (j * W * 2 + W + (W - 1 - i)) * 3
  for (let c = 0; c < 3; c++) out[r + c] = photo.data[q + c]
}
// lay the long strip out in columns, travel running upwards
const cols = 6, h = Math.ceil(H / cols)
const strip = sharp(out, { raw: { width: W * 2, height: H, channels: 3 } })
const parts = await Promise.all(Array.from({ length: cols }, async (_, c) => ({ left: c * (W * 2 + 8), top: 0, input: await strip.clone().extract({ left: 0, top: c * h, width: W * 2, height: Math.min(h, H - c * h) }).png().toBuffer() })))
await sharp({ create: { width: cols * (W * 2 + 8), height: h, channels: 3, background: '#b00' } }).composite(parts).jpeg({ quality: 88 }).toFile(`.shots/${id}_strip.jpg`)
