import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Modelling kit: a model is a pile of coloured primitives merged into one geometry. Each piece belongs to a moving
// part (leg, turret, wheel ...) that the shader in mats.js animates, so a whole army of one type is a single draw.
export const PART = { body: 0, leg: 1, swing: 2, turret: 3, barrel: 4, wheel: 5, cloth: 6, spin: 7, pulse: 8, sway: 9, recoil: 10, still: 11 }
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), C = new THREE.Color(), V = new THREE.Vector3(), S3 = new THREE.Vector3()
export class Shape {
  constructor() { this.g = []; this.part(0); this.f = 0; this.off = [0, 0, 0]; this.turn = 0 }
  // following pieces move as this part, around this point; phase shifts the timing (0 and 1 are opposite legs)
  part(name, pivot = [0, 0, 0], phase = 0) { this.k = typeof name === 'number' ? name : PART[name]; this.pv = pivot; this.ph = phase; return this }
  // following pieces belong to figure i of a squad, standing at x, z
  fig(i, x = 0, z = 0, turn = 0) { this.f = i; this.off = [x, 0, z]; this.turn = turn; return this }
  add(geo, color, o = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position
    if (o.taper !== undefined) { const h = o.th ?? 1; for (let i = 0; i < p.count; i++) { const k = 1 + (o.taper - 1) * (p.getY(i) / h + 0.5); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k) } }
    const [x = 0, y = 0, z = 0] = o.at ?? [], [rx = 0, ry = 0, rz = 0] = o.rot ?? [], s = o.scale ?? 1, sc = Array.isArray(s) ? s : [s, s, s]
    M.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S3.set(...sc)); g.applyMatrix4(M)
    let pv = this.pv
    if (this.turn || this.off[0] || this.off[2]) { M.makeRotationY(this.turn); M.setPosition(...this.off); g.applyMatrix4(M); pv = V.set(...pv).applyMatrix4(M).toArray() }
    if (!o.smooth) g.computeVertexNormals()
    const n = p.count, c = new Float32Array(n * 3), a = new Float32Array(n * 4), b = new Float32Array(n * 3), tc = color === 'team' ? 1 : color === 'team2' ? 0.55 : 0
    C.set(tc ? '#ffffff' : color); const k = (o.glow ?? 1) * (tc === 0.55 ? 0.6 : 1)
    for (let i = 0; i < n; i++) { c[i * 3] = C.r * k; c[i * 3 + 1] = C.g * k; c[i * 3 + 2] = C.b * k; a[i * 4] = this.k; a[i * 4 + 1] = this.ph; a[i * 4 + 2] = this.f; a[i * 4 + 3] = tc ? 1 : o.glow > 1 ? 2 : 0; b[i * 3] = pv[0]; b[i * 3 + 1] = pv[1]; b[i * 3 + 2] = pv[2] }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aPart', new THREE.BufferAttribute(a, 4)); g.setAttribute('aPivot', new THREE.BufferAttribute(b, 3))
    for (const n2 of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'aPart', 'aPivot'].includes(n2)) g.deleteAttribute(n2)
    this.g.push(g); return this
  }
  box(w, h, d, color, o = {}) { return this.add(new THREE.BoxGeometry(w, h, d), color, { th: h, ...o }) }
  ball(r, color, o = {}) { return this.add(new THREE.IcosahedronGeometry(r, o.d ?? 1), color, o) }
  cyl(r0, r1, h, color, o = {}) { return this.add(new THREE.CylinderGeometry(r1, r0, h, o.n ?? 7, 1, !!o.open), color, o) }
  cone(r, h, color, o = {}) { return this.add(new THREE.ConeGeometry(r, h, o.n ?? 6), color, o) }
  ring(r, t, color, o = {}) { return this.add(new THREE.TorusGeometry(r, t, o.k ?? 4, o.n ?? 12, o.arc ?? Math.PI * 2), color, o) }
  rock(r, color, o = {}) { return this.add(new THREE.DodecahedronGeometry(r, 0), color, o) }
  // a rod from a to b
  rod(a, b, r, color, o = {}) { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz), ry = Math.atan2(dx, dz), rx = Math.acos(Math.max(-1, Math.min(1, dy / L))); return this.add(new THREE.CylinderGeometry(o.r1 ?? r, r, L, o.n ?? 5), color, { ...o, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], rot: [rx, ry, 0] }) }
  done() { const g = mergeGeometries(this.g, false); g.computeBoundingBox(); return g }
}
export const shape = (fn) => { const s = new Shape(); fn(s); return s.done() }
