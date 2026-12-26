// Packs the car's own detail maps: normal.xy in red and green, and roughness (or a cut-out mask) in blue.
// Source: Khronos CarConcept textures 0, 1, 4, 5, 6, 8, 9, 12 (CC BY 4.0). Pictures with logos (3, 10, 11) are never used.
import path from 'node:path'
import sharp from 'sharp'

const RAW = 'assets-src/car/tex', OUT = 'public/assets/tex', N = 512
const px = async (f, ch = 3) => sharp(path.join(RAW, f)).resize(N, N, { fit: 'fill' }).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true }).then(({ data, info }) => { const o = Buffer.alloc(N * N * ch); for (let i = 0; i < N * N; i++) for (let c = 0; c < ch; c++) o[i * ch + c] = data[i * info.channels + Math.min(c, info.channels - 1)]; return o })
const save = (n, b) => sharp(b, { raw: { width: N, height: N, channels: 3 } }).webp({ quality: 92 }).toFile(path.join(OUT, `${n}.webp`))
async function normal(name, n, blue) {
  const a = await px(n), b = typeof blue === 'number' ? null : await blue
  for (let i = 0; i < N * N; i++) a[i * 3 + 2] = b ? b[i] : blue
  return save(name, a)
}
const channel = (f, c) => px(f).then((d) => Buffer.from(Array.from({ length: N * N }, (_, i) => d[i * 3 + c])))
await Promise.all([normal('car_mech', '0.png', channel('1.png', 1)), normal('car_grain', '4.png', 200), normal('car_rib', '5.png', 200), normal('car_disc', '9.png', channel('8.png', 0)), normal('car_tread', '12.png', 210), px('6.png').then((b) => save('car_dash', b))])
