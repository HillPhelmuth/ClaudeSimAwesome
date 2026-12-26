// Clothed people on the boxers' skeleton: the referee, cornermen and announcer (shipped as models)
// and a cast of spectators (photographed into a sprite sheet by tools/bake-crowd.mjs).
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { meshopt, prune } from '@gltf-transform/functions'
import { MeshoptEncoder } from 'meshoptimizer'
import { KEEP, NV, T, base, bodyFaces, keptAncestor, makePrim, mixW, rig, rigW, vw } from './build-fighter.js'
import { PACK, applyTarget, at, fitClo, readClo, readObj, vertexNormals } from './mh.js'
import { handFrame } from './gear.js'

const ROOT = path.resolve(import.meta.dirname, '../..')
const man = (race, age, build, h, skin, clothes, hair, shoes, extra = {}) => ({ sex: 'male', race, age, build, h, skin, clothes, hair, shoes, extra })
const woman = (race, age, build, h, skin, clothes, hair, shoes, extra = {}) => ({ sex: 'female', race, age, build, h, skin, clothes, hair, shoes, extra })
const AVG = 'averagemuscle-averageweight', BIG = 'averagemuscle-maxweight', FIT = 'maxmuscle-averageweight', THIN = 'averagemuscle-minweight'
export const PEOPLE = {
  // shipped
  referee: man('caucasian', 'old', AVG, 1.76, 'middleage_caucasian_male', 'male_casualsuit01', 'short04', 'shoes03', { ship: true, face: 0.55 }),
  cornerRed: man('caucasian', 'old', BIG, 1.74, 'old_caucasian_male', 'male_casualsuit04', 'short02', 'shoes05', { ship: true, face: 0.8 }),
  cornerBlue: man('african', 'old', AVG, 1.78, 'middleage_african_male', 'male_casualsuit04', 'short01', 'shoes05', { ship: true, face: 0.6 }),
  announcer: man('caucasian', 'young', AVG, 1.8, 'middleage_caucasian_male', 'male_elegantsuit01', 'short02', 'shoes03', { ship: true, face: 0.4 }),
  // spectators
  c01: man('caucasian', 'young', AVG, 1.79, 'young_caucasian_male', 'male_casualsuit05', 'short02', 'shoes01'),
  c02: man('african', 'young', FIT, 1.83, 'young_african_male', 'male_elegantsuit01', 'short01', 'shoes03'),
  c03: woman('caucasian', 'young', AVG, 1.67, 'young_caucasian_female', 'female_elegantsuit01', 'long01', 'shoes03'),
  c04: man('asian', 'young', AVG, 1.74, 'young_asian_male', 'male_casualsuit01', 'short04', 'shoes02'),
  c05: man('caucasian', 'old', BIG, 1.77, 'old_caucasian_male', 'male_casualsuit03', 'fedora01', 'shoes01'),
  c06: woman('african', 'young', AVG, 1.66, 'young_african_female', 'female_casualsuit01', 'afro01', 'shoes06'),
  c07: man('caucasian', 'old', AVG, 1.8, 'middleage_caucasian_male', 'male_elegantsuit01', 'short04', 'shoes03'),
  c08: woman('asian', 'young', THIN, 1.62, 'young_asian_female', 'female_casualsuit01', 'bob01', 'shoes06'),
  c09: man('african', 'old', BIG, 1.81, 'middleage_african_male', 'male_casualsuit05', 'short01', 'shoes04'),
  c10: man('caucasian', 'young', FIT, 1.84, 'young_caucasian_male2', 'male_casualsuit06', 'short03', 'shoes05'),
  c11: woman('caucasian', 'old', AVG, 1.65, 'middleage_caucasian_female', 'female_elegantsuit01', 'bob02', 'shoes03'),
  c12: man('asian', 'old', AVG, 1.7, 'middleage_asian_male', 'male_elegantsuit01', 'short02', 'shoes04'),
}
const ranges = (file) => {
  const out = new Set(), txt = fs.readFileSync(file, 'utf8'), i = txt.indexOf('delete_verts'); if (i < 0) return out
  const n = txt.slice(i + 12).split(/\s+/).filter((t) => /^(\d+|-)$/.test(t)); for (let k = 0; k < n.length; k++) if (n[k] === '-') { for (let v = +n[k - 1]; v <= +n[k + 1]; v++) out.add(v) } else out.add(+n[k])
  return out
}
const file = (dir, ext) => { const d = path.join(PACK, 'system', dir), f = fs.readdirSync(d).find((x) => x.endsWith(ext)); return f && path.join(d, f) }

