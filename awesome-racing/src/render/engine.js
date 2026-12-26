// Owns the renderer and everything drawn. The game hands it a world, a camera and the weather each frame.
import * as THREE from 'three'
import { SunLight } from 'three/examples/jsm/lights/SunLight.js'
import { Sky } from './sky.js'
import { makeShared } from './light.js'
import { LAYERS, Road } from './road.js'
import { Land } from './land.js'
import { Ocean } from './ocean.js'
import { PALETTE, Props } from './props.js'
import { Forest } from './trees.js'
import { Tracer } from './trace.js'
import { DriverModel } from './driver.js'
import { Dash, Mirror, Wipers, paintGeometry, screens } from './cockpit.js'
import { Post, QUALITY } from './post.js'
import { CAR_LAYERS, Car, CarModel, Rims } from './car.js'
import { picture, pictureArray } from './assets.js'
import { Particles } from './particles.js'
import { Solids } from '../world/solids.js'
import { clamp, damp, lerp, smooth } from '../sim/noise.js'

// The built-in split favours the distance. Ours keeps a tight first cascade so the car throws a crisp shadow.
function tightShadow(light, near, far) {
  const s = light.shadow; s.camera.far = far
  const base = s.updateMatrices.bind(s); s.updateMatrices = (l, view) => { s.fake ??= new THREE.PerspectiveCamera(); const f = s.fake; f.copy(view, false); f.matrixWorld.copy(view.matrixWorld); f.near = s.split(far); f.far = view.far; f.updateProjectionMatrix(); base(l, f); s._cascadeData[0].x = -1e10 }
  // average of uniform and log splits equals `near` when the camera's own near plane is chosen to suit
  s.split = (F) => { let a = 0.01, b = near; for (let i = 0; i < 30; i++) { const m = (a + b) / 2, v = ((m + F) / 2 + Math.sqrt(m * F)) / 2; if (v > near) b = m; else a = m } return a }
}

