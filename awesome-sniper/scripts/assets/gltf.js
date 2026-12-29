// Reads a Poly Haven gltf: every node's meshes in world space, plus decoded pictures.
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
const SRC = path.resolve(import.meta.dirname, '../../assets-src/models'), TYPES = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }
export function readModel(id) {
  const dir = path.join(SRC, id), j = JSON.parse(fs.readFileSync(path.join(dir, `${id}.gltf`))), bin = j.buffers.map((b) => fs.readFileSync(path.join(dir, b.uri)))
  const acc = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], T = TYPES[a.componentType], n = SIZE[a.type], b = bin[v.buffer], o = b.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0); if (v.byteStride && v.byteStride !== n * T.BYTES_PER_ELEMENT) { const out = new T(a.count * n), s = new DataView(b.buffer); void s; for (let k = 0; k < a.count; k++) out.set(new T(b.buffer.slice(o + k * v.byteStride, o + k * v.byteStride + n * T.BYTES_PER_ELEMENT)), k * n); return out } return new T(b.buffer.slice(o, o + a.count * n * T.BYTES_PER_ELEMENT)) }
  const nodes = []
  const walk = (i, m) => {
    const n = j.nodes[i], t = n.translation ?? [0, 0, 0], s = n.scale ?? [1, 1, 1], [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], R = [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]
    const pt = (p) => m([R[0] * p[0] * s[0] + R[1] * p[1] * s[1] + R[2] * p[2] * s[2] + t[0], R[3] * p[0] * s[0] + R[4] * p[1] * s[1] + R[5] * p[2] * s[2] + t[1], R[6] * p[0] * s[0] + R[7] * p[1] * s[1] + R[8] * p[2] * s[2] + t[2]])
    if (n.mesh !== undefined) nodes.push({ name: n.name, at: pt([0, 0, 0]), prims: j.meshes[n.mesh].primitives.map((p) => { const pos = acc(p.attributes.POSITION), nor = acc(p.attributes.NORMAL), o = pt([0, 0, 0]); for (let k = 0; k < pos.length; k += 3) { const a = pt([pos[k], pos[k + 1], pos[k + 2]]), b = pt([nor[k], nor[k + 1], nor[k + 2]]), l = Math.hypot(b[0] - o[0], b[1] - o[1], b[2] - o[2]) || 1; pos.set([a[0] - o[0], a[1] - o[1], a[2] - o[2]], k); nor.set([(b[0] - o[0]) / l, (b[1] - o[1]) / l, (b[2] - o[2]) / l], k) } return { mat: j.materials[p.material].name, pos, nor, uv: p.attributes.TEXCOORD_0 === undefined ? new Float32Array((pos.length / 3) * 2) : acc(p.attributes.TEXCOORD_0), idx: Uint32Array.from(acc(p.indices)) } }) })
    for (const c of n.children ?? []) walk(c, pt)
  }
  for (const r of j.scenes?.[j.scene ?? 0]?.nodes ?? j.nodes.map((_, i) => i)) walk(r, (p) => p)
  const files = fs.readdirSync(path.join(dir, 'textures')), find = (...need) => { const f = files.filter((q) => need.every((k) => (k instanceof RegExp ? k.test(q) : q.includes(k)))).sort((a, b) => a.length - b.length)[0]; return f && path.join(dir, 'textures', f) }
  return { id, nodes, find }
}
// raw pixels of a picture at a chosen size
export async function pixels(file, w, h = w, ch = 3) { let s = sharp(file).resize(w, h, { fit: 'fill' }); s = ch === 1 ? s.greyscale() : ch === 3 ? s.removeAlpha() : s.ensureAlpha(); const { data, info } = await s.toColourspace(ch === 1 ? 'b-w' : 'srgb').raw({ depth: 'uchar' }).toBuffer({ resolveWithObject: true }); if (info.channels === ch) return data; const o = Buffer.alloc(w * h * ch); for (let i = 0; i < w * h; i++) for (let c = 0; c < ch; c++) o[i * ch + c] = data[i * info.channels + Math.min(c, info.channels - 1)]; return o }
