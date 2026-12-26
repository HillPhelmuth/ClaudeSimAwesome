// Forest: snow-loaded spruces, larches, birches, saplings, and rime-plastered firs at the treeline. Real branches near you, lighter ones further off, baked pictures beyond.
import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { clamp, lerp, rng, smooth } from '../sim/noise.js'
import { SKY_LOOKUP } from './sky.js'

export const LIGHT = `
  uniform sampler2D tShade, tSky; uniform vec3 uSunDir, uSunCol, uAmb, uBounce, uCamPos; uniform float uCover, uTime;
  ${SKY_LOOKUP}
  float sunVis(vec3 w){ float v = max(abs(w.x), abs(w.z)) < 4090.0 ? texture2D(tShade, (w.xz + 4096.0) / 8192.0).r : 1.0;
    #if defined(USE_SHADOWMAP) && NUM_SUN_LIGHT_SHADOWS > 0
      v *= getSunShadow(sunShadowMap[0], sunLightShadows[0], 0);
    #endif
    return v; }
  float dither(){ return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }`
export const LIT_PARS = '#include <common>\n#include <packing>\n#include <lights_pars_begin>\n#include <shadowmap_pars_fragment>\n'
export const lights = () => THREE.UniformsUtils.clone(THREE.UniformsLib.lights)
export const pick = (shared, ...k) => Object.fromEntries(k.map((n) => [n, shared[n]]))
export const LIGHT_U = ['tShade', 'tSky', 'uSunDir', 'uSunCol', 'uAmb', 'uBounce', 'uCamPos', 'uCover', 'uTime', 'uWind']
export const SHADOW_OUT = `
  #if defined(USE_SHADOWMAP) && NUM_SUN_LIGHT_SHADOWS > 0
    vSunShadowWorldPosition = vec4(w, -mv.z); vSunShadowWorldNormal = n;
  #endif
`

export const KINDS = 7 // 0 spruce, 1 narrow spruce, 2 larch, 3 snow ghost, 4 birch, 5 sapling, 6 snag
// three strips: two sprays of snowy needles, and one of bare winter twigs
function branchTexture() {
  const W = 512, H = 768, c = new OffscreenCanvas(W, H), g = c.getContext('2d', { willReadFrequently: true }), s = new OffscreenCanvas(W, H), q = s.getContext('2d', { willReadFrequently: true }), R = rng(77); g.lineCap = 'round'; q.fillStyle = '#fff'; q.filter = 'blur(1.5px)'
  const needles = (x0, y0, x1, y1, len) => { const l = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / l, uy = (y1 - y0) / l; for (let t = 0; t < l; t += 1.15) for (const sd of [-1, 1]) { const a = 0.75 + R() * 0.5, n = len * (0.7 + 0.5 * R()) * (1 - 0.45 * (t / l) ** 3), dx = ux * Math.cos(a) - uy * Math.sin(a) * sd, dy = uy * Math.cos(a) + ux * Math.sin(a) * sd, v = 90 + R() * 150; g.strokeStyle = `rgb(${v},0,0)`; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x0 + ux * t, y0 + uy * t); g.lineTo(x0 + ux * t + dx * n, y0 + uy * t + dy * n); g.stroke() } g.strokeStyle = 'rgb(60,0,0)'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke() }
  const snow = (x, y, r) => { q.beginPath(); q.ellipse(x, y, r * 1.5, r, R() * 3, 0, 7); q.fill() }
  for (let k = 0; k < 2; k++) {
    const y = 128 + k * 256; needles(4, y, 500, y + (R() - 0.5) * 20, 17); for (let x = 30; x < 470; x += 24 + R() * 9) for (const sd of [-1, 1]) { const L = 108 * Math.pow(1 - Math.abs(x / 512 - 0.34) * 1.15, 0.8) * (0.8 + R() * 0.35), a = 0.62 + R() * 0.25, x1 = Math.min(505, x + Math.cos(a) * L), y1 = y + Math.sin(a) * L * sd; needles(x, y, x1, y1, 14); for (let t = 0.15; t < 0.92; t += 0.13) if (R() < 0.8) snow(lerp(x, x1, t) + (R() - 0.5) * 7, lerp(y, y1, t) + (R() - 0.5) * 7, 5 + R() * 7 * (1 - t * 0.5)) } for (let x = 10; x < 470; x += 9) snow(x, y + (R() - 0.5) * 12, 8 + R() * 6)
  }
  const twig = (x, y, a, l, w) => { if (l < 20) return; const x1 = x + Math.cos(a) * l, y1 = y + Math.sin(a) * l; g.strokeStyle = `rgb(${90 + R() * 150},0,0)`; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 0.15) * l * 0.5, y + Math.sin(a + 0.15) * l * 0.5, x1, y1); g.stroke(); if (w > 1.6) for (let t = 0.1; t < 1; t += 9 / l) if (R() < 0.6) snow(lerp(x, x1, t), lerp(y, y1, t), 1.6 + R()); const m = l > 160 ? 6 : 3; for (let i = 1; i <= m; i++) { const f = (i - 0.4 + R() * 0.5) / (m + 0.3), sd = i % 2 ? 1 : -1; if (R() < 0.92) twig(lerp(x, x1, f), lerp(y, y1, f), a + sd * (0.38 + R() * 0.35), l * (0.4 + R() * 0.2) * (1.15 - f * 0.45), Math.max(1.5, w * 0.6)) } }
  g.save(); g.beginPath(); g.rect(0, 514, W, 252); g.clip(); twig(4, 640, 0.02, 290, 5); twig(282, 643, -0.04, 215, 3); twig(60, 640, 0.42, 190, 2.8); twig(90, 640, -0.44, 185, 2.8); g.restore()
  const a = g.getImageData(0, 0, W, H).data, b = q.getImageData(0, 0, W, H).data, o = new Uint8Array(W * H * 4); for (let i = 0; i < W * H; i++) { o[i * 4] = a[i * 4 + 3] ? a[i * 4] : 130; o[i * 4 + 1] = b[i * 4 + 3]; o[i * 4 + 3] = a[i * 4 + 3] }
  const t = new THREE.DataTexture(o, W, H); t.wrapS = THREE.ClampToEdgeWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t
}

