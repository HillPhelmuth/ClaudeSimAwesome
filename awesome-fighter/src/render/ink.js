// An immediate-mode brush. Everything drawn is a tube or a blob with a rounded normal, so flat 2D shapes take real light:
// the shader turns it into hard two-tone shading. Calling group() paints the ink outline first, then the colour on top.
import * as THREE from 'three'

export const MAT = { cloth: 0, skin: 1, metal: 2, flat: 3, glow: 4 }
const TAU = Math.PI * 2, hexes = new Map()
export const rgb = (h) => { if (typeof h !== 'string') return h; let c = hexes.get(h); if (!c) { const n = parseInt(h.slice(1), 16); c = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; hexes.set(h, c) } return c }
export const shade = (h, k) => { const c = rgb(h); return c.map((v) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)))) }
// a smooth closed or open curve through points
export function curve(p, closed = false, n = 5) {
  const o = [], L = p.length, at = (i) => (closed ? p[(i + L) % L] : p[Math.max(0, Math.min(L - 1, i))]); for (let i = 0; i < (closed ? L : L - 1); i++) { const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2); for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t, q = []; for (let j = 0; j < b.length; j++) q.push(0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3)); o.push(q) } } if (!closed) o.push(p[L - 1]); return o
}
export class Ink {
  constructor(max = 26000) {
    this.p = new Float32Array(max * 3); this.n = new Float32Array(max * 2); this.c = new Uint8Array(max * 4); this.m = new Float32Array(max); this.ix = new Uint32Array(max * 4); this.max = max; this.v = 0; this.i = 0
    const g = (this.geo = new THREE.BufferGeometry()), at = (k, a, s, nz) => { const b = new THREE.BufferAttribute(a, s, nz); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); return b }; this.A = [at('position', this.p, 3), at('nrm', this.n, 2), at('tint', this.c, 4, true), at('mat', this.m, 1)]; const ib = new THREE.BufferAttribute(this.ix, 1); ib.setUsage(THREE.DynamicDrawUsage); g.setIndex(ib); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); this.begin()
  }
  begin() { this.v = this.i = 0; this.x = this.y = 0; this.f = 1; this.k = 1; this.z = 0; this.mode = 1; this.w = 2.3; this.inkC = [18, 12, 24]; this.a = 1 }
  end() { for (const b of this.A) { b.clearUpdateRanges(); b.addUpdateRange(0, this.v * b.itemSize); b.needsUpdate = true } const b = this.geo.index; b.clearUpdateRanges(); b.addUpdateRange(0, this.i); b.needsUpdate = true; this.geo.setDrawRange(0, this.i) }
  // where local coordinates land: origin, facing, scale
  at(x, y, f = 1, k = 1) { this.x = x; this.y = y; this.f = f; this.k = k }
  local(p) { return [((p[0] - this.x) * this.f) / this.k, (p[1] - this.y) / this.k] }
  vert(x, y, nx, ny, c, m, a = 1) { const v = this.v; if (v >= this.max - 1) return v; this.p[v * 3] = this.x + x * this.f * this.k; this.p[v * 3 + 1] = this.y + y * this.k; this.p[v * 3 + 2] = this.z; this.n[v * 2] = nx * this.f; this.n[v * 2 + 1] = ny; this.c[v * 4] = c[0]; this.c[v * 4 + 1] = c[1]; this.c[v * 4 + 2] = c[2]; this.c[v * 4 + 3] = a * this.a * 255; this.m[v] = m; this.v++; return v }
  tri(a, b, c) { if (this.i >= this.ix.length - 3) return; this.ix[this.i++] = a; this.ix[this.i++] = b; this.ix[this.i++] = c }
  // outline underneath, colour on top
  group(f, w = this.w) { const o = this.w; this.w = w; this.mode = 0; f(); this.mode = 1; f(); this.w = o }

  // points [x, y] with half-widths [left, right] or one number; rounded ends unless told otherwise
  tube(pts, wid, col, { mat = MAT.cloth, cap = 3, alpha = 1 } = {}) {
    const ink = this.mode === 0, c = ink ? this.inkC : rgb(col), m = ink ? MAT.flat : mat, L = pts.length, e = ink ? this.w : 0; if (L < 2) return; let pa = -1, pb = -1, sx, sy, sw
    for (let i = 0; i < L; i++) {
      const p = pts[i], q = pts[Math.min(L - 1, i + 1)], r = pts[Math.max(0, i - 1)]; let dx = q[0] - r[0], dy = q[1] - r[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d; const w = typeof wid === 'function' ? wid(i / (L - 1)) : wid[i], l = (Array.isArray(w) ? w[0] : w), g = (Array.isArray(w) ? w[1] : w), nx = -dy, ny = dx, el = e * (1 + 0.35 * -(ny - nx * 0.4)), eg = e * (1 + 0.35 * (ny - nx * 0.4))
      const a = this.vert(p[0] + nx * (l + el), p[1] + ny * (l + el), nx, ny, c, m, alpha), mid = this.vert(p[0], p[1], 0, 0, c, m, alpha), b = this.vert(p[0] - nx * (g + eg), p[1] - ny * (g + eg), -nx, -ny, c, m, alpha)
      if (i) { this.tri(pa, a, pa + 1); this.tri(a, mid, pa + 1); this.tri(pa + 1, mid, pb); this.tri(mid, b, pb) } pa = a; pb = b
      if (cap && (i === 0 || i === L - 1)) { const s = i === 0 ? -1 : 1, W = (l + g) / 2 + e; if (W > 0.6 && ((cap & 1 && i === 0) || (cap & 2 && i > 0))) { sx = p[0] + (nx * (l - g)) / 2; sy = p[1] + (ny * (l - g)) / 2; sw = W; const mm = this.vert(sx, sy, 0, 0, c, m, alpha); let pr = -1; for (let k = 0; k <= 6; k++) { const an = (k / 6) * Math.PI, ca = Math.cos(an), sa = Math.sin(an) * s, X = nx * ca + dx * sa, Y = ny * ca + dy * sa, v = this.vert(sx + X * sw, sy + Y * sw, X, Y, c, m, alpha); if (k) this.tri(mm, pr, v); pr = v } } }
    }
  }
  // a closed shape around its middle; give few points, it is smoothed. sharp keeps the corners.
  blob(pts, col, { mat = MAT.cloth, sharp = false, mid = null, n = 4, alpha = 1, puff = 1, w = 1 } = {}) {
    const ink = this.mode === 0, c = ink ? this.inkC : rgb(col), m = ink ? MAT.flat : mat, P = sharp ? pts : curve(pts, true, n), L = P.length, e = ink ? this.w * w : 0; let cx = 0, cy = 0, area = 0; for (let i = 0; i < L; i++) { const p = P[i], q = P[(i + 1) % L]; cx += p[0]; cy += p[1]; area += p[0] * q[1] - q[0] * p[1] } cx /= L; cy /= L; if (mid) [cx, cy] = mid; const s = area > 0 ? 1 : -1
    const o = this.vert(cx, cy, 0, 0, c, m, alpha); let f = -1, pr = -1; for (let i = 0; i < L; i++) { const a = P[(i - 1 + L) % L], b = P[(i + 1) % L]; let dx = b[0] - a[0], dy = b[1] - a[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d; const nx = dy * s, ny = -dx * s, g = e * (1 + 0.35 * -(ny - nx * 0.4)) * (sharp ? 1.35 : 1), v = this.vert(P[i][0] + nx * g, P[i][1] + ny * g, nx * puff, ny * puff, c, m, alpha); if (i) this.tri(o, pr, v); else f = v; pr = v } this.tri(o, pr, f)
  }
  ell(x, y, rx, ry, rot, col, o = {}) { const p = [], c = Math.cos(rot), s = Math.sin(rot), n = o.seg ?? 14; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, u = Math.cos(a) * rx, v = Math.sin(a) * ry; p.push([x + u * c - v * s, y + u * s + v * c]) } this.blob(p, col, { ...o, sharp: true }) }
  // details live on the surface: they have no outline of their own
  line(pts, w, col = this.inkC, mat = MAT.flat, alpha = 1) { if (this.mode === 0) return; const L = pts.length; this.tube(pts, typeof w === 'number' ? (t) => w * Math.sin(Math.PI * (0.12 + 0.88 * t * (L > 2 ? 1 : 0.9))) : w, col, { mat, cap: 0, alpha }) }
  dot(x, y, rx, ry, rot, col, mat = MAT.flat, alpha = 1) { if (this.mode === 0) return; this.ell(x, y, rx, ry, rot, col, { mat, seg: 10, alpha }) }
  patch(pts, col, o = {}) { if (this.mode === 0) return; this.blob(pts, col, o) }
  // star bursts, shards
  star(x, y, r0, r1, n, rot, col, alpha = 1, mat = MAT.glow, wob = null) { const p = []; for (let i = 0; i < n * 2; i++) { const a = rot + (i / (n * 2)) * TAU, r = i & 1 ? r0 : r1 * (wob ? wob(i >> 1) : 1); p.push([x + Math.cos(a) * r, y + Math.sin(a) * r]) } this.blob(p, col, { sharp: true, mat, alpha, puff: 0 }) }
  ring(x, y, r, w, col, alpha = 1, ry = r, mat = MAT.glow) { const p = []; for (let i = 0; i <= 28; i++) { const a = (i / 28) * TAU; p.push([x + Math.cos(a) * r, y + Math.sin(a) * ry]) } this.tube(p, () => w, col, { mat, cap: 0, alpha }) }
}

