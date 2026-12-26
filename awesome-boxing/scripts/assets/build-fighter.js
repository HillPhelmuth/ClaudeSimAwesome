// Turns MakeHuman data into a rigged, morphable boxer GLB. Usage: node scripts/assets/build-fighter.js [drazen|vale]
import fs from 'node:fs'
import path from 'node:path'
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { meshopt, prune } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'
import { MH, PACK, SCALE, add, applyTarget, at, fitClo, mul, readClo, readObj, readTarget, vertexNormals, smooth } from './mh.js'
import { buildBoot, buildGlove, buildTrunks, handFrame } from './gear.js'
import { BUILDS } from './builds.js'

const OUT = path.resolve(import.meta.dirname, '../../public/assets')
fs.mkdirSync(OUT, { recursive: true })

// Bones kept at runtime. Everything else (fingers, toes, facial muscles) folds into its nearest kept ancestor.
const KEEP = ['root', 'spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'neck01', 'neck02', 'neck03', 'head', 'jaw']
for (const s of ['L', 'R']) KEEP.push(...['eye', 'clavicle', 'shoulder01', 'upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'wrist', 'pelvis', 'upperleg01', 'upperleg02', 'lowerleg01', 'lowerleg02', 'foot'].map((b) => `${b}.${s}`))
const MORPHS = ['browDownLeft', 'browDownRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight', 'cheekPuff', 'cheekSquintLeft', 'cheekSquintRight', 'eyeBlinkLeft', 'eyeBlinkRight', 'eyeSquintLeft', 'eyeSquintRight', 'eyeWideLeft', 'eyeWideRight', 'jawForward', 'jawLeft', 'jawOpen', 'jawRight', 'mouthClose', 'mouthFrownLeft', 'mouthFrownRight', 'mouthFunnel', 'mouthLeft', 'mouthLowerDownLeft', 'mouthLowerDownRight', 'mouthPressLeft', 'mouthPressRight', 'mouthPucker', 'mouthRight', 'mouthStretchLeft', 'mouthStretchRight', 'mouthUpperUpLeft', 'mouthUpperUpRight', 'noseSneerLeft', 'noseSneerRight']

const base = readObj(path.join(MH, '3dobjs/base.obj'))
const rig = JSON.parse(fs.readFileSync(path.join(MH, 'rigs/default.mhskel'), 'utf8'))
const rigW = JSON.parse(fs.readFileSync(path.join(MH, 'rigs/default_weights.mhw'), 'utf8')).weights
const T = (p) => readTarget(path.join(MH, 'targets', `${p}.target`))
const FU = Object.fromEntries(MORPHS.map((m) => [m, readTarget(path.join(PACK, 'faceunits01/targets/faceunits', `${m}.target`))]))
const NV = base.pos.length / 3

const keptAncestor = (b) => { while (!KEEP.includes(b)) b = rig.bones[b].parent; return b }
// per base vertex: Map bone index -> weight
const vw = Array.from({ length: NV }, () => new Map())
for (const [bone, list] of Object.entries(rigW)) { const k = KEEP.indexOf(keptAncestor(bone)); for (const [v, w] of list) vw[v].set(k, (vw[v].get(k) ?? 0) + w) }
const top4 = (m) => { const e = [...m].filter((x) => x[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4); const s = e.reduce((t, x) => t + x[1], 0) || 1; if (!e.length) return [[0, 1]]; return e.map(([b, w]) => [b, w / s]) }
const mixW = (parts) => { const m = new Map(); for (const [src, w] of parts) for (const [b, x] of src) m.set(b, (m.get(b) ?? 0) + x * w); return m }

const bodyFaces = base.faces.filter((f) => f.group === 'body')
// UV islands: flood through shared texture vertices, so the head splits cleanly from the torso
const island = (() => {
  const par = Int32Array.from({ length: base.uv.length / 2 }, (_, i) => i)
  const find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a }
  for (const f of bodyFaces) for (const t of f.t) par[find(t)] = find(f.t[0])
  return bodyFaces.map((f) => find(f.t[0]))
})()

export async function build(name) {
  const cfg = BUILDS[name]
  const P = Float64Array.from(base.pos)
  for (const [t, w] of Object.entries(cfg.targets)) applyTarget(P, T(t), w)
  const J0 = (n) => { const l = rig.joints[n]; const s = [0, 0, 0]; for (const i of l) for (let k = 0; k < 3; k++) s[k] += P[i * 3 + k] / l.length; return s }
  // scale so the fighter stands at the configured height with the sole at y = 0
  let lo = 1e9, hi = -1e9
  for (const f of bodyFaces) for (const v of f.v) { lo = Math.min(lo, P[v * 3 + 1]); hi = Math.max(hi, P[v * 3 + 1]) }
  const S = cfg.height / (hi - lo)
  const X = (p) => [p[0] * S, (p[1] - lo) * S, p[2] * S]
  const J = Object.fromEntries(Object.entries(rig.bones).map(([b, d]) => [b, X(J0(d.head))]))
  const tail = Object.fromEntries(Object.entries(rig.bones).map(([b, d]) => [b, X(J0(d.tail))]))
  const world = new Float64Array(P.length)
  for (let i = 0; i < NV; i++) world.set(X(at(P, i)), i * 3)
  console.log(name, 'scale', (S / SCALE).toFixed(3), 'head y', J.head[1].toFixed(3), 'wrist', J['wrist.L'].map((v) => v.toFixed(3)).join(','))

  // ---- split the skin ----
  const noseV = rig.joints['special03____tail']?.[0] ?? 0
  const count = new Map(); island.forEach((k, i) => { if (bodyFaces[i].v.every((v) => world[v * 3 + 1] > J.neck02[1])) count.set(k, (count.get(k) ?? 0) + 1) })
  const headIsl = [...count].sort((a, b) => b[1] - a[1])[0][0]
  void noseV
  const headF = [], mouthF = [], torsoF = []
  bodyFaces.forEach((f, i) => {
    if (island[i] === headIsl) headF.push(f)
    else if (f.v.every((v) => world[v * 3 + 1] > J.neck03[1])) mouthF.push(f)
    else torsoF.push(f)
  })
  console.log('faces: head', headF.length, 'mouth', mouthF.length, 'body', torsoF.length)
  const nBase = vertexNormals(world, bodyFaces)
  const morphPos = Object.fromEntries(MORPHS.map((m) => { const q = Float64Array.from(P); applyTarget(q, FU[m], 1); for (let i = 0; i < NV; i++) q.set(X(at(q, i)), i * 3); return [m, q] }))

  // ---- Catmull-Clark on the head, expressed as stencils so positions, weights and morphs all share it ----
  const comb = [...headF, ...mouthF]
  const sub1 = catmullClark(comb)
  const hv = (src) => applyStencil(sub1.stencils, src)
  const hPos = hv(world), hNor = vertexNormals(hPos, sub1.faces)
  // neck seam keeps the body's normals so no line shows
  sub1.boundary.forEach((srcs, i) => { let n = [0, 0, 0]; for (const [s, w] of srcs) n = add(n, mul(at(nBase, s), w)); hNor.set(n, i * 3) })
  const hW = sub1.stencils.map((st) => mixW(st.map(([s, w]) => [vw[s], w])))
  const hMorph = MORPHS.map((m) => { const p = hv(morphPos[m]); const n = vertexNormals(p, sub1.faces); return { p, n } })
  const uvBox = [1e9, 1e9, -1e9, -1e9]
  for (const f of headF) for (const t of f.t) { const u = base.uv[t * 2], v = base.uv[t * 2 + 1]; uvBox[0] = Math.min(uvBox[0], u); uvBox[1] = Math.min(uvBox[1], v); uvBox[2] = Math.max(uvBox[2], u); uvBox[3] = Math.max(uvBox[3], v) }
  const pad = 0.004; uvBox[0] -= pad; uvBox[1] -= pad; uvBox[2] = Math.min(1, uvBox[2] + pad); uvBox[3] += pad
  const headUV = (uv) => [(uv[0] - uvBox[0]) / (uvBox[2] - uvBox[0]), (uv[1] - uvBox[1]) / (uvBox[3] - uvBox[1])]
  const prims = {}
  const nHead = headF.length * 4
  prims.head = makePrim(sub1.faces.slice(0, nHead), hPos, hNor, hW, headUV, hMorph)
  prims.mouth = makePrim(sub1.faces.slice(nHead), hPos, hNor, hW, null, hMorph)

  // ---- torso, with skin hidden by gear removed ----
  const waist = J.spine05[1] + 0.075, crotch = J['upperleg01.L'][1] - 0.075, hem = J['lowerleg01.L'][1] + 0.085
  const armBones = new Set(KEEP.map((b, i) => (/arm|wrist|clav|shoulder/.test(b) ? i : -1)))
  const isArm = (v) => armBones.has(top4(vw[v])[0][0])
  const wristY = (s) => J[`wrist.${s}`]
  const hidden = (f) => {
    const c = f.v.reduce((s, v) => add(s, mul(at(world, v), 1 / f.v.length)), [0, 0, 0])
    const arm = f.v.some(isArm)
    if (!arm && c[1] < waist - 0.03 && c[1] > hem + 0.05) return true
    if (c[1] < 0.24) return true
    if (arm) { const s = c[0] > 0 ? 'L' : 'R', w = wristY(s), e = J[`lowerarm01.${s}`]; const d = [w[0] - e[0], w[1] - e[1], w[2] - e[2]], L = Math.hypot(...d); return ((c[0] - e[0]) * d[0] + (c[1] - e[1]) * d[1] + (c[2] - e[2]) * d[2]) / L > L - 0.055 }
    return false
  }
  const tMap = vw
  // smoothed before trimming, so the neck ring still matches the head exactly
  const sub2 = catmullClark(torsoF), bPos = applyStencil(sub2.stencils, world), bNor = vertexNormals(bPos, sub2.faces)
  sub2.boundary.forEach((srcs, i) => { let n = [0, 0, 0]; for (const [v, w] of srcs) n = add(n, mul(at(nBase, v), w)); bNor.set(n, i * 3) })
  const bW = sub2.stencils.map((st) => mixW(st.map(([v, w]) => [vw[v], w])))
  prims.body = makePrim(sub2.faces.filter((_, i) => !hidden(torsoF[i >> 2])), bPos, bNor, bW, (u) => u)
  // a bare hand and forearm for the cutman
  const handF = torsoF.filter((f) => f.v.every((v) => world[v * 3] < 0 && isArm(v)) && f.v.some((v) => world[v * 3 + 1] < J['lowerarm01.R'][1]))
  prims.hand = makePrim(handF, world, nBase, tMap, (u) => u)

  // ---- eyes, lashes, brows, teeth, tongue ----
  const part = (dir, file, bones, morphs = false) => {
    const clo = readClo(path.join(PACK, 'system', dir, file)), o = readObj(path.join(clo.dir, clo.obj))
    const p = fitClo(clo, P); const w = new Float64Array(p.length)
    for (let i = 0; i < p.length / 3; i++) w.set(X(at(p, i)), i * 3)
    const n = vertexNormals(w, o.faces)
    const weights = clo.verts.map((c, i) => bones ? bones(at(w, i)) : mixW([[vw[c[0]], c[3]], [vw[c[1]], c[4]], [vw[c[2]], c[5]]]))
    const mo = morphs && MORPHS.map((m) => {
      const q0 = Float64Array.from(P); applyTarget(q0, FU[m], 1)
      const q = fitClo(clo, q0), r = new Float64Array(q.length); for (let i = 0; i < q.length / 3; i++) r.set(X(at(q, i)), i * 3)
      return { p: r, n: vertexNormals(r, o.faces) }
    })
    return makePrim(o.faces, w, n, weights, (u) => u, mo || undefined, o.uv)
  }
  const K = (b) => new Map([[KEEP.indexOf(b), 1]])
  prims.eyes = part('eyes/high-poly', 'high-poly.mhclo', (p) => K(p[0] > 0 ? 'eye.L' : 'eye.R'))
  prims.lashes = part('eyelashes/eyelashes02', 'eyelashes02.mhclo', () => K('head'), true)
  prims.brows = part(`eyebrows/${cfg.brows}`, `${cfg.brows}.mhclo`, () => K('head'), true)
  prims.teeth = part('teeth/teeth_base', 'teeth_base.mhclo', () => K('head'), true)
  prims.tongue = part('tongue/tongue01', 'tongue01.mhclo', () => K('head'), true)

  // ---- gear ----
  const trunkFaces = bodyFaces.filter((f) => !f.v.some(isArm))
  const near = nearestWeights(world, trunkFaces)
  const trunks = buildTrunks(world, trunkFaces, { waist, crotch, hem })
  prims.trunks = makePrim(trunks.faces, trunks.pos, weldNormals(trunks), near(trunks.pos, (p, w) => {
    // cloth below the crotch hangs from the thigh; above it blends to the pelvis
    const s = p[0] > 0 ? 'L' : 'R', k = smooth(crotch + 0.06, crotch - 0.1, p[1]) * smooth(0, 0.05, Math.abs(p[0]))
    return mixW([[w, 1 - k], [K(`upperleg02.${s}`), k * 0.75], [K(`upperleg01.${s}`), k * 0.25]])
  }), (u) => u, undefined, trunks.uv)
  for (const s of ['L', 'R']) {
    const b = buildBoot(world, bodyFaces, s === 'L' ? 1 : -1)
    const ankle = J[`foot.${s}`][1]
    prims[`boot${s}`] = makePrim(b.faces, b.pos, weldNormals(b), Array.from({ length: b.pos.length / 3 }, (_, i) => { const t = smooth(ankle - 0.015, ankle + 0.05, b.pos[i * 3 + 1]); return new Map([[KEEP.indexOf(`foot.${s}`), 1 - t], [KEEP.indexOf(`lowerleg02.${s}`), t]]) }), (u) => u, undefined, b.uv)
    const F = handFrame(J, s), g = buildGlove()
    const p = new Float64Array(g.pos.length), n = new Float64Array(g.nor.length)
    for (let i = 0; i < p.length / 3; i++) {
      const a = at(g.pos, i), m = at(g.nor, i)
      p.set(add(F.o, add(mul(F.x, a[0]), add(mul(F.y, a[1]), mul(F.z, a[2])))), i * 3)
      n.set(add(mul(F.x, m[0]), add(mul(F.y, m[1]), mul(F.z, m[2]))), i * 3)
    }
    // the glove-space frame is mirrored on one hand, so check winding against the normals
    const f0 = g.faces[0].v, A = at(p, f0[0]), B = at(p, f0[1]), C = at(p, f0[2])
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], N0 = at(n, f0[0])
    const flip = (u[1] * v[2] - u[2] * v[1]) * N0[0] + (u[2] * v[0] - u[0] * v[2]) * N0[1] + (u[0] * v[1] - u[1] * v[0]) * N0[2] < 0
    prims[`glove${s}`] = makePrim(flip ? g.faces.map((f) => ({ v: [...f.v].reverse() })) : g.faces, p, n, () => K(`wrist.${s}`), (q) => q, undefined, g.uv)
  }

  // ---- write GLB ----
  const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene()
  const nodes = KEEP.map((b) => doc.createNode(b))
  const parentOf = (b) => { const p = rig.bones[b].parent; return p ? keptAncestor(p) : null }
  KEEP.forEach((b, i) => { const p = parentOf(b), h = J[b], o = p ? J[p] : [0, 0, 0]; nodes[i].setTranslation([h[0] - o[0], h[1] - o[1], h[2] - o[2]]); if (p) nodes[KEEP.indexOf(p)].addChild(nodes[i]); else scene.addChild(nodes[i]) })
  const ibm = new Float32Array(KEEP.length * 16)
  KEEP.forEach((b, i) => ibm.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -J[b][0], -J[b][1], -J[b][2], 1], i * 16))
  const skin = doc.createSkin('rig').setSkeleton(nodes[0]).setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(ibm).setBuffer(buf))
  nodes.forEach((n) => skin.addJoint(n))
  const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf)
  for (const [pn, d] of Object.entries(prims)) {
    const pr = doc.createPrimitive().setIndices(acc('SCALAR', d.index)).setAttribute('POSITION', acc('VEC3', d.pos)).setAttribute('NORMAL', acc('VEC3', d.nor)).setAttribute('TEXCOORD_0', acc('VEC2', d.uv)).setAttribute('JOINTS_0', acc('VEC4', d.joints)).setAttribute('WEIGHTS_0', acc('VEC4', d.weights))
    const mesh = doc.createMesh(`m_${pn}`).addPrimitive(pr)
    if (d.morphs) { d.morphs.forEach((m, i) => pr.addTarget(doc.createPrimitiveTarget(MORPHS[i]).setAttribute('POSITION', acc('VEC3', m.p)).setAttribute('NORMAL', acc('VEC3', m.n)))); mesh.setExtras({ targetNames: MORPHS }).setWeights(MORPHS.map(() => 0)) }
    scene.addChild(doc.createNode(`m_${pn}`).setMesh(mesh).setSkin(skin))
  }
  await MeshoptEncoder.ready
  await doc.transform(prune({ keepAttributes: true, keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeNormal: 10, quantizeTexcoord: 14 }))
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
  const file = path.join(OUT, `${name}.glb`)
  await io.write(file, doc)
  const meta = { name, height: cfg.height, joints: Object.fromEntries(KEEP.map((b) => [b, J[b].map((v) => +v.toFixed(5))])), parents: Object.fromEntries(KEEP.map((b) => [b, parentOf(b)])), tails: Object.fromEntries(KEEP.map((b) => [b, tail[b].map((v) => +v.toFixed(5))])), hands: { L: handFrame(J, 'L'), R: handFrame(J, 'R') }, headUV: uvBox, waist, crotch, hem, fingers: { L: J['finger3-1.L'], R: J['finger3-1.R'] } }
  fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify(meta))
  console.log(file, (fs.statSync(file).size / 1e6).toFixed(2), 'MB', Object.entries(prims).map(([k, d]) => `${k}:${d.pos.length / 3}`).join(' '))
}

