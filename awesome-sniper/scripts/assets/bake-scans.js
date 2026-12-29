// Packs everything else that was scanned: ground and wall textures, small plants, grass cards, rocks, logs and crates.
// Usage: node scripts/assets/bake-scans.js [ground|walls|plants|solids]
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { MeshoptSimplifier } from 'meshoptimizer'
import { rng } from '../../src/sim/noise.js'
import { pixels, readModel } from './gltf.js'
import { Raster } from './raster.js'

const ROOT = path.resolve(import.meta.dirname, '../..'), RAW = path.join(ROOT, 'assets-src/textures'), OUT = path.join(ROOT, 'public/assets'), what = process.argv.slice(2), on = (k) => !what.length || what.includes(k)
await MeshoptSimplifier.ready; for (const d of ['tex', 'plants']) fs.mkdirSync(path.join(OUT, d), { recursive: true })
const webp = (buf, w, h, ch, file, q = 82) => sharp(buf, { raw: { width: w, height: h, channels: ch } }).webp({ quality: q, alphaQuality: 80, exact: true, effort: 5 }).toFile(path.join(OUT, file))

// colour with height in alpha, and normal x, normal y, roughness, openness
async function surface(name, size, { col, nor, rgh, dsp, ao }, dir = 'tex') {
  const c = await pixels(col, size), n = await pixels(nor, size), r = rgh ? await pixels(rgh, size, size, 1) : null, h = dsp ? await pixels(dsp, size, size, 1) : null, a = ao ? await pixels(ao, size, size, 1) : null, A = Buffer.alloc(size * size * 4), B = Buffer.alloc(size * size * 4); let lo = 255, hi = 0; if (h) for (const v of h) { if (v < lo) lo = v; if (v > hi) hi = v }
  for (let i = 0; i < size * size; i++) { A.set([c[i * 3], c[i * 3 + 1], c[i * 3 + 2], h ? 16 + ((h[i] - lo) / Math.max(1, hi - lo)) * 239 : 128], i * 4); B.set([n[i * 3], n[i * 3 + 1], r ? r[i] : 210, a ? Math.max(16, a[i]) : 255], i * 4) }
  await webp(A, size, size, 4, `${dir}/${name}.webp`); await webp(B, size, size, 4, `${dir}/${name}_n.webp`, 86)
}
const raw = (n) => Object.fromEntries(['col', 'nor', 'rgh', 'dsp', 'ao'].map((t) => [t, ['jpg', 'png'].map((e) => path.join(RAW, `${n}_${t}.${e}`)).find((f) => fs.existsSync(f))]))
const GROUND = ['forest', 'needles', 'grass', 'meadow', 'mud', 'road', 'gravel', 'scree', 'rock', 'cliff', 'moss', 'river'], WALLS = ['concrete', 'plaster', 'stone', 'planks', 'shingle', 'iron', 'rooftile', 'brick', 'metal', 'rust', 'bark', 'cloth', 'leather', 'canvas']
if (on('ground')) await Promise.all(GROUND.map((n) => surface(n, 1024, raw(n))))
if (on('walls')) await Promise.all(WALLS.map((n) => surface(n, 512, raw(n))))

// many small meshes in one file: head says where each begins
const pack = (list, file) => { let v = 0, i = 0; const head = list.map((m) => { const h = { name: m.name, layer: m.layer, v, nv: m.pos.length / 3, i, ni: m.idx.length, box: m.box, ...m.more }; v += h.nv; i += h.ni; return h }), J = Buffer.from(JSON.stringify(head)), pad = (4 - (J.length % 4)) % 4, L = Buffer.alloc(4); L.writeUInt32LE(J.length + pad); const cat = (k, T) => Buffer.concat(list.map((m) => Buffer.from(T.from(m[k]).buffer))); fs.writeFileSync(path.join(OUT, file), Buffer.concat([L, J, Buffer.alloc(pad, 32), cat('pos', Float32Array), cat('nor', Float32Array), cat('uv', Float32Array), cat('idx', Uint32Array)])); console.log(file, list.length, 'meshes', v, 'points', i / 3, 'triangles') }
function thin(prims, tris, name, layer, { err = 0.5, uvw = 0.6, shift = [0, 0, 0], more } = {}) {
  const all = prims.reduce((s, p) => s + p.idx.length / 3, 0), o = { name, layer, pos: [], nor: [], uv: [], idx: [], more }
  for (const p of prims) { const want = Math.max(6, Math.round((p.idx.length / 3 / all) * tris)) * 3; let idx = p.idx; if (want < idx.length) { [idx] = MeshoptSimplifier.simplifyWithAttributes(p.idx, p.pos, 3, p.uv, 2, [uvw, uvw], null, want, err); if (idx.length > want * 1.5) [idx] = MeshoptSimplifier.simplifySloppy(p.idx, p.pos, 3, null, want, 0.2) } const id = new Map(); for (const i of idx) { let q = id.get(i); if (q === undefined) { q = o.pos.length / 3; id.set(i, q); for (let c = 0; c < 3; c++) o.pos.push(p.pos[i * 3 + c] + shift[c] + (p.at?.[c] ?? 0)); o.nor.push(p.nor[i * 3], p.nor[i * 3 + 1], p.nor[i * 3 + 2]); o.uv.push(p.uv[i * 2], p.uv[i * 2 + 1]) } o.idx.push(q) } }
  const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; o.pos.forEach((v, i) => { b[i % 3] = Math.min(b[i % 3], v); b[(i % 3) + 3] = Math.max(b[(i % 3) + 3], v) }); o.box = b.map((v) => +v.toFixed(3)); return o
}
const whole = (M) => M.nodes.flatMap((n) => n.prims.map((p) => ({ ...p, at: n.at })))

