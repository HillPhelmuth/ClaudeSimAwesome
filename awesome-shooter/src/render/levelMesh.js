import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Dressing } from './decor.js'
import { Shape, smoothNormals } from './geo.js'
import { glowMat, lavaMat, lineMat, outlineMat, propMat, skyMat, worldMat } from './ink.js'
import { KEYS } from '../sim/level.js'

const MATS = { brick: '#8d8394', stone: '#857d8e', cobble: '#6f6878', tile: '#8b8191', plate: '#6b6674', riveted: '#7a7280', bone: '#cfc4ae', vault: '#575064', trim: '#a79c9f', grate: '#6b6674', crack: '#94897f' }
export function themed(T) { const o = { ...MATS, ...T.mats }; return { trim: '#a89ca2', trim2: '#8b7f8a', metal: '#6b6472', accent: '#c8321e', sky: ['#120e1c', '#4a2c3a', '#d8643a'], fogD: [35, 140], ...T, mats: o } }

export class LevelMesh {
  constructor(scene, w) {
    this.w = w; this.group = new THREE.Group(); scene.add(this.group)
    const def = w.def, T = this.T = themed(def.theme), C = def.carved(), { faces, lines } = C.faces(), by = {}
    this.mats = {}
    const mat = (k) => (this.mats[k] ??= worldMat(k, T.mats[k] ?? T.mats.stone))
    for (const f of faces) (by[f.mat] ??= []).push(f)
    for (const k in by) this.add(quads(by[k]), mat(k))
    const ramps = {}
    for (const r of def.ramps) { const g = wedge(r); (ramps[r.mat] ??= []).push(g.geo); lines.push(...g.lines) }
    for (const k in ramps) this.add(mergeGeometries(ramps[k]), mat(k))
    this.lineMat = lineMat(); this.add(ribbons(lines), this.lineMat)
    // dressing
    const D = new Dressing(T, w.coll)
    for (const d of def.decor) D.add(d)
    this.prop = propMat({ min: 0.12, rim: 0.12 }); this.glow = glowMat(); this.line = outlineMat(0.0019, 0.06)
    for (const c of D.chunks.values()) { if (c.ink.length) { const g = mergeGeometries(c.ink); smoothNormals(g); this.add(g, this.prop); this.add(g, this.line) } if (c.glow.length) this.add(mergeGeometries(c.glow), this.glow) }
    this.gears = D.gears.map((q) => { const h = new THREE.Group(), i = new THREE.Group(); h.position.set(...q.pos); h.rotation.set(q.rx, q.ry, 0); i.add(new THREE.Mesh(q.geo, this.prop), new THREE.Mesh(q.geo, this.line)); h.add(i); this.group.add(h); return { i, q } })
    this.lava = lavaMat()
    for (const l of w.level.lavas) { const b = l.box, g = new THREE.PlaneGeometry(b[3] - b[0], b[5] - b[2]).rotateX(-Math.PI / 2); g.translate((b[0] + b[3]) / 2, b[4], (b[2] + b[5]) / 2); this.add(g, this.lava) }
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), skyMat(T)); this.sky.frustumCulled = false; this.sky.renderOrder = -10; this.group.add(this.sky)
    // things that move
    const box = (b, k, o) => { const g = new THREE.Group(), q = quads(boxFaces(b)), m = new THREE.Mesh(q, k); g.add(m, new THREE.Mesh(ribbons(boxLines(b)), this.lineMat)); if (o) g.add(new THREE.Mesh(o, this.prop), new THREE.Mesh(o, this.line)); this.group.add(g); return g }
    this.doors = w.level.doors.map((d) => ({ d, g: d.secret ? box(d.box, mat(d.mat ?? 'stone')) : this.door(d, box, mat) }))
    this.cracks = w.level.cracks.map((d) => ({ d, g: box(d.box, mat('crack')) }))
    this.movers = w.level.movers.map((m) => ({ m, g: m.boxes.map((b) => box(b, mat(m.mat), edging(b, T))) }))
    this.crushers = w.level.crushers.map((c) => ({ c, g: box(c.box, mat('riveted'), crusherTrim(c.box, T, c.drop)) }))
    this.spinners = w.level.spinners.map((s) => { const [x, y, z] = s.pos, L = s.half, t = (s.thick ?? 1) / 2, g = box([-L, 0, -t, L, s.h, t], worldMat('bone', T.mats.bone), new Shape().cyl(t * 1.7, t * 1.7, s.h + 0.05, T.trim2, { at: [0, s.h / 2, 0], n: 12 }).cyl(L, L, 0.14, T.trim2, { at: [0, 0, 0], n: 28 }).done()); g.position.set(x, y, z); return { s, g } })
  }
  add(geo, mat) { const m = new THREE.Mesh(geo, mat); this.group.add(m); return m }
  door(d, box, mat) {
    const b = d.box, T = this.T, wx = d.axis === 2, W = wx ? b[3] - b[0] : b[5] - b[2], H = b[4] - b[1], D = wx ? b[5] - b[2] : b[3] - b[0], c = d.key ? KEYS[d.key][1] : d.lever ? '#5ad8ff' : T.accent, S = new Shape()
    if (H < 1) for (const k of [-0.36, 0, 0.36]) S.box(W - 0.3, 0.06, 0.35, T.trim2, { at: [0, H + 0.02, D * k] }) // a grate in the floor
    else for (const q of [-1, 1]) { const z = q * (D / 2 + 0.03); S.box(0.35, H - 0.1, 0.12, T.trim2, { at: [0, H / 2, z], r: 0.03 }); for (const y of [0.18, 0.5, 0.82]) S.box(W - 0.1, 0.3, 0.14, T.trim2, { at: [0, H * y, z], r: 0.03 }); S.cyl(0.95, 0.95, 0.2, '#17121c', { at: [0, H * 0.5, z], rot: [Math.PI / 2, 0, 0], n: 20 }); emblem(S, d.key, c, H * 0.5, z + q * 0.13) }
    const g = S.done(); if (!wx) g.rotateY(Math.PI / 2)
    g.translate((b[0] + b[3]) / 2, b[1], (b[2] + b[5]) / 2)
    return box(b, mat('riveted'), g)
  }
  update(dt, t, cam) {
    this.sky.position.copy(cam.position)
    for (const { d, g } of this.doors) { const k = d.open * d.open * (3 - 2 * d.open); if (d.height < 1) g.position.x = k * (d.box[3] - d.box[0]); else g.position.y = k * (d.height - 0.05); g.visible = d.open < 1 }
    for (const { d, g } of this.cracks) g.visible = !d.gone
    for (const { m, g } of this.movers) for (const q of g) q.position.set(...m.off)
    for (const { c, g } of this.crushers) g.position.y = -c.y * c.drop
    for (const { s, g } of this.spinners) { const e = s.k * s.k * (3 - 2 * s.k); g.rotation.y = ((s.k < 1 ? (s.k < 0.5 ? s.state : 1 - s.state) : s.state) + (s.k < 1 ? e : 0)) * Math.PI / 2 }
    for (const { i, q } of this.gears) i.rotation.z = t * q.speed
  }
  dispose() { this.group.traverse((o) => { o.geometry?.dispose() }); for (const k in this.mats) this.mats[k].dispose(); for (const m of [this.prop, this.glow, this.line, this.lava, this.lineMat]) m.dispose(); this.group.removeFromParent() }
}

