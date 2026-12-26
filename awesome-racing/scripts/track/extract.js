// Boils the lidar tiles down once: every point within 30 m of the road, plus 1 m rasters of the highest return for finding trees.
// Tiles are decoded side by side in worker threads and the result is cached, so later bakes start in under a second.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { lazWkt, readLaz } from './laz.js'
import { frame, rawDir, tileFrame } from './survey.js'

const REACH = 30

if (!isMainThread) {
  const { file, F, w, h, mask } = workerData, near = new Uint8Array(mask), T = tileFrame(lazWkt(file) ?? '')
  const at = {}
  // within one tile the two map projections differ by a plain linear map, to a few millimetres
  const local = (X, Y) => {
    if (!at.o) {
      const s = 1500, o = T.map(X, Y), a = T.map(X + s, Y), b = T.map(X, Y + s)
      Object.assign(at, { X, Y, o, a: [(a[0] - o[0]) / s, (a[1] - o[1]) / s], b: [(b[0] - o[0]) / s, (b[1] - o[1]) / s] })
    }
    const u = X - at.X, v = Y - at.Y
    return [at.o[0] + at.a[0] * u + at.b[0] * v - F.cx, F.cy - at.o[1] - at.a[1] * u - at.b[1] * v]
  }
  const top = new Float32Array(w * h).fill(-9999), all = await readLaz(file), out = []
  let worst = 0
  for (let i = 0; i < all.n; i++) {
    const [x, z] = local(all.x[i], all.y[i]), c = all.cls[i], y = all.z[i] * T.rise
    if (i % 200000 === 0) { const t = T.map(all.x[i], all.y[i]); worst = Math.max(worst, Math.hypot(x - t[0] + F.cx, z - F.cy + t[1])) }
    const u = Math.floor(x + F.half[0]), v = Math.floor(z + F.half[1])
    if (u < 0 || v < 0 || u >= w || v >= h || c === 7 || c === 18) continue
    const k = u + v * w
    if (y > top[k]) top[k] = y
    if (near[k]) out.push(x, y, z, c + all.last[i] * 100, all.amp[i])
  }
  const pts = new Float32Array(out)
  parentPort.postMessage({ top, pts, worst, total: all.n }, [top.buffer, pts.buffer])
}

export async function extract(id, line) {
  const dir = path.join(rawDir(id), 'lidar'), files = fs.readdirSync(dir).filter((f) => f.endsWith('.laz')), F = frame(id)
  const w = F.half[0] * 2, h = F.half[1] * 2, cache = path.join(rawDir(id), 'near.bin'), stamp = JSON.stringify([files, w, h, REACH, line.length])
  if (fs.existsSync(cache)) {
    const b = fs.readFileSync(cache), n = b.readUInt32LE(0), head = JSON.parse(b.subarray(4, 4 + n)), at = 4 + n + ((4 - (n % 4)) % 4)
    if (head.stamp === stamp) {
      const copy = b.buffer.slice(b.byteOffset + at, b.byteOffset + b.length)
      return { ...head, w, h, x0: -F.half[0], z0: -F.half[1], top: new Float32Array(copy, 0, w * h), pts: new Float32Array(copy, w * h * 4) }
    }
  }
  const mask = new Uint8Array(new SharedArrayBuffer(w * h))
  for (const [x, z] of line) for (let v = -REACH; v <= REACH; v++) for (let u = -REACH; u <= REACH; u++) {
    if (u * u + v * v > REACH * REACH) continue
    const i = Math.floor(x + F.half[0]) + u, j = Math.floor(z + F.half[1]) + v
    if (i >= 0 && j >= 0 && i < w && j < h) mask[i + j * w] = 1
  }
  const top = new Float32Array(w * h).fill(-9999), parts = [], queue = [...files]
  let worst = 0, total = 0
  // each tile needs a few hundred MB while it is open, so no more than four at a time
  await Promise.all(Array.from({ length: Math.min(4, os.cpus().length) }, async () => {
    for (let f; (f = queue.shift());) {
      const r = await new Promise((ok, no) => {
        const k = new Worker(new URL(import.meta.url), { workerData: { file: path.join(dir, f), F: { cx: F.cx, cy: F.cy, half: F.half }, w, h, mask: mask.buffer } })
        k.once('message', ok); k.once('error', no)
      })
      if (r.worst > 0.05) throw new Error(`${f}: coordinate shortcut is off by ${r.worst.toFixed(3)} m`)
      for (let i = 0; i < top.length; i++) if (r.top[i] > top[i]) top[i] = r.top[i]
      parts.push([f, r.pts]); worst = Math.max(worst, r.worst); total += r.total
    }
  }))
  parts.sort((a, b) => (a[0] < b[0] ? -1 : 1)) // same order every time, whichever worker finished first
  const pts = new Float32Array(parts.reduce((a, p) => a + p[1].length, 0))
  parts.reduce((o, p) => (pts.set(p[1], o), o + p[1].length), 0)
  const head = { stamp, worst, total, tiles: files.length }, H = Buffer.from(JSON.stringify(head)), pad = Buffer.alloc((4 - (H.length % 4)) % 4), size = Buffer.alloc(4)
  size.writeUInt32LE(H.length)
  fs.writeFileSync(cache, Buffer.concat([size, H, pad, Buffer.from(top.buffer), Buffer.from(pts.buffer)]))
  return { ...head, w, h, x0: -F.half[0], z0: -F.half[1], top, pts }
}
