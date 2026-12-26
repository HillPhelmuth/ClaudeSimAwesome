// The road: a ribbon that follows the scan exactly, with rubber, kerbs, paint, patches, damp and standing water worked out per pixel.
import * as THREE from 'three'
import { LIGHT, LIT_PARS, LIT_VERT, SHADOW_OUT, lightUniforms } from './light.js'
import { dataTexture } from './assets.js'
import { GROUND } from './land.js'

export const LAYERS = ['asphalt', 'asphalt2', 'grass', 'scrub', 'dirt', 'gravel', 'concrete', 'rock'] // colour and normal+roughness, two layers each
const CHUNK = 64, ROWS = CHUNK + 1

// Everything the road surface is, at one point. Used by both the picture and the reflection rays so they always agree.
export const SURFACE_GLSL = /* glsl */ `
  uniform highp sampler2DArray tDetail; uniform sampler2D tRubber, tVerge, tWater, tKerb, tPhoto; uniform float uLen, uReach; uniform vec4 uTeal, uPhotoBox;
  varying vec3 vP, vN, vT; varying vec4 vS; // s, d, half width left, half width right
  vec3 dt(float l, vec2 u){ return texture(tDetail, vec3(u, l)).rgb; }
  ${GROUND}
  struct Surf { vec3 albedo, N; float rough, film, pool, edge, spec; };
  Surf surface(float dist){
    Surf o; float s = vS.x, d = vS.y, side = d > 0.0 ? 1.0 : -1.0, hw = d > 0.0 ? vS.z : vS.w, e = abs(d) - hw; vec2 q = vec2(d, s);
    float near = smoothstep(70.0, 6.0, dist), mid = smoothstep(260.0, 40.0, dist), v = s / uLen;
    // asphalt: two mixes laid in lanes, with patches and a seam down the middle of each pass of the paver
    float patchy = vnoise(q * vec2(0.13, 0.021) + 3.0), big = vnoise(q * vec2(0.4, 0.09)); vec3 c1 = dt(0.0, q * 0.31), n1 = dt(1.0, q * 0.31), c2 = dt(2.0, q.yx * 0.23 + 0.37), n2 = dt(3.0, q.yx * 0.23 + 0.37);
    float mixA = smoothstep(0.42, 0.6, patchy + (c1.g - 0.5) * 0.25); vec3 A = mix(c1 * c1, c2 * c2, mixA), Nm = mix(n1, n2, mixA); A = mix(vec3(lum(A)), A, 0.5); A = A / 0.12 * 0.075; A *= 0.82 + 0.36 * big;
    float seam = smoothstep(0.035, 0.0, abs(abs(d + 0.4) - 3.7) - 0.008) * near; A *= 1.0 - 0.35 * seam;
    vec2 gn = (Nm.xy * 2.0 - 1.0) * (0.55 * near + 0.12); float h = Nm.z, rough = mix(0.72, 0.92, h);
    // rubber laid by real cars, read from how dark the scanner saw each spot
    float rub = texture2D(tRubber, vec2(d / 16.0 + 0.5, v)).r * step(e, 0.3) * mix(1.0, 0.55, uTeal.x); vec4 live = texture2D(tWater, vec2(d / 28.0 + 0.5, v)); rub = clamp(smoothstep(0.32, 0.95, rub) * 0.85 + live.b, 0.0, 1.0);
    float streak = vnoise(vec2(d * 9.0, s * 0.06)) * 0.6 + vnoise(vec2(d * 23.0, s * 0.11)) * 0.4; float rb = rub * (0.55 + 0.6 * streak); A = mix(A, vec3(0.012, 0.012, 0.0125), clamp(rb * 0.8, 0.0, 0.92)); rough = mix(rough, 0.5, rb * 0.6); gn *= 1.0 - 0.5 * rb;
    // a painted white line at each edge, worn where tyres cross it
    float aa = clamp(fwidth(d), 0.004, 0.5), hy = uTeal.x, line = smoothstep(aa, -aa, abs(hy > 0.5 ? abs(d) - min(e < 9.0 ? abs(d) - e - 0.22 : 9.0, 3.6) : e + 0.12) - 0.055) * (0.55 + 0.45 * smoothstep(0.25, 0.6, vnoise(q * 3.0) + h * 0.3)) * (1.0 - rub * 0.7); A = mix(A, vec3(0.62, 0.61, 0.57), line); rough = mix(rough, 0.55, line);
    if (hy > 0.5) { float yl = smoothstep(aa, -aa, abs(abs(d - uTeal.y) - 0.115) - 0.05) * (0.6 + 0.4 * smoothstep(0.2, 0.6, vnoise(q * 3.0 + 5.0) + h * 0.3)); A = mix(A, vec3(0.52, 0.3, 0.025), yl); rough = mix(rough, 0.55, yl); } // double yellow down the middle
    // start line and grid boxes
    float ds = s - uTeal.w; if (hy > 0.5 && s > uTeal.w + 400.0) ds = s - uTeal.z; if (abs(ds) < 1.2 && e < -0.15) { vec2 cg = vec2(d, ds) * 2.0 * PI, cq = clamp(sin(cg) / max(fwidth(cg), vec2(1e-4)), -1.0, 1.0); float ch = 0.5 + 0.5 * cq.x * cq.y, on = smoothstep(0.5 + max(fwidth(ds), 0.01), 0.5, abs(ds)); A = mix(A, mix(vec3(0.02), vec3(0.6), ch), on * 0.85); }
    float gs = -ds - 6.0; if (hy < 0.5 && gs > 0.0 && gs < 64.0 && e < -0.4) { float k = floor(gs / 8.0), dl = mod(k, 2.0) < 0.5 ? 2.6 : -2.6, a = gs - k * 8.0; float bx = max(abs(d - dl) - 1.25, 0.0); float ws = max(fwidth(s), 0.004), wd = max(fwidth(d), 0.004), ln = (clamp((0.06 + ws * 0.5 - abs(a - 0.6)) / ws, 0.0, 1.0) * step(bx, 0.001) + clamp((0.06 + wd * 0.5 - abs(abs(d - dl) - 1.19)) / wd, 0.0, 1.0) * step(0.6, a) * step(a, 1.9)); A = mix(A, vec3(0.55), clamp(ln, 0.0, 1.0) * 0.8); }
    o.edge = 0.0; vec2 kb = vec2(0.0);
    if (e > 0.0) {
      // off the track: tarmac run-off, dirt or dry grass, as the scanner's brightness says
      float ver = texture2D(tVerge, vec2(d / 40.0 + 0.5, v)).r, br = vnoise(q * 0.7) * 0.5 + vnoise(q * 2.3) * 0.3; vec3 g1 = dt(8.0, q * 0.42), g2 = dt(4.0, q * 0.36 + 0.2), g3 = dt(10.0, q * 0.5);
      float w = max(ver + (br - 0.4) * 0.25 + (g1.g - 0.5) * 0.2, 0.36 * smoothstep(0.0, 0.12, e)), soil = smoothstep(0.2, 0.3, w), turf = smoothstep(0.62, 0.8, w + (g2.g - 0.45) * 0.4);
      Ground wld; vec3 D = mix(g1 * g1, g3 * g3 * vec3(1.05, 0.95, 0.8), smoothstep(0.35, 0.7, vnoise(q * 0.23 + 9.0))) * vec3(1.25, 1.1, 0.92), G = g2 * g2 * vec3(1.35, 1.15, 0.72) * (0.75 + 0.5 * big); vec2 dn = dt(9.0, q * 0.42).xy * 2.0 - 1.0, tn = dt(5.0, q * 0.36 + 0.2).xy * 2.0 - 1.0;
      if (hy > 0.5) { vec3 ph = texture2D(tPhoto, (vP.xz - uPhotoBox.xy) * uPhotoBox.zw).rgb; ph *= ph; vec3 tg = ph / 0.13; D *= mix(vec3(1.0), clamp(tg, 0.25, 2.2), 0.75); G = mix(G, g2 * g2 / 0.15 * ph, 0.9); wld = ground(ph, vP, normalize(vN), dist, 1.0, 1.0); }
      vec3 V = mix(A * mix(1.0, 1.5, 0.6), mix(D, G, turf), soil); vec2 vn = mix(gn, mix(dn, tn, turf) * (0.8 * near + 0.25), soil); float k = smoothstep(0.0, 0.06, e); if (hy > 0.5) { float gv = smoothstep(1.7, 0.3, e + (br - 0.4) * 1.6 + (g1.g - 0.5)); V = mix(wld.al, D * 0.42, gv * 0.8); vn = mix(wld.gn * (0.7 * near + 0.2), dn * (0.8 * near + 0.25), gv); soil = 1.0; }
      float join = hy > 0.5 ? 0.0 : smoothstep(uReach - 6.5, uReach - 3.0, abs(d) + (br - 0.4) * 3.0); if (join > 0.0) { vec3 ph = texture2D(tPhoto, (vP.xz - uPhotoBox.xy) * uPhotoBox.zw).rgb; wld = ground(ph * ph, vP, normalize(vN), dist, 1.0, 0.0); V = mix(V, wld.al, join); vn = mix(vn, wld.gn * (0.7 * near + 0.2), join); soil = mix(soil, 1.0, join); } // turns into the land before the two meet
      vec2 ku = texture2D(tKerb, vec2(d > 0.0 ? 0.25 : 0.75, v)).rg; float kerb = smoothstep(0.4, 0.6, ku.r) * smoothstep(1.17 + aa, 1.15 - aa, e);
      A = mix(A, V, k); gn = mix(gn, vn, k); rough = mix(rough, mix(0.9, 0.97, soil), k); h = mix(h, g1.g, k * soil); o.edge = k * soil;
      if (kerb > 0.0) { // kerbs: red and white blocks, chipped and rubbered in
        float bl = step(0.5, fract(s / 3.0)); vec3 P = mix(vec3(0.62, 0.6, 0.55), vec3(0.42, 0.028, 0.02), bl); float worn = smoothstep(0.42, 0.75, vnoise(q * vec2(6.0, 2.0)) * 0.6 + c1.g * 0.55 + rub * 0.25); P = mix(P, vec3(0.16, 0.155, 0.145), worn * 0.7); P *= 0.7 + 0.5 * big; P = mix(P, vec3(0.03), 0.55 * smoothstep(0.35, 0.8, vnoise(vec2(d * 8.0, s * 0.4))) * smoothstep(1.2, 0.0, e));
        A = mix(A, P, kerb); rough = mix(rough, 0.6, kerb); gn *= 1.0 - 0.6 * kerb; kb = vec2(0.0, -cos(s * 12.566) * 0.09 * smoothstep(0.1, 0.5, e)) * kerb * near; o.edge *= 1.0 - kerb; }
    }
    // water: fills the texture first, then the hollows, then stands as a mirror
    float mm = live.r * 12.0 + uRain * 0.12, wet = clamp(live.g, 0.0, 1.0), soak = 1.0 - 0.45 * o.edge; float lift = (h - 0.5) * 1.6 + (vnoise(q * vec2(1.1, 0.35)) - 0.5) * 1.3 + (vnoise(q * vec2(4.3, 2.0)) - 0.5) * 0.4; o.pool = smoothstep(0.0, 0.9, mm - 0.9 - lift) * (1.0 - 0.6 * o.edge); o.film = clamp(max(wet * 0.82, o.pool), 0.0, 1.0);
    A *= mix(1.0, mix(0.42, 0.55, o.edge), wet * soak); A = mix(A, A * vec3(0.72, 0.76, 0.8), o.pool * 0.5);
    rough = mix(rough, mix(0.34, 0.24, h) + 0.25 * o.edge, wet); rough = mix(rough, 0.03, o.pool); gn *= mix(1.0, 0.5, wet); gn = mix(gn, vec2(0.0), o.pool);
    // rain rings and wind ripples on what stands
    if (o.pool > 0.01 && dist < 60.0) {
      vec2 rp = vec2(0.0), wv = vP.xz * 2.3 + uTime * vec2(0.7, 0.5); rp += (vec2(vnoise(wv + 0.15), vnoise(wv + 7.0)) - vec2(vnoise(wv), vnoise(wv + 7.15))) * 0.05;
      if (uRain > 0.02) for (int i = 0; i < 3; i++) { vec2 g = vP.xz * (3.1 + float(i) * 1.7) + float(i) * 5.3, id = floor(g); vec3 r = hash3(id + float(i) * 17.0); float t = fract(uTime * (1.3 + r.z * 0.6) + r.x); if (r.y > uRain * 1.1) continue; vec2 f = fract(g) - 0.3 - 0.4 * r.xy; float l = length(f), R = t * 0.45, wv2 = sin((l - R) * 46.0) * smoothstep(0.09, 0.0, abs(l - R)) * (1.0 - t); rp += f / max(l, 0.02) * wv2 * 0.32; }
      gn += rp * o.pool * smoothstep(60.0, 15.0, dist);
    }
    o.spec = mix(0.6, 1.0, wet); vec3 N = normalize(vN), T = normalize(vT - N * dot(vT, N)), B = cross(N, T); gn += kb.yx * vec2(0.0, 1.0); // T runs forward, B to the left
    o.N = normalize(N + (B * gn.x + T * gn.y) * mix(1.0, 0.7, wet)); o.albedo = A; o.rough = clamp(rough, 0.02, 1.0); return o; }`

