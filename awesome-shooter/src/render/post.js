import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

// HDR scene -> bloom -> print: soft shoulder, paper grain, ink vignette, speed lines, hurt edges and impact frames.
const V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
const mat = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: V, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false })
const hdr = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o })
const LEVELS = 4
export class Post {
  constructor(renderer, msaa = 4) {
    this.r = renderer; this.fsq = new FullScreenQuad(); this.scene = hdr({ depthBuffer: true, samples: msaa })
    this.mips = Array.from({ length: LEVELS }, () => hdr()); this.ups = Array.from({ length: LEVELS - 1 }, () => hdr())
    this.mDown = mat({ t: { value: null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 } }, 'varying vec2 vUv; uniform sampler2D t; uniform vec2 uPx; uniform float uFirst; vec3 S(vec2 o){ vec3 c = min(texture2D(t, vUv + o * uPx).rgb, vec3(6.0)); if (uFirst > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(1.05, 1.9, l); } return c; } void main(){ gl_FragColor = vec4(S(vec2(0.0)) * 0.25 + (S(vec2(1.,1.)) + S(vec2(-1.,1.)) + S(vec2(1.,-1.)) + S(vec2(-1.,-1.))) * 0.125 + (S(vec2(2.,0.)) + S(vec2(-2.,0.)) + S(vec2(0.,2.)) + S(vec2(0.,-2.))) * 0.0625, 1.0); }')
    this.mUp = mat({ a: { value: null }, b: { value: null }, uPx: { value: new THREE.Vector2() } }, 'varying vec2 vUv; uniform sampler2D a, b; uniform vec2 uPx; void main(){ vec3 s = texture2D(b, vUv).rgb * 4.0; for (int i = -1; i <= 1; i += 2) for (int k = -1; k <= 1; k += 2) s += texture2D(b, vUv + vec2(float(i), float(k)) * uPx).rgb * 2.0; gl_FragColor = vec4(texture2D(a, vUv).rgb + s / 12.0, 1.0); }')
    this.v = { hurt: 0, low: 0, flash: 0, speed: 0, impact: 0, dead: 0, heal: 0, lava: 0, fade: 0 }
    this.mOut = mat({ tC: { value: null }, tB: { value: null }, uTime: { value: 0 }, uAsp: { value: 1.78 }, uA: { value: new THREE.Vector4() }, uB: { value: new THREE.Vector4() }, uInkC: { value: new THREE.Color('#0e0b14') }, uImp: { value: new THREE.Color('#e01030') }, uFade: { value: 0 } }, `
      varying vec2 vUv; uniform sampler2D tC, tB; uniform float uTime, uAsp, uFade; uniform vec4 uA, uB; uniform vec3 uInkC, uImp;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); } float n1(float x){ float i = floor(x); return mix(h(vec2(i, 1.0)), h(vec2(i + 1.0, 1.0)), fract(x)); }
      void main(){
        vec2 p = (vUv - 0.5) * vec2(uAsp, 1.0); float r = length(p) / 0.9, a = atan(p.y, p.x); vec3 c = texture2D(tC, vUv).rgb + texture2D(tB, vUv).rgb * 0.42;
        c *= 1.0 + uA.z; c = mix(c, 1.0 - exp(-c * 1.25), smoothstep(0.6, 1.5, max(c.r, max(c.g, c.b)))); c = pow(max(c, 0.0), vec3(1.0 / 2.2)); float l = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(vec3(l), c, 1.16); c = mix(c, c * c * (3.0 - 2.0 * c), 0.42);
        float jag = n1(a * 9.0 + 40.0) * 0.6 + n1(a * 31.0 + 90.0) * 0.4;
        // speed lines: thin strokes from the rim
        float sl = smoothstep(0.80, 0.97, h(vec2(floor(a * 60.0), floor(uTime * 20.0)))) * smoothstep(1.02 - uA.w * 0.38 + jag * 0.2, 1.4, r); c = mix(c, vec3(0.97, 0.94, 0.88), sl * uA.w * 0.6);
        // wounds: a ragged red edge that beats when you are low
        float beat = uA.y * (0.42 + 0.16 * pow(0.5 + 0.5 * sin(uTime * 7.0), 4.0)), edge = max(uA.x * 0.55, beat); float e = smoothstep(1.12 - edge * 0.55 + jag * 0.24, 1.18 - edge * 0.55 + jag * 0.24, r); c = mix(c, edge > 0.01 ? vec3(0.62, 0.015, 0.05) : c, e * min(1.0, edge * 2.4));
        c = mix(c, vec3(0.25, 0.95, 0.45), uB.z * 0.35 * smoothstep(0.75, 1.2, r + jag * 0.1)); c = mix(c, vec3(1.0, 0.42, 0.06), uB.w * smoothstep(0.5, 1.2, r + jag * 0.15) * 0.75);
        c = mix(c, pow(uInkC, vec3(1.0 / 2.2)) * 0.6, smoothstep(1.08, 1.5, r) * 0.55);
        if (uB.x > 0.001) { float k = smoothstep(0.30, 0.33, dot(c, vec3(0.3, 0.59, 0.11))); vec3 I = mix(vec3(0.04, 0.02, 0.06), pow(uImp, vec3(0.4545)), k); I = mix(I, vec3(1.0, 0.97, 0.9), smoothstep(0.66, 0.70, dot(c, vec3(0.3, 0.59, 0.11)))); c = mix(c, I, uB.x); }
        c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))) * vec3(1.0, 0.72, 0.72), uB.y * 0.85);
        c += (h(vUv * 917.0 + fract(uTime)) - 0.5) * 0.026; gl_FragColor = vec4(c * (1.0 - uFade), 1.0);
      }`)
  }
  setSize(w, h) { this.w = w; this.h = h; const s = (t, k) => t.setSize(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))); s(this.scene, 1); this.mips.forEach((m, i) => s(m, 0.5 ** (i + 1))); this.ups.forEach((m, i) => s(m, 0.5 ** (i + 1))) }
  pass(m, target) { this.fsq.material = m; this.r.setRenderTarget(target); this.fsq.render(this.r) }
  begin() { this.r.setRenderTarget(this.scene); this.r.setClearColor(0, 1); this.r.clear() }
  finish(time) {
    let src = this.scene
    this.mips.forEach((m, i) => { const x = this.mDown.uniforms; x.t.value = src.texture; x.uPx.value.set(1 / src.width, 1 / src.height); x.uFirst.value = i ? 0 : 1; this.pass(this.mDown, m); src = m })
    for (let i = LEVELS - 2; i >= 0; i--) { const x = this.mUp.uniforms, b = i === LEVELS - 2 ? this.mips[LEVELS - 1] : this.ups[i + 1]; x.a.value = this.mips[i].texture; x.b.value = b.texture; x.uPx.value.set(1 / b.width, 1 / b.height); this.pass(this.mUp, this.ups[i]) }
    const o = this.mOut.uniforms, v = this.v
    o.tC.value = this.scene.texture; o.tB.value = this.ups[0].texture; o.uTime.value = time % 100; o.uAsp.value = this.w / this.h; o.uA.value.set(v.hurt, v.low, v.flash, v.speed); o.uB.value.set(v.impact, v.dead, v.heal, v.lava); o.uFade.value = v.fade
    this.pass(this.mOut, null)
  }
  dispose() { this.scene.dispose(); for (const t of [...this.mips, ...this.ups]) t.dispose(); for (const m of [this.mDown, this.mUp, this.mOut]) m.dispose(); this.fsq.dispose() }
}