function weldNormals(m) {
  // average across UV seams by position
  const n = vertexNormals(m.pos, m.faces), g = new Map()
  for (let i = 0; i < m.pos.length / 3; i++) { const k = at(m.pos, i).map((v) => Math.round(v * 2e4)).join(); const e = g.get(k) ?? [[0, 0, 0], []]; e[0] = add(e[0], at(n, i)); e[1].push(i); g.set(k, e) }
  for (const [s, l] of g.values()) { const L = Math.hypot(...s) || 1; for (const i of l) n.set(mul(s, 1 / L), i * 3) }
  return n
}
function nearestWeights(pos, faces) {
  const vs = [...new Set(faces.flatMap((f) => f.v))]
  return (p, post) => Array.from({ length: p.length / 3 }, (_, i) => {
    const q = at(p, i), best = []
    for (const v of vs) { const d = (pos[v * 3] - q[0]) ** 2 + (pos[v * 3 + 1] - q[1]) ** 2 + (pos[v * 3 + 2] - q[2]) ** 2; if (best.length < 6 || d < best[5][0]) { best.push([d, v]); best.sort((a, b) => a[0] - b[0]); best.length = Math.min(6, best.length) } }
    const s = best.reduce((t, b) => t + 1 / (b[0] + 1e-5), 0)
    return post(q, mixW(best.map(([d, v]) => [vw[v], 1 / (d + 1e-5) / s])))
  })
}