// The same water and bumps without the colours, for launching rays.
export const WATER_GLSL = /* glsl */ `
  uniform highp sampler2DArray tDetail; uniform sampler2D tWater; uniform float uLen; varying vec3 vP, vN, vT; varying vec4 vS;
  struct Surf { vec3 N; float rough, film, pool; };
  Surf surface(float dist){
    Surf o; float s = vS.x, d = vS.y, e = abs(d) - (d > 0.0 ? vS.z : vS.w); vec2 q = vec2(d, s); vec4 live = texture2D(tWater, vec2(d / 28.0 + 0.5, s / uLen)); float wet = live.g, near = smoothstep(70.0, 6.0, dist), off = smoothstep(0.0, 0.3, e);
    vec3 n = texture(tDetail, vec3(q * 0.31, 1.0), 3.0).rgb; vec2 gn = (n.xy * 2.0 - 1.0) * (0.5 * near + 0.12); float mm = live.r * 12.0 + uRain * 0.12, lift = (n.z - 0.5) * 1.6 + (vnoise(q * vec2(1.1, 0.35)) - 0.5) * 1.3 + (vnoise(q * vec2(4.3, 2.0)) - 0.5) * 0.4;
    o.pool = smoothstep(0.0, 0.9, mm - 0.9 - lift) * (1.0 - 0.6 * off); o.film = clamp(max(wet * 0.82, o.pool), 0.0, 1.0); o.rough = clamp(mix(mix(0.72, 0.92, n.z), mix(0.34, 0.24, n.z) + 0.25 * off, wet), 0.02, 1.0); o.rough = mix(o.rough, 0.03, o.pool); gn *= mix(1.0, 0.5, wet) * (1.0 - o.pool);
    vec3 N = normalize(vN), T = normalize(vT - N * dot(vT, N)), B = cross(N, T); o.N = normalize(N + (B * gn.x + T * gn.y) * mix(1.0, 0.7, wet)); return o; }`

