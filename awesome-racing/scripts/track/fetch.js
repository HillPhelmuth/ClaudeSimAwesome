// Downloads the survey data for one place: elevation, aerial photo, centreline and lidar tiles.
// Usage: node scripts/track/fetch.js laguna [--no-lidar]
// Files already on disk are kept, so a stopped run picks up where it left off.
import fs from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { PLACES, utmBox } from './places.js'

const id = process.argv[2], P = PLACES[id]
if (!P) throw new Error(`Unknown place "${id}". Try: ${Object.keys(PLACES).join(', ')}`)
const RAW = path.resolve(import.meta.dirname, '../../assets-src/track', id)
fs.mkdirSync(path.join(RAW, 'lidar'), { recursive: true })
const H = { headers: { 'User-Agent': 'asset-fetch/1.0' } }
const DEM = 'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer'
const PHOTO = 'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer'

const TIFF = 'format=tiff&pixelType=F32&noData=-9999&interpolation=RSP_BilinearInterpolation'

async function retry(what, fn) {
  for (let i = 0; ; i++) {
    try { return await fn() } catch (e) {
      if (i === 7) throw new Error(`${what}: ${e.message}`, { cause: e })
      await new Promise((ok) => setTimeout(ok, Math.min(60000, 2000 * 2 ** i)))
    }
  }
}
async function save(url, file) {
  if (fs.existsSync(file)) return
  await retry(path.basename(file), async () => {
    const r = await fetch(url, H)
    if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`)
    await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(`${file}.part`))
    fs.renameSync(`${file}.part`, file)
  })
  console.log('saved', path.basename(file), `${(fs.statSync(file).size / 1e6).toFixed(1)} MB`)
}
const json = (url, o) => retry(new URL(url).host, async () => {
  const r = await fetch(url, { ...H, ...o })
  if (!r.ok) throw new Error(`${r.status}`)
  return r.json()
})

// ArcGIS image services hand out at most a few thousand pixels at a time, so large areas come as tiles.
function cover(res, name, ext, [x0, y0, x1, y1] = utmBox(P.box)) {
  const step = 2000 * res, list = []
  for (let y = y0, j = 0; y < y1; y += step, j++) for (let x = x0, i = 0; x < x1; x += step, i++) list.push({ file: `${name}_${i}_${j}.${ext}`, x, y, w: Math.round((Math.min(x1, x + step) - x) / res), h: Math.round((Math.min(y1, y + step) - y) / res), res })
  return list
}
async function windows(service, list, query) {
  for (const { file, x, y, w, h, res } of list) {
    const f = path.join(RAW, file); if (fs.existsSync(f)) continue
    const o = await json(`${service}/exportImage?bbox=${x},${y},${x + w * res},${y + h * res}&bboxSR=${P.epsg}&imageSR=${P.epsg}&size=${w},${h}&${query}&f=json`)
    if (!o.href) throw new Error(`${file}: ${JSON.stringify(o).slice(0, 200)}`)
    await save(o.href, f)
  }
}
// the hills on the horizon, much coarser
async function far() {
  const [x0, y0, x1, y1] = utmBox(P.box), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, h = 8192, box = [cx - h, cy - h, cx + h, cy + h]
  const list = cover(32, 'far', 'tif', box); await windows(DEM, list, TIFF)
  fs.writeFileSync(path.join(RAW, 'far.json'), JSON.stringify({ box, far: list }, null, 1))
}
async function centreline() {
  const file = path.join(RAW, 'osm.json')
  if (fs.existsSync(file)) return
  const [w, s, e, n] = P.box
  const body = new URLSearchParams({ data: `[out:json][timeout:60];(way${P.osm}(${s},${w},${n},${e});way["building"](${s},${w},${n},${e});way["barrier"](${s},${w},${n},${e}););out tags geom;` })
  const o = await json('https://overpass-api.de/api/interpreter', { method: 'POST', body })
  fs.writeFileSync(file, JSON.stringify(o))
  console.log('saved osm.json', o.elements.length, 'ways')
}
async function lidar() {
  const o = await json(`https://tnmaccess.nationalmap.gov/api/v1/products?max=100&datasets=${encodeURIComponent('Lidar Point Cloud (LPC)')}&bbox=${P.lidarBox}`)
  let tiles = o.items.filter((t) => t.title.includes(P.lidar))
  if (P.corridor) { // only the tiles the road runs through
    const osm = JSON.parse(fs.readFileSync(path.join(RAW, 'osm.json'))), road = osm.elements.filter((e) => e.tags?.highway).flatMap((e) => e.geometry), m = P.corridor / 111000
    tiles = tiles.filter(({ boundingBox: b }) => road.some((p, i) => { const q = road[i + 1] ?? p; for (let k = 0; k < 8; k++) { const x = p.lon + ((q.lon - p.lon) * k) / 8, y = p.lat + ((q.lat - p.lat) * k) / 8; if (Math.hypot(q.lon - p.lon, q.lat - p.lat) > 0.01 && k) return false; if (x > b.minX - m && x < b.maxX + m && y > b.minY - m && y < b.maxY + m) return true } return false }))
  }
  const total = tiles.reduce((a, t) => a + t.sizeInBytes, 0) / 1e6
  console.log(`${tiles.length} lidar tiles, ${total.toFixed(0)} MB`)
  if (total > P.lidarMax) throw new Error(`lidar would be ${total.toFixed(0)} MB, over the ${P.lidarMax} MB limit in places.js`)
  const queue = [...tiles]
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let t; (t = queue.shift());) await save(t.downloadLazURL ?? t.downloadURL, path.join(RAW, 'lidar', `${t.title.split(' ').at(-1)}.laz`))
  }))
}

const dem = cover(P.dem ?? 1, 'dem', 'tif'), photo = cover(P.photo, 'photo', 'jpg')
fs.writeFileSync(path.join(RAW, 'windows.json'), JSON.stringify({ box: utmBox(P.box), dem, photo }, null, 1))
if (process.argv.includes('--plan')) process.exit()
const jobs = [
  windows(DEM, dem, TIFF),
  windows(PHOTO, photo, 'format=jpg&compressionQuality=92&bandIds=0,1,2'),
  centreline(),
  far(),
]
if (!process.argv.includes('--no-lidar')) jobs.push(jobs[2].then(lidar)) // the centreline decides which tiles are needed
const done = await Promise.allSettled(jobs)
for (const d of done) if (d.status === 'rejected') { console.error('FAILED', d.reason.message); process.exitCode = 1 }
