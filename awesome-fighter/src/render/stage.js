// Stages are dioramas: flat painted layers standing at real depths, so the camera gives them true parallax.
import * as THREE from 'three'
import { Ink, MAT, rgb, shade } from './ink.js'
import { STAGES } from './stages/index.js'

const VS = `attribute vec2 nrm; attribute vec4 tint; attribute float mat; varying vec2 vN; varying vec4 vC; varying float vM; varying vec3 vP; void main(){ vN = nrm; vC = tint; vM = mat; vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`
const FS = `varying vec2 vN; varying vec4 vC; varying float vM; varying vec3 vP; uniform vec3 uFog, uShadeC, uL, uMul; uniform float uFogK, uDark, uTime, uWet; uniform vec4 uHot;
  void main(){ vec3 c = pow(vC.rgb, vec3(2.2)); float a = vC.a; if (vM < 2.5) { float r2 = min(0.98, dot(vN, vN)); vec3 n = vec3(vN, sqrt(1.0 - r2)); float d = dot(n, uL), aa = max(fwidth(d), 0.02); c = mix(c * uShadeC, c, smoothstep(0.4 - aa, 0.4 + aa, d)); }
    float far = max(0.0, -vP.z); if (vM < 3.5) { c = mix(c, uFog, 1.0 - exp(-far * uFogK)); vec2 q = uHot.xy - vP.xy; c += c * vec3(1.6, 1.1, 0.6) * uHot.z * smoothstep(420.0, 0.0, length(q)) * smoothstep(700.0, 0.0, far); } else c *= 1.9;
    c *= uMul; float g = dot(c, vec3(0.3, 0.6, 0.1)); c = mix(vec3(g) * vec3(0.5, 0.45, 0.8), c, 0.35 + 0.65 * uDark) * uDark; gl_FragColor = vec4(c, a); }`
