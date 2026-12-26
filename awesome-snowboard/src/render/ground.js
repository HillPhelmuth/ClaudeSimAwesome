// The mountain's data on the GPU, and the GLSL that adds it up exactly as sim/terrain.js does.
import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { CRAG, CRAG_AMP, SOFT, cragTile, softTile } from '../sim/terrain.js'
import { clamp, lerp } from '../sim/noise.js'

export const PASS_V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
const tex = (data, w, h, format, type, o = {}) => { const t = new THREE.DataTexture(data, w, h, format, type); t.minFilter = t.magFilter = THREE.NearestFilter; Object.assign(t, o); t.needsUpdate = true; return t }
const half = (f) => Uint16Array.from(f, (v) => THREE.DataUtils.toHalfFloat(v))
const LIN = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }, MIP = { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true }, REP = { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }

export const GROUND = `
  uniform highp sampler2D tH, tAtlas, tFar; uniform sampler2D tMat, tSoft, tCrag, tIndex; uniform vec4 uPatch[24]; uniform vec2 uPatchS[24]; uniform vec2 uAtlas;
  float bspline(highp sampler2D t, vec2 u){
    vec2 i = floor(u), f = u - i, f2 = f * f, f3 = f2 * f; vec2 a0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0, a1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0, a2 = (1.0 + 3.0 * f + 3.0 * f2 - 3.0 * f3) / 6.0, a3 = f3 / 6.0; ivec2 k = ivec2(i);
    #define T(a, b) texelFetch(t, k + ivec2(a, b), 0).r
    return a0.y * (a0.x * T(-1,-1) + a1.x * T(0,-1) + a2.x * T(1,-1) + a3.x * T(2,-1)) + a1.y * (a0.x * T(-1,0) + a1.x * T(0,0) + a2.x * T(1,0) + a3.x * T(2,0)) + a2.y * (a0.x * T(-1,1) + a1.x * T(0,1) + a2.x * T(1,1) + a3.x * T(2,1)) + a3.y * (a0.x * T(-1,2) + a1.x * T(0,2) + a2.x * T(1,2) + a3.x * T(2,2));
    #undef T
  }
  vec2 matUv(vec2 p){ return ((p + 4096.0) / 4.0 + 0.5) / 2048.0; }
  float baseHeight(vec2 p){
    float m = max(abs(p.x), abs(p.y)), w = smoothstep(3900.0, 4070.0, m), h = 0.0; if (w < 1.0) h = bspline(tH, clamp((p + 4096.0) / 4.0, 1.0, 2045.99));
    if (w > 0.0) h = mix(h, bspline(tFar, clamp(p / 64.0 + 256.0, 1.0, 509.99)), w); return h; }
  int patchAt(vec2 p){ if (max(abs(p.x), abs(p.y)) > 4090.0) return -1; return int(texelFetch(tIndex, ivec2((p + 4096.0) / 32.0), 0).r * 255.0 + 0.5) - 1; }
  float atlasAt(int q, vec2 p){ vec2 u = (p - uPatch[q].xy) / 0.25 - 0.5; if (u.x < 0.0 || u.y < 0.0 || u.x > uPatchS[q].x - 1.001 || u.y > uPatchS[q].y - 1.001) return 0.0; ivec2 i = ivec2(u) + ivec2(uPatch[q].zw); vec2 f = fract(u); return mix(mix(texelFetch(tAtlas, i, 0).r, texelFetch(tAtlas, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(tAtlas, i + ivec2(0, 1), 0).r, texelFetch(tAtlas, i + ivec2(1, 1), 0).r, f.x), f.y); }
  float patchHeight(vec2 p){ int q = patchAt(p); return q < 0 ? 0.0 : atlasAt(q, p); }
  float softAmp(vec4 m){ return (0.05 + 0.48 * m.r) * (1.0 - 0.94 * m.g) * (1.0 - 0.55 * m.b); }
  float groundHeight(vec2 p, float spacing){
    vec4 m = max(abs(p.x), abs(p.y)) < 4090.0 ? textureLod(tMat, matUv(p), 0.0) : vec4(0.5, 0.0, 0.0, 0.3);
    float h = baseHeight(p) + textureLod(tSoft, p / ${SOFT.period.toFixed(1)} + ${(0.5 / SOFT.n).toFixed(8)}, log2(max(spacing, 0.25) / 0.25)).r * softAmp(m);
    if (m.a > 0.004) h += textureLod(tCrag, p / ${CRAG.period.toFixed(1)} + ${(0.5 / CRAG.n).toFixed(8)}, log2(max(spacing, 1.0))).r * ${CRAG_AMP.toFixed(1)} * m.a;
    return h + patchHeight(p); }
`

