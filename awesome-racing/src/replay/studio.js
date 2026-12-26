// The replay desk and the photo booth: scrub through what was recorded, cut between cameras, fly your own, save film and stills.
import * as THREE from 'three'
import { Rig } from '../camera/camera.js'
import { Crew, INSIDE } from './cameras.js'
import { clamp, damp, smooth } from '../sim/noise.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
export const SIZES = { '720p': [1280, 720], '1080p': [1920, 1080], Square: [1080, 1080], Tall: [1080, 1920] }, SHAPES = { '16:9': 16 / 9, '3:2': 1.5, '1:1': 1, '4:5': 0.8, '9:16': 9 / 16, '2.39:1': 2.39 }
export const LOOKS = ['Clean', 'Film', 'Slide film', 'Black and white']
export const toFov = (mm) => (2 * Math.atan(12 / mm) * 180) / Math.PI, toMm = (fov) => 12 / Math.tan((fov * Math.PI) / 360) // a full-frame sensor, 24 mm high
const FRESH = { mm: 50, stop: 2.8, shutter: 1 / 60, focus: 6, auto: true, ev: 0, roll: 0, pan: true, look: 0, shape: '16:9', warm: 0 }
const RADICAL = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b) } return r }

export class Studio {
  constructor(game) { this.g = game; this.on = false; this.photo = false; this.shot = { ...FRESH }; this.opts = { cam: 'tv', slow: true, loop: false, size: '1080p', look: 0 }; this.held = new Set(); this.off = []; this.free = { p: V(), yaw: 0, pitch: 0, fov: 40 }; this.speed = 1; this.pushT = 0; this.env = new Float32Array(9) }

  // ------------------------------------------------------------ opening and closing
  open(photo = false) {
    const g = this.g, R = g.rec; if (!R || R.empty || this.on) return false; this.on = true; this.back = g.state.mode; [this.t0, this.t1] = R.span; this.in = this.t0; this.out = this.t1; this.who = Math.max(0, R.cars.indexOf(g.me)); this.t = photo ? this.t1 : this.t0; this.playing = !photo; this.speed = 1; this.jump = true; this.crew = g.crew?.T === g.track ? g.crew : (g.crew = new Crew(g.track)); this.rig = new Rig(g.track); this.attach = photo; this.keepScale = [g.e.fixedScale, g.e.post.scale]
    for (const c of g.draw) { c.live = c.sim; c.sim = R.stand[R.cars.indexOf(c.live)] } this.tape = { weather: { rain: 0, mist: 0, storm: 0, wind: [0, 0, 0] }, cars: R.stand, laps: g.race.laps, mode: g.race.mode, time: this.t }; g.hud.show(false); g.audio.hush(photo); this.listen(); this.dropBits(); this.pose(0); if (photo) this.enter(); g.put({ mode: photo ? 'photo' : 'replay' }); this.push(true); return true
  }
  close() {
    const g = this.g; if (!this.on) return; this.cancel(); this.still(false); this.on = this.photo = false; for (const f of this.off.splice(0)) f(); this.held.clear(); this.dropBits(); for (const c of g.draw) { c.sim = c.live; c.live = null } const v = g.e.post.view; Object.assign(v, { dof: 0, look: 0, tint: [1, 1, 1], bars: 0 }); g.e.bias = 1; [g.e.fixedScale, g.e.post.scale] = this.keepScale; g.e.post.applyScale(); g.e.cam.clearViewOffset(); g.paintAll(); g.rig.fresh = true; g.e.seen = null; g.audio.setCars(g.me.spec.engine, g.draw.slice(1).map((c) => c.sim.spec.engine)); g.audio.hush(true); g.put({ mode: this.back, studio: null })
  }
  dropBits() { for (const b of this.g.bits ?? []) b.g.removeFromParent(); this.g.bits = []; for (const c of this.g.draw) c.mend() }
  listen() {
    const on = (t, k, f, o) => { t.addEventListener(k, f, o); this.off.push(() => t.removeEventListener(k, f, o)) }, C = this.g.canvas; let drag = null, moved = 0
    on(C, 'pointerdown', (e) => { drag = [e.clientX, e.clientY]; moved = 0; C.setPointerCapture?.(e.pointerId); document.activeElement?.blur() }); on(window, 'pointerup', (e) => { if (drag && moved < 4 && this.photo && e.target === C) this.focusAt(e.clientX, e.clientY); drag = null })
    on(C, 'pointermove', (e) => { if (!drag || this.job) return; const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; moved += Math.abs(dx) + Math.abs(dy); if (moved < 4) return; this.fly(); const k = (this.free.fov / 40) * 0.0026; this.free.yaw += dx * k; this.free.pitch = clamp(this.free.pitch + dy * k, -1.5, 1.5); drag = [e.clientX, e.clientY]; this.touch() })
    on(C, 'wheel', (e) => { e.preventDefault(); if (this.job) return; this.fly(); this.zoom(Math.exp(-e.deltaY * 0.0009)) }, { passive: false })
    on(window, 'keydown', (e) => { if (/SELECT|TEXTAREA/.test(e.target?.tagName ?? '')) return; const k = e.code; if (k === 'Space') { if (e.target?.tagName === 'BUTTON') return; e.preventDefault(); if (this.photo) this.save(); else this.toggle() } else if ((k === 'ArrowLeft' || k === 'ArrowRight') && e.target?.type !== 'range' && !this.photo) { e.preventDefault(); this.playing = false; this.seek(this.t + (k === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 2 : 1 / 30)) } else if (/^Key[WASDQE]$|^Shift/.test(k)) { this.held.add(k); if (!k.startsWith('Shift')) this.fly() } else if (k === 'KeyH' && !e.repeat) this.g.put({ bare: !this.g.state.bare }) })
    on(window, 'keyup', (e) => this.held.delete(e.code)); on(window, 'blur', () => this.held.clear())
  }