export function emblem(S, key, c, y, z, k = 1) {
  if (key === 'cog') { S.ring(0.42 * k, 0.12 * k, c, { at: [0, y, z], n: 16, k: 4, glow: 1.5 }); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; S.box(0.18 * k, 0.18 * k, 0.12 * k, c, { at: [Math.cos(a) * 0.62 * k, y + Math.sin(a) * 0.62 * k, z], rot: [0, 0, a], r: 0.02, glow: 1.5 }) } } else if (key === 'moon') S.ring(0.46 * k, 0.16 * k, c, { at: [0, y, z], n: 18, k: 4, arc: 4.1, rot: [0, 0, 0.55], glow: 1.5 }); else if (key === 'eye') S.ball(0.6 * k, c, { at: [0, y, z], scale: [1.15, 0.55, 0.12], d: 2, glow: 1.5 }).ball(0.24 * k, '#17121c', { at: [0, y, z + 0.05 * Math.sign(z || 1)], scale: [1, 1, 0.4], d: 1 }); else S.box(0.6 * k, 0.6 * k, 0.1 * k, c, { at: [0, y, z], rot: [0, 0, Math.PI / 4], r: 0.03, glow: 1.3 })
  return S
}
const edging = (b, T) => { const S = new Shape(), X = b[3] - b[0], Z = b[5] - b[2], x = (b[0] + b[3]) / 2, z = (b[2] + b[5]) / 2, y = b[4]; for (const q of [-1, 1]) { S.box(X, 0.14, 0.22, T.accent, { at: [x, y, z + q * (Z / 2 - 0.1)], r: 0.03 }); S.box(0.22, 0.14, Z, T.accent, { at: [x + q * (X / 2 - 0.1), y, z], r: 0.03 }) } return S.done() }
const crusherTrim = (b, T, drop) => { const S = new Shape(), X = b[3] - b[0], Z = b[5] - b[2], x = (b[0] + b[3]) / 2, z = (b[2] + b[5]) / 2; for (const q of [-1, 1]) { S.box(X + 0.2, 0.5, 0.2, '#e8b21e', { at: [x, b[1] + 0.3, z + q * Z / 2], r: 0.04 }); S.box(0.2, 0.5, Z + 0.2, '#e8b21e', { at: [x + q * X / 2, b[1] + 0.3, z], r: 0.04 }) } S.cyl(X * 0.18, X * 0.18, drop + 1, T.metal, { at: [x, b[4] + drop / 2, z], n: 12 }); for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) S.cone(0.28, 0.5, T.metal, { at: [b[0] + (i + 0.5) * X / 4, b[1] - 0.2, b[2] + (k + 0.5) * Z / 4], rot: [Math.PI, 0, 0], n: 4 }); return S.done() }

