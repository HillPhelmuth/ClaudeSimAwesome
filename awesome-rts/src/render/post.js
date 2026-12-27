import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

// HDR scene -> bloom chain -> AgX grade with a painterly palette push. Adapted from awesome-towers, with driving snow added.
const V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
const mat = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: V, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false })
const hdr = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o })
const LEVELS = 5

export class Post {
  constructor(renderer, msaa = 4) {
    this.r = renderer; this.fsq = new FullScreenQuad()
    this.scene = hdr({ depthBuffer: true, samples: msaa })
    this.mips = Array.from({ length: LEVELS }, () => hdr()); this.ups = Array.from({ length: LEVELS - 1 }, () => hdr())
    this.mDown = mat({ t: { value: null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 } }, `
      varying vec2 vUv; uniform sampler2D t; uniform vec2 uPx; uniform float uFirst;
      vec3 S(vec2 o){ vec3 c = min(texture2D(t, vUv + o * uPx).rgb, vec3(24.0)); if (uFirst > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(0.95, 1.9, l); c /= 1.0 + l * 0.08; } return c; }
      void main(){ gl_FragColor = vec4(S(vec2(0.0)) * 0.25 + (S(vec2(1.,1.)) + S(vec2(-1.,1.)) + S(vec2(1.,-1.)) + S(vec2(-1.,-1.))) * 0.125 + (S(vec2(2.,0.)) + S(vec2(-2.,0.)) + S(vec2(0.,2.)) + S(vec2(0.,-2.))) * 0.0625, 1.0); }`)
    this.mUp = mat({ a: { value: null }, b: { value: null }, uPx: { value: new THREE.Vector2() } }, `
      varying vec2 vUv; uniform sampler2D a, b; uniform vec2 uPx;
      void main(){ vec3 s = texture2D(b, vUv).rgb * 4.0; for (int i = -1; i <= 1; i += 2) for (int k = -1; k <= 1; k += 2) s += texture2D(b, vUv + vec2(float(i), float(k)) * uPx).rgb + texture2D(b, vUv + vec2(float(i), 0.0) * uPx).rgb + texture2D(b, vUv + vec2(0.0, float(k)) * uPx).rgb; gl_FragColor = vec4(texture2D(a, vUv).rgb + s / 16.0, 1.0); }`)
    this.view = { hurt: 0, low: 0, flash: 0, scope: 0, desat: 0, cold: 0, haze: 0, windX: 1, windY: 0 }
    this.mOut = mat({ tC: { value: this.scene.texture }, tB: { value: this.ups[0].texture }, uTime: { value: 0 }, uExp: { value: 1.1 }, uBloom: { value: 0.16 }, uAspect: { value: 1.78 }, uA: { value: new THREE.Vector4() }, uB: { value: new THREE.Vector2() }, uC: { value: new THREE.Vector4() } }, `
      varying vec2 vUv; uniform sampler2D tC, tB; uniform float uTime, uExp, uBloom, uAspect; uniform vec4 uA; uniform vec2 uB; uniform vec4 uC;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + 1.0), f.x), f.y); }
      vec3 agx(vec3 c){
        c = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104) * c;
        c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0); vec3 x2 = c * c, x4 = x2 * x2;
        c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + 0.4298 * x2 + 0.1191 * c - 0.00232;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = pow(max(c, 0.0), vec3(1.22)); c = l + (c - l) * 1.2;
        c = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116) * c;
        return clamp(c, 0.0, 1.0);
      }
      void main(){
        vec2 p = (vUv - 0.5) * vec2(1.0, 1.0 / uAspect) * 2.0; float r2 = dot(p, p);
        vec3 c = texture2D(tC, vUv).rgb + texture2D(tB, vUv).rgb * uBloom;
        if (uC.x > 0.01) { vec2 dir = normalize(uC.yz + vec2(0.001)), q = vec2(dot(p, dir), dot(p, vec2(-dir.y, dir.x))); float g = vn(vec2(q.x * 1.3 - uTime * 2.4, q.y * 6.0)) * 0.6 + vn(vec2(q.x * 3.0 - uTime * 5.0, q.y * 15.0)) * 0.4; float m = uC.x * (0.1 + 0.34 * smoothstep(0.35, 0.95, g) + 0.22 * smoothstep(0.1, 1.2, r2)); c = mix(c, vec3(0.6, 0.68, 0.8), clamp(m, 0.0, 0.7)); }
        c *= uExp * (1.0 + uA.z * 1.2) / (1.0 + r2 * 0.32);
        c = agx(c);
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(c, vec3(l), uB.x);
        float edge = smoothstep(0.25, 1.35, r2);
        c = mix(c, vec3(0.62, 0.03, 0.06), clamp(edge * uA.x + edge * uA.y * (0.32 + 0.12 * sin(uTime * 5.0)), 0.0, 0.75));
        c = mix(c, vec3(0.55, 0.85, 1.0), edge * uB.y * 0.4);
        c *= 1.0 - uA.w * smoothstep(0.55, 0.95, r2) * 0.8;
        c += (h(vUv * 917.0 + fract(uTime) * 31.0) - 0.5) * 0.014;
        gl_FragColor = vec4(c, 1.0);
      }`)
  }
  setSize(w, h) {
    this.w = w; this.h = h
    const s = (t, k) => t.setSize(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k)))
    s(this.scene, 1); this.mips.forEach((m, i) => s(m, 0.5 ** (i + 1))); this.ups.forEach((m, i) => s(m, 0.5 ** (i + 1)))
  }
  pass(m, target) { this.fsq.material = m; this.r.setRenderTarget(target); this.fsq.render(this.r) }
  render(scene, camera, time) {
    const r = this.r
    r.setRenderTarget(this.scene); r.clear(); r.render(scene, camera)
    let src = this.scene
    this.mips.forEach((m, i) => { const x = this.mDown.uniforms; x.t.value = src.texture; x.uPx.value.set(1 / src.width, 1 / src.height); x.uFirst.value = i ? 0 : 1; this.pass(this.mDown, m); src = m })
    for (let i = LEVELS - 2; i >= 0; i--) { const x = this.mUp.uniforms, b = i === LEVELS - 2 ? this.mips[LEVELS - 1] : this.ups[i + 1]; x.a.value = this.mips[i].texture; x.b.value = b.texture; x.uPx.value.set(1 / b.width, 1 / b.height); this.pass(this.mUp, this.ups[i]) }
    const o = this.mOut.uniforms, v = this.view
    o.uTime.value = time; o.uAspect.value = this.w / this.h; o.uA.value.set(v.hurt, v.low, v.flash, v.scope); o.uB.value.set(v.desat, v.cold); o.uC.value.set(v.haze, v.windX, v.windY, 0)
    this.pass(this.mOut, null)
  }
  dispose() { this.scene.dispose(); for (const t of [...this.mips, ...this.ups]) t.dispose(); for (const m of [this.mDown, this.mUp, this.mOut]) m.dispose(); this.fsq.dispose() }
}
