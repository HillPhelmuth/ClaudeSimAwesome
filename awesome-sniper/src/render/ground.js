// The valley's data on the GPU, and the map of where mountains and trees block the sun.
import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { cragTile, softTile } from '../sim/terrain.js'
import { gustTile, GUST } from '../sim/wind.js'
import { GROUND, PASS_V } from './glsl.js'

export const tex = (data, w, h, format, type, o = {}) => { const t = new THREE.DataTexture(data, w, h, format, type); t.minFilter = t.magFilter = THREE.NearestFilter; Object.assign(t, o); t.needsUpdate = true; return t }
export const LIN = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }, MIP = { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true }, REP = { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }
const half = (f) => Uint16Array.from(f, (v) => THREE.DataUtils.toHalfFloat(v)), STRIPS = 32
export class Ground {
  constructor(renderer, T) {
    const { N } = T, n = N * N; this.r = renderer; this.T = T; this.fsq = new FullScreenQuad(); renderer.extensions.get('OES_texture_float_linear')
    const mat = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { mat[i * 4] = T.wood[i]; mat[i * 4 + 1] = T.grass[i]; mat[i * 4 + 2] = T.rock[i]; mat[i * 4 + 3] = T.path[i] }
    this.u = { tH: { value: tex(T.H, N, N, THREE.RedFormat, THREE.FloatType, LIN) }, tFar: { value: tex(T.far, 512, 512, THREE.RedFormat, THREE.FloatType) }, tMat: { value: tex(mat, N, N, THREE.RGBAFormat, THREE.UnsignedByteType, { ...MIP, anisotropy: 2 }) }, tSoft: { value: tex(half(softTile), 256, 256, THREE.RGBAFormat, THREE.HalfFloatType, { ...MIP, ...REP, anisotropy: 1 }) }, tCrag: { value: tex(half(cragTile), 256, 256, THREE.RGBAFormat, THREE.HalfFloatType, { ...MIP, ...REP, anisotropy: 1 }) }, tNorm: { value: null } }
    this.gust = tex(half(gustTile), GUST.n, GUST.n, THREE.RedFormat, THREE.HalfFloatType, { ...LIN, ...REP })
    const rt = (w, o) => new THREE.WebGLRenderTarget(w, w, { type: THREE.HalfFloatType, depthBuffer: false, ...o }); this.norm = rt(2048, { ...MIP, anisotropy: 3 }); const damp = tex(T.damp, N, N, THREE.RedFormat, THREE.UnsignedByteType, LIN)
    // slope, openness to the sky (hills and crowns), and wetness, once for the whole map
    const m = this.make(`varying vec2 vUv; ${GROUND} uniform sampler2D tDamp; void main(){ vec2 p = floor(gl_FragCoord.xy) * 2.0 - 2048.0; float e = 2.0, h = baseHeight(p); vec2 g = vec2(baseHeight(p + vec2(e, 0.0)) - baseHeight(p - vec2(e, 0.0)), baseHeight(p + vec2(0.0, e)) - baseHeight(p - vec2(0.0, e))) / (2.0 * e);
      float o = 0.0; for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; vec2 d = vec2(cos(a), sin(a)); float hz = 0.0; for (int k = 0; k < 5; k++) { float r = 7.0 * pow(2.3, float(k)); vec2 q = p + d * r; float y = baseHeight(q) + 13.0 * smoothstep(0.1, 0.8, texture2D(tMat, matUv(q)).r) * 0.55; hz = max(hz, (y - h) / r); } o += 1.0 - hz / sqrt(1.0 + hz * hz); } float w = texture2D(tMat, matUv(p)).r; gl_FragColor = vec4(g, (o / 8.0) * mix(1.0, 0.72, smoothstep(0.2, 0.9, w)), texture2D(tDamp, matUv(p)).r); }`, { ...this.u, tDamp: { value: damp } }); this.draw(m, this.norm); m.dispose(); damp.dispose(); this.u.tNorm.value = this.norm.texture
    // sun past the hills (r) and through the crowns (g), redrawn in strips so a moving sun never costs a whole frame
    this.shade = rt(2048, LIN); this.back = rt(2048, LIN); this.strip = STRIPS; this.sunFor = new THREE.Vector3(); this.tShade = { value: this.shade.texture }
    this.mShade = this.make(`varying vec2 vUv; ${GROUND} uniform vec3 uL; void main(){ vec2 p = vUv * 4096.0 - 2048.0; float y = baseHeight(p) + 0.8, h = max(length(uL.xz), 1e-3), rise = uL.y / h, v = 1.0, t = 5.0; vec2 d = uL.xz / h;
      for (int i = 0; i < 46; i++) { vec2 q = p + d * t; float g = max(abs(q.x), abs(q.y)) < 2044.0 ? texelFetch(tH, ivec2((q + 2048.0) / 2.0), 0).r : texelFetch(tFar, ivec2(clamp(q / 64.0 + 256.5, 0.0, 511.0)), 0).r; v = min(v, (y + rise * t - g) / (t * 0.018 + 0.5) + 0.5); if (v < 0.0) break; t *= 1.16; }
      float od = 0.0, top = 17.0, len = min(top / max(rise, 0.04), 190.0), st = len / 16.0; for (int i = 0; i < 16; i++) { float s = (float(i) + 0.5) * st; vec2 q = p + d * s; if (max(abs(q.x), abs(q.y)) > 2040.0) break; float w = textureLod(tMat, matUv(q), 0.0).r, up = y + rise * s - texelFetch(tH, ivec2((q + 2048.0) / 2.0), 0).r; od += smoothstep(0.08, 0.75, w) * smoothstep(top, top * 0.45, up) * smoothstep(-1.0, 3.0, up); } od *= st * sqrt(1.0 + rise * rise);
      gl_FragColor = vec4(smoothstep(0.0, 1.0, v), 0.1 + 0.9 * exp(-od * 0.085), 0.0, 1.0); }`, { ...this.u, uL: { value: new THREE.Vector3() } }); this.bounds(T)
  }
  make(fragmentShader, uniforms) { return new THREE.ShaderMaterial({ vertexShader: PASS_V, fragmentShader, uniforms, depthTest: false, depthWrite: false }) }
  draw(m, target) { const o = this.r.getRenderTarget(); this.fsq.material = m; this.r.setRenderTarget(target); this.fsq.render(this.r); this.r.setRenderTarget(o) }
  // lowest and highest ground in every 32 m square and all coarser ones, for culling
  bounds(T) {
    const n = 1024, lo = new Float32Array(n * n), hi = new Float32Array(n * n), F = T.far, cl = (v, a, b) => (v < a ? a : v > b ? b : v)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i * 32 - 16384, z = j * 32 - 16384; let a = 1e9, b = -1e9; if (x >= -2048 && x < 2048 && z >= -2048 && z < 2048) { const u = (x + 2048) / 2, v = (z + 2048) / 2; for (let q = 0; q <= 16; q += 2) for (let p = 0; p <= 16; p += 2) { const h = T.H[Math.min(2047, u + p) + Math.min(2047, v + q) * 2048]; if (h < a) a = h; if (h > b) b = h } } else { const u = cl(Math.floor(x / 64 + 256), 1, 509), v = cl(Math.floor(z / 64 + 256), 1, 509); for (let q = -1; q < 3; q++) for (let p = -1; p < 3; p++) { const h = F[cl(u + p, 0, 511) + cl(v + q, 0, 511) * 512]; if (h < a) a = h; if (h > b) b = h } } lo[i + j * n] = a - 4; hi[i + j * n] = b + 4 }
    this.mm = [{ n, lo, hi }]; while (this.mm.at(-1).n > 1) { const s = this.mm.at(-1), m = s.n / 2, a = new Float32Array(m * m), b = new Float32Array(m * m); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const k = 2 * i + 2 * j * s.n; a[i + j * m] = Math.min(s.lo[k], s.lo[k + 1], s.lo[k + s.n], s.lo[k + s.n + 1]); b[i + j * m] = Math.max(s.hi[k], s.hi[k + 1], s.hi[k + s.n], s.hi[k + s.n + 1]) } this.mm.push({ n: m, lo: a, hi: b }) }
  }
  updateShade(L, now) {
    if (this.strip >= STRIPS && this.sunFor.distanceToSquared(L) > 2e-6) { this.sunFor.copy(L); this.mShade.uniforms.uL.value.copy(L); this.strip = 0 } const t = this.back, n = now ? STRIPS : 1, h = 2048 / STRIPS
    for (let i = 0; i < n && this.strip < STRIPS; i++) { t.scissorTest = true; t.scissor.set(0, this.strip * h, 2048, h); this.draw(this.mShade, this.back); this.back.scissorTest = false; if (++this.strip === STRIPS) { [this.shade, this.back] = [this.back, this.shade]; this.tShade.value = this.shade.texture } }
  }
}
