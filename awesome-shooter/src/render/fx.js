import * as THREE from 'three'
import { shape } from './geo.js'
import { U } from './ink.js'
import { J, along, limb } from './batch.js'

// Everything that flies, splashes, flashes or lies around afterwards. None of it feeds back into the rules.
const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a)), pick = (l) => l[Math.floor(Math.random() * l.length)]
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
export const BLOOD = [0.62, 0.012, 0.03], PINK = [3.2, 0.5, 1.7], FIRE = [2.6, 1.05, 0.22]
export function defineFx(B) {
  B.define('fx.drop', shape((s) => s.ball(1, '#fff', { d: 1 })), 'ink', { outline: false })
  B.define('fx.spark', shape((s) => s.box(1, 1, 1, '#fff', { r: 0.2 })), 'glow')
  B.define('fx.puff', shape((s) => s.ball(1, '#fff', { d: 1 }).ball(0.7, '#fff', { at: [0.6, 0.3, 0.1], d: 1 }).ball(0.65, '#fff', { at: [-0.5, 0.35, 0.3], d: 1 })), 'glow', { outline: true })
  B.define('fx.smoke', shape((s) => s.ball(1, '#fff', { d: 1 }).ball(0.7, '#fff', { at: [0.6, 0.3, 0.1], d: 1 }).ball(0.65, '#fff', { at: [-0.5, 0.35, 0.3], d: 1 })), 'ink')
  B.define('fx.star', shape((s) => { for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283; s.cone(0.22, 1.1, '#fff', { at: [Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0], rot: [0, 0, a - Math.PI / 2], n: 4 }) } s.ball(0.42, '#fff', { d: 1 }) }), 'glow')
  B.define('fx.ring', new THREE.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2).toNonIndexed(), 'add')
  B.define('fx.seg', shape((s) => s.cyl(1, 1, 1, '#fff', { at: [0, 0.5, 0], n: 6 })), 'glow')
  B.define('fx.link', shape((s) => s.ring(0.5, 0.16, '#cfd4e6', { n: 8, k: 4, scale: [0.7, 1.4, 1] })))
  B.define('gore.chunk', shape((s) => s.rock(1, '#b3122a').box(0.5, 1.5, 0.45, '#f0e2c4', { at: [0.3, 0.2, 0.1], rot: [0.4, 0, 0.7], r: 0.1 })))
  B.define('gore.eye', shape((s) => s.ball(1, '#fff6e4', { d: 2 }).ball(0.45, '#1a0d14', { at: [0, 0, -0.72], d: 1 })))
  B.define('gore.rib', shape((s) => s.ring(1, 0.16, '#f0e2c4', { arc: 2.6, n: 8, k: 4 })))
  B.define('gore.wound', shape((s) => { s.ball(0.17, '#8d0c1e', { scale: [1, 0.4, 1], d: 1 }).ball(0.1, '#2c0410', { at: [0, 0.05, 0], scale: [1, 0.35, 1], d: 1 }); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; s.cone(0.05, 0.16, '#d2163a', { at: [Math.cos(a) * 0.16, 0.03, Math.sin(a) * 0.16], rot: [Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2], n: 3 }) } }))
  B.define('gore.stump', shape((s) => s.cyl(0.13, 0.15, 0.12, '#a50f26', { n: 9 }).cyl(0.05, 0.05, 0.22, '#f0e2c4', { at: [0, 0.08, 0], n: 6 }).ring(0.12, 0.03, '#e02448', { at: [0, 0.06, 0], rot: [1.57, 0, 0], n: 9, k: 4 })))
  B.define('shot.orb', shape((s) => s.ball(1, '#ffffff', { d: 3, smooth: true })), 'orb'); B.define('shot.tail', shape((s) => s.ball(1, '#ffffff', { d: 1 })), 'glow')
  B.define('shot.shell', shape((s) => { s.ball(1, '#ff2f9a', { d: 1, glow: 1.5 }); for (let i = 0; i < 8; i++) s.cone(0.3, 0.9, '#ff2f9a', { at: [pick([-1, 1]) * 0.6, pick([-1, 1]) * 0.6, pick([-1, 1]) * 0.6].map((v) => v * rnd(0.7, 1.2)), glow: 1.5, n: 4 }) }), 'glow', { outline: true })
  B.define('shot.rocket', shape((s) => s.cyl(0.13, 0.13, 0.62, '#c9b27a', { rot: [Math.PI / 2, 0, 0], n: 10 }).cone(0.14, 0.32, '#e23a1e', { at: [0, 0, -0.46], rot: [-Math.PI / 2, 0, 0], n: 10 }).ring(0.15, 0.035, '#3a3340', { at: [0, 0, 0.1] }).box(0.5, 0.04, 0.2, '#3a3340', { at: [0, 0, 0.3], r: 0.01 }).box(0.04, 0.5, 0.2, '#3a3340', { at: [0, 0, 0.3], r: 0.01 })))
  B.define('shot.spike', shape((s) => s.cone(0.06, 0.8, '#fff2c8', { rot: [-Math.PI / 2, 0, 0], n: 4, glow: 1.8 })), 'glow')
  B.define('shot.coil', shape((s) => { s.ball(0.15, '#8fe9ff', { d: 1, glow: 2.2 }); for (let i = 0; i < 3; i++) s.ring(0.24, 0.035, '#3a4a6a', { rot: [i, i * 1.3, 0], n: 12, k: 4 }) }))
  B.define('shot.choir', shape((s) => { s.ball(0.55, '#fff4c4', { d: 2, glow: 3 }); for (let i = 0; i < 4; i++) s.ring(0.85 + i * 0.2, 0.05, '#ffd25a', { rot: [i * 0.8, i * 1.7, 0], n: 22, k: 4, glow: 2 }) }), 'glow')
  B.define('shot.well', shape((s) => s.ball(0.6, '#160a24', { d: 2 }).ring(0.95, 0.07, '#b07bff', { rot: [1.2, 0.2, 0], n: 24, k: 4, glow: 2.2 }).ring(1.25, 0.05, '#b07bff', { rot: [1.5, -0.4, 0], n: 24, k: 4, glow: 1.8 })))
  B.define('shot.flame', shape((s) => s.ball(1, '#ff8a2a', { d: 1, glow: 2 })), 'glow', { outline: true })
}

