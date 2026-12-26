// Readers for MakeHuman's plain-text data (CC0). The raw packs already live in the sibling boxing game; they are only read.
import fs from 'node:fs'
import path from 'node:path'

export const SRC = process.env.MH_SRC ?? path.resolve(import.meta.dirname, '../../../awesome-boxing/assets-src')
export const MH = path.join(SRC, 'mh')
export const PACK = path.join(SRC, 'packs')
export const SCALE = 0.1 // MakeHuman works in decimetres

export function readObj(file) {
  const pos = [], uv = [], faces = []
  let group = ''
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (line.startsWith('v ')) { const p = line.trim().split(/\s+/); pos.push(+p[1], +p[2], +p[3]) }
    else if (line.startsWith('vt ')) { const p = line.trim().split(/\s+/); uv.push(+p[1], +p[2]) }
    else if (line.startsWith('g ') || line.startsWith('o ')) group = line.slice(2).trim()
    else if (line.startsWith('f ')) {
      const v = [], t = []
      for (const c of line.trim().split(/\s+/).slice(1)) { const q = c.split('/'); v.push(q[0] - 1); t.push(q[1] ? q[1] - 1 : 0) }
      faces.push({ v, t, group })
    }
  }
  return { pos: Float64Array.from(pos), uv: Float64Array.from(uv), faces }
}

const cache = new Map()
export function readTarget(file) {
  if (cache.has(file)) return cache.get(file)
  const idx = [], d = []
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line || line[0] === '#') continue
    const p = line.trim().split(/\s+/)
    if (p.length < 4) continue
    idx.push(+p[0]); d.push(+p[1], +p[2], +p[3])
  }
  const out = { idx, d }
  cache.set(file, out)
  return out
}
export function applyTarget(pos, target, w) {
  for (let i = 0; i < target.idx.length; i++) {
    const k = target.idx[i] * 3
    pos[k] += target.d[i * 3] * w; pos[k + 1] += target.d[i * 3 + 1] * w; pos[k + 2] += target.d[i * 3 + 2] * w
  }
}

// .mhclo: each vertex is bound to three base vertices with an offset scaled by the body's own proportions.
export function readClo(file) {
  const out = { verts: [], scale: {}, dir: path.dirname(file), obj: null }
  let mode = ''
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line[0] === '#') continue
    const p = line.split(/\s+/)
    if (p[0] === 'obj_file') out.obj = p[1]
    else if (/^[xyz]_scale$/.test(p[0])) out.scale[p[0][0]] = [+p[1], +p[2], +p[3]]
    else if (p[0] === 'verts') mode = 'verts'
    else if (mode === 'verts' && /^-?\d/.test(p[0])) {
      if (p.length === 1) out.verts.push([+p[0], 0, 0, 1, 0, 0, 0, 0, 0])
      else if (p.length >= 9) out.verts.push(p.slice(0, 9).map(Number))
      else if (p.length >= 6) out.verts.push([...p.slice(0, 6).map(Number), 0, 0, 0])
    } else if (p[0] === 'delete_verts') mode = ''
  }
  return out
}
export function fitClo(clo, pos) {
  const s = ['x', 'y', 'z'].map((a, i) => {
    const q = clo.scale[a]
    return q ? Math.abs(pos[q[0] * 3 + i] - pos[q[1] * 3 + i]) / q[2] : 1
  })
  const out = new Float64Array(clo.verts.length * 3)
  clo.verts.forEach(([a, b, c, wa, wb, wc, dx, dy, dz], i) => {
    const o = [dx, dy, dz]
    for (let k = 0; k < 3; k++) out[i * 3 + k] = pos[a * 3 + k] * wa + pos[b * 3 + k] * wb + pos[c * 3 + k] * wc + o[k] * s[k]
  })
  return out
}

// ---- small vector helpers ----
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s]
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = (a) => Math.hypot(a[0], a[1], a[2])
export const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
export const at = (arr, i) => [arr[i * 3], arr[i * 3 + 1], arr[i * 3 + 2]]
export const lerp = (a, b, t) => a + (b - a) * t
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

export function vertexNormals(pos, faces) {
  const n = new Float64Array(pos.length)
  for (const f of faces) {
    const v = f.v ?? f
    for (let i = 1; i < v.length - 1; i++) {
      const a = v[0] * 3, b = v[i] * 3, c = v[i + 1] * 3
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2]
      const wx = pos[c] - pos[a], wy = pos[c + 1] - pos[a + 1], wz = pos[c + 2] - pos[a + 2]
      const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx
      for (const k of [a, b, c]) { n[k] += x; n[k + 1] += y; n[k + 2] += z }
    }
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l }
  return n
}
