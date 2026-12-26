// The ring and the hall: canvas that keeps every scuff and blood drop, sprung ropes, posts, truss, boards and screens.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { loadTex } from './fighter.js'
import { RING } from '../sim/fight.js'

export const FLOOR = -1.12
const EDGE = 3.62, POST = RING + 0.2, ROPES = [0.44, 0.78, 1.11, 1.43], V = THREE.Vector3
const tex = (n, k, s) => { const t = loadTex(`/assets/tex/${n}_${k}.webp`, k === 'col', true); t.repeat.set(s, s); return t }
const std = (n, s, o = {}) => new THREE.MeshStandardMaterial({ map: tex(n, 'col', s), normalMap: tex(n, 'nor', s), roughnessMap: tex(n, 'rgh', s), ...o })
export function board(w, h, draw, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t }
const FONT = '"Barlow Condensed", "Bahnschrift", "Arial Narrow", sans-serif'
const label = (g, s, x, y, size, color, weight = 800, spacing = 0) => { g.font = `${weight} ${size}px ${FONT}`; g.letterSpacing = `${spacing}px`; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y) }

export class Arena {
  constructor(scene, quality) {
    this.group = new THREE.Group(); scene.add(this.group); this.q = quality; this.contacts = []
    this.canvas(); this.ropes(); this.frame(); this.hall()
  }
  mesh(g, m, x = 0, y = 0, z = 0, cast = false) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; this.group.add(o); return o }
  canvas() {
    const art = board(2048, 2048, (g, w) => {
      g.fillStyle = '#c3cad3'; g.fillRect(0, 0, w, w)
      g.save(); g.translate(w / 2, w / 2); g.strokeStyle = '#1b2742'; g.lineWidth = 15; g.beginPath(); g.arc(0, 0, 420, 0, 7); g.stroke(); g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 392, 0, 7); g.stroke(); g.fillStyle = '#1b2742'
      label(g, 'BRASSWELL', 0, -52, 172, '#1b2742', 900, 2); label(g, 'CHAMPIONSHIP BOXING', 0, 72, 58, '#8d2027', 800, 9); g.fillRect(-250, 122, 500, 7); label(g, 'KINGSWAY ARENA', 0, 172, 50, '#1b2742', 700, 13); g.restore()
      for (const a of [0, 1, 2, 3]) { g.save(); g.translate(w / 2, w / 2); g.rotate((a * Math.PI) / 2); label(g, a % 2 ? 'NORTHLINE' : 'BRASSWELL', 0, 748, 108, a % 2 ? '#8d2027' : '#1b2742', 900, 10); g.restore() }
    })
    const S = 2048; this.stain = new THREE.WebGLRenderTarget(S, S, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.marks = []; this.clean()
    const m = std('canvas', 1, { map: art, roughness: 1 }); m.normalMap.repeat.set(16, 16); m.roughnessMap.repeat.set(16, 16); m.normalScale.set(0.5, 0.5); this.canvasMat = m
    const weave = tex('canvas', 'col', 16)
    m.onBeforeCompile = (s) => {
      s.uniforms.tStain = { value: this.stain.texture }; s.uniforms.tWeave = { value: weave }
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tStain, tWeave;').replace('#include <map_fragment>', `#include <map_fragment>
        vec4 st = texture2D(tStain, vMapUv); vec3 wv = texture2D(tWeave, vMapUv * 16.0).rgb; float wl = dot(wv, vec3(0.333));
        diffuseColor.rgb *= 0.44 + 0.5 * wl; diffuseColor.rgb *= 1.0 - 0.09 * smoothstep(0.35, 0.65, texture2D(tWeave, vMapUv * 0.7).g);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.105, 0.12), clamp(st.r, 0.0, 0.72) * (0.55 + 0.6 * wl));
        diffuseColor.rgb *= 1.0 - 0.34 * clamp(st.b, 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.012, 0.01), clamp(st.g * 1.2, 0.0, 0.94));`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.28, clamp(st.g + st.b * 0.45, 0.0, 0.85));')
    }
    const g = new THREE.PlaneGeometry(EDGE * 2, EDGE * 2); g.rotateX(-Math.PI / 2); this.mesh(g, m)
    // stamping rig for the marks
    this.sScene = new THREE.Scene(); this.sCam = new THREE.OrthographicCamera(-EDGE, EDGE, EDGE, -EDGE, -1, 1); const blob = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: 'attribute vec4 aC; attribute float aK; varying vec2 vU; varying vec4 vC; varying float vK; void main(){ vU = uv * 2.0 - 1.0; vC = aC; vK = aK; gl_Position = projectionMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vU; varying vec4 vC; varying float vK; float h(vec2 p){ return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+1.0), f.x), f.y); }
        void main(){ float r = length(vU), a; vec2 s = vU * 3.0 + vC.a * 91.0;
          if (vK > 0.5) a = smoothstep(1.0, 0.2, r) * smoothstep(0.25, 0.75, n(vec2(vU.x * 2.0, vU.y * 11.0) + vC.a * 50.0)) * smoothstep(1.0, 0.6, abs(vU.y));
          else a = smoothstep(0.82, 0.62, r + (n(s * 1.7) - 0.5) * 0.5);
          if (a < 0.01) discard; gl_FragColor = vec4(vC.rgb * a, 1.0); }` })
    const N = 96, ig = new THREE.PlaneGeometry(2, 2); this.aC = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.aK = new THREE.InstancedBufferAttribute(new Float32Array(N), 1); ig.setAttribute('aC', this.aC); ig.setAttribute('aK', this.aK); this.stamps = new THREE.InstancedMesh(ig, blob, N); this.stamps.frustumCulled = false; this.sScene.add(this.stamps)
  }
  // kind: 'scuff' | 'blood' | 'wet'. Positions in metres on the canvas.
  mark(kind, x, z, size, angle = 0, stretch = 1, k = 1) { if (Math.abs(x) < EDGE && Math.abs(z) < EDGE && this.marks.length < 900) this.marks.push([kind, x, z, size, angle, stretch, k]) }
  // a fresh bout still starts on a canvas the undercard has fought on
  clean() {
    this.stainNew = true; this.marks.length = 0; let s = 9; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < 520; i++) { const a = r() * 6.28, d = r() ** 0.7 * 2.7; this.marks.push(['scuff', Math.cos(a) * d, Math.sin(a) * d, 0.03 + r() * 0.05, r() * 6.28, 0.8 + r() * 1.6, 0.05 + r() * 0.13]) }
    for (let i = 0; i < 26; i++) { const x = (r() - 0.5) * 4.4, z = (r() - 0.5) * 4.4; for (let k = 0; k < 4; k++) this.marks.push(['blood', x + (r() - 0.5) * 0.24, z + (r() - 0.5) * 0.24, 0.003 + r() ** 3 * 0.013, r() * 6, 1 + r(), 0.35]) }
    for (let i = 0; i < 40; i++) this.marks.push(['wet', (r() - 0.5) * 5, (r() - 0.5) * 5, 0.02 + r() * 0.05, 0, 1, 0.16])
  }
  drawMarks(r) {
    if (!this.marks.length && !this.stainNew) return
    const prev = r.getRenderTarget(), auto = r.autoClear; r.setRenderTarget(this.stain); r.autoClear = false
    if (this.stainNew) { const c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(); r.setClearColor(0, 0); r.clear(); r.setClearColor(c, a); this.stainNew = false }
    const L = this.marks.splice(0, 96), m = new THREE.Matrix4(), q = new THREE.Quaternion()
    L.forEach(([k, x, z, s, a, st, w], i) => { q.setFromAxisAngle(new V(0, 0, 1), a); m.compose(new V(x, -z, 0), q, new V(s, s * st, 1)); this.stamps.setMatrixAt(i, m); this.aC.setXYZW(i, k === 'scuff' ? w : 0, k === 'blood' ? w : 0, k === 'wet' ? w : 0, Math.random()); this.aK.setX(i, k === 'scuff' ? 1 : 0) })
    this.stamps.count = L.length; this.stamps.instanceMatrix.needsUpdate = this.aC.needsUpdate = this.aK.needsUpdate = true; if (L.length) r.render(this.sScene, this.sCam)
    r.setRenderTarget(prev); r.autoClear = auto
  }
  ropes() {
    // Each strand is a string under tension: neighbours pull it straight, bodies push it out, and it rings when released.
    const N = (this.N = 33); this.strands = []; const R = 7, col = [0xb0161c, 0xe9e7e2, 0xe9e7e2, 0x17336f]
    for (let side = 0; side < 4; side++) ROPES.forEach((y, k) => {
      const g = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(N * R * 3), 3), nor = new THREE.BufferAttribute(new Float32Array(N * R * 3), 3), uv = new Float32Array(N * R * 2), ix = []
      for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) { uv.set([i / 2, j / (R - 1)], (i * R + j) * 2); if (i < N - 1 && j < R - 1) { const a = i * R + j; ix.push(a, a + R, a + 1, a + 1, a + R, a + R + 1) } }
      g.setAttribute('position', pos); g.setAttribute('normal', nor); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(ix)
      const m = this.mesh(g, new THREE.MeshPhysicalMaterial({ color: col[k], roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.35, normalMap: tex('vinyl', 'nor', 1), side: THREE.DoubleSide }), 0, 0, 0, true); m.frustumCulled = false
      this.strands.push({ side, y, g, m, d: new Float32Array(N * 2), v: new Float32Array(N * 2) })
    })
    const tie = new THREE.CylinderGeometry(0.009, 0.009, 1, 6); this.ties = []; const tm = new THREE.MeshStandardMaterial({ color: 0xe4e2dc, roughness: 0.7 }), tms = []
    for (let s = 0; s < 4; s++) for (const i of [11, 21]) for (let k = 0; k < 3; k++) { const m = this.mesh(tie, (tms[s] ??= tm.clone()), 0, 0, 0, true); this.ties.push({ m, a: s * 4 + k, b: s * 4 + k + 1, i }) }
    // always in the blended pass, drawn first, so fading never rebuilds a shader mid-fight
    for (const m of [...this.strands.map((s) => s.m), ...this.ties.map((t) => t.m)]) { m.material.transparent = true; m.renderOrder = -1 }
    this.stepRopes(0)
  }
  ropePoint(s, i, out) { const t = -RING + (2 * RING * i) / (this.N - 1), n = RING + s.d[i * 2], y = s.y + s.d[i * 2 + 1] - Math.sin((Math.PI * i) / (this.N - 1)) * 0.012; return s.side === 0 ? out.set(t, y, -n) : s.side === 1 ? out.set(n, y, t) : s.side === 2 ? out.set(-t, y, n) : out.set(-n, y, -t) }
  // Ropes and posts between the camera and the boxers thin out to a trace; `on` is false for shots framed around them.
  fade(cam, t, on, dt) {
    const ease = (M, want) => { const o = M.opacity + (want - M.opacity) * Math.min(1, dt * 6), clear = o < 0.985; M.opacity = clear ? o : want; M.depthWrite = !clear }
    const near = [-cam.z, cam.x, cam.z, -cam.x].map((n) => on && n > RING - 0.05); for (const s of this.strands) ease(s.m.material, near[s.side] ? 0.05 : 1); this.ties.forEach((k) => ease(k.m.material, near[k.a >> 2] ? 0.04 : 1))
    const dx = t.x - cam.x, dz = t.z - cam.z, l = Math.hypot(dx, dz) || 1; for (const p of this.posts) { const x = p.x - cam.x, z = p.z - cam.z, along = (x * dx + z * dz) / l, off = Math.abs(x * dz - z * dx) / l; for (const M of p.mats) ease(M, on && along < l && off < 0.35 + 0.34 * along ? 0.08 : 1) }
  }
  // contacts: [{ x, y, z, r }] body spheres that may lean on the ropes
  stepRopes(dt) {
    const N = this.N, h = 1 / 240, steps = Math.min(8, Math.round(dt / h)), L = this.contacts; this.stress = 0
    for (const s of this.strands) {
      const push = []
      for (const c of L) { const [t, n] = s.side === 0 ? [c.x, -c.z] : s.side === 1 ? [c.z, c.x] : s.side === 2 ? [-c.x, c.z] : [-c.z, -c.x], dy = c.y - s.y, r2 = c.r * c.r - dy * dy; if (r2 > 0) { const out = n + Math.sqrt(r2) - RING; if (out > 0) push.push([t, out, Math.sqrt(r2)]) } }
      if (!push.length && !s.live && dt) continue
      let e = 0
      for (let k = 0; k < steps; k++) {
        for (let i = 1; i < N - 1; i++) for (let c = 0; c < 2; c++) { const j = i * 2 + c; s.v[j] += ((s.d[j - 2] + s.d[j + 2] - 2 * s.d[j]) * 9000 - s.d[j] * 60 - s.v[j] * 5.5) * h }
        for (let i = 1; i < N - 1; i++) { const t = -RING + (2 * RING * i) / (N - 1); for (let c = 0; c < 2; c++) s.d[i * 2 + c] += s.v[i * 2 + c] * h; for (const [ct, out, r] of push) { const f = 1 - ((t - ct) / Math.max(0.12, r)) ** 2; if (f > 0) { const want = out - (1 - Math.sqrt(f)) * r * 0.5; if (s.d[i * 2] < want) { s.d[i * 2] = want; s.v[i * 2] = Math.max(0, s.v[i * 2]); s.d[i * 2 + 1] -= want * 0.02 } } } }
      }
      for (let i = 0; i < N * 2; i++) e += Math.abs(s.v[i]) + Math.abs(s.d[i]); s.live = e > 0.02; this.stress = Math.max(this.stress, ...push.map((p) => p[1])); this.skinRope(s)
    }
    const a = new V(), b = new V(); for (const t of this.ties) { this.ropePoint(this.strands[t.a], t.i, a); this.ropePoint(this.strands[t.b], t.i, b); t.m.position.copy(a).lerp(b, 0.5); t.m.scale.y = a.distanceTo(b); t.m.quaternion.setFromUnitVectors(new V(0, 1, 0), b.sub(a).normalize()) }
  }
  skinRope(s) {
    const N = this.N, R = 7, p = new V(), q = new V(), a = new V(), t = new V(), u = new V(), w = new V(), up = new V(0, 1, 0), P = s.g.attributes.position, M = s.g.attributes.normal
    for (let i = 0; i < N; i++) { this.ropePoint(s, i, p); this.ropePoint(s, Math.min(N - 1, i + 1), q); this.ropePoint(s, Math.max(0, i - 1), a); t.copy(q).sub(a).normalize(); u.crossVectors(up, t).normalize(); w.crossVectors(t, u); for (let j = 0; j < R; j++) { const k = (j / (R - 1)) * Math.PI * 2, c = Math.cos(k), n = Math.sin(k), x = u.x * c + w.x * n, y = u.y * c + w.y * n, z = u.z * c + w.z * n; M.setXYZ(i * R + j, x, y, z); P.setXYZ(i * R + j, p.x + x * 0.021, p.y + y * 0.021, p.z + z * 0.021) } }
    P.needsUpdate = M.needsUpdate = true
  }
  frame() {
    const metal = std('metal', 2, { metalness: 0.9, color: 0x8a8f98 }), dark = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.55, metalness: 0.7 })
    const pads = [[-1, -1, '#9d141b', 'RED'], [1, 1, '#152e6e', 'BLUE'], [1, -1, '#d9d7d1', ''], [-1, 1, '#d9d7d1', '']]
    this.posts = []; for (const [sx, sz, c] of pads) {
      const iron = dark.clone(), steel = metal.clone()
      this.mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.75, 18), iron, sx * POST, 0.25, sz * POST, true)
      const art = board(256, 1024, (g, w, h) => { g.fillStyle = c; g.fillRect(0, 0, w, h); g.save(); g.translate(w / 2, h / 2); g.rotate(-Math.PI / 2); label(g, 'BRASSWELL', 0, 6, 150, c === '#d9d7d1' ? '#1b2742' : '#f1ede4', 900, 8); g.restore() })
      const shape = new THREE.Shape(); const w = 0.13, d = 0.07, r = 0.04; shape.moveTo(-w + r, -d); shape.lineTo(w - r, -d); shape.quadraticCurveTo(w, -d, w, -d + r); shape.lineTo(w, d - r); shape.quadraticCurveTo(w, d, w - r, d); shape.lineTo(-w + r, d); shape.quadraticCurveTo(-w, d, -w, d - r); shape.lineTo(-w, -d + r); shape.quadraticCurveTo(-w, -d, -w + r, -d)
      const g = new THREE.ExtrudeGeometry(shape, { depth: 1.22, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 5 }); g.rotateX(-Math.PI / 2); g.translate(0, 0.3, 0); const P = g.attributes.position, U = g.attributes.uv; for (let i = 0; i < P.count; i++) U.setXY(i, P.getX(i) / 0.28 + 0.5, (P.getY(i) - 0.3) / 1.22)
      const pad = this.mesh(g, new THREE.MeshPhysicalMaterial({ map: art, roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.3, normalMap: tex('vinyl', 'nor', 2) }), sx * (POST - 0.13), 0, sz * (POST - 0.13), true); pad.rotation.y = Math.atan2(-sx, -sz); this.posts.push({ x: sx * POST, z: sz * POST, mats: [iron, steel, pad.material] }); for (const M of [iron, steel, pad.material]) M.transparent = true
      for (const y of ROPES) { const b = this.mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.36, 8), steel, sx * (POST - 0.1), y, sz * (POST - 0.1), true); b.rotation.set(Math.PI / 2, 0, 0); b.rotation.order = 'YXZ'; b.rotation.y = Math.atan2(sx, sz) }
    }
    // apron
    const skirt = (t, c) => board(2048, 320, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, c); l.addColorStop(1, '#05070c'); g.fillStyle = l; g.fillRect(0, 0, w, h); label(g, t[0], w * 0.5, h * 0.46, 150, '#f2efe8', 900, 14); label(g, t[1], w * 0.16, h * 0.46, 70, '#d9b25c', 800, 6); label(g, t[1], w * 0.84, h * 0.46, 70, '#d9b25c', 800, 6) })
    for (let i = 0; i < 4; i++) { const m = this.mesh(new THREE.PlaneGeometry(EDGE * 2, -FLOOR), new THREE.MeshStandardMaterial({ map: skirt(i % 2 ? ['NORTHLINE', 'LIVE'] : ['BRASSWELL', 'FIGHT NIGHT'], i % 2 ? '#101a35' : '#1a0b0d'), roughness: 0.7, emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0 }), 0, FLOOR / 2, 0); m.rotation.y = (i * Math.PI) / 2; m.translateZ(EDGE) }
    this.mesh(new THREE.BoxGeometry(EDGE * 2 + 0.03, 0.07, EDGE * 2 + 0.03), new THREE.MeshStandardMaterial({ color: 0x10131b, roughness: 0.6 }), 0, -0.045, 0)
    // corner stools live outside the ropes until needed
    this.stools = {}; for (const [k, sx, sz] of [['red', -1, -1], ['blue', 1, 1]]) { const s = new THREE.Group(), seat = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.18, 0.05, 28), new THREE.MeshStandardMaterial({ color: k === 'red' ? 0x7c1217 : 0x142a63, roughness: 0.45 })); seat.position.y = 0.47; s.add(seat); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + 0.78, l = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.47, 8), metal); l.position.set(Math.cos(a) * 0.15, 0.235, Math.sin(a) * 0.15); s.add(l) } s.traverse((o) => { o.castShadow = true }); s.position.set(sx * 2.42, 0, sz * 2.42); s.visible = false; this.group.add(s); this.stools[k] = s }
    // lighting truss
    const bars = [], R = 3.6, bar = (a, b, r = 0.028) => { const g = new THREE.CylinderGeometry(r, r, a.distanceTo(b), 6), m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), b.clone().sub(a).normalize())); m.setPosition(a.clone().lerp(b, 0.5)); bars.push(g.applyMatrix4(m)) }
    for (let s = 0; s < 4; s++) { const rot = (x, y, z) => new V(x, y, z).applyAxisAngle(new V(0, 1, 0), (s * Math.PI) / 2); for (const [y, z] of [[6.5, R - 0.17], [6.5, R + 0.17], [6.84, R]]) bar(rot(-R - 0.2, y, z), rot(R + 0.2, y, z)); for (let i = 0; i < 14; i++) { const x = -R + (i * 2 * R) / 14, x2 = x + R / 14; bar(rot(x, 6.5, R - 0.17), rot(x2, 6.84, R), 0.012); bar(rot(x2, 6.84, R), rot(x + (2 * R) / 14, 6.5, R + 0.17), 0.012) } }
    this.mesh(mergeGeometries(bars), metal)
    const cans = [], lens = []; for (let s = 0; s < 4; s++) for (let i = 0; i < 7; i++) { const p = new V(-3 + i, 6.2, R).applyAxisAngle(new V(0, 1, 0), (s * Math.PI) / 2), aim = new V(p.x * 0.12, 0, p.z * 0.12).sub(p).normalize(), m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new V(0, -1, 0), aim)); m.setPosition(p); cans.push(new THREE.CylinderGeometry(0.13, 0.17, 0.42, 16, 1, true).applyMatrix4(m)); lens.push(new THREE.CircleGeometry(0.15, 20).rotateX(Math.PI / 2).translate(0, -0.18, 0).applyMatrix4(m)) }
    this.mesh(mergeGeometries(cans), Object.assign(dark.clone(), { side: THREE.DoubleSide })); this.lens = this.mesh(mergeGeometries(lens), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.95, 0.86).multiplyScalar(24) }))
  }
  hall() {
    const f = this.mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), std('concrete', 14, { color: 0x555a66 }), 0, FLOOR, 0); f.receiveShadow = false
    const led = (t, c) => { const x = board(2048, 128, (g, w, h) => { g.fillStyle = '#04060c'; g.fillRect(0, 0, w, h); const l = g.createLinearGradient(0, 0, w, 0); l.addColorStop(0, c); l.addColorStop(0.5, '#0a1020'); l.addColorStop(1, c); g.fillStyle = l; g.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) label(g, t[i % t.length], (i + 0.5) * (w / 4), h * 0.54, 74, '#eef3ff', 800, 8) }); return new THREE.MeshBasicMaterial({ map: x, color: new THREE.Color(1, 1, 1).multiplyScalar(0.55) }) }
    // ringside tables and LED boards, leaving the aisle (−x side) open
    const cloth = new THREE.MeshStandardMaterial({ color: 0x0d1018, roughness: 0.9 }), mats = [led(['BRASSWELL', 'NORTHLINE'], '#0f2f7a'), led(['FIGHT NIGHT', 'KINGSWAY'], '#5a0f18')]
    for (let i = 0; i < 4; i++) for (const s of i === 3 ? [-1, 1] : [0]) { const L = i === 3 ? 2.7 : 8, o = new THREE.Group(); o.rotation.y = (i * Math.PI) / 2; const t = new THREE.Mesh(new THREE.BoxGeometry(L, 0.76, 0.6), cloth); t.position.set(s * 3.1, FLOOR + 0.38, 5.35); const b = new THREE.Mesh(new THREE.PlaneGeometry(L, 0.5), mats[i % 2]); b.position.set(s * 3.1, FLOOR + 0.42, 5.04); b.rotation.y = Math.PI; o.add(t, b); this.group.add(o) }
    // hanging screens
    this.screen = document.createElement('canvas'); this.screen.width = 1024; this.screen.height = 512; this.screenTex = new THREE.CanvasTexture(this.screen); this.screenTex.colorSpace = THREE.SRGBColorSpace
    const sm = new THREE.MeshBasicMaterial({ map: this.screenTex, color: new THREE.Color(1, 1, 1).multiplyScalar(1.1) }), back = new THREE.MeshStandardMaterial({ color: 0x07080b, roughness: 0.8 })
    for (const [x, y, z, r, w] of [[0, 6.4, -15.5, 0, 9], [15.5, 6.4, 0, -Math.PI / 2, 9], [-15.5, 6.4, 0, Math.PI / 2, 9], [0, 6.4, 15.5, Math.PI, 9]]) { const m = this.mesh(new THREE.PlaneGeometry(w, w / 2), sm, x, y, z); m.rotation.y = r; const b = this.mesh(new THREE.BoxGeometry(w + 0.3, w / 2 + 0.3, 0.2), back, x * 1.01, y, z * 1.01); b.rotation.y = r }
    // the entrance: a lit portal at the end of the aisle
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.55, 1.2) }); this.portal = glow; for (const [y, z, h, d] of [[1.2, -1.75, 4.6, 0.12], [1.2, 1.75, 4.6, 0.12], [3.5, 0, 0.12, 3.62]]) this.mesh(new THREE.BoxGeometry(0.12, h, d), glow, -14.2, y + FLOOR * 0, z)
    this.mesh(new THREE.PlaneGeometry(10.6, 1.9).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x14161d, roughness: 0.4 }), -8.9, FLOOR + 0.012, 0)
    // steps up to the apron on the aisle side
    for (let i = 0; i < 4; i++) this.mesh(new THREE.BoxGeometry(0.3, ((4 - i) * -FLOOR) / 4 - 0.02, 1.1), cloth, -EDGE - 0.16 - i * 0.3, FLOOR + ((4 - i) * -FLOOR) / 8, 0)
    const wall = new THREE.MeshStandardMaterial({ color: 0x0a0d15, roughness: 1, side: THREE.BackSide }); this.mesh(new THREE.CylinderGeometry(21, 21, 14, 48, 1, true), wall, 0, 5, 0)
    this.setScreen('BRASSWELL', 'FIGHT NIGHT')
  }
  setScreen(a, b, c = '#d9b25c') { const g = this.screen.getContext('2d'), w = 1024, h = 512, l = g.createLinearGradient(0, 0, w, h); l.addColorStop(0, '#0a1a44'); l.addColorStop(0.5, '#05070f'); l.addColorStop(1, '#4a0c14'); g.fillStyle = l; g.fillRect(0, 0, w, h); label(g, a, w / 2, h * 0.42, Math.min(190, 1500 / Math.max(6, a.length)), '#f4f1ea', 900, 6); label(g, b, w / 2, h * 0.72, Math.min(78, 1150 / b.length), c, 800, 14); this.screenTex.needsUpdate = true }
  update(dt, renderer) { this.stepRopes(dt); this.drawMarks(renderer) }
}