const FW = {}; for (const s of ['L', 'R']) for (let f = 1; f <= 5; f++) for (let k = 1; k <= 3; k++) { const n = `finger${f}-${k}.${s}`; FW[n] = new Map(rigW[n] ?? []) }
// weights in the source file are not normalised, and skin between fingers belongs to two of them
const TOTAL = new Float64Array(NV); for (const l of Object.values(rigW)) for (const [v, w] of l) if (w > 0) TOTAL[v] += w
function curl(P, amt) {
  const mean = (n) => { const l = rig.joints[n], s = [0, 0, 0]; for (const i of l) for (let k = 0; k < 3; k++) s[k] += P[i * 3 + k] / l.length; return s }, sub = (a, b) => a.map((v, i) => v - b[i]), cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nz = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l) }
  const rot = (p, o, ax, t) => { const v = sub(p, o), c = Math.cos(t), s = Math.sin(t), d = v[0] * ax[0] + v[1] * ax[1] + v[2] * ax[2], x = cr(ax, v); return v.map((q, i) => q * c + x[i] * s + ax[i] * d * (1 - c) + o[i]) }
  for (const s of ['L', 'R']) {
    const head = (n) => mean(rig.bones[n].head), tail = (n) => mean(rig.bones[n].tail), across = nz(sub(head(`finger5-1.${s}`), head(`finger2-1.${s}`))), J = {}; for (let f = 1; f <= 5; f++) for (let k = 1; k <= 3; k++) J[`${f}-${k}`] = head(`finger${f}-${k}.${s}`); void tail
    const palm = nz(cr(nz(sub(J['3-1'], head(`wrist.${s}`))), across)), sg = s === 'L' ? 1 : -1, orig = P.slice()
    for (let f = 1; f <= 5; f++) {
      const A = f === 1 ? [0.18, 0.3, 0.35] : [0.72, 0.95, 0.55], ax = f === 1 ? nz(palm.map((v) => -v)) : across.map((v) => v), sets = [1, 2, 3].map((k) => FW[`finger${f}-${k}.${s}`]), pt = [1, 2, 3].map((k) => J[`${f}-${k}`])
      const pose = (p, lvl) => { let q = p; for (let k = lvl; k >= 0; k--) q = rot(q, pt[k], ax, A[k] * amt * sg * SIGN); return q }
      for (const v of new Set(sets.flatMap((m) => [...m.keys()]))) { const p = [orig[v * 3], orig[v * 3 + 1], orig[v * 3 + 2]]; sets.forEach((m, k) => { const x = (m.get(v) ?? 0) / TOTAL[v]; if (x > 0) { const q = pose(p, k); for (let i = 0; i < 3; i++) P[v * 3 + i] += (q[i] - p[i]) * x } }) }
    }
  }
}
const SIGN = +(process.env.CURL ?? 1)
async function person(name, c) {
  const P = Float64Array.from(base.pos), o = c.extra.face ?? (c.age === 'old' ? 0.6 : 0), add = (t, w) => { if (w) { try { applyTarget(P, T(t), w) } catch { console.log('missing target', t) } } }
  add(`macrodetails/${c.race}-${c.sex}-young`, 1 - o); add(`macrodetails/${c.race}-${c.sex}-old`, o); add(`macrodetails/universal-${c.sex}-young-${c.build}`, 1 - o); add(`macrodetails/universal-${c.sex}-old-${c.build}`, o)
  let lo = 1e9, hi = -1e9; for (const f of bodyFaces) for (const v of f.v) { lo = Math.min(lo, P[v * 3 + 1]); hi = Math.max(hi, P[v * 3 + 1]) }
  const S = c.h / (hi - lo), X = (p) => [p[0] * S, (p[1] - lo) * S, p[2] * S], J = Object.fromEntries(Object.entries(rig.bones).map(([b, d]) => { const l = rig.joints[d.head], s = [0, 0, 0]; for (const i of l) for (let k = 0; k < 3; k++) s[k] += P[i * 3 + k] / l.length; return [b, X(s)] }))
  // relaxed hands: curl every finger towards the palm, joint by joint
  const flat = P.slice(); curl(P, c.extra.ship ? 1 : 0.6)
  { let worst = 0; const L = (A, i, j) => Math.hypot(A[i * 3] - A[j * 3], A[i * 3 + 1] - A[j * 3 + 1], A[i * 3 + 2] - A[j * 3 + 2]); for (const f of bodyFaces) f.v.forEach((v, i) => { const w = f.v[(i + 1) % f.v.length]; worst = Math.max(worst, L(P, v, w) - L(flat, v, w)) }); if (worst > 0.12) console.warn(name, 'finger curl stretches an edge by', (worst * 10).toFixed(1), 'cm') }
  const all = (p) => { const w = new Float64Array(p.length); for (let i = 0; i < p.length / 3; i++) w.set(X(at(p, i)), i * 3); return w }, world = all(P)
  const cl = file(`clothes/${c.clothes}`, '.mhclo'), sh = file(`clothes/${c.shoes}`, '.mhclo'), hairDir = c.hair.startsWith('fedora') ? `clothes/${c.hair}` : `hair/${c.hair}`, hide = new Set([...ranges(cl), ...ranges(sh)])
  const prims = {}, tex = {}
  prims.skin = makePrim(bodyFaces.filter((f) => !f.v.every((v) => hide.has(v))), world, vertexNormals(world, bodyFaces), vw, (u) => u)
  const part = (key, dir, bone) => { const f = file(dir, '.mhclo'), k = readClo(f), ob = readObj(path.join(k.dir, k.obj)), w = all(fitClo(k, P)); prims[key] = makePrim(ob.faces, w, vertexNormals(w, ob.faces), k.verts.map((q) => (bone ? new Map([[KEEP.indexOf(bone), 1]]) : mixW([[vw[q[0]], q[3]], [vw[q[1]], q[4]], [vw[q[2]], q[5]]]))), (u) => u, undefined, ob.uv); tex[key] = file(dir, '_diffuse.png') ?? file(dir, 'diffuse.png') }
  part('clothes', `clothes/${c.clothes}`); part('shoes', `clothes/${c.shoes}`); part('hair', hairDir, 'head'); part('eyes', 'eyes/low-poly', 'head')
  const sk = path.join(PACK, 'skins02/skins', c.skin), sk2 = path.join(PACK, 'system/skins', c.skin), sd = [sk, sk2].find((d) => fs.existsSync(d) && fs.readdirSync(d).some((x) => /\.png$/.test(x))); tex.skin = path.join(sd, fs.readdirSync(sd).find((x) => /diffuse.*\.png$/.test(x)) ?? fs.readdirSync(sd).find((x) => /\.png$/.test(x))); tex.eyes ??= path.join(PACK, 'system/eyes/materials/brown_eye.png')
  const out = path.join(ROOT, c.extra.ship ? 'public/assets/people' : 'assets-src/people'); fs.mkdirSync(out, { recursive: true })
  const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene(), nodes = KEEP.map((b) => doc.createNode(b)), parentOf = (b) => { const p = rig.bones[b].parent; return p ? keptAncestor(p) : null }
  KEEP.forEach((b, i) => { const p = parentOf(b), h = J[b], q = p ? J[p] : [0, 0, 0]; nodes[i].setTranslation(h.map((v, k) => v - q[k])); if (p) nodes[KEEP.indexOf(p)].addChild(nodes[i]); else scene.addChild(nodes[i]) })
  const acc = (t, a) => doc.createAccessor().setType(t).setArray(a).setBuffer(buf), ibm = new Float32Array(KEEP.length * 16); KEEP.forEach((b, i) => ibm.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -J[b][0], -J[b][1], -J[b][2], 1], i * 16))
  const skin = doc.createSkin('rig').setSkeleton(nodes[0]).setInverseBindMatrices(acc('MAT4', ibm)); nodes.forEach((n) => skin.addJoint(n))
  for (const [pn, d] of Object.entries(prims)) {
    const pr = doc.createPrimitive().setIndices(acc('SCALAR', d.index)).setAttribute('POSITION', acc('VEC3', d.pos)).setAttribute('NORMAL', acc('VEC3', d.nor)).setAttribute('TEXCOORD_0', acc('VEC2', d.uv)).setAttribute('JOINTS_0', acc('VEC4', d.joints)).setAttribute('WEIGHTS_0', acc('VEC4', d.weights))
    scene.addChild(doc.createNode(`m_${pn}`).setMesh(doc.createMesh(`m_${pn}`).addPrimitive(pr)).setSkin(skin))
    const size = pn === 'eyes' || pn === 'shoes' ? 256 : c.extra.ship ? 1024 : 512; await sharp(tex[pn]).resize(size, size, { fit: 'fill' }).webp({ quality: 82 }).toFile(path.join(out, `${name}_${pn}.webp`))
  }
  await doc.transform(prune({ keepAttributes: true, keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14 }))
  await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write(path.join(out, `${name}.glb`), doc)
  const r = (v) => v.map((x) => +x.toFixed(5))
  fs.writeFileSync(path.join(out, `${name}.json`), JSON.stringify({ name, height: c.h, joints: Object.fromEntries(KEEP.map((b) => [b, r(J[b])])), parents: Object.fromEntries(KEEP.map((b) => [b, parentOf(b)])), hands: { L: handFrame(J, 'L'), R: handFrame(J, 'R') }, fingers: { L: J['finger3-1.L'], R: J['finger3-1.R'] } }))
  console.log(name, Object.entries(prims).map(([k, d]) => `${k}:${d.pos.length / 3}`).join(' '))
}
void NV
await MeshoptEncoder.ready
const only = process.argv.slice(2)
for (const [n, c] of Object.entries(PEOPLE)) if (!only.length || only.includes(n)) await person(n, c)