export const VERT = `attribute vec2 nrm; attribute vec4 tint; attribute float mat; varying vec2 vN; varying vec4 vC; varying float vM; varying vec2 vW;
  void main(){ vN = nrm; vC = tint; vM = mat; vW = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
export const FRAG = `varying vec2 vN; varying vec4 vC; varying float vM; varying vec2 vW;
  uniform vec3 uKey, uShadeC, uRim, uL; uniform vec4 uFlash, uHot; uniform float uPx, uDark, uGhost; uniform vec3 uGhostC;
  vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
  void main(){
    vec3 col = lin(vC.rgb); float r2 = min(0.98, dot(vN, vN)); vec3 n = vec3(vN, sqrt(1.0 - r2));
    if (vM < 2.5) {
      float d = dot(n, uL), aa = max(fwidth(d), 0.015) * 0.8, lit = smoothstep(0.42 - aa, 0.42 + aa, d), deep = smoothstep(-0.02 - aa, -0.02 + aa, d);
      vec3 sh = col * uShadeC; float g = dot(sh, vec3(0.3, 0.6, 0.1)); sh = mix(vec3(g), sh, 1.25);
      // hatching fills the darkest side, like a brush running dry
      float h = abs(fract((vW.x + vW.y) / 5.2) - 0.5) * 2.0, hw = fwidth((vW.x + vW.y) / 5.2) * 2.0, line = smoothstep(0.62 - hw, 0.62 + hw, h);
      vec3 c = mix(mix(sh * mix(0.42, 0.72, line), sh, deep), col * uKey, lit);
      if (vM > 0.5 && vM < 1.5) c += col * vec3(0.10, 0.02, 0.0) * (1.0 - lit) * deep;
      if (vM > 1.5) { float s = dot(n, normalize(uL + vec3(0.0, 0.0, 1.0))), sa = fwidth(s); c += vec3(0.9) * smoothstep(0.93 - sa, 0.93 + sa, s); c += uKey * 0.25 * smoothstep(0.2, 0.25, n.y) * smoothstep(0.42, 0.37, n.y); }
      float e = 1.0 - n.z, ra = max(fwidth(e), 0.02), rim = smoothstep(0.52 - ra, 0.52 + ra, e) * smoothstep(0.1, 0.35, dot(vN, normalize(vec2(-uL.x, 0.55)))); c = mix(c, uRim, rim * 0.75);
      // the light of a hit catches whatever faces it
      vec2 hv = uHot.xy - vW; float hd = length(hv), hf = dot(n, normalize(vec3(hv, 40.0))); c += vec3(1.0, 0.72, 0.38) * uHot.z * smoothstep(0.35, 0.4, hf) * smoothstep(uHot.w, 0.0, hd) * (0.35 + col);
      col = c;
    } else if (vM > 3.5) col *= 2.4;
    col = mix(col, uFlash.rgb, uFlash.a * (vM > 2.5 && vC.r < 0.12 ? 0.35 : 1.0)); col *= uDark; if (uGhost > 0.0) col = mix(vec3(0.004, 0.003, 0.008), uGhostC, smoothstep(0.5, 0.95, sqrt(r2)) * step(vM, 2.5));
    gl_FragColor = vec4(col, vC.a);
  }`
export const inkMaterial = (extra = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, uniforms: { uKey: { value: new THREE.Vector3(1.06, 1.02, 0.96) }, uShadeC: { value: new THREE.Vector3(0.42, 0.36, 0.62) }, uRim: { value: new THREE.Vector3(0.9, 0.95, 1.1) }, uL: { value: new THREE.Vector3(0.42, 0.68, 0.6).normalize() }, uFlash: { value: new THREE.Vector4(1, 1, 1, 0) }, uHot: { value: new THREE.Vector4(0, 0, 0, 1) }, uPx: { value: 1 }, uDark: { value: 1 }, uGhost: { value: 0 }, uGhostC: { value: new THREE.Vector3(0.7, 0.05, 0.9) } }, ...extra })
