// Owns the renderer and everything drawn. The game hands it a world, a camera and the weather each frame.
import * as THREE from 'three'
import { Sky } from './sky.js'
import { Ground } from './ground.js'
import { LAYERS, TerrainMesh } from './terrain.js'
import { Post, QUALITY } from './post.js'
import { Shadow } from './shadow.js'
import { Forest } from './forest.js'
import { Grass } from './grass.js'
import { ScopeLens } from './scope.js'
import { stack } from './assets.js'
import { BLOCK, GRID } from '../sim/woods.js'
import { clamp, damp, lerp, smooth } from '../sim/noise.js'

const REF = Math.tan((31 * Math.PI) / 180) // detail distances are tuned for a 62 degree view
// one way of looking at the world: the naked eye, or a scope. Everything that chooses detail or skips what is out of sight asks this
class View {
  constructor(name, ground) { this.name = name; this.ground = ground; this.fr = new THREE.Frustum(); this.pad = new THREE.Frustum(); this.m = new THREE.Matrix4(); this.pc = new THREE.PerspectiveCamera(); this.fwd = new THREE.Vector3(); this.box = new THREE.Box3() }
  set(cam, share = 1) {
    this.cam = cam; this.eye = cam.position; this.near = cam.near; const ty = Math.tan((cam.fov * Math.PI) / 360) / cam.zoom; this.zoom = (REF / ty) * share; this.ty = ty; this.half = Math.atan(ty * cam.aspect); const e = cam.matrixWorld.elements; this.fwd.set(-e[8], -e[9], -e[10]); this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.m, cam.coordinateSystem, cam.reversedDepth)
    const k = 1.45, p = this.pc; p.fov = Math.min(150, (Math.atan(ty * k) * 360) / Math.PI); p.aspect = cam.aspect; p.near = cam.near; p.far = cam.far; p.updateProjectionMatrix(); this.m.multiplyMatrices(p.projectionMatrix, cam.matrixWorldInverse); this.pad.setFromProjectionMatrix(this.m, p.coordinateSystem, p.reversedDepth); this.slack = Math.cos(Math.atan(ty * k) - Math.atan(ty))
  }
  // 64 m blocks in sight within r metres; fn(block, distance)
  blocks(r, fn, tall = 24, pad = false) { const e = this.eye, H = 2048, M = this.ground.mm[1], F = pad ? this.pad : this.fr, b = this.box, i0 = clamp(Math.floor((e.x - r + H) / BLOCK), 0, GRID - 1), i1 = clamp(Math.floor((e.x + r + H) / BLOCK), 0, GRID - 1), j0 = clamp(Math.floor((e.z - r + H) / BLOCK), 0, GRID - 1), j1 = clamp(Math.floor((e.z + r + H) / BLOCK), 0, GRID - 1), o = 256 - GRID / 2; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = i * BLOCK - H, z = j * BLOCK - H, dx = Math.max(x - e.x, 0, e.x - x - BLOCK), dz = Math.max(z - e.z, 0, e.z - z - BLOCK), d = Math.hypot(dx, dz); if (d > r) continue; const k = i + o + (j + o) * M.n; b.min.set(x - 4, M.lo[k], z - 4); b.max.set(x + BLOCK + 4, M.hi[k] + tall, z + BLOCK + 4); if (F.intersectsBox(b)) fn(i + j * GRID, d) } }
}
export class Engine {
  constructor(canvas, quality = 'medium') {
    this.q = QUALITY[quality]; this.canvas = canvas; const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', reversedDepthBuffer: true, stencil: false })); r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false; r.setClearColor(0, 1)
    this.scene = new THREE.Scene(); this.over = new THREE.Scene(); this.caster = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(62, 16 / 9, 0.06, 30000); this.glass = new THREE.PerspectiveCamera(1, 1, 7, 30000); this.time = 0; this.parts = []; this.ms = 16; this.scoped = false; this.tick = 0
    this.w = { hour: 9, storm: 0, cover: 0.35, haze: 1, fog: 0, fogTop: 720, fogSoft: 30, rain: 0, wet: 0, flash: 0 }; const gl = r.getContext(); this.timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.queries = []; const di = gl.getExtension('WEBGL_debug_renderer_info'); this.gpu = di ? gl.getParameter(di.UNMASKED_RENDERER_WEBGL) : ''
  }
  async load(T, woods, onProgress = () => {}) {
    const r = this.r, q = this.q, V = (v) => ({ value: v }); this.T = T; const [col, nrm] = [await stack(r, LAYERS.map((n) => `tex/${n}`), 1024, { srgb: true, aniso: 3 }), await stack(r, LAYERS.map((n) => `tex/${n}_n`), 1024, { aniso: 2 })]; onProgress(0.3)
    const S = (this.sky = new Sky(r)); this.ground = new Ground(r, T); this.uEyeP = V(new THREE.Vector3()); this.view = { eye: new View('eye', this.ground), glass: new View('glass', this.ground) }
    this.G = { tSky: V(S.lut.texture), tShade: this.ground.tShade, uSunDir: V(S.light), uSunCol: V(S.sunColor), uAmb: V(new THREE.Color()), uBounce: V(new THREE.Color()), uTime: S.time, uFlash: S.flash, uWetness: V(0), uLod: V(1), uCamPos: V(new THREE.Vector3()), tShA: V(null), tShB: V(null), uShA: V(new THREE.Matrix4()), uShB: V(new THREE.Matrix4()), uShK: V(new THREE.Vector4()), uLamp: V(Array.from({ length: 8 }, () => new THREE.Vector4(0, -1e5, 0, 1))), uLampC: V(Array.from({ length: 8 }, () => new THREE.Color(0))), uLampD: V(Array.from({ length: 8 }, () => new THREE.Vector3())), uLampN: V(0), tGust: V(this.ground.gust), uWind: V(new THREE.Vector4(1, 0, 2, 0.4)), uCarry: V(new THREE.Vector2()), uPress: V(Array.from({ length: 6 }, () => new THREE.Vector4(0, 1e6, 1, 0))), tCol: V(col), tNrm: V(nrm) }
    this.terrain = new TerrainMesh(this.ground, this.G, q); this.scene.add(this.terrain.mesh, S.mesh); this.shadows = { eye: new Shadow(r, q.shadow), glass: new Shadow(r, q.shadow) }; this.post = new Post(r, q, this.G); this.post.sunPos = S.sun; this.lens = new ScopeLens(this); this.resize()
    this.forest = new Forest(this); await this.forest.load(woods, (k) => onProgress(0.3 + k * 0.6)); this.scene.add(this.forest.object); this.caster.add(this.forest.casters); this.grass = new Grass(this); await this.grass.load(); this.scene.add(this.grass.object); this.weather(true); onProgress(1)
  }
  // a part may have: object (drawn), over (drawn after the air), caster (throws shadows), update(dt, engine), view(v)
  add(p) { this.parts.push(p); if (p.object) this.scene.add(p.object); if (p.over) this.over.add(p.over); if (p.caster) this.caster.add(p.caster); return p }
  drop(p) { this.parts = this.parts.filter((x) => x !== p); if (p.object) this.scene.remove(p.object); if (p.over) this.over.remove(p.over); if (p.caster) this.caster.remove(p.caster) }
  resize() { const c = this.canvas; if (this.output) { const [w, h] = this.output; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.post.scale = 1; this.fixed = true; this.post.setSize(w, h) } else { const w = c.clientWidth || 1280, h = c.clientHeight || 720, k = Math.min(window.devicePixelRatio || 1, this.q.out); this.r.setPixelRatio(1); this.r.setSize(Math.round(w * k), Math.round(h * k), false); this.cam.aspect = w / h; this.post.setSize(w, h) } this.lens.size(this.post.H) }
  wind(w) { const u = this.G; this.airy = w; u.uWind.value.set(w.dir[0], w.dir[1], w.speed, w.gust) }
  // light and air from hour and weather; exposure eases like an eye adjusting
  weather(now, dt = 0.016) {
    const w = this.w, S = this.sky, u = this.G; S.set(w.hour, w.storm, w.cover, w.haze); this.ground.updateShade(S.light, now); S.update(this.time); if (!S.amb) return; u.uAmb.value.copy(S.amb); u.uBounce.value.copy(S.bounce).multiplyScalar(0.32); u.uWetness.value = w.wet; u.uFlash.value = w.flash
    const Y = (c) => c.r * 0.25 + c.g * 0.65 + c.b * 0.1, lit = Y(S.sunColor) * Math.max(0.1, S.light.y) * 0.3 + Y(S.amb), want = Math.min((2.5 / Math.pow(Math.max(lit, 0.0004), 0.86)) * lerp(1, 0.34, S.night) * lerp(1, 0.52, smooth(0.15, 0.9, w.storm)), 60); this.want = want; this.post.exposure = now ? want : damp(this.post.exposure, want, 1.2, dt); this.post.fog = [w.fog, w.fogTop, w.fogSoft, Math.max(w.rain, smooth(0.55, 1, w.storm) * 0.6) * 0.7]; { /* the eye takes the blue out of shade, but not all of it */ const a = u.uAmb.value, l = Y(a) + 1e-6, k = Math.min(0.85, 0.42 * smooth(0.6, 0.1, S.light.y) + 0.12 + 0.2 * smooth(0.8, 1, w.cover) * (1 - S.night)) /* cloud light is nearly grey */, W = this.post.wb.value, f = (c) => Math.min(1.5, Math.max(0.66, Math.pow(l / (c + 1e-6), k))); W.set(f(a.r), f(a.g), f(a.b)); const n = 0.25 * W.x + 0.65 * W.y + 0.1 * W.z; W.multiplyScalar(1 / n) } this.post.haze = w.haze * lerp(1, 2.6, w.storm); this.post.sunSeen = 1 - smooth(0.2, 0.6, w.storm); if (this.airy) u.uCarry.value.set((this.airy.carry[0] * this.time) % 768, (this.airy.carry[1] * this.time) % 768)
  }
  // shadow pictures laid round a point. The wide one is redrawn less often, since little in it moves
  cast(v, name, c, r0, r1, now) {
    const S = this.shadows[name], L = this.sky.light, u = this.G; if (Math.max(this.sky.sunColor.r, this.sky.sunColor.g) < 0.004) { u.uShK.value.w = 0; return } const draw = (i, r) => { const f = v.fwd, m = S.maps[i], cc = (this._c ??= new THREE.Vector3()).copy(c); if (name === 'eye') cc.addScaledVector(f, r * 0.55); S.fit(i, cc, r, L); this.forest.shadow(i, m.c, r, L); for (const p of this.parts) p.shadow?.(i, m.c, r); S.draw(i, this.caster) }
    const b = S.maps[1]; draw(0, r0); b.age++; if (now || b.age > 5 || Math.abs(b.r - r1) > r1 * 0.12 || b.c.distanceTo(c) > r1 * 0.75) draw(1, r1); S.apply({ ...u }) }
  look(v, cam, share) { cam.updateProjectionMatrix(); cam.updateMatrixWorld(); v.set(cam, share); this.G.uCamPos.value.copy(cam.position); this.uEyeP.value.copy(cam.position); this.G.uLod.value = 1 / v.zoom; this.terrain.view(v); this.forest.view(v); this.grass.view(v); for (const p of this.parts) p.view?.(v); this.sky.mesh.position.copy(cam.position) }
  // the wide picture; through the scope it is only wanted now and then, for the corners
  wide(now) { const v = this.view.eye, c = this.cam; this.look(v, c, this.post.h / 696); this.cast(v, 'eye', c.position, 15, this.q.wide, now); this.post.shoot(this.scene, c, this.post.main, this.over) }
  // the magnified picture. aim: distance of whatever is in the middle, where the shadows should be sharp
  narrow(aim) { const v = this.view.glass, g = this.glass, L = this.lens; g.fov = (L.s.fov * 180) / Math.PI; g.aspect = 1; this.look(v, g, L.frame.h / 696); const f = v.fwd, c = (this._a ??= new THREE.Vector3()).copy(g.position).addScaledVector(f, aim), r = clamp(aim * v.ty * 2.2, 7, 70); this.cast(v, 'glass', c, r, clamp(r * 6, 60, 220), false); this.post.shoot(this.scene, g, L.frame, this.over) }
  render(dt, real = dt) {
    this.r.info.reset(); this.time += dt; this.tick++; this.weather(false, dt); for (const p of this.parts) p.update?.(dt, this)
    this.measure(real, () => { if (this.scoped) { const k = this.glass, s = this.sideAt; if (!s || s.distanceTo(k.position) > 1.5 || this.sideF.dot(this.view.glass.fwd) < 0.996 || this.sideT > 4) { this.wide(); this.lens.soften(this.post.main.air); this.sideAt = (s ?? new THREE.Vector3()).copy(k.position); this.sideF = (this.sideF ?? new THREE.Vector3()).copy(this.view.eye.fwd); this.sideT = 0 } this.sideT += dt; this.narrow(this.aim ?? 300); this.lens.finish() } else { this.sideAt = null; this.wide(); this.post.finish(this.cam) } })
  }
  // draw one of everything while a loading screen is up, so that no shader has to be prepared in the middle of a shot
  rehearse() {
    const was = this.scoped, old = []; for (const s of [this.scene, this.over, this.caster]) s.traverse((o) => { if (!o.isMesh && !o.isPoints && !o.isLine) return; const g = o.geometry; old.push([o, o.visible, g.instanceCount]); o.visible = true; if (g.isInstancedBufferGeometry) g.instanceCount = Math.min(2, Math.max(1, Number.isFinite(g.instanceCount) ? g.instanceCount : 1)) })
    this.post.shoot(this.scene, this.cam, this.post.main, this.over); this.post.shoot(this.scene, this.glass, this.lens.frame, this.over); for (const S of Object.values(this.shadows)) for (const i of [0, 1]) S.draw(i, this.caster); for (const [o, v, n] of old.reverse()) { o.visible = v; if (n !== undefined) o.geometry.instanceCount = n } this.sideAt = null; this.scoped = true; this.render(0); this.scoped = false; this.render(0); this.scoped = was
  }
  measure(dt, fn) {
    const gl = this.r.getContext(), T = this.timer; let q = null; if (T && this.queries.length < 4) { q = gl.createQuery(); gl.beginQuery(T.TIME_ELAPSED_EXT, q) } const t0 = performance.now(); fn(); this.cpu = lerp(this.cpu ?? 5, performance.now() - t0, 0.1); if (q) { gl.endQuery(T.TIME_ELAPSED_EXT); this.queries.push(q) }
    while (this.queries.length && gl.getQueryParameter(this.queries[0], gl.QUERY_RESULT_AVAILABLE)) { const k = this.queries.shift(), ms = gl.getQueryParameter(k, gl.QUERY_RESULT) / 1e6; if (!gl.getParameter(T.GPU_DISJOINT_EXT) && ms > 0.2 && ms < 120) this.gms = lerp(this.gms ?? 12, ms, 0.12); gl.deleteQuery(k) } this.ms = lerp(this.ms, dt * 1000, 0.08); if (!this.fixed) this.adapt(dt)
  }
  // Resolution follows real frame pacing. GPU timers alone mislead, because an idle GPU lowers its own clock.
  adapt(dt) {
    const p = this.post, s = p.scale, A = (this.ad ??= { bad: 0, good: 0, cap: 9, t: 0 }); A.t += dt; if (A.t < 2 || dt > 0.09) return; const slow = dt > 0.0195; A.bad = A.bad * 0.97 + (slow ? 1 : 0); A.good = slow ? Math.max(0, A.good - 0.4) : A.good + dt
    if (A.bad > 9 && s > this.q.min) { p.scale = Math.max(this.q.min, s * 0.88); A.cap = s; A.bad = 0; A.good = 0; A.t = 1.2 } else if (A.good > 6 && s < 1 && (this.gms ?? 9) < 13) { const n = Math.min(1, s * 1.08); if (n < A.cap * 0.99 || A.good > 45) { p.scale = n; A.good = 0; A.bad = 0 } } if (p.scale !== s) { p.applyScale(); this.lens.size(p.H) }
  }
  // back-to-back frames with the GPU kept busy: the honest cost of a frame in milliseconds
  bench(n = 40, warm = 12, each) { const gl = this.r.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), f = this.fixed; this.fixed = true; for (let i = 0; i < warm; i++) { each?.(i); this.render(0.0167) } sync(); const t = performance.now(); for (let i = 0; i < n; i++) { each?.(i + warm); this.render(0.0167) } sync(); this.fixed = f; return (performance.now() - t) / n }
}
export { QUALITY }