  // ------------------------------------------------------------ the desk
  get hero() { return this.g.rec.stand[this.who] }
  get own() { return this.g.draw[0].sim === this.hero }
  toggle() { if (this.job) return; if (!this.playing && this.t >= this.out - 0.02) this.seek(this.in); this.playing = !this.playing; this.push(true) }
  seek(t) { const n = clamp(t, this.t0, this.t1); if (Math.abs(n - this.t) > 0.1 || n < this.t) this.jump = true; this.t = n; this.touch(); this.push(true) }
  trim(k, t) { if (k === 'in') this.in = clamp(t, this.t0, this.out - 0.5); else this.out = clamp(t, this.in + 0.5, this.t1); this.push(true) }
  // dragging along the timeline: the moment itself, or either end of the clip
  grab(e) { this.hand = e.target.dataset.grab ?? 'now'; e.currentTarget.setPointerCapture(e.pointerId); if (this.hand === 'now') this.drag(e) }
  drag(e) { if (!this.hand) return; const b = e.currentTarget.getBoundingClientRect(), t = this.t0 + clamp((e.clientX - b.x) / b.width) * (this.t1 - this.t0); if (this.hand === 'now') this.seek(t); else this.trim(this.hand, t) }
  drop() { this.hand = null }
  set(p) { Object.assign(this.opts, p); if (p.cam) { if (p.cam === 'free') this.fly(); else this.flying = false; this.crew.cut = true; this.rig.fresh = true } this.push(true) }
  follow(i) { this.who = i; if (!this.own && INSIDE.includes(this.opts.cam)) this.opts.cam = 'tv'; this.jump = true; this.crew.cut = true; const g = this.g; g.audio.setCars(this.hero.spec.engine, g.rec.stand.filter((c) => c !== this.hero).map((c) => c.spec.engine)); this.touch(); this.push(true) }
  setSpeed(v) { this.speed = v; this.push(true) }
  // slow motion through a heavy hit
  pace(t) { if (!this.opts.slow || this.opts.cam !== 'tv' || this.speed !== 1) return this.speed; let k = 1; for (const n of this.g.rec.notes) if (n.id === this.hero.id && n.e.k === 'crash' && n.e.a > 0.3) k = Math.min(k, 1 - 0.78 * smooth(n.t - 0.5, n.t - 0.2, t) * (1 - smooth(n.t + 0.9, n.t + 1.4, t))); return k }
  // take the camera from wherever it is now
  fly() { if (this.flying) return; const c = this.g.e.cam, d = V(0, 0, -1).applyQuaternion(c.quaternion); this.free.p.copy(c.position); this.free.yaw = Math.atan2(-d.x, -d.z); this.free.pitch = Math.asin(clamp(d.y, -1, 1)); this.free.fov = clamp(c.fov, 4, 100); this.flying = true; this.shot.mm = toMm(this.free.fov); if (!this.photo) this.opts.cam = 'free'; this.home = this.hero.o.slice(); this.touch(); this.push(true) }
  zoom(k) { this.setShot({ mm: clamp(toMm(this.free.fov) * k, 12, 400) }) }
  gamepad(dt) { const G = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected && p.mapping === 'standard'); if (!G) return [0, 0, 0]; const z = (v) => (Math.abs(v) < 0.14 ? 0 : v), a = G.axes.map(z), up = G.buttons[7].value - G.buttons[6].value; if (a[0] || a[1] || a[2] || a[3] || Math.abs(up) > 0.05) { this.fly(); this.free.yaw -= a[2] * dt * 1.5 * (this.free.fov / 50); this.free.pitch = clamp(this.free.pitch - a[3] * dt * 1.2 * (this.free.fov / 50), -1.5, 1.5); if (a[2] || a[3]) this.touch() } return [a[0], up, a[1]] }

  // ------------------------------------------------------------ every frame
  frame(real) {
    if (!this.on) return; if (this.job?.still) return; const before = this.t; let step = 0; if (this.playing) { step = Math.min(real, 0.1) * this.pace(this.t); this.t += step; if (this.t >= this.out) { this.t = this.out; if (this.job) this.finish(); else if (this.opts.loop) { this.t = this.in; this.jump = true } else this.playing = false } }
    this.move(real); this.pose(step, before); this.look(step, real); this.draw(step, real); if ((this.pushT -= real) < 0) this.push()
  }
  move(dt) {
    const pad = this.gamepad(dt); if (!this.flying) return; const H = this.held, d = V((H.has('KeyD') ? 1 : 0) - (H.has('KeyA') ? 1 : 0) + pad[0], (H.has('KeyE') ? 1 : 0) - (H.has('KeyQ') ? 1 : 0) + pad[1], (H.has('KeyS') ? 1 : 0) - (H.has('KeyW') ? 1 : 0) + pad[2]); if (d.lengthSq() < 1e-4) return
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.free.pitch, this.free.yaw, 0, 'YXZ')), v = H.has('ShiftLeft') || H.has('ShiftRight') ? 24 : this.photo ? 2.2 : 6; this.free.p.addScaledVector(d.applyQuaternion(q), v * dt); this.touch()
  }
  // put every car where it was, with its damage, weather, and the wet road
  pose(step, before = this.t) {
    const g = this.g, R = g.rec, f = R.find(this.t), E = R.envAt(this.t, this.env, f), w = g.e.w, W = this.tape.weather; for (let i = 0; i < R.K; i++) R.pose(i, this.t, f); this.tape.time = this.t; w.hour = this.hour ?? E[0]; w.storm = W.storm = E[1]; w.rain = W.rain = E[2]; w.mist = W.mist = E[3]; W.wind[0] = E[4]; W.wind[2] = E[5]; w.flash = E[6]; w.wet = E[8]; g.e.shared.uWind.value.set(E[4], 0, E[5]); g.dark = g.e.sky.sun.y < 0.09 || E[1] > 0.75 || E[3] > 0.4 ? 1 : 0
    const r = g.e.road, n = g.track.n; if (this.jump) { if (R.paint(r.water, 0, n - 1, this.t)) r.waterTex.needsUpdate = true; this.row = 0 } else if (R.soaks.length && step) { this.flip = !this.flip; const a = this.flip ? clamp(Math.floor(this.hero.s) - 30, 0, n - 1) : (this.row = ((this.row ?? 0) + 224) % n), b = Math.min(n - 1, a + 160); R.paint(r.water, a, b, this.t); g.e.patch(r.waterTex, a, b - a + 1) }
    if (this.jump) { this.dropBits(); this.preroll() } for (const x of R.notes) if (step > 0 && !this.jump && x.t > before && x.t <= this.t) this.happen(x)
    g.show(0, this.jump ? 0.3 : step, this.tape); g.flyBits(step); for (const c of g.draw) if (step && c.object.visible) { const d = c.object.position.distanceTo(g.e.cam.position); if (d < 220) g.e.fx.car(c.sim, step, d < 60 ? 1 : 0.4) } if (this.jump) { this.crew.cut = true; this.rig.fresh = true; g.e.seen = null; g.e.w.wetK = null }
  }
  // after a cut, bring back the spray and smoke that was already hanging in the air
  preroll() { const g = this.g, R = g.rec, fx = g.e.fx; fx.wipe(); for (let q = 26; q > 0; q--) { const t = this.t - q * 0.05; if (t < this.t0) continue; const f = R.find(t); fx.back = q * 0.05; for (const c of g.draw) { const i = R.cars.indexOf(c.live); if (Math.hypot(c.sim.p[0] - this.hero.p[0], c.sim.p[2] - this.hero.p[2]) < 120) fx.car(R.pose(i, t, f), 0.05, 1) } } fx.back = 0; const f = R.find(this.t); for (let i = 0; i < R.K; i++) R.pose(i, this.t, f) }
  happen(x) { const g = this.g, c = g.rec.stand[x.id], e = x.e, d = Math.hypot(c.p[0] - g.e.cam.position.x, c.p[2] - g.e.cam.position.z); if (e.k === 'crash') { g.e.fx.burst(e.at, c.v, e.a); if (c.wet < 0.7) g.e.fx.sparks(e.at, c.v, 10 + e.a * 40) } if (e.k === 'panel') g.throwPanel(c, e.name); if (c === this.hero || d < 60) g.audio.event({ ...e, a: (e.a ?? 1) * (c === this.hero ? 1 : 1 - d / 60) }, c) }
  look(step, real) {
    const g = this.g, e = g.e, cam = e.cam, F = this.free, c = this.hero, v = e.post.view, cut = this.jump, o = this.opts; let type = this.flying || this.photo ? 'free' : o.cam === 'tv' ? this.crew.direct(c, this.own) : o.cam; if (INSIDE.includes(type) && !this.own) type = 'chase'; e.inside = false; v.rim = 0; v.fog = 0; v.wet = damp(v.wet, 0, 4, real); v.look = this.photo ? this.shot.look : o.look; v.blur = this.photo ? 0 : 1; let dof = 0, focus = 10
    if (type === 'free') {
      if (this.attach && this.home) { for (let i = 0; i < 3; i++) F.p.setComponent(i, F.p.getComponent(i) + c.o[i] - this.home[i]) } this.home = c.o.slice(); this.crew.floor(F.p, 0.12); cam.up.set(0, 1, 0); cam.position.copy(F.p); cam.quaternion.setFromEuler(new THREE.Euler(F.pitch, F.yaw, (this.shot.roll * Math.PI) / 180, 'YXZ')); cam.fov = F.fov; cam.near = 0.05; focus = this.focusNow(cam); if (this.photo) dof = this.blurFor(cam.fov, this.shot.stop, focus)
    } else if (type === 'chase' || INSIDE.includes(type)) { const car = g.draw.find((d) => d.sim === c); if (this.rig.view !== type) this.rig.set(type); this.rig.move = g.o.headMove; this.rig.update(cam, car.state, c, Math.max(step, 1e-4)); e.inside = INSIDE.includes(type); if (type === 'helmet') v.rim = 0.92; this.crew.type = type } else { this.crew.film(cam, type, c, step, this.t, g.rec.stand.filter((q) => q !== c)); const p = V(...c.o); p.y += 0.6; focus = p.sub(cam.position).dot(cam.getWorldDirection(V())); if (type === 'side' || type === 'low' || type === 'orbit') dof = this.blurFor(cam.fov, 4, focus) }
    if (type !== this.last || cut) { e.post.frame = 0; e.seen = cut ? null : e.seen; this.last = type } v.dof = dof; v.focus = Math.max(0.2, focus); e.bias = this.photo ? 2 ** this.shot.ev : 1; const k = this.photo ? this.shot.warm : 0; v.tint = [1 + 0.16 * k, 1, 1 - 0.2 * k]; e.post.flow.set(0, 0); this.jump = false
  }
  // lens blur as a share of the frame height, from focal length, f-number and distance, the way a real lens does it
  blurFor(fov, stop, focus) { const f = toMm(fov) / 1000, S = Math.max(focus, f * 2); return ((f * f) / (stop * (S - f))) * 0.5 / 0.024 * 45 }
  focusNow(cam) { if (!this.shot.auto) return this.shot.focus; const c = this.hero, d = cam.getWorldDirection(V()), S = c.spec, near = V(...c.o).addScaledVector(V(...c.U), 0.55), to = cam.position.clone().sub(near), z = clamp(to.dot(V(...c.F)), -S.size[2] * 0.42, S.size[2] * 0.42), x = clamp(to.dot(V(...c.L)), -S.size[0] * 0.45, S.size[0] * 0.45); near.addScaledVector(V(...c.F), z * 0.9).addScaledVector(V(...c.L), x); const k = Math.max(0.3, near.sub(cam.position).dot(d)); this.shot.focus = k; return k }
  draw(step, real) {
    const g = this.g, e = g.e; g.focus.set(...this.hero.o); const m = e.cam.matrixWorld.elements; g.right = [m[0], 0, m[2]]; if (this.photo) { this.expose(); return } e.fixedScale = !!this.job || this.pace(this.t) < 0.9; e.render(step || 1e-4, g.focus, e.cam, real); const s = this.playing ? this.pace(this.t) : 0; if (s !== this.vol) { this.vol = s; g.audio.duck(s === 0 ? 0 : s < 0.9 ? 0.45 : 1) } if (step) g.audio.update(real, this.tape, this.hero, e.cam.position.toArray(), g.right, e.inside, s)
  }

  // ------------------------------------------------------------ photographs
  enter() { this.photo = true; this.playing = false; this.crew.cut = true; if (!this.flying) { const c = this.hero, a = Math.atan2(c.F[0], c.F[2]) + 0.62, cam = this.g.e.cam; if (this.back !== 'replay' && !this.fromReplay) { cam.position.set(c.o[0] + Math.sin(a) * 6.2, c.o[1] + 1.05, c.o[2] + Math.cos(a) * 6.2); this.crew.floor(cam.position, 0.35); cam.fov = toFov(50); cam.up.set(0, 1, 0); cam.lookAt(c.o[0], c.o[1] + 0.58, c.o[2]); cam.updateMatrixWorld() } this.fly() } this.shot.mm = toMm(this.free.fov); this.attach = true; this.shot.auto = true; this.still(true) }
  toPhoto() { if (this.job) return; this.fromReplay = true; this.enter(); this.g.audio.duck(0); this.g.put({ mode: 'photo' }); this.push(true) }
  toReplay() { this.still(false); this.photo = false; this.flying = false; this.fromReplay = false; this.hour = undefined; this.shape(null); if (this.opts.cam === 'free') this.opts.cam = 'tv'; this.jump = true; this.g.audio.hush(false); this.g.put({ mode: 'replay' }); this.push(true) }
  leave() { if (this.photo && this.fromReplay) this.toReplay(); else this.close() }
  still(on) { const e = this.g.e, P = e.post, C = this.g.canvas; e.fixedScale = on || this.keepScale[0]; if (on && !this.px0) { this.px0 = P.q.px; P.q.px = Math.max(P.q.px, Math.min(2.4e6, C.clientWidth * C.clientHeight * 1.5)); P.scale = 1; P.setSize(C.clientWidth, C.clientHeight) } else if (!on) { if (this.px0) { P.q.px = this.px0; this.px0 = 0; P.setSize(C.clientWidth, C.clientHeight) } this.shape(null); P.stop(); this.hour = undefined } this.touch() }
  setShot(p) { Object.assign(this.shot, p); if (p.mm) this.free.fov = toFov(p.mm); if (p.focus !== undefined) this.shot.auto = false; if (p.shape) this.shape(p.shape); this.touch(); this.push(true) }
  setHour(h) { this.hour = h; this.jump = true; this.touch(); this.push(true) }
  shape(k) { this.frameShape = k && SHAPES[k] ? SHAPES[k] : null; this.g.put({ shape: this.frameShape }) }
  // anything that changes the picture starts the exposure again
  touch() { this.n = 0; this.quiet = 0 }
  focusAt(x, y) { const C = this.g.canvas.getBoundingClientRect(), z = this.g.e.post.depthAt((x - C.x) / C.width, 1 - (y - C.y) / C.height); if (z > 0.2 && z < 5000) this.setShot({ focus: z, auto: false }) }
  // One photograph is many: each pass uses another point on the lens, another instant while the shutter is open, and another spot inside each pixel.
  pass(i, n, size) {
    const g = this.g, e = g.e, cam = e.cam, S = this.shot, a = Math.sqrt((i + 0.5) / n), th = i * 2.399963, f = S.mm / 1000, R = f / S.stop / 2, dx = Math.cos(th) * a * R, dy = Math.sin(th) * a * R, u = RADICAL(i + 1, 2) - 0.5, now = this.t, t = clamp(now + u * S.shutter, this.t0, this.t1), was = this.hero.o.slice(); if (S.shutter > 1 / 2500) { const r = g.rec, q = r.find(t); for (let k = 0; k < r.K; k++) r.pose(k, t, q); g.show(0, 0, this.tape) }
    const p0 = cam.position.clone(), q0 = cam.quaternion.clone(), o = this.hero.o; if (S.pan) cam.position.add(V(o[0] - was[0], o[1] - was[1], o[2] - was[2])); cam.updateMatrixWorld(); const m = cam.matrixWorld.elements, focus = Math.max(0.2, this.shot.focus); cam.position.x += m[0] * dx + m[4] * dy; cam.position.y += m[1] * dx + m[5] * dy; cam.position.z += m[2] * dx + m[6] * dy
    const T = Math.tan((cam.fov * Math.PI) / 360); e.post.shear = [(-dx / focus) / (T * cam.aspect) + ((RADICAL(i + 1, 3) - 0.5) * 2) / size[0], (-dy / focus) / T + ((RADICAL(i + 1, 5) - 0.5) * 2) / size[1]]; const v = e.post.view, keep = [v.dof, v.blur]; v.dof = 0; v.blur = 0; e.post.stack = i; const t0 = e.time; e.time += t - now; e.render(1e-6, g.focus, cam, 0.016); e.time = t0; [v.dof, v.blur] = keep; e.post.shear = null; cam.position.copy(p0); cam.quaternion.copy(q0); const r = g.rec, q = r.find(now); for (let k = 0; k < r.K; k++) r.pose(k, now, q)
  }
  // while nothing moves the preview keeps gathering light, so what you see becomes the photograph
  expose() { const e = this.g.e, G = this.g; this.quiet = (this.quiet ?? 0) + 1; if (this.quiet < 12) { e.post.stop(); e.render(1e-6, G.focus, e.cam, 0.016); this.n = 0; return } if (this.n < 96) { this.pass(this.n, 96, [e.post.w, e.post.h]); this.n++; if (this.n % 12 === 0) this.push(true) } }
  // the real thing, at full size
  async save(px = 2560, traced = false) {
    if (this.job) return; const g = this.g, e = g.e, C = g.canvas, k = this.frameShape ?? C.clientWidth / C.clientHeight, w = Math.round((k >= 1 ? px : px * k) / 8) * 8, h = Math.round(w / k / 8) * 8, N = this.shot.shutter > 1 / 80 || this.shot.stop < 4 ? 160 : 96, job = (this.job = { still: true, k: 0, what: traced ? 'Getting ready' : 'Exposing the photograph' }), a0 = e.cam.aspect, keep = e.post.q.px; this.push(true)
    try {
      e.post.q.px = w * h; e.cam.aspect = w / h; if (this.frameShape && k > a0) { const T = Math.tan((this.free.fov * Math.PI) / 360) * (a0 / k); e.cam.fov = (Math.atan(T) * 360) / Math.PI } e.cam.updateProjectionMatrix(); e.post.scale = 1; e.post.setSize(w, h); e.post.frame = 0; const pan = this.shot.pan; if (traced) this.shot.pan = true; const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false })
      if (traced) { // trace the cars first, then expose everything else behind them
        const { trace } = await import('../render/traced.js'), names = { building: 'Rebuilding the cars', compiling: 'Preparing the path tracer', rendering: 'Tracing light paths' }, go = this.hero.speed * this.shot.shutter > 0.02
        const L = await trace(e, { width: w, height: h, stop: this.shot.stop, focus: Math.max(0.2, this.shot.focus), samples: this.paths ?? 160, blurred: go, progress: (s, k) => { job.what = names[s] ?? job.what; job.k = k * 0.92; this.push(true) }, dead: () => job.dead }); if (L) { const t = (e.post.layer = new THREE.DataTexture(L.data, w, h, THREE.RGBAFormat, THREE.FloatType)); t.needsUpdate = true; this.traced = L } job.what = 'Exposing the photograph'
      }
      for (let i = 0; i < 4; i++) { e.post.stop(); e.render(1e-6, g.focus, e.cam, 0.016) } for (let i = 0; i < N; i++) { if (job.dead) break; e.post.into = i === N - 1 ? rt : null; e.post.skip = i < N - 1; this.pass(i, N, [w, h]); if (i % 3 === 2) { job.k = traced ? 0.92 + (0.08 * i) / N : i / N; this.push(true); await new Promise((r) => { setTimeout(r) }) } } e.post.into = null; e.post.skip = false
      if (!job.dead) { const d = new Uint8Array(w * h * 4); e.r.readRenderTargetPixels(rt, 0, 0, w, h, d); const c = new OffscreenCanvas(w, h), x = c.getContext('2d'), im = x.createImageData(w, h); for (let y = 0; y < h; y++) im.data.set(d.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; x.putImageData(im, 0, 0); this.give(await c.convertToBlob({ type: 'image/png' }), 'png') } rt.dispose(); this.shot.pan = pan
    } catch (err) { console.error(err); this.say = `Could not take the photograph: ${err.message}` } finally { e.post.layer?.dispose(); e.post.layer = null; e.post.into = null; e.post.skip = false; e.post.q.px = keep; this.job = null; e.cam.aspect = a0; e.post.stop(); e.resize(); this.touch(); this.push(true) }
  }
  name(x) { return `awesome-racing-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.${x}` }
  give(blob, ext) { const l = document.createElement('a'), url = URL.createObjectURL(blob), name = this.name(ext); this.file = { name, size: blob.size, blob }; l.href = url; l.download = name; if (!this.keep) l.click(); setTimeout(() => URL.revokeObjectURL(url), 60000); this.say = `Saved ${name} to your downloads`; clearTimeout(this.sayT); this.sayT = setTimeout(() => { this.say = null; if (this.on) this.push(true) }, 6000); this.push(true) }

  // ------------------------------------------------------------ film out: the picture and the sound are recorded as they play
  record() {
    const g = this.g, e = g.e; if (this.job) return; if (!window.MediaRecorder) { this.say = 'This browser cannot record video'; this.push(true); return } const type = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((m) => MediaRecorder.isTypeSupported(m)), [w, h] = SIZES[this.opts.size]; e.output = [w, h]; e.resize(); const st = g.canvas.captureStream(60); g.audio.stream()?.getAudioTracks().forEach((q) => st.addTrack(q.clone())); let m
    try { m = new MediaRecorder(st, { mimeType: type, videoBitsPerSecond: Math.round(w * h * 10), audioBitsPerSecond: 192000 }) } catch { this.unsize(); this.say = 'This browser refused to record. Try 720p'; this.push(true); return }
    const job = (this.job = { m, parts: [] }); m.ondataavailable = (ev) => { if (ev.data.size) job.parts.push(ev.data) }; m.onstop = () => { st.getTracks().forEach((q) => q.stop()); if (!job.dead) this.give(new Blob(job.parts, { type }), type.includes('mp4') ? 'mp4' : 'webm') }; this.seek(this.in); this.jump = true; this.playing = true; m.start(500); this.push(true)
  }
  finish() { const j = this.job; this.job = null; this.playing = false; if (j?.m) setTimeout(() => j.m.state !== 'inactive' && j.m.stop(), 120); this.unsize(); this.push(true) }
  cancel() { const j = this.job; if (!j) return; j.dead = true; if (j.still) return; this.job = null; this.playing = false; if (j.m.state !== 'inactive') j.m.stop(); this.unsize(); this.push(true) }
  unsize() { const e = this.g.e; e.output = null; setTimeout(() => { if (!e.output) { e.fixedScale = this.keepScale[0]; e.resize() } }, 200) }

  push(now) {
    if (!now && this.pushT > 0) return; this.pushT = 0.1; if (!this.on) return; const R = this.g.rec, j = this.job; this.g.put({ studio: { t: this.t, t0: this.t0, t1: this.t1, in: this.in, out: this.out, playing: this.playing, speed: this.speed, who: this.who, names: R.cars.map((c) => c.name), opts: { ...this.opts }, now: this.flying ? 'free' : (this.last ?? 'side'), own: this.own, attach: this.attach, shot: { ...this.shot }, hour: this.hour ?? this.env[0], n: this.n, say: this.say, job: j ? { still: !!j.still, what: j.what, k: j.still ? j.k : (this.t - this.in) / (this.out - this.in) } : null, marks: R.notes.filter((n) => n.id === this.hero.id && ((n.e.k === 'crash' && n.e.a > 0.15) || n.e.k === 'lap')).map((n) => ({ t: n.t, k: n.e.k })) } })
  }
}
