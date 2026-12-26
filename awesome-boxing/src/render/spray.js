// Sweat, blood and spit: ballistic droplets drawn as motion-stretched beads that mark whatever they land on.
import * as THREE from 'three'
const MAX = 900, G = -9.6, V = THREE.Vector3
export class Spray {
  constructor(scene, arena) {
    this.arena = arena; this.p = []; const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.setAttribute('position', q.attributes.position); g.setIndex(q.index)
    this.A = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.B = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); g.setAttribute('aA', this.A); g.setAttribute('aB', this.B); g.instanceCount = 0; this.g = g
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 aA, aB; varying vec2 vU; varying float vK, vA; void main(){ vU = position.xy * 2.0; vK = floor(aB.w); vA = fract(aB.w) * 1.02;
        vec4 c = viewMatrix * vec4(aA.xyz, 1.0); vec3 v = (viewMatrix * vec4(aB.xyz, 0.0)).xyz; float l = length(v.xy), s = max(aA.w, -c.z * 0.0011); vec2 d = l > 0.01 ? v.xy / l : vec2(0.0, 1.0), n = vec2(-d.y, d.x);
        c.xy += d * position.y * (s + min(l * 0.0085, 0.075)) + n * position.x * s; gl_Position = projectionMatrix * c; }`,
      fragmentShader: `varying vec2 vU; varying float vK, vA; void main(){ float r = dot(vU, vU); if (r > 1.0) discard; float e = 1.0 - r, a = smoothstep(0.0, 0.5, e) * vA, hi = exp(-dot(vU - vec2(-0.3, 0.35), vU - vec2(-0.3, 0.35)) * 9.0), rim = smoothstep(0.35, 1.0, r);
        if (vK > 0.5) gl_FragColor = vec4(vec3(0.20, 0.008, 0.006) * a + hi * 0.5 * a, a * 0.92); else gl_FragColor = vec4((vec3(0.75, 0.85, 1.0) * (0.35 + rim * 0.7) + hi * 3.4) * a, a * 0.22); }` })); this.m.frustumCulled = false; scene.add(this.m)
  }
  // kind 0 sweat, 1 blood. dir is the punch direction; most of the spray leaves with it, some rebounds.
  burst(at, dir, normal, count, speed, kind, spread = 0.55) {
    for (let i = 0; i < count && this.p.length < MAX; i++) {
      const back = Math.random() < 0.24, v = new V().copy(back ? normal : dir).multiplyScalar(back ? 0.5 : 1), k = speed * (0.25 + 0.9 * Math.random() ** 1.6); v.x += (Math.random() - 0.5) * 2 * spread; v.y += (Math.random() - 0.35) * 1.5 * spread; v.z += (Math.random() - 0.5) * 2 * spread
      v.normalize().multiplyScalar(k); const s = (kind ? 0.0022 : 0.0016) + Math.random() ** 4 * (kind ? 0.0065 : 0.0042); this.p.push({ x: at.x + (Math.random() - 0.5) * 0.05, y: at.y + (Math.random() - 0.5) * 0.05, z: at.z + (Math.random() - 0.5) * 0.05, vx: v.x, vy: v.y, vz: v.z, s, k: kind, t: 0 })
    }
  }
  drip(at, kind = 1, s = 0.004) { if (this.p.length < MAX) this.p.push({ x: at.x, y: at.y, z: at.z, vx: (Math.random() - 0.5) * 0.2, vy: -0.1, vz: (Math.random() - 0.5) * 0.2, s, k: kind, t: 0 }) }
  update(dt) {
    const L = this.p; let n = 0
    for (let i = 0; i < L.length; i++) {
      const p = L[i], drag = Math.exp(-dt * (0.0052 / p.s)); p.t += dt; p.vx *= drag; p.vz *= drag; p.vy = p.vy * drag + G * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt
      if (p.y <= 0 && Math.abs(p.x) < 3.6 && Math.abs(p.z) < 3.6) { const h = Math.hypot(p.vx, p.vz); if (p.k || Math.random() < 0.3) this.arena.mark(p.k ? 'blood' : 'wet', p.x, p.z, p.s * (p.k ? 3.2 : 4.5) * (0.8 + Math.random() * 0.6), Math.atan2(-p.vz, p.vx) - Math.PI / 2, 1 + Math.min(3, h * 0.5), p.k ? 0.9 : 0.5); continue }
      if (p.t > 2.4 || p.y < -1.2) continue
      L[n] = p; this.A.setXYZW(n, p.x, p.y, p.z, p.s); this.B.setXYZW(n, p.vx, p.vy, p.vz, p.k + 0.97 * Math.min(1, (2.4 - p.t) * 2)); n++
    }
    L.length = n; this.g.instanceCount = n; this.m.visible = n > 0; this.A.needsUpdate = this.B.needsUpdate = true
  }
}
