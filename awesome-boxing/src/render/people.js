// Clothed people sharing the boxers' skeleton, so the same rig animates them.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { loadTex } from './fighter.js'

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), san = (n) => n.replace('.', '')
export class PersonModel {
  // tint: { top, bottom, split } recolours clothes above and below a resting height in metres
  static async load(name, tint = null, dir = '/assets/people') {
    const [g, meta] = await Promise.all([loader.loadAsync(`${dir}/${name}.glb`), fetch(`${dir}/${name}.json`).then((r) => r.json())]); return new PersonModel(name, g, meta, tint, dir)
  }
  constructor(name, gltf, meta, tint, dir) {
    this.meta = meta; this.group = new THREE.Group(); this.bones = {}; this.meshes = {}
    const order = Object.keys(meta.joints), list = order.map((b) => (this.bones[b] = Object.assign(new THREE.Bone(), { name: san(b) })))
    for (const [b, p] of Object.entries(meta.parents)) { const h = meta.joints[b], q = p ? meta.joints[p] : [0, 0, 0]; this.bones[b].position.set(h[0] - q[0], h[1] - q[1], h[2] - q[2]); (p ? this.bones[p] : this.group).add(this.bones[b]) }
    this.group.updateMatrixWorld(true); this.skeleton = new THREE.Skeleton(list)
    const src = []; gltf.scene.traverse((o) => { if (o.isSkinnedMesh) src.push(o) })
    for (const m of src) {
      const n = m.name.slice(2), g = m.geometry.clone(), b0 = m.skeleton.bones[0], key = order.find((b) => san(b) === b0.name), deq = new THREE.Matrix4().makeTranslation(...meta.joints[key]).multiply(m.skeleton.boneInverses[0]), a = g.attributes.position, out = new Float32Array(a.count * 3), v = new THREE.Vector3()
      for (let i = 0; i < a.count; i++) v.fromBufferAttribute(a, i).applyMatrix4(deq).toArray(out, i * 3)
      g.setAttribute('position', new THREE.BufferAttribute(out, 3))
      const remap = m.skeleton.bones.map((b) => order.findIndex((k) => san(k) === b.name)), J = g.attributes.skinIndex, nj = new Uint16Array(J.count * 4); for (let i = 0; i < J.count; i++) for (let k = 0; k < 4; k++) nj[i * 4 + k] = remap[J.getComponent(i, k)]
      g.setAttribute('skinIndex', new THREE.BufferAttribute(nj, 4))
      const map = loadTex(`${dir}/${name}_${n}.webp`, true, true), mat = new THREE.MeshStandardMaterial({ map, roughness: { skin: 0.55, clothes: 0.86, shoes: 0.45, hair: 0.6, eyes: 0.15 }[n] })
      if (n === 'hair') { mat.alphaTest = 0.4; mat.side = THREE.DoubleSide } if (n === 'clothes') mat.side = THREE.DoubleSide
      if (n === 'clothes' && tint) mat.onBeforeCompile = (s) => {
        s.uniforms.uTop = { value: new THREE.Color(tint.top) }; s.uniforms.uBot = { value: new THREE.Color(tint.bottom) }; s.uniforms.uSplit = { value: tint.split }
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vRestY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRestY = position.y;')
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRestY; uniform vec3 uTop, uBot; uniform float uSplit;').replace('#include <map_fragment>', `#include <map_fragment>
          { float l = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)), up = step(uSplit, vRestY); diffuseColor.rgb = mix(uBot, uTop, up) * (0.45 + 0.55 * smoothstep(0.0, mix(0.35, 0.22, up), l)); }`)
      }
      const s = new THREE.SkinnedMesh(g, mat); s.name = n; s.castShadow = n !== 'eyes'; s.receiveShadow = true; s.frustumCulled = false; s.bind(this.skeleton, new THREE.Matrix4()); this.meshes[n] = s; this.group.add(s)
    }
  }
}
