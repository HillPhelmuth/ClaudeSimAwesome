// Downloads Poly Haven (CC0) texture sets, then packs them for the game.
// Textures become <name>_col.webp (colour) and <name>_nrh.webp (normal x, normal y, roughness).
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const ROOT = path.resolve(import.meta.dirname, '../..')
const RAW = path.join(ROOT, 'assets-src/polyhaven')
const TEX = path.join(ROOT, 'public/assets/tex')
for (const d of [RAW, TEX]) fs.mkdirSync(d, { recursive: true })

// name: [Poly Haven id, packed size, source resolution, only this half: 'col' or 'nrh']
const SETS = {
  snow: ['snow_02', 1024, '1k'],
  snowfield: ['snow_field_aerial', 1024, '1k', 'nrh'],
  cliff: ['rock_face_03', 1024, '2k'],
  rock: ['rock_boulder_dry', 1024, '1k'],
  bark: ['pine_bark', 512, '1k'],
  planks: ['weathered_planks', 1024, '1k'],
  deck: ['wood_floor_deck', 512, '1k'],
  metal: ['metal_plate', 512, '1k'],
  painted: ['blue_metal_plate', 512, '1k'],
  corrugated: ['corrugated_iron_02', 512, '1k'],
  concrete: ['concrete_floor_worn_001', 1024, '1k'],
  plaster: ['white_plaster_02', 512, '1k'],
  brick: ['stone_brick_wall_001', 1024, '1k'],
  asphalt: ['asphalt_snow', 1024, '1k', 'col'],
  slate: ['roof_slates_02', 512, '1k'],
  nylon: ['denim_fabric', 512, '1k', 'nrh'],
}
const H = { headers: { 'User-Agent': 'asset-fetch/1.0' } }

async function get(url, file) {
  if (!fs.existsSync(file)) {
    const r = await fetch(url, H)
    if (!r.ok) throw new Error(`${r.status} ${url}`)
    fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()))
  }
  return file
}
async function texture(name, [id, size, res, half]) {
  const files = await (await fetch(`https://api.polyhaven.com/files/${id}`, H)).json()
  const pick = async (key, tag) => {
    const url = files[key]?.[res]?.jpg?.url
    return url ? get(url, path.join(RAW, `${id}_${tag}_${res}.jpg`)) : null
  }
  const [col, nor, rgh] = await Promise.all([pick('Diffuse', 'col'), pick('nor_gl', 'nor'), pick('Rough', 'rgh')])
  if (!col || !nor) return console.log('MISSING', name, id, Object.keys(files).join(' '))
  if (half !== 'nrh') await sharp(col).resize(size, size).webp({ quality: 82 }).toFile(path.join(TEX, `${name}_col.webp`))
  if (half === 'col') return console.log('ok', name, id)
  const n = await sharp(nor).resize(size, size).removeAlpha().raw().toBuffer()
  const r = rgh ? await sharp(rgh).resize(size, size).greyscale().raw().toBuffer() : null
  const rs = r ? r.length / (size * size) : 1
  for (let i = 0; i < size * size; i++) n[i * 3 + 2] = r ? r[i * rs] : 200
  await sharp(n, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: 90 }).toFile(path.join(TEX, `${name}_nrh.webp`))
  console.log('ok', name, id)
}
const jobs = Object.entries(SETS).map(([n, s]) => texture(n, s))
const done = await Promise.allSettled(jobs)
for (const d of done) if (d.status === 'rejected') { console.error('FAILED', d.reason.message); process.exitCode = 1 }
