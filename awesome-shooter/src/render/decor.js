import * as THREE from 'three'
import { Shape } from './geo.js'

// Dressing for the architecture, all built from primitives. Nothing here blocks movement.
const DIR = { n: [0, -1, Math.PI], s: [0, 1, 0], e: [1, 0, Math.PI / 2], w: [-1, 0, -Math.PI / 2] }
const TAU = Math.PI * 2
let seed = 1
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }

// Pointed arch profile: x from -1 to 1, returns 0 (spring) to 1 (tip).
const point = (x) => { const a = Math.abs(x), R = 1.45, c = R - 1; return Math.sqrt(Math.max(0, R * R - (a + c) ** 2)) / Math.sqrt(R * R - c * c) }
function archPanel(w, h, spring, depth) {
  const s = new THREE.Shape(), n = 14
  s.moveTo(-w / 2, spring); s.lineTo(-w / 2, h); s.lineTo(w / 2, h); s.lineTo(w / 2, spring)
  for (let i = 0; i <= n; i++) { const x = 1 - 2 * i / n; s.lineTo(x * w / 2, spring + point(x) * (h - spring - 0.15)) }
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, steps: 1 }); g.translate(0, 0, -depth / 2); g.deleteAttribute('uv'); return g
}
function archBand(S, w, h, spring, r, color, z) {
  let last = null
  for (let i = 0; i <= 12; i++) { const x = -1 + i / 6, p = [x * w / 2, spring + point(x) * (h - spring - 0.15)]; if (last) { const dx = p[0] - last[0], dy = p[1] - last[1], L = Math.hypot(dx, dy); S.box(r, L + r * 0.5, r * 1.1, color, { at: [(p[0] + last[0]) / 2, (p[1] + last[1]) / 2, z], rot: [0, 0, Math.atan2(-dx, dy)], r: 0.02 }) } last = p }
}

