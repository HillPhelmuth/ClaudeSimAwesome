import * as THREE from 'three'
import { cameraPose } from '../sim/hero.js'
import { Batch, J, limb, resetPool } from './batch.js'
import { defineEnemies, drawEnemy } from './enemyModels.js'
import { Fx, defineFx } from './fx.js'
import { defineHeroes, drawHero } from './heroModels.js'
import { MapMesh } from './mapMesh.js'
import { U } from './materials.js'
import { Post } from './post.js'
import { defineProps, drawGhost, drawProps, drawRoutes, drawSelect, drawTowers } from './props.js'
import { defineTowers } from './towerModels.js'

const LIGHTS = 4
export const QUALITY = { low: { scale: 0.6, msaa: 0, shadow: 1024 }, medium: { scale: 0.8, msaa: 2, shadow: 1536 }, high: { scale: 1, msaa: 4, shadow: 2048 } }

export class Renderer {
  constructor(canvas, opts) {
    this.canvas = canvas; this.opts = opts
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false
    this.cam = new THREE.PerspectiveCamera(opts.fov ?? 70, 1, 0.12, 320)
    this.fov = opts.fov ?? 70; this.dist = 4.7; this.scale = 1; this.ft = 16; this.time = 0; this.roll = 0
    this.view = { ghost: null, select: null, routes: null, climbs: [], grapple: null, mode: '', orbit: null }
    this.setQuality(opts.quality ?? 'high')
  }
  setQuality(q) { this.q = QUALITY[q] ?? QUALITY.high; this.post?.dispose(); this.post = new Post(this.r, this.q.msaa); this.size = null; if (this.sun) { this.sun.shadow.mapSize.set(this.q.shadow, this.q.shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null } }
  load(w) {
    this.unload()
    this.w = w
    const s = this.scene = new THREE.Scene(), T = w.map.def.theme
    s.fog = new THREE.Fog(T.fog, ...T.fogD)
    U.rim.value.set(T.sky[1]).lerp(new THREE.Color('#ffffff'), 0.35); U.rimK.value = T.indoor ? 0.75 : 0.6; U.water.value = -99
    s.add(new THREE.HemisphereLight(T.amb, T.ambG, T.ambI * 1.5))
    const sun = this.sun = new THREE.DirectionalLight(T.sun, T.sunI); this.sunDir = new THREE.Vector3(...T.sunDir).normalize()
    sun.castShadow = true; sun.shadow.mapSize.set(this.q.shadow, this.q.shadow); Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 150 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; sun.shadow.radius = 2.5
    s.add(sun, sun.target)
    this.lights = Array.from({ length: LIGHTS }, () => { const l = new THREE.PointLight('#ffffff', 0, 14, 1.7); s.add(l); return l })
    this.B = new Batch(s); defineFx(this.B); defineProps(this.B); defineTowers(this.B); defineHeroes(this.B); defineEnemies(this.B)
    this.map = new MapMesh(s, w); this.view.torches = this.map.torches
    this.fx = new Fx(s, w)
    this.ready = false
  }
  unload() { if (!this.scene) return; this.fx.dispose(); this.map.dispose(); this.B.dispose(); this.sun.shadow.map?.dispose(); this.scene = null; this.w = null }
  resize() {
    const b = this.canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 1.25), k = this.q.scale * this.scale, W = Math.max(2, Math.round(b.width * dpr * k)), H = Math.max(2, Math.round(b.height * dpr * k)), key = W + 'x' + H
    if (key === this.size) return
    this.size = key; this.r.setSize(W, H, false); this.post.setSize(W, H); this.cam.aspect = b.width / Math.max(1, b.height); this.cam.updateProjectionMatrix()
    if (this.fx) this.fx.P.scale.value = H / (2 * Math.tan(this.cam.fov * Math.PI / 360))
  }
  // Drops resolution when frames run long, and climbs back when there is room.
  adapt(ms) {
    if (ms > 400) return
    this.ft += (ms - this.ft) * 0.04; this.adaptT = (this.adaptT ?? 0) + ms
    if (this.adaptT < 1500 || this.opts.adaptive === false) return
    this.adaptT = 0
    if (this.ft > 19 && this.scale > 0.55) this.scale = Math.max(0.55, this.scale - 0.09); else if (this.ft < 17.2 && this.scale < 1) this.scale = Math.min(1, this.scale + 0.045)
  }
  camera(w, h, dt) {
    const cam = this.cam, o = this.view.orbit
    if (o) { cam.position.set(...o.pos); cam.lookAt(...o.look); this.lens(o.fov ?? 60, dt); return }
    const c = cameraPose(w, h, this.view.mode), eye = [h.pos[0], h.pos[1] + 1.55, h.pos[2]]
    this.dist = c.dist < this.dist ? c.dist : this.dist + (c.dist - this.dist) * Math.min(1, dt * 9)
    const k = this.dist / Math.max(0.01, c.dist), p = [0, 1, 2].map((a) => eye[a] + (c.pos[a] - eye[a]) * k)
    const s = this.fx.shake ** 2 * (this.opts.shake ?? 1), t = this.time
    cam.position.set(p[0] + Math.sin(t * 47) * s * 0.12, p[1] + Math.sin(t * 53 + 1) * s * 0.12, p[2] + Math.sin(t * 41 + 2) * s * 0.12)
    const side = (h.vel[0] * Math.cos(h.yaw) - h.vel[2] * Math.sin(h.yaw)) / 20
    this.roll += ((h.gliding ? -side * 0.16 : h.dashT > 0 ? -side * 0.05 : 0) - this.roll) * Math.min(1, dt * 7)
    cam.rotation.set(h.pitch + Math.sin(t * 61) * s * 0.012, h.yaw + Math.sin(t * 57 + 3) * s * 0.012, this.roll + Math.sin(t * 49) * s * 0.02, 'YXZ')
    const sp = Math.hypot(h.vel[0], h.vel[2])
    this.lens(h.scoped ? 34 : this.fov + (h.dashT > 0 ? 9 : h.grapple ? 8 : sp > 9.5 ? 4 : 0) - h.charge * 5, dt)
  }
  lens(fov, dt) { const n = this.cam.fov + (fov - this.cam.fov) * Math.min(1, dt * 11); if (Math.abs(n - this.cam.fov) > 0.01) { this.cam.fov = n; this.cam.updateProjectionMatrix(); this.fx.P.scale.value = this.post.h / (2 * Math.tan(n * Math.PI / 360)) } }
  lamps(w) {
    const h = this.cam.position, list = this.fx.flashes.map((f) => ({ p: f.p, c: f.col, i: 34 * f.k * (1 - f.t / f.life), s: 1e6 + f.k }))
    const near = (p, c, i) => list.push({ p, c, i, s: 1 / (1 + (p[0] - h.x) ** 2 + (p[1] - h.y) ** 2 + (p[2] - h.z) ** 2) })
    for (const p of this.map.torches) near(p, [1, 0.5, 0.2], 26 + Math.sin(this.time * 13 + p[0]) * 4)
    for (const [t, p] of w.map.def.decor) if (t === 'lamp') near([p[0], p[1] + 2.3, p[2]], [1, 0.68, 0.32], 24); else if (t === 'mush') near([p[0], p[1] + 1.6, p[2]], [0.2, 0.9, 0.75], 16)
    for (const t of w.towers) if (t.type === 'brazier' && t.disabled <= 0) near([t.pos[0] + t.n[0] * 2, t.pos[1] + t.n[1] * 2, t.pos[2] + t.n[2] * 2], [1, 0.42, 0.14], 24)
    near([w.core.pos[0], w.core.pos[1] + 2.6, w.core.pos[2]], [0.35, 1, 0.9], 30)
    list.sort((a, b) => b.s - a.s)
    this.lights.forEach((l, i) => { const o = list[i]; if (!o) { l.intensity = 0; return } l.position.set(...o.p); const m = Math.max(...o.c); l.color.setRGB(o.c[0] / m, o.c[1] / m, o.c[2] / m); l.intensity = o.i })
  }
  // alpha: how far between the last two sim ticks this frame falls.
  render(dt, alpha) {
    const w = this.w, h = w?.heroes[0]
    if (!w) return
    this.time += dt; U.time.value = this.time
    this.resize()
    const back = [], slide = (o) => { if (!o.prev) return; back.push(o, o.pos); const a = o.prev, b = o.pos, far = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) > 4; if (!far) o.pos = [a[0] + (b[0] - a[0]) * alpha, a[1] + (b[1] - a[1]) * alpha, a[2] + (b[2] - a[2]) * alpha] }
    w.heroes.forEach(slide); w.enemies.forEach(slide); w.projectiles.forEach(slide); w.pickups.forEach(slide)
    this.camera(w, h, dt)
    this.fx.update(dt)
    resetPool()
    const B = this.B, T = this.time
    B.begin()
    drawProps(B, w, T, this.view); drawTowers(B, w, T)
    for (const e of w.enemies) if (!e.dead) drawEnemy(B, e, T)
    for (const x of w.heroes) if (!x.dead) { const mine = x === h && !this.view.orbit; if (!mine || this.dist > 1.15 && !x.scoped) drawHero(B, x, T, { tint: x.iframes > 0 && x.dashT > 0 ? [1.2, 1.7, 1.7] : undefined }); if (x.grapple) { const a = x.hand(), b = (x.grapple.enemy && x.grapple.point()) || x.grapple.pos; B.put('fx.seg', limb(a, b, 0.035), [0.6, 2, 1.7]); B.put('anchor', J(null, ...b, 0, T * 5, 0, 0.5)) } }
    if (this.view.routes && w.phase === 'build') drawRoutes(B, this.view, T)
    drawGhost(B, w, this.view.ghost, T); drawSelect(B, this.view.select, T, this.view.selectBad)
    for (const l of this.fx.lob ?? []) { l.t += dt; const k = l.t / l.T, q = [0, 1, 2].map((a) => l.a[a] + (l.b[a] - l.a[a]) * k); q[1] += Math.sin(k * Math.PI) * 9; B.put('ball', J(null, ...q, 0, 0, 0, 2.2)); this.fx.P.add(q, [0, 0, 0], [0.6, 0.55, 0.65], 0.6, 0.8, 1, 0, 1) }
    if (this.fx.lob) this.fx.lob = this.fx.lob.filter((l) => l.t < l.T)
    this.fx.draw(B, T)
    B.end()
    this.map.update(dt, this.cam)
    this.lamps(w)
    const f = this.view.orbit?.look ?? [h.pos[0] - Math.sin(h.yaw) * 12, h.pos[1], h.pos[2] - Math.cos(h.yaw) * 12], g = 68 / this.q.shadow * 4
    this.sun.target.position.set(Math.round(f[0] / g) * g, Math.round(f[1] / g) * g, Math.round(f[2] / g) * g); this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, 75)
    const v = this.post.view
    v.hurt = Math.max(0, v.hurt - dt * 1.8); v.flash = Math.max(0, v.flash - dt * 3); v.low = h.dead ? 0 : Math.max(0, 1 - h.hp / h.maxHp / 0.35); v.scope += ((h.scoped ? 1 : 0) - v.scope) * Math.min(1, dt * 12); v.desat += ((h.dead || w.phase === 'lost' ? 0.8 : 0) - v.desat) * Math.min(1, dt * 4)
    this.r.info.reset()
    this.post.render(this.scene, this.cam, T)
    for (let i = 0; i < back.length; i += 2) back[i].pos = back[i + 1]
  }
  project(p) { const v = tmp.set(...p).project(this.cam); return v.z > 1 ? null : [v.x * 0.5 + 0.5, 0.5 - v.y * 0.5] }
  dispose() { this.unload(); this.post.dispose(); this.r.dispose() }
}
const tmp = new THREE.Vector3()