// what a surface is, in data.z: 0 needles, 1 bark, 2 dark core, 3 plastered snow, 4 birch bark, 5 larch twigs, 6 birch twigs
// shadows get their own, lighter set of triangles over the same points
class Build { constructor() { this.p = []; this.n = []; this.u = []; this.d = []; this.i = []; this.s = [] } v(p, n, u, v, d) { this.p.push(...p); this.n.push(...n); this.u.push(u, v); this.d.push(...d); return this.p.length / 3 - 1 } quad(a, b, c, d, seen = true, shade = true) { if (seen) this.i.push(a, b, c, b, d, c); if (shade) this.s.push(a, b, c, b, d, c) } geo() { const g = new THREE.InstancedBufferGeometry(); for (const [k, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['data', this.d, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); g.setIndex(this.i.concat(this.s)); g.seen = this.i.length; g.shade = this.s.length; g.setDrawRange(0, g.seen); return g } }
function tube(B, pts, sides, kind, ao = 1) { let prev = null; pts.forEach(([x, y, z, r]) => { const row = []; for (let i = 0; i <= sides; i++) { const a = (i / sides) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); row.push(B.v([x + c * r, y, z + s * r], [c, 0.05, s], (i / sides) * 2, y * 0.35, [0, ao, kind])) } if (prev) for (let i = 0; i < sides; i++) B.quad(prev[i], row[i], prev[i + 1], row[i + 1]); prev = row }) }
// one spray: a creased sheet hanging off its spine, so it has thickness from the side as well as from above
function spray(B, R, { at, a, L, wd, rise, segs, strip, kind, sag, ao, shade = true }) {
  const ca = Math.cos(a), sa = Math.sin(a), ph = R() * 6.28, rows = [], v0 = (strip + 0.5) / 3
  for (let j = 0; j <= segs; j++) { const u = j / segs, x = u * L, h = rise * x * (1 - 0.35 * u) - 0.1 * L * Math.sin(u * 2.4) + 0.05 * L * u * u, ww = wd * (0.55 + 0.9 * u * (1.25 - u)), row = []
    for (const s of [-1, 0, 1]) { const nx = ca * 0.45 - sa * s * 0.6, nz = sa * 0.45 + ca * s * 0.6, nl = Math.hypot(nx, 0.8, nz); row.push(B.v([at[0] + ca * x - sa * s * ww, at[1] + h - Math.abs(s) * ww * sag, at[2] + sa * x + ca * s * ww], [nx / nl, 0.8 / nl, nz / nl], u * 0.98 + 0.01, v0 + s * 0.16, [ph + x * 0.6, lerp(0.35, 1, smooth(0, 0.8, u)) * ao, kind])) } rows.push(row) }
  for (let j = 0; j < segs; j++) { for (let s = 0; s < 2; s++) B.quad(rows[j][s], rows[j][s + 1], rows[j + 1][s], rows[j + 1][s + 1], true, false); if (shade) B.quad(rows[j][0], rows[j][2], rows[j + 1][0], rows[j + 1][2], false) }
}
function conifer(seed, near, { H = 13, W = [29, 20], per = [9, 5], reach = [2.9, 0.42], base = 1, bend = [-0.5, 0.5], width = 0.36, trunk = 0.25, core = 0.5, kind = 0, sag = [0.42, 0.72] } = {}) {
  const R = rng(seed), B = new Build(), n = W[near ? 0 : 1]; tube(B, [[0, -1.5, 0, trunk * 1.16], [0, 0.6, 0, trunk], [0, H * 0.5, 0, trunk * 0.46], [0, H * 0.8, 0, trunk * 0.17], [0, H, 0, 0.008]], near ? 7 : 4, 1); if (core) tube(B, [[0, base + 0.6 * core, 0, core], [0, H * 0.35, 0, core * 0.62], [0, H * 0.62, 0, core * 0.2], [0, H * 0.8, 0, 0.01]], near ? 7 : 5, 2, 0.3)
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), y = base + Math.pow(t, 0.8) * (H - base - 0.12), L0 = lerp(...reach, Math.pow(t, 0.82)), m = Math.max(3, Math.round(lerp(...per, t) * (near ? 1 : 0.72))), off = R() * 6
    for (let k = 0; k < m; k++) { const L = L0 * (0.78 + R() * 0.42); spray(B, R, { at: [0, y + (R() - 0.5) * 0.027 * H, 0], a: off + ((k + (R() - 0.5) * 0.5) / m) * Math.PI * 2, L, wd: (0.018 * H + L * width) * (near ? 1 : 1.3), rise: lerp(...bend, Math.pow(t, 1.4)) + (R() - 0.5) * 0.2, segs: near ? 3 : 1, strip: kind ? 2 : R() < 0.5 ? 0 : 1, kind, sag: sag[near ? 0 : 1], ao: lerp(0.75, 1, t), shade: near || i % 4 !== 2 }) }
  }
  return B.geo()
}
// treeline firs under a winter of rime: a stack of drooping white shelves with dark needles beneath each one
function ghost(seed, near) {
  const R = rng(seed), B = new Build(), H = 9.6, J = near ? 58 : 22, I = near ? 20 : 9, tiers = 8.5, ln = R() * 6.28, P = (j, i) => { const t = clamp(j / J), a = (i / I) * Math.PI * 2, wob = 0.5 * Math.sin(a * 2 + 1.3) + 0.35 * Math.sin(a * 3 + 4 + t * 5), p = t * tiers + wob * 0.55, f = p - Math.floor(p), shelf = lerp(1.22, 0.62, Math.pow(f, 0.7)) * smooth(-0.02, 0.1, f) + 0.72 * (1 - smooth(-0.02, 0.1, f)), r = (1.5 * Math.pow(1 - t, 0.78) + 0.1) * shelf * (1 + 0.13 * Math.sin(a * 5 + p * 2.1) + 0.08 * Math.sin(a * 9 - p * 3)) * (t > 0.985 ? 0.2 : 1), b = t * t * t * 1.15; return [Math.cos(a) * r + Math.cos(ln) * b, t * H - 0.25 - 0.2 * shelf * r, Math.sin(a) * r + Math.sin(ln) * b, f] }
  tube(B, [[0, -1.5, 0, 0.24], [0, 1.2, 0, 0.2]], 6, 1); const rows = []; for (let j = 0; j <= J; j++) { const row = []; for (let i = 0; i <= I; i++) { const p = P(j, i), a = P(j, i + 0.4), c = P(j, i - 0.4), d = P(j + 0.4, i), e = P(j - 0.4, i), u = [a[0] - c[0], a[1] - c[1], a[2] - c[2]], v = [d[0] - e[0], d[1] - e[1], d[2] - e[2]], n = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]], l = Math.hypot(...n) || 1; row.push(B.v(p.slice(0, 3), n.map((q) => q / l), i * 0.3, j * 0.2, [0, lerp(0.5, 1, smooth(0, 0.35, p[3])) * lerp(0.7, 1, j / J), 3])) } rows.push(row) }
  for (let j = 0; j < J; j++) for (let i = 0; i < I; i++) B.quad(rows[j][i], rows[j + 1][i], rows[j][i + 1], rows[j + 1][i + 1]); return B.geo()
}
// birches grow in clumps of white stems with a haze of fine twigs
function birch(seed, near) {
  const R = rng(seed), B = new Build(); for (let q = 0, m = 3; q < m; q++) { const a0 = q * 2.1 + R(), ln = 0.5 + R() * 0.7, H = 10.6 - q * 1.7, at = (t) => [Math.cos(a0) * (0.14 + ln * t * t), t * H, Math.sin(a0) * (0.14 + ln * t * t)], pts = []; for (let j = 0; j <= (near ? 6 : 3); j++) { const t = j / (near ? 6 : 3), p = at(t); pts.push([p[0], j ? p[1] : -1.2, p[2], lerp(0.115, 0.012, Math.pow(t, 0.8)) * (1 - q * 0.14)]) } tube(B, pts, near ? 7 : 4, 4)
    const n = near ? 15 : 8; for (let i = 0; i < n; i++) { const t = lerp(0.26, 0.97, i / (n - 1)), p = at(t), L = lerp(2.3, 0.8, t) * (0.75 + R() * 0.5), a = i * 2.4 + R(); for (const tw of near ? [0, 1] : [0]) spray(B, R, { at: p, a: a + tw * 0.5, L: L * (1 - tw * 0.25), wd: L * 0.42, rise: 1.05 + R() * 0.5, segs: near ? 2 : 1, strip: 2, kind: 6, sag: tw ? -0.5 : 0.7, ao: 1 }) } }
  return B.geo()
}
function snag(seed, near) { const R = rng(seed), B = new Build(), H = 7.4; tube(B, [[0, -1.5, 0, 0.34], [0.05, 2, 0, 0.27], [-0.05, 5, 0.06, 0.2], [0.02, H - 0.5, 0.02, 0.16], [0.07, H, 0.05, 0.03]], near ? 8 : 5, 1); for (let i = 0; i < (near ? 15 : 7); i++) { const y = 1.6 + (i / 15) * 5.4 * (near ? 1 : 2), a = i * 2.4 + R(), L = (0.6 + R() * 1.5) * (1.2 - y / 11); tube(B, [[0, y, 0, 0.085], [Math.cos(a) * L * 0.5, y - 0.1 * L, Math.sin(a) * L * 0.5, 0.055], [Math.cos(a + 0.2) * L, y + (R() - 0.35) * 0.5 * L, Math.sin(a + 0.2) * L, 0.02]], near ? 5 : 3, 1) } return B.geo() }
const SPECIES = [
  (k, near) => conifer(k, near), (k, near) => conifer(k, near, { reach: [2.15, 0.34], bend: [-0.62, 0.35], width: 0.4 }), (k, near) => conifer(k, near, { H: 12.4, W: [19, 13], per: [6, 4], reach: [2.5, 0.5], base: 1.6, bend: [-0.05, 0.75], width: 0.42, trunk: 0.21, core: 0, kind: 5, sag: [0.5, 0.8] }), ghost, birch,
  (k, near) => conifer(k, near, { H: 2.5, W: [15, 8], per: [7, 4], reach: [0.95, 0.14], base: 0.08, bend: [-0.1, 0.8], width: 0.36, trunk: 0.026, core: 0.05 }), snag,
]

