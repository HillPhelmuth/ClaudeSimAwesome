// Camera pipeline: HDR scene -> ray-marched haze -> depth of field -> bloom -> grade, with the fighter's damaged eyesight on top.
import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

const V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
const DEPTH = 'uniform float uNear, uFar; float viewZ(float d){ return uNear * uFar / (uFar - d * (uFar - uNear)); }'
const NS = 6
const mat = (uniforms, fragmentShader, extra = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: V, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...extra })
const hdr = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o })

export class Post {
  constructor(renderer, quality) {
    this.r = renderer; this.q = quality; this.fsq = new FullScreenQuad()
    this.scene = hdr({ depthBuffer: true, samples: quality.msaa }); this.scene.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType)
    this.vol = hdr(); this.coc = hdr(); this.dof = hdr(); this.mips = Array.from({ length: 5 }, () => hdr()); this.ups = Array.from({ length: 4 }, () => hdr())
    const D = this.scene.depthTexture, C = this.scene.texture
    this.mVol = mat({ tD: { value: D }, uNear: { value: 0.1 }, uFar: { value: 60 }, uInv: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uFrame: { value: 0 }, uTime: { value: 0 }, uHaze: { value: 1 },
      uP: { value: Array.from({ length: NS }, () => new THREE.Vector4()) }, uDr: { value: Array.from({ length: NS }, () => new THREE.Vector4()) }, uC: { value: Array.from({ length: NS }, () => new THREE.Vector3()) }, uN: { value: 0 } }, `
      varying vec2 vUv; uniform sampler2D tD; ${DEPTH} uniform mat4 uInv; uniform vec3 uCam; uniform float uFrame, uTime, uHaze; uniform vec4 uP[${NS}], uDr[${NS}]; uniform vec3 uC[${NS}]; uniform int uN;
      float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float noise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main(){
        float d = texture2D(tD, vUv).x; vec4 w = uInv * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); vec3 end = w.xyz / w.w, ray = end - uCam;
        float L = min(length(ray), 22.0); vec3 dir = normalize(ray);
        const int N = ${quality.volSteps};
        float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy + mod(uFrame, 32.0) * 5.588238, vec2(0.06711056, 0.00583715))));
        float st = L / float(N); vec3 acc = vec3(0.0);
        for (int i = 0; i < N; i++) {
          vec3 p = uCam + dir * (float(i) + j) * st;
          float dens = (0.45 + 0.9 * noise(p * vec3(0.9, 0.5, 0.9) + vec3(uTime * 0.09, -uTime * 0.035, 0.0))) * (0.4 + 0.6 * smoothstep(-1.0, 3.5, p.y));
          for (int k = 0; k < ${NS}; k++) {
            if (k >= uN) break;
            vec3 q = p - uP[k].xyz; float r2 = dot(q, q); vec3 l = q / sqrt(r2);
            float c = dot(l, uDr[k].xyz), cone = smoothstep(uP[k].w, uDr[k].w, c);
            float g = 0.55, ph = (1.0 - g * g) / pow(1.0 + g * g + 2.0 * g * dot(dir, l), 1.5) * 0.08;
            acc += uC[k] * cone * cone * dens * ph / (r2 + 0.7);
          }
        }
        gl_FragColor = vec4(acc * st * 0.115 * uHaze, 1.0);
      }`)
    this.mCoc = mat({ tC: { value: C }, tD: { value: D }, tV: { value: this.vol.texture }, uNear: { value: 0.1 }, uFar: { value: 60 }, uFocus: { value: 3 }, uAp: { value: 0.02 }, uVpx: { value: new THREE.Vector2() } }, `
      varying vec2 vUv; uniform sampler2D tC, tD, tV; ${DEPTH} uniform float uFocus, uAp; uniform vec2 uVpx;
      void main(){
        vec3 v = vec3(0.0); for (int i = -1; i <= 1; i++) for (int k = -1; k <= 1; k++) v += texture2D(tV, vUv + vec2(float(i), float(k)) * uVpx).rgb; v /= 9.0;
        float z = viewZ(texture2D(tD, vUv).x), c = clamp(uAp * (z - uFocus) / max(z, 0.05), -1.0, 1.0);
        gl_FragColor = vec4(min(texture2D(tC, vUv).rgb + v, vec3(60.0)), c);
      }`)
    this.mDof = mat({ tC: { value: this.coc.texture }, uPx: { value: new THREE.Vector2() }, uMax: { value: 14 } }, `
      varying vec2 vUv; uniform sampler2D tC; uniform vec2 uPx; uniform float uMax;
      void main(){
        vec4 c0 = texture2D(tC, vUv); vec3 s = c0.rgb; float w = 1.0; float near = 0.0;
        const int N = ${quality.dofTaps};
        for (int i = 1; i <= N; i++) {
          float r = sqrt(float(i) / float(N)), a = float(i) * 2.39996323; vec4 t = texture2D(tC, vUv + vec2(cos(a), sin(a)) * r * uMax * uPx);
          float reach = smoothstep(r - 0.12, r + 0.02, abs(t.a)); if (t.a > c0.a + 0.02) reach = min(reach, smoothstep(r - 0.12, r + 0.02, abs(c0.a)));
          float k = reach * (1.0 + 0.12 * min(dot(t.rgb, vec3(0.33)), 8.0)); s += t.rgb * k; w += k; near = max(near, t.a < -0.05 ? reach : 0.0);
        }
        gl_FragColor = vec4(s / w, max(smoothstep(0.03, 0.14, abs(c0.a)), near));
      }`)
    this.mDown = mat({ t: { value: null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 } }, `
      varying vec2 vUv; uniform sampler2D t; uniform vec2 uPx; uniform float uFirst;
      vec3 S(vec2 o){ vec3 c = texture2D(t, vUv + o * uPx).rgb; if (uFirst > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(0.75, 2.4, l); c /= 1.0 + l * 0.06; } return c; }
      void main(){ gl_FragColor = vec4(S(vec2(0.0)) * 0.25 + (S(vec2(1.,1.)) + S(vec2(-1.,1.)) + S(vec2(1.,-1.)) + S(vec2(-1.,-1.))) * 0.125 + (S(vec2(2.,0.)) + S(vec2(-2.,0.)) + S(vec2(0.,2.)) + S(vec2(0.,-2.))) * 0.0625, 1.0); }`)
    this.mUp = mat({ a: { value: null }, b: { value: null }, uPx: { value: new THREE.Vector2() } }, `
      varying vec2 vUv; uniform sampler2D a, b; uniform vec2 uPx;
      void main(){ vec3 s = texture2D(b, vUv).rgb * 4.0; for (int i = -1; i <= 1; i += 2) for (int k = -1; k <= 1; k += 2) s += texture2D(b, vUv + vec2(float(i), float(k)) * uPx).rgb * 1.0 + texture2D(b, vUv + vec2(float(i), 0.0) * uPx).rgb + texture2D(b, vUv + vec2(0.0, float(k)) * uPx).rgb; gl_FragColor = vec4(texture2D(a, vUv).rgb + s / 16.0, 1.0); }`)
    this.view = { closeL: 0, closeR: 0, blood: 0, blur: 0, dbl: 0, pulse: 0, desat: 0, flash: 0, fade: 0, fp: 0, letterbox: 0 }
    this.mOut = mat({ tC: { value: this.coc.texture }, tF: { value: this.dof.texture }, tB: { value: this.ups[0].texture }, uTime: { value: 0 }, uExp: { value: 1 }, uAspect: { value: 1.78 }, uGrain: { value: 1 }, uPx: { value: new THREE.Vector2() },
      uClose: { value: new THREE.Vector4() }, uSee: { value: new THREE.Vector4() }, uMisc: { value: new THREE.Vector4() } }, `
      varying vec2 vUv; uniform sampler2D tC, tF, tB; uniform float uTime, uExp, uAspect, uGrain; uniform vec2 uPx;
      uniform vec4 uClose; /* left, right, first-person, letterbox */ uniform vec4 uSee; /* blood, blur, double, pulse */ uniform vec4 uMisc; /* desat, flash, fade */
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1,0)), f.x), mix(h(i + vec2(0,1)), h(i + 1.0), f.x), f.y); }
      vec3 grab(vec2 u){ vec4 f = texture2D(tF, u); return mix(texture2D(tC, u).rgb, f.rgb, f.a); }
      vec3 agx(vec3 c){
        c = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104) * c;
        c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0); vec3 x2 = c * c, x4 = x2 * x2;
        c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + 0.4298 * x2 + 0.1191 * c - 0.00232;
        // punchier broadcast look
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = pow(max(c, 0.0), vec3(1.24)); c = l + (c - l) * 1.16;
        c = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116) * c;
        return pow(clamp(c, 0.0, 1.0), vec3(2.2));
      }
      // a swollen lid closes from above and below on its own side of the view
      float lid(vec2 p, float side, float amt){
        if (amt <= 0.001) return 1.0;
        vec2 q = vec2((p.x - side * 0.27) * 1.15, p.y); float open = mix(1.25, 0.05, amt);
        float wob = (n2(vec2(q.x * 5.0, uTime * 0.6)) - 0.5) * 0.05;
        float up = smoothstep(open * 0.5 + 0.17, open * 0.5 - 0.1, q.y + q.x * q.x * 0.8 + wob + amt * 0.12), lo = smoothstep(open * 0.62 + 0.17, open * 0.62 - 0.1, -q.y + q.x * q.x * 0.55 + wob);
        return mix(1.0, up * lo, smoothstep(-0.36, 0.2, p.x * side));
      }
      void main(){
        vec2 u = vUv, p = (vUv - 0.5) * vec2(1.0, 1.0 / uAspect) * 2.0; float r2 = dot(p, p);
        float L = lid(p, -1.0, uClose.x), R = lid(p, 1.0, uClose.y), sight = L * R;
        vec2 ab = (u - 0.5) * r2 * 0.0016; vec3 c = vec3(grab(u + ab).r, grab(u).g, grab(u - ab).b);
        if (uSee.z > 0.001) { vec2 o = vec2(uSee.z * 0.03, uSee.z * 0.007 * sin(uTime * 1.7)); c = mix(c, grab(u + o) * 0.5 + grab(u - o) * 0.5, min(1.0, uSee.z * 2.0)); }
        float bl = clamp(uSee.y + (1.0 - sight) * 0.9, 0.0, 1.0);
        if (bl > 0.01) { vec3 s = vec3(0.0); for (int i = 0; i < 12; i++) { float a = float(i) * 2.4, r = sqrt(float(i + 1) / 12.0) * bl * 0.028; s += grab(u + vec2(cos(a), sin(a) * uAspect) * r); } c = mix(c, s / 12.0, min(1.0, bl * 3.0)); }
        c += texture2D(tB, u).rgb * 0.035;
        c *= uExp * (1.0 + uMisc.y * 1.4);
        c *= mix(1.0, 1.0 / (1.0 + r2 * 0.55), 0.75);
        if (uSee.x > 0.001) { float b = smoothstep(1.0 - uSee.x * 0.85, 1.3 - uSee.x * 0.6, n2(p * 2.3 + 4.0) * 0.55 + n2(p * 6.0) * 0.2 + r2 * 0.42); c = mix(c, c * vec3(0.62, 0.05, 0.035) + vec3(0.012, 0.0, 0.0), b * 0.9); }
        c = mix(c * vec3(0.10, 0.02, 0.015) + vec3(0.004, 0.0008, 0.0006), c, sight);
        c *= 1.0 - uSee.w * smoothstep(0.1, 1.1, r2);
        c = agx(c);
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(c, vec3(l), uMisc.x);
        c = mix(c, c * mix(vec3(0.93, 0.99, 1.08), vec3(1.05, 1.0, 0.94), smoothstep(0.04, 0.6, l)), 0.8);
        c = pow(max(c, 0.0), vec3(1.0 / 2.2));
        c += (h(u * 917.0 + fract(uTime) * 31.0) - 0.5) * 0.026 * uGrain * (1.0 - l * 0.6);
        float bar = uClose.w * 0.09; if (u.y < bar || u.y > 1.0 - bar) c = vec3(0.0);
        gl_FragColor = vec4(c * (1.0 - uMisc.z), 1.0);
      }`)
    this.focus = 3; this.aperture = 0.35; this.exposure = 0.84; this.haze = 0.2; this.frame = 0
  }
  setSize(w, h) {
    this.w = w; this.h = h; const s = (t, k) => t.setSize(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k)))
    s(this.scene, 1); s(this.vol, 0.25); s(this.coc, 1); s(this.dof, 0.5)
    this.mips.forEach((m, i) => s(m, 0.5 ** (i + 1))); this.ups.forEach((m, i) => s(m, 0.5 ** (i + 1)))
  }
  pass(m, target) { this.fsq.material = m; this.r.setRenderTarget(target); this.fsq.render(this.r) }
  render(scene, camera, spots, time) {
    const r = this.r, q = this.q; this.frame++
    r.setRenderTarget(this.scene); r.render(scene, camera)
    const near = camera.near, far = camera.far, u = this.mVol.uniforms
    u.uNear.value = near; u.uFar.value = far; u.uInv.value.copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse); u.uCam.value.setFromMatrixPosition(camera.matrixWorld)
    u.uFrame.value = this.frame; u.uTime.value = time; u.uHaze.value = this.haze * (q.haze ? 1 : 0)
    const n = Math.min(NS, spots.length), t = new THREE.Vector3()
    for (let i = 0; i < n; i++) { const s = spots[i]; t.copy(s.target.position).sub(s.position).normalize(); u.uP.value[i].set(s.position.x, s.position.y, s.position.z, Math.cos(s.angle * 0.74)); u.uDr.value[i].set(t.x, t.y, t.z, Math.cos(s.angle * 0.3)); u.uC.value[i].set(s.color.r, s.color.g, s.color.b).multiplyScalar(s.intensity) }
    u.uN.value = n; this.pass(this.mVol, this.vol)
    const c = this.mCoc.uniforms; c.uNear.value = near; c.uFar.value = far; c.uFocus.value = this.focus; c.uAp.value = this.aperture; c.uVpx.value.set(1 / this.vol.width, 1 / this.vol.height); this.pass(this.mCoc, this.coc)
    const d = this.mDof.uniforms; d.uPx.value.set(1 / this.w, 1 / this.h); d.uMax.value = this.h * 0.021; this.pass(this.mDof, this.dof)
    let src = this.coc
    this.mips.forEach((m, i) => { const x = this.mDown.uniforms; x.t.value = src.texture; x.uPx.value.set(1 / src.width, 1 / src.height); x.uFirst.value = i ? 0 : 1; this.pass(this.mDown, m); src = m })
    for (let i = 3; i >= 0; i--) { const x = this.mUp.uniforms, b = i === 3 ? this.mips[4] : this.ups[i + 1]; x.a.value = this.mips[i].texture; x.b.value = b.texture; x.uPx.value.set(1 / b.width, 1 / b.height); this.pass(this.mUp, this.ups[i]) }
    const o = this.mOut.uniforms, v = this.view
    o.uTime.value = time; o.uExp.value = this.exposure; o.uAspect.value = this.w / this.h; o.uGrain.value = q.grain
    o.uClose.value.set(v.closeL, v.closeR, v.fp, v.letterbox); o.uSee.value.set(v.blood, v.blur, v.dbl, v.pulse); o.uMisc.value.set(v.desat, v.flash, v.fade, 0)
    this.pass(this.mOut, null)
  }
}
export const QUALITY = {
  low: { name: 'low', shadow: 1024, shadows: 1, msaa: 2, volSteps: 12, dofTaps: 14, haze: true, grain: 1, scale: 0.6, crowd: 0.5 },
  medium: { name: 'medium', shadow: 1536, shadows: 2, msaa: 4, volSteps: 18, dofTaps: 22, haze: true, grain: 1, scale: 0.8, crowd: 0.8 },
  high: { name: 'high', shadow: 2048, shadows: 2, msaa: 4, volSteps: 26, dofTaps: 32, haze: true, grain: 1, scale: 1, crowd: 1 },
}
