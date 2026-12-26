// Pressed snow. Strokes from the simulation are stamped into two windows that travel with the camera:
// a sharp one for trenches you can see into, and a wide one so whole descents stay written on the hill.
import * as THREE from 'three'
import { STRIDE } from '../sim/tracks.js'

const MAXI = 9000
class Window {
  constructor(renderer, size, res, snap, far) {
    this.r = renderer; this.size = size; this.res = res; this.snap = snap; this.far = far; this.centre = new THREE.Vector2(1e9, 0); this.rt = new THREE.WebGLRenderTarget(res, res, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false })
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3])
    this.a = new Float32Array(MAXI * 4); this.b = new Float32Array(MAXI * 4); g.setAttribute('sa', (this.ba = new THREE.InstancedBufferAttribute(this.a, 4))); g.setAttribute('sb', (this.bb = new THREE.InstancedBufferAttribute(this.b, 4))); this.ba.usage = this.bb.usage = THREE.DynamicDrawUsage; g.instanceCount = 0; this.g = g
    this.mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide, uniforms: { uC: { value: this.centre }, uS: { value: size }, uPx: { value: size / res } },
      vertexShader: `attribute vec4 sa, sb; uniform vec2 uC; uniform float uS, uPx; varying vec2 vP; varying vec4 vB; varying float vL, vW;
        void main(){ vec2 d = sa.zw - sa.xy; float L = max(length(d), 1e-3); d /= L; float w = max(sb.x * 0.5, uPx * 0.75), pad = 0.12 + sb.y * 0.45 + uPx; vec2 m = (sa.xy + sa.zw) * 0.5, n = vec2(-d.y, d.x); vP = vec2(position.x * (L * 0.5 + 0.07 + uPx), position.y * (w + pad)); vB = sb; vL = L * 0.5; vW = w; vec2 p = m + d * vP.x + n * vP.y; gl_Position = vec4((p - uC) / (uS * 0.5), 0.0, 1.0); }`,
      fragmentShader: `varying vec2 vP; varying vec4 vB; varying float vL, vW; uniform float uPx;
        void main(){ float a = abs(vP.y), end = smoothstep(vL + 0.07 + uPx, vL, abs(vP.x)); float soft = 0.02 + vB.y * 0.16 + uPx; float in0 = smoothstep(vW + soft * 0.35, vW - soft * 0.65, a);
          // an edged board cuts deeper on its edge side; the snow it throws lies on the outside
          float tilt = clamp(vP.y / max(vW, 0.01), -1.0, 1.0) * sign(vB.z); float depth = vB.y * in0 * mix(1.0, 0.55 + 0.45 * tilt, abs(vB.z)); float out0 = a - vW; float side = mix(1.0, smoothstep(0.6, -0.6, tilt) * 1.7, abs(vB.z)); float berm = vB.y * 0.42 * side * exp(-pow((out0 - soft) / (0.04 + vB.y * 0.22 + uPx), 2.0)) * step(0.0, out0 + soft);
          gl_FragColor = vec4(depth, berm, vB.w * max(in0, berm * 6.0), in0) * end; }` })
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.last = -1; this.fillDirty = 0
  }
  put(n, d, i, fresh) { const o = i * STRIDE, k = n * 4; this.a[k] = d[o]; this.a[k + 1] = d[o + 1]; this.a[k + 2] = d[o + 2]; this.a[k + 3] = d[o + 3]; this.b[k] = d[o + 4]; this.b[k + 1] = Math.max(0, d[o + 5] - fresh(d[o + 8])); this.b[k + 2] = d[o + 6]; this.b[k + 3] = d[o + 7] }
  draw(n, clear) {
    if (!n && !clear) return; const r = this.r, old = r.getRenderTarget(), ac = r.autoClear; r.setRenderTarget(this.rt); r.autoClear = false; if (clear) { const c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(); r.setClearColor(0, 0); r.clear(true, false, false); r.setClearColor(c, a) }
    if (n) { this.g.instanceCount = n; for (const b of [this.ba, this.bb]) { b.clearUpdateRanges(); b.addUpdateRange(0, n * 4); b.needsUpdate = true } r.render(this.scene, this.cam) } r.setRenderTarget(old); r.autoClear = ac
  }
  // `until` hides every stroke made after that moment, which is how a replay sees the hill before the tracks
  update(T, x, z, fresh, stale, until = Infinity) {
    const cx = Math.round(x / this.snap) * this.snap, cz = Math.round(z / this.snap) * this.snap, back = until < (this.until ?? Infinity) - 0.001; let n = 0; this.until = until
    if (cx !== this.centre.x || cz !== this.centre.y || stale || back || T.n < (this.count ?? 0)) { this.centre.set(cx, cz); T.near(cx, cz, this.size / 2 + 2, (i) => { if (n < MAXI && T.d[i * STRIDE + 8] <= until) this.put(n++, T.d, i, fresh) }); this.draw(n, true); this.last = until === Infinity ? T.head : T.after(until) }
    else { let i = this.last; while (i !== T.head && T.d[i * STRIDE + 8] <= until) { if (n < MAXI) this.put(n++, T.d, i, fresh); i = (i + 1) % T.cap } this.draw(n, false); this.last = i }
    this.count = T.n
  }
}
export class Deform {
  constructor(renderer, q) {
    this.near = new Window(renderer, 56, q.deform, 6, false); this.wide = new Window(renderer, 480, 2048, 40, true)
    this.u = { tDef: { value: this.near.rt.texture }, uDefC: { value: this.near.centre }, uDefS: { value: 56 }, uDefPx: { value: 1 / q.deform }, tDefW: { value: this.wide.rt.texture }, uDefWC: { value: this.wide.centre }, uDefWS: { value: 480 } }; this.f0 = 0
  }
  update(world, x, z) { const S = world.snowfall ?? 0, stale = S - this.f0 > 0.006; if (stale) this.f0 = S; const fresh = world.freshSince ? (t) => world.freshSince(t) : () => 0; this.near.update(world.tracks, x, z, fresh, stale, world.until); this.wide.update(world.tracks, x, z, fresh, stale, world.until) }
}
export const DEFORM = `
  uniform sampler2D tDef, tDefW; uniform vec2 uDefC, uDefWC; uniform float uDefS, uDefWS, uDefPx;
  vec4 deformAt(vec2 p){ vec2 u = (p - uDefC) / uDefS + 0.5; if (u.x < 0.0 || u.y < 0.0 || u.x > 1.0 || u.y > 1.0) return vec4(0.0); vec2 e = min(u, 1.0 - u); return textureLod(tDef, u, 0.0) * smoothstep(0.0, 0.06, min(e.x, e.y)); }
  float dig(vec4 d){ return d.g * (1.0 - smoothstep(0.0, 0.05, d.r)) - d.r; }
`
