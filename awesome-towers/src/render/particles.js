import * as THREE from 'three'
import { U } from './materials.js'

// One draw call for every spark, flame and puff. Motion is worked out in the shader from the spawn data.
const MAX = 5000
export const GLOW = 0, PUFF = 1, SPARK = 2, FLAME = 3
export class Particles {
  constructor(scene) {
    const g = this.g = new THREE.BufferGeometry(), A = (n, k) => { const a = new THREE.BufferAttribute(new Float32Array(MAX * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a }
    this.p = A('position', 3); this.v = A('v0', 3); this.c = A('col', 3); this.a = A('a', 4); this.b = A('b', 3)
    this.a.array.fill(-99)
    this.i = 0; this.lo = MAX; this.hi = -1; this.scale = { value: 600 }
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { t: U.time, k: this.scale },
      vertexShader: `attribute vec3 v0, col, b; attribute vec4 a; uniform float t, k; varying vec3 vC; varying vec3 vI;
        void main(){ float s = t - a.x, q = s / a.y; vI = vec3(q, b.z, fract(a.x * 91.7 + position.x * 7.3)); vC = col;
          if (q < 0.0 || q >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
          float d = max(b.y, 0.001); vec3 p = position + v0 * (1.0 - exp(-d * s)) / d; p.y -= 0.5 * b.x * s * s;
          vec4 m = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * m;
          float z = b.z > 0.5 && b.z < 1.5 ? mix(0.35, 1.0, sqrt(q)) : 1.0 - q * 0.75; gl_PointSize = min(420.0, a.z * z * a.w * k / max(0.3, -m.z)); }`,
      fragmentShader: `varying vec3 vC; varying vec3 vI;
        void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float r = length(p), q = vI.x;
          if (vI.y > 0.5 && vI.y < 1.5) { float e = 0.12 * sin(atan(p.y, p.x) * 5.0 + vI.z * 40.0); float al = (1.0 - smoothstep(0.72 + e, 0.86 + e, r)) * (1.0 - q) * 0.75; float sh = 0.75 + 0.35 * smoothstep(0.6, -0.6, p.y + p.x * 0.4); if (al < 0.01) discard; gl_FragColor = vec4(vC * sh * al, al); return; }
          float f; vec3 c = vC;
          if (vI.y > 2.5) { f = 1.0 - smoothstep(0.35, 0.95, r); c = mix(c * vec3(1.6, 1.5, 1.3), c * vec3(0.9, 0.3, 0.2), q); f *= 1.0 - q * q; }
          else if (vI.y > 1.5) { f = max(0.0, 1.0 - (abs(p.x) + abs(p.y)) * 1.05); f = smoothstep(0.0, 0.25, f) * (1.0 - q * q); }
          else { f = pow(max(0.0, 1.0 - r), 2.0) * (1.0 - q); }
          if (f < 0.004) discard; gl_FragColor = vec4(c * f, 0.0); }` })
    this.mesh = new THREE.Points(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; scene.add(this.mesh)
  }
  add(p, v, c, life, size, kind = GLOW, g = 0, drag = 1.5) {
    const i = this.i; this.i = (i + 1) % MAX
    this.p.array.set(p, i * 3); this.v.array.set(v, i * 3); this.c.array.set(c, i * 3)
    const a = this.a.array, b = this.b.array
    a[i * 4] = U.time.value; a[i * 4 + 1] = life; a[i * 4 + 2] = size; a[i * 4 + 3] = 1
    b[i * 3] = g; b[i * 3 + 1] = drag; b[i * 3 + 2] = kind
    this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i)
  }
  flush() {
    if (this.hi < 0) return
    const n = this.hi - this.lo + 1
    for (const a of [this.p, this.v, this.c, this.a, this.b]) { a.clearUpdateRanges(); a.addUpdateRange(this.lo * a.itemSize, n * a.itemSize); a.needsUpdate = true }
    this.lo = MAX; this.hi = -1
  }
  dispose() { this.g.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent() }
}
