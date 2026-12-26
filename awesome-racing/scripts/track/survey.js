// Loads one place's raw survey data into plain arrays, in local metres.
// Local axes match the game: x east, z south, y up. UTM = (cx + x, cy - z).
import fs from 'node:fs'
import path from 'node:path'
import { fromFile } from 'geotiff'
import sharp from 'sharp'
import { PLACES, lambert, utm } from './places.js'
import { blur, resample, stitch } from './line.js'

export const rawDir = (id) => path.resolve(import.meta.dirname, '../../assets-src/track', id)

export async function loadGrid(id, kind) {
  const RAW = rawDir(id), W = JSON.parse(fs.readFileSync(path.join(RAW, kind === 'far' ? 'far.json' : 'windows.json'))), list = W[kind], res = list[0].res
  const [x0, y0, x1, y1] = W.box, w = Math.round((x1 - x0) / res), h = Math.round((y1 - y0) / res), ch = kind === 'photo' ? 3 : 1
  const out = ch === 3 ? new Uint8Array(w * h * 3) : new Float32Array(w * h)
  for (const t of list) {
    const file = path.join(RAW, t.file)
    const px = ch === 3 ? await sharp(file).removeAlpha().raw().toBuffer() : (await (await (await fromFile(file)).getImage()).readRasters())[0]
    const ox = Math.round((t.x - x0) / res), oy = h - Math.round((t.y - y0) / res) - t.h // rows run north to south
    for (let j = 0; j < t.h; j++) out.set(px.subarray(j * t.w * ch, (j + 1) * t.w * ch), ((j + oy) * w + ox) * ch)
  }
  return { w, h, res, x0: x0 - (x0 + x1) / 2, z0: (y0 + y1) / 2 - y1, data: out }
}

export function frame(id) {
  const [x0, y0, x1, y1] = JSON.parse(fs.readFileSync(path.join(rawDir(id), 'windows.json'))).box
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
  return { cx, cy, half: [(x1 - x0) / 2, (y1 - y0) / 2], toLocal: (X, Y) => [X - cx, cy - Y], geo: (lon, lat) => { const [X, Y] = utm(lon, lat); return [X - cx, cy - Y] } }
}

export function roads(id) {
  const F = frame(id), o = JSON.parse(fs.readFileSync(path.join(rawDir(id), 'osm.json')))
  return o.elements.map((e) => ({ id: e.id, tags: e.tags ?? {}, pts: e.geometry.map((g) => F.geo(g.lon, g.lat)) }))
}

// The map's own centreline at one point per metre, smoothed a little. Open roads are cut to the stretch we use and always run the same way.
export function centre(id, ways = roads(id)) {
  const P = PLACES[id]; let l = stitch(ways.filter((r) => r.tags.highway && !/Pit/.test(r.tags.name ?? '')), P.loop)
  if (P.from) { const F = frame(id), near = ([lon, lat]) => { const [x, z] = F.geo(lon, lat); let b = 0, bd = 1e18; l.forEach((p, i) => { const d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < bd) { bd = d; b = i } }); return b }; l = resample(l, 1, false); let a = near(P.from), b = near(P.to); if (a > b) { l.reverse(); a = l.length - 1 - a; b = l.length - 1 - b } l = l.slice(a, b + 1) }
  return blur(resample(l, 1, P.loop), 3, P.loop)
}

// How to turn one tile's raw numbers into UTM metres. Tiles come in metres or in California State Plane feet.
export function tileFrame(wkt) {
  if (/UTM zone 10N/i.test(wkt)) return { map: (X, Y) => [X, Y], rise: 1 }
  const par = (k) => +wkt.match(new RegExp(`PARAMETER\\["${k}",\\s*([-\\d.]+)`, 'i'))?.[1], proj = wkt.slice(0, wkt.search(/VERT_CS/) > 0 ? wkt.search(/VERT_CS/) : undefined)
  const units = [...proj.matchAll(/UNIT\["([^"]+)",\s*([\d.eE-]+)/g)].filter((u) => !/degree/i.test(u[1])), up = wkt.match(/VERT_CS[\s\S]*?UNIT\["([^"]+)",\s*([\d.eE-]+)/)
  if (!/Lambert_Conformal_Conic_2SP/i.test(wkt) || !units.length || !up) throw new Error(`unknown lidar coordinates: ${wkt.slice(0, 160)}`)
  const back = lambert({ lat0: par('latitude_of_origin'), lon0: par('central_meridian'), sp1: par('standard_parallel_1'), sp2: par('standard_parallel_2'), fe: par('false_easting'), fn: par('false_northing'), unit: +units[0][2] })
  return { map: (X, Y) => utm(...back(X, Y)), rise: +up[2] }
}

export { PLACES }