const SPLAT_V = 'attribute vec4 aS; varying vec2 vU; varying vec4 vS; varying float vD; varying vec3 vP; void main(){ vU = position.xy * 2.0; vS = aS; vec4 p = instanceMatrix * vec4(position, 1.0); vP = p.xyz; vec4 v = viewMatrix * p; vD = -v.z; gl_Position = projectionMatrix * v; gl_Position.z -= 0.0006 * gl_Position.w; }'
const SPLAT_F = `varying vec2 vU; varying vec4 vS; varying float vD; varying vec3 vP; uniform vec3 uInk, uFog; uniform vec2 uFogD; uniform float uTime;
  float h(float n){ return fract(sin(n * 127.1 + vS.x * 311.7) * 43758.5453); }
  float blob(vec2 p, float r){ float a = atan(p.y, p.x), w = 0.0; for (int i = 1; i < 6; i++) w += sin(a * float(i * 2 + 1) + h(float(i)) * 6.28) * h(float(i) + 9.0) / float(i + 1); return length(p) - r * (0.72 + 0.32 * w); }
  void main(){ float d = 9.0; vec3 c;
    if (vS.y < 0.5) { d = blob(vU, 0.5); for (int i = 0; i < 7; i++) { float a = h(float(i) + 20.0) * 6.28, R = 0.5 + h(float(i) + 30.0) * 0.42; d = min(d, length((vU - vec2(cos(a), sin(a)) * R) * vec2(1.0, 1.0)) - 0.03 - 0.07 * h(float(i) + 40.0)); } c = vec3(0.40, 0.006, 0.022); }
    else if (vS.y < 1.5) { d = blob(vU, 0.42); c = uInk * 0.7; }
    else { d = length(vU) - 0.13; c = uInk; }
    float g = smoothstep(0.0, 0.25, vS.z), w = max(fwidth(d), 0.006); d += (1.0 - g) * 0.6; if (d > 0.0) discard; c = mix(c * (d > -0.09 && vS.y < 0.5 ? 1.7 : 1.0), uInk, smoothstep(-0.035 - w, -0.03, d) * 0.75);
    gl_FragColor = vec4(mix(c, uFog, smoothstep(uFogD.x, uFogD.y, vD)), 1.0); }`
