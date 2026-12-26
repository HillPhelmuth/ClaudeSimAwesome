// Air and sun. One scattering model paints the sky, colours the sun, lights the snow and tints the distance,
// so dawn, noon, alpenglow and storm all come from where the sun is and what the weather is doing.
import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { clamp, lerp, smooth } from '../sim/noise.js'
import { sunAt } from '../world/sun.js'

const BR = [5.8e-6, 13.5e-6, 33.1e-6], BM = 4e-6, OZ = [0.65e-6, 1.88e-6, 0.085e-6], RE = 6360e3, RA = 6420e3
// sunlight left after crossing the air towards a point `alt` metres up
export function transmittance(sy, alt = 1500, haze = 1) {
  const r = RE + alt, b = r * sy, c = b * b - r * r + RA * RA, L = -b + Math.sqrt(Math.max(0, c)), under = sy < 0 && r * Math.sqrt(1 - sy * sy) < RE - 1200; if (under) return [0, 0, 0]
  let dr = 0, dm = 0, dz = 0; const n = 24, st = L / n; for (let i = 0; i < n; i++) { const t = (i + 0.5) * st, h = Math.max(0, Math.sqrt(r * r + t * t + 2 * r * t * sy) - RE); dr += Math.exp(-h / 8000) * st; dm += Math.exp(-h / 1200) * st; dz += Math.max(0, 1 - Math.abs(h - 25000) / 15000) * st }
  return BR.map((b2, i) => Math.exp(-(b2 * dr + BM * haze * 1.1 * dm + OZ[i] * dz)))
}
const COMMON = `
  const vec3 BR = vec3(5.8e-6, 13.5e-6, 33.1e-6); const vec3 OZ = vec3(0.65e-6, 1.88e-6, 0.085e-6); const float BM = 4e-6, RE = 6360e3, RA = 6420e3;
  uniform vec3 uSun, uMoon; uniform float uHaze, uCloud, uNight;
  vec2 dens(float h){ return vec2(exp(-h / 8000.0), exp(-h / 1200.0)); }
  vec3 tau(vec3 p, vec3 d){ float b = dot(p, d), c = dot(p, p) - RA * RA, L = -b + sqrt(max(0.0, b * b - c)), st = L / 5.0; vec3 s = vec3(0.0); for (int i = 0; i < 5; i++) { float h = max(0.0, length(p + d * (float(i) + 0.5) * st) - RE); s += vec3(dens(h), max(0.0, 1.0 - abs(h - 25e3) / 15e3)) * st; } return BR * s.x + BM * uHaze * 1.1 * s.y + OZ * s.z; }
  vec3 scatter(vec3 d, vec3 sun, float pw){
    vec3 o = vec3(0.0, RE + 1500.0, 0.0); d.y = max(d.y, 0.002 + 0.02 * exp(min(0.0, d.y) * 20.0)); d = normalize(d);
    float b = dot(o, d), L = -b + sqrt(max(0.0, b * b - dot(o, o) + RA * RA)), mu = dot(d, sun), g = 0.78; vec3 R = vec3(0.0), M = vec3(0.0), T = vec3(0.0), MS = vec3(0.0);
    float prev = 0.0; for (int i = 0; i < 14; i++) { float t = L * pow((float(i) + 1.0) / 14.0, 2.0), st = t - prev, tm = (t + prev) * 0.5; prev = t; vec3 p = o + d * tm; float h = max(0.0, length(p) - RE); vec2 e = dens(h) * st; T += BR * e.x + BM * uHaze * 1.1 * e.y;
      vec3 up = p / length(p); float shade = smoothstep(-0.12, 0.02, dot(up, sun)); vec3 at = exp(-(T + tau(p, sun))) * shade; R += at * e.x; M += at * e.y; MS += exp(-T) * (BR * e.x + BM * uHaze * e.y) * smoothstep(-0.2, 0.35, dot(up, sun)); }
    float pr = 0.0597 * (1.0 + mu * mu), pm = 0.1194 * ((1.0 - g * g) * (1.0 + mu * mu)) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
    return pw * (R * BR * pr + M * BM * uHaze * pm + MS * vec3(0.012, 0.017, 0.024)); }
`
const V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
export const SKY_LOOKUP = `
  vec2 skyUv(vec3 d){ float e = asin(clamp(d.y, -1.0, 1.0)) / 1.5707963; return vec2(atan(d.x, d.z) / 6.2831853 + 0.5, 0.5 + 0.5 * sign(e) * sqrt(abs(e))); }`
