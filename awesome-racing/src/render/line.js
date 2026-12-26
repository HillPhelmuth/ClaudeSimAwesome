// Marks on the road along the racing line: pale while the speed is fine, amber when it is time to lift, red where the car would arrive too fast.
import * as THREE from 'three'
import { LIGHT, LIT_PARS, LIT_VERT, SHADOW_OUT, lightUniforms } from './light.js'
import { clamp, smooth } from '../sim/noise.js'
import { pace } from '../input/help.js'

const N = 56, GAP = 5, ROWS = 3, W = 0.85, LONG = 1.7
export class Line {
  constructor(shared) {
    const g = new THREE.BufferGeometry(), n = N * ROWS * 2, uv = new Float32Array(n * 2), ix = []; this.pos = new Float32Array(n * 3); this.tone = new Float32Array(n * 2); this.at = new Int32Array(N).fill(-1)
    for (let m = 0; m < N; m++) for (let r = 0; r < ROWS; r++) { const a = (m * ROWS + r) * 2; uv.set([-1, r - 1, 1, r - 1], a * 2); if (r) ix.push(a - 2, a - 1, a, a, a - 1, a + 1) }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('tone', new THREE.BufferAttribute(this.tone, 2).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(ix)
    const mat = new THREE.ShaderMaterial({ uniforms: lightUniforms(shared), lights: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `${LIT_VERT} attribute vec2 tone; varying vec2 vUv, vTone; void main(){ vUv = uv; vTone = tone; vec3 w = position, n = vec3(0.0, 1.0, 0.0), vP = w, vN = n; vec4 mv = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mv; ${SHADOW_OUT} }`,
      fragmentShader: `${LIT_PARS} ${LIGHT} varying vec2 vUv, vTone; void main(){
        float y = vUv.y + abs(vUv.x) * 0.55, a = smoothstep(-0.42, -0.3, y) * smoothstep(0.42, 0.3, y) * smoothstep(1.0, 0.86, abs(vUv.x)); if (a * vTone.y < 0.01) discard;
        vec3 c = mix(mix(vec3(0.62, 0.86, 0.9), vec3(1.0, 0.55, 0.05), smoothstep(0.0, 0.5, vTone.x)), vec3(0.95, 0.05, 0.03), smoothstep(0.5, 1.0, vTone.x)); gl_FragColor = vec4(outc(c * 0.62 / max(uKey, 1e-4)), a * vTone.y); }` })
    this.object = new THREE.Mesh(g, mat); this.object.frustumCulled = false; this.object.visible = false; this.object.renderOrder = 1
  }
  update(car, on) {
    this.object.visible = on; if (!on) return; const T = car.track; if (T !== this.track) { this.track = T; this.at.fill(-1) } const len = T.loop ? T.n : T.finish, all = Math.floor(len / GAP), gap = len / all, base = Math.floor(car.s / gap), v = car.vz, plan = pace(car); let moved = false
    for (let j = 1; j <= N; j++) {
      let k = base + j; const m = k % N, past = !T.loop && k >= all; if (T.loop) k %= all; const s = T.wrap(k * gap), o = m * ROWS * 2; if (this.at[m] !== k && !past) { this.at[m] = k; moved = true; const p = [0, 0, 0]; for (let r = 0; r < ROWS; r++) { const q = T.wrap(s + (r - 1) * LONG), d = T.raceOffset(q); for (const e of [0, 1]) { T.point(q, d + (e ? -W : W), p, 0.035); this.pos.set(p, (o + r * 2 + e) * 3) } } }
      const far = j * gap - (car.s - base * gap), heat = clamp((v - plan(s) + 1.5) / 5), a = past ? 0 : smooth(3, 8, far) * smooth(N * gap - 4, N * gap * 0.55, far) * (0.6 + 0.35 * heat); for (let i = 0; i < ROWS * 2; i++) { this.tone[(o + i) * 2] = heat; this.tone[(o + i) * 2 + 1] = a }
    }
    const A = this.object.geometry.attributes; if (moved) A.position.needsUpdate = true; A.tone.needsUpdate = true
  }
}
