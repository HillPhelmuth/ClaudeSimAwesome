// The Pacific: a flat sheet out to the horizon whose swell, chop, surf and glitter are worked out per pixel.
import * as THREE from 'three'
import { LIGHT, LIT_PARS, LIT_VERT, SHADOW_OUT, lightUniforms } from './light.js'
import { dataTexture } from './assets.js'

const CELL = 8
export class Ocean {
  constructor(track, shared) {
    const T = track, m = T.land, w = Math.floor((m.w * m.res) / CELL), h = Math.floor((m.h * m.res) / CELL), D = new Float32Array(w * h), big = 1e5
    // distance to the nearest shore in metres, by two sweeps over a coarse map
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) D[i + j * w] = T.landHeight(m.x0 + (i + 0.5) * CELL, m.z0 + (j + 0.5) * CELL) > T.sea ? 0 : big
    const at = (i, j) => (i < 0 || j < 0 || i >= w || j >= h ? big : D[i + j * w]), a = CELL, b = CELL * 1.414
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) D[i + j * w] = Math.min(D[i + j * w], at(i - 1, j) + a, at(i, j - 1) + a, at(i - 1, j - 1) + b, at(i + 1, j - 1) + b)
    for (let j = h - 1; j >= 0; j--) for (let i = w - 1; i >= 0; i--) D[i + j * w] = Math.min(D[i + j * w], at(i + 1, j) + a, at(i, j + 1) + a, at(i + 1, j + 1) + b, at(i - 1, j + 1) + b)
    const px = new Uint8Array(w * h); for (let i = 0; i < px.length; i++) px[i] = Math.min(255, Math.sqrt(D[i]) * 12) // finer steps close in
    const tex = (this.tex = dataTexture(px, w, h, THREE.RedFormat, THREE.UnsignedByteType)); tex.unpackAlignment = 1
    // rings that widen with distance, always centred on the eye
    const RINGS = 72, SIDES = 72, pos = [], idx = []; for (let r = 0; r <= RINGS; r++) for (let s = 0; s < SIDES; s++) { const R = r ? 6 * 1.123 ** r : 0, k = (s / SIDES) * Math.PI * 2; pos.push(Math.cos(k) * R, 0, Math.sin(k) * R) }
    for (let r = 0; r < RINGS; r++) for (let s = 0; s < SIDES; s++) { const p = r * SIDES + s, q = r * SIDES + ((s + 1) % SIDES), u = p + SIDES, v = q + SIDES; idx.push(p, q, u, q, v, u) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx)
    this.mat = new THREE.ShaderMaterial({ uniforms: { ...lightUniforms(shared), tShore: { value: tex }, uBox: { value: new THREE.Vector4(m.x0, m.z0, 1 / (w * CELL), 1 / (h * CELL)) }, uSea: { value: T.sea }, uWindV: shared.uWind }, lights: true,
      vertexShader: `${LIT_VERT} uniform vec3 uCamPos; uniform float uSea; varying vec3 vP; varying float vZ; void main(){ vec3 w = vec3(position.x + uCamPos.x, uSea, position.z + uCamPos.z), n = vec3(0.0, 1.0, 0.0); vP = w; vec4 mv = viewMatrix * vec4(w, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv; ${SHADOW_OUT} }`,
      fragmentShader: `${LIT_PARS} ${LIGHT} uniform sampler2D tShore, tSky; uniform vec4 uBox; uniform vec3 uWindV; varying vec3 vP; varying float vZ;
        // slope of one moving wave train, faded out before it gets finer than a pixel
        vec2 train(vec2 p, vec2 d, float len, float h, float sp, float px){ float k = 6.2832 / len, f = smoothstep(0.55, 0.12, px / len), a = dot(p, d) * k - uTime * sp * k; return d * (cos(a) + 0.35 * cos(2.0 * a)) * h * k * f; }
        vec2 chop(vec2 p){ float e = 0.35, n = vnoise(p); return vec2(vnoise(p + vec2(e, 0.0)) - n, vnoise(p + vec2(0.0, e)) - n) / e; }
        void main(){
          vec2 p = vP.xz, u = (p - uBox.xy) * uBox.zw; float dist = length(uCamPos - vP), graze = max(abs(uCamPos.y - vP.y) / dist, 0.004), px = dist * 0.0011 / sqrt(graze); vec3 V = (uCamPos - vP) / dist;
          bool near = all(lessThan(abs(u - 0.5), vec2(0.498))); float q = near ? texture2D(tShore, u).r * 21.25 : 21.25, shore = q * q, rough0 = 0.75 + 0.9 * uRain + 0.25 * smoothstep(4.0, 14.0, length(uWindV)), warp = vnoise(p * 0.006) * 5.0 + vnoise(p * 0.021) * 1.6, calm = smoothstep(4.0, 60.0, shore);
          vec2 bent = p + vec2(warp, -warp) * 2.0, s = vec2(0.0); s += train(bent, vec2(0.94, 0.34), 118.0, 0.62, 11.0, px); s += train(bent, vec2(0.8, 0.6), 71.0, 0.34, 9.0, px); s += train(bent, vec2(0.99, -0.1), 37.0, 0.17, 7.0, px); s += train(bent, vec2(0.62, 0.78), 19.0, 0.08, 5.2, px); s += train(p + warp, vec2(0.9, -0.43), 9.7, 0.045, 3.8, px); s *= calm * rough0;
          vec2 t = vec2(uTime * 0.9, uTime * 0.5); s += (chop(p * 0.42 - t) * 0.14 * smoothstep(3.0, 0.8, px) + chop(p * 1.3 - t * 1.7 + 4.0) * 0.12 * smoothstep(1.0, 0.25, px) + chop(p * 4.1 - t * 2.6) * 0.09 * smoothstep(0.35, 0.08, px)) * rough0;
          vec3 N = normalize(vec3(-s.x, 1.0, -s.y)); float lost = smoothstep(0.1, 14.0, px), rough = mix(0.1, 0.34, lost) * mix(1.0, 1.3, uRain); // detail too small to draw comes back as roughness
          float ndv = max(dot(N, V), 0.02), F = 0.02 + 0.98 * pow(1.0 - ndv, 5.0) / (1.0 + 9.0 * rough * (1.0 - graze)); vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.02 + rough * 0.12; R = normalize(R); vec3 sky = texture2D(tSky, skyUv(R)).rgb; if (uProbing < 0.5) { vec3 c2 = probe(R, 0.35 + rough); sky = mix(sky, c2, 0.45); }
          float vis = sunVis(vP + vec3(0.0, 0.5, 0.0)), sun = max(uSunDir.y, 0.0); vec3 light = uSunCol * vis * sun * 0.3183 + uAmb;
          // deep blue offshore, green-blue over sand and broken water in the coves
          float shoal = exp(-shore / 34.0), mud = vnoise(p * 0.012) * 0.6 + vnoise(p * 0.045) * 0.4; vec3 body = mix(vec3(0.006, 0.024, 0.036), vec3(0.035, 0.125, 0.125), shoal * (0.65 + 0.6 * mud)); body *= mix(1.0, 0.72, smoothstep(0.5, 0.75, mud) * (1.0 - shoal)); vec3 c = body * light * 1.25 + uSunCol * vis * vec3(0.004, 0.016, 0.015) * pow(max(dot(-V, uSunDir), 0.0), 2.0) * max(0.0, s.x + s.y + 0.2);
          c = mix(c, sky, F); vec3 H = normalize(uSunDir + V); float a = max(rough * rough, 0.01), ndl = max(dot(N, uSunDir), 0.0); c += uSunCol * vis * ndl * min(ggx(max(dot(N, H), 0.0), ndv, ndl, a), 260.0) * fresnel(max(dot(V, H), 0.0), 0.02);
          // surf: lines of white that march in, break up and leave lace behind; a few whitecaps outside
          float lace = vnoise(p * 0.55 + vec2(uTime * 0.12, 0.0)) * 0.55 + vnoise(p * 1.7 - uTime * 0.1) * 0.3 + vnoise(p * 5.0) * 0.15, ph = shore / 23.0 + uTime * 0.115 + vnoise(p * 0.017) * 1.7, w = fract(ph), set = smoothstep(0.25, 0.75, vnoise(vec2(floor(ph) * 7.3, 0.0) + p * 0.011)); float crest = smoothstep(0.0, 0.1, w) * smoothstep(0.62, 0.1, w) * smoothstep(105.0, 26.0, shore) * mix(0.35, 1.0, set), wash = smoothstep(17.0, 2.0, shore + 7.0 * sin(uTime * 0.72 + p.x * 0.03 + p.y * 0.021)) * 0.85;
          float white = smoothstep(0.62, 0.36, lace + 0.42 - 0.62 * max(crest, wash)) * step(0.02, max(crest, wash)); float cap = smoothstep(0.86, 0.95, vnoise(p * 0.11 + vec2(-uTime * 0.35, 0.0)) * 0.7 + lace * 0.42) * smoothstep(5.0, 13.0, length(uWindV)) * (1.0 - lost); white = clamp(max(white * mix(1.0, 0.75, lost), cap * 0.7), 0.0, 1.0);
          c = mix(c, vec3(0.78, 0.82, 0.82) * (light + uSunCol * vis * 0.03), white * 0.92); vec3 sp; c += white * 0.6 * lampLight(vP, N, V, 0.6, sp); gl_FragColor = vec4(outc(c), 1.0); }` })
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.renderOrder = 45; this.mesh.layers.enable(1)
  }
}
