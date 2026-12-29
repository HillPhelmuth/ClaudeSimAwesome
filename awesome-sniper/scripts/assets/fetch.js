// Downloads the raw sources into assets-src: Poly Haven scans (CC0) and CMU motion capture.
// Usage: node scripts/assets/fetch.js [models|big|textures|mocap]   Files already there are skipped.
import fs from 'node:fs'
import path from 'node:path'

const SRC = path.resolve(import.meta.dirname, '../../assets-src'), H = { headers: { 'User-Agent': 'asset-fetch/1.0' } }
export const BIG = ['fir_tree_01', 'pine_tree_01']
export const MODELS = [
  'fir_sapling_medium', 'pine_sapling_small', 'fir_sapling', 'grass_medium_01', 'grass_medium_02', 'grass_bermuda_01', 'fern_02', 'nettle_plant', 'shrub_02', 'shrub_03', 'shrub_04', 'weed_plant_02', 'dandelion_01', 'moss_01',
  'rock_moss_set_01', 'rock_moss_set_02', 'boulder_01', 'stone_01', 'rock_07', 'rock_09', 'tree_stump_01', 'tree_stump_02', 'dead_tree_trunk', 'dead_tree_trunk_02', 'dry_branches_medium_01',
  'wooden_military_crate', 'old_military_crate', 'metal_jerrycan_green', 'Barrel_01', 'concrete_road_barrier', 'ammo_box', 'covered_car', 'bolt_action_rifle_7_62',
]
export const TEXTURES = {
  forest: 'forrest_ground_01', needles: 'forest_ground_04', leaves: 'forest_leaves_03', grass: 'leafy_grass', meadow: 'sparse_grass', dry: 'withered_grass', mud: 'brown_mud_leaves_01', road: 'rocky_trail', gravel: 'gravel_floor_02',
  scree: 'rocky_terrain_02', rock: 'rock_face_03', cliff: 'cliff_side', moss: 'mossy_rock', river: 'river_small_rocks', concrete: 'concrete_wall_006', plaster: 'worn_mossy_plasterwall', stone: 'mossy_stone_wall', planks: 'weathered_brown_planks', shingle: 'roof_slates_02',
  iron: 'corrugated_iron_03', rooftile: 'clay_roof_tiles_02', brick: 'mossy_brick', cloth: 'rough_linen', canvas: 'denim_fabric', bark: 'pine_bark', metal: 'green_metal_rust', rust: 'rusty_metal_02', leather: 'fabric_leather_02',
}
async function get(url, file, size) {
  if (fs.existsSync(file) && (!size || fs.statSync(file).size === size)) return 0
  fs.mkdirSync(path.dirname(file), { recursive: true })
  for (let k = 0; ; k++) try {
    const r = await fetch(url, H); if (!r.ok) throw Object.assign(new Error(`${r.status} ${url}`), { final: r.status === 404 })
    const out = fs.createWriteStream(file + '.part'); let n = 0; for await (const c of r.body) { n += c.length; if (!out.write(c)) await new Promise((ok) => out.once('drain', ok)) } await new Promise((ok) => out.end(ok)); fs.renameSync(file + '.part', file); return n
  } catch (e) { if (e.final || k > 3) throw e; await new Promise((ok) => setTimeout(ok, 1500 * (k + 1))) }
}
async function model(id, res = '2k') {
  const d = path.join(SRC, 'models', id), j = await (await fetch(`https://api.polyhaven.com/files/${id}`, H)).json(), g = (j.gltf?.[res] ?? j.gltf?.['1k'])?.gltf; if (!g) throw new Error(`${id}: no gltf`)
  let n = await get(g.url, path.join(d, `${id}.gltf`), g.size); for (const [f, v] of Object.entries(g.include ?? {})) n += await get(v.url, path.join(d, f), v.size)
  for (const k of Object.keys(j)) if (/alpha|mask/i.test(k)) { const f = j[k]['2k']?.png ?? j[k]['2k']?.jpg; if (f) n += await get(f.url, path.join(d, 'textures', path.basename(f.url)), f.size) } // cut-outs, which the gltf leaves out
  return n
}
async function texture(name, id) {
  const j = await (await fetch(`https://api.polyhaven.com/files/${id}`, H)).json(); let n = 0
  for (const [key, tag] of [['Diffuse', 'col'], ['nor_gl', 'nor'], ['Rough', 'rgh'], ['Displacement', 'dsp'], ['AO', 'ao']]) { const f = j[key]?.['2k']?.jpg ?? j[key]?.['2k']?.png; if (f) n += await get(f.url, path.join(SRC, 'textures', `${name}_${tag}${path.extname(f.url)}`), f.size) } if (!n && !fs.existsSync(path.join(SRC, 'textures', `${name}_col.jpg`))) throw new Error(`${name}: ${id} not found`); return n
}
export const MOCAP = (process.env.TRIALS ?? '').split(',').filter(Boolean)
const mocap = (t) => { const s = t.split('_')[0]; return get(`https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/data/${s.padStart(3, '0')}/${t}.bvh`, path.join(SRC, 'mocap', `${t}.bvh`)) }
async function pool(jobs, k) { const q = [...jobs]; let bad = 0; await Promise.all(Array.from({ length: k }, async () => { while (q.length) { const [n, f] = q.shift(); try { const b = await f(); console.log('ok', n, b ? (b / 1e6).toFixed(1) + ' MB' : 'kept') } catch (e) { bad++; console.log('FAILED', n, e.message) } } })); if (bad) process.exitCode = 1 }
const what = process.argv[2]
if (process.argv[1] && import.meta.filename === path.resolve(process.argv[1])) {
  if (!what || what === 'textures') await pool(Object.entries(TEXTURES).map(([n, id]) => [n, () => texture(n, id)]), 5)
  if (!what || what === 'models') await pool(MODELS.map((m) => [m, () => model(m)]), 5)
  if (!what || what === 'mocap') await pool(MOCAP.map((m) => [m, () => mocap(m)]), 5)
  if (!what || what === 'big') await pool(BIG.map((m) => [m, () => model(m)]), 2)
}
