// The land around the track: 1 m survey heights near, coarse hills far, coloured by the aerial photo and sharpened with ground textures.
import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { LIGHT, LIT_PARS, LIT_VERT, SHADOW_OUT, lightUniforms } from './light.js'
import { FULL_V } from './sky.js'
import { dataTexture } from './assets.js'

const Q = 24, LEAF = 12, MAXN = 1200
const HEIGHT = /* glsl */ `
  uniform highp sampler2D tLand, tFar; uniform vec4 uLand, uFarBox; uniform vec2 uLandN;
  float landH(vec2 p){ vec2 u = (p - uLand.xy) / uLand.zw; float m = max(abs(u.x - 0.5), abs(u.y - 0.5)); float f = textureLod(tFar, (p - uFarBox.xy) / uFarBox.zw, 0.0).r; if (m > 0.499) return f; float h = textureLod(tLand, u, 0.0).r; return mix(h, f, smoothstep(0.475, 0.497, m)); }`

// What a patch of ground looks like, from the aerial photo's colour plus ground textures. The land and the road's own verge both use it, so they meet without a seam.
export const GROUND = /* glsl */ `
  struct Ground { vec3 al; vec2 gn; float paved, green; };
  Ground ground(vec3 ph, vec3 P, vec3 Ng, float dist, float inside, float wild){
    Ground o; vec2 p = P.xz;
    // the photo says what grows here: grey is paved, dark green is scrub, the rest is dry California grass
    float mx = max(ph.r, max(ph.g, ph.b)), mn = min(ph.r, min(ph.g, ph.b)), sat = (mx - mn) / max(mx, 0.02), L0 = lum(ph), paved = smoothstep(0.42, 0.24, sat) * smoothstep(0.1, 0.17, L0) * inside * (1.0 - wild), green = smoothstep(-0.004, 0.012, ph.g - ph.r) * (1.0 - paved), near = smoothstep(120.0, 12.0, dist);
    if (wild > 0.5) ph = mix(ph, vec3(lum(ph)) * vec3(1.12, 1.0, 0.8), 0.25) * mix(0.92, 0.6, smoothstep(0.12, 0.45, L0)); L0 = lum(ph); // bare dirt burns out in the photo
    float n1 = vnoise(p * 0.21), n2 = vnoise(p * 0.047); vec3 g1 = dt(4.0, p * 0.34), g2 = dt(6.0, p * 0.27), d1 = dt(8.0, p * 0.3), a1 = dt(0.0, p * 0.33); vec3 far1 = dt(4.0, p.yx * 0.043); vec3 tex = mix(mix(g1 * g1 * vec3(1.25, 1.1, 0.8), d1 * d1, smoothstep(0.55, 0.8, L0 * 3.0 + n1 * 0.4)), g2 * g2, green); tex = mix(tex, a1 * a1 * 1.1, paved);
    float tl = mix(mix(0.16, 0.13, green), 0.13, paved); vec3 al = ph * mix(vec3(1.0), tex / tl, 0.7 * smoothstep(420.0, 60.0, dist)); al *= mix(vec3(1.0), far1 * far1 / 0.17, 0.35 * (1.0 - paved) * smoothstep(900.0, 200.0, dist)); al = mix(al, tex * (L0 / tl) * vec3(1.05, 1.0, 0.92), 0.4 * near); al *= mix(1.15, 1.0, paved); if (green > 0.0) al = mix(al, al * vec3(1.25, 1.2, 0.95) + 0.004, green);
    vec2 gn = mix(mix(dt(5.0, p * 0.34).xy, dt(7.0, p * 0.27).xy, green), dt(1.0, p * 0.33).xy, paved) * 2.0 - 1.0;
    if (wild > 0.5) {
      // coastal scrub: low dark clumps on everything that is not bare, thinning into speckle far away
      vec2 pr = mat2(0.8, 0.6, -0.6, 0.8) * p; pr += (vec2(vnoise(p * 1.3), vnoise(p * 1.3 + 9.0)) - 0.5) * 1.6; float bare = smoothstep(0.16, 0.3, L0), a = vnoise(pr * 0.62) * 0.45 + vnoise(p * 1.9 + 3.0) * 0.28 + vnoise(pr * 4.3) * 0.1 + n2 * 0.4, cl = smoothstep(0.56, 0.7, a) * (1.0 - 0.85 * bare) * smoothstep(1400.0, 250.0, dist); al *= mix(vec3(1.0), vec3(0.5, 0.58, 0.46), cl); al *= 1.0 + 0.22 * (vnoise(p * 6.3) - 0.5) * near; gn += (vec2(vnoise(p * 1.9 + vec2(3.3, 3.0)), vnoise(p * 1.9 + vec2(3.0, 3.3))) - vnoise(p * 1.9 + 3.0)) * 2.2 * cl;
      // cut banks and sea cliffs: broken rock in bands, mapped from the side so it does not smear
      float steep = smoothstep(0.86, 0.66, Ng.y); if (steep > 0.01) { vec2 w = abs(Ng.x) > abs(Ng.z) ? P.zy : P.xy; w.y += (vnoise(w * 0.13) - 0.5) * 3.0; vec3 r1 = dt(14.0, w * vec2(0.13, 0.19)), r2 = dt(14.0, w.yx * 0.047 + 0.3); r1 = mix(vec3(lum(r1)), r1, 0.3); r2 = mix(vec3(lum(r2)), r2, 0.3); float st = vnoise(vec2(w.x * 0.1, w.y * 1.1)) * 0.55 + vnoise(vec2(w.x * 0.5, w.y * 3.7)) * 0.45, ck = smoothstep(0.16, 0.0, abs(vnoise(w * vec2(0.8, 0.33) + 5.0) - 0.5)); vec3 rock = mix(ph, vec3(L0) * vec3(1.08, 1.0, 0.88), 0.45) * (0.5 + 0.85 * st) * mix(vec3(1.0), r1 * r1 / 0.16, 0.8 * smoothstep(500.0, 60.0, dist)) * mix(vec3(1.0), r2 * r2 / 0.16, 0.5) * (1.0 - 0.45 * ck); al = mix(al, rock, steep * 0.85); gn = mix(gn, (dt(15.0, w * vec2(0.13, 0.19)).xy * 2.0 - 1.0) * 1.6, steep); }
    }
    o.al = al; o.gn = gn; o.paved = paved; o.green = green; return o; }`