export class Stage {
  constructor(scene, id, { detail = 1 } = {}) { this.scene = scene; this.id = id; this.def = STAGES[id]; this.detail = detail; this.area = -1; this.L = []; this.t = 0; this.dark = 1; this.mood = 0; this.uni = { uFog: { value: new THREE.Vector3() }, uShadeC: { value: new THREE.Vector3() }, uL: { value: new THREE.Vector3(0.4, 0.7, 0.6).normalize() }, uMul: { value: new THREE.Vector3(1, 1, 1) }, uFogK: { value: 0.0003 }, uDark: { value: 1 }, uTime: { value: 0 }, uWet: { value: 0 }, uHot: { value: new THREE.Vector4() } }; this.set(0) }
  mat(add) { return new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: this.uni, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, ...(add ? { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor } : {}) }) }
  // order runs back to front; the fighters stand between 0..99 and 101..
  layer(order, draw, { live = false, add = false, max = 30000 } = {}) { const ink = new Brush(live ? Math.min(max, 16000) : max), mesh = new THREE.Mesh(ink.geo, this.mat(add)); mesh.frustumCulled = false; mesh.renderOrder = order; ink.w = 1.6; ink.st = this; if (!live) { draw(ink, 0, this); ink.end() } this.scene.add(mesh); this.L.push({ ink, mesh, draw, live }) }
  set(area) {
    if (area === this.area) return; this.area = area; this.wipe(); const a = this.def.areas[Math.min(area, this.def.areas.length - 1)], v = (h) => rgb(h).map((c) => (c / 255) ** 2.2); this.look = a; this.uni.uFog.value.set(...v(a.fog)); this.uni.uFogK.value = a.fogK; this.uni.uShadeC.value.set(...(a.shade ?? [0.4, 0.38, 0.6])); this.seed = 7; a.build(this)
  }
  r() { this.seed = (this.seed * 16807) % 2147483647; return (this.seed - 1) / 2147483646 }
  tick(round = 0) { this.t++; const m = this.look.moods?.[Math.min(round, this.look.moods.length - 1)]; if (m) { const v = this.uni.uMul.value; v.x += (m[0] - v.x) * 0.02; v.y += (m[1] - v.y) * 0.02; v.z += (m[2] - v.z) * 0.02 } this.uni.uHot.value.z *= 0.85 }
  draw() { this.uni.uDark.value = this.dark; this.uni.uTime.value = this.t / 60; for (const l of this.L) if (l.live) { l.ink.begin(); l.ink.w = 1.6; l.draw(l.ink, this.t, this); l.ink.end() } }
  flash(x, y, k) { this.uni.uHot.value.set(x, y, k, 0) }
  wipe() { for (const l of this.L) { this.scene.remove(l.mesh); l.ink.geo.dispose(); l.mesh.material.dispose() } this.L = [] }
  dispose() { this.wipe() }
}
// brushes for scenery: gradients, floors that recede, lights, people
export class Brush extends Ink {
  quad(x0, y0, x1, y1, top, bot = top, { mat = MAT.flat, a = 1, b = a } = {}) { const T = rgb(top), B = rgb(bot), v = [this.vert(x0, y0, 0, 0, B, mat, b), this.vert(x1, y0, 0, 0, B, mat, b), this.vert(x1, y1, 0, 0, T, mat, a), this.vert(x0, y1, 0, 0, T, mat, a)]; this.tri(v[0], v[1], v[2]); this.tri(v[0], v[2], v[3]) }
  // a four-cornered piece of floor or ceiling between two depths
  deck(x0, x1, z0, z1, y, near, far = near, { mat = MAT.flat, a = 1, b = a, sk = 0 } = {}) { const N = rgb(near), F = rgb(far), z = this.z, V = (x, zz, c, al) => { this.z = zz; return this.vert(x, y, 0, 0, c, mat, al) }, v = [V(x0, z0, N, a), V(x1, z0, N, a), V(x1 + sk, z1, F, b), V(x0 + sk, z1, F, b)]; this.z = z; this.tri(v[0], v[1], v[2]); this.tri(v[0], v[2], v[3]) }
  // any flat outline, given in order
  poly(p, col, o = {}) { this.blob(p, col, { sharp: true, mat: MAT.flat, puff: 0, ...o }) }
  box(x, y, w, h, col, { edge = -0.35, line = 1.4, lit = 0.18 } = {}) { this.quad(x - line, y - line, x + w + line, y + h + line, shade(col, -0.75)); this.quad(x, y, x + w, y + h, shade(col, lit * 0.4), shade(col, edge * 0.5)); this.quad(x, y, x + w * 0.16, y + h, shade(col, lit), shade(col, lit * 0.5)); this.quad(x + w * 0.86, y, x + w, y + h, shade(col, edge)) }
  halo(x, y, r, col, a = 0.5, ry = r) { const c = rgb(col), o = this.vert(x, y, 0, 0, c, MAT.glow, a); let f = -1, p = -1; for (let i = 0; i < 20; i++) { const t = (i / 20) * Math.PI * 2, v = this.vert(x + Math.cos(t) * r, y + Math.sin(t) * ry, 0, 0, c, MAT.glow, 0); if (i) this.tri(o, p, v); else f = v; p = v } this.tri(o, p, f) }
  beam(x, y, w0, x1, y1, w1, col, a = 0.3) { const c = rgb(col), v = [this.vert(x - w0, y, 0, 0, c, MAT.glow, a), this.vert(x + w0, y, 0, 0, c, MAT.glow, a), this.vert(x1 + w1, y1, 0, 0, c, MAT.glow, 0), this.vert(x1 - w1, y1, 0, 0, c, MAT.glow, 0)]; this.tri(v[0], v[1], v[2]); this.tri(v[0], v[2], v[3]) }
  // an onlooker, bobbing to the fight. h is height, m is excitement 0..1
  person(x, y, h, i, t, m, cols) {
    const u = h / 100, c = shade(cols[i % cols.length], -0.34), sk = ['#c98d62', '#8a5a3c', '#e8bd98', '#5b3a28', '#d8a47c'].map((s) => shade(s, -0.3))[(i * 7) % 5], hair = ['#1c1620', '#4a2c1c', '#8a8f9c', '#c89a4a', '#2c3a58'][(i * 3) % 5], ph = i * 1.7, hop = Math.max(0, Math.sin(t * (0.1 + (i % 3) * 0.02) + ph)) * (2 + m * 13) * u, Y = y + hop, up = m > 0.45 && (i + Math.floor(t / 40)) % 3 !== 0, w = (13 + (i % 4) * 2) * u, sway = Math.sin(t * 0.05 + ph) * 2 * u
    const arm = (s) => { const ax = x + s * w * 0.9 + sway, ay = Y + 72 * u, wv = Math.sin(t * 0.25 + ph + s) * 6 * u; const e = up ? [x + s * w * 1.5 + sway, Y + 92 * u] : [x + s * w * 1.35, Y + 54 * u], q = up ? [x + s * w * 1.3 + wv, Y + 118 * u] : [x + s * w * 0.9, Y + 38 * u]; this.tube([[ax, ay], e, q], () => 4.4 * u, up ? sk : c, { mat: MAT.cloth }) }
    this.group(() => { arm(-1); arm(1); this.tube([[x, y - 8 * u], [x + sway * 0.6, Y + 40 * u], [x + sway, Y + 74 * u]], (q) => w * (0.86 + 0.2 * Math.sin(q * 2.6)), c, { mat: MAT.cloth }); this.ell(x + sway * 1.3, Y + 93 * u, 10.5 * u, 12 * u, 0, sk, { mat: MAT.skin }); this.blob([[x - 11 * u + sway * 1.3, Y + 92 * u], [x - 9 * u + sway * 1.3, Y + 106 * u], [x + 9 * u + sway * 1.3, Y + 107 * u], [x + 11 * u + sway * 1.3, Y + 96 * u], [x + 3 * u + sway * 1.3, Y + 101 * u]], hair, { n: 3 }) }, 1.5 * u + 0.4)
  }
}
export { MAT, rgb, shade }