class Decals {
  constructor(scene, cap = 420) {
    const g = new THREE.PlaneGeometry(1, 1); this.a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); g.setAttribute('aS', this.a)
    this.m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: { ...U }, vertexShader: SPLAT_V, fragmentShader: SPLAT_F, side: THREE.DoubleSide }), cap); this.m.frustumCulled = false; this.m.renderOrder = 1; this.m.count = 0; this.n = 0; this.cap = cap; this.fresh = []; scene.add(this.m)
    this.o = new THREE.Object3D()
  }
  add(p, n, size, kind = 0) { const i = this.n++ % this.cap, o = this.o; o.position.set(p[0] + n[0] * 0.012, p[1] + n[1] * 0.012, p[2] + n[2] * 0.012); o.up.set(0, Math.abs(n[1]) > 0.9 ? 0 : 1, Math.abs(n[1]) > 0.9 ? 1 : 0); o.lookAt(p[0] + n[0], p[1] + n[1], p[2] + n[2]); o.rotateZ(rnd(6.28)); o.scale.setScalar(size); o.updateMatrix(); this.m.setMatrixAt(i, o.matrix); this.a.setXYZW(i, rnd(), kind, 0, 0); this.m.count = Math.min(this.cap, this.n); this.m.instanceMatrix.needsUpdate = true; this.a.needsUpdate = true; this.fresh.push(i) }
  update(dt) { if (!this.fresh.length) return; this.fresh = this.fresh.filter((i) => { const v = Math.min(0.26, this.a.getZ(i) + dt * 1.6); this.a.setZ(i, v); return v < 0.26 }); this.a.needsUpdate = true }
}

