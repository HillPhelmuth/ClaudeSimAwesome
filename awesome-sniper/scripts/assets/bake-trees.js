// Turns scanned trees (up to 7 million needles) into something a browser can draw by the thousand:
// a light trunk, a cloud of branch cards baked from the real branches, and pictures from eight sides for the distance.
// Usage: node scripts/assets/bake-trees.js [fir_a pine_a ...]   Writes public/assets/plants/<name>.{bin,webp,_n.webp,_far.webp,_farn.webp}
import fs from 'node:fs'
import path from 'node:path'
import { fork } from 'node:child_process'
import sharp from 'sharp'
import { MeshoptSimplifier } from 'meshoptimizer'
import { rng } from '../../src/sim/noise.js'
import { pixels, readModel } from './gltf.js'
import { Raster } from './raster.js'

const OUT = path.resolve(import.meta.dirname, '../../public/assets/plants'), t0 = Date.now()
// cards: how many sprays the crown is cut into; atlas: picture size; far: size of one distance view
export const TREES = {
  fir_a: { model: 'fir_tree_01', node: 0, twig: 'twig', trunk: 'trunk_a', cards: 120, atlas: 2048, far: [256, 512], tris: 1500 },
  fir_b: { model: 'fir_tree_01', node: 1, twig: 'twig', trunk: 'trunk_b', cards: 90, atlas: 1536, far: [256, 512], tris: 1200 },
  pine_a: { model: 'pine_tree_01', node: 0, twig: 'twig', trunk: 'trunk_a', cards: 120, atlas: 2048, far: [256, 512], tris: 1500 },
  pine_b: { model: 'pine_tree_01', node: 1, twig: 'twig', trunk: 'trunk_b', cards: 90, atlas: 1536, far: [256, 512], tris: 1200 },
  young_a: { model: 'fir_sapling_medium', node: 0, twig: 'twigs', trunk: 'branches', cards: 60, atlas: 1536, far: [256, 512], tris: 500 },
  young_b: { model: 'fir_sapling_medium', node: 1, twig: 'twigs', trunk: 'branches', cards: 44, atlas: 1024, far: [256, 512], tris: 400 },
  sap_a: { model: 'fir_sapling', node: 0, twig: 'twigs', trunk: 'branches', cards: 22, atlas: 768, far: [128, 256], tris: 160 },
  sap_b: { model: 'pine_sapling_small', node: 1, twig: 'twig', trunk: 'bark', cards: 22, atlas: 768, far: [128, 256], tris: 120 },
  shrub_a: { model: 'shrub_02', node: 0, cards: 26, atlas: 768, far: [128, 256], tris: 0 },
  shrub_b: { model: 'shrub_02', node: 2, cards: 28, atlas: 768, far: [128, 256], tris: 0 },
}
const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l) }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
// main directions of a cloud of points, widest first, by power iteration
function axes(P) {
  const m = [0, 0, 0]; for (const p of P) for (let i = 0; i < 3; i++) m[i] += p[i] / P.length; const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; for (const p of P) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i][j] += (p[i] - m[i]) * (p[j] - m[j])
  const top = (M, s) => { let v = s; for (let i = 0; i < 40; i++) v = norm(M.map((r) => dot(r, v))); return v }, a = top(C, norm([0.3, 0.5, 0.8])), l = dot(C.map((r) => dot(r, a)), a), D = C.map((r, i) => r.map((v, j) => v - l * a[i] * a[j])); let b = top(D, norm(cross(a, [0.21, 0.9, 0.35]))); b = norm(b.map((v, i) => v - a[i] * dot(a, b))); return { m, a, b, c: cross(a, b) }
}
async function bake(name) {
  await MeshoptSimplifier.ready; const cfg = TREES[name], log = (...s) => console.log(((Date.now() - t0) / 1000).toFixed(1).padStart(5) + 's', name, ...s), M = readModel(cfg.model), node = M.nodes[cfg.node], byName = (k) => node.prims.filter((p) => p.mat.includes(k)), twig = cfg.twig ? byName(cfg.twig)[0] : node.prims[0], wood = node.prims.filter((p) => p !== twig), R = rng(5); log('read', node.name, 'needle triangles', twig.idx.length / 3)
  const size = 2048, tex = async (key) => ({ data: await pixels(M.find(key, 'diff'), size), alpha: M.find(key, 'alpha') ? await pixels(M.find(key, 'alpha'), size, size, 1) : null, size }), TW = await tex(cfg.twig ? `_${cfg.twig}` : cfg.model), texOf = {}; for (const p of wood) texOf[p.mat] = await tex(p.mat.replace(/_dead$/, '').replace(new RegExp(`^${cfg.model}_`), '_').replace('_dead_branches', M.find('dead') ? '_dead' : '_bark'))
  // loose pieces (needles, little twigs) keep together: find them, then their middles
  const n = twig.pos.length / 3, par = new Int32Array(n); for (let i = 0; i < n; i++) par[i] = i; const root = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a }, T = twig.idx.length / 3
  for (let t = 0; t < T; t++) { const a = root(twig.idx[t * 3]), b = root(twig.idx[t * 3 + 1]); par[b] = a; const c = root(twig.idx[t * 3 + 2]); par[c] = root(a) }
  const box = [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]]; for (const p of node.prims) for (let i = 0; i < p.pos.length; i += 3) for (let c = 0; c < 3; c++) { box[0][c] = Math.min(box[0][c], p.pos[i + c]); box[1][c] = Math.max(box[1][c], p.pos[i + c]) }
  // how open to the sky each spot in the crown is: density on a 25 cm grid, then rays outward
  const cs = box[1][1] > 6 ? 0.25 : box[1][1] > 2 ? 0.08 : 0.05, gn = [0, 1, 2].map((c) => Math.ceil((box[1][c] - box[0][c]) / cs) + 2), grid = new Float32Array(gn[0] * gn[1] * gn[2]), gi = (x, y, z) => { const a = Math.floor((x - box[0][0]) / cs) + 1, b = Math.floor((y - box[0][1]) / cs) + 1, c = Math.floor((z - box[0][2]) / cs) + 1; return a < 0 || b < 0 || c < 0 || a >= gn[0] || b >= gn[1] || c >= gn[2] ? -1 : a + gn[0] * (b + gn[1] * c) }
  for (let i = 0; i < n; i += 3) { const k = gi(twig.pos[i * 3], twig.pos[i * 3 + 1], twig.pos[i * 3 + 2]); if (k >= 0) grid[k]++ } const live = [...grid].filter((v) => v > 0).sort((a, b) => a - b), mid = live[live.length >> 1] || 1, open = new Uint8Array(grid.length), dirs = []; for (let i = 0; i < 26; i++) { const y = 1 - (i + 0.5) / 26 * 1.35, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996; dirs.push([Math.cos(a) * r, y, Math.sin(a) * r]) }
  for (let c = 0; c < gn[2]; c++) for (let b = 0; b < gn[1]; b++) for (let a = 0; a < gn[0]; a++) { const k = a + gn[0] * (b + gn[1] * c); let s = 0, w = 0; for (const d of dirs) { let q = 0; for (let t = 1.2; t < 14; t += 1) { const x = Math.round(a + d[0] * t), y = Math.round(b + d[1] * t), z = Math.round(c + d[2] * t); if (x < 0 || y < 0 || z < 0 || x >= gn[0] || y >= gn[1] || z >= gn[2]) break; q += Math.min(2.5, grid[x + gn[0] * (y + gn[1] * z)] / mid) } const v = 0.4 + 0.6 * Math.max(0, d[1]); s += v * Math.exp(-q * 0.16); w += v } open[k] = Math.max(8, Math.round((s / w) * 255)) }
  const aoOf = (mesh) => (i) => { const k = gi(mesh.pos[i * 3], mesh.pos[i * 3 + 1], mesh.pos[i * 3 + 2]); return k < 0 ? 255 : open[k] || 255 }; log('crown light')
  // k-means over a sample of the pieces, seeded far apart
  const S = []; for (let i = 0; i < 24000; i++) { const v = (R() * n) | 0; S.push([twig.pos[v * 3], twig.pos[v * 3 + 1], twig.pos[v * 3 + 2]]) } const cen = [S[0]], dist = new Float64Array(S.length).fill(1e9), d2 = (a, b) => (a[0] - b[0]) ** 2 + ((a[1] - b[1]) * 1.5) ** 2 + (a[2] - b[2]) ** 2 // sprays are flat, so height counts more
  while (cen.length < cfg.cards) { let sum = 0; const l = cen.at(-1); S.forEach((s, i) => { dist[i] = Math.min(dist[i], d2(s, l)); sum += dist[i] }); let r = R() * sum, k = 0; while (r > 0 && k < S.length - 1) r -= dist[k++]; cen.push(S[k]) }
  const near = (p) => { let b = 0, bd = 1e9; for (let k = 0; k < cen.length; k++) { const d = d2(p, cen[k]); if (d < bd) { bd = d; b = k } } return b }
  for (let it = 0; it < 12; it++) { const acc = cen.map(() => [0, 0, 0, 0]); for (const s of S) { const a = acc[near(s)]; a[0] += s[0]; a[1] += s[1]; a[2] += s[2]; a[3]++ } acc.forEach((a, k) => { if (a[3]) cen[k] = [a[0] / a[3], a[1] / a[3], a[2] / a[3]] }) }
  const mine = new Int16Array(n).fill(-1), lists = cen.map(() => []); for (let t = 0; t < T; t++) { const r = root(twig.idx[t * 3]); if (mine[r] < 0) mine[r] = near([twig.pos[r * 3], twig.pos[r * 3 + 1], twig.pos[r * 3 + 2]]); lists[mine[r]].push(t) }
  // thin branches go into the same cards
  const branch = wood.filter((p) => p !== (cfg.trunk && byName(cfg.trunk)[0]) && !p.mat.includes('dead')), bl = branch.map((p) => { const L = cen.map(() => []); for (let t = 0; t < p.idx.length / 3; t++) { const i = p.idx[t * 3] * 3; L[near([p.pos[i], p.pos[i + 1], p.pos[i + 2]])].push(t) } return L }); log('split into', cen.length, 'sprays')
  // two crossed cards for every spray: flat on its spread, and edge-on through its length
  const cards = []; lists.forEach((L, k) => { if (L.length < Math.min(40, T / 400)) return; const P = []; for (let i = 0; i < 700; i++) { const v = twig.idx[L[(R() * L.length) | 0] * 3] * 3; P.push([twig.pos[v], twig.pos[v + 1], twig.pos[v + 2]]) } const A = axes(P); for (const [x, y, z, second] of [[A.a, A.b, A.c, 0], [A.a, A.c, A.b.map((v) => -v), 1]]) { const u = P.map((p) => { const q = p.map((v, i) => v - A.m[i]); return [dot(q, x), dot(q, y)] }), qs = (c) => u.map((p) => p[c]).sort((m, w) => m - w), ux = qs(0), uy = qs(1), e = box[1][1] > 3 ? 0.04 : 0.015; const a0 = ux[5] - e, a1 = ux[ux.length - 6] + e, b0 = uy[5] - e, b1 = uy[uy.length - 6] + e; cards.push({ k, second, o: A.m, x, y, z, a0, a1, b0, b1 }) } })
  const N = cfg.atlas, gap = 2, pack = (px) => { let x = 0, y = 0, row = 0; for (const c of [...cards].sort((a, b) => b.b1 - b.b0 - (a.b1 - a.b0))) { const w = Math.ceil((c.a1 - c.a0) * px) + gap, h = Math.ceil((c.b1 - c.b0) * px) + gap; if (x + w > N) { x = 0; y += row; row = 0 } if (y + h > N || w > N) return false; c.t = [x + 1, y + 1, w - gap, h - gap]; x += w; row = Math.max(row, h) } return true }
  let lo = 5, hi = 3000; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (pack(m)) lo = m; else hi = m } pack(lo); log(cards.length, 'cards at', lo.toFixed(0), 'pixels a metre')
  const ra = new Raster(N, N, 3); for (const c of cards) { const f = { o: c.o.map((v, i) => v + c.x[i] * c.a0 + c.y[i] * c.b0), x: c.x, y: c.y, z: c.z }; ra.draw(twig, lists[c.k], TW, f, lo, c.t, aoOf(twig)); branch.forEach((p, i) => ra.draw(p, bl[i][c.k], texOf[p.mat], f, lo, c.t, aoOf(p))) }
  const save = async (img, w, h, file) => { await sharp(img.col, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 82, alphaQuality: 88, exact: true, effort: 5 }).toFile(path.join(OUT, `${file}.webp`)); await sharp(img.nor, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 80, alphaQuality: 70, exact: true, effort: 5 }).toFile(path.join(OUT, `${file}_n.webp`)) }
  await save(ra.resolve(), N, N, name); log('cards baked')
  // eight views round the tree, four to a row
  const H = box[1][1] - Math.min(0, box[0][1]), half = Math.max(...[0, 2].flatMap((c) => [Math.abs(box[0][c]), Math.abs(box[1][c])])) * 1.02, [fw, fh] = cfg.far, px = Math.min(fw / (half * 2), fh / (H * 1.01)), rf = new Raster(fw * 4, fh * 2, 2)
  for (let v = 0; v < 8; v++) { const a = (v / 8) * Math.PI * 2, z = [Math.sin(a), 0, Math.cos(a)], x = [Math.cos(a), 0, -Math.sin(a)], y = [0, 1, 0], f = { o: x.map((q, i) => q * -(fw / px / 2) + y[i] * 0), x, y, z }, tile = [(v % 4) * fw, (v >> 2) * fh, fw, fh]; for (const p of node.prims) rf.draw(p, null, p === twig ? TW : texOf[p.mat], f, px, tile, aoOf(p)) }
  await save(rf.resolve(), fw * 4, fh * 2, name + '_far'); log('distance views')
  // trunk and dead branches, thinned
  const solid = []; for (const p of wood) { const trunk = p.mat.includes(cfg.trunk), dead = p.mat.includes('dead'); if (!trunk && !dead) continue; const want = Math.round(cfg.tris * (trunk ? 0.72 : 0.28)) * 3, [idx] = MeshoptSimplifier.simplifyWithAttributes(p.idx, p.pos, 3, Float32Array.from({ length: (p.pos.length / 3) * 2 }, (_, i) => p.uv[i]), 2, [0.4, 0.4], null, Math.min(want, p.idx.length), 0.2, ['Prune']); solid.push({ p, idx, kind: trunk ? 0 : 1 }) }
  const pos = [], nor = [], uv = [], dat = [], ind = []; let solidEnd
  for (const { p, idx, kind } of solid) { const id = new Map(); for (const i of idx) { let q = id.get(i); if (q === undefined) { q = pos.length / 3; id.set(i, q); pos.push(p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]); nor.push(p.nor[i * 3], p.nor[i * 3 + 1], p.nor[i * 3 + 2]); uv.push(p.uv[i * 2], p.uv[i * 2 + 1]); dat.push(kind, aoOf(p)(i) / 255, 0) } ind.push(q) } } solidEnd = ind.length
  for (const c of cards) { const b = pos.length / 3, [tx, ty, tw, th] = c.t, w = tw / lo, h = th / lo, ph = R(); for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const p = c.o.map((v, q) => v + c.x[q] * (c.a0 + i * w) + c.y[q] * (c.b0 + j * h)); pos.push(...p); nor.push(...c.z); uv.push((tx + i * tw) / N, (ty + j * th) / N); dat.push(2 + c.second, ph, Math.hypot(p[0], p[2])) } ind.push(b, b + 1, b + 2, b, b + 2, b + 3) }
  const head = Buffer.from(JSON.stringify({ name, verts: pos.length / 3, index: ind.length, solid: solidEnd, height: H, reach: half, far: { w: fw / px, h: fh / px } })), pad = (4 - ((4 + head.length) % 4)) % 4, hl = Buffer.alloc(4); hl.writeUInt32LE(head.length + pad)
  fs.writeFileSync(path.join(OUT, `${name}.bin`), Buffer.concat([hl, head, Buffer.alloc(pad, 32), Buffer.from(Float32Array.from(pos).buffer), Buffer.from(Float32Array.from(nor).buffer), Buffer.from(Float32Array.from(uv).buffer), Buffer.from(Float32Array.from(dat).buffer), Buffer.from(Uint32Array.from(ind).buffer)]))
  log('done:', solidEnd / 3, 'solid triangles,', cards.length * 2, 'card triangles, height', H.toFixed(1), 'reach', half.toFixed(1))
}
if (process.send) process.on('message', async (n) => { await bake(n); process.exit(0) })
else { fs.mkdirSync(OUT, { recursive: true }); const want = process.argv.slice(2), jobs = want.length ? want : Object.keys(TREES); let live = 0; const next = () => { while (live < 4 && jobs.length) { live++; const c = fork(import.meta.filename, { execArgv: ['--max-old-space-size=9000'] }); c.send(jobs.shift()); c.on('exit', (e) => { live--; if (e) process.exitCode = 1; next() }) } }; next() }