// Splits vertices on UV seams and packs typed arrays.
function makePrim(faces, pos, nor, weights, uvMap, morphs, uvSrc = base.uv) {
  const map = new Map(), order = [], idx = []
  for (const f of faces) {
    const c = f.v.map((v, i) => {
      const uv = f.uv ? f.uv[i] : f.t ? [uvSrc[f.t[i] * 2], uvSrc[f.t[i] * 2 + 1]] : [uvSrc[v * 2], uvSrc[v * 2 + 1]]
      const k = `${v}_${uv[0].toFixed(5)}_${uv[1].toFixed(5)}`
      let id = map.get(k)
      if (id === undefined) { id = order.length; map.set(k, id); order.push([v, uv]) }
      return id
    })
    for (let i = 1; i < c.length - 1; i++) idx.push(c[0], c[i], c[i + 1])
  }
  const n = order.length
  const out = { index: n > 65535 ? Uint32Array.from(idx) : Uint16Array.from(idx), pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), uv: new Float32Array(n * 2), joints: new Uint8Array(n * 4), weights: new Float32Array(n * 4) }
  order.forEach(([v, uv], i) => {
    out.pos.set(at(pos, v), i * 3); out.nor.set(at(nor, v), i * 3)
    const u = uvMap ? uvMap(uv) : uv
    out.uv[i * 2] = u[0]; out.uv[i * 2 + 1] = 1 - u[1]
    top4(typeof weights === 'function' ? weights(v) : weights[v]).forEach(([b, w], k) => { out.joints[i * 4 + k] = b; out.weights[i * 4 + k] = w })
  })
  if (morphs) out.morphs = morphs.map((m) => {
    const p = new Float32Array(n * 3), q = new Float32Array(n * 3)
    const base0 = morphs.basePos ?? pos
    order.forEach(([v], i) => { for (let k = 0; k < 3; k++) { p[i * 3 + k] = m.p[v * 3 + k] - base0[v * 3 + k]; const d = m.n[v * 3 + k] - (morphs.baseNor ?? nor)[v * 3 + k]; q[i * 3 + k] = Math.hypot(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]) + Math.abs(d) < 1e-3 ? 0 : d } })
    return { p, n: q }
  })
  return out
}