const VERT = /* glsl */ `${LIT_VERT}
  attribute vec3 tangent3; attribute vec4 sd; varying vec3 vP, vN, vT; varying vec4 vS; varying float vZ;
  void main(){ vec3 w = position, n = normal; vP = w; vN = n; vT = tangent3; vS = sd; vec4 mv = viewMatrix * vec4(w, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv; ${SHADOW_OUT} }`

export class Road {
  constructor(track, shared, detail, photo) {
    this.track = track; this.object = new THREE.Group(); this.chunks = []
    const T = track, n = T.n, data = (a, w) => dataTexture(new Uint8Array(a), w, n, THREE.RedFormat, THREE.UnsignedByteType, { mips: true, aniso: 8, wrapT: T.loop ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping })
    const kerb = new Uint8Array(n * 2); for (let i = 0; i < n * 2; i++) kerb[i] = T.a.kerbs[i] * 255
    const kt = dataTexture(kerb, 2, n, THREE.RedFormat, THREE.UnsignedByteType, { wrapT: THREE.RepeatWrapping }); kt.unpackAlignment = 1; kt.magFilter = kt.minFilter = THREE.LinearFilter
    const rub = data(T.a.rubber, T.rubberCols), ver = data(T.a.verge, T.vergeCols)
    // r: water depth / 12 mm, g: how wet the surface is, b: fresh rubber, a: spare. The simulation repaints it as the weather changes.
    this.cols = 56; this.water = new Uint8Array(this.cols * n * 4)
    this.waterTex = dataTexture(this.water, this.cols, n, THREE.RGBAFormat, THREE.UnsignedByteType, { wrapT: T.loop ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping })
    this.u = { tDetail: { value: detail }, tRubber: { value: rub }, tVerge: { value: ver }, tWater: { value: this.waterTex }, tKerb: { value: kt }, uLen: { value: n }, uReach: { value: T.roadReach }, uTeal: { value: T.loop ? new THREE.Vector4(0, 0, 0, T.start) : new THREE.Vector4(1, 0, T.finish, 40) }, tPhoto: { value: photo }, uPhotoBox: { value: new THREE.Vector4(T.photo.x0, T.photo.z0, 1 / T.photo.w, 1 / T.photo.h) }, tRefl: { value: null }, uReflPx: { value: new THREE.Vector4() } }
    this.uniforms = { ...lightUniforms(shared), ...this.u }
    this.mat = new THREE.ShaderMaterial({ uniforms: this.uniforms, lights: true, vertexShader: VERT, fragmentShader: `${LIT_PARS} ${LIGHT} ${SURFACE_GLSL} ${REFL_READ} varying float vZ;
      void main(){
        float dist = vZ; Surf o = surface(dist); vec3 V = normalize(uCamPos - vP), N = o.N, L = uSunDir, H = normalize(L + V); float ndv = max(dot(N, V), 0.02), ndl = max(dot(N, L), 0.0), vis = sunVis(vP), ao = carShade(vP + vec3(0.0, 0.02, 0.0));
        vec3 sp, lamp = lampLight(vP, N, V, max(o.rough * o.rough, 0.02), sp); sp /= 1.0 + max(sp.r, max(sp.g, sp.b)) * uKey * 1.1; /* dazzling, but not a white sheet */ float a = max(o.rough * o.rough, 0.012); vec3 c = o.albedo * (uSunCol * ndl * vis * 0.3183 + skyLight(N) * ao + lamp) + sp * (0.35 + o.film);
        float F0 = 0.022; c += uSunCol * vis * ndl * min(ggx(max(dot(N, H), 0.0), ndv, ndl, a), 400.0) * fresnel(max(dot(V, H), 0.0), F0) * o.spec;
        float fr = fresnel(ndv, F0) * (1.0 - o.rough * 0.75) * o.spec; vec4 rf = vec4(0.0); vec3 R = reflect(-V, N); R.y = abs(R.y);
        if (uProbing < 0.5 && o.film > 0.02 && readRefl(1.0, rf)) c += rf.rgb * fr * mix(ao, 1.0, 0.65); else c += probe(R, o.rough) * fr * ao;
        gl_FragColor = vec4(outc(c), 1.0); }` })
    this.build()
  }
  build() {
    const T = this.track, R = T.roadReach, cols = []
    for (let d = -R; d <= R + 1e-6; d += Math.abs(d + 0.25) < 9 ? 0.5 : 1) cols.push(d)
    const C = (this.dcols = cols).length, idx = []
    for (let j = 0; j < CHUNK; j++) for (let i = 0; i < C - 1; i++) { const a = i + j * C, b = a + 1, c = a + C, d = c + 1; if ((i + j) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b) }
    const index = new THREE.BufferAttribute(new Uint16Array(idx), 1), p = [0, 0, 0], f = {}
    for (let s0 = 0; s0 < T.n - (T.loop ? 0 : 1); s0 += CHUNK) {
      const pos = new Float32Array(ROWS * C * 3), nor = new Float32Array(ROWS * C * 3), tan = new Float32Array(ROWS * C * 3), sd = new Float32Array(ROWS * C * 4)
      for (let j = 0; j < ROWS; j++) {
        // the last chunk is trimmed so its end meets the first one
        const s = Math.min(s0 + j, T.loop ? T.n : T.n - 1.002), w = T.wrap(s), hl = T.half(w, 1), hr = T.half(w, -1); T.frame(w, f)
        for (let i = 0; i < C; i++) {
          const k = i + j * C, far = T.deck[Math.floor(w)] ? T.half(w, cols[i]) + 0.4 : R, d = Math.max(-far, Math.min(far, cols[i])), e = 0.4, a = T.point(w, d, p)
          pos.set(a, k * 3); sd.set([s, d, hl, hr], k * 4)
          const dl = Math.max(-R, d - e), dr = Math.min(R - 0.001, d + e), gd = (T.roadHeight(w, dr) - T.roadHeight(w, dl)) / (dr - dl), gs = (T.roadHeight(T.wrap(w + 0.8), d) - T.roadHeight(T.wrap(w - 0.8), d)) / 1.6
          const gx = f.tx * gs + f.nx * gd, gz = f.tz * gs + f.nz * gd, l = 1 / Math.hypot(gx, 1, gz); nor.set([-gx * l, l, -gz * l], k * 3)
          const tl = 1 / Math.hypot(1, gs); tan.set([f.tx * tl, gs * tl, f.tz * tl], k * 3)
        }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('tangent3', new THREE.BufferAttribute(tan, 3)); g.setAttribute('sd', new THREE.BufferAttribute(sd, 4)); g.setIndex(index); g.computeBoundingSphere()
      const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; m.renderOrder = 10; m.layers.enable(1); this.object.add(m); this.chunks.push(m)
    }
  }
}

// Reading the half-size reflection picture: four neighbours, ignoring any that belong to something else.
export const REFL_READ = /* glsl */ `
  uniform sampler2D tRefl; uniform vec4 uReflPx;
  bool readRefl(float id, out vec4 o){
    vec2 u = gl_FragCoord.xy * uReflPx.zw * uReflPx.xy - 0.5, f = fract(u); ivec2 i = ivec2(floor(u)), m = ivec2(uReflPx.xy) - 1; o = vec4(0.0); float w = 0.0;
    for (int k = 0; k < 4; k++) { ivec2 c = ivec2(k & 1, k >> 1); vec4 t = texelFetch(tRefl, clamp(i + c, ivec2(0), m), 0); float q = (c.x == 1 ? f.x : 1.0 - f.x) * (c.y == 1 ? f.y : 1.0 - f.y) + 0.001; if (floor(t.a) != id) continue; o += t * q; w += q; }
    if (w < 0.0005) return false; o /= w; o.rgb = unpack(o.rgb); return true; }
  // the player's car: each texel remembers which way its panel faced, and only matching neighbours are used
  float facing(vec3 n){ return 0.5 + 0.48 * dot(n, vec3(0.62, 0.55, 0.559)); }
  float readCar(vec3 n, out vec3 o){
    vec2 u = gl_FragCoord.xy * uReflPx.zw * uReflPx.xy - 0.5, f = fract(u); ivec2 i = ivec2(floor(u)), m = ivec2(uReflPx.xy) - 1; o = vec3(0.0); float w = 0.0, all = 0.0, me = facing(n);
    for (int k = 0; k < 4; k++) { ivec2 c = ivec2(k & 1, k >> 1); vec4 t = texelFetch(tRefl, clamp(i + c, ivec2(0), m), 0); float q = (c.x == 1 ? f.x : 1.0 - f.x) * (c.y == 1 ? f.y : 1.0 - f.y) + 0.02; all += q; if (t.a < 1.99) continue; q *= smoothstep(0.05, 0.015, abs(t.a - 2.0 - me)); o += t.rgb * q; w += q; }
    if (w < 0.01) return 0.0; o = unpack(o / w); return smoothstep(0.1, 0.5, w / all); }`
