// Reads LAZ lidar tiles into flat arrays: UTM x, y, height, class, return number and intensity.
import fs from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { createLazPerf } = require('laz-perf')
let ready

export async function readLaz(file, keep = () => true) {
  const M = await (ready ??= createLazPerf()), buf = fs.readFileSync(file)
  const dv = new DataView(buf.buffer, buf.byteOffset), f64 = (o) => dv.getFloat64(o, true)
  const scale = [131, 139, 147].map(f64), off = [155, 163, 171].map(f64)
  const src = M._malloc(buf.length)
  M.HEAPU8.set(buf, src)
  const zip = new M.LASZip()
  zip.open(src, buf.length)
  const n = zip.getCount(), len = zip.getPointLength(), fmt = zip.getPointFormat(), at = M._malloc(len)
  const x = new Float64Array(n), y = new Float64Array(n), z = new Float32Array(n)
  const cls = new Uint8Array(n), last = new Uint8Array(n), amp = new Uint16Array(n)
  let k = 0, view = null
  for (let i = 0; i < n; i++) {
    zip.getPoint(at)
    if (view?.buffer !== M.HEAPU8.buffer) view = new DataView(M.HEAPU8.buffer, at, len)
    const X = view.getInt32(0, true) * scale[0] + off[0], Y = view.getInt32(4, true) * scale[1] + off[1]
    const c = fmt >= 6 ? view.getUint8(16) : view.getUint8(15) & 31
    if (!keep(X, Y, c)) continue
    const r = view.getUint8(14)
    x[k] = X; y[k] = Y; z[k] = view.getInt32(8, true) * scale[2] + off[2]; cls[k] = c
    last[k] = fmt >= 6 ? +((r & 15) === r >> 4) : +((r & 7) === ((r >> 3) & 7))
    amp[k++] = view.getUint16(12, true)
  }
  zip.delete(); M._free(at); M._free(src)
  const cut = (a) => a.subarray(0, k)
  return { n: k, total: n, fmt, scale, off, x: cut(x), y: cut(y), z: cut(z), cls: cut(cls), last: cut(last), amp: cut(amp) }
}

// The coordinate system note stored in the file, so units are never guessed.
export function lazWkt(file) {
  const b = fs.readFileSync(file).subarray(0, 8000).toString('latin1')
  return b.match(/(COMPD_CS|PROJCS|PROJCRS|COMPOUNDCRS)[\x20-\x7e]{20,3000}/)?.[0] ?? null
}
