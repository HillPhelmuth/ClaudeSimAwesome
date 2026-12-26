// Downloads Poly Haven (CC0) texture sets, then packs them for the game.
// Textures become <name>_col.webp (colour) and <name>_nrh.webp (normal x, normal y, roughness).
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const ROOT = path.resolve(import.meta.dirname, '../..')
const RAW = path.join(ROOT, 'assets-src/polyhaven')
const TEX = path.join(ROOT, 'public/assets/tex')
for (const d of [RAW, TEX]) fs.mkdirSync(d, { recursive: true })

// name: [Poly Haven id, packed size, source resolution]
const SETS = {
  asphalt: ['asphalt_track', 1024, '2k'],
  asphalt2: ['worn_asphalt', 1024, '1k'],
  grass: ['withered_grass', 1024, '1k'],
  scrub: ['sparse_grass', 1024, '1k'],
  dirt: ['dry_ground_01', 1024, '1k'],
  gravel: ['sandy_gravel', 1024, '1k'],
  rock: ['cliff_side', 1024, '1k'],
  concrete: ['concrete_floor_worn_001', 1024, '1k'],
  bark: ['jolcham_oak_bark_01', 512, '1k'],
  leather: ['fabric_leather_02', 512, '1k'],
  cloth: ['denim_fabric', 512, '1k'],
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

async function texture(name, [id, size, res]) {
  const files = await (await fetch(`https://api.polyhaven.com/files/${id}`, H)).json()
  const pick = async (key, tag) => {
    const url = files[key]?.[res]?.jpg?.url
    return url ? get(url, path.join(RAW, `${id}_${tag}_${res}.jpg`)) : null
  }
  const [col, nor, rgh] = await Promise.all([pick('Diffuse', 'col'), pick('nor_gl', 'nor'), pick('Rough', 'rgh')])
  if (!col || !nor) throw new Error(`${name}: ${id} has no colour or normal map (${Object.keys(files).join(' ')})`)
  await sharp(col).resize(size, size).webp({ quality: 84 }).toFile(path.join(TEX, `${name}_col.webp`))
  const n = await sharp(nor).resize(size, size).removeAlpha().raw().toBuffer()
  const r = rgh ? await sharp(rgh).resize(size, size).greyscale().raw().toBuffer() : null
  const step = r ? r.length / (size * size) : 1
  for (let i = 0; i < size * size; i++) n[i * 3 + 2] = r ? r[i * step] : 200
  await sharp(n, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: 90 }).toFile(path.join(TEX, `${name}_nrh.webp`))
  const s = await sharp(col).stats()
  console.log('ok', name.padEnd(11), id.padEnd(26), 'mean colour', s.channels.slice(0, 3).map((c) => Math.round(c.mean)).join(' '))
}

const done = await Promise.allSettled(Object.entries(SETS).map(([n, s]) => texture(n, s)))
for (const d of done) if (d.status === 'rejected') { console.error('FAILED', d.reason.message); process.exitCode = 1 }