export class Engine {
  constructor(canvas, quality = 'medium') {
    this.q = QUALITY[quality]; this.canvas = canvas
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', reversedDepthBuffer: true, stencil: false })); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false; r.setClearColor(0, 1)
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(58, 16 / 9, 0.08, 24000); this.time = 0; this.w = { hour: 15, storm: 0, rain: 0, wet: 0, mist: 0 }; this.parts = []; this.ms = 16; this.cars = []
    const gl = r.getContext(); this.timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.queries = []; const di = gl.getExtension('WEBGL_debug_renderer_info'); this.gpu = di ? gl.getParameter(di.UNMASKED_RENDERER_WEBGL) : ''; this.gpuMs = {}
  }
  // everything that stays the same wherever we race; `place` adds the rest
  async load(track, models, onProgress = () => {}) {
    const r = this.r, q = this.q; let done = 0; const step = (p) => p.then((v) => { onProgress(++done / (6 + models.length)); return v })
    const [detail, carTex, photo, bark, ...cars] = await Promise.all([step(pictureArray(LAYERS.flatMap((n) => [`${n}_col`, `${n}_nrh`]))), step(pictureArray(CAR_LAYERS, 512)), step(picture(`${track.id}_photo.webp`, { aniso: 8 })), step(picture('tex/bark_col.webp', { repeat: true })), ...models.map((m) => step(CarModel.load(m))), step(DriverModel.load().then((m) => { this.figure = m })), step(Rims.load().then((m) => { this.rims = m }))]).then((l) => l.slice(0, -2))
    this.models = Object.fromEntries(cars.map((m) => [m.name, m])); this.carTex = carTex; const S = (this.sky = new Sky(r)); this.shared = makeShared(S)
    this.probe = new THREE.WebGLCubeRenderTarget(q.probe, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.shared.tProbe.value = this.probe.texture; this.blank = new THREE.WebGLCubeRenderTarget(1); this.eyes = new THREE.CubeCamera(0.4, 20000, this.probe); this.eyes.coordinateSystem = r.coordinateSystem; this.eyes.updateCoordinateSystem(); this.eyes.children.forEach((c) => c.layers.set(1)); this.face = 0
    this.detail = detail; this.bark = bark; S.mesh.layers.enable(1); this.scene.add(S.mesh); this.build(track, photo)
    const sun = (this.sun = new SunLight(0xffffff, 1)); sun.castShadow = true; sun.shadow.mapSize.set(q.shadow, q.shadow); sun.shadow.bias = -0.00028; sun.shadow.normalBias = 0.03; // negative pushes away from the surface, whichever way depth runs
    sun.shadow.radius = 1.5; tightShadow(sun, 16, q.shadowFar); this.scene.add(sun)
    this.post = new Post(r, q, this.shared); this.post.sunPos = S.sun; this.post.onSize = (w, h) => this.tracer.resize(w, h); this.fx = this.add(new Particles(this)); this.resize(); this.weather(true)
  }
  build(track, photo) {
    const r = this.r, q = this.q, S = this.shared; this.track = track; this.road = new Road(track, S, this.detail, photo); this.land = new Land(track, r, S, this.detail, photo, q.land); this.solids = new Solids(track); this.props = new Props(track, S, this.detail, this.solids); this.forest = new Forest(track, r, S, this.bark, q.trees); this.ocean = track.sea === undefined ? null : new Ocean(track, S); this.tracer = new Tracer(r, S, q, this.road)
    this.here = [this.road.object, this.land.mesh, this.land.caster, this.props.object, this.forest.object, ...(this.ocean ? [this.ocean.mesh] : [])]; this.scene.add(...this.here); this.ownTex = [photo]
    for (const m of Object.values(this.models)) { const p = m.proxy(); m.tree = this.tracer.trees.add(p.tris, p.tone) } this.tracer.world = this.tracer.trees.add(this.props.solid, this.props.solidTone); this.tracer.finish(PALETTE)
  }
  // swap one place for another, giving back the memory of the first
  async place(track) {
    const photo = await picture(`${track.id}_photo.webp`, { aniso: 8 }); for (const c of [...this.cars]) this.removeCar(c)
    const keep = new Set([this.detail, this.bark, ...Object.values(this.shared).map((u) => u.value)]), drop = (m) => { for (const u of Object.values(m?.uniforms ?? {})) if (u.value?.isTexture && !keep.has(u.value) && !u.value.isRenderTargetTexture) u.value.dispose(); m?.dispose?.() }
    for (const o of this.here) { this.scene.remove(o); o.traverse((m) => { m.geometry?.dispose(); drop(m.material); drop(m.customDepthMaterial); if (m.isInstancedMesh) m.dispose() }) } for (const v of this.land.views) v.g.dispose(); this.land.mShade.dispose(); this.land.shade.dispose(); this.land.fsq.dispose(); for (const k of this.forest.sets) k.src?.dispose(); this.forest.ta.dispose(); this.forest.tn.dispose()
    const t = this.tracer; for (const rt of [t.a, t.b, t.out]) rt.dispose(); t.trees.tex.value?.dispose(); t.roadMat.dispose(); t.blur.dispose(); this.build(track, photo); this.seen = null; this.post.frame = 0; this.tracer.resize(this.post.w, this.post.h); this.weather(true)
  }
  addCar(name, o) { const c = new Car(this.models[name], this.shared, this.carTex, this.tracer, o); c.entry.type = this.models[name].tree; this.cars.push(c); this.scene.add(c.object); if (!o?.own) c.object.traverse((m) => m.layers.enable(2)); return c }
  // people and working instruments: every car gets a driver, only the player's gets live gauges, mirrors and wipers
  fitOut(c, spec, kit) {
    if (spec.room) c.room(spec.room); c.outfit({ ...spec.choice, slot: spec.slot }, this.rims); if (spec.seat) { c.seat(this.figure, this.shared, spec.seat, kit); if (!c.own) c.driver.mesh.layers.enable(2) } if (!c.own) return; const u = c.u; this.mirror ??= new Mirror(); c.dash = new Dash(spec.dash); u.tDash.value = c.dash.tex; u.tMirror.value = this.mirror.rt.texture; u.uMirrorM.value = this.mirror.matrix; u.tBack.value = this.post.air.texture; u.uLive.value.set(1, 0)
    if (spec.screens) { const g = screens(spec.screens, spec.eye); for (const s of g.children) for (const [geo, name] of s.userData) { const m = new THREE.Mesh(paintGeometry(geo, name, 0.8), c.trim); m.frustumCulled = false; m.renderOrder = 3; s.add(m) } c.object.add(g) }
    if (spec.wipers) { c.wipers = new Wipers(c.model.parts.body_glass, spec.wipers, c.mat, c.depth); c.object.add(c.wipers.object) }
  }
  removeCar(c) { this.cars = this.cars.filter((x) => x !== c); this.scene.remove(c.object); c.dispose(this.tracer) }
  add(part) { this.parts.push(part); if (part.object) this.scene.add(part.object); return part }
  // send a block of rows of an RGBA8 texture to the GPU without re-sending the rest
  patch(tex, row, rows) { const r = this.r, gl = r.getContext(), h = r.properties.get(tex).__webglTexture; if (!h) { tex.needsUpdate = true; return } const S = r.state, w = tex.image.width; S.activeTexture(gl.TEXTURE0); S.bindTexture(gl.TEXTURE_2D, h); for (const [k, v] of [[gl.UNPACK_FLIP_Y_WEBGL, false], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false], [gl.UNPACK_ALIGNMENT, 4], [gl.UNPACK_ROW_LENGTH, 0], [gl.UNPACK_SKIP_ROWS, 0], [gl.UNPACK_SKIP_PIXELS, 0]]) S.pixelStorei(k, v); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, row, w, rows, gl.RGBA, gl.UNSIGNED_BYTE, tex.image.data, row * w * 4) }
  resize() { const c = this.canvas; if (this.output) { const [w, h] = this.output; this.r.setPixelRatio(1); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.post.scale = 1; this.fixedScale = true; this.post.setSize(w, h); return } const w = c.clientWidth || 1280, h = c.clientHeight || 720, k = Math.min(window.devicePixelRatio || 1, this.q.out); this.r.setPixelRatio(1); this.r.setSize(Math.round(w * k), Math.round(h * k), false); this.cam.aspect = w / h; this.post?.setSize(w, h) }
  // light and air follow the hour and the storm; exposure eases like an eye adjusting
  weather(now, dt = 0.016) {
    const w = this.w, S = this.sky, u = this.shared; S.set(w.hour, w.storm); S.update(this.time); this.land.updateShade(S.light, now); u.uWet.value = w.wet; u.uRain.value = w.rain; u.uNight.value = S.night; this.sun.position.copy(S.light); this.sun.color.copy(S.sunColor)
    const Y = (c) => c.r * 0.25 + c.g * 0.65 + c.b * 0.1, direct = Y(S.sunColor) * Math.max(0.1, S.light.y) * 0.32, lit = direct + Y(S.amb), want = Math.min(1.5 / Math.pow(Math.max(lit, 0.0005), 0.84) * lerp(1, 0.4, S.night), 7) * (this.bias ?? 1); this.sunny = direct / lit
    const P = this.post; P.exposure = now ? want : damp(P.exposure, want, 1.4, dt); u.uKey.value = P.exposure * 0.5; P.fog = [lerp(1, 3, w.storm) * lerp(1, 0.4, S.night), smooth(0.2, 1, w.rain) * 0.9 + smooth(0.5, 1, w.storm) * 0.15, w.mist, w.mistY ?? this.track.land.base + 100]; P.sunSeen = 1 - smooth(0.2, 0.6, w.storm); if (w.flash > 0.01) P.exposure *= 1 + w.flash * 0; P.view.flash = damp(P.view.flash, (w.flash ?? 0) * lerp(0.25, 0.9, S.night), 30, dt); this.lamps()
  }
  // Head and tail lamps for every shader, strongest at the camera first. Each lamp costs time on every pixel, so daylight keeps only a few.
  lamps() {
    const u = this.shared, S = this.sky, dim = Math.max(S.night, smooth(0.5, 1, this.w.storm) * 0.25, smooth(0.16, 0.02, S.sun.y)), L = (this.lampList ??= Array.from({ length: 40 }, () => ({ p: new THREE.Vector3(), d: new THREE.Vector3(), c: [0, 0, 0], R: 0, cone: 0, w: 0 }))), eye = this.cam.position, a = (this.va ??= new THREE.Vector3()), look = this.cam.getWorldDirection((this.vb ??= new THREE.Vector3())); let n = 0
    const put = (x, y, z, m, q, dy, dz, R, cone, r, g, b, first) => { if (n >= 40) return; const l = L[n++]; l.p.set(x, y, z).applyMatrix4(m); l.d.set(0, dy, dz).normalize().applyQuaternion(q); l.R = R; l.cone = cone; l.c[0] = r; l.c[1] = g; l.c[2] = b; const D = Math.max(0, l.p.distanceTo(eye) - 4), front = a.subVectors(l.p, eye).normalize().dot(look); l.w = first ? 1e6 : (R > 50 ? (front > 0 ? 3 : 0.8 + l.d.dot(look)) * 700 / (700 + D * D) : front > -0.2 ? r * 260 / (260 + D * D) : 0) }
    if (dim > 0.03) for (const c of this.cars) { const s = c.state; if (!s || !c.object.visible) continue; const m = c.object.matrixWorld, q = c.object.quaternion, B = c.model.info, ok = s.damage?.lamps ?? [1, 1, 1, 1], X = B.lamp?.[0] ?? 0.78, H = B.lamp?.[1] ?? B.size[1] * 0.56, z = B.lamp?.[2] ?? B.max[2] - 0.25, both = c.own && dim > 0.4
      if (s.lights) { const I = 4.6 * s.lights; if (both) { if (ok[0]) put(X, H, z, m, q, -0.052, 1, 150, 0.9, I * 0.92, I * 0.97, I, 1); if (ok[1]) put(-X, H, z, m, q, -0.052, 1, 150, 0.9, I * 0.92, I * 0.97, I, 1) } else { const k = (ok[0] + ok[1]) * 0.8; if (k) put(0, H, z, m, q, -0.052, 1, 120, 0.9, I * k * 0.92, I * k * 0.97, I * k) } }
      if (s.lights || s.brakeLight) { const I = (s.brakeLight ? 0.75 : 0.12) * (ok[2] + ok[3]) * 0.5; if (I) put(0, H + 0.1, B.min[2] - 0.12, m, q, 0, -1, 14, -0.25, I, I * 0.03, I * 0.02, 0) } }
    const list = L.slice(0, n).sort((x, y) => y.w - x.w), k = Math.min(n, Math.round(lerp(3, this.q.lamps ?? 9, smooth(0.25, 0.7, dim)))); let j = 0; for (let i = 0; i < k; i++) { const l = list[i]; if (l.w < 0.002) break; u.uLampP.value[j].set(l.p.x, l.p.y, l.p.z, l.R); u.uLampD.value[j].set(l.d.x, l.d.y, l.d.z, l.cone); u.uLampC.value[j].setRGB(...l.c); j++ } u.uLampN.value = j
  }
  // one side of the reflection cube per frame, seen from just above the car
  lookAround(p, all) {
    const r = this.r, s = this.scene, u = this.shared, old = r.getRenderTarget(), auto = r.shadowMap.autoUpdate, cp = u.uCamPos.value.clone(); r.shadowMap.autoUpdate = false; u.uProbing.value = 1; u.tProbe.value = this.blank.texture; this.eyes.position.copy(p); this.eyes.updateMatrixWorld(true); u.uCamPos.value.copy(p); this.sky.mesh.position.copy(p);
    for (let i = 0; i < (all ? 6 : 1); i++) { const c = this.eyes.children[this.face]; c.position.set(0, 0, 0); this.eyes.updateMatrixWorld(true); const cam = (this.eye ??= new THREE.PerspectiveCamera()); cam.copy(c, false); c.matrixWorld.decompose(cam.position, cam.quaternion, cam.scale); cam.layers.set(1); cam.updateMatrixWorld(true); this.land.update(cam, 3, 1); this.probe.texture.generateMipmaps = !all || i === 5; r.setRenderTarget(this.probe, this.face); r.clear(); r.render(s, cam); this.face = (this.face + 1) % 6 }
    r.setRenderTarget(old); r.shadowMap.autoUpdate = auto; u.uProbing.value = 0; u.tProbe.value = this.probe.texture; u.uCamPos.value.copy(cp)
  }
  // dt: how far the world moves. real: how long since the last frame, which differs in slow motion
  render(dt, focus = null, cam = this.cam, real = dt) {
    const r = this.r; r.info.reset(); this.time += dt; cam.updateProjectionMatrix(); const sh = this.post.shear; if (sh) { const e = cam.projectionMatrix.elements; e[8] += sh[0]; e[9] += sh[1]; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert() } cam.updateMatrixWorld(); this.weather(false, real); this.shared.uCamPos.value.copy(cam.position); this.forest.update(cam); for (const p of this.parts) p.update?.(dt, cam, this)
    this.tracer.setCars(this.cars.filter((c) => c.object.visible).map((c) => c.entry))
    this.measure(real, () => {
      const p = (this.pp ??= new THREE.Vector3()); p.copy(focus ?? cam.position); p.y += focus ? 0.75 : 0; const jump = !this.seen || this.seen.distanceToSquared(p) > 900; (this.seen ??= new THREE.Vector3()).copy(p); if (jump || this.post.frame % this.q.probeEvery === 0) this.lookAround(p, jump)
      this.sky.mesh.position.copy(cam.position); const me = this.cars[0]; if (me?.dash) { const b = this.post.air, on = !!this.inside; me.u.uBackPx.value.set(1 / b.width, 1 / b.height); me.u.uLive.value.y = on && this.post.frame > 1 ? 1 : 0; me.indoors(on); if (on) this.mirror.render(this, me) } this.land.update(cam)
      if (this.w.wet > 0.02 || this.cars[0]?.own) { if (this.post.frame && !this.noTrace) this.tracer.render(cam, this.post.scene, this.post.prev) }
      // under a storm sky the sun casts next to no shadow, so its shadow picture is only redrawn every second frame
      r.shadowMap.autoUpdate = !(this.sunny < 0.12 && dt > 0 && !jump && !(this.post.stack >= 0) && this.post.frame % 2); this.post.render(this.scene, cam, dt); r.shadowMap.autoUpdate = true
    })
  }
  measure(dt, fn) {
    const gl = this.r.getContext(), T = this.timer; let q = null; if (T && this.queries.length < 4) { q = gl.createQuery(); gl.beginQuery(T.TIME_ELAPSED_EXT, q) } const t0 = performance.now(); fn(); this.cpu = lerp(this.cpu ?? 5, performance.now() - t0, 0.1); if (q) { gl.endQuery(T.TIME_ELAPSED_EXT); this.queries.push(q) }
    while (this.queries.length && gl.getQueryParameter(this.queries[0], gl.QUERY_RESULT_AVAILABLE)) { const k = this.queries.shift(), ms = gl.getQueryParameter(k, gl.QUERY_RESULT) / 1e6; if (!gl.getParameter(T.GPU_DISJOINT_EXT) && ms > 0.2 && ms < 120) this.gms = lerp(this.gms ?? 12, ms, 0.12); gl.deleteQuery(k) }
    this.ms = lerp(this.ms, dt * 1000, 0.08); if (!this.fixedScale) this.adapt(dt)
  }
  // Resolution follows real frame pacing. GPU timers alone mislead, because an idle GPU lowers its own clock.
  adapt(dt) {
    const p = this.post, s = p.scale, A = (this.ad ??= { bad: 0, good: 0, cap: 9, t: 0 }); A.t += dt; if (A.t < 2 || dt > 0.09) return; const slow = dt > 0.0195; A.bad = A.bad * 0.97 + (slow ? 1 : 0); A.good = slow ? Math.max(0, A.good - 0.4) : A.good + dt
    if (A.bad > 9 && s > this.q.min) { p.scale = Math.max(this.q.min, s * 0.88); A.cap = s; A.bad = 0; A.good = 0; A.t = 1.2 } else if (A.good > 6 && s < 1 && (this.gms ?? 9) < 13) { const n = Math.min(1, s * 1.08); if (n < A.cap * 0.99 || A.good > 45) { p.scale = n; A.good = 0; A.bad = 0 } }
    if (p.scale !== s) p.applyScale()
  }
  // back-to-back frames with the GPU kept busy: the honest cost of a frame in milliseconds
  bench(n = 40, warm = 10, focus = null) { const gl = this.r.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), f = this.fixedScale; this.fixedScale = true; for (let i = 0; i < warm; i++) this.render(0.0167, focus); sync(); const t = performance.now(); for (let i = 0; i < n; i++) this.render(0.0167, focus); sync(); this.fixedScale = f; return (performance.now() - t) / n }
}
export { QUALITY, clamp }