const VERT = (o) => `
  attribute vec4 inst; attribute vec2 inst2; attribute vec3 data; uniform vec3 uWind; uniform vec4 uBand; uniform float uTime; uniform vec3 uCamPos; varying vec2 vUv; varying vec3 vW, vN, vD; varying float vFade, vSnow;
  #include <common>
  #include <shadowmap_pars_vertex>
  void main(){ vUv = uv; vD = data; float c = cos(inst2.x), s = sin(inst2.x), k = inst.w; mat3 ro = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); vec3 p = ro * (position * k), n = ro * normal; float d = distance(inst.xyz, uCamPos); vFade = d < uBand.x ? -smoothstep(uBand.x - uBand.y, uBand.x, d) : 1.0 - smoothstep(uBand.z - uBand.w, uBand.z, d); /* negative while fading in, so the two levels of detail share out the pixels between them */ vSnow = inst2.y;
    float hh = max(position.y, 0.0) / 13.0, g = length(uWind.xz), ph = inst.x * 0.13 + inst.z * 0.17; float sw = sin(uTime * (0.9 + 0.05 * g) + ph) * 0.5 + 0.5 * sin(uTime * 2.3 + ph * 2.0); p.xz += uWind.xz * (0.004 + 0.004 * sw) * hh * hh * 6.0 * k; p.y += sin(uTime * (3.0 + 0.2 * g) + data.x + ph) * 0.006 * g * (step(data.z, 0.5) + step(4.5, data.z)) * length(position.xz);
    vec3 w = inst.xyz + p; vW = w; vN = n; vec4 mv = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mv; ${o.shadow ? '' : SHADOW_OUT} }`