export class Fx {
  constructor(scene, w, opt) { this.w = w; this.opt = opt; this.parts = []; this.gibs = []; this.flashes = []; this.lines = []; this.bodies = []; this.rings = []; this.drips = []; this.decals = new Decals(scene); this.shake = 0; this.sh = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U }, vertexShader: 'varying vec2 u; void main(){ u = uv * 2.0 - 1.0; vec4 p = viewMatrix * instanceMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_Position.z -= 0.0004 * gl_Position.w; }', fragmentShader: 'varying vec2 u; uniform vec3 uInk; void main(){ gl_FragColor = vec4(uInk, 0.62 * smoothstep(1.0, 0.86, length(u))); }' }), 80); this.sh.frustumCulled = false; this.sh.count = 0; scene.add(this.sh); this.m4 = new THREE.Matrix4() }
  p(key, pos, vel, o = {}) { if (this.parts.length > 700) this.parts.shift(); this.parts.push({ key, pos: [...pos], vel, t: 0, life: 0.5, size: 0.1, grav: 0, col: [1, 1, 1], drag: 0, spin: rnd(6.28), ...o }) }
  flash(p, c, k = 1, r = 9, life = 0.12) { this.flashes.push({ p, c, k, r, t: 0, life }) }
  line(a, b, c, w = 0.03, life = 0.09, o = {}) { this.lines.push({ a, b, c, w, t: 0, life, ...o }) }
  jolt(k, pos) { const c = this.w.player.pos, d = pos ? Math.hypot(pos[0] - c[0], pos[1] - c[1], pos[2] - c[2]) : 0; this.shake = Math.min(1.2, this.shake + k * Math.max(0, 1 - d / 34)) }

  blood(pos, dir, n = 8, k = 1) {
    if (!this.opt.blood) { this.sparks(pos, dir, Math.min(5, n), [1.6, 1.5, 1.4]); return }
    for (let i = 0; i < n; i++) { const s = rnd(3, 11) * k; this.p('fx.drop', pos, [dir[0] * s + rnd(-3, 3) * k, dir[1] * s + rnd(0, 5) * k, dir[2] * s + rnd(-3, 3) * k], { life: rnd(0.5, 1.1), size: rnd(0.025, 0.075) * (0.7 + k * 0.4), grav: 24, col: BLOOD, stretch: 0.035, splat: rnd() < 0.45 ? rnd(0.35, 0.95) * k : 0 }) }
  }
  sparks(pos, n, count = 6, col = FIRE, k = 1) { for (let i = 0; i < count; i++) this.p('fx.spark', pos, [n[0] * rnd(3, 9) * k + rnd(-4, 4), n[1] * rnd(3, 9) * k + rnd(-2, 5), n[2] * rnd(3, 9) * k + rnd(-4, 4)], { life: rnd(0.12, 0.4), size: rnd(0.012, 0.03), grav: 16, col, stretch: 0.05 }) }
  splatter(pos, dir, size = 1.6, n = 3) { if (!this.opt.blood) return; for (let i = 0; i < n; i++) { const d = i === 0 ? [0, -1, 0] : [dir[0] + rnd(-0.6, 0.6), dir[1] + rnd(-0.7, 0.3), dir[2] + rnd(-0.6, 0.6)], l = Math.hypot(...d) || 1, h = this.w.coll.raycast(pos, d.map((v) => v / l), 9); if (h && h.solid.active && !h.solid.dynamic) this.decals.add(add(pos, d.map((v) => v / l), h.t), h.normal, size * rnd(0.7, 1.3)) } }
  boom(pos, r, look = 'fire') {
    const C = { fire: [[3, 2.4, 1.4], [2.6, 1.05, 0.2], [1.2, 0.2, 0.05]], big: [[3, 2.6, 1.8], [2.8, 1.2, 0.2], [1.3, 0.22, 0.05]], pink: [[3, 2.6, 2.8], [2.8, 0.4, 1.5], [0.9, 0.06, 0.5]], void: [[2, 1.6, 3], [0.9, 0.4, 2.2], [0.1, 0.03, 0.25]], choir: [[3, 2.9, 2.2], [2.8, 2, 0.6], [1.6, 0.7, 0.1]] }[look]
    this.flash(pos, C[1].map((v) => v * 0.8), 1.5, r * 3.2, 0.28); this.jolt(0.32 + r * 0.05, pos)
    this.p('fx.star', pos, [0, 0, 0], { life: 0.1, size: r * 0.55, col: C[0], face: true, grow: 1.6 })
    for (let i = 0; i < 9 + r; i++) { const d = [rnd(-1, 1), rnd(-0.4, 1), rnd(-1, 1)], s = rnd(0.5, 1) * r * 2.3; this.p('fx.puff', add(pos, d, r * 0.15), d.map((v) => v * s), { life: rnd(0.28, 0.6), size: r * rnd(0.12, 0.24), col: C[1], col2: C[2], drag: 5, puff: true }) }
    for (let i = 0; i < 6; i++) { const d = [rnd(-1, 1), rnd(0.2, 1), rnd(-1, 1)]; this.p('fx.smoke', add(pos, d, r * 0.3), d.map((v) => v * rnd(1, 3)), { life: rnd(0.7, 1.3), size: r * rnd(0.1, 0.2), col: [0.09, 0.075, 0.11], drag: 2, puff: true, rise: 2.4 }) }
    this.sparks(pos, [0, 1, 0], 16, C[1], 1.6); this.rings.push({ p: pos, t: 0, life: 0.3, r: r * 1.15, c: C[1].map((v) => v * 0.5) })
    const h = this.w.coll.raycast(add(pos, [0, 0.2, 0]), [0, -1, 0], 3); if (h && !h.solid.dynamic) this.decals.add(add(pos, [0, 0.2 - h.t, 0]), h.normal, r * 0.95, 1)
  }

  // Tear a monster into the pieces it was drawn with.
  gib(e, dir, force) {
    const c = [e.pos[0], e.pos[1] + e.h * 0.5, e.pos[2]], big = e.def.big ? 1.7 : 1
    for (const [id, key, m] of e.view ?? []) { if (id === '-') continue; this.piece(key, m, [dir[0] * force * rnd(0.3, 1) + rnd(-5, 5), Math.abs(dir[1]) * force * 0.5 + rnd(3, 9), dir[2] * force * rnd(0.3, 1) + rnd(-5, 5)]) }
    if (this.opt.blood) {
      for (let i = 0; i < 7 * big; i++) this.chunk(pick(['gore.chunk', 'gore.chunk', 'gore.rib', 'gore.eye']), add(c, [rnd(-0.3, 0.3), rnd(-0.4, 0.4), rnd(-0.3, 0.3)]), [dir[0] * force * rnd(0.2, 1.1) + rnd(-6, 6), rnd(3, 11), dir[2] * force * rnd(0.2, 1.1) + rnd(-6, 6)], rnd(0.07, 0.17) * big)
      for (let i = 0; i < 4; i++) this.p('fx.puff', add(c, [rnd(-0.4, 0.4), rnd(-0.5, 0.5), rnd(-0.4, 0.4)]), [dir[0] * 4 + rnd(-3, 3), rnd(0, 4), dir[2] * 4 + rnd(-3, 3)], { life: rnd(0.16, 0.32), size: rnd(0.25, 0.5) * big, col: [0.75, 0.015, 0.05], col2: [0.28, 0.004, 0.02], drag: 4, puff: true })
    }
    this.blood(c, [dir[0], 0.5, dir[2]], 26 * big, 1.35); this.splatter(c, dir, 2.4 * big, 6)
  }
  piece(key, m, vel) { if (this.gibs.length > 150) this.gibs.shift(); const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); m.decompose(p, q, s); const g = this.B.parts.get(key).geo; if (!g.boundingSphere) g.computeBoundingSphere(); const c = g.boundingSphere.center.clone(), w = c.clone().multiply(s).applyQuaternion(q).add(p); this.gibs.push({ key, c, s, q, p: [w.x, w.y, w.z], vel, r: Math.min(0.35, g.boundingSphere.radius * Math.min(s.x, s.y, s.z) * 0.5), av: new THREE.Vector3(rnd(-12, 12), rnd(-12, 12), rnd(-12, 12)), t: 0, life: rnd(7, 11), bleed: true }) }
  chunk(key, pos, vel, size) { if (this.gibs.length > 150) this.gibs.shift(); this.gibs.push({ key, c: new THREE.Vector3(), s: new THREE.Vector3(size, size, size), q: new THREE.Quaternion(), p: pos, vel, r: size * 0.8, av: new THREE.Vector3(rnd(-15, 15), rnd(-15, 15), rnd(-15, 15)), t: 0, life: rnd(5, 9), bleed: true }) }

  update(dt) {
    const coll = this.w.coll
    this.shake = Math.max(0, this.shake - dt * (1.4 + this.shake * 2.2))
    for (const q of this.parts) {
      q.t += dt
      if (q.rest) continue
      q.vel[1] -= q.grav * dt; if (q.rise) q.vel[1] += q.rise * dt
      if (q.drag) { const k = Math.exp(-q.drag * dt); q.vel = q.vel.map((v) => v * k) }
      const nx = add(q.pos, q.vel, dt)
      if (q.splat && q.t > 0.05) { const L = Math.hypot(...q.vel) * dt, h = L > 1e-4 && coll.raycast(q.pos, q.vel.map((v) => v * dt / L), L + 0.05); if (h) { if (!h.solid.dynamic) this.decals.add(add(q.pos, q.vel.map((v) => v * dt / L), h.t), h.normal, q.splat); q.t = q.life } }
      q.pos = nx
    }
    this.parts = this.parts.filter((q) => q.t < q.life)
    const rot = new THREE.Quaternion(), ax = new THREE.Vector3()
    for (const g of this.gibs) {
      g.t += dt
      if (g.rest) continue
      g.vel[1] -= 26 * dt
      const L = Math.hypot(...g.vel) * dt, n = L > 1e-5 ? g.vel.map((v) => v * dt / L) : [0, -1, 0], h = coll.raycast(g.p, n, L + g.r)
      if (h) {
        const k = g.vel[0] * h.normal[0] + g.vel[1] * h.normal[1] + g.vel[2] * h.normal[2]
        if (k < -5 && g.bleed && this.opt.blood && !h.solid.dynamic && rnd() < 0.7) this.decals.add(add(g.p, n, h.t), h.normal, rnd(0.4, 1))
        for (let a = 0; a < 3; a++) g.vel[a] = (g.vel[a] - 1.42 * k * h.normal[a]) * 0.66
        g.av.multiplyScalar(0.6); if (Math.hypot(...g.vel) < 1.3 && h.normal[1] > 0.5) g.rest = true
      } else g.p = add(g.p, g.vel, dt)
      const w = g.av.length(); if (w > 0.1) g.q.premultiply(rot.setFromAxisAngle(ax.copy(g.av).divideScalar(w), w * dt))
      if (g.bleed && this.opt.blood && g.t < 1 && rnd() < dt * 26) this.p('fx.drop', g.p, [rnd(-1, 1), rnd(0, 2), rnd(-1, 1)], { life: 0.7, size: rnd(0.025, 0.05), grav: 24, col: BLOOD, splat: rnd() < 0.3 ? 0.35 : 0 })
      if (g.p[1] < this.w.level.killY - 10) g.t = 99
    }
    this.gibs = this.gibs.filter((g) => g.t < g.life)
    // stumps keep pumping for a moment
    for (const d of this.drips) { d.t += dt; if (!d.e.dead && rnd() < dt * 40 * (1 - d.t / d.life)) { const m = d.e.view?.find((v) => v[0] === '-' + d.part)?.[2]; if (m) { const u = [m.elements[4], m.elements[5], m.elements[6]], l = Math.hypot(...u) || 1; this.blood([m.elements[12], m.elements[13], m.elements[14]], u.map((v) => v / l), 1, 0.7) } } }
    this.drips = this.drips.filter((d) => d.t < d.life && !d.e.dead)
    for (const k of ['flashes', 'lines', 'rings', 'bodies']) { for (const q of this[k]) q.t += dt; this[k] = this[k].filter((q) => q.t < q.life) }
    this.decals.update(dt)
  }
  shadow(p, r) { if (this.sh.count >= 80) return; const g = this.w.coll.groundBelow(p[0], p[1] + 0.3, p[2], 0.1, 14); if (g === -Infinity) return; const k = Math.max(0.35, 1 - (p[1] - g) / 14); this.m4.makeScale(r * k, 1, r * k).setPosition(p[0], g + 0.02, p[2]); this.sh.setMatrixAt(this.sh.count++, this.m4) }
  draw(B, cam) {
    const M = new THREE.Matrix4(), T = new THREE.Matrix4(), v = new THREE.Vector3()
    for (const q of this.parts) {
      const k = q.t / q.life, s = q.puff ? q.size * (k < 0.25 ? 0.5 + k * 2 : 1 - ((k - 0.25) / 0.75) ** 2) * 1.15 : q.size * (q.grow ? 1 + k * q.grow : 1 - k * 0.5)
      if (s <= 0.002) continue
      const c = q.col2 ? q.col.map((x, i) => x + (q.col2[i] - x) * Math.min(1, k * 1.5)) : q.col
      if (q.stretch) { const L = Math.hypot(...q.vel) || 1; B.put(q.key, along(q.pos, q.vel, s, Math.max(s, L * q.stretch * 0.5), s), c) } else if (q.face) { const m = J(null, ...q.pos, 0, 0, 0, s); M.extractRotation(cam.matrixWorld); m.multiply(M).multiply(T.makeRotationZ(q.spin)); B.put(q.key, m, c) } else B.put(q.key, J(null, ...q.pos, q.spin, q.spin * 2, 0, s), c)
    }
    for (const g of this.gibs) { const k = Math.min(1, (g.life - g.t) / 0.6), m = J(null); m.compose(v.set(...g.p), g.q, new THREE.Vector3().copy(g.s).multiplyScalar(k)); m.multiply(T.makeTranslation(-g.c.x, -g.c.y, -g.c.z)); B.put(g.key, m) }
    for (const l of this.lines) { const k = 1 - l.t / l.life; if (l.zig) { let a = l.a; const n = 5; for (let i = 1; i <= n; i++) { const t = i / n, b = [0, 1, 2].map((q) => l.a[q] + (l.b[q] - l.a[q]) * t + (i < n ? rnd(-0.35, 0.35) : 0)); B.put('fx.seg', limb(a, b, l.w * k), l.c); a = b } } else B.put('fx.seg', limb(l.a, l.b, l.w * k), l.c) }
    for (const r of this.rings) { const k = r.t / r.life; B.put('fx.ring', J(null, r.p[0], r.p[1] + 0.1, r.p[2], 0, 0, 0, r.r * (0.3 + 0.7 * k)), r.c.map((x) => x * (1 - k))) }
    if (this.sh.count) this.sh.instanceMatrix.needsUpdate = true
  }
  dispose() { this.decals.m.geometry.dispose(); this.decals.m.material.dispose(); this.sh.dispose() }
}
export { rnd, pick, add }
