import * as THREE from 'three'
import { ABILITIES } from '../content/abilities.js'
import { BUILDINGS } from '../content/buildings.js'
import { TEAM_COLORS } from '../content/factions.js'
import { UNITS } from '../content/units.js'
import { WEATHER } from '../content/weather.js'
import { BUILD_MODELS, MODULE_MODELS, PROP_MODELS, WALL_PARTS, buildGeo, partGeo } from './buildmodels.js'
import { U } from './mats.js'
import { Bars, MARK, Marks, Pools, Snow, Sparks } from './pools.js'
import { Post } from './post.js'
import { Terrain, WATER } from './terrain.js'
import { unitGeo } from './unitmodels.js'

export const QUALITY = {
  low: { scale: 0.75, msaa: 0, shadow: 1024, trees: false, sprouts: 0.14, smoke: 110, snow: 700, sparks: 1200 },
  medium: { scale: 1, msaa: 2, shadow: 2048, trees: true, sprouts: 0.26, smoke: 200, snow: 1500, sparks: 2200 },
  high: { scale: 1, msaa: 4, shadow: 3072, trees: true, sprouts: 0.45, smoke: 320, snow: 2800, sparks: 3200 },
}
const col = (h) => new THREE.Color(h), lin = (a, b, t) => a + (b - a) * t
const K = { white: col('#ffffff'), own: col('#7dff9a'), foe: col('#ff5a48'), ally: col('#7fc4ff'), none: col('#e8d9a8'), warn: col('#ff6a2a'), fire: col('#ff9a3a'), hot: col('#ffd28a'), smoke: col('#5a5b62'), dust: col('#b9b3ab'), snow: col('#eef5ff'), ice: col('#9fe0ff'), acid: col('#b6f23c'), spore: col('#8ad14a'), gold: col('#ffd75e'), dirt: col('#6b5444'), blood: col('#7a2a2a'), sap: col('#ff6ad0'), dark: col('#26262c'), tracer: col('#ffe0a0'), arrow: col('#f0e6d0'), violet: col('#b98cff'), good: col('#66ffa0'), blue: col('#5fb8ff') }
const SKY = {
  clear: ['#ffedd6', 3.6, '#a3c1ea', '#7d7583', 1.55], snow: ['#e9eef6', 2.4, '#b5c7e0', '#8b8791', 1.75], blizzard: ['#cfdced', 1.35, '#a9bdd9', '#828899', 1.7], freeze: ['#dff0ff', 3.7, '#8fbcf5', '#70809c', 1.5], thaw: ['#ffd09a', 3.6, '#b7c6d9', '#8c7a6a', 1.5],
  night: ['#8fb0ff', 1.15, '#4a68a8', '#2c3246', 1.05],
}
const turn = (a, b, k) => { let d = b - a; d -= Math.PI * 2 * Math.floor(d / (Math.PI * 2) + 0.5); return a + d * k }