const FRAG = `${LIT_PARS} ${LIGHT} varying vec2 vUv; varying vec3 vW, vN, vD; varying float vFade, vSnow; uniform sampler2D tBranch, tBark;
  void main(){ float dq = dither(); if (vFade < 0.0 ? -vFade < 1.0 - dq : vFade < dq) discard; vec3 n = normalize(vN); bool top = gl_FrontFacing; vec3 a; float snow, tr = 0.0, V = sunVis(vW); vec3 L = uSunDir;
    if (vD.z < 0.5 || vD.z > 4.5) { bool bare = vD.z > 4.5; vec4 t = texture2D(tBranch, vUv); vec2 fw = fwidth(vUv) * vec2(512.0, 768.0); float mip = max(0.0, log2(max(fw.x, fw.y))); float ed = smoothstep(0.0, 0.35, vUv.x); snow = top ? clamp((t.g * 1.25 * vSnow + uCover * 0.4) * ed, 0.0, 1.0) : 0.05; float al = max(t.a * (1.0 + mip * (bare ? 0.12 : 0.35)), top && !bare ? t.g * vSnow : 0.0); if (al < (bare ? mix(0.36, 0.08 + 0.72 * fract(dq + 0.37), smoothstep(0.4, 1.8, mip)) : 0.42)) discard; a = bare ? mix(vec3(0.06, 0.04, 0.03), vD.z > 5.5 ? vec3(0.21, 0.145, 0.125) : vec3(0.3, 0.19, 0.085), t.r) : mix(vec3(0.018, 0.034, 0.02), vec3(0.07, 0.11, 0.05), t.r); if (bare) snow *= 0.75; tr = 0.35; if (!top) n = normalize(n * vec3(1.0, -0.35, 1.0)); }
    else if (vD.z < 1.5) { vec3 b = texture2D(tBark, vUv * vec2(1.0, 0.6)).rgb; a = b * b * 0.5; float wind = dot(n.xz, vec2(-0.8, -0.6)); snow = smoothstep(0.35, 0.9, wind + b.g * 0.6) * 0.8 * vSnow + smoothstep(0.55, 0.8, n.y) ; snow = min(snow, 1.0); }
    else if (vD.z < 2.5) { a = vec3(0.01, 0.018, 0.012); snow = 0.0; }
    else if (vD.z < 3.5) { vec3 b = texture2D(tBark, vUv * 1.7).rgb; a = vec3(0.045, 0.07, 0.06); snow = mix(0.22, 1.0, smoothstep(-0.8, -0.05, n.y + (b.g - 0.35) * 1.5)); tr = 0.25 * snow; n = normalize(n + (b - 0.35) * 0.5); }
    else { vec3 b = texture2D(tBark, vUv * vec2(0.5, 0.23)).rgb; float mk = smoothstep(0.5, 0.62, fract(vW.y * 2.3 + sin(vUv.x * 9.0) * 0.12 + b.r * 0.9)) * smoothstep(0.28, 0.5, b.g); a = mix(vec3(0.58, 0.55, 0.5), vec3(0.05, 0.045, 0.04), max(mk, smoothstep(1.4, 0.1, vUv.y / 0.35) * 0.55)); snow = smoothstep(0.7, 0.95, dot(n.xz, vec2(-0.8, -0.6)) + b.g * 0.3) * 0.7; }
    a = mix(a, vec3(0.88, 0.91, 0.95), snow); float ndl = dot(n, L), dif = mix(max(ndl, 0.0), clamp((ndl + 0.35) / 1.82, 0.0, 1.0), snow); vec3 Vd = normalize(uCamPos - vW); float back = pow(max(dot(-Vd, L), 0.0), 4.0) * tr; vec3 sky = mix(uBounce * 0.7, uAmb, n.y * 0.5 + 0.5);
    vec3 c = a * (uSunCol * V * 0.318 * dif + sky * vD.y * vD.y) + uSunCol * V * back * mix(vec3(0.05, 0.07, 0.02), vec3(0.3, 0.4, 0.5), snow) * 0.35; gl_FragColor = vec4(c, 1.0); }`
