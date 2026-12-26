// Downloads Poly Haven (CC0) texture sets and packs them for the game: colour + normal + roughness as WebP.
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
const RAW = path.resolve(import.meta.dirname, '../../assets-src/polyhaven'), OUT = path.resolve(import.meta.dirname, '../../public/assets/tex')
fs.mkdirSync(RAW, { recursive: true }); fs.mkdirSync(OUT, { recursive: true })
const SETS = { leather: ['leather_white', 1024], canvas: ['rough_linen', 1024], satin: ['crepe_satin', 1024], concrete: ['concrete_floor_worn_001', 1024], metal: ['metal_plate_02', 512], vinyl: ['fabric_leather_02', 512], terry: ['terry_cloth', 512] }
const H = { headers: { 'User-Agent': 'asset-fetch/1.0' } }
await Promise.all(Object.entries(SETS).map(async ([name, [id, size]]) => {
  const files = await (await fetch(`https://api.polyhaven.com/files/${id}`, H)).json()
  for (const [key, tag] of [['Diffuse', 'col'], ['nor_gl', 'nor'], ['Rough', 'rgh']]) {
    const url = files[key]?.['1k']?.jpg?.url
    if (!url) { console.log('missing', id, key); continue }
    const raw = path.join(RAW, `${id}_${tag}.jpg`)
    if (!fs.existsSync(raw)) fs.writeFileSync(raw, Buffer.from(await (await fetch(url, H)).arrayBuffer()))
    await sharp(raw).resize(size, size).webp({ quality: tag === 'nor' ? 90 : 82 }).toFile(path.join(OUT, `${name}_${tag}.webp`))
  }
  console.log('ok', name)
}))