const NOISE = `
  float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + 1.0), f.x), f.y); }
  float fb(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= 0.5; } return s; }`

export class Sky {
  constructor(renderer) {
    this.r = renderer; this.sun = new THREE.Vector3(0, 1, 0); this.moon = new THREE.Vector3(0.3, 0.6, -0.7).normalize(); this.light = new THREE.Vector3(); this.sunColor = new THREE.Color(); this.fsq = new FullScreenQuad(); this.key = ''
    this.lut = new THREE.WebGLRenderTarget(256, 128, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
    this.u = { uSun: { value: this.sun }, uMoon: { value: this.moon }, uHaze: { value: 1 }, uCloud: { value: 0 }, uNight: { value: 0 } }
    this.mLut = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: V, depthTest: false, depthWrite: false, fragmentShader: `varying vec2 vUv; ${COMMON}
      void main(){ float a = (vUv.x - 0.5) * 6.2831853, v = vUv.y * 2.0 - 1.0, e = sign(v) * v * v * 1.5707963; vec3 d = vec3(sin(a) * cos(e), sin(e), cos(a) * cos(e));
        vec3 c = scatter(d, uSun, 22.0) + scatter(d, uMoon, 0.05) * uNight + vec3(0.0009, 0.0013, 0.0026) * uNight;
        float lum = dot(c, vec3(0.3, 0.55, 0.15)); vec3 grey = vec3(0.92, 0.97, 1.06) * (lum * 0.55 + 0.16 * smoothstep(-0.12, 0.35, uSun.y)); c = mix(c, grey, uCloud * 0.94);
        if (d.y < 0.0) c *= mix(1.0, 0.72, smoothstep(0.0, -0.4, d.y)); gl_FragColor = vec4(max(c, 0.0), 1.0); }` })
    this.time = { value: 0 }
    const crt = () => new THREE.WebGLRenderTarget(2048, 512, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.cloud = crt(); this.cloudBack = crt(); this.strip = 0; this.cu = { value: this.cloud.texture }
    this.mCloud = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...this.u, tSky: { value: this.lut.texture }, uSunCol: { value: this.sunColor }, uTime: { value: 0 }, uCover: { value: 0.35 } }, vertexShader: V, fragmentShader: `varying vec2 vUv; uniform sampler2D tSky; uniform vec3 uSun, uSunCol; uniform float uTime, uCover, uCloud; ${SKY_LOOKUP} ${NOISE}
        void main(){ float az = (vUv.x - 0.5) * 6.2831853, e = vUv.y * vUv.y * 1.5707963; vec3 d = vec3(sin(az) * cos(e), sin(e), cos(az) * cos(e)); float mu = max(dot(d, uSun), 0.0); vec4 o = vec4(0.0);
          // two decks of cloud, lit through from the sun side; rgb is premultiplied
          vec2 w = vec2(uTime * 0.0035, uTime * 0.0012), p = d.xz / (d.y + 0.09) * 0.9 + w; float hi = fb(p * vec2(0.7, 2.2) + 3.0 * vn(p * 0.4)) - 0.52; hi = smoothstep(0.0, 0.35, hi + uCover * 0.16) * 0.5;
          vec2 k = d.xz / (d.y + 0.14) * 1.5 + w * 2.6; k += 0.35 * vec2(vn(k * 1.7), vn(k * 1.7 + 5.2)); float n = fb(k), n2 = fb(k + uSun.xz * 0.14 / (abs(uSun.y) + 0.25)), cv = mix(0.66, 0.2, max(uCover, uCloud)), a = smoothstep(cv, cv + 0.17, n), thick = smoothstep(cv, cv + 0.5, n);
          float lit = clamp(0.62 + (n - n2) * 3.8, 0.1, 1.3); vec3 amb = texture2D(tSky, vec2(0.25, 0.92)).rgb; float edge = pow(mu, 8.0); vec3 cc = amb * 1.3 + uSunCol * (0.36 * lit * (1.0 - 0.55 * thick) + edge * (1.0 - thick) * 0.7);
          float f = smoothstep(0.01, 0.15, d.y); hi *= f * (1.0 - uCloud); o = vec4((amb * 1.1 + uSunCol * (0.26 + 0.5 * edge)) * hi, hi); a *= f * 0.97; cc = mix(cc, texture2D(tSky, skyUv(d)).rgb * mix(0.88, 1.08, n), uCloud * 0.8); o = o * (1.0 - a) + vec4(cc * a, a); gl_FragColor = o; }` })
    this.mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, toneMapped: false, uniforms: { ...this.u, tSky: { value: this.lut.texture }, tCloud: this.cu, uSunCol: { value: this.sunColor }, uTime: this.time },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww;\n#ifdef USE_REVERSED_DEPTH_BUFFER\n gl_Position.z = 0.0;\n#endif\n }',
      fragmentShader: `varying vec3 vD; uniform sampler2D tSky, tCloud; uniform vec3 uSun, uMoon, uSunCol; uniform float uTime, uCloud, uNight; ${SKY_LOOKUP} float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        void main(){ vec3 d = normalize(vD), c = texture2D(tSky, skyUv(d)).rgb; float mu = dot(d, uSun);
          if (uNight > 0.01 && d.y > 0.0) { vec3 q = floor(d * 120.0); float s = h21(q.xy + q.z * 17.0), r = h21(q.zy + q.x * 31.0); if (s > 0.972) { vec3 sd = normalize(q + 0.25 + 0.5 * vec3(r, fract(r * 57.0), fract(r * 91.0))); float px = max(0.0005, 0.62 * length(fwidth(d))), a = distance(d, sd) / px, b = pow(fract(s * 713.0), 7.0) * 1.5 + 0.13, tw = 0.75 + 0.25 * sin(uTime * (2.0 + 3.0 * r) + r * 90.0); c += mix(vec3(1.0, 0.88, 0.74), vec3(0.8, 0.9, 1.15), fract(r * 23.0)) * b * exp(-a * a) * uNight * tw * smoothstep(0.0, 0.3, d.y) * (1.0 - uCloud); } float md = dot(d, uMoon); c += vec3(0.8, 0.85, 0.95) * (smoothstep(0.99985, 0.99992, md) * 1.6 + 0.012 * pow(max(md, 0.0), 300.0)) * uNight * (1.0 - uCloud); }
          c += uSunCol * (smoothstep(0.99988, 0.99996, mu) * 60.0 + pow(max(mu, 0.0), 900.0) * 0.5) * (1.0 - uCloud);
          if (d.y > 0.0) { vec4 k = textureLod(tCloud, vec2(atan(d.x, d.z) / 6.2831853 + 0.5, sqrt(asin(min(d.y, 1.0)) / 1.5707963)), 0.0); c = c * (1.0 - k.a) + k.rgb; } gl_FragColor = vec4(c, 1.0); }` })
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 900
    this.pmrem = new THREE.PMREMGenerator(renderer); this.envScene = new THREE.Scene(); this.envScene.add(new THREE.Mesh(this.mesh.geometry, this.mat)); this.ground = new THREE.Mesh(new THREE.SphereGeometry(0.9, 24, 12, 0, 6.3, Math.PI * 0.51, Math.PI * 0.49), new THREE.MeshBasicMaterial({ side: THREE.BackSide, depthTest: false, transparent: true, opacity: 0.96 })); this.ground.renderOrder = 1000; this.envScene.add(this.ground)
  }
  // hour 0..24 at 46.5 degrees north in late winter; storm 0..1
  set(hour, storm = 0, day = 66) {
    this.sun.set(...sunAt(hour, day))
    const haze = lerp(0.8, 2.4, storm), T = transmittance(this.sun.y, 1900, haze), day2 = smooth(-0.045, 0.02, this.sun.y), night = smooth(-0.02, -0.16, this.sun.y); this.night = night
    // below the horizon the moon takes over as the shadow-casting light
    if (day2 > 0.001) { this.light.copy(this.sun); if (this.light.y < 0.015) { this.light.y = 0.015; this.light.normalize() } this.sunColor.setRGB(...T.map((v) => v * 5.6 * day2 * (1 - 0.97 * smooth(0.25, 0.8, storm)))) } else { this.light.copy(this.moon); this.sunColor.setRGB(0.052, 0.062, 0.085).multiplyScalar(night * (1 - storm * 0.95)) }
    this.u.uHaze.value = haze; this.u.uCloud.value = smooth(0.1, 0.75, storm); this.u.uNight.value = night; this.mCloud.uniforms.uCover.value = lerp(0.32, 1, storm); const k = `${this.sun.x.toFixed(3)} ${this.sun.y.toFixed(3)} ${storm.toFixed(2)}`; if (k !== this.key) { this.key = k; this.dirty = true }
  }
  clouds(all) {
    if (this.strip === 0) this.mCloud.uniforms.uTime.value = this.time.value; const n = all ? 16 : 1
    for (let i = 0; i < n; i++) { const t = this.cloudBack, old = this.r.getRenderTarget(); t.scissorTest = true; t.scissor.set(this.strip * 128, 0, 128, 512); this.fsq.material = this.mCloud; this.r.setRenderTarget(t); this.fsq.render(this.r); this.r.setRenderTarget(old); t.scissorTest = false; if (++this.strip === 16) { this.strip = 0; [this.cloud, this.cloudBack] = [this.cloudBack, this.cloud]; this.cu.value = this.cloud.texture } }
  }
  // the light is about to change at once, so repaint every cloud and the reflections in one go
  jump() { this.strip = 0; this.painted = false; this.envKey = null; this.envDue = 0 }
  // refresh the painted sky, and now and then the blurred copy that lights materials
  update(scene, t) {
    this.time.value = t; if (this.dirty) { this.dirty = false; const old = this.r.getRenderTarget(); this.fsq.material = this.mLut; this.r.setRenderTarget(this.lut); this.fsq.render(this.r); this.r.setRenderTarget(old); this.readAmbient(); this.envDue = Math.min(this.envDue ?? 0, 0.6) }
    this.clouds(!this.painted); this.painted = true
    if ((this.envDue = (this.envDue ?? 0) - 0.016) <= 0 && this.envKey !== this.key) { this.envKey = this.key; this.envDue = 4; this.ground.material.color.copy(this.bounce); const o = this.env; this.env = this.pmrem.fromScene(this.envScene, 0, 0.01, 10); scene.environment = this.env.texture; scene.environmentIntensity = lerp(0.5, 1, Math.max(smooth(-0.02, 0.3, this.sun.y), this.night)); o?.dispose() }
  }
  // average sky light arriving from above, used to fill shadows on the snow (blue at noon, violet at dusk)
  readAmbient() {
    const w = 32, h = 16, buf = (this.buf ??= new Uint16Array(256 * 128 * 4)); this.r.readRenderTargetPixels(this.lut, 0, 0, 256, 128, buf); const up = [0, 0, 0], side = [0, 0, 0]; let W = 0, W2 = 0; void w; void h
    for (let j = 66; j < 128; j += 4) { const v = (j / 128) * 2 - 1, e = v * v * 1.5708, da = Math.cos(e) * v; for (let i = 0; i < 256; i += 16) { const k = (i + j * 256) * 4, wu = Math.sin(e) * da, ws = Math.cos(e) * da; W += wu; W2 += ws; for (let c = 0; c < 3; c++) { const x = THREE.DataUtils.fromHalfFloat(buf[k + c]); up[c] += x * wu; side[c] += x * ws } } }
    this.amb = new THREE.Color(...up.map((x) => x / W)); this.horizon = new THREE.Color(...side.map((x) => x / W2)); const s = this.sunColor, k = Math.max(0, this.light.y) * 0.27; this.bounce = new THREE.Color(this.amb.r * 0.8 + s.r * k, this.amb.g * 0.82 + s.g * k, this.amb.b * 0.86 + s.b * k)
  }
}
export { clamp }
