// Loads a boxer and exposes what the game drives: bones, face shapes, damage, sweat and impact ripples.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { DamageMap } from './damage.js'
import { IMPACTS, makeShared, skinMaterial } from './skin.js'
import { buildHair, hairMask } from './hair.js'
import { gloveMaterial, bootMaterial, trunksMaterial, eyeMaterial } from './gear.js'

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const texLoader = new THREE.TextureLoader()
export function loadTex(url, srgb = false, repeat = false) {
  const t = texLoader.load(url)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.flipY = false; t.anisotropy = 8
  return t
}
export const san = (n) => n.replace('.', '')

// How hollow or raised each point is, from the mesh itself: darkens the grooves between muscles and lifts their crests.
function crease(g, k) {
  const P = g.attributes.position, N = g.attributes.normal, I = g.index.array, n = P.count, id = new Uint32Array(n), map = new Map(); let u = 0
  for (let i = 0; i < n; i++) { const key = `${Math.round(P.getX(i) * 1e4)}_${Math.round(P.getY(i) * 1e4)}_${Math.round(P.getZ(i) * 1e4)}`; let v = map.get(key); if (v === undefined) map.set(key, (v = u++)); id[i] = v }
  const nb = Array.from({ length: u }, () => new Set()), p = new Float32Array(u * 3), m = new Float32Array(u * 3); for (let i = 0; i < n; i++) { p.set([P.getX(i), P.getY(i), P.getZ(i)], id[i] * 3); m.set([N.getX(i), N.getY(i), N.getZ(i)], id[i] * 3) }
  for (let i = 0; i < I.length; i += 3) for (let c = 0; c < 3; c++) { const a = id[I[i + c]], b = id[I[i + ((c + 1) % 3)]]; nb[a].add(b); nb[b].add(a) }
  let h = new Float32Array(u); for (let i = 0; i < u; i++) { let s = 0; for (const j of nb[i]) { const dx = p[j * 3] - p[i * 3], dy = p[j * 3 + 1] - p[i * 3 + 1], dz = p[j * 3 + 2] - p[i * 3 + 2]; s += (dx * m[i * 3] + dy * m[i * 3 + 1] + dz * m[i * 3 + 2]) / (dx * dx + dy * dy + dz * dz + 1e-7) } h[i] = s / Math.max(1, nb[i].size) }
  for (let r = 0; r < 3; r++) { const q = new Float32Array(u); for (let i = 0; i < u; i++) { let s = h[i] * 2; for (const j of nb[i]) s += h[j]; q[i] = s / (nb[i].size + 2) } h = q }
  const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = Math.max(-1, Math.min(1, (h[id[i]] + 4) * 0.055 * k)); g.setAttribute('crease', new THREE.BufferAttribute(a, 1))
}

// Expressions blended on the CPU: each shape stores only the points it moves, so a face costs about a millisecond
// instead of dozens of texture reads per vertex in every render and shadow pass.
class Blend {
  constructor(mesh, head) {
    const g = mesh.geometry, P = g.morphAttributes.position, N = g.morphAttributes.normal, n = g.attributes.position.count; this.head = head; this.dict = mesh.morphTargetDictionary; this.w = new Float32Array(P.length); this.last = new Float32Array(P.length).fill(-1); this.n = n
    this.t = P.map((p, k) => { const q = N[k], ix = [], d = []; for (let i = 0; i < n; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i); if (Math.abs(a) + Math.abs(b) + Math.abs(c) > 6e-5) { ix.push(i * 3); d.push(a, b, c, q.getX(i), q.getY(i), q.getZ(i)) } } return { ix: Uint32Array.from(ix), d: Float32Array.from(d) } })
    this.bp = head ? null : g.attributes.position.array.slice(); if (!g.attributes.normal.isFloat) { const a = g.attributes.normal, f = new Float32Array(n * 3); for (let i = 0; i < n; i++) f.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3); g.setAttribute('normal', new THREE.BufferAttribute(f, 3)) } this.bn = head ? null : g.attributes.normal.array.slice()
    this.p = head ? new THREE.BufferAttribute(new Float32Array(n * 3), 3) : g.attributes.position; this.q = head ? new THREE.BufferAttribute(new Float32Array(n * 3), 3) : g.attributes.normal; this.p.setUsage(THREE.DynamicDrawUsage); this.q.setUsage(THREE.DynamicDrawUsage); if (head) { g.setAttribute('mPos', this.p); g.setAttribute('mNor', this.q) }
    g.morphAttributes = {}; mesh.morphTargetInfluences = undefined; mesh.morphTargetDictionary = undefined
  }
  update() {
    let ch = 0; for (let i = 0; i < this.w.length; i++) ch = Math.max(ch, Math.abs(this.w[i] - this.last[i])); if (ch < 0.004) return; this.last.set(this.w); const p = this.p.array, q = this.q.array; if (this.head) { p.fill(0); q.fill(0) } else { p.set(this.bp); q.set(this.bn) }
    for (let k = 0; k < this.t.length; k++) { const w = this.w[k]; if (w < 0.002) continue; const { ix, d } = this.t[k]; for (let i = 0, j = 0; i < ix.length; i++, j += 6) { const a = ix[i]; p[a] += d[j] * w; p[a + 1] += d[j + 1] * w; p[a + 2] += d[j + 2] * w; q[a] += d[j + 3] * w; q[a + 1] += d[j + 4] * w; q[a + 2] += d[j + 5] * w } }
    this.p.needsUpdate = this.q.needsUpdate = true
  }
}