export class Scene {
  constructor(canvas, quality = 'medium') {
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }))
    r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false
    this.cam = new THREE.PerspectiveCamera(36, 1.78, 2, 420); this.at = { x: 60, z: 60, dist: 58 }; this.to = { x: 60, z: 60, dist: 58 }; this.time = 0; this.shake = 0; this.scaleNow = 1; this.ft = 16; this.V = new THREE.Vector3(); this.teams = TEAM_COLORS.map(col); this.rime = col('#bfe9ff')
    this.setQuality(quality)
  }
  setQuality(q) { this.quality = q; this.q = QUALITY[q] ?? QUALITY.medium; this.post?.dispose(); this.post = new Post(this.r, this.q.msaa); this.size = null; if (this.w) this.load(this.w) }
  get gpu() { const gl = this.r.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '' }

  // ---------------------------------------------------------------- a new match
  load(w) {
    this.unload(); this.w = w; const s = (this.scene = new THREE.Scene()); s.background = col('#0a0e16')
    this.hemi = new THREE.HemisphereLight('#ffffff', '#888888', 1); this.sun = new THREE.DirectionalLight('#ffffff', 3); const c = this.sun.shadow; this.sun.castShadow = true; c.mapSize.set(this.q.shadow, this.q.shadow); c.bias = -0.0005; c.normalBias = 0.09; c.radius = 2; c.camera.near = 1; c.camera.far = 260
    s.add(this.hemi, this.sun, this.sun.target)
    this.land = new Terrain(w.m, this.q); s.add(this.land.root)
    this.pools = new Pools(s); this.marks = new Marks(s); this.bars = new Bars(s); this.sparks = new Sparks(s, this.q.sparks); this.snow = new Snow(s, this.q.snow)
    this.soft = new Map(); this.tracers = []; this.dying = []; this.pings = []; this.sky = null; this.dark = 0; this.haze = 0; this.warmed = false
  }
  unload() { if (!this.scene) return; for (const k of ['land', 'pools', 'marks', 'bars', 'sparks', 'snow']) this[k].dispose(); this.sun.shadow.map?.dispose(); this.scene = null; this.w = null }
  tint(w, team) { const T = w.s.teams[team]; return !T ? K.none : T.f === 'rime' ? this.rime : this.teams[T.color % 4] }

  // ---------------------------------------------------------------- camera
  look(x, z, dist, snap) { const m = this.w.m; this.to.x = Math.min(Math.max(x, 8), m.W * 2 - 8); this.to.z = Math.min(Math.max(z, 8), m.H * 2 - 2); if (dist) this.to.dist = Math.min(Math.max(dist, 24), this.farthest ?? 96); if (snap) Object.assign(this.at, this.to) }
  aimCamera(dt) {
    const a = this.at, t = this.to, k = Math.min(1, dt * 14); a.x += (t.x - a.x) * k; a.z += (t.z - a.z) * k; a.dist += (t.dist - a.dist) * Math.min(1, dt * 10)
    const pitch = lin(0.78, 1.02, Math.min(1, Math.max(0, (a.dist - 24) / 60))), y = Math.max(0, this.land.height(a.x, a.z)) * 0.8; this.eyeY = this.eyeY === undefined ? y : this.eyeY + (y - this.eyeY) * Math.min(1, dt * 5)
    const s = this.shake * this.shake * 0.9; this.shake = Math.max(0, this.shake - dt * 1.7)
    this.cam.position.set(a.x + Math.sin(this.time * 47) * s, this.eyeY + Math.sin(pitch) * a.dist + Math.sin(this.time * 53) * s, a.z + Math.cos(pitch) * a.dist); this.cam.lookAt(a.x, this.eyeY, a.z); this.cam.updateMatrixWorld()
  }
  // where a point of the screen (0 to 1) meets the ground
  ground(sx, sy) {
    const o = this.cam.position, d = this.V.set(sx * 2 - 1, 1 - sy * 2, 0.5).unproject(this.cam).sub(o).normalize(); if (d.y > -0.02) return null
    let t = (o.y - 26) / -d.y; if (t < 0) t = 0; const at = (k) => o.y + d.y * k - Math.max(WATER, this.land.height(o.x + d.x * k, o.z + d.z * k))
    for (let i = 0; i < 400; i++) { if (at(t) <= 0) { let a = t - 0.6, b = t; for (let j = 0; j < 8; j++) { const m = (a + b) / 2; if (at(m) <= 0) b = m; else a = m } t = b; break } t += 0.6 }
    return { x: o.x + d.x * t, z: o.z + d.z * t }
  }
  // where a point of the world is on the screen, in pixels
  screen(x, y, z) { const v = this.V.set(x, y, z).project(this.cam); return { x: (v.x * 0.5 + 0.5) * this.cw, y: (0.5 - v.y * 0.5) * this.ch, off: v.z > 1 } }
  // the thing under the pointer, own units first
  pick(w, mx, my, view, test) {
    let best = null, bd = 1e9; const scale = this.ch / (2 * Math.tan((this.cam.fov * Math.PI) / 360))
    for (const u of w.s.units) { if (u.dead || u.under || (!view.all && !w.sees(view.ally, u)) || (test && !test(u))) continue; const d = UNITS[u.t], y = this.land.standing(w, u.x, u.z) + (u.perch ? 2.8 : 0) + d.r * 0.8, p = this.screen(u.x, y, u.z), r = Math.max(13, ((d.r + 0.65) * scale) / this.cam.position.distanceTo(this.V.set(u.x, y, u.z))), D = Math.hypot(p.x - mx, p.y - my) / r; if (D < 1 && D < bd) { bd = D; best = u } }
    if (best) return best
    const g = this.ground(mx / this.cw, my / this.ch); if (!g) return null; const near = (b) => { const y = this.tallOf(b) * 0.5, p = this.screen(b.x, Math.max(0, this.land.height(b.x, b.z)) + y, b.z), r = Math.max(12, (Math.max(b.w, b.h) * 0.95 * scale) / this.cam.position.distanceTo(this.V.set(b.x, y, b.z))); return Math.hypot(p.x - mx, p.y - my) / r }
    for (const b of w.s.blds) { if (b.dead || (test && !test(b)) || (!view.all && b.ally !== view.ally && !(b.known & (1 << view.ally)))) continue; const inside = Math.abs(g.x - b.x) < b.w + 0.2 && Math.abs(g.z - b.z) < b.h + 0.2, D = inside ? 0.2 : near(b) * 1.15; if (D < 1 && D < bd) { bd = D; best = b } }
    return best
  }
  tallOf(b) { return this.pools.map.get('b:' + b.t)?.tall ?? 2.6 }

  // ---------------------------------------------------------------- one frame
  adapt(ms) {
    if (ms > 300 || this.fixedScale) return
    this.ft += (ms - this.ft) * 0.05; this.wait = (this.wait ?? 0) + ms; if (this.wait < 1200) return
    this.wait = 0; if (this.ft > 19.5 && this.scaleNow > 0.55) this.scaleNow = Math.max(0.55, this.scaleNow - 0.08); else if (this.ft < 17.4 && this.scaleNow < 1) this.scaleNow = Math.min(1, this.scaleNow + 0.04)
  }
  resize() { const c = this.r.domElement, w = c.clientWidth || 1280, h = c.clientHeight || 720, k = this.q.scale * this.scaleNow * Math.min(1.25, window.devicePixelRatio || 1), key = `${w} ${h} ${k.toFixed(3)}`; this.cw = w; this.ch = h; if (key === this.size) return; this.size = key; const W = Math.round(w * k), H = Math.round(h * k); this.r.setPixelRatio(1); this.r.setSize(W, H, false); this.post.setSize(W, H); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.bars.m.uniforms.uPx.value.set(w, h) }
  frame(dt, w, alpha, view) {
    if (!this.scene) return
    const t0 = performance.now(); this.time += dt; U.time.value = this.time; this.resize(); this.aimCamera(dt); this.weather(dt, w, view)
    this.reach = this.at.dist * 1.25 + 14; this.pools.begin(); this.marks.begin(); this.bars.begin(); this.sparks.begin(dt)
    this.units(dt, w, alpha, view); this.buildings(dt, w, view); this.props(w, view); this.shots(dt, w, alpha, view); this.zones(dt, w, view); this.overlay(dt, w, view)
    this.land.read(w, view, dt); this.pools.flush(); this.marks.flush(); this.bars.flush(); this.sparks.flush()
    this.cpu = lin(this.cpu ?? 3, performance.now() - t0, 0.05); this.r.info.reset(); this.post.render(this.scene, this.cam, this.time)
  }
  weather(dt, w, view) {
    const X = w.s.wx, W = WEATHER[X.k], night = w.s.mode.dark ? 1 : w.s.mode.night ? 0.62 : 0; this.dark += (night - this.dark) * Math.min(1, dt * 0.5); U.dark.value = this.dark
    const a = SKY[X.k], b = SKY.night, n = this.dark, now = (this.sky ??= { s: col(a[0]), si: a[1], h: col(a[2]), g: col(a[3]), hi: a[4] }), k = Math.min(1, dt * 0.8)
    now.s.lerp(this.V2(a[0], b[0], n), k); now.h.lerp(this.V2(a[2], b[2], n), k); now.g.lerp(this.V2(a[3], b[3], n), k); now.si += (lin(a[1], b[1], n) - now.si) * k; now.hi += (lin(a[4], b[4], n) - now.hi) * k
    this.sun.color.copy(now.s); this.sun.intensity = now.si; this.hemi.color.copy(now.h); this.hemi.groundColor.copy(now.g); this.hemi.intensity = now.hi
    this.land.light.copy(now.s).multiplyScalar(now.si * 0.2).add(this.tmpC.copy(now.h).multiplyScalar(now.hi * 0.24))
    const R = this.at.dist * 0.95 + 12, sc = this.sun.shadow.camera, step = (R * 2) / this.q.shadow * 4, fx = Math.round(this.at.x / step) * step, fz = Math.round((this.at.z - this.at.dist * 0.12) / step) * step; if (Math.abs(sc.right - R) > 2) { sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.updateProjectionMatrix() }
    this.sun.target.position.set(fx, 0, fz); this.sun.position.set(fx - 62, 92, fz - 40); this.sun.target.updateMatrixWorld()
    const storm = X.k === 'blizzard' ? 1 : 0, wind = W.wind; U.wind.value.set(X.wx * wind, X.wz * wind); this.haze += ((storm ? 1 : X.k === 'snow' ? 0.28 : 0) - this.haze) * Math.min(1, dt * 0.6); this.post.view.haze = this.haze * (view.calm ? 0.5 : 1); this.post.view.windX = X.wx; this.post.view.windY = X.wz
    this.snow.frame(dt, this.at, storm ? 1 : X.k === 'snow' ? 0.65 : X.k === 'clear' ? 0.12 : X.k === 'freeze' ? 0.05 : 0, X.wx, X.wz, wind, this.ch / 720 * this.scaleNow)
    this.post.view.cold = Math.max(0, Math.min(1, (-X.temp - 20) / 16)) * 0.55; U.frost.value = this.post.view.cold; U.ring.value += ((view.ring ? 1 : 0) - U.ring.value) * Math.min(1, dt * 8); U.fow.value = view.all && !view.fog ? 0 : 1
    this.post.mOut.uniforms.uExp.value = lin(1.12, 1.3, this.dark)
  }
  V2(a, b, t) { return (this.tmpC ??= new THREE.Color()).set(a).lerp((this.tmpD ??= new THREE.Color()).set(b), t) }
  inView(x, z, r = 0) { return Math.abs(x - this.at.x) < this.reach * 1.25 + r && z - this.at.z < this.reach * 0.75 + r && this.at.z - z < this.reach * 1.25 + r }

  units(dt, w, alpha, view) {
    const S = this.soft, k = Math.min(1, dt * 14); this.stamp = (this.stamp ?? 0) + 1; const bit = 1 << view.ally
    for (const u of w.s.units) {
      if (u.dead || u.under) continue
      const mine = u.ally === view.ally, i = w.g.cell(u.x, u.z); if (mine && w.s.g.tree[i]) this.land.inWoods[i] = 1
      if (!view.all && !w.sees(view.ally, u)) continue
      const x = lin(u.px, u.x, alpha), z = lin(u.pz, u.z, alpha); if (!this.inView(x, z)) continue
      const d = UNITS[u.t]; let q = S.get(u.id); const y0 = u.perch ? this.land.height(x, z) + 2.86 : this.land.standing(w, x, z) - (u.buried ? d.r * 0.9 + 0.2 : 0)
      if (!q) S.set(u.id, (q = { hd: u.hd, aim: u.aim, y: y0, mv: 0, g: u.gait, n: 0, lx: x, lz: z }))
      q.n = this.stamp; q.hd = turn(q.hd, u.hd, k); q.aim = turn(q.aim, u.aim, k); q.y += (y0 - q.y) * Math.min(1, dt * 12); const sp = Math.hypot(u.vx, u.vz); q.mv += (Math.min(1, sp / 1.6) - q.mv) * Math.min(1, dt * 9); q.g += Math.hypot(x - q.lx, z - q.lz); q.lx = x; q.lz = z
      const a = d.atk, since = a && u.cd > 0 ? (a.cd * 20 - u.cd + alpha) / 20 : 9, shot = Math.min(1, since / (a?.melee ? 0.42 : a?.arc ? 0.7 : 0.26)), n = d.n ?? 1, figs = Math.ceil((u.hp / u.mhp) * n - 0.001), hero = d.hero || d.boss, stride = d.mv === 'heavy' || d.arm === 'machine' ? 1.15 : 2.5 / Math.max(0.7, Math.sqrt(d.r))
      const p = this.pools.get('u:' + u.t, () => unitGeo(u.t)), c = this.tint(w, u.team), size = 1.12 + (u.lv ?? 0) * (hero ? 0 : 0.035)
      this.pools.put(p, x, q.y, z, q.hd, q.g * stride, turnDiff(q.aim, q.hd), shot, q.mv, c, u.hitT > 6 ? (u.hitT - 6) / 6 : 0, figs, d.chill > 0 ? Math.max(0, (60 - u.warm) / 75) : 0, size, u.hid && mine ? 0.5 : u.t === 'spirit' || u.t === 'decoy' ? 0.72 : 1)
      const sel = view.sel.has(u.id), hov = view.hover === u.id, top = q.y + p.tall * 1.08 + 0.25, rc = mine ? (u.team === view.team ? K.own : K.ally) : K.foe
      if (sel || hov) this.marks.put(MARK.ring, x, z, d.r + 0.55, rc, sel ? 1 : 0.55); else if (hero) this.marks.put(MARK.ring, x, z, d.r + 0.6, c, 0.5)
      const cold = mine && u.warm < 72 && d.chill > 0, dry = mine && u.fuel >= 0 && u.fuel < 45
      if (sel || hov || hero || view.bars === 'all' || (view.bars !== 'min' && (u.hp < u.mhp * 0.995 || cold || dry))) this.bars.put(x, top, z, d.r * 1.5 + 0.7, u.hp / u.mhp, u.fuel >= 0 ? (mine && (sel || dry) ? u.fuel / 100 : -1) : mine && d.chill > 0 && (sel || cold) ? u.warm / 100 : -1, -1, hero ? 0 : u.lv, mine ? (u.team === view.team ? K.good : K.blue) : K.foe)
      this.touch(dt, w, u, d, x, q.y, z, top, sp)
    }
    if (this.stamp % 240 === 0) for (const [id, q] of S) if (q.n < this.stamp - 200) S.delete(id)
    for (const e of this.dying) { e.t += dt; if (!view.all && !(w.s.g.vis[w.g.cell(e.x, e.z)] & bit)) continue; const k2 = e.t / e.life; this.pools.put(this.pools.get(e.key, e.make, e.b ? 1 : 0), e.x, e.y - k2 * k2 * e.sink, e.z, e.hd + (e.b ? 0 : k2 * 0.5), 0, 0, 1, 0, e.c, 0, e.n, e.b ? 0 : k2, e.b ? 1 : 1.1, 1 - k2 * k2) }
    this.dying = this.dying.filter((e) => e.t < e.life)
  }
  // small signs of what a unit is going through
  touch(dt, w, u, d, x, y, z, top, sp) {
    const S = this.sparks, r = Math.random, often = (n) => r() < dt * n
    if (sp > 2.4 && often(d.r * 2.2)) S.add(x + (r() - 0.5) * d.r, y + 0.15, z + (r() - 0.5) * d.r, 0, 0.7, 0, 0.8, 0.5, 1.6 * d.r, w.s.g.snow[w.g.cell(x, z)] > 30 ? K.snow : K.dust, 0.35, 0, 0)
    if (d.arm === 'machine' && d.sp && often(sp > 1 ? 5 : 1.6)) S.add(x - Math.sin(u.hd) * d.r * 0.8, y + d.r * 1.5, z - Math.cos(u.hd) * d.r * 0.8, 0.4, 1.7, 0.2, 1.6, 0.4, 1.8, K.smoke, 0.4, -0.3, 2)
    if (u.warm < 30 && d.chill > 0 && often(3)) S.add(x, top - 0.4, z, (r() - 0.5) * 0.6, 0.6, (r() - 0.5) * 0.6, 1.1, 0.25, 0.9, K.ice, 0.5, 0, 0)
    if (u.stun > 0 && often(10)) S.add(x + (r() - 0.5) * 1.4, top, z + (r() - 0.5) * 1.4, 0, 0.4, 0, 0.5, 0.35, 0.1, K.gold, 1, 0, 1)
    if ((u.fastT > 0 || u.lanceT > 0) && often(16)) S.add(x + (r() - 0.5) * d.r, y + r() * 1.2, z + (r() - 0.5) * d.r, 0, 0.3, 0, 0.45, 0.4, 0.1, K.gold, 0.8, 0, 1)
    if (u.dmgT > 0 && often(7)) S.add(x + (r() - 0.5) * d.r, y + 0.4, z + (r() - 0.5) * d.r, 0, 2.2, 0, 0.6, 0.3, 0.05, K.fire, 1, 0, 1)
    if (u.root > 0 || u.braceT > 1 || u.wallT > 0 || u.armT > 0) this.marks.put(u.root > 0 ? MARK.roots : MARK.area, x, z, d.r + 0.9, u.root > 0 ? K.spore : K.blue, 0.65)
    if (u.wasT > 0 && often(9)) S.add(x + (r() - 0.5) * 1.2, top, z + (r() - 0.5) * 1.2, 0, 1, 0, 0.7, 0.3, 0.05, K.violet, 1, 0, 1)
    if (u.load > 0 && (d.role === 'worker') && often(2)) S.add(x, y + 1.2, z, 0, 0.5, 0, 0.5, 0.2, 0.05, u.kind === 'coal' ? K.dark : K.fire, 0.9, 2, 0)
  }
  buildings(dt, w, view) {
    const bit = 1 << view.ally, P = this.pools, one = K.white, near = (b, x, z) => { const o = w.g.occ[(b.cz + z) * w.g.W + b.cx + x], e = o ? w.ent(o) : null; return e && BUILDINGS[e.t].wall && e.ally === b.ally }; void one
    for (const b of w.s.blds) {
      if (b.dead || !this.inView(b.x, b.z, 4)) continue
      const mine = b.ally === view.ally, d = BUILDINGS[b.t]; if (!view.all && !mine && !(b.known & bit)) continue; if (b.trap && !mine && !view.all && !w.sees(view.ally, b)) continue
      const seen = view.all || mine || w.sees(view.ally, b), c = this.tint(w, b.team), y = this.land.standing(w, b.x, b.z), flash = b.hitT > 6 ? (b.hitT - 6) / 7 : 0, hurt = 1 - b.hp / b.mhp, grown = b.pack > 0 ? Math.max(0.12, b.pack / 70) : b.done ? 1 : b.prog, a = b.trap ? 0.75 : 1, cd = d.atk && b.cd > 0 ? Math.min(1, (d.atk.cd * 20 - b.cd) / 20 / (d.atk.arc ? 0.7 : 0.25)) : 1
      if (d.wall) {
        P.put(P.get('w:' + b.t, () => partGeo(WALL_PARTS[b.t].post), 1), b.x, y, b.z, 0, 0, 0, 1, 0, c, flash, 9, b.mod === 'glaze' ? 0.5 : 0, grown, 1)
        if (b.mod !== 'gate') for (const [i, k, h] of [[1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2], [0, 1, 0], [0, -1, Math.PI]]) if (near(b, i, k)) P.put(P.get('v:' + b.t, () => partGeo(WALL_PARTS[b.t].arm), 1), b.x, y, b.z, h, 0, 0, 1, 0, c, flash, 9, b.mod === 'glaze' ? 0.5 : 0, grown, 1)
        const side = near(b, 1, 0) || near(b, -1, 0) ? 0 : Math.PI / 2; if (b.mod) P.put(P.get('m:' + b.mod, () => partGeo(MODULE_MODELS[b.mod]), 1), b.x, y, b.z, side, 0, 0, 1, 0, c, 0, 9, 0, 1, b.mod === 'glaze' ? 0.62 : 1); if (b.modT > 0 && b.next) P.put(P.get('m:' + b.next, () => partGeo(MODULE_MODELS[b.next]), 1), b.x, y, b.z, side, 0, 0, 1, 0, c, 0, 9, 0, 1 - b.modT / 30, 1)
      } else {
        const p = P.get('b:' + b.t, () => buildGeo(b.t), 1), face = b.rot ? Math.PI / 2 : 0; P.put(p, b.x, y - (d.mobile ? 0 : 0.05), b.z, face, 0, turnDiff(b.aim, face), cd, 0, c, flash, 9, b.weak ? 0.55 : 0, grown, a)
        if (seen && b.done) this.life(dt, w, b, d, y, p.tall, hurt)
      }
      const sel = view.sel.has(b.id), hov = view.hover === b.id
      if (sel || hov) { const kc = mine ? (b.team === view.team ? K.own : K.ally) : K.foe; if (b.w === b.h) this.marks.put(MARK.cell, b.x, b.z, b.w + 0.25, kc, sel ? 0.9 : 0.5); else for (let i = 0; i < b.cells.length; i++) this.marks.put(MARK.cell, w.g.cx(b.cells[i]), w.g.cz(b.cells[i]), 1, kc, sel ? 0.6 : 0.35); if (sel && d.atk && b.done) this.marks.put(MARK.range, b.x, b.z, d.atk.rng * (1 + w.mod(b.team, 'rng.tower')) + b.w, K.none, 0.7); if (sel && b.rally && b.team === view.team) { this.marks.put(MARK.dot, b.rally.x, b.rally.z, 0.8, K.own, 0.9); this.marks.put(MARK.order, b.rally.x, b.rally.z, 2.2, K.own, (this.time * 0.8) % 1) } if (sel && (d.fold || d.digests || d.heat)) this.marks.put(MARK.range, b.x, b.z, d.fold ?? d.digests ?? d.heat * (1 + w.mod(b.team, 'heat')), d.heat && !d.fold ? K.fire : K.good, 0.6) }
      const q = b.q[0], prog = !b.done ? b.prog : b.team === view.team || view.all ? (b.hatch > 0 ? 1 - b.hatch / UNITS[b.strain].time : q ? 1 - q.left / q.time : -1) : -1
      if (seen && !b.trap && (hurt > 0.01 || sel || hov || !b.done || (prog >= 0 && view.bars !== 'min')) && !(d.wall && !sel && !hov && hurt < 0.05)) this.bars.put(b.x, y + (d.wall ? 3.2 : this.tallOf(b) + 0.5), b.z, d.wall ? 1.4 : b.w * 1.15 + 0.6, b.hp / b.mhp, -1, d.wall ? -1 : prog, 0, mine ? (b.team === view.team ? K.good : K.blue) : K.foe)
    }
  }
  life(dt, w, b, d, y, tall, hurt) { // chimneys, damage smoke, hot vents
    const S = this.sparks, r = Math.random, often = (n) => r() < dt * n
    if (d.f === 'foundry' && d.on === 'heat' && !b.weak && !d.trap && b.w > 1 && often(1.6)) S.add(b.x + (b.w > 2 ? b.w * 0.55 : 0.8), y + tall * 0.95, b.z - 1, 0.7, 1.9, 0.3, 3.2, 0.6, 2.8, K.smoke, 0.34, -0.15, 2)
    if (d.fuel && often(6)) S.add(b.x + (r() - 0.5) * 1.8, y + 6.6, b.z - 0.4 + (r() - 0.5) * 1.8, 0.8, 3.4, 0.3, 3, 0.9, 3.8, w.s.teams[b.team].cold ? K.dust : K.smoke, 0.42, -0.2, 2)
    if (d.fuel && !w.s.teams[b.team].cold && often(7)) S.add(b.x + (r() - 0.5) * 2, y + 6.5, b.z - 0.4 + (r() - 0.5) * 2, (r() - 0.5) * 1.5, 3 + r() * 2, (r() - 0.5) * 1.5, 1.1, 0.28, 0.04, K.fire, 1, 0.4, 1)
    if (hurt > 0.4 && often(3 + hurt * 7)) S.add(b.x + (r() - 0.5) * b.w * 1.4, y + tall * 0.6, b.z + (r() - 0.5) * b.h * 1.4, 0.5, 2, 0.2, 2, 0.7, 2.6, K.dark, 0.5, -0.2, 2)
    if (hurt > 0.6 && often(9)) S.add(b.x + (r() - 0.5) * b.w * 1.4, y + tall * 0.5 * r(), b.z + (r() - 0.5) * b.h * 1.4, 0, 1.6, 0, 0.6, 0.9, 0.2, K.fire, 0.9, 0, 1)
  }
  props(w, view) {
    const P = this.pools, put = (k, x, z, hd, s, c, y = this.land.height(x, z)) => { if (this.inView(x, z, 3)) P.put(P.get('p:' + k, () => partGeo(PROP_MODELS[k])), x, y, z, hd, 0, 0, 1, 0, c, 0, 9, 0, s, 1) }, bit = view.all ? 3 : 1 << view.ally, seen = (x, z) => w.s.g.seen[w.g.cell(x, z)] & bit
    for (const n of w.s.nodes) if (n.amt > 0) put(n.k, n.x, n.z, n.id * 1.7, 0.7 + 0.5 * (n.amt / n.max), K.none)
    for (const v of w.s.vents) { const c = v.own < 0 ? K.none : this.sideColor(w, v.own); put('vent', v.x, v.z, 0, 1, c); if (this.inView(v.x, v.z)) { if (v.own < 0 ? v.p > 0 : v.p < 100) this.marks.put(MARK.capture, v.x, v.z, 5.2, v.own < 0 ? this.sideColor(w, v.by) : c, v.p / 100); else if (seen(v.x, v.z)) this.marks.put(MARK.ring, v.x, v.z, 10, c, 0.25); if (Math.random() < 0.09) this.sparks.add(v.x + Math.random() - 0.5, 0.6, v.z + Math.random() - 0.5, 0.3, 1.9, 0.1, 3, 0.8, 3.2, K.dust, 0.3, -0.1, 2) } }
    for (const t of w.s.towns) put('town', t.x, t.z, 0, 1, K.none)
    if (w.s.mode.k === 'plan' && w.s.mode.line) for (let x = 5; x < w.m.W * 2 - 4; x += 3) this.marks.put(MARK.dot, x, w.s.mode.line * 2, 0.55, K.warn, 0.7)
    const C = w.s.mode.cache; if (C) { put('wreck', C.x, C.z, 0.6, 1.25, K.gold); this.marks.put(MARK.flare, C.x, C.z, 5.5, K.gold, 0.6) }
    for (const e of w.s.wrecks) if (seen(e.x, e.z)) { put('wreck', e.x, e.z, e.hd, (e.big || e.b ? 1.15 : 0.72) * (0.55 + 0.45 * (e.amt / e.max)), K.none); if (view.hoverWreck === e.id) this.marks.put(MARK.ring, e.x, e.z, 2.2, K.gold, 1) }
    for (const e of w.s.remains) if (seen(e.x, e.z) && this.inView(e.x, e.z)) put('bones', e.x, e.z, e.id, 0.9, K.none)
    for (const q of w.s.slabs) { const m = w.m.slabs[q.id]; if (q.ready === 1 && (view.ring || view.aim) && seen(m.x, m.z)) for (let i = 0; i < 4; i++) this.marks.put(MARK.dot, m.x + m.dx * (i / 3) * m.len, m.z + m.dz * (i / 3) * m.len, 1.6 + i * 0.6, K.ice, 0.35) }
  }
  sideColor(w, ally) { const T = w.s.teams.find((t) => t.ally === ally); return T ? this.tint(w, T.id) : K.none }
  shots(dt, w, alpha, view) {
    const S = this.sparks, bit = view.all ? 3 : 1 << view.ally
    for (const p of w.s.shots) {
      const k = Math.min(1, (p.n + alpha) / p.N), x = lin(p.ax, p.tx, k), z = lin(p.az, p.tz, k), D = Math.hypot(p.tx - p.ax, p.tz - p.az), arc = p.k === 'arc', y = (arc ? 1.5 : lin(p.y0 * 3.5 + 1.8, this.land.height(p.tx, p.tz) + 1.2, k)) + (arc ? (p.big ? 40 : 5 + D * 0.34) * 4 * k * (1 - k) : D * 0.02 * 4 * k * (1 - k))
      if (arc) this.marks.put(MARK.warn, p.tx, p.tz, p.aoe, p.team === view.team || w.s.teams[p.team].ally === view.ally ? K.gold : K.warn, k)
      if (!(w.s.g.vis[w.g.cell(x, z)] & bit)) continue
      const c = p.kind === 'acid' ? K.acid : p.kind === 'frost' ? K.ice : arc ? K.dark : K.hot, s = p.big ? 2.6 : p.k === 'shell' ? 0.7 : 0.85
      S.now(x, y, z, s, 0, 0, 0, arc ? 0 : 1, c, 1); S.now(x, y, z, s * 0.6, 0, 0, 0, 1, arc ? K.fire : K.white, 0.9)
      if (Math.random() < 0.6) S.add(x, y, z, 0, 0, 0, arc ? 0.7 : 0.35, s * 0.6, arc ? 1.1 : 0.1, arc ? K.smoke : c, arc ? 0.35 : 0.8, 0, arc ? 2 : 1)
    }
    for (const t of this.tracers) { t.d += t.v * dt; const k = t.d / t.L; if (k >= 1) { t.dead = 1; if (t.hit) S.add(t.bx, t.by, t.bz, (Math.random() - 0.5) * 3, 2, (Math.random() - 0.5) * 3, 0.25, 0.35, 0.05, t.c, 0.8, 9, 1); continue } const l = t.len / t.L; S.now(lin(t.ax, t.bx, k), lin(t.ay, t.by, k) + t.up * 4 * k * (1 - k), lin(t.az, t.bz, k), t.s, (t.bx - t.ax) * l, (t.by - t.ay) * l + t.up * 4 * (1 - 2 * k) * l, (t.bz - t.az) * l, t.arrow ? 0 : 1, t.c, 1) }
    this.tracers = this.tracers.filter((t) => !t.dead)
    for (const a of w.s.slides) { const m = w.m.slabs[a.n], x = m.x + m.dx * a.d, z = m.z + m.dz * a.d; for (let i = 0; i < 5; i++) { const k = (Math.random() - 0.5) * m.wid; S.add(x - m.dz * k, this.land.height(x, z) + 1, z + m.dx * k, m.dx * 9, 3 + Math.random() * 4, m.dz * 9, 1.6, 2.5, 6, K.snow, 0.75, 4, 2) } this.shake = Math.max(this.shake, this.inView(x, z) ? 0.5 : 0.2) }
  }
  zones(dt, w, view) {
    const S = this.sparks, r = Math.random, bit = view.all ? 3 : 1 << view.ally
    for (const z of w.s.zones) {
      if (!this.inView(z.x, z.z, z.r) || !(w.s.g.vis[w.g.cell(z.x, z.z)] & bit)) continue
      const y = Math.max(0, this.land.height(z.x, z.z)), foe = z.ally !== view.ally, puff = (n, c, a, s, kind = 2, up = 0.8) => { for (let i = 0; i < n; i++) if (r() < dt * 20) { const q = r() * 6.28, R = Math.sqrt(r()) * z.r; S.add(z.x + Math.sin(q) * R, y + 0.6 + r(), z.z + Math.cos(q) * R, (r() - 0.5) * 2, up, (r() - 0.5) * 2, 1.3, s * 0.5, s, c, a, 0, kind) } }
      if (z.k === 'fuse') this.marks.put(MARK.warn, z.x, z.z, 5.5, K.warn, 1 - (z.t - w.s.tick) / 80)
      else if (z.k === 'acid') { this.marks.put(MARK.acid, z.x, z.z, z.r, K.acid, 0.9); puff(1, K.acid, 0.3, 1.2) } else if (z.k === 'spore') { this.marks.put(MARK.acid, z.x, z.z, z.r, K.spore, 0.6); puff(3, K.spore, 0.32, 3.6) }
      else if (z.k === 'flames') puff(3, K.fire, 0.8, 1.2, 1, 2.6)
      else if (z.k === 'smoke' || z.k === 'murk') { puff(4, z.k === 'murk' ? K.violet : K.dust, z.k === 'murk' ? 0.25 : 0.5, 5); if (!foe) this.marks.put(MARK.range, z.x, z.z, z.r, K.none, 0.5) }
      else if (z.k === 'whiteout' || z.k === 'storm') { this.marks.put(MARK.storm, z.x, z.z, z.r, foe ? K.ice : K.snow, 0.85); for (let i = 0; i < (z.k === 'storm' ? 7 : 4); i++) if (r() < dt * 30) { const q = r() * 6.28, R = Math.sqrt(r()) * z.r; S.add(z.x + Math.sin(q) * R, y + r() * 4, z.z + Math.cos(q) * R, Math.cos(q) * 13, 0.6, -Math.sin(q) * 13, 0.8, 0.4, 2.2, K.snow, 0.5, 0, 0, 0.4) } }
      else if (z.k === 'mend') { this.marks.put(MARK.aura, z.x, z.z, z.r, K.good, 0.8); puff(2, K.good, 0.9, 0.35, 1, 1.8) } else if (z.k === 'roots') this.marks.put(MARK.roots, z.x, z.z, z.r, K.sap, 0.95)
      else if (z.k === 'flare') { this.marks.put(MARK.flare, z.x, z.z, z.r, K.gold, 0.6); S.now(z.x, y + 9 + Math.sin(this.time * 2) * 0.4, z.z, 3, 0, 0, 0, 1, K.gold, 1) }
    }
  }
  overlay(dt, w, view) {
    const M = this.marks
    for (const p of this.pings) { p.t += dt; M.put(MARK.order, p.x, p.z, p.r ?? 2.4, p.c, Math.min(0.99, (p.t * (p.n ?? 1)) / p.life % 1)) } this.pings = this.pings.filter((p) => p.t < p.life)
    const g = view.ghost
    if (g) {
      for (const c of g.cells) if (this.inView(w.g.cx(c.i), w.g.cz(c.i))) M.put(c.ok ? MARK.cell : MARK.bad, w.g.cx(c.i), w.g.cz(c.i), 0.94, c.ok ? K.own : K.foe, 0.9)
      if (g.t && !BUILDINGS[g.t].wall) { const x = g.x, z = g.z; this.pools.put(this.pools.get('b:' + g.t, () => buildGeo(g.t), 1), x, this.land.standing(w, x, z), z, g.rot ? Math.PI / 2 : 0, 0, 0, 1, 0, g.ok ? this.tint(w, view.team) : K.foe, 0, 9, 0, 1, 0.62) }
      const d = BUILDINGS[g.t], R = d.heat ?? d.fold ?? d.digests ?? (d.grows ? d.grows * 2 : d.atk ? d.atk.rng : d.refuel); if (R && g.x) M.put(MARK.range, g.x, g.z, R, d.heat ? K.fire : K.none, 0.8)
    }
    const a = view.aim
    if (a) { const A = ABILITIES[a.k]; if (a.from && A?.rng) M.put(MARK.range, a.from.x, a.from.z, A.rng, K.blue, 0.75); if (a.x !== undefined) M.put(MARK.area, a.x, a.z, A?.r ?? 1.4, a.far ? K.gold : a.bad ? K.foe : K.blue, 0.9) }
    if (view.front) { const f = view.front; for (const p of f) M.put(MARK.dot, p[0], p[1], 0.6, K.own, 0.9) }
    if (view.goals) for (const p of view.goals) M.put(MARK.dot, p[0], p[1], 0.5, p[2] ? K.foe : K.own, 0.55)
    if (view.gridCells) for (const c of view.gridCells) M.put(c[2] ? MARK.cell : MARK.bad, (c[0] + 0.5) * 2, (c[1] + 0.5) * 2, 0.96, c[2] ? K.none : K.foe, 0.35)
  }
  ping(x, z, c, o = {}) { this.pings.push({ x, z, c: K[c] ?? c, t: 0, life: 0.55, ...o }) }

  // ---------------------------------------------------------------- what just happened
  events(w, ev, view) {
    const S = this.sparks, r = Math.random, R = (k) => (r() - 0.5) * k, bit = view.all ? 3 : 1 << view.ally
    const burst = (x, y, z, n, c, sp, life, s0, s1, a, grav, kind) => { for (let i = 0; i < n; i++) { const q = r() * 6.28, v = sp * (0.35 + r() * 0.65), up = r() * sp * 0.9; S.add(x, y, z, Math.sin(q) * v, up, Math.cos(q) * v, life * (0.6 + r() * 0.6), s0, s1, c, a, grav, kind) } }
    for (const e of ev) {
      if (e.x === undefined || !this.inView(e.x, e.z, 6)) continue
      const vis = w.s.g.vis[w.g.cell(e.x, e.z)] & bit, y = Math.max(WATER, this.land.height(e.x, e.z))
      if (!vis && !['boom', 'slide', 'bertha'].includes(e.k)) continue
      if (e.k === 'fire') {
        const d = e.b ? BUILDINGS[e.t] : UNITS[e.t], h = e.b ? this.tallOf({ t: e.t }) * 0.8 : d.r * 0.9 + 0.5, L = Math.hypot(e.tx - e.x, e.tz - e.z) || 1, fx = (e.tx - e.x) / L, fz = (e.tz - e.z) / L, ty = Math.max(WATER, this.land.height(e.tx, e.tz)) + 0.9
        if (e.melee) { const mx = e.tx - fx * 0.8, mz = e.tz - fz * 0.8; for (let i = 0; i < 2; i++) S.add(mx + R(0.8), ty + r() * 0.6, mz + R(0.8), R(4), 2, R(4), 0.22, 0.4, 0.05, e.kind === 'frost' ? K.ice : K.hot, 0.8, 8, 1) }
        else if (e.stream) for (let i = 0; i < 7; i++) S.add(e.x + fx * (d.r + 0.5), y + 1, e.z + fz * (d.r + 0.5), fx * (12 + r() * 6) + R(2.6), 0.6 + R(1.5), fz * (12 + r() * 6) + R(2.6), 0.5 + r() * 0.2, 0.5, 2, i % 3 ? K.fire : K.hot, 0.8, -1, 1, 1)
        else if (e.arc) { S.add(e.x + fx, y + 2, e.z + fz, 0, 0, 0, 0.12, 2.6, 1.2, K.hot, 1, 0, 1); burst(e.x + fx, y + 1.6, e.z + fz, 5, K.smoke, 2, 1.1, 0.8, 2.4, 0.4, -0.5, 2) }
        else if (e.kind === 'shot') { const n = e.b ? 2 : Math.min(3, d.n ?? 1); for (let i = 0; i < n; i++) { const s = i - (n - 1) / 2; this.tracers.push({ ax: e.x + fx * (d.r ?? 1.5) + fz * s * 0.8, ay: y + h, az: e.z + fz * (d.r ?? 1.5) - fx * s * 0.8, bx: e.tx + R(1), by: ty + R(0.5), bz: e.tz + R(1), d: -i * 2.5, L, v: e.arrow ? 34 : 95, len: e.arrow ? 1.1 : 3.2, s: e.arrow ? 0.14 : 0.2, up: e.arrow ? L * 0.1 : 0, c: e.arrow ? K.arrow : K.tracer, arrow: e.arrow, hit: 1 }) } if (!e.arrow) S.add(e.x + fx * ((d.r ?? 1.5) + 0.5), y + h, e.z + fz * ((d.r ?? 1.5) + 0.5), 0, 0, 0, 0.07, 1.1, 0.5, K.hot, 1, 0, 1) }
        else S.add(e.x + fx, y + h, e.z + fz, 0, 0, 0, 0.12, 1.8, 0.6, e.kind === 'acid' ? K.acid : e.kind === 'frost' ? K.ice : K.hot, 1, 0, 1)
      } else if (e.k === 'boom') {
        const n = Math.min(3, e.r / 3), big = e.kind === 'blast' ? 1 : 0.5; if (e.kind === 'blast') { S.add(e.x, y + 0.8, e.z, 0, 0, 0, 0.16, e.r * 2.6, e.r, K.hot, 1, 0, 1); burst(e.x, y + 0.5, e.z, 10 * n, K.fire, 7 + e.r, 0.5, 0.7, 0.1, 1, 14, 1); burst(e.x, y + 0.6, e.z, 6 * n, K.smoke, 3.5, 1.8, e.r * 0.5, e.r * 1.1, 0.6, -0.6, 2); burst(e.x, y + 0.3, e.z, 7 * n, K.dirt, 6, 0.8, 0.5, 0.3, 0.9, 16, 0) } else burst(e.x, y + 0.5, e.z, 8 * n, { acid: K.acid, frost: K.ice, fire: K.fire, crush: K.dust }[e.kind] ?? K.dust, 4 + e.r * 0.5, 0.7, 0.8, e.kind === 'crush' ? 2 : 0.2, 0.8, 5, e.kind === 'crush' ? 2 : 1)
        this.shake = Math.min(1, Math.max(this.shake, (e.kind === 'blast' || e.r > 5 ? 0.2 : 0.05) * big * (view.calm ? 0.3 : 1) * Math.min(3, (e.d ?? 60) / 90) * (60 / (40 + this.at.dist))))
      } else if (e.k === 'die') {
        const d = e.b ? BUILDINGS[e.t] : UNITS[e.t], c = this.tint(w, e.team); if (e.b) { if (d.wall) { burst(e.x, y + 1, e.z, 7, K.dust, 3, 0.9, 0.7, 1.6, 0.7, 5, 0); continue } this.dying.push({ key: 'b:' + e.t, make: () => buildGeo(e.t), b: 1, x: e.x, y, z: e.z, hd: 0, c, t: 0, life: 1.5, sink: 4, n: 9 }); if (!d.trap) { burst(e.x, y + 1, e.z, 26, K.dust, 5, 1.8, 1.5, 4, 0.7, 1, 2); burst(e.x, y + 1.5, e.z, 16, K.fire, 7, 0.7, 0.9, 0.1, 1, 9, 1); this.shake = Math.max(this.shake, 0.45) } }
        else if (e.how !== 'fade') { this.dying.push({ key: 'u:' + e.t, make: () => unitGeo(e.t), x: e.x, y, z: e.z, hd: e.hd, c, t: 0, life: 1.1, sink: d.r * 1.5, n: 1 }); if (e.how === 'frozen') burst(e.x, y + 1, e.z, 9, K.ice, 3, 0.8, 0.5, 0.1, 1, 6, 1); else if (d.arm === 'machine') { burst(e.x, y + 1, e.z, 14, K.fire, 6, 0.6, 0.8, 0.1, 1, 9, 1); burst(e.x, y + 1, e.z, 8, K.smoke, 2.5, 2, 1, 3, 0.6, -0.5, 2) } else burst(e.x, y + 0.8, e.z, 6, d.f === 'bloom' ? K.sap : d.f === 'rime' ? K.ice : K.blood, 3, 0.6, 0.4, 0.2, 0.8, 9, 0) } else burst(e.x, y + 0.8, e.z, 8, K.violet, 2, 0.7, 0.4, 0.1, 0.8, 0, 1)
      } else if (e.k === 'icebreak') { burst(e.x, WATER + 0.3, e.z, 16, K.ice, 6, 0.9, 0.8, 0.3, 0.9, 13, 0); burst(e.x, WATER + 0.3, e.z, 8, K.snow, 5, 0.8, 1, 2, 0.6, 8, 0); this.ping(e.x, e.z, 'ice', { r: e.r + 2, life: 0.7 }) }
      else if (e.k === 'splash') burst(e.x, WATER + 0.2, e.z, e.big ? 18 : 8, K.snow, 5, 0.7, 0.5, 1.2, 0.7, 11, 0)
      else if (e.k === 'dig' || e.k === 'surface') burst(e.x, y + 0.4, e.z, 5, K.dirt, 3, 0.6, 0.4, 0.3, 0.9, 11, 0)
      else if (e.k === 'hammer' || e.k === 'weld' || e.k === 'strip') burst(e.x, y + 1.2, e.z, 4, K.hot, 4, 0.35, 0.28, 0.05, 1, 10, 1)
      else if (e.k === 'puff' || e.k === 'leap' || e.k === 'deploy' || e.k === 'packing') burst(e.x, y + 0.6, e.z, 12, K.snow, 4, 0.9, 1, 2.4, 0.6, 1, 0)
      else if (e.k === 'level' || e.k === 'rank' || e.k === 'heroback') { this.ping(e.x, e.z, 'gold', { r: 5, life: 0.9 }); burst(e.x, y + 1, e.z, 14, K.gold, 3.4, 1, 0.5, 0.05, 1, -1, 1) }
      else if (e.k === 'aura' || e.k === 'heal' || e.k === 'nova' || e.k === 'zap' || e.k === 'puppet' || e.k === 'net') { const c = { heal: 'good', nova: 'ice', zap: 'blue', puppet: 'violet', net: 'none' }[e.k] ?? { heat: 'fire', horn: 'gold', hold: 'blue', eye: 'gold', veil: 'snow', wind: 'snow' }[e.a] ?? 'gold'; this.ping(e.x, e.z, c, { r: e.r, life: 0.9 }); burst(e.x, y + 1, e.z, 16, K[c], e.r * 0.9, 0.7, 0.5, 0.1, 0.9, 0, 1) }
      else if (e.k === 'bloomburst') { this.ping(e.x, e.z, 'sap', { r: e.r, life: 1 }); burst(e.x, y + 0.6, e.z, 24, K.sap, e.r * 0.9, 1, 0.6, 0.1, 0.9, 3, 1) }
      else if (e.k === 'spear') this.tracers.push({ ax: e.x, ay: y + 2, az: e.z, bx: e.tx, by: y + 1.2, bz: e.tz, d: 0, L: 22, v: 60, len: 4, s: 0.4, up: 0, c: K.gold, hit: 1 })
      else if (e.k === 'built' || e.k === 'module') { this.ping(e.x, e.z, 'gold', { r: 4, life: 0.7 }); burst(e.x, y + 1, e.z, 8, K.gold, 3, 0.6, 0.3, 0.05, 0.9, 2, 1) }
      else if (e.k === 'trap') { burst(e.x, y + 0.5, e.z, 10, K.dirt, 5, 0.6, 0.5, 0.3, 1, 12, 0); this.ping(e.x, e.z, 'warn', { r: 5, life: 0.6 }) }
      else if (e.k === 'ambush') this.ping(e.x, e.z, 'violet', { r: 2.5, life: 0.5 })
      else if (e.k === 'bridge') { burst(e.x, 0.5, e.z, 26, K.dirt, 6, 1, 0.8, 0.4, 1, 12, 0); burst(e.x, 0.5, e.z, 12, K.dust, 4, 1.4, 1.5, 4, 0.6, 1, 2) }
    }
  }
  dispose() { this.unload(); this.post.dispose(); this.r.dispose() }
}
const turnDiff = (a, b) => { const d = a - b; return d - Math.PI * 2 * Math.floor(d / (Math.PI * 2) + 0.5) }
export { BUILD_MODELS }