function boxFaces(b) { return [{ axis: 0, dir: 1, at: b[3], u0: b[1], u1: b[4], v0: b[2], v1: b[5] }, { axis: 0, dir: -1, at: b[0], u0: b[1], u1: b[4], v0: b[2], v1: b[5] }, { axis: 1, dir: 1, at: b[4], u0: b[0], u1: b[3], v0: b[2], v1: b[5] }, { axis: 1, dir: -1, at: b[1], u0: b[0], u1: b[3], v0: b[2], v1: b[5] }, { axis: 2, dir: 1, at: b[5], u0: b[0], u1: b[3], v0: b[1], v1: b[4] }, { axis: 2, dir: -1, at: b[2], u0: b[0], u1: b[3], v0: b[1], v1: b[4] }] }
function boxLines(b) { const L = []; for (const a of [0, 1, 2]) { const u = (a + 1) % 3, v = (a + 2) % 3; for (const i of [0, 3]) for (const k of [0, 3]) { const p = [0, 0, 0], q = [0, 0, 0]; p[a] = b[a]; q[a] = b[a + 3]; p[u] = q[u] = b[u + i]; p[v] = q[v] = b[v + k]; L.push([p, q]) } } return L }
function quads(list) {
  const pos = [], nor = [], idx = []
  for (const f of list) {
    const U = f.axis === 0 ? 1 : 0, V = f.axis === 2 ? 1 : 2, n = [0, 0, 0], at = (u, v) => { const p = [0, 0, 0]; p[f.axis] = f.at; p[U] = u; p[V] = v; return p }, k = pos.length / 3
    n[f.axis] = f.dir
    pos.push(...at(f.u0, f.v0), ...at(f.u1, f.v0), ...at(f.u1, f.v1), ...at(f.u0, f.v1)); for (let i = 0; i < 4; i++) nor.push(...n)
    // u x v points along +axis for z, and for x; along -axis for y
    if ((f.dir > 0) === (f.axis !== 1)) idx.push(k, k + 1, k + 2, k, k + 2, k + 3); else idx.push(k, k + 2, k + 1, k, k + 3, k + 2)
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g
}
function ribbons(lines) {
  const pos = [], oth = [], side = [], idx = []
  for (const [a, b] of lines) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.ceil(L / 7))
    for (let i = 0; i < n; i++) { const p = a.map((v, k) => v + (b[k] - v) * i / n), q = a.map((v, k) => v + (b[k] - v) * (i + 1) / n), k = pos.length / 3; pos.push(...p, ...p, ...q, ...q); oth.push(...q, ...q, ...p, ...p); side.push(1, -1, -1, 1); idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3) }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('other', new THREE.Float32BufferAttribute(oth, 3)); g.setAttribute('side', new THREE.Float32BufferAttribute(side, 1)); g.setIndex(idx); return g
}
function wedge({ box: b, axis: a, dir }) {
  const lo = dir > 0 ? b[a] : b[a + 3], hi = dir > 0 ? b[a + 3] : b[a], o = 2 - a, P = (t, y, s) => { const p = [0, y, 0]; p[a] = t; p[o] = s; return p }, s0 = b[o], s1 = b[o + 3], y0 = b[1], y1 = b[4], pos = [], nor = []
  const tri = (p, q, r, n) => { const u = q.map((v, i) => v - p[i]), w = r.map((v, i) => v - p[i]), c = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; if (c[0] * n[0] + c[1] * n[1] + c[2] * n[2] < 0) [q, r] = [r, q]; pos.push(...p, ...q, ...r); for (let i = 0; i < 3; i++) nor.push(...n) }
  const quad = (p, q, r, s, n) => { tri(p, q, r, n); tri(p, r, s, n) }, L = b[a + 3] - b[a], H = y1 - y0, l = Math.hypot(L, H), up = [0, L / l, 0], back = [0, 0, 0], e = [0, 0, 0]
  up[a] = -dir * H / l; back[a] = dir; e[o] = 1
  quad(P(lo, y0, s0), P(hi, y1, s0), P(hi, y1, s1), P(lo, y0, s1), up); quad(P(hi, y0, s0), P(hi, y1, s0), P(hi, y1, s1), P(hi, y0, s1), back)
  tri(P(lo, y0, s0), P(hi, y0, s0), P(hi, y1, s0), e.map((v) => -v)); tri(P(lo, y0, s1), P(hi, y0, s1), P(hi, y1, s1), e)
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex([...Array(pos.length / 3).keys()])
  return { geo: g, lines: [[P(lo, y0, s0), P(hi, y1, s0)], [P(lo, y0, s1), P(hi, y1, s1)], [P(hi, y1, s0), P(hi, y1, s1)], [P(lo, y0, s0), P(lo, y0, s1)], [P(hi, y0, s0), P(hi, y1, s0)], [P(hi, y0, s1), P(hi, y1, s1)]] }
}