export class Ground {
  constructor(renderer, world) {
    const T = world.terrain, { N } = T, A = T.atlas, n = N * N; this.r = renderer; this.world = world; this.fsq = new FullScreenQuad()
    const mat = new Uint8Array(n * 4), mat2 = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { mat[i * 4] = T.depth[i]; mat[i * 4 + 1] = T.groomed[i]; mat[i * 4 + 2] = T.ice[i]; mat[i * 4 + 3] = T.rock[i]; mat2[i * 4] = T.dens[i]; mat2[i * 4 + 1] = T.wind[i]; mat2[i * 4 + 3] = 255 }
    const P = Array.from({ length: 24 }, () => new THREE.Vector4()), S = Array.from({ length: 24 }, () => new THREE.Vector2()); T.patches.forEach((p, i) => { P[i].set(p.x0, p.z0, p.ax, p.ay); S[i].set(p.w, p.h) })
    this.u = {
      tH: { value: tex(T.H, N, N, THREE.RedFormat, THREE.FloatType) }, tFar: { value: tex(T.far, 512, 512, THREE.RedFormat, THREE.FloatType) }, tAtlas: { value: tex(A.data, A.w, A.h, THREE.RedFormat, THREE.FloatType) }, tSlope: { value: this.slopes(T) }, tIndex: { value: tex(T.pindex, 256, 256, THREE.RedFormat, THREE.UnsignedByteType) },
      tMat: { value: tex(mat, N, N, THREE.RGBAFormat, THREE.UnsignedByteType, LIN) }, tMat2: { value: tex(mat2, N, N, THREE.RGBAFormat, THREE.UnsignedByteType, LIN) }, tSoft: { value: tex(half(softTile), 256, 256, THREE.RGBAFormat, THREE.HalfFloatType, { ...MIP, ...REP, anisotropy: 4 }) }, tCrag: { value: tex(half(cragTile), 256, 256, THREE.RGBAFormat, THREE.HalfFloatType, { ...MIP, ...REP, anisotropy: 4 }) },
      uPatch: { value: P }, uPatchS: { value: S }, uAtlas: { value: new THREE.Vector2(A.w, A.h) }, tLat: { value: this.lanes(world) },
    }
    // slope, openness to the sky and tree cover, once for the whole map
    const rt = (w, o) => new THREE.WebGLRenderTarget(w, w, { type: THREE.HalfFloatType, depthBuffer: false, ...o }); this.norm = rt(2048, { ...MIP, anisotropy: 8 })
    this.pass(`varying vec2 vUv; ${GROUND} uniform sampler2D tMat2; void main(){ vec2 p = (floor(gl_FragCoord.xy)) * 4.0 - 4096.0; float e = 4.0, h = baseHeight(p); vec2 g = vec2(baseHeight(p + vec2(e, 0.0)) - baseHeight(p - vec2(e, 0.0)), baseHeight(p + vec2(0.0, e)) - baseHeight(p - vec2(0.0, e))) / (2.0 * e);
      float o = 0.0; for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; vec2 d = vec2(cos(a), sin(a)); float hz = 0.0; for (int k = 0; k < 4; k++) { float r = 14.0 * pow(2.3, float(k)); float q = (baseHeight(p + d * r) - h) / r; hz = max(hz, q); } o += 1.0 - hz / sqrt(1.0 + hz * hz); } gl_FragColor = vec4(g, o / 8.0, texture2D(tMat2, matUv(p)).r); }`, this.u, this.norm)
    this.u.tNorm = { value: this.norm.texture }
    // where mountains block the sun. Redrawn in strips so a moving sun never costs a whole frame.
    this.shade = rt(1024, LIN); this.shadeBack = rt(1024, LIN); this.strip = 16; this.sunFor = new THREE.Vector3(); this.u.tShade = { value: this.shade.texture }
    this.mShade = this.make(`varying vec2 vUv; ${GROUND} uniform vec3 uL; void main(){ vec2 p = vUv * 8192.0 - 4096.0; float y = baseHeight(p) + 1.5, h = length(uL.xz), rise = uL.y / max(h, 1e-3), v = 1.0, t = 14.0; vec2 d = uL.xz / max(h, 1e-3); for (int i = 0; i < 44; i++) { vec2 q = p + d * t; float g = max(abs(q.x), abs(q.y)) < 4090.0 ? texelFetch(tH, ivec2((q + 4096.0) / 4.0), 0).r : texelFetch(tFar, ivec2(clamp(q / 64.0 + 256.5, 0.0, 511.0)), 0).r; v = min(v, (y + rise * t - g) / (t * 0.02 + 1.0) + 0.5); if (v < 0.0) break; t *= 1.145; } gl_FragColor = vec4(smoothstep(0.0, 1.0, v)); }`, { ...this.u, uL: { value: new THREE.Vector3() } })
    this.bounds(T)
  }
  // gradients of the built features, so shading needs one lookup instead of sixteen
  slopes(T) {
    const { w, h, data } = T.atlas, out = new Uint16Array(w * h * 2), H = THREE.DataUtils.toHalfFloat
    for (const p of T.patches) for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) { const k = p.ax + i + (p.ay + j) * w, a = data[k - (i > 0 ? 1 : 0)], b = data[k + (i < p.w - 1 ? 1 : 0)], c = data[k - (j > 0 ? w : 0)], d = data[k + (j < p.h - 1 ? w : 0)]; out[k * 2] = H(clamp((b - a) * 2, -6, 6)); out[k * 2 + 1] = H(clamp((d - c) * 2, -6, 6)) }
    return tex(out, w, h, THREE.RGFormat, THREE.HalfFloatType, LIN)
  }
  make(fragmentShader, uniforms) { return new THREE.ShaderMaterial({ vertexShader: PASS_V, fragmentShader, uniforms, depthTest: false, depthWrite: false }) }
  pass(frag, u, target) { const m = this.make(frag, u); this.draw(m, target); m.dispose() }
  draw(m, target) { const o = this.r.getRenderTarget(); this.fsq.material = m; this.r.setRenderTarget(target); this.fsq.render(this.r); this.r.setRenderTarget(o) }
  // sideways distance across each piste, so corduroy follows the run round corners
  lanes(world) {
    const n = 1024, c = 8, L = new Float32Array(n * n), best = new Float32Array(n * n).fill(1e9), { park, village, routes } = world.head
    for (const r of Object.values(routes)) if (r.groomed) for (let s = 0; s < r.line.length - 1; s++) { const [ax, az] = r.line[s], [bx, bz] = r.line[s + 1], l = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / l, uz = (bz - az) / l, i0 = Math.round((ax + 4096) / c), j0 = Math.round((az + 4096) / c); for (let j = j0 - 5; j <= j0 + 5; j++) for (let i = i0 - 5; i <= i0 + 5; i++) { const x = i * c - 4096 - ax, z = j * c - 4096 - az, al = clamp(x * ux + z * uz, 0, l), d = Math.hypot(x - al * ux, z - al * uz), k = i + j * n; if (d < best[k]) { best[k] = d; L[k] = -x * uz + z * ux } } }
    for (const b of [park, village]) for (let j = Math.floor((b.z0 + 4096) / c); j <= (b.z1 + 4096) / c; j++) for (let i = Math.floor((b.x0 + 4096) / c); i <= (b.x1 + 4096) / c; i++) L[i + j * n] = i * c - 4096 - b.x0
    return tex(L, n, n, THREE.RedFormat, THREE.FloatType)
  }
  // lowest and highest ground in every 32 m square and all coarser ones, for culling
  bounds(T) {
    const n = 1024, lo = new Float32Array(n * n), hi = new Float32Array(n * n), F = T.far
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i * 32 - 16384, z = j * 32 - 16384; let a = 1e9, b = -1e9; if (x >= -4096 && x < 4096 && z >= -4096 && z < 4096) { const u = (x + 4096) / 4, v = (z + 4096) / 4; for (let q = 0; q <= 8; q += 2) for (let p = 0; p <= 8; p += 2) { const h = T.H[Math.min(2047, u + p) + Math.min(2047, v + q) * 2048]; if (h < a) a = h; if (h > b) b = h } } else { const u = clamp(Math.floor(x / 64 + 256), 1, 509), v = clamp(Math.floor(z / 64 + 256), 1, 509); for (let q = -1; q < 3; q++) for (let p = -1; p < 3; p++) { const h = F[clamp(u + p, 0, 511) + clamp(v + q, 0, 511) * 512]; if (h < a) a = h; if (h > b) b = h } } lo[i + j * n] = a - 6; hi[i + j * n] = b + 6 }
    this.mm = [{ n, lo, hi }]; while (this.mm.at(-1).n > 1) { const s = this.mm.at(-1), m = s.n / 2, a = new Float32Array(m * m), b = new Float32Array(m * m); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const k = 2 * i + 2 * j * s.n; a[i + j * m] = Math.min(s.lo[k], s.lo[k + 1], s.lo[k + s.n], s.lo[k + s.n + 1]); b[i + j * m] = Math.max(s.hi[k], s.hi[k + 1], s.hi[k + s.n], s.hi[k + s.n + 1]) } this.mm.push({ n: m, lo: a, hi: b }) }
  }
  updateShade(L, now) {
    if (this.strip >= 16 && this.sunFor.distanceToSquared(L) > 4e-6) { this.sunFor.copy(L); this.mShade.uniforms.uL.value.copy(L); this.strip = 0 } const r = this.r, t = this.shadeBack
    const n = now ? 16 : 1; for (let i = 0; i < n && this.strip < 16; i++) { t.scissorTest = true; t.scissor.set(0, this.strip * 64, 1024, 64); this.draw(this.mShade, t); t.scissorTest = false; if (++this.strip === 16) { [this.shade, this.shadeBack] = [this.shadeBack, this.shade]; this.u.tShade.value = this.shade.texture } } void r
  }
}
export { lerp }
