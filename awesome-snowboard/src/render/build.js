// A small modelling kit: boxes, tubes, lofts and snow slabs collected by material, then merged into one mesh per material.
import * as THREE from 'three'
import { lit, surfaceMat, texture } from './assets.js'

const SCALE = { planks: 2.6, brick: 1.9, plaster: 3.2, concrete: 3, corrugated: 2.4, slate: 2.6, metal: 1.4, deck: 2.2, painted: 2, bark: 1.4, snow: 2.8, plain: 1, glow: 1, glass: 1, sign: 1, flag: 1 }
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3()

export class Build {
  constructor() { this.sets = new Map(); this.m = new THREE.Matrix4(); this.stack = []; this.tint = [1, 1, 1] }
  set(mat) { let s = this.sets.get(mat); if (!s) this.sets.set(mat, (s = { p: [], n: [], u: [], c: [], i: [] })); return s }
  push(x = 0, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0) { this.stack.push(this.m.clone()); this.m.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')).setPosition(x, y, z)); return this }
  pop() { this.m.copy(this.stack.pop()); return this }
  at(x, y, z, yaw, fn) { this.push(x, y, z, yaw); fn(this); return this.pop() }
  color(c) { const k = new THREE.Color(c); this.tint = [k.r, k.g, k.b]; return this }
  vert(s, p, n, u, v) { A.set(...p).applyMatrix4(this.m); N.set(...n).transformDirection(this.m); s.p.push(A.x, A.y, A.z); s.n.push(N.x, N.y, N.z); s.u.push(u, v); s.c.push(...this.tint); return s.p.length / 3 - 1 }
  // a, b, c, d run anticlockwise seen from the front; uv in metres unless given
  quad(mat, a, b, c, d, uv) {
    const s = this.set(mat), k = 1 / (SCALE[mat] ?? 1); A.set(...a); B.set(...b).sub(A); C.set(...d).sub(A); const w = B.length() * k, h = C.length() * k; B.cross(C).normalize(); const n = [B.x, B.y, B.z], q = uv ?? [[0, 0], [w, 0], [w, h], [0, h]], o = [a, b, c, d].map((p, i) => this.vert(s, p, n, q[i][0], q[i][1])); s.i.push(o[0], o[1], o[2], o[0], o[2], o[3]); return this
  }
  // centre and size; `skip` leaves out hidden faces: any of 'x-', 'x+', 'y-', 'y+', 'z-', 'z+'
  box(mat, x, y, z, w, h, d, skip = '') {
    const a = x - w / 2, b = x + w / 2, c = y - h / 2, e = y + h / 2, f = z - d / 2, g = z + d / 2
    if (!skip.includes('z+')) this.quad(mat, [a, c, g], [b, c, g], [b, e, g], [a, e, g]); if (!skip.includes('z-')) this.quad(mat, [b, c, f], [a, c, f], [a, e, f], [b, e, f]); if (!skip.includes('x+')) this.quad(mat, [b, c, g], [b, c, f], [b, e, f], [b, e, g]); if (!skip.includes('x-')) this.quad(mat, [a, c, f], [a, c, g], [a, e, g], [a, e, f]); if (!skip.includes('y+')) this.quad(mat, [a, e, g], [b, e, g], [b, e, f], [a, e, f]); if (!skip.includes('y-')) this.quad(mat, [a, c, f], [b, c, f], [b, c, g], [a, c, g]); return this
  }
  tri(mat, a, b, c) { const s = this.set(mat), k = 1 / (SCALE[mat] ?? 1); A.set(...a); B.set(...b).sub(A); C.set(...c).sub(A); N.copy(B).cross(C).normalize(); const n = [N.x, N.y, N.z], o = [a, b, c].map((p) => this.vert(s, p, n, (p[0] + p[2]) * k, p[1] * k)); s.i.push(...o); return this }
  // round bar along a path, radius constant or per point, ends closed when `cap`
  tube(mat, pts, r, seg = 8, cap = true) {
    const s = this.set(mat), P = pts.map((p) => new THREE.Vector3(...p)), k = 1 / (SCALE[mat] ?? 1), base = s.p.length / 3; let up = null, len = 0
    P.forEach((p, i) => {
      const t = new THREE.Vector3(); if (i < P.length - 1) t.add(P[i + 1].clone().sub(p).normalize()); if (i > 0) t.add(p.clone().sub(P[i - 1]).normalize()); t.normalize(); if (!up) up = Math.abs(t.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0); up.addScaledVector(t, -up.dot(t)).normalize(); const x = new THREE.Vector3().crossVectors(up, t), R = Array.isArray(r) ? r[i] : r; if (i) len += p.distanceTo(P[i - 1])
      for (let j = 0; j <= seg; j++) { const a = (j / seg) * Math.PI * 2, n = up.clone().multiplyScalar(Math.cos(a)).addScaledVector(x, Math.sin(a)); this.vert(s, [p.x + n.x * R, p.y + n.y * R, p.z + n.z * R], [n.x, n.y, n.z], (j / seg) * Math.max(1, Math.round(6.28 * R * k)), len * k) }
    })
    for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < seg; j++) { const a = base + i * (seg + 1) + j, b = a + 1, c = a + seg + 1, d = c + 1; s.i.push(a, c, b, b, c, d) }
    if (cap) for (const e of [0, P.length - 1]) { const q = P[e], nb = P[e ? e - 1 : 1], n = q.clone().sub(nb).normalize(), o = this.vert(s, [q.x, q.y, q.z], [n.x, n.y, n.z], 0, 0), f = base + e * (seg + 1), rim = []; const R = Array.isArray(r) ? r[e] : r; if (R < 1e-4) continue; for (let j = 0; j <= seg; j++) { const i = (f + j) * 3, inv = new THREE.Vector3(s.p[i], s.p[i + 1], s.p[i + 2]); s.p.push(inv.x, inv.y, inv.z); s.n.push(s.n[o * 3], s.n[o * 3 + 1], s.n[o * 3 + 2]); s.u.push(0, 0); s.c.push(...this.tint); rim.push(s.p.length / 3 - 1) } for (let j = 0; j < seg; j++) if (e) s.i.push(o, rim[j + 1], rim[j]); else s.i.push(o, rim[j], rim[j + 1]) }
    return this
  }
  bar(mat, a, b, r, seg = 8) { return this.tube(mat, [a, b], r, seg) }
  // skin over cross-sections [z, cy, halfWidth, halfHeight, power]
  loft(mat, secs, seg = 20, o = {}) {
    const s = this.set(mat), base = s.p.length / 3, P = (i, j) => { const [z, cy, w, h, e = 2, cx = 0] = secs[i], a = (j / seg) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), f = (v) => Math.sign(v) * Math.abs(v) ** (2 / e); return new THREE.Vector3(cx + f(q) * w, cy + f(c) * h, z) }
    for (let i = 0; i < secs.length; i++) for (let j = 0; j <= seg; j++) { const p = P(i, j), u = P(i, j + 0.01).sub(P(i, j - 0.01)), v = P(Math.min(i + 1, secs.length - 1), j).sub(P(Math.max(i - 1, 0), j)), n = v.cross(u).normalize(); if (!Number.isFinite(n.x) || n.lengthSq() < 0.5) n.set(0, 0, i ? 1 : -1); if (o.flip) n.negate(); this.vert(s, [p.x, p.y, p.z], [n.x, n.y, n.z], j / seg, i) }
    for (let i = 0; i < secs.length - 1; i++) for (let j = 0; j < seg; j++) { const a = base + i * (seg + 1) + j, b = a + 1, c = a + seg + 1, d = c + 1; if (o.flip) s.i.push(a, b, c, b, d, c); else s.i.push(a, c, b, b, c, d) } return this
  }
  // settled snow on a flat or pitched top: corners a..d anticlockwise from above, depth t, rounded lips hanging over the edge
  snow(a, b, c, d, t = 0.35, over = 0.12, nu = 10, nv = 10) {
    const keep = this.tint; this.tint = [1, 1, 1]; const s = this.set('snow'), base = s.p.length / 3, va = [a, b, c, d].map((p) => new THREE.Vector3(...p)), nrm = va[1].clone().sub(va[0]).cross(va[3].clone().sub(va[0])).normalize(), U = va[1].clone().sub(va[0]), V = va[3].clone().sub(va[0]), lu = U.length(), lv = V.length(), hsh = (x, z) => { const q = Math.sin(x * 12.99 + z * 78.23) * 43758.5; return q - Math.floor(q) }, pts = []; U.normalize(); V.normalize()
    const edge = (q, l) => { const e = Math.min(q, 1 - q) * l; return Math.min(1, e / (t * 1.1)) }, ease = (n, i) => { const q = i / n; return 0.5 - 0.5 * Math.cos(q * Math.PI) }
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = ease(nu, i), v = ease(nv, j), e = Math.sqrt(1 - (1 - edge(u, lu)) ** 2) * Math.sqrt(1 - (1 - edge(v, lv)) ** 2), p = va[0].clone().lerp(va[1], u).lerp(va[3].clone().lerp(va[2], u), v); p.addScaledVector(U, (u - 0.5) * 2 * over * (1 - e * 0.5)).addScaledVector(V, (v - 0.5) * 2 * over * (1 - e * 0.5)); p.addScaledVector(nrm, t * e * (0.82 + 0.3 * hsh(Math.round(p.x * 1.1), Math.round(p.z * 1.1))) - 0.03); pts.push(p) }
    const at = (i, j) => pts[Math.max(0, Math.min(nu, i)) + Math.max(0, Math.min(nv, j)) * (nu + 1)]
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = at(i, j), n = at(i + 1, j).clone().sub(at(i - 1, j)).cross(at(i, j + 1).clone().sub(at(i, j - 1))).normalize(); if (i === 0 || i === nu || j === 0 || j === nv) n.addScaledVector(p.clone().sub(va[0].clone().add(va[2]).multiplyScalar(0.5)).normalize(), 0.8).normalize(); this.vert(s, [p.x, p.y, p.z], [n.x, n.y, n.z], p.x / 2.8, p.z / 2.8) }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = base + i + j * (nu + 1), r = q + 1, x = q + nu + 1, y = x + 1; s.i.push(q, r, x, r, y, x) } this.tint = keep; return this
  }
  geometry(mat) { const s = this.sets.get(mat), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(s.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(s.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(s.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(s.c, 3)); g.setIndex(s.i); return g }
  // group of merged meshes around a local origin, so far-off places keep their precision
  finish(mats, o = {}) {
    const g = new THREE.Group(), org = o.origin ?? [0, 0, 0]; for (const mat of this.sets.keys()) { const geo = this.geometry(mat); if (o.origin) geo.translate(-org[0], -org[1], -org[2]); const m = new THREE.Mesh(geo, mats[mat]); m.castShadow = !['glow', 'glass', 'flag'].includes(mat) && o.shadow !== false; m.receiveShadow = true; m.name = mat; g.add(m) } g.position.set(...org); g.updateMatrixWorld(true); return g
  }
}

export function makeMaterials(shared, signs) {
  const vc = (m) => { m.vertexColors = true; return m }, S = (n, o = {}) => vc(surfaceMat(n, shared, { snow: 0.35, ...o })), M = {}
  M.planks = S('planks'); M.brick = S('brick'); M.plaster = S('plaster', { snow: 0.15 }); M.concrete = S('concrete', { snow: 0.45 }); M.corrugated = S('corrugated', { metalness: 0.5 }); M.slate = S('slate'); M.metal = S('metal', { metalness: 0.85, snow: 0.2 }); M.deck = S('deck', { snow: 0.6 }); M.painted = S('painted', { snow: 0.25 }); M.bark = S('bark', { snow: 0.7 })
  M.snow = vc(lit(new THREE.MeshStandardMaterial({ color: 0xf1f5fa, roughness: 0.8, normalMap: texture('snow_nrh', { srgb: false }) }), shared, { key: 'cap', nrh: true, rough: 'roughnessFactor = 0.8;', end: 'outgoingLight += diffuseColor.rgb * uSunColP * 0.05;', uniforms: { uSunColP: shared.uSunCol }, fHead: 'uniform vec3 uSunColP;' }))
  M.plain = vc(lit(new THREE.MeshStandardMaterial({ roughness: 0.5 }), shared, { snow: 0.2, key: 'plain' })); M.gloss = vc(lit(new THREE.MeshPhysicalMaterial({ roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.12 }), shared, { key: 'gloss' }))
  M.glow = vc(lit(new THREE.MeshStandardMaterial({ roughness: 0.6 }), shared, { key: 'glow', uniforms: { uLit: shared.uLit }, fHead: 'uniform float uLit;', end: 'outgoingLight = outgoingLight * 0.5 + diffuseColor.rgb * uLit * 1.6;' }))
  // panes: the sky in the glass, and at night a warm room behind it. uv is in panes, whole part numbers the window
  M.glass = vc(lit(new THREE.MeshStandardMaterial({ color: 0x0b0e12, roughness: 0.06, metalness: 0.0, envMapIntensity: 1.6 }), shared, { key: 'glass', uniforms: { uLit: shared.uLit }, vHead: 'varying vec2 vPane;', vert: 'vPane = uv;', fHead: 'uniform float uLit; varying vec2 vPane;', end: `{ vec2 id = floor(vPane), f = fract(vPane); float h = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453), on = step(0.38, h); vec3 V = normalize(vWp - cameraPosition), n = normalize(vWn); vec3 t = normalize(cross(vec3(0.0, 1.0, 0.0), n)); vec2 d = vec2(dot(V, t), V.y) / max(0.15, -dot(V, n)); vec2 r = f + d * 0.55; float wall = max(abs(r.x - 0.5), abs(r.y - 0.5)); float side = smoothstep(0.5, 0.53, wall); float lamp = exp(-14.0 * length((r - vec2(0.3 + 0.4 * h, 0.72)) * vec2(1.0, 1.4))); vec3 room = mix(vec3(1.0, 0.62, 0.3), vec3(1.0, 0.75, 0.48), h) * (0.16 + 0.12 * (1.0 - side) + lamp * 1.6) * (0.7 + 0.3 * f.y); float cur = smoothstep(0.17, 0.12, min(f.x, 1.0 - f.x)); room = mix(room, vec3(0.42, 0.14, 0.07), cur * 0.7); outgoingLight += room * uLit * on * 0.55; }` }))
  M.sign = vc(lit(new THREE.MeshStandardMaterial({ map: signs, roughness: 0.55 }), shared, { key: 'sign', snow: 0.05, uniforms: { uLit: shared.uLit }, fHead: 'uniform float uLit;', end: 'outgoingLight += diffuseColor.rgb * uLit * 0.12;' }))
  M.flag = vc(lit(new THREE.MeshStandardMaterial({ map: signs, roughness: 0.8, side: THREE.DoubleSide }), shared, { key: 'flag', uniforms: { uTimeF: shared.uTime, uWindF: shared.uWind }, vHead: 'uniform float uTimeF; uniform vec3 uWindF;', vert: '{ float k = 1.0 - color.r; vec3 wf = normalize(uWindF + 0.001); float s = min(1.0, length(uWindF) * 0.09 + 0.15); transformed += wf * k * k * s * 0.9; transformed += cross(wf, vec3(0.0, 1.0, 0.0)) * sin(position.y * 3.0 + k * 7.0 - uTimeF * (5.0 + 9.0 * s)) * k * 0.16 * (0.4 + s); }', color: 'diffuseColor.rgb = texture2D(map, vMapUv).rgb;' }))
  // cables fatten with distance so they never break into dots
  M.cable = lit(new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.6, metalness: 0.4 }), shared, { key: 'cable', vert: '{ float dc = distance((modelMatrix * vec4(position, 1.0)).xyz, cameraPosition); transformed += normal * max(0.0, dc * 0.00065 - 0.022); }' })
  return M
}