function applyStencil(st, src) {
  const out = new Float64Array(st.length * 3)
  st.forEach((s, i) => { for (const [v, w] of s) for (let k = 0; k < 3; k++) out[i * 3 + k] += src[v * 3 + k] * w })
  return out
}
function catmullClark(faces) {
  const acc = (m, v, w) => m.set(v, (m.get(v) ?? 0) + w)
  const stencils = [], boundary = new Map(), edges = new Map(), vfaces = new Map(), vedges = new Map()
  const key = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`)
  const fp = faces.map((f, i) => { const m = new Map(); f.v.forEach((v) => { acc(m, v, 1 / f.v.length); (vfaces.get(v) ?? vfaces.set(v, []).get(v)).push(i) }); return m })
  faces.forEach((f, i) => f.v.forEach((v, k) => {
    const b = f.v[(k + 1) % f.v.length], e = key(v, b)
    let r = edges.get(e)
    if (!r) { r = { a: v, b, f: [] }; edges.set(e, r); for (const q of [v, b]) (vedges.get(q) ?? vedges.set(q, []).get(q)).push(r) }
    r.f.push(i)
  }))
  const push = (m) => { stencils.push([...m]); return stencils.length - 1 }
  const vId = new Map(), eId = new Map(), fId = fp.map(push)
  for (const [k, e] of edges) {
    const m = new Map()
    if (e.f.length === 2) { acc(m, e.a, 0.25); acc(m, e.b, 0.25); for (const i of e.f) for (const [v, w] of fp[i]) acc(m, v, w * 0.25) } else { acc(m, e.a, 0.5); acc(m, e.b, 0.5) }
    const id = push(m); eId.set(k, id)
    if (e.f.length !== 2) boundary.set(id, [[e.a, 0.5], [e.b, 0.5]])
  }
  for (const [v, fl] of vfaces) {
    const el = vedges.get(v), m = new Map(), n = fl.length
    if (el.some((e) => e.f.length !== 2)) { acc(m, v, 1); const id = push(m); vId.set(v, id); boundary.set(id, [[v, 1]]); continue }
    for (const i of fl) for (const [q, w] of fp[i]) acc(m, q, w / (n * n))
    for (const e of el) { acc(m, e.a, 1 / (n * n)); acc(m, e.b, 1 / (n * n)) }
    acc(m, v, (n - 3) / n)
    vId.set(v, push(m))
  }
  const out = []
  faces.forEach((f, i) => {
    const uv = f.t.map((t) => [base.uv[t * 2], base.uv[t * 2 + 1]]), n = f.v.length
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], c = [uv.reduce((s, u) => s + u[0], 0) / n, uv.reduce((s, u) => s + u[1], 0) / n]
    for (let k = 0; k < n; k++) { const p = (k + n - 1) % n, q = (k + 1) % n; out.push({ v: [vId.get(f.v[k]), eId.get(key(f.v[k], f.v[q])), fId[i], eId.get(key(f.v[p], f.v[k]))], uv: [uv[k], mid(uv[k], uv[q]), c, mid(uv[p], uv[k])] }) }
  })
  return { stencils, faces: out, boundary }
}

export { KEEP, NV, T, base, bodyFaces, keptAncestor, makePrim, mixW, rig, rigW, vw }
if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) for (const n of process.argv[2] ? [process.argv[2]] : Object.keys(BUILDS)) await build(n)