const DEPTH_FRAG = 'varying vec2 vUv; varying vec3 vD; varying float vFade; varying vec3 vW, vN; varying float vSnow; uniform sampler2D tBranch; void main(){ if (abs(vFade) < 0.5) discard; if (vD.z < 0.5 || vD.z > 4.5) { vec4 t = texture2D(tBranch, vUv); if (max(t.a * 1.3, t.g) < (vD.z > 4.5 ? 0.6 : 0.45)) discard; } gl_FragColor = vec4(1.0); }'

export class Forest {
  constructor(engine, barkTex) {
    const { world, shared, q, r } = engine, T = world.terrain, A = T.trees, n = A.length / 4; this.engine = engine; this.n = n; this.object = new THREE.Group(); this.last = new THREE.Vector3(1e9, 0, 0); this.R1 = 42 * Math.sqrt(q.trees); this.R2 = 135 * Math.sqrt(q.trees)
    const R = rng(5), all = (this.all = new Float32Array(n * 4)), all2 = (this.all2 = new Float32Array(n * 2)), kind = (this.kind = new Uint8Array(n)); for (let i = 0; i < n; i++) { const x = A[i * 4], z = A[i * 4 + 1]; all.set([x, T.height(x, z) - 0.05, z, A[i * 4 + 2]], i * 4); all2.set([R() * 6.28, clamp(0.65 + R() * 0.5)], i * 2); kind[i] = A[i * 4 + 3] }
    const tex = branchTexture(), base = { ...pick(shared, ...LIGHT_U), tBranch: { value: tex }, tBark: { value: barkTex } }; this.lods = []; const cap = 2600
    const mk = (gen, k, lod) => {
      const g = gen(k + 11, lod === 0), i1 = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), i2 = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2); i1.usage = i2.usage = THREE.DynamicDrawUsage; g.setAttribute('inst', i1); g.setAttribute('inst2', i2); g.instanceCount = 0
      const band = lod === 0 ? new THREE.Vector4(-1, 1, this.R1, 8) : new THREE.Vector4(this.R1 - 1, 7, this.R2, 22), u = { ...lights(), ...base, uBand: { value: band } }, m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT({}), fragmentShader: FRAG, lights: true, side: THREE.DoubleSide })); m.frustumCulled = false; m.receiveShadow = true; m.onBeforeShadow = () => g.setDrawRange(g.seen, g.shade); m.onAfterShadow = () => g.setDrawRange(0, g.seen)
      // the light one casts for both, so shadows stay cheap; only close trees use their real branches
      m.castShadow = true; m.customDepthMaterial = new THREE.ShaderMaterial({ uniforms: { ...base, uBand: { value: lod === 0 ? new THREE.Vector4(-1, 1, this.R1, 0.1) : new THREE.Vector4(this.R1, 0.1, 1e6, 1) } }, vertexShader: VERT({ shadow: true }), fragmentShader: DEPTH_FRAG, side: THREE.DoubleSide }); this.object.add(m); return { m, g, i1, i2, k, lod, n: 0, cap }
    }
    for (const lod of [0, 1]) for (let k = 0; k < KINDS; k++) this.lods.push(mk(SPECIES[k], k, lod))
    this.bake(r, base); this.far(base)
  }
  // photograph each tree once: colour and cover in one picture, direction and snow in the other
  bake(r, base) {
    const mk = () => new THREE.WebGLRenderTarget(256 * KINDS, 512, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, type: THREE.UnsignedByteType, samples: 4 }); this.ta = mk(); this.tn = mk()
    const cam = new THREE.OrthographicCamera(-3.6, 3.6, 14, -0.4, 0.1, 40); cam.position.set(0, 0, 20); cam.updateMatrixWorld(); const old = r.getRenderTarget(), sc = new THREE.Scene(), cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), au = r.autoClear
    for (const [rt, nrm] of [[this.ta, 0], [this.tn, 1]]) { r.setClearColor(0, 0); r.setRenderTarget(rt); r.clear(); r.autoClear = false; for (let k = 0; k < KINDS; k++) {
      const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: base, vertexShader: 'attribute vec3 data; varying vec2 vUv; varying vec3 vN, vD; void main(){ vUv = uv; vN = normal; vD = data; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec2 vUv; varying vec3 vN, vD; uniform sampler2D tBranch; void main(){ vec3 n = normalize(vN); vec3 a = vec3(0.13, 0.1, 0.08); float s = smoothstep(0.5, 0.8, n.y) * 0.8; if (vD.z < 0.5 || vD.z > 4.5) { bool bare = vD.z > 4.5; vec4 t = texture2D(tBranch, vUv); if (max(t.a * (bare ? 1.25 : 1.4), t.g) < 0.42) discard; a = bare ? (vD.z > 5.5 ? vec3(0.42, 0.35, 0.33) : vec3(0.5, 0.4, 0.27)) * (0.6 + 0.5 * t.r) : mix(vec3(0.05, 0.09, 0.055), vec3(0.17, 0.26, 0.13), t.r); s = gl_FrontFacing ? t.g * smoothstep(0.0, 0.3, vUv.x) : 0.1; } else if (vD.z > 3.5) { a = vec3(0.74, 0.72, 0.69); s = 0.0; } else if (vD.z > 2.5) { a = vec3(0.12, 0.17, 0.14); s = smoothstep(-0.5, -0.1, n.y); } else if (vD.z > 1.5) { a = vec3(0.025, 0.04, 0.03); s = 0.0; } gl_FragColor = ${nrm ? 'vec4(n * 0.5 + 0.5, 1.0)' : 'vec4(a * vD.y, 0.35 + 0.65 * s)'}; }` })
      const plain = new THREE.BufferGeometry(); for (const a of ['position', 'normal', 'uv', 'data']) plain.setAttribute(a, this.lods[k].g.attributes[a]); plain.setIndex(this.lods[k].g.index); plain.setDrawRange(0, this.lods[k].g.seen); const mesh = new THREE.Mesh(plain, m); mesh.frustumCulled = false; sc.add(mesh); rt.viewport.set(k * 256, 0, 256, 512); r.setRenderTarget(rt); r.render(sc, cam); sc.remove(mesh); m.dispose() } r.autoClear = au }
    r.setRenderTarget(old); r.setClearColor(cc, ca)
  }
  far(base) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const f = new Float32Array(this.n * 4), f2 = new Float32Array(this.n * 3)
    // sorted into 512 m blocks so whole blocks can be skipped
    const cell = (i) => Math.floor((this.all[i * 4] + 4096) / 512) + 16 * Math.floor((this.all[i * 4 + 2] + 4096) / 512), order = Uint32Array.from({ length: this.n }, (_, i) => i).sort((a, b) => cell(a) - cell(b)); order.forEach((i, k) => { f.set(this.all.subarray(i * 4, i * 4 + 4), k * 4); f2.set([this.all2[i * 2], this.all2[i * 2 + 1], this.kind[i]], k * 3) })
    g.setAttribute('inst', new THREE.InstancedBufferAttribute(f, 4)); g.setAttribute('inst2', new THREE.InstancedBufferAttribute(f2, 3)); g.instanceCount = this.n
    const mat = new THREE.ShaderMaterial({ lights: true, side: THREE.DoubleSide, uniforms: { ...lights(), ...base, tA: { value: this.ta.texture }, tN: { value: this.tn.texture }, uR2: { value: this.R2 } }, vertexShader: `attribute vec4 inst; attribute vec3 inst2; uniform vec3 uCamPos; uniform float uR2; varying vec2 vUv; varying vec3 vW, vR, vF; varying float vFade, vSnow, vH;
      #include <common>
      #include <shadowmap_pars_vertex>
      void main(){ vec3 to = uCamPos - inst.xyz; float d = length(to); vFade = smoothstep(uR2 - 22.0, uR2 - 2.0, d) * smoothstep(5200.0, 4200.0, d); vec3 f = normalize(vec3(to.x, 0.0, to.z)), rt = vec3(f.z, 0.0, -f.x); if (inst2.z > 4.5 && inst2.z < 5.5) vFade *= smoothstep(900.0, 700.0, d); float sm = inst2.z > 4.5 && inst2.z < 5.5 ? 0.24 : 1.0; vec3 up = normalize(vec3(0.0, 1.0, 0.0) - f * clamp(to.y / d, 0.0, 0.7) * 0.75); vR = rt; vF = f; vec3 w = inst.xyz + (rt * position.x * sm * 3.6 * (fract(inst2.x * 7.0) > 0.5 ? 1.0 : -1.0) + up * (position.y * sm * 14.4 - 0.4)) * inst.w; vUv = vec2((position.x * sm * 0.5 + 0.5 + inst2.z) / ${KINDS}.0, position.y * sm); vSnow = inst2.y; vH = position.y; vW = inst.xyz; vec3 n = vec3(0.0, 1.0, 0.0); vec4 mv = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mv; if (vFade < 0.02) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); ${SHADOW_OUT} }`,
      fragmentShader: `${LIT_PARS} ${LIGHT} varying vec2 vUv; varying vec3 vW, vR, vF; varying float vFade, vSnow, vH; uniform sampler2D tA, tN; void main(){ if (vFade < 1.0 - dither()) discard; vec4 a = texture2D(tA, vUv); vec2 fw = fwidth(vUv * vec2(${KINDS * 256}.0, 512.0)); float mip = max(0.0, log2(max(fw.x, fw.y))); /* the second picture's alpha is pure cover, so shrinking never mixes "no tree" into the snow or the colour */ vec4 b = texture2D(tN, vUv); float cov = b.a; if (cov * (1.0 + 0.1 * mip) < mix(0.42, 0.1 + 0.62 * fract(dither() + 0.41), smoothstep(1.5, 4.5, mip))) discard; a /= max(cov, 0.04); float s = clamp((a.a - 0.35) / 0.65, 0.0, 1.0) * vSnow + uCover * 0.3; vec3 k = a.rgb * a.rgb * 1.1, nt = b.xyz / max(cov, 0.04) * 2.0 - 1.0; vec3 n = normalize(vR * nt.x + vec3(0.0, nt.y, 0.0) + vF * abs(nt.z)); float v = max(abs(vW.x), abs(vW.z)) < 4090.0 ? texture2D(tShade, (vW.xz + 4096.0) / 8192.0).r : 1.0; k = mix(k, vec3(0.84, 0.88, 0.94), clamp(s, 0.0, 1.0)); float ndl = clamp((dot(n, uSunDir) + 0.2) / 1.2, 0.0, 1.0); k *= mix(1.0, 0.74, smoothstep(0.8, 3.5, mip)); /* branches shade each other */ gl_FragColor = vec4(k * (uSunCol * v * 0.318 * ndl * (0.45 + 0.55 * vH) + mix(uBounce, uAmb, n.y * 0.5 + 0.5) * (0.45 + 0.5 * vH)), 1.0); }` })
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; this.object.add(m); this.farMesh = m
  }
  update(dt, cam) {
    if (this.last.distanceToSquared(cam.position) < 36) return; this.last.copy(cam.position); const { x, z } = cam.position, w = this.engine.world, r2 = this.R2 + 8, r1 = this.R1 + 8; for (const l of this.lods) l.n = 0
    w.eachSolid(x, z, r2, (A, i, tree) => { if (!tree) return false; const k = i / 4, dx = A[i] - x, dz = A[i + 1] - z, dy = this.all[i + 1] - cam.position.y, d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d > r2) return false; const put = (l) => { if (l.n >= l.cap) return; l.i1.array.set(this.all.subarray(i, i + 4), l.n * 4); l.i2.array.set(this.all2.subarray(k * 2, k * 2 + 2), l.n * 2); l.n++ }; if (d < r1) put(this.lods[this.kind[k]]); if (d > this.R1 - 16) put(this.lods[KINDS + this.kind[k]]); return false })
    for (const l of this.lods) { l.g.instanceCount = l.n; l.m.visible = l.n > 0; for (const a of [l.i1, l.i2]) { a.clearUpdateRanges(); a.addUpdateRange(0, l.n * a.itemSize); a.needsUpdate = true } }
  }
}