export class FighterModel {
  static async load(name, look) {
    const [gltf, meta] = await Promise.all([loader.loadAsync(`/assets/${name}.glb`), fetch(`/assets/${name}.json`).then((r) => r.json())])
    return new FighterModel(name, gltf, meta, look)
  }
  constructor(name, gltf, meta, look) {
    this.name = name; this.meta = meta; this.look = look
    this.group = new THREE.Group(); this.bones = {}; this.meshes = {}
    const src = {}
    gltf.scene.traverse((o) => { if (o.isSkinnedMesh) src[o.name.slice(2)] = o })
    // one clean skeleton, in metres, with identity bind rotations
    const list = Object.keys(meta.joints).map((b) => { const o = new THREE.Bone(); o.name = san(b); this.bones[b] = o; return o })
    for (const [b, p] of Object.entries(meta.parents)) {
      const h = meta.joints[b], q = p ? meta.joints[p] : [0, 0, 0]
      this.bones[b].position.set(h[0] - q[0], h[1] - q[1], h[2] - q[2]); this.bones[b].userData.rest = this.bones[b].position.clone()
      if (p) this.bones[p].add(this.bones[b]); else this.group.add(this.bones[b])
    }
    this.group.updateMatrixWorld(true)
    this.skeleton = new THREE.Skeleton(list)
    const order = Object.keys(meta.joints)
    this.shared = makeShared()
    for (const [n, m] of Object.entries(src)) {
      // undo the file's quantisation so vertex positions are real resting-space metres again
      const g = m.geometry.clone(), b0 = m.skeleton.bones[0], key = order.find((b) => san(b) === b0.name)
      const deq = new THREE.Matrix4().makeTranslation(...meta.joints[key]).multiply(m.skeleton.boneInverses[0])
      const float = (a, mat, dir) => { const out = new Float32Array(a.count * 3), v = new THREE.Vector3(); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); if (dir) v.applyMatrix3(mat); else v.applyMatrix4(mat); v.toArray(out, i * 3) } return new THREE.BufferAttribute(out, 3) }
      g.setAttribute('position', float(g.attributes.position, deq))
      const lin = new THREE.Matrix3().setFromMatrix4(deq)
      if (g.morphAttributes.position) g.morphAttributes.position = g.morphAttributes.position.map((a) => float(a, lin, true))
      // joint indices follow this mesh's own skin order; map them onto the shared skeleton
      const remap = m.skeleton.bones.map((b) => order.findIndex((k) => san(k) === b.name)), J = g.attributes.skinIndex, nj = new Uint16Array(J.count * 4)
      for (let i = 0; i < J.count; i++) for (let k = 0; k < 4; k++) nj[i * 4 + k] = remap[J.getComponent(i, k)]
      g.setAttribute('skinIndex', new THREE.BufferAttribute(nj, 4))
      const s = new THREE.SkinnedMesh(g, undefined)
      s.name = n; s.morphTargetDictionary = m.morphTargetDictionary; s.morphTargetInfluences = m.morphTargetInfluences?.slice()
      s.frustumCulled = false; s.castShadow = !['lashes', 'brows', 'eyes', 'mouth', 'teeth', 'tongue', 'hand'].includes(n); s.receiveShadow = true
      s.bind(this.skeleton, new THREE.Matrix4())
      this.meshes[n] = s
      if (n !== 'hand') this.group.add(s)
    }
    for (const n of ['head', 'body', 'hand']) crease(this.meshes[n].geometry, n === 'head' ? 0.55 : 1)
    hairMask(this.meshes.head.geometry, meta.joints.head)
    this.buildMaterials()
    this.hair = buildHair(this); this.group.add(this.hair)
    this.blends = Object.entries(this.meshes).filter(([, m]) => m.morphTargetInfluences && m.geometry.morphAttributes.position).map(([n, m]) => new Blend(m, n === 'head'))
    this.impact = 0
  }
  buildMaterials() {
    const T = `/assets/tex/${this.name}`, M = this.meshes, L = this.look
    this.dmgHead = new DamageMap(M.head.geometry, 1024); this.dmgBody = new DamageMap(M.body.geometry, 1024)
    const bodyCol = loadTex(`${T}_body_col.webp`, true)
    M.head.material = skinMaterial({ map: loadTex(`${T}_head_col.webp`, true), normalMap: loadTex(`${T}_head_nor.webp`), specMap: loadTex(`${T}_head_spc.webp`), damage: this.dmgHead, shared: this.shared, region: 'head', tone: L.tone, sss: L.sss, hairColor: L.hair, beard: L.beard })
    M.body.material = skinMaterial({ map: bodyCol, normalMap: loadTex(`${T}_body_nor.webp`), specMap: loadTex(`${T}_body_spc.webp`), damage: this.dmgBody, shared: this.shared, region: 'body', tone: L.tone, sss: L.sss })
    M.mouth.material = new THREE.MeshPhysicalMaterial({ map: bodyCol, color: L.mouth ?? 0x9a5a52, roughness: 0.35, clearcoat: 0.5, clearcoatRoughness: 0.2, side: THREE.DoubleSide })
    M.eyes.material = eyeMaterial(loadTex(`${T}_eye.webp`, true), this, L.iris)
    M.lashes.material = new THREE.MeshStandardMaterial({ map: loadTex('/assets/tex/lash.webp', true), color: 0x0c0806, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.9 })
    M.brows.material = new THREE.MeshStandardMaterial({ map: loadTex(`${T}_brow.webp`, true), color: L.hair, transparent: true, depthWrite: false, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 })
    // a fitted mouthguard covers the upper teeth
    M.teeth.material = new THREE.MeshPhysicalMaterial({ map: loadTex('/assets/tex/teeth.webp', true), color: L.guard, roughness: 0.28, clearcoat: 0.9, clearcoatRoughness: 0.12 })
    M.tongue.material = new THREE.MeshPhysicalMaterial({ map: loadTex('/assets/tex/tongue.webp', true), color: 0xb08078, roughness: 0.35, clearcoat: 0.5 })
    M.trunks.material = trunksMaterial(L)
    M.gloveL.material = gloveMaterial(L, this.shared, 1, this.gloveAxis('L')); M.gloveR.material = gloveMaterial(L, this.shared, 1, this.gloveAxis('R'))
    M.bootL.material = M.bootR.material = bootMaterial(L)
  }
  // the mouthguard comes out between rounds
  guardIn(on) { this.meshes.teeth.material.color.setHex(on ? this.look.guard : 0xb8a88c) }
  // the glove's own axes in the resting pose: thumb side, knuckles, back of the hand
  gloveAxis(s) { const h = this.meta.hands[s], v = (k) => new THREE.Vector3(...h[k]); return { uGo: { value: v('o') }, uGx: { value: v('x').normalize() }, uGy: { value: v('y').normalize() }, uGz: { value: v('z').normalize() } } }
  morph(name, v) { for (const b of this.blends) { const i = b.dict[name]; if (i !== undefined) b.w[i] = v } }
  hit(p, dir, strength) {
    const s = this.shared, i = (this.impact = (this.impact + 1) % IMPACTS)
    s.uImpP.value[i].set(p.x, p.y, p.z, 0); s.uImpD.value[i].set(dir.x, dir.y, dir.z, strength)
  }
  update(dt, renderer) {
    this.shared.uTime.value += dt; for (const b of this.blends) b.update()
    for (let i = 0; i < IMPACTS; i++) { const a = this.shared.uImpP.value[i]; a.w += dt; if (a.w > 1.2) this.shared.uImpD.value[i].w = 0 }
    this.dmgHead.update(renderer); this.dmgBody.update(renderer)
  }
}
