// Renderer, camera and the picture's final treatment: bloom, impact frames, speed lines, grading.
import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

export const VIEW_W = 960, VIEW_H = 540, DIST = 1400
const V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
const pass = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: V, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false })
const hdr = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o })
export class Engine {
  constructor(canvas) {
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false, depth: false })); r.autoClear = false; r.outputColorSpace = THREE.LinearSRGBColorSpace
    this.canvas = canvas; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(22, 16 / 9, 50, 9000); this.q = { scale: 1, bloom: true, msaa: 4 }
    this.view = { x: 0, y: 190, zoom: 1, roll: 0, sx: 0, sy: 0 }; this.fsq = new FullScreenQuad(); this.rt = hdr({ samples: 4 }); this.mip = Array.from({ length: 4 }, () => hdr()); this.up = Array.from({ length: 3 }, () => hdr())
    this.mDown = pass({ t: { value: null }, px: { value: new THREE.Vector2() }, cut: { value: 0 } }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float cut; void main(){ vec3 c = vec3(0.0); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec3 s = min(texture2D(t, vUv + vec2(x, y) * px).rgb, vec3(8.0)); if (cut > 0.0) { float l = max(s.r, max(s.g, s.b)); s *= smoothstep(cut, cut + 0.9, l); } c += s * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0); } gl_FragColor = vec4(c / 16.0, 1.0); }`)
    this.mUp = pass({ a: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() } }, 'varying vec2 vUv; uniform sampler2D a, b; uniform vec2 px; void main(){ vec3 c = vec3(0.0); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) c += texture2D(b, vUv + vec2(x, y) * px).rgb; gl_FragColor = vec4(texture2D(a, vUv).rgb + c / 9.0, 1.0); }')
    this.mOut = pass({ t: { value: null }, b: { value: null }, uBloom: { value: 0.55 }, uTime: { value: 0 }, uAsp: { value: 1.78 }, uVig: { value: 0.32 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uLift: { value: new THREE.Vector3(0, 0, 0) }, uSat: { value: 1.08 }, uImpact: { value: 0 }, uImpC: { value: new THREE.Vector3(1, 0.2, 0.15) }, uWhite: { value: 0 }, uAb: { value: 0 }, uRad: { value: 0 }, uC: { value: new THREE.Vector2(0.5, 0.5) }, uWave: { value: new THREE.Vector3(0.5, 0.5, -1) }, uWaveK: { value: 0 }, uFade: { value: 0 } }, `
      varying vec2 vUv; uniform sampler2D t, b; uniform float uBloom, uTime, uAsp, uVig, uSat, uImpact, uWhite, uAb, uRad, uWaveK, uFade; uniform vec3 uTint, uLift, uImpC, uWave; uniform vec2 uC;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec2 uv = vUv, d = uv - uC; if (uWave.z >= 0.0) { vec2 q = (uv - uWave.xy) * vec2(uAsp, 1.0); float l = length(q), w = l - uWave.z; uv -= (q / max(l, 0.001)) / vec2(uAsp, 1.0) * exp(-w * w * 420.0) * uWaveK; }
        vec3 c; if (uRad > 0.001) { c = vec3(0.0); for (int i = 0; i < 8; i++) c += texture2D(t, uv - d * uRad * (float(i) / 8.0)).rgb; c /= 8.0; } else c = texture2D(t, uv).rgb;
        if (uAb > 0.0001) { c.r = texture2D(t, uv + d * uAb).r; c.b = texture2D(t, uv - d * uAb).b; }
        c += texture2D(b, uv).rgb * uBloom; float l = dot(c, vec3(0.3, 0.59, 0.11)); c = max(vec3(0.0), mix(vec3(l), c, uSat)) * uTint + uLift;
        c = mix(c, 1.0 - exp(-c * 1.15), smoothstep(0.7, 1.4, max(c.r, max(c.g, c.b)))); c *= 1.0 - uVig * smoothstep(0.35, 0.95, length((vUv - 0.5) * vec2(1.0, 0.9)));
        c = pow(max(c, 0.0), vec3(1.0 / 2.2)); float ll = dot(c, vec3(0.3, 0.59, 0.11));
        // impact frames: the page snaps to two inks for an instant
        if (uImpact > 0.5) { float e = smoothstep(0.30, 0.34, ll); vec3 A = uImpact > 1.5 ? vec3(0.98, 0.96, 0.9) : uImpC, B = uImpact > 1.5 ? vec3(0.03, 0.02, 0.05) : vec3(0.02, 0.01, 0.04); c = uImpact > 1.5 ? mix(A, B, e) : mix(B, A, e); if (uImpact < 1.5) c = mix(c, vec3(1.0, 0.97, 0.9), smoothstep(0.66, 0.72, ll)); }
        c = mix(c, vec3(1.0, 0.98, 0.94), uWhite); c += (hash(vUv * 917.0 + uTime) - 0.5) * 0.018; c *= 1.0 - uFade; gl_FragColor = vec4(c, 1.0);
      }`)
    this.fx = { impact: 0, impactT: 0, white: 0, ab: 0, rad: 0, wave: -1, waveK: 0, fade: 0 }; this.resize()
  }
  resize(force) {
    const c = this.canvas, w = Math.max(2, c.clientWidth || innerWidth), h = Math.max(2, c.clientHeight || innerHeight), dpr = Math.min(window.devicePixelRatio || 1, 2) * this.q.scale, W = Math.min(2560, Math.round(w * dpr)), H = Math.round((W / w) * h); if (!force && W === this.W && H === this.H) return; this.W = W; this.H = H
    this.r.setPixelRatio(1); this.r.setSize(W, H, false); this.rt.samples = this.q.msaa; this.rt.setSize(W, H); this.mip.forEach((m, i) => m.setSize(Math.max(2, W >> (i + 1)), Math.max(2, H >> (i + 1)))); this.up.forEach((m, i) => m.setSize(Math.max(2, W >> (i + 1)), Math.max(2, H >> (i + 1)))); this.asp = w / h; this.mOut.uniforms.uAsp.value = this.asp
  }
  quality(q) { this.q = q === 'low' ? { scale: 0.6, bloom: false, msaa: 0 } : q === 'medium' ? { scale: 0.8, bloom: true, msaa: 2 } : { scale: 1, bloom: true, msaa: 4 }; this.rt.dispose(); this.rt = hdr({ samples: this.q.msaa }); this.resize(true) }
  // half the width of what can be seen at the fighters' depth
  get halfW() { return (this.viewH * this.asp) / 2 / this.view.zoom }
  get viewH() { return Math.max(VIEW_H, VIEW_W / this.asp) }
  place() {
    const v = this.view, c = this.cam; c.fov = (2 * Math.atan(this.viewH / 2 / DIST) * 180) / Math.PI; c.aspect = this.asp; const d = DIST / v.zoom; c.position.set(v.x + v.sx, v.y + v.sy, d); c.rotation.set(0, 0, v.roll); c.updateProjectionMatrix(); c.updateMatrixWorld()
  }
  // world point at the fighters' depth to 0..1 screen
  toScreen(x, y) { const h = this.viewH / this.view.zoom, w = h * this.asp; return [(x - this.view.x) / w + 0.5, (y - this.view.y) / h + 0.5] }
  render(time) {
    this.resize(); this.place(); const r = this.r, q = this.fsq, go = (m, to) => { q.material = m; r.setRenderTarget(to); q.render(r) }; r.setRenderTarget(this.rt); r.setClearColor(0, 1); r.clear(); r.render(this.scene, this.cam); const U = this.mOut.uniforms, f = this.fx
    if (this.q.bloom) { let src = this.rt; this.mip.forEach((m, i) => { const u = this.mDown.uniforms; u.t.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.cut.value = i ? 0 : 0.95; go(this.mDown, m); src = m }); let hi = this.mip[3]; for (let i = 2; i >= 0; i--) { const u = this.mUp.uniforms; u.a.value = this.mip[i].texture; u.b.value = hi.texture; u.px.value.set(1 / hi.width, 1 / hi.height); go(this.mUp, this.up[i]); hi = this.up[i] } U.b.value = hi.texture; U.uBloom.value = 0.34 } else { U.b.value = this.rt.texture; U.uBloom.value = 0 }
    U.t.value = this.rt.texture; U.uTime.value = time % 10; U.uImpact.value = f.impactT > 0 ? f.impact : 0; U.uWhite.value = f.white; U.uAb.value = f.ab; U.uRad.value = f.rad; U.uWave.value.z = f.wave; U.uWaveK.value = f.waveK; U.uFade.value = f.fade; go(this.mOut, null)
  }
  // screen effects fade on their own, one step per game tick
  tick() { const f = this.fx; if (f.impactT > 0) f.impactT--; f.white *= 0.74; if (f.white < 0.01) f.white = 0; f.ab *= 0.86; if (f.ab < 0.0004) f.ab = 0; f.rad *= 0.85; if (f.rad < 0.002) f.rad = 0; if (f.wave >= 0) { f.wave += 0.045; f.waveK *= 0.9; if (f.wave > 1.6) f.wave = -1 } }
  dispose() { this.r.dispose(); this.rt.dispose(); for (const m of [...this.mip, ...this.up]) m.dispose() }
}
