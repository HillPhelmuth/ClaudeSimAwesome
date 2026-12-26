// Live damage painted in texture space. Each stamp is a 3D point on the resting body, so marks land exactly
// where the glove did and never show UV seams. Channels: R bruise, G swelling, B blood, A open cut.
import * as THREE from 'three'
import { procTextures } from './proc.js'

const MAX = 24
const vert = `
  uniform vec2 uOff; varying vec3 vP; varying vec3 vN;
  void main(){ vP = position; vN = normal; gl_Position = vec4(vec2(uv.x, uv.y) * 2.0 - 1.0 + uOff, 0.0, 1.0); }`
const frag = `
  precision highp float;
  uniform sampler2D uPrev, uNoise; uniform vec2 uRes; uniform int uCount; uniform vec4 uMul;
  uniform vec4 uPos[${MAX}]; uniform vec4 uAmt[${MAX}]; uniform vec4 uDir[${MAX}];
  varying vec3 vP; varying vec3 vN;
  void main(){
    vec4 d = texture2D(uPrev, gl_FragCoord.xy / uRes) * uMul;
    vec3 n = texture2D(uNoise, vP.xy * 5.0 + vP.z * 3.1).rgb, m = texture2D(uNoise, vP.zy * 17.0 + vP.x * 7.0).rgb;
    for (int i = 0; i < ${MAX}; i++) {
      if (i >= uCount) break;
      vec3 q = vP - uPos[i].xyz; float r = uPos[i].w, k = uDir[i].w;
      // elongated marks: cuts and smears stretch along uDir
      float al = dot(q, uDir[i].xyz); vec3 e = q - uDir[i].xyz * al * (1.0 - 1.0 / max(k, 1.0));
      float dist = length(e) / r;
      float rag = dist + (n.r - 0.5) * 0.55 + (m.g - 0.5) * 0.3;
      float soft = smoothstep(1.15, 0.1, rag), broad = exp(-dist * dist * 1.6), sharp = smoothstep(1.0, 0.72, rag);
      vec4 a = uAmt[i];
      d.r += a.r * (a.r > 0.0 ? soft * (0.55 + 0.9 * n.g) : broad);
      d.g += a.g * broad;
      d.b += a.b * (a.b > 0.0 ? sharp : broad);
      d.a += a.a * (a.a > 0.0 ? sharp : broad);
    }
    gl_FragColor = clamp(d, 0.0, 1.0);
  }`

export class DamageMap {
  constructor(geometry, size = 1024) {
    const opt = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false }
    this.rt = [new THREE.WebGLRenderTarget(size, size, opt), new THREE.WebGLRenderTarget(size, size, opt)]
    this.queue = []; this.mul = new THREE.Vector4(1, 1, 1, 1); this.dirty = true
    this.mat = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uOff: { value: new THREE.Vector2() }, uPrev: { value: null }, uNoise: { value: procTextures().noise }, uRes: { value: new THREE.Vector2(size, size) }, uCount: { value: 0 }, uMul: { value: this.mul },
        uPos: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) }, uAmt: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) }, uDir: { value: Array.from({ length: MAX }, () => new THREE.Vector4(1, 0, 0, 1)) } },
    })
    const g = new THREE.BufferGeometry()
    for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, geometry.attributes[k])
    g.setIndex(geometry.index)
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false
    this.scene = new THREE.Scene(); this.scene.add(this.mesh); this.cam = new THREE.Camera()
    this.uniform = { value: this.rt[0].texture }; this.size = size; this.cleared = false
  }
  // pos: resting-space point; amt: [bruise, swelling, blood, cut]; dir + stretch make it linear
  stamp(pos, radius, amt, dir = null, stretch = 1) { this.queue.push([pos.x, pos.y, pos.z, radius, ...amt, dir?.x ?? 1, dir?.y ?? 0, dir?.z ?? 0, stretch]); if (this.queue.length > 400) this.queue.splice(0, 100) }
  fade(r, g, b, a) { this.mul.x *= r; this.mul.y *= g; this.mul.z *= b; this.mul.w *= a; this.dirty = true }
  reset() { this.cleared = false; this.queue.length = 0 }
  update(renderer) {
    if (!this.cleared) {
      const prev = renderer.getRenderTarget(), c = renderer.getClearColor(new THREE.Color()), al = renderer.getClearAlpha()
      renderer.setClearColor(0, 0)
      for (const r of this.rt) { renderer.setRenderTarget(r); renderer.clear() }
      renderer.setClearColor(c, al); renderer.setRenderTarget(prev); this.cleared = true
    }
    if (!this.queue.length && !this.dirty) return
    const u = this.mat.uniforms, n = Math.min(MAX, this.queue.length)
    for (let i = 0; i < n; i++) { const s = this.queue[i]; u.uPos.value[i].set(s[0], s[1], s[2], s[3]); u.uAmt.value[i].set(s[4], s[5], s[6], s[7]); u.uDir.value[i].set(s[8], s[9], s[10], s[11]) }
    this.queue.splice(0, n); u.uCount.value = n; u.uPrev.value = this.rt[0].texture
    const prev = renderer.getRenderTarget(), auto = renderer.autoClear
    renderer.autoClear = false; renderer.setRenderTarget(this.rt[1]); renderer.clear()
    const o = 3 / this.size
    for (const [x, y] of [[o, o], [-o, o], [o, -o], [-o, -o], [0, 0]]) { u.uOff.value.set(x, y); renderer.render(this.scene, this.cam) }
    renderer.setRenderTarget(prev); renderer.autoClear = auto
    this.rt.reverse(); this.uniform.value = this.rt[0].texture; this.mul.set(1, 1, 1, 1); this.dirty = false
  }
}
