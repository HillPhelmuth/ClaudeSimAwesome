// Owns the renderer and everything drawn. The game hands it a world, a camera and the weather each frame.
import * as THREE from 'three'
import { SunLight } from 'three/examples/jsm/lights/SunLight.js'
import { Sky } from './sky.js'
import { Ground } from './ground.js'
import { Deform } from './deform.js'
import { TerrainMesh } from './terrain.js'
import { Post, QUALITY } from './post.js'
import { detailArray } from './assets.js'
import { clamp, damp, lerp, smooth } from '../sim/noise.js'

// The built-in split favours the distance. Ours keeps a tight first cascade so boots, straps and board edges cast crisp shadows.
function tightShadow(light, near, far) {
  const s = light.shadow, cam = s.camera; s.near1 = near; cam.far = far
  const base = s.updateMatrices.bind(s); s.updateMatrices = (l, view) => { const n = view.near; s.fake ??= new THREE.PerspectiveCamera(); const f = s.fake; f.copy(view, false); f.matrixWorld.copy(view.matrixWorld); f.near = s.split(far); f.far = view.far; f.updateProjectionMatrix(); base(l, f); s._cascadeData[0].x = -1e10; void n }
  // average of uniform and log splits equals `near` when the camera's own near plane is chosen to suit
  s.split = (F) => { let a = 0.01, b = near; for (let i = 0; i < 30; i++) { const m = (a + b) / 2, v = ((m + F) / 2 + Math.sqrt(m * F)) / 2; if (v > near) b = m; else a = m } return a }
}

