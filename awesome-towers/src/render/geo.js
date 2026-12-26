import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Tiny modelling kit: build a part out of coloured primitives, merged into one geometry.
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), C = new THREE.Color()
export class Shape {
  constructor() { this.g = [] }
  add(geo, color, o = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo
    if (o.taper) { const p = g.attributes.position, h = o.taperH ?? 1; for (let i = 0; i < p.count; i++) { const k = 1 + (o.taper - 1) * (p.getY(i) / h + 0.5); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k) } }
    if (o.bend) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + o.bend * p.getY(i) ** 2) }
    const [x = 0, y = 0, z = 0] = o.at ?? [], [rx = 0, ry = 0, rz = 0] = o.rot ?? [], s = o.scale ?? 1, S = Array.isArray(s) ? s : [s, s, s]
    M.compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), new THREE.Vector3(...S)); g.applyMatrix4(M)
    if (S[0] * S[1] * S[2] < 0) { const p = g.attributes.position; for (let i = 0; i < p.count; i += 3) for (let a = 0; a < 3; a++) { const t = p.array[i * 3 + a + 3]; p.array[i * 3 + a + 3] = p.array[i * 3 + a + 6]; p.array[i * 3 + a + 6] = t } }
    if (o.flat !== false && !o.smooth) g.computeVertexNormals()
    const n = g.attributes.position.count, c = new Float32Array(n * 3), top = o.top && new THREE.Color(o.top)
    C.set(color)
    const k = o.glow ?? 1, p = g.attributes.position
    let lo = 1e9, hi = -1e9
    if (top) for (let i = 0; i < n; i++) { lo = Math.min(lo, p.getY(i)); hi = Math.max(hi, p.getY(i)) }
    for (let i = 0; i < n; i++) { const t = top ? (p.getY(i) - lo) / (hi - lo || 1) : 0; c[i * 3] = (top ? C.r + (top.r - C.r) * t : C.r) * k; c[i * 3 + 1] = (top ? C.g + (top.g - C.g) * t : C.g) * k; c[i * 3 + 2] = (top ? C.b + (top.b - C.b) * t : C.b) * k }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3))
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(a)) g.deleteAttribute(a)
    this.g.push(g)
    return this
  }
  box(w, h, d, color, o = {}) { const r = Math.min(o.r ?? 0.12 * Math.min(w, h, d) + 0.01, Math.min(w, h, d) * 0.48); return this.add(new RoundedBoxGeometry(w, h, d, o.seg ?? 1, r), color, { taperH: h, ...o }) }
  ball(r, color, o = {}) { return this.add(new THREE.IcosahedronGeometry(r, o.d ?? 2), color, { smooth: o.d === undefined || o.d > 1, ...o }) }
  cyl(r0, r1, h, color, o = {}) { return this.add(new THREE.CylinderGeometry(r1, r0, h, o.n ?? 10, 1, !!o.open), color, o) }
  cone(r, h, color, o = {}) { return this.add(new THREE.ConeGeometry(r, h, o.n ?? 8), color, o) }
  ring(r, t, color, o = {}) { return this.add(new THREE.TorusGeometry(r, t, o.k ?? 6, o.n ?? 18, o.arc ?? Math.PI * 2), color, { smooth: true, ...o }) }
  rock(r, color, o = {}) { return this.add(new THREE.DodecahedronGeometry(r, 0), color, o) }
  done() { const g = mergeGeometries(this.g, false); smoothNormals(g); g.computeBoundingSphere(); return g }
}
// Averaged normals by position, for the outline hull.
export function smoothNormals(g) {
  const p = g.attributes.position, n = g.attributes.normal, m = new Map(), key = (i) => `${Math.round(p.getX(i) * 500)},${Math.round(p.getY(i) * 500)},${Math.round(p.getZ(i) * 500)}`
  for (let i = 0; i < p.count; i++) { const k = key(i), v = m.get(k) ?? [0, 0, 0]; v[0] += n.getX(i); v[1] += n.getY(i); v[2] += n.getZ(i); m.set(k, v) }
  const o = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) { const v = m.get(key(i)), l = Math.hypot(...v) || 1; o[i * 3] = v[0] / l; o[i * 3 + 1] = v[1] / l; o[i * 3 + 2] = v[2] / l }
  g.setAttribute('onormal', new THREE.BufferAttribute(o, 3))
}
export const shape = (fn) => { const s = new Shape(); fn(s); return s.done() }