export class Rocks {
  constructor(engine) {
    const { world, shared } = engine, T = world.terrain, A = T.rocks, n = A.length / 4; this.object = new THREE.Group(); this.engine = engine; this.last = new THREE.Vector3(1e9, 0, 0); this.sets = []; void n; void T
    for (let k = 0; k < 3; k++) {
      const g0 = mergeVertices(new THREE.IcosahedronGeometry(1, 4).deleteAttribute('uv').deleteAttribute('normal')), R = rng(k + 3), P = g0.attributes.position, planes = Array.from({ length: 11 }, () => { const a = R() * 6.28, y = R() * 1.7 - 0.5, h = Math.sqrt(Math.max(0, 1 - y * y)); return [Math.cos(a) * h, y, Math.sin(a) * h, 0.62 + R() * 0.3] }); for (let i = 0; i < P.count; i++) { let x = P.getX(i), y = P.getY(i), z = P.getZ(i), s = 1; for (const [a, b, c, d] of planes) { const q = a * x + b * y + c * z; if (q * s > d) s = d / q } P.setXYZ(i, x * s * 0.86, y * s * 0.78, z * s * 0.86) } g0.computeVertexNormals()
      const cap = 700, i1 = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); i1.usage = THREE.DynamicDrawUsage; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', P); g.setAttribute('normal', g0.attributes.normal); g.setIndex(g0.index); g.setAttribute('inst', i1); g.instanceCount = 0; this.sets.push({ g, i1, cap, n: 0 })
      const vert = (sh) => `attribute vec4 inst; uniform vec3 uCamPos; varying vec3 vW, vN; varying float vY;
        #include <common>
        #include <shadowmap_pars_vertex>
        void main(){ float a = inst.x * 3.1; mat3 ro = mat3(cos(a), 0.0, -sin(a), 0.0, 1.0, 0.0, sin(a), 0.0, cos(a)); vec3 n = ro * normal, w = inst.xyz + ro * position * inst.w; vW = w; vN = n; vY = position.y; vec4 mv = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mv; ${sh ? '' : SHADOW_OUT} }`
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ lights: true, uniforms: { ...lights(), ...pick(shared, ...LIGHT_U, 'tDetail') }, vertexShader: vert(false), fragmentShader: `${LIT_PARS} ${LIGHT} varying vec3 vW, vN; varying float vY; uniform highp sampler2DArray tDetail; vec3 col(float l, vec2 u){ vec3 c = texture(tDetail, vec3(u, l)).rgb; return c * c; } vec2 nr(float l, vec2 u){ return texture(tDetail, vec3(u, l)).xy * 2.0 - 1.0; }
        void main(){ vec3 n = normalize(vN), b = pow(abs(n), vec3(4.0)); b /= b.x + b.y + b.z; float s = 0.45; vec3 c = col(2.0, vW.zy * s) * b.x + col(2.0, vW.xz * s) * b.y + col(2.0, vW.xy * s) * b.z; vec2 d = nr(3.0, vW.zy * s) * b.x + nr(3.0, vW.xz * s) * b.y + nr(3.0, vW.xy * s) * b.z; vec3 N = normalize(n + vec3(d.x, d.y * 0.6, d.y) * 0.7); float g = dot(c, vec3(0.33)); c = mix(vec3(g), c, 0.4) * vec3(0.72, 0.75, 0.8) * 1.5; float sn = smoothstep(0.5, 0.72, n.y + (g - 0.15) * 0.9 + uCover * 0.2 + d.y * 0.15); c = mix(c, vec3(0.89, 0.91, 0.95), sn); vec3 M = mix(N, n, sn); float ndl = dot(M, uSunDir), dif = mix(max(ndl, 0.0), clamp((ndl + 0.3) / 1.6, 0.0, 1.0), sn); gl_FragColor = vec4(c * (uSunCol * sunVis(vW) * 0.318 * dif + mix(uBounce, uAmb, M.y * 0.5 + 0.5) * (0.6 + 0.4 * smoothstep(-0.2, 0.5, vY))), 1.0); }` }))
      m.frustumCulled = false; m.receiveShadow = true; m.castShadow = true; m.customDepthMaterial = new THREE.ShaderMaterial({ uniforms: pick(shared, 'uCamPos'), vertexShader: vert(true), fragmentShader: 'void main(){ gl_FragColor = vec4(1.0); }' }); this.object.add(m)
    }
  }  update(dt, cam) {
    if (this.last.distanceToSquared(cam.position) < 144) return; this.last.copy(cam.position); const w = this.engine.world, T = w.terrain; for (const s of this.sets) s.n = 0
    w.eachSolid(cam.position.x, cam.position.z, 330, (A, i, tree) => { if (tree) return false; const s = this.sets[(i / 4) % 3], d = Math.hypot(A[i] - cam.position.x, A[i + 1] - cam.position.z); if (d < 130 + A[i + 2] * 90 && s.n < s.cap) s.i1.array.set([A[i], T.height(A[i], A[i + 1]), A[i + 1], A[i + 2]], s.n++ * 4); return false })
    for (const s of this.sets) { s.g.instanceCount = s.n; s.i1.clearUpdateRanges(); s.i1.addUpdateRange(0, s.n * 4); s.i1.needsUpdate = true }
  }
}
