// Prepares skin textures: body maps, a dedicated high-resolution head map, and small parts (eyes, lashes, brows, teeth).
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
const ROOT = path.resolve(import.meta.dirname, '../..'), P = path.join(ROOT, 'assets-src/packs'), OUT = path.join(ROOT, 'public/assets/tex')
fs.mkdirSync(OUT, { recursive: true })
const S = {
  drazen: { col: 'system/skins/middleage_caucasian_male/middleage_lightskinned_male_diffuse', eye: 'grey_eye', brow: '009', relief: 1.5 },
  vale: { col: 'system/skins/young_african_male/young_darkskinned_male_diffuse', eye: 'brown_eye', brow: '001', relief: 2.6 },
}
// Recovers pores, creases and stubble relief from the photo itself and layers it over the sculpted normal map.
async function headNormal(colFile, norFile, box, relief, out) {
  const N = 2048, grey = await sharp(colFile).flatten().extract(box).resize(N, N, { kernel: 'lanczos3', fit: 'fill' }).greyscale().raw().toBuffer()
  const blur = await sharp(grey, { raw: { width: N, height: N, channels: 1 } }).blur(9).raw().toBuffer({ resolveWithObject: true })
  const { data: base, info } = await sharp(norFile).removeAlpha().extract(box).resize(N, N, { kernel: 'cubic', fit: 'fill' }).raw().toBuffer({ resolveWithObject: true })
  const ch = blur.info.channels, H = new Float32Array(N * N)
  for (let i = 0; i < N * N; i++) H[i] = ((grey[i] - blur.data[i * ch]) / (30 + blur.data[i * ch])) * relief
  const res = Buffer.alloc(N * N * 3), h = (x, y) => H[Math.min(N - 1, Math.max(0, y)) * N + Math.min(N - 1, Math.max(0, x))]
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * info.channels
    const nx = base[i] / 127.5 - 1 + (h(x - 1, y) - h(x + 1, y)), ny = base[i + 1] / 127.5 - 1 + (h(x, y + 1) - h(x, y - 1)), k = 1 / Math.hypot(nx, ny, 1), o = (y * N + x) * 3
    res[o] = (nx * k + 1) * 127.5; res[o + 1] = (ny * k + 1) * 127.5; res[o + 2] = (k + 1) * 127.5
  }
  await sharp(res, { raw: { width: N, height: N, channels: 3 } }).webp({ quality: 92 }).toFile(out)
}
for (const [n, s] of Object.entries(S)) {
  const M = path.join(P, 'skins02/skins/mindfront_skin_male_african_middleage/skin_male_african_middleage')
  const f = (k) => (k === 'col' ? path.join(P, `${s.col}.png`) : `${M}_${k === 'nor' ? 'NRM' : 'SPEC'}.png`)
  const meta = JSON.parse(fs.readFileSync(path.join(ROOT, `public/assets/${n}.json`), 'utf8')), [u0, v0, u1, v1] = meta.headUV
  const W = 2048, box = { left: Math.round(u0 * W), top: Math.round((1 - v1) * W), width: Math.round((u1 - u0) * W), height: Math.round((v1 - v0) * W) }
  box.width = Math.min(box.width, W - box.left)
  const jobs = []
  for (const k of ['col', 'nor', 'spc']) {
    const q = k === 'nor' ? 92 : 88
    jobs.push(sharp(f(k)).flatten().resize(k === 'col' ? 2048 : 1536).webp({ quality: q }).toFile(path.join(OUT, `${n}_body_${k}.webp`)))
    // a projected photo skin, when present, replaces the head colour (see project-skin.js)
    if (k === 'col' && fs.existsSync(path.join(ROOT, `assets-src/faces/${n}_head.png`))) jobs.push(sharp(path.join(ROOT, `assets-src/faces/${n}_head.png`)).webp({ quality: 92 }).toFile(path.join(OUT, `${n}_head_col.webp`)))
    else if (k === 'nor') jobs.push(headNormal(f('col'), f('nor'), box, s.relief, path.join(OUT, `${n}_head_nor.webp`)))
    else jobs.push(sharp(f(k)).removeAlpha().extract(box).resize(2048, 2048, { kernel: 'lanczos3', fit: 'fill' }).webp({ quality: q }).toFile(path.join(OUT, `${n}_head_${k}.webp`)))
  }
  jobs.push(sharp(path.join(P, 'system/eyes/materials', `${s.eye}.png`)).resize(1024, 1024).webp({ quality: 92 }).toFile(path.join(OUT, `${n}_eye.webp`)))
  jobs.push(sharp(path.join(P, `system/eyebrows/eyebrow${s.brow}/eyebrow${s.brow}.png`)).resize(512, 512).webp({ quality: 92 }).toFile(path.join(OUT, `${n}_brow.webp`)))
  await Promise.all(jobs)
}
await sharp(path.join(P, 'system/eyelashes/eyelashes02/eyelashes02.png')).resize(512, 512).webp({ quality: 92 }).toFile(path.join(OUT, 'lash.webp'))
await sharp(path.join(P, 'system/teeth/teeth_base/teeth.png')).resize(512, 512).webp({ quality: 88 }).toFile(path.join(OUT, 'teeth.webp'))
await sharp(path.join(P, 'system/tongue/tongue01/tongue01_diffuse.png')).resize(256, 256).webp({ quality: 85 }).toFile(path.join(OUT, 'tongue.webp'))
console.log('skins ready')
