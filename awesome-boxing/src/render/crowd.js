// Spectators: photographed 3D people on instanced cards. Each reacts on their own threshold, so the hall stirs unevenly.
import * as THREE from 'three'
import { FLOOR } from './arena.js'
import { loadTex } from './fighter.js'

const rnd = (() => { let s = 77; return () => ((s = (s * 16807) % 2147483647) / 2147483647) })()
export class Crowd {
  constructor(scene, density = 1) {
    const seats = []
    for (let row = 0; row < 15; row++) {
      const d = 6.3 + row * 0.92 + (row > 6 ? 1.1 : 0), y = FLOOR + Math.max(0, row - 1) * 0.1 + Math.max(0, row - 6) * 0.42
      for (let s = 0; s < 4; s++) { const half = d * 0.93, n = Math.floor((half * 2) / 0.6); for (let i = 0; i < n; i++) {
        const t = -half + ((i + 0.5) * 2 * half) / n + (rnd() - 0.5) * 0.12; if (s === 3 && Math.abs(t) < 1.35) continue; if (rnd() > 0.94 * density + (row < 3 ? 0.3 : 0)) continue
        const [x, z] = [[t, -d], [d, t], [-t, d], [-d, -t]][s]; seats.push([x, y, z, row])
      } }
    }
    const n = seats.length, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1.44, 2.08).translate(0, 1.04, 0); for (const k of ['position', 'uv']) g.setAttribute(k, q.attributes[k]); g.setIndex(q.index); g.instanceCount = n
    const A = new Float32Array(n * 4), B = new Float32Array(n * 4), C = new Float32Array(n * 4); seats.forEach(([x, y, z, row], i) => { A.set([x, y + 0.02, z, Math.atan2(-x, -z)], i * 4); B.set([Math.floor(rnd() * 12), rnd(), rnd(), 0.92 + rnd() * 0.14], i * 4); const h = rnd(); C.set([0.65 + 0.7 * rnd(), 0.65 + 0.6 * rnd(), 0.65 + 0.7 * rnd(), Math.exp(-row * 0.13) * (0.85 + 0.3 * h)], i * 4) })
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(B, 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(C, 4))
    const map = loadTex('/assets/crowd.webp', true); map.flipY = false; map.anisotropy = 4
    this.u = { map: { value: map }, uT: { value: 0 }, uHype: { value: 0.2 }, uLight: { value: 1 }, uFlash: { value: 0 } }
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.DoubleSide, alphaToCoverage: true,
      vertexShader: `attribute vec4 aA, aB, aC; varying vec2 vUv; varying vec3 vTint; varying float vL, vF; uniform float uT, uHype;
        void main(){
          float mood = clamp(uHype * 1.25 + (sin(uT * 0.23 + aB.y * 40.0) * 0.12) - aB.z * 0.95, -0.2, 1.0), beat = fract(uT * (0.7 + aB.y * 0.9) + aB.z * 7.0), pose = 0.0, clap = step(0.5, fract(uT * (2.6 + aB.y * 1.6)));
          if (mood > 0.02) pose = 1.0 + clap; if (mood > 0.3) pose = aB.y > 0.5 ? 3.0 : 5.0; if (mood > 0.48) pose = 3.0 + floor(mod(aB.y * 17.0 + floor(uT * 0.7 + aB.z * 5.0), 3.0));
          float up = step(3.0, pose); vec3 p = position * aB.w; p.x *= fract(aB.y * 7.3) > 0.5 ? 1.0 : -1.0;
          p.y += up * abs(sin(uT * (4.0 + aB.y * 3.0) + aB.z * 6.0)) * 0.07 * smoothstep(0.4, 0.9, mood); p.x += sin(uT * (0.7 + aB.y) + aB.z * 9.0) * 0.02 * p.y;
          p.y += (1.0 - up) * 0.02; float c = cos(aA.w), s = sin(aA.w); vec3 w = vec3(p.x * c, p.y, -p.x * s) + aA.xyz;
          vUv = vec2((aB.x + uv.x) / 12.0, (pose + 1.0 - uv.y) / 6.0); vTint = aC.rgb; vL = aC.a; vF = p.y; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
      fragmentShader: `varying vec2 vUv; varying vec3 vTint; varying float vL, vF; uniform sampler2D map; uniform float uLight, uFlash;
        void main(){ vec4 t = texture2D(map, vUv); float a = smoothstep(0.3, 0.7, t.a); if (a < 0.02) discard; float skin = smoothstep(0.02, 0.1, t.r - t.b);
          vec3 c = t.rgb * mix(vTint, vec3(1.0), skin); gl_FragColor = vec4(c * vL * (0.55 + 0.45 * smoothstep(0.3, 1.5, vF)) * (0.30 * uLight + uFlash), a); }` }))
    this.mesh.frustumCulled = false; scene.add(this.mesh); this.seats = seats
    // camera flashes: short, irregular, clustered on big moments
    const F = 40; this.fl = Array.from({ length: F }, () => ({ t: 9 })); this.fp = new THREE.BufferAttribute(new Float32Array(F * 3), 3); this.fi = new THREE.BufferAttribute(new Float32Array(F), 1); const fg = new THREE.BufferGeometry(); fg.setAttribute('position', this.fp); fg.setAttribute('aI', this.fi)
    this.flash = new THREE.Points(fg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uS: { value: 1 } }, vertexShader: 'attribute float aI; varying float vI; uniform float uS; void main(){ vI = aI; vec4 m = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = aI <= 0.0 ? 0.0 : uS * (0.6 + aI) / -m.z; }', fragmentShader: 'varying float vI; void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float r = length(p), c = exp(-r * r * 26.0) * 34.0 + exp(-r * 4.2) * 1.5 * smoothstep(1.0, 0.4, r); gl_FragColor = vec4(vec3(0.86, 0.93, 1.0) * c * vI, 1.0); }' })); this.flash.frustumCulled = false; scene.add(this.flash); this.burst = 0; this.pop = 0
  }
  // n flashes over the next moments
  flashes(n) { this.burst = Math.min(60, this.burst + n) }
  update(dt, hype, height) {
    this.u.uT.value += dt; this.u.uHype.value += (hype - this.u.uHype.value) * Math.min(1, dt * (hype > this.u.uHype.value ? 3.2 : 0.5)); this.flash.material.uniforms.uS.value = height * 0.9; this.pop *= Math.exp(-dt * 22)
    let want = this.burst > 0 ? Math.min(this.burst, dt * 26) : 0; this.burst -= want; want += dt * (0.25 + hype * 1.1)
    this.fl.forEach((f, i) => { f.t += dt; if (f.t > 0.11 && Math.random() < want / 8) { f.t = 0; const s = this.seats[Math.floor(Math.random() ** 1.6 * this.seats.length)]; this.fp.setXYZ(i, s[0], s[1] + 1.35 + Math.random() * 0.4, s[2]); this.pop = Math.min(1, this.pop + 0.5); this.lastPop = s } this.fi.setX(i, f.t < 0.1 ? Math.exp(-f.t * 34) : 0) }); this.fp.needsUpdate = this.fi.needsUpdate = true
    this.u.uFlash.value = this.pop * 0.05
  }
}