export class Land {
  constructor(track, renderer, shared, detail, photo, reach = 1) {
    const T = track, m = T.land, F = T.far, H = T.a.land, h = new Float32Array(m.w * m.h), nrm = new Uint8Array(m.w * m.h * 4)
    this.track = T; this.levels = T.loop ? 11 : 12; this.root = LEAF * 2 ** (this.levels - 1); this.r = renderer; this.r0 = 26 * reach
    for (let k = 0; k < h.length; k++) h[k] = m.base + m.scale * H[k]
    for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) {
      const k = i + j * m.w, gx = (h[i < m.w - 1 ? k + 1 : k] - h[i ? k - 1 : k]) / (2 * m.res), gz = (h[j < m.h - 1 ? k + m.w : k] - h[j ? k - m.w : k]) / (2 * m.res), l = 1 / Math.hypot(gx, 1, gz)
      nrm[k * 4] = 127.5 - gx * l * 127; nrm[k * 4 + 1] = 127.5 - gz * l * 127; nrm[k * 4 + 2] = 255; nrm[k * 4 + 3] = 255
    }
    // open sky seen from each spot, from a small copy of the map
    const S = 4, w4 = Math.floor(m.w / S), h4 = Math.floor(m.h / S), lo = new Float32Array(w4 * h4)
    for (let j = 0; j < h4; j++) for (let i = 0; i < w4; i++) lo[i + j * w4] = h[i * S + 1 + (j * S + 1) * m.w]
    for (let j = 0; j < h4; j++) for (let i = 0; i < w4; i++) {
      let o = 0; const y = lo[i + j * w4]
      for (let a = 0; a < 8; a++) { const c = Math.cos(a * 0.7854), s = Math.sin(a * 0.7854); let hz = 0; for (const r of [1.5, 4, 10, 24]) { const u = Math.min(w4 - 1, Math.max(0, Math.round(i + c * r))), v = Math.min(h4 - 1, Math.max(0, Math.round(j + s * r))); hz = Math.max(hz, (lo[u + v * w4] - y) / (r * S * m.res)) } o += 1 - hz / Math.hypot(1, hz) }
      for (let b = 0; b < S; b++) for (let a = 0; a < S; a++) nrm[(i * S + a + (j * S + b) * m.w) * 4 + 2] = (o / 8) * 255
    }
    const far = new Float32Array(F.w * F.h); for (let k = 0; k < far.length; k++) far[k] = F.base + F.scale * T.a.far[k]
    const fl = (d, w, hh) => dataTexture(d, w, hh, THREE.RedFormat, THREE.FloatType)
    this.u = {
      tLand: { value: fl(h, m.w, m.h) }, tFar: { value: fl(far, F.w, F.h) }, uLand: { value: new THREE.Vector4(m.x0, m.z0, m.w * m.res, m.h * m.res) }, uFarBox: { value: new THREE.Vector4(F.x0, F.z0, F.w * F.res, F.h * F.res) }, uLandN: { value: new THREE.Vector2(m.w, m.h) },
      tNorm: { value: dataTexture(nrm, m.w, m.h, THREE.RGBAFormat, THREE.UnsignedByteType, { mips: true, aniso: 8 }) }, uWild: { value: track.loop ? 0 : 1 }, tPhoto: { value: photo }, tDetail: { value: detail }, uEye: { value: new THREE.Vector4() }, uR0: { value: this.r0 },
    }
    this.bounds(h, far)
    this.shade = new THREE.WebGLRenderTarget(1024, T.loop ? 1024 : 2048, { type: THREE.UnsignedByteType, depthBuffer: false }); shared.tShade.value = this.shade.texture; shared.uShadeBox.value.set(m.x0, m.z0, 1 / (m.w * m.res), 1 / (m.h * m.res)); this.sunFor = new THREE.Vector3(); this.fsq = new FullScreenQuad()
    this.mShade = new THREE.ShaderMaterial({ uniforms: { ...this.u, uL: { value: new THREE.Vector3() } }, vertexShader: FULL_V, depthTest: false, depthWrite: false, fragmentShader: `varying vec2 vUv; ${HEIGHT} uniform vec3 uL; void main(){ vec2 p = uLand.xy + vUv * uLand.zw; float y = landH(p) + 1.2, hz = max(length(uL.xz), 1e-3), rise = uL.y / hz, v = 1.0, t = 10.0; vec2 d = uL.xz / hz; for (int i = 0; i < 44; i++) { float g = landH(p + d * t); v = min(v, (y + rise * t - g) / (t * 0.018 + 0.6) + 0.5); if (v < 0.0) break; t *= 1.14; } gl_FragColor = vec4(smoothstep(0.0, 1.0, v)); }` })
    const n = Q + 1, pos = new Float32Array(n * n * 3), idx = []
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) pos.set([i, 0, j], (i + j * n) * 3)
    for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) { const a = i + j * n, b = a + 1, c = a + n, d = c + 1; if ((i + j) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b) }
    // one list of patches for the picture, a second for the reflection cube
    const pa = new THREE.BufferAttribute(pos, 3); this.views = [0, 1].map(() => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', pa); g.setIndex(idx); const attr = new THREE.InstancedBufferAttribute(new Float32Array(MAXN * 4), 4); attr.usage = THREE.DynamicDrawUsage; g.setAttribute('node', attr); return { g, attr } })
    this.mat = new THREE.ShaderMaterial({ uniforms: { ...lightUniforms(shared), ...this.u }, lights: true, vertexShader: `${LIT_VERT} attribute vec4 node; uniform vec4 uEye; uniform float uR0; varying vec3 vP; varying float vZ; ${HEIGHT}
      void main(){ float sp = node.z / ${Q}.0; vec2 q = position.xz, p = node.xy + q * sp; float d = length(vec3(p - uEye.xz, uEye.w)), r = uR0 * node.z / ${LEAF}.0, k = clamp((d - r * 0.62) / (r * 0.34), 0.0, 1.0); q -= fract(q * 0.5) * 2.0 * k; p = node.xy + q * sp;
        vec3 w = vec3(p.x, landH(p), p.y), n = vec3(0.0, 1.0, 0.0); vP = w; vec4 mv = viewMatrix * vec4(w, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv; ${SHADOW_OUT} }`,
    fragmentShader: `${LIT_PARS} ${LIGHT} ${HEIGHT} uniform highp sampler2DArray tDetail; uniform sampler2D tNorm, tPhoto; varying vec3 vP; varying float vZ;
      uniform float uWild; vec3 dt(float l, vec2 u){ return texture(tDetail, vec3(u, l)).rgb; } ${GROUND}
      void main(){
        vec2 p = vP.xz, u = (p - uLand.xy) / uLand.zw; bool inside = all(lessThan(abs(u - 0.5), vec2(0.4975))); float dist = vZ; vec3 N, ph; float ao = 1.0;
        if (inside) { vec4 q = texture2D(tNorm, u); N = vec3(q.x * 2.008 - 1.004, 0.0, q.y * 2.008 - 1.004); N.y = sqrt(max(0.05, 1.0 - dot(N.xz, N.xz))); ao = q.z; vec3 a = texture2D(tPhoto, u).rgb; ph = a * a; }
        else { vec2 e = vec2(32.0, 0.0); N = normalize(vec3(landH(p - e.xy) - landH(p + e.xy), 64.0, landH(p - e.yx) - landH(p + e.yx))); float t = vnoise(p * 0.004) * 0.6 + vnoise(p * 0.013) * 0.4; ph = mix(vec3(0.16, 0.115, 0.055), vec3(0.028, 0.036, 0.02), smoothstep(0.4, 0.62, t + (0.9 - N.y) * 0.8 - 0.06 * step(vP.y, 40.0))); if (vP.y < 1.5) ph = vec3(0.012, 0.03, 0.04); }
        Ground gr = ground(ph, vP, N, dist, inside ? 1.0 : 0.0, uWild); vec3 al = gr.al; vec2 gn = gr.gn; float paved = gr.paved, green = gr.green, near = smoothstep(120.0, 12.0, dist);
        N = normalize(N + vec3(gn.x, 0.0, gn.y) * (0.7 * near + 0.1) * mix(1.0, 0.4, paved));
        float wet = uWet; al *= mix(1.0, 0.55, wet); vec3 V = normalize(uCamPos - vP), l = uSunDir, H = normalize(l + V); float vis = sunVis(vP), ndl = max(dot(N, l), 0.0), ndv = max(dot(N, V), 0.02); ao *= carShade(vP); vec3 sp, lamp = lampLight(vP, N, V, mix(0.8, 0.2, wet), sp);
        vec3 c = al * (uSunCol * ndl * vis * 0.3183 + skyLight(N) * ao + lamp) + sp * 0.3 * (0.3 + wet);
        // dry grass glows a little when the sun is behind it
        c += al * uSunCol * vis * pow(max(dot(-V, l), 0.0), 3.0) * 0.22 * (1.0 - paved) * (1.0 - green * 0.5);
        float ro = mix(0.9, mix(0.55, 0.22, paved), wet), a = ro * ro; c += uSunCol * vis * ndl * ggx(max(dot(N, H), 0.0), ndv, ndl, a) * fresnel(max(dot(V, H), 0.0), 0.03) * mix(0.35, mix(0.5, 1.0, paved), wet); if (wet > 0.02) { vec3 R = reflect(-V, N); R.y = abs(R.y); c += probe(R, ro) * fresnel(ndv, 0.02) * wet * mix(0.05, 0.6, paved) * ao; }
        gl_FragColor = vec4(outc(c), 1.0); }` })
    this.mesh = new THREE.Mesh(this.views[0].g, this.mat); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.renderOrder = 40; this.mesh.layers.enable(1)
    this.fr = new THREE.Frustum(); this.m4 = new THREE.Matrix4(); this.box = new THREE.Box3()
    // hills cast into the near shadow map through a light separate grid that sits a little low
    const cg = new THREE.PlaneGeometry(160, 160, 80, 80); cg.rotateX(-Math.PI / 2); this.caster = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); this.caster.customDepthMaterial = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.u, vertexShader: `uniform vec4 uEye; ${HEIGHT} void main(){ vec2 p = position.xz + floor(uEye.xz * 0.5) * 2.0; gl_Position = projectionMatrix * viewMatrix * vec4(p.x, landH(p) - 0.25, p.y, 1.0); }`, fragmentShader: 'void main(){ gl_FragColor = vec4(1.0); }' }); this.caster.castShadow = true; this.caster.frustumCulled = false; this.caster.renderOrder = -10
  }
  // lowest and highest ground in every quadtree cell, so whole cells can be skipped
  bounds(h, far) {
    const m = this.track.land, F = this.track.far, base = LEAF * 4, ROOT = this.root, N = ROOT / base, lo = new Float32Array(N * N).fill(1e9), hi = new Float32Array(N * N).fill(-1e9)
    const put = (x, z, y) => { const i = Math.floor((x + ROOT / 2) / base), j = Math.floor((z + ROOT / 2) / base); if (i < 0 || j < 0 || i >= N || j >= N) return; const k = i + j * N; if (y < lo[k]) lo[k] = y; if (y > hi[k]) hi[k] = y }
    for (let j = 0; j < m.h; j += 2) for (let i = 0; i < m.w; i += 2) put(m.x0 + (i + 0.5) * m.res, m.z0 + (j + 0.5) * m.res, h[i + j * m.w])
    for (let j = 0; j < F.h; j++) for (let i = 0; i < F.w; i++) for (const [a, b] of [[0, 0], [16, 16], [0, 16], [16, 0]]) put(F.x0 + (i + 0.5) * F.res + a, F.z0 + (j + 0.5) * F.res + b, far[i + j * F.w])
    this.mm = [{ n: N, lo, hi }]
    while (this.mm.at(-1).n > 1) { const p = this.mm.at(-1), n = p.n / 2, a = new Float32Array(n * n), b = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = [0, 1, p.n, p.n + 1].map((o) => i * 2 + j * 2 * p.n + o); a[i + j * n] = Math.min(...q.map((k) => p.lo[k])); b[i + j * n] = Math.max(...q.map((k) => p.hi[k])) } this.mm.push({ n, lo: a, hi: b }) }
  }
  updateShade(dir, now) {
    if (!now && this.sunFor.distanceToSquared(dir) < 4e-6) return
    this.sunFor.copy(dir); this.mShade.uniforms.uL.value.copy(dir); const old = this.r.getRenderTarget(); this.fsq.material = this.mShade; this.r.setRenderTarget(this.shade); this.fsq.render(this.r); this.r.setRenderTarget(old)
  }
  // choose which patches to draw for one camera; `coarse` > 1 draws fewer, for the reflection cube
  update(cam, coarse = 1, view = 0) {
    const x = cam.position.x, z = cam.position.z, gy = this.track.landHeight(x, z), agl = Math.max(0, cam.position.y - gy - 4) * 0.8, r0 = (this.u.uR0.value = this.r0 / coarse); this.u.uEye.value.set(x, cam.position.y, z, agl)
    this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.m4, cam.coordinateSystem, cam.reversedDepth); let n = 0
    const ROOT = this.root, { g, attr } = this.views[view], A = attr.array, box = this.box; this.mesh.geometry = g
    const visit = (nx, nz, size, lv) => {
      const M = this.mm[Math.min(this.mm.length - 1, Math.max(0, lv - 2))], cell = ROOT / M.n, q = Math.min(M.n - 1, Math.max(0, Math.floor((nx + ROOT / 2) / cell))) + Math.min(M.n - 1, Math.max(0, Math.floor((nz + ROOT / 2) / cell))) * M.n
      box.min.set(nx, M.lo[q] - 1, nz); box.max.set(nx + size, M.hi[q] + 1, nz + size); if (!this.fr.intersectsBox(box)) return
      const dx = Math.max(nx - x, 0, x - nx - size), dz = Math.max(nz - z, 0, z - nz - size), d = Math.sqrt(dx * dx + dz * dz + agl * agl)
      if (lv === 0 || d > r0 * 2 ** (lv - 1)) { if (n < MAXN) { A[n * 4] = nx; A[n * 4 + 1] = nz; A[n * 4 + 2] = size; A[n * 4 + 3] = lv; n++ } return }
      const h = size / 2, a = x < nx + h ? 0 : h, b = z < nz + h ? 0 : h; visit(nx + a, nz + b, h, lv - 1); visit(nx + h - a, nz + b, h, lv - 1); visit(nx + a, nz + h - b, h, lv - 1); visit(nx + h - a, nz + h - b, h, lv - 1)
    }
    visit(-ROOT / 2, -ROOT / 2, ROOT, this.levels - 1); g.instanceCount = this.nodes = n; attr.clearUpdateRanges(); attr.addUpdateRange(0, n * 4); attr.needsUpdate = true
  }
}