export class Engine {
  constructor(canvas, quality = 'medium') {
    this.q = QUALITY[quality]; this.canvas = canvas; const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', reversedDepthBuffer: true, stencil: false })); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(62, 16 / 9, 0.12, 30000); this.time = 0; this.w = { hour: 11, storm: 0, fresh: 0, warm: 0.1, mist: 0, mistY: 900 }; this.parts = []; this.ms = 16
    const gl = r.getContext(); this.timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.queries = []; const di = gl.getExtension('WEBGL_debug_renderer_info'); this.gpu = di ? gl.getParameter(di.UNMASKED_RENDERER_WEBGL) : ''
  }
  async load(world, onProgress = () => {}) {
    const r = this.r, q = this.q; this.world = world; const detail = await detailArray(['snow_nrh', 'snowfield_nrh', 'rock_col', 'rock_nrh', 'cliff_col', 'cliff_nrh', 'asphalt_col']); onProgress(0.5)
    this.sky = new Sky(r); this.ground = new Ground(r, world); this.deform = new Deform(r, q); const S = this.sky, vz = world.head.village
    this.shared = { tSky: { value: S.lut.texture }, tShade: this.ground.u.tShade, uSunDir: { value: S.light }, uSunCol: { value: S.sunColor }, uAmb: { value: new THREE.Color() }, uBounce: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uTime: S.time, uWarm: { value: 0 }, uStorm: { value: 0 }, uWet: { value: 0 }, uCamPos: { value: new THREE.Vector3() }, uFresh: { value: 0 }, uCover: { value: 0 }, uWind: { value: new THREE.Vector3(2, 0, 1) }, tDetail: { value: detail }, uLit: { value: 0 }, uLamp: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -1e5, 0, 1)) }, uLampC: { value: Array.from({ length: 8 }, () => new THREE.Color(0)) }, uLampN: { value: 0 }, uHeadP: { value: new THREE.Vector4() }, uHeadD: { value: new THREE.Vector3(0, 0, 1) }, uRoad: { value: new THREE.Vector4((vz.x0 + vz.x1) / 2, 2891, 170, 4.4) } }
    this.terrain = new TerrainMesh(this.ground, this.deform, this.shared, q); this.scene.add(this.terrain.mesh, S.mesh); if (this.terrain.caster) this.scene.add(this.terrain.caster)
    const sun = (this.sun = new SunLight(0xffffff, 1)); sun.castShadow = true; sun.shadow.mapSize.set(q.shadow, q.shadow); sun.shadow.bias = 0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 1.6; tightShadow(sun, 20, q.shadowFar); this.scene.add(sun)
    this.post = new Post(r, q, this.shared); this.post.sunPos = S.sun; this.resize(); this.weather(true); onProgress(1)
  }
  add(part) { this.parts.push(part); if (part.object) this.scene.add(part.object); return part }
  resize() { const c = this.canvas; if (this.output) { const [w, h] = this.output; this.r.setPixelRatio(1); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.post.scale = 1; this.fixedScale = true; this.post.setSize(w, h); return } this.fixedScale = false; const w = c.clientWidth || 1280, h = c.clientHeight || 720, k = Math.min(window.devicePixelRatio || 1, this.q.out); this.r.setPixelRatio(1); this.r.setSize(Math.round(w * k), Math.round(h * k), false); this.cam.aspect = w / h; this.post?.setSize(w, h) }
  // light and air from hour and storm; exposure eases like an eye adjusting
  weather(now, dt = 0.016) {
    const w = this.w, S = this.sky, u = this.shared; S.set(w.hour, w.storm); this.ground.updateShade(S.light, now); S.update(this.scene, this.time); if (!S.amb) return; u.uAmb.value.copy(S.amb); u.uBounce.value.copy(S.bounce); u.uHorizon.value.copy(S.horizon); u.uWarm.value = w.warm; u.uStorm.value = w.storm; u.uFresh.value = w.fresh; u.uCover.value = Math.max(clamp(w.fresh * 3), w.storm * 0.4)
    u.uLit.value = Math.max(1 - smooth(0.0, 0.11, S.sun.y), smooth(0.72, 1, w.storm)); this.sun.position.copy(S.light); this.sun.color.copy(S.sunColor); const Y = (c) => c.r * 0.25 + c.g * 0.65 + c.b * 0.1, lit = Y(S.sunColor) * Math.max(0.08, S.light.y) * 0.32 + Y(S.amb), want = 1.38 / Math.pow(Math.max(lit, 0.0005), 0.86) * lerp(1, 0.4, S.night); this.post.exposure = now ? want : damp(this.post.exposure, Math.min(want, 24), 1.2, dt)
    this.post.fog = [w.mist * 0.004, w.mistY, smooth(0.25, 1, w.storm), lerp(1, 2.5, w.storm)]; this.post.sunSeen = 1 - smooth(0.2, 0.6, w.storm)
  }
  render(dt, cam = this.cam) {
    const r = this.r; r.info.reset(); this.time += dt; this.shared.uCamPos.value.copy(cam.position); if (cam === this.cam) cam.updateProjectionMatrix(); cam.updateMatrixWorld(); this.weather(false, dt); this.deform.update(this.world, cam.position.x, cam.position.z); this.terrain.update(cam); for (const p of this.parts) p.update?.(dt, cam, this); this.sky.mesh.position.copy(cam.position)
    this.measure(dt, () => this.post.render(this.scene, cam, dt))
  }
  measure(dt, fn) {
    const gl = this.r.getContext(), T = this.timer; let q = null; if (T && this.queries.length < 4) { q = gl.createQuery(); gl.beginQuery(T.TIME_ELAPSED_EXT, q) } const t0 = performance.now(); fn(); this.cpu = lerp(this.cpu ?? 5, performance.now() - t0, 0.1); if (q) { gl.endQuery(T.TIME_ELAPSED_EXT); this.queries.push(q) }
    while (this.queries.length && gl.getQueryParameter(this.queries[0], gl.QUERY_RESULT_AVAILABLE)) { const k = this.queries.shift(); const ms = gl.getQueryParameter(k, gl.QUERY_RESULT) / 1e6; if (!gl.getParameter(T.GPU_DISJOINT_EXT) && ms > 0.2 && ms < 120) this.gms = lerp(this.gms ?? 12, ms, 0.12); gl.deleteQuery(k) }
    this.ms = lerp(this.ms, dt * 1000, 0.08); if (!this.fixedScale) this.adapt(dt)
  }
  // The menu picture and the riding each find their own resolution, so a costly close-up never softens the ride after it.
  pace(k) { const p = this.post, was = this.kind ?? 'ride'; if (k === was) return; const all = (this.kept ??= {}); all[was] = { s: p.scale, ad: this.ad }; this.kind = k; this.ad = all[k]?.ad; if (!this.fixedScale) { p.scale = all[k]?.s ?? Math.min(1, p.scale / 0.88); p.applyScale() } }
  // Resolution follows real frame pacing. GPU timers alone mislead, because an idle GPU lowers its own clock.
  adapt(dt) {
    const p = this.post, s = p.scale, A = (this.ad ??= { bad: 0, good: 0, cap: 9, t: 0 }); A.t += dt; if (A.t < 2 || dt > 0.09) return; const slow = dt > 0.0195; A.bad = A.bad * 0.97 + (slow ? 1 : 0); A.good = slow ? Math.max(0, A.good - 0.4) : A.good + dt
    if (A.bad > 9 && s > this.q.min) { p.scale = Math.max(this.q.min, s * 0.88); A.cap = s; A.capT = A.t; A.bad = 0; A.good = 0; A.t = 1.2 } else if (A.good > 6 && s < 1 && (this.gms ?? 9) < 13) { const n = Math.min(1, s * 1.08); if (n < A.cap * 0.99 || A.good > 45) { p.scale = n; A.good = 0; A.bad = 0 } }
    if (p.scale !== s) p.applyScale()
  }
  // back-to-back frames with the GPU kept busy: the honest cost of a frame in milliseconds
  bench(n = 40, warm = 12) { const gl = this.r.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const f = this.fixedScale; this.fixedScale = true; for (let i = 0; i < warm; i++) this.render(0.0167); sync(); const t = performance.now(); for (let i = 0; i < n; i++) this.render(0.0167); sync(); this.fixedScale = f; return (performance.now() - t) / n }
}
export { QUALITY }