if (on('plants')) {
  const LEAF = ['grass_medium_01', 'grass_medium_02', 'fern_02', 'nettle_plant', 'weed_plant_02', 'dandelion_01'], M = Object.fromEntries(LEAF.map((k) => [k, readModel(k)])), size = 2048, R = rng(12)
  for (const [i, k] of LEAF.entries()) { const m = M[k], s = 1024, c = await pixels(m.find('diff'), s), a = await pixels(m.find('alpha'), s, s, 1), n = await pixels(m.find('nor'), s), A = Buffer.alloc(s * s * 4), B = Buffer.alloc(s * s * 3); for (let q = 0; q < s * s; q++) { A.set([c[q * 3], c[q * 3 + 1], c[q * 3 + 2], Math.max(1, a[q])], q * 4); B.set([n[q * 3], n[q * 3 + 1], n[q * 3 + 2]], q * 3) } await webp(A, s, s, 4, `plants/leaf${i}.webp`); await webp(B, s, s, 3, `plants/leaf${i}_n.webp`) }
  const get = (k, name) => M[k].nodes.find((n) => n.name === `${k}_${name}`).prims, list = []
  for (const [n, t] of [['tall_a_LOD0', 150], ['tall_b_LOD0', 150], ['tall_c_LOD0', 150], ['mid_b_LOD0', 220], ['small_b_LOD0', 170]]) list.push(thin(get('grass_medium_01', n), t, `grass_${n[0]}${n.at(-6)}`, 0)); for (const n of ['a', 'c', 'e']) list.push(thin(get('grass_medium_02', n), 260, `sedge_${n}`, 1)); for (const [n, t] of [['b', 900], ['c', 800], ['a', 500], ['d', 500]]) list.push(thin(get('fern_02', n), t, `fern_${n}`, 2)); for (const n of ['tall_a_LOD0', 'tall_b_LOD0']) list.push(thin(get('nettle_plant', n), 420, `nettle_${n.at(-6)}`, 3)); for (const n of ['a_LOD0', 'b_LOD0']) list.push(thin(get('weed_plant_02', n), 260, `weed_${n[0]}`, 4)); for (const n of ['c_LOD0', 'd_LOD0']) list.push(thin(get('dandelion_01', n), 300, `dandelion_${n[0]}`, 5)); pack(list, 'plants/plants.bin')
  // grass cards: a metre-wide strip planted with real tufts and photographed from the side
  const texs = {}; for (const k of LEAF) texs[k] = { data: await pixels(M[k].find('diff'), size), alpha: await pixels(M[k].find('alpha'), size, size, 1), size }
  const W = 2048, H = 1024, ra = new Raster(W, H, 3), cw = 512, ch = 256, px = 420, rows = [] // [mix, tufts, scale range, height share]
  const MIX = [[[['grass_medium_01', 'tall'], 5], [['grass_medium_02', 'e'], 2], [['grass_medium_02', 'd'], 1]], [[['grass_medium_01', 'tall'], 3], [['grass_medium_01', 'mid'], 3], [['grass_medium_02', 'c'], 2]], [[['grass_medium_01', 'mid'], 3], [['grass_medium_01', 'small'], 3], [['dandelion_01', 'c'], 1], [['weed_plant_02', 'a'], 1]], [[['fern_02', ''], 1]]]
  for (let v = 0; v < 16; v++) { const mix = MIX[v >> 2], sum = mix.reduce((s, m) => s + m[1], 0), fern = v >> 2 === 3, n = fern ? 5 : v >> 2 === 2 ? 60 : 46, tile = [(v % 4) * cw, (v >> 2) * ch, cw, ch], f0 = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }
    for (let t = 0; t < n; t++) { let r = R() * sum, k = 0; while ((r -= mix[k][1]) > 0) k++; const [id, part] = mix[k][0], opts = M[id].nodes.filter((q) => q.name.includes(`${id}_${part}`)), nd = opts[(R() * opts.length) | 0], a = R() * 6.28, s = (fern ? 0.75 : v >> 2 === 0 ? 1.55 : v >> 2 === 1 ? 1.15 : 1) * (0.75 + R() * 0.55), ca = Math.cos(a), sa = Math.sin(a), lean = (R() - 0.5) * 0.35, ox = 0.1 + R() * (cw / px - 0.2), oz = (R() - 0.5) * 0.5; for (const p of nd.prims) { const f = { o: [0, 0, 0], x: [ca, lean, sa].map((q) => q * s), y: f0.y.map((q) => q * s), z: [-sa, 0, ca].map((q) => q * s) }; const o = [-(ox * ca) / s + 0, 0, -(ox * sa) / s]; f.o = o; const save = p.pos; ra.draw({ ...p, pos: save }, null, texs[id], { ...f, z: f.z }, px, tile, (i) => 60 + 195 * Math.min(1, (p.pos[i * 3 + 1] * s) / 0.28)); void oz } } rows.push(v) }
  const g = ra.resolve(); await webp(Buffer.from(g.col), W, H, 4, 'plants/cards.webp', 84); await webp(Buffer.from(g.nor), W, H, 4, 'plants/cards_n.webp', 80); console.log('grass cards')
}
if (on('solids')) {
  const S = [['rock_moss_set_01', 'rock'], ['rock_moss_set_02', 'rock'], ['boulder_01', 'boulder'], ['tree_stump_01', 'stump'], ['tree_stump_02', 'stump'], ['dead_tree_trunk', 'log'], ['dead_tree_trunk_02', 'log']], list = []
  for (const [layer, [id, kind]] of S.entries()) { const m = readModel(id); await surface(`solid${layer}`, 1024, { col: m.find('diff'), nor: m.find('nor'), rgh: m.find(/rough|arm/) }, 'plants'); m.nodes.forEach((n, i) => { for (const [lod, t] of [[0, kind === 'rock' ? 1100 : 1600], [1, 260], [2, 60]]) list.push(thin(n.prims, t, `${kind}${layer}_${i}_${lod}`, layer, { err: lod === 2 ? 1 : 0.3, uvw: lod ? 0.15 : 0.5, more: { kind, lod } })) }) }
  pack(list, 'plants/solids.bin')
  const P = [['wooden_military_crate', 900], ['old_military_crate', 1200], ['metal_jerrycan_green', 700], ['Barrel_01', 500], ['concrete_road_barrier', 500], ['ammo_box', 500], ['covered_car', 2600], ['bolt_action_rifle_7_62', 2600]], props = []
  for (const [layer, [id, t]] of P.entries()) { const m = readModel(id); await surface(`prop${layer}`, 512, { col: m.find('diff'), nor: m.find('nor'), rgh: m.find(/rough|arm/) }, 'plants'); let pr = whole(m); if (id === 'old_military_crate') pr = m.nodes.filter((n) => /_a$/.test(n.name) && !/lid|cloth/.test(n.name)).flatMap((n) => n.prims.map((p) => ({ ...p, at: n.at }))); if (id.startsWith('bolt')) pr = m.nodes.filter((n) => !/bullet/.test(n.name)).flatMap((n) => n.prims.filter((p) => !p.mat.includes('glass') && !p.mat.includes('acces')).map((p) => ({ ...p, at: n.at }))); props.push(thin(pr, t, id, layer, { err: 0.2 }), thin(pr, Math.round(t / 5), id + '_1', layer, { err: 0.6, uvw: 0.1 })) } pack(props, 'plants/props.bin')
  // tree trunks share one stack of bark
  for (const [i, [id, key]] of [['fir_tree_01', 'trunk_a'], ['fir_tree_01', 'trunk_b'], ['pine_tree_01', 'trunk_a'], ['pine_tree_01', 'trunk_b'], ['fir_sapling_medium', 'branches']].entries()) { const m = readModel(id); await surface(`bark${i}`, 1024, { col: m.find(key, 'diff'), nor: m.find(key, 'nor'), rgh: null }, 'plants') }
}