export class Dressing {
  constructor(theme, coll) { this.T = theme; this.coll = coll; this.chunks = new Map(); this.gears = []; this.flames = []; this.glass = []; seed = 77 }
  // Everything is collected in 32 m chunks so what is behind you is not drawn.
  put(x, z, y, ry, fn) { const k = Math.floor(x / 32) + ',' + Math.floor(z / 32), c = this.chunks.get(k) ?? { ink: [], glow: [] }; this.chunks.set(k, c); const S = new Shape(), G = new Shape(), M = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z); fn(S, G); for (const g of S.g) c.ink.push(g.applyMatrix4(M)); for (const g of G.g) c.glow.push(g.applyMatrix4(M)) }
  add(d) { const f = this[d.type]; if (!f) throw new Error('No decor ' + d.type); f.call(this, d) }

  arch({ box: b, axis }) {
    const T = this.T, z = axis === 'z', w = z ? b[3] - b[0] : b[5] - b[2], h = b[4] - b[1], spring = h * 0.52, ends = z ? [b[2], b[5]] : [b[0], b[3]]
    ends.forEach((at, i) => { const o = i ? 0.22 : -0.22, cx = (b[0] + b[3]) / 2, cz = (b[2] + b[5]) / 2; this.put(z ? cx : at + o, z ? at + o : cz, b[1], z ? 0 : Math.PI / 2, (S) => {
      S.add(archPanel(w, h, spring, 0.5), T.trim)
      archBand(S, w, h, spring, 0.32, T.trim2, z ? o * 1.2 : o * 1.2)
      for (const q of [-1, 1]) S.box(0.5, h + 0.5, 0.7, T.trim, { at: [q * (w / 2 + 0.1), h / 2, 0], r: 0.05 }).box(0.8, 0.5, 0.9, T.trim2, { at: [q * (w / 2 + 0.1), 0.25, 0], r: 0.05 }).box(0.74, 0.3, 0.86, T.trim2, { at: [q * (w / 2 + 0.1), spring, 0], r: 0.05 })
      S.box(w + 1.2, 0.45, 0.8, T.trim2, { at: [0, h + 0.25, 0], r: 0.05 }).cone(0.35, 1.3, T.trim2, { at: [0, h + 1.05, 0], n: 4 })
    }) })
  }
  wallAt(x, y, z, nx, nz, r = 1.2) { const h = this.coll.raycast([x + nx, y, z + nz], [-nx, 0, -nz], r + 0.3); return h && Math.abs(h.t - 1) < 0.06 }
  pilasters({ box: b, step }) {
    const T = this.T, H = b[4] - b[1], put = (x, z, nx, nz, ry) => {
      for (const y of [0.6, H * 0.3, H * 0.6, H - 0.6]) for (const o of [-0.7, 0, 0.7]) if (!this.wallAt(x + nz * o, b[1] + y, z + nx * o, nx, nz)) return
      this.put(x, z, b[1], ry, (S) => { S.box(0.9, H, 0.5, T.trim, { at: [0, H / 2, 0.12], r: 0.05 }).box(0.42, H, 0.4, T.trim2, { at: [0, H / 2, 0.36], r: 0.08 }).box(1.35, 0.9, 0.9, T.trim2, { at: [0, 0.45, 0.2], r: 0.08 }).box(1.2, 0.42, 0.85, T.trim2, { at: [0, H * 0.62, 0.22], r: 0.08 }) })
    }
    const nx = Math.floor((b[3] - b[0]) / step), nz = Math.floor((b[5] - b[2]) / step)
    for (let i = 0; i < nx; i++) { const x = b[0] + (i + 0.5) * (b[3] - b[0]) / nx; put(x, b[2], 0, 1, 0); put(x, b[5], 0, -1, Math.PI) }
    for (let i = 0; i < nz; i++) { const z = b[2] + (i + 0.5) * (b[5] - b[2]) / nz; put(b[0], z, 1, 0, Math.PI / 2); put(b[3], z, -1, 0, -Math.PI / 2) }
  }
  ribs({ box: b, step }) {
    const T = this.T, W = b[3] - b[0], D = b[5] - b[2], H = b[4] - b[1], alongZ = D >= W, L = alongZ ? D : W, w = alongZ ? W : D, n = Math.max(1, Math.floor(L / step)), spring = Math.max(H * 0.55, H - w * 0.55)
    for (let i = 0; i < n; i++) { const t = (i + 0.5) * L / n; this.put(alongZ ? (b[0] + b[3]) / 2 : b[0] + t, alongZ ? b[2] + t : (b[2] + b[5]) / 2, b[1], alongZ ? 0 : Math.PI / 2, (S) => archBand(S, w, H + 0.1, spring, Math.min(0.6, 0.25 + w * 0.014), T.trim, 0)) }
    this.put((b[0] + b[3]) / 2, (b[2] + b[5]) / 2, b[4] - 0.18, alongZ ? 0 : Math.PI / 2, (S) => S.box(0.5, 0.4, L, T.trim2, { r: 0.06 }))
  }
  lamp({ pos: [x, y, z], len }) {
    this.put(x, z, y - len, 0, (S, G) => { S.box(0.07, len, 0.07, '#1c1822', { at: [0, len / 2 + 0.6, 0], r: 0.01 }).ring(1.05, 0.09, '#3a3340', { rot: [Math.PI / 2, 0, 0], n: 16 }).ring(0.5, 0.06, '#3a3340', { at: [0, 0.5, 0], rot: [Math.PI / 2, 0, 0], n: 10 }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, X = Math.cos(a) * 1.05, Z = Math.sin(a) * 1.05; S.cyl(0.09, 0.09, 0.34, '#eadfc6', { at: [X, 0.2, Z], n: 6 }).box(0.05, 0.95, 0.05, '#3a3340', { at: [X * 0.74, 0.3, Z * 0.74], rot: [Math.sin(a) * -0.8, 0, Math.cos(a) * 0.8], r: 0.01 }); G.cone(0.09, 0.32, this.T.flame ?? '#ffd98a', { at: [X, 0.52, Z], n: 5, glow: 2.4 }) } })
  }
  sconce({ pos: [x, y, z], n }) { const d = DIR[n]; this.put(x, z, y, d[2], (S, G) => { S.box(0.3, 0.7, 0.12, '#3a3340', { at: [0, 0, 0.06], r: 0.03 }).box(0.12, 0.12, 0.6, '#3a3340', { at: [0, 0, 0.35], r: 0.03 }).cyl(0.16, 0.3, 0.3, '#5b5160', { at: [0, 0.18, 0.62], n: 7 }); G.cone(0.2, 0.62, this.T.flame ?? '#ffd98a', { at: [0, 0.6, 0.62], n: 6, glow: 2.3 }) }) }
  window({ pos: [x, y, z], n, w, h, color }) {
    const d = DIR[n], T = this.T, c = new THREE.Color(color), nx = Math.max(3, Math.round(w / 0.55)), ny = Math.max(6, Math.round(h / 0.6)), spring = h * 0.55
    this.put(x, z, y, d[2], (S, G) => {
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const cw = w / nx, ch = h / ny, X = -w / 2 + (i + 0.5) * cw, Y = (j + 0.5) * ch
        if (Y + ch * 0.4 > spring + point(X / (w / 2)) * (h - spring)) continue
        const k = Math.abs(i - (nx - 1) / 2) + j, q = c.clone(); if ((k % 5) === 0) q.set('#fff0cf'); else if (rnd() < 0.3) q.offsetHSL(0.06 * (rnd() - 0.5), 0, 0.12); else q.multiplyScalar(0.6 + rnd() * 0.5)
        G.box(cw * 0.86, ch * 0.88, 0.05, '#ffffff', { at: [X, Y, 0.08], r: 0.01, glow: 1 }); const g = G.g.at(-1).attributes.color; for (let v = 0; v < g.count; v++) g.setXYZ(v, q.r * 1.7, q.g * 1.7, q.b * 1.7)
      }
      S.box(w + 0.3, h, 0.06, '#0d0a12', { at: [0, h / 2, 0.02], r: 0.01 })
      archBand(S, w + 0.3, h + 0.35, spring, 0.34, T.trim2, 0.16)
      for (const q of [-1, 1]) S.box(0.34, spring, 0.4, T.trim2, { at: [q * (w / 2 + 0.15), spring / 2, 0.16], r: 0.04 })
      S.box(w + 1, 0.4, 0.7, T.trim2, { at: [0, -0.2, 0.25], r: 0.05 })
    })
  }
  rose({ pos: [x, y, z], n, r, color }) {
    const d = DIR[n], T = this.T, c = new THREE.Color(color)
    this.put(x, z, y, d[2], (S, G) => {
      S.cyl(r * 1.02, r * 1.02, 0.08, '#0d0a12', { rot: [Math.PI / 2, 0, 0], at: [0, 0, 0.03], n: 32 }).ring(r, r * 0.07, T.trim2, { at: [0, 0, 0.15], n: 36, k: 5 }).ring(r * 0.36, r * 0.045, T.trim2, { at: [0, 0, 0.15], n: 20, k: 5 })
      const pane = (R, a, sx, sy, k) => { const q = c.clone(); if (k % 3 === 0) q.set('#fff0cf'); else q.offsetHSL((k % 3 - 1) * 0.05, 0, (rnd() - 0.5) * 0.2); G.box(sx, sy, 0.05, '#fff', { at: [Math.cos(a) * R, Math.sin(a) * R, 0.1], rot: [0, 0, a - Math.PI / 2], r: 0.02 }); const g = G.g.at(-1).attributes.color; for (let v = 0; v < g.count; v++) g.setXYZ(v, q.r * 1.7, q.g * 1.7, q.b * 1.7) }
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; S.box(r * 0.05, r * 0.62, 0.2, T.trim2, { at: [Math.cos(a) * r * 0.67, Math.sin(a) * r * 0.67, 0.15], rot: [0, 0, a - Math.PI / 2], r: 0.02 }); const b = a + TAU / 24; pane(r * 0.8, b, r * 0.32, r * 0.24, i); pane(r * 0.53, b, r * 0.19, r * 0.24, i + 1) }
      for (let i = 0; i < 6; i++) pane(r * 0.17, i / 6 * TAU, r * 0.13, r * 0.2, i)
    })
  }
  column({ pos: [x, y, z], h, r = 0.8 }) { const T = this.T; this.put(x, z, y, 0, (S) => { S.cyl(r, r, h, T.trim, { at: [0, h / 2, 0], n: 12 }); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + TAU / 8; S.cyl(r * 0.34, r * 0.34, h, T.trim2, { at: [Math.cos(a) * r, h / 2, Math.sin(a) * r], n: 8 }) } S.cyl(r * 1.7, r * 1.4, 0.7, T.trim2, { at: [0, 0.35, 0], n: 8 }).cyl(r * 1.35, r * 1.75, 0.6, T.trim2, { at: [0, h - 0.3, 0], n: 8 }) }) }
  chain({ pos: [x, y, z], len }) { this.put(x, z, y - len, 0, (S) => { const n = Math.floor(len / 0.62); for (let i = 0; i < n; i++) S.ring(0.2, 0.06, '#4a4250', { at: [0, i * 0.62 + 0.3, 0], rot: [0, i % 2 ? Math.PI / 2 : 0, 0], scale: [0.75, 1.35, 1], n: 8, k: 4 }) }) }
  pipe({ a, b, r = 0.35, color }) { const c = color ?? this.T.metal, L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3((b[0] - a[0]) / L, (b[1] - a[1]) / L, (b[2] - a[2]) / L)), e = new THREE.Euler().setFromQuaternion(q); this.put(a[0], a[2], a[1], 0, (S) => { const T = new Shape(); T.cyl(r, r, L, c, { at: [0, L / 2, 0], n: 10 }); for (let t = 1.2; t < L; t += 3.4) T.cyl(r * 1.25, r * 1.25, 0.3, this.T.trim2, { at: [0, t, 0], n: 10 }); for (const g of T.g) S.g.push(g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(e))) }) }
  gear({ pos, r, axis = 'z', speed = 0.4, color }) { const S = new Shape(), c = color ?? this.T.metal, n = Math.round(r * 5); S.ring(r * 0.8, r * 0.12, c, { k: 4, n: 28 }).cyl(r * 0.24, r * 0.24, r * 0.3, this.T.trim2, { rot: [Math.PI / 2, 0, 0], n: 10 }); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; S.box(r * 0.62, r * 0.13, r * 0.12, c, { at: [Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45, 0], rot: [0, 0, a], r: 0.03 }) } for (let i = 0; i < n; i++) { const a = i / n * TAU; S.box(r * 0.2, r * 0.13, r * 0.22, c, { at: [Math.cos(a) * r * 0.97, Math.sin(a) * r * 0.97, 0], rot: [0, 0, a], r: 0.02 }) } this.gears.push({ pos, ry: axis === 'x' ? Math.PI / 2 : 0, rx: axis === 'y' ? Math.PI / 2 : 0, speed, geo: S.done() }) }
  // A hooded mourner, a landmark at any size.
  statue({ pos: [x, y, z], yaw = 0, s = 1, glow }) { const T = this.T; this.put(x, z, y, yaw, (S, G) => { S.box(2.6 * s, 0.8 * s, 2.2 * s, T.trim2, { at: [0, 0.4 * s, 0], r: 0.06 }).cone(1.15 * s, 3.4 * s, T.trim, { at: [0, 2.4 * s, 0], n: 9 }).ball(0.95 * s, T.trim, { at: [0, 3.0 * s, 0], scale: [1.15, 0.8, 0.85], d: 1 }).ball(0.55 * s, T.trim, { at: [0, 4.05 * s, -0.12 * s], scale: [0.9, 1.15, 1], d: 1 }).cone(0.5 * s, 0.9 * s, T.trim, { at: [0, 4.6 * s, 0.16 * s], rot: [0.5, 0, 0], n: 7 }).ball(0.36 * s, '#0d0a12', { at: [0, 4.0 * s, -0.42 * s], scale: [0.85, 1.1, 0.7], d: 1 }); for (const q of [-1, 1]) S.box(0.42 * s, 1.5 * s, 0.42 * s, T.trim2, { at: [q * 0.62 * s, 2.65 * s, -0.68 * s], rot: [0.9, 0, q * 0.5], r: 0.1 }); if (glow) { for (const q of [-1, 1]) G.ball(0.07 * s, glow, { at: [q * 0.13 * s, 4.05 * s, -0.68 * s], glow: 2.6, d: 1 }) } }) }
  candles({ pos: [x, y, z], n = 7, r = 0.8 }) { this.put(x, z, y, 0, (S, G) => { for (let i = 0; i < n; i++) { const a = rnd() * TAU, R = Math.sqrt(rnd()) * r, h = 0.15 + rnd() * 0.6; S.cyl(0.09, 0.08, h, '#eadfc6', { at: [Math.cos(a) * R, h / 2, Math.sin(a) * R], n: 6 }); G.cone(0.055, 0.2, this.T.flame ?? '#ffd98a', { at: [Math.cos(a) * R, h + 0.1, Math.sin(a) * R], n: 5, glow: 2.4 }) } }) }
  organ({ pos: [x, y, z], n, w = 10, h = 9 }) { const d = DIR[n], T = this.T, k = Math.floor(w / 0.75); this.put(x, z, y, d[2], (S) => { S.box(w + 1, 2, 1.2, T.trim2, { at: [0, 1, 0.5], r: 0.08 }); for (let i = 0; i < k; i++) { const t = Math.abs(i / (k - 1) - 0.5) * 2, H = h * (0.45 + 0.55 * t), X = -w / 2 + (i + 0.5) * w / k; S.cyl(0.29, 0.29, H, T.metal, { at: [X, 2 + H / 2, 0.55], n: 8 }).cyl(0.31, 0.2, 0.4, T.trim2, { at: [X, 2 + H, 0.55], n: 8 }).box(0.3, 0.42, 0.1, '#0d0a12', { at: [X, 3.1, 0.84], r: 0.02 }) } }) }
  furnace({ pos: [x, y, z], n, w = 4, h = 4 }) { const d = DIR[n], T = this.T; this.put(x, z, y, d[2], (S, G) => { S.box(w + 1.4, h + 1, 0.6, T.metal, { at: [0, h / 2 + 0.3, 0.2], r: 0.1 }).box(w + 2, 0.6, 1, T.trim2, { at: [0, h + 0.9, 0.3], r: 0.08 }); G.box(w, h, 0.1, '#ff6a1c', { at: [0, h / 2 + 0.2, 0.5], r: 0.02, glow: 2, top: '#ffc04a' }); for (let i = 0; i <= 5; i++) S.box(0.16, h + 0.2, 0.2, '#0d0a12', { at: [-w / 2 + i * w / 5, h / 2 + 0.2, 0.62], r: 0.03 }); S.box(w + 0.4, 0.16, 0.24, '#0d0a12', { at: [0, h * 0.55, 0.64], r: 0.03 }) }) }
  banner({ pos: [x, y, z], n, w = 1.8, h = 5, color }) { const d = DIR[n], c = color ?? this.T.accent; this.put(x, z, y - h, d[2], (S) => { S.box(w, h, 0.08, c, { at: [0, h / 2, 0.2], r: 0.02 }).cone(w * 0.5, w * 0.8, c, { at: [0, -w * 0.38, 0.2], rot: [Math.PI, 0, 0], scale: [1, 1, 0.09], n: 4 }).ring(w * 0.26, 0.07, '#f0e4cc', { at: [0, h * 0.62, 0.27], n: 14 }).box(0.09, w * 0.8, 0.04, '#f0e4cc', { at: [0, h * 0.62, 0.27], r: 0.01 }).box(w + 0.5, 0.16, 0.16, '#3a3340', { at: [0, h, 0.2], r: 0.03 }) }) }
  skulls({ pos: [x, y, z], n = 9, r = 1 }) { this.put(x, z, y, rnd() * 6, (S) => { for (let i = 0; i < n; i++) { const a = rnd() * TAU, R = Math.sqrt(rnd()) * r, ry = rnd() * 6, X = Math.cos(a) * R, Z = Math.sin(a) * R, Y = 0.2 + Math.max(0, 1 - R / r) * 0.35; S.ball(0.22, '#e8dcc0', { at: [X, Y, Z], scale: [0.85, 0.9, 1], d: 1 }); for (const q of [-0.08, 0.08]) S.ball(0.055, '#17121c', { at: [X + Math.cos(ry) * 0.19 - Math.sin(ry) * q, Y, Z + Math.sin(ry) * 0.19 + Math.cos(ry) * q], d: 0 }) } }) }
  cauldron({ pos: [x, y, z], s = 1 }) { const T = this.T; this.put(x, z, y, 0, (S, G) => { S.cyl(1.5 * s, 2.1 * s, 2.4 * s, T.metal, { at: [0, 1.2 * s, 0], n: 14 }).ring(2.1 * s, 0.2 * s, T.trim2, { at: [0, 2.4 * s, 0], rot: [Math.PI / 2, 0, 0], n: 20 }); G.cyl(1.95 * s, 1.95 * s, 0.1, '#ff7a22', { at: [0, 2.3 * s, 0], n: 16, glow: 2.2 }) }) }
  cage({ pos: [x, y, z], len = 4 }) { this.put(x, z, y - len, rnd() * 3, (S) => { S.box(0.06, len, 0.06, '#1c1822', { at: [0, len / 2 + 2, 0], r: 0.01 }).cyl(0.75, 0.75, 0.12, '#4a4250', { n: 8 }).cone(0.8, 0.7, '#4a4250', { at: [0, 2.05, 0], n: 8 }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; S.box(0.06, 1.8, 0.06, '#4a4250', { at: [Math.cos(a) * 0.7, 0.9, Math.sin(a) * 0.7], r: 0.01 }) } S.ball(0.2, '#e8dcc0', { at: [0.1, 0.35, 0.1], d: 1 }).cyl(0.05, 0.05, 0.6, '#e8dcc0', { at: [-0.2, 0.15, 0.1], rot: [0, 0.4, 1.5], n: 5 }) }) }
  buttress({ pos: [x, y, z], n, h = 10 }) { const d = DIR[n], T = this.T; this.put(x, z, y, d[2], (S) => S.box(1.4, h, 1.6, T.trim, { at: [0, h / 2, 0.8], r: 0.08 }).box(1.7, 0.5, 2, T.trim2, { at: [0, h * 0.6, 0.8], r: 0.06 }).cone(1.1, 2.4, T.trim2, { at: [0, h + 1.2, 0.8], n: 4 })) }
  // Far-off towers, black against the sky, with a few lit windows.
  skyline({ at: [x, y, z], r0 = 60, r1 = 95, n = 16, from = 0, to = TAU, h = 40, color }) {
    const c = color ?? '#241e2c'
    for (let i = 0; i < n; i++) {
      const a = from + (to - from) * (i + 0.2 + rnd() * 0.6) / n, R = r0 + rnd() * (r1 - r0), H = h * (0.55 + rnd() * 0.6), w = 4 + rnd() * 5
      this.put(x + Math.cos(a) * R, z + Math.sin(a) * R, y, rnd() * 1.5, (S, G) => {
        S.box(w, H, w, c, { at: [0, H / 2, 0], r: 0.05 }).cone(w * 0.78, H * 0.45, c, { at: [0, H * 1.22, 0], n: 4, rot: [0, Math.PI / 4, 0] }).box(w + 0.8, 0.8, w + 0.8, c, { at: [0, H * 0.72, 0], r: 0.05 })
        for (const p of [-1, 1]) for (const q of [-1, 1]) S.cone(w * 0.14, H * 0.2, c, { at: [p * w * 0.46, H * 1.08, q * w * 0.46], n: 4 })
        for (let k = 0; k < 5; k++) if (rnd() < 0.6) { const s = [[0, 1], [0, -1], [1, 0], [-1, 0]][Math.floor(rnd() * 4)]; G.box(s[0] ? 0.1 : 0.7, 1.7, s[0] ? 0.7 : 0.1, this.T.flame ?? '#ffb04a', { at: [s[0] * w * 0.505 + s[1] * (rnd() - 0.5) * w * 0.6, H * (0.45 + rnd() * 0.45), s[1] * w * 0.505 + s[0] * (rnd() - 0.5) * w * 0.6], r: 0.01, glow: 1.3 }) }
      })
    }
  }
  slab({ box: b, color }) { this.put((b[0] + b[3]) / 2, (b[2] + b[5]) / 2, (b[1] + b[4]) / 2, 0, (S) => S.box(b[3] - b[0], b[4] - b[1], b[5] - b[2], color ?? this.T.trim2, { r: 0.05 })) }
}
