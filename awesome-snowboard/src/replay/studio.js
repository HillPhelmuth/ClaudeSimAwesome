// The cutting room: rewind the mountain, fly a camera through it, bend time, and export the clip.
import * as THREE from 'three'
import { ENV, Recorder } from './recorder.js'
import { N } from '../sim/state.js'
import { Slide } from '../sim/avalanche.js'
import { WINCHES } from '../world/features.js'
import { clamp, damp, lerp, smooth } from '../sim/noise.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), QT = () => new THREE.Quaternion(), LOOK = new THREE.Matrix4(), UP = V(0, 1, 0)
export const LOOKS = ['Clean', '16 mm', 'Camcorder', 'Black and white'], SIZES = { '720p': [1280, 720], '1080p': [1920, 1080], Square: [1080, 1080], Vertical: [1080, 1920] }
let uid = 1
export class Studio {
  constructor(game) { this.g = game; this.rec = new Recorder(); this.active = false; this.buf = new Float32Array(N); this.env = new Float32Array(ENV); this.ghosts = new Map(); this.slides = new Map(); this.opts = { shake: 0.25, look: 0, bars: 0, loop: true, size: '1080p' }; this.keys = []; this.speeds = []; this.sel = null; this.pushT = 0; this.free = { p: V(), yaw: 0, pitch: 0, fov: 45 }; this.held = new Set(); this.listeners = [] }

  // ------------------------------------------------------------ while riding
  // called once per drawn frame, before the riders are drawn
  begin() { const R = this.rec, w = this.g.world, t = w.time + w.acc; this.taking = !this.g.paused && R.due(t); if (!this.taking) return; const W = this.g.weather, n = W.now, H = this.g.heli, on = H && H.state !== 'off'; this.env.set([W.hour, n.storm, n.snow, n.warm, n.wind, n.mist, w.env.fresh, w.env.wind[0], w.env.wind[2], w.clock + w.acc, on ? 1 : 0, ...(on ? [H.p.x, H.p.y, H.p.z, H.q.x, H.q.y, H.q.z, H.q.w] : [0, 0, 0, 0, 0, 0, 1])]); R.open(t, this.env) }
  put(r, b) { if (this.taking) this.rec.put(r, b) }
  note(x, r) { const w = this.g.world, t = w.time; if (x.type === 'slide') this.rec.note({ t, x: { ...x } }); else if (r) this.rec.note({ t, x: { ...x }, r, snow: { powder: r.snow.powder, ice: r.snow.ice } }) }

  // ------------------------------------------------------------ opening and closing
  open() {
    if (this.rec.empty) return this.g.toast('Ride for a moment first, then replay it.'); const g = this.g, [a, b] = this.rec.span; this.active = true; this.t0 = a; this.t1 = b; this.in = Math.max(a, b - 20); this.out = b; this.t = this.in; this.playing = true; this.jump = true; this.keys = []; this.speeds = []; this.base = 'drone'; this.flying = false; this.sel = null; this.who = Math.max(0, this.rec.cast.indexOf(g.player)); g.input.active = false; g.input.release(); this.saved = { mode: g.rig.mode, view: { ...g.e.post.view }, slides: g.haz.list, until: g.world.until }; this.listen(); g.rig.set('drone'); g.ui.set({ screen: 'replay', prompt: null, call: null, title: null }); g.audio?.start(); this.push(true)
  }
  close() {
    const g = this.g; if (!this.active) return; this.cancel(); this.active = false; for (const f of this.listeners.splice(0)) f(); g.world.view = undefined; g.world.until = Infinity; g.listen = null; Object.assign(g.e.post.view, { fish: 0, dof: 0, look: 0, bars: 0, frost: 0, fade: 0 }); g.rig.set(this.saved.mode); for (const [r, v] of g.views) { v.object.visible = true; v.poser.first = true; if (!g.world.riders.includes(r)) g.dropView(r) } g.weather.update(0, true); g.heli.object.visible = g.heli.state !== 'off'; g.play()
  }
  listen() {
    const on = (t, k, f, o) => { t.addEventListener(k, f, o); this.listeners.push(() => t.removeEventListener(k, f, o)) }, C = this.g.canvas; let drag = null
    on(C, 'pointerdown', (e) => { drag = [e.clientX, e.clientY]; C.setPointerCapture?.(e.pointerId); this.fly() }); on(window, 'pointerup', () => { drag = null }); on(C, 'pointermove', (e) => { if (!drag) return; this.free.yaw -= (e.clientX - drag[0]) * 0.0032; this.free.pitch = clamp(this.free.pitch - (e.clientY - drag[1]) * 0.0032, -1.5, 1.5); drag = [e.clientX, e.clientY]; this.push() }); on(C, 'wheel', (e) => { e.preventDefault(); this.fly(); this.free.fov = clamp(this.free.fov * (1 + e.deltaY * 0.0008), 12, 110); this.push() }, { passive: false })
    on(window, 'keydown', (e) => { if (/INPUT|SELECT|TEXTAREA/.test(e.target?.tagName ?? '') && e.target.type !== 'range') return; const k = e.code; if (k === 'Escape') { if (this.job) this.cancel(); else this.close(); return } if (k === 'Space') { e.preventDefault(); this.toggle() } else if (k === 'KeyK' && !e.repeat) this.addKey(); else if (k === 'Delete' || k === 'Backspace') this.remove(this.sel); else if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); this.playing = false; this.seek(this.t + (k === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 : 1 / 24)) } else if (/^Key[WASDQE]$|^Shift/.test(k)) { this.held.add(k); if (!k.startsWith('Shift')) this.fly() } }); on(window, 'keyup', (e) => this.held.delete(e.code)); on(window, 'blur', () => this.held.clear())
  }
  toggle() { if (this.job) return; if (!this.playing && this.t >= this.out - 0.02) this.seek(this.in); this.playing = !this.playing; this.push(true) }
  seek(t) { const n = clamp(t, this.t0, this.t1); if (Math.abs(n - this.t) > 0.12) this.jump = true; this.t = n; this.push(true) }
  trim(which, t) { if (which === 'in') this.in = clamp(t, this.t0, this.out - 0.3); else this.out = clamp(t, this.in + 0.3, this.t1); this.push(true) }
  set(p) { this.opts = { ...this.opts, ...p }; this.push(true) }
  follow(i) { this.who = i; this.jump = true; this.push(true) }

  // ------------------------------------------------------------ cameras
  startOver() { this.keys = []; this.speeds = []; this.sel = null; this.push(true) }
  // take the controls from wherever the camera is now
  fly() { if (this.flying || this.job) return; const c = this.g.e.cam, d = V(0, 0, -1).applyQuaternion(c.quaternion); this.free.p.copy(c.position); this.free.yaw = Math.atan2(-d.x, -d.z); this.free.pitch = Math.asin(clamp(d.y, -1, 1)); this.free.fov = c.fov; this.flying = true; this.playing = false; this.push(true) }
  // with cameras placed, this changes the selected one, or else the one filming at this moment
  camera(type) { this.flying = false; const k = this.keys.find((q) => q.id === this.sel) ?? this.keyAt(this.t); if (k) this.edit(k.id, { type }); else this.base = type; if (type !== 'path') this.g.rig.set(type); this.push(true) }
  keyAt(t) { return this.keys.findLast((k) => k.t <= t) ?? this.keys[0] }
  addKey(o = {}) {
    const c = this.g.e.cam, V2 = this.g.e.post.view, old = this.keys.find((k) => Math.abs(k.t - this.t) < 0.06), k = { id: old?.id ?? `k${uid++}`, t: this.t, type: 'path', p: c.position.toArray(), q: c.quaternion.toArray(), fov: c.fov, fish: old?.fish ?? V2.fish ?? 0, dof: old?.dof ?? 0, roll: old?.roll ?? 0, aim: old?.aim ?? false, ride: old?.ride ?? false, cut: old?.cut ?? false, ...o }; if (k.ride) k.p = V(...k.p).sub(this.heroAt(k.t)).toArray(); this.keys = [...this.keys.filter((q) => q !== old), k].sort((a, b) => a.t - b.t); this.sel = k.id; this.flying = false; this.push(true); return k
  }
  addSpeed(v = 0.35) { const k = { id: `s${uid++}`, t: this.t, v }; this.speeds = [...this.speeds.filter((q) => Math.abs(q.t - this.t) > 0.05), k].sort((a, b) => a.t - b.t); this.sel = k.id; this.push(true) }
  edit(id, p) {
    const f = (L) => L.map((k) => { if (k.id !== id) return k; const n = { ...k, ...p }; if ('ride' in p && p.ride !== k.ride) { const h = this.heroAt(k.t); n.p = V(...k.p).addScaledVector(h, p.ride ? -1 : 1).toArray() } if ('t' in p) n.t = clamp(p.t, this.t0, this.t1); return n }).sort((a, b) => a.t - b.t); this.keys = f(this.keys); this.speeds = f(this.speeds); this.push(true)
  }
  remove(id) { if (!id) return; this.keys = this.keys.filter((k) => k.id !== id); this.speeds = this.speeds.filter((k) => k.id !== id); this.sel = null; this.push(true) }
  pick(id, go = true) { this.sel = id; const k = [...this.keys, ...this.speeds].find((q) => q.id === id); if (k && go) { this.playing = false; this.flying = false; this.seek(k.t) } this.push(true) }
  speedAt(t) { const S = this.speeds; if (!S.length) return 1; if (t <= S[0].t) return S[0].v; for (let i = 1; i < S.length; i++) if (t < S[i].t) return Math.exp(lerp(Math.log(S[i - 1].v), Math.log(S[i].v), smooth(S[i - 1].t, S[i].t, t))); return S[S.length - 1].v }
  get length() { let s = 0; for (let t = this.in; t < this.out; t += 0.05) s += 0.05 / this.speedAt(t); return s }
  heroAt(t) { const s = this.rec.sample(t, this.who, new Float32Array(N)); return s ? V(s[0], s[1], s[2]) : V() }
  aimAt(p, hero) { return QT().setFromRotationMatrix(LOOK.lookAt(p, V(hero.x, hero.y + 0.85, hero.z), UP)) }
  // a camera path is a smooth curve through its keys; keys can ride along with the rider or keep them in frame
  path(t) {
    const K = this.keys; let i = -1; for (let q = 0; q < K.length; q++) if (K[q].t <= t) i = q; if (i < 0) i = 0; if (!K.length) return null; const k = K[i]; if (k.type !== 'path') return k; let a = i, b = i; while (a > 0 && !K[a].cut && K[a - 1].type === 'path') a--; while (b < K.length - 1 && K[b + 1].type === 'path' && !K[b + 1].cut) b++
    const hero = this.heroAt(t), P = (q) => (q.ride ? V(...q.p).add(hero) : V(...q.p)), j = Math.min(b, i + 1), o = { type: 'path' }; if (i === j || t <= K[i].t) { o.p = P(K[i]); o.q = K[i].aim ? this.aimAt(o.p, hero) : QT().fromArray(K[i].q); for (const f of ['fov', 'fish', 'dof', 'roll']) o[f] = K[i][f]; return o }
    const A = K[i], B = K[j], h = B.t - A.t, u = clamp((t - A.t) / h), u2 = u * u, u3 = u2 * u, w = [2 * u3 - 3 * u2 + 1, u3 - 2 * u2 + u, 3 * u2 - 2 * u3, u3 - u2], prev = K[Math.max(a, i - 1)], next = K[Math.min(b, j + 1)], pa = P(A), pb = P(B), tan = (x, y, dt) => y.clone().sub(x).multiplyScalar(h / (dt || 1)), ma = prev === A ? tan(pa, pb, h) : tan(P(prev), pb, B.t - prev.t), mb = next === B ? tan(pa, pb, h) : tan(pa, P(next), next.t - A.t)
    o.p = pa.clone().multiplyScalar(w[0]).addScaledVector(ma, w[1]).addScaledVector(pb, w[2]).addScaledVector(mb, w[3]); const s = smooth(0, 1, u), e = prev === A && next === B ? s : u, qa = A.aim ? this.aimAt(o.p, hero) : QT().fromArray(A.q), qb = B.aim ? this.aimAt(o.p, hero) : QT().fromArray(B.q); o.q = qa.slerp(qb, e); for (const f of ['fov', 'fish', 'dof', 'roll']) o[f] = lerp(A[f], B[f], e); return o
  }
  // cut a clip around the best air: slow it at the top, watch it from the landing
  auto() {
    const N0 = this.rec.notes.filter((n) => n.r === this.rec.cast[this.who]); let best = null; for (const n of N0) if (n.x.type === 'land' && n.x.air?.time > 0.5 && (!best || n.x.air.time * (0.5 + n.x.clean) > best.k)) best = { k: n.x.air.time * (0.5 + n.x.clean), t: n.t, air: n.x.air }; if (!best) return this.g.toast('No airs in this recording yet. Hit a jump first.')
    const t1 = best.t, t0 = t1 - best.air.time; this.in = clamp(t0 - 4, this.t0, this.t1); this.out = clamp(t1 + 3.5, this.in + 1, this.t1); this.speeds = [[t0 - 0.1, 1], [t0 + 0.22, 0.32], [t1 - 0.22, 0.32], [t1 + 0.15, 1]].map(([t, v]) => ({ id: `s${uid++}`, t, v })); const T = this.g.world.terrain, a = this.heroAt(t0 - 0.05), b = this.heroAt(t1), d = b.clone().sub(a).setY(0).normalize(), r = V(-d.z, 0, d.x), on = (p, h) => { p.y = Math.max(p.y, T.height(p.x, p.z) + h); return p.toArray() }, key = (t, p, o) => ({ id: `k${uid++}`, t, type: 'path', p, q: [0, 0, 0, 1], fov: 40, fish: 0, dof: 0, roll: 0, aim: true, ride: false, cut: false, ...o })
    this.keys = [{ ...key(this.in, a.toArray()), type: 'low' }, key(t0 - 0.9, on(a.clone().addScaledVector(d, 3).addScaledVector(r, 5.5).setY(-1e4), 0.5), { cut: true, fov: 74, fish: 0.45 }), key(t0 + Math.min(0.3, best.air.time * 0.3), on(a.clone().addScaledVector(d, 6).addScaledVector(r, 4.6).setY(-1e4), 0.9), { fov: 66, fish: 0.4 }), key(t0 + best.air.time * 0.45, on(b.clone().addScaledVector(d, 7).addScaledVector(r, -7).setY(-1e4), 1.3), { cut: true, fov: 34, dof: 0.35 }), key(t1 + 0.9, on(b.clone().addScaledVector(d, 13).addScaledVector(r, -5.5).setY(-1e4), 1.1), { fov: 38, dof: 0.35 }), { ...key(t1 + 1.6, b.toArray(), { cut: true }), type: 'drone' }].filter((k) => k.t >= this.t0 && k.t <= this.t1); this.flying = false; this.sel = null; this.seek(this.in); this.jump = true; this.playing = true; this.push(true)
  }

  // ------------------------------------------------------------ every frame
  frame(dt) {
    const g = this.g; if (g.net?.live) { g.player.input = g.rest ?? g.player.input; g.world.advance(dt); g.crew.step(dt, g.people()); g.net.update(dt); for (const r of g.world.riders) r.events.length = 0; g.haz.events.length = 0 } // friends keep riding while you cut
    this.speed = this.playing ? this.speedAt(this.t) : 0; const t = this.t, step = dt * this.speed; if (this.playing) { this.t += step; if (this.t >= this.out) { if (this.job) { this.t = this.out; this.finish() } else if (this.opts.loop) { this.t = this.in; this.jump = true } else { this.t = this.out; this.playing = false } } } this.draw(step, dt, t); if ((this.pushT -= dt) < 0) this.push()
  }
  draw(step, dt, before) {
    const g = this.g, w = g.world, R = this.rec, e = g.e, E = R.envAt(this.t, this.env), W = g.weather, n = W.now, P = g.particles, back = this.jump; W.hour = E[0]; n.storm = E[1]; n.snow = E[2]; n.warm = E[3]; n.wind = E[4]; n.mist = E[5]; W.look(e.w); e.w.fresh = E[6]; e.shared.uWind.value.set(E[7], 0, E[8]); w.view = E[9] - w.acc; w.until = this.t; const wind = [E[7], 0, E[8]]
    const H = g.heli, ho = E[10] > 0.5; H.object.visible = ho; if (ho) { H.object.position.set(E[11], E[12], E[13]); H.object.quaternion.set(E[14], E[15], E[16], E[17]).normalize(); H.rotor.rotation.y -= step * 38 }
    let hero = null; for (let i = 0; i < R.cast.length; i++) {
      const r = R.cast[i], s = R.sample(this.t, i, this.buf), v = g.view(r); if (!s) { v.object.visible = false; continue } v.s.read(s); v.s.look = null; v.waveT = 0; if (back) { v.poser.first = true; v.from = null } if (i === this.who) hero = v
      // after a cut, bring back the snow that was already in the air
      if (back && i === this.who) { for (let q = 14; q > 0; q--) { const p = R.sample(this.t - q * 0.07, i, this.buf); if (!p) continue; v.s.read(p); v.update(v.s, 0.07, null, wind); P.back = q * 0.07; P.spray(v.s, v, 0.07, null) } P.back = 0; const p = R.sample(this.t, i, this.buf); if (p) v.s.read(p) } v.update(v.s, step || (back ? 0.03 : 0.0001), e.cam, wind); if (step > 0) P.spray(v.s, v, step, null)
      if (v.s.towed) { const p = v.s.p, q = WINCHES.reduce((a, b) => (Math.hypot(a.from[0] - p[0], a.from[1] - p[2]) < Math.hypot(b.from[0] - p[0], b.from[1] - p[2]) ? a : b)); g.props.rope({ tow: { id: q.id } }, v.rig.X[v.rig.id['wrist.L']].clone().lerp(v.rig.X[v.rig.id['wrist.R']], 0.5)) }
    }
    for (const n0 of R.notes) if (step > 0 && !back && n0.t > before && n0.t <= this.t) { const r = n0.r; if (!r) { g.audio?.slide(n0.x); continue } const v = g.view(r), d = Math.hypot(n0.x.x - e.cam.position.x, n0.x.z - e.cam.position.z), q = { me: R.cast[this.who] === r, snow: n0.snow, v: v.s.v }; g.burst(n0.x, q, v, d); g.audio?.event(n0.x, q, d) }
    this.avalanches(step); if (hero) this.lens(hero, dt, back); P.hero.value.set(...(hero && !g.rig.first ? [hero.s.p[0], hero.s.p[1] + 0.8, hero.s.p[2]] : [0, 1e6, 0])); g.slideView.update([...this.slides.values()].filter((q) => q.shown), step, P, e.cam.position); if (hero) g.mirror.update(hero, true); g.listen = hero?.s; g.audio?.update(dt, g, hero?.s ?? null); this.jump = false; e.render(step || 0.0001); w.view = undefined
  }
  // slides are re-run from their seed, so rewinding rewinds the mountain too
  avalanches() { for (const n of this.rec.notes) if (n.x.type === 'slide' && n.t <= this.t && !this.slides.has(n)) { const s = new Slide(this.g.world, n.x.x, n.x.z, n.x.seed, n.x.power, true); s.at = n.t; this.slides.set(n, s) } for (const [n, s] of this.slides) { s.shown = this.t >= n.t; if (!s.shown) { if (s.t > 0) this.slides.delete(n); continue } const goal = this.t - n.t; if (goal < s.t - 0.05) { this.slides.delete(n); continue } let guard = 0; while (s.t < goal && s.live && guard++ < 2400) s.step(1 / 60) } }
  lens(v, dt, back) {
    const g = this.g, c = g.e.cam, V2 = g.e.post.view, F = this.free, k = this.flying ? null : this.path(this.t); let type = this.flying ? 'free' : k ? k.type : this.base; if (type === 'path' && !k?.p) type = 'drone'; v.u.uHide.value = 0; V2.goggle = 0; c.near = 0.1; let dof = 0, fish = 0
    if (type === 'free') { const H = this.held, d = V((H.has('KeyD') ? 1 : 0) - (H.has('KeyA') ? 1 : 0), (H.has('KeyE') ? 1 : 0) - (H.has('KeyQ') ? 1 : 0), (H.has('KeyS') ? 1 : 0) - (H.has('KeyW') ? 1 : 0)); c.quaternion.setFromEuler(new THREE.Euler(F.pitch, F.yaw, 0, 'YXZ')); if (d.lengthSq()) F.p.addScaledVector(d.normalize().applyQuaternion(c.quaternion), dt * (H.has('ShiftLeft') || H.has('ShiftRight') ? 34 : 7)); F.p.y = Math.max(F.p.y, g.world.terrain.height(F.p.x, F.p.z) + 0.15); c.position.copy(F.p); c.fov = F.fov; const q = this.keys.find((x) => x.id === this.sel); fish = q?.fish ?? 0; dof = q?.dof ?? 0 }
    else if (type === 'path') { c.position.copy(k.p); c.position.y = Math.max(c.position.y, g.world.terrain.height(c.position.x, c.position.z) + 0.12); c.quaternion.copy(k.q); if (k.roll) c.rotateZ(k.roll); c.fov = k.fov; fish = k.fish; dof = k.dof }
    else { if (g.rig.mode !== type) g.rig.set(type); if (back) g.rig.fresh = true; g.rig.shake = 0; g.rig.update(v.s, v, Math.max(dt * (this.speed || 0), back ? 0.016 : 0)); if (type === 'helmet') V2.goggle = 1 }
    if (type === 'free' || type === 'path') { const s = this.opts.shake, t = performance.now() / 1000, n = (a) => Math.sin(t * (1.3 + a)) * 0.6 + Math.sin(t * (2.9 + a * 1.7) + a) * 0.4; if (type === 'path' && s > 0) { c.rotateX(n(1) * s * 0.012); c.rotateY(n(2.1) * s * 0.014); c.rotateZ(n(3.3) * s * 0.01) } V2.fish = fish }
    c.up.set(0, 1, 0); if (back) g.e.post.cut = true; const P = V(v.s.p[0], v.s.p[1] + 0.9, v.s.p[2]); g.e.post.keep.copy(P); V2.dof = dof * 1.6; const f = V(0, 0, -1).applyQuaternion(c.quaternion); V2.focus = damp(V2.focus, Math.max(0.6, P.sub(c.position).dot(f)), back ? 60 : 9, dt); V2.look = this.opts.look; V2.bars = this.opts.bars; V2.frost = 0; V2.wet = 0; V2.desat = 0; V2.flash = 0
  }

  // ------------------------------------------------------------ film out
  // records the canvas and the sound as they play, in one pass
  start() {
    const g = this.g, e = g.e; if (this.job || !window.MediaRecorder) return this.job ? null : g.toast('This browser cannot record video.'); const type = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((m) => MediaRecorder.isTypeSupported(m)); const [w, h] = SIZES[this.opts.size]; this.flying = false; e.output = [w, h]; e.resize(); const st = g.canvas.captureStream(60), a = g.audio?.stream(); a?.getAudioTracks().forEach((q) => st.addTrack(q.clone())); let m; try { m = new MediaRecorder(st, { mimeType: type, videoBitsPerSecond: Math.round(w * h * 11), audioBitsPerSecond: 192000 }) } catch { this.restore(); return g.toast('This browser refused to record. Try the 720p size.') }
    const job = (this.job = { m, parts: [], len: this.length, t0: performance.now(), type }); m.ondataavailable = (ev) => { if (ev.data.size) job.parts.push(ev.data) }; m.onstop = () => { st.getTracks().forEach((q) => q.stop()); if (job.dead) return; const blob = new Blob(job.parts, { type: job.type }); this.clip = { size: blob.size, url: URL.createObjectURL(blob), name: `awesome-snowboard-${new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-')}.${type.includes('mp4') ? 'mp4' : 'webm'}` }; const l = document.createElement('a'); l.href = this.clip.url; l.download = this.clip.name; if (!this.keep) l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 60000); g.toast(`Saved ${this.clip.name} to your downloads.`); this.push(true) }
    this.seek(this.in); this.jump = true; this.playing = true; m.start(500); this.push(true)
  }
  finish() { const j = this.job; if (!j) return; this.playing = false; this.job = null; setTimeout(() => j.m.state !== 'inactive' && j.m.stop(), 120); this.restore(); this.push(true) }
  cancel() { const j = this.job; if (!j) return; j.dead = true; this.job = null; this.playing = false; if (j.m.state !== 'inactive') j.m.stop(); this.restore(); this.push(true) }
  restore() { const e = this.g.e; e.output = null; setTimeout(() => { if (!e.output) e.resize() }, 200) }

  // what the panel shows
  push(now) { if (!now && this.pushT > 0) return; this.pushT = 0.08; const c = this.g.e.cam; this.g.ui.set({ replay: this.active ? { t: this.t, t0: this.t0, t1: this.t1, in: this.in, out: this.out, playing: this.playing, speed: this.speedAt(this.t), keys: this.keys, speeds: this.speeds, sel: this.sel, cam: this.flying ? 'free' : (this.keyAt(this.t)?.type ?? this.base), flying: this.flying, fov: c.fov, opts: this.opts, length: this.length, job: this.job ? { k: (this.t - this.in) / (this.out - this.in) } : null, who: this.who, cast: this.rec.cast.map((r) => (r.me ? 'You' : r.who?.name ?? r.info?.name ?? 'Rider')), marks: this.rec.notes.filter((n) => n.r === this.rec.cast[this.who] && (n.x.type === 'trick' || n.x.type === 'crash') || n.x.type === 'slide').map((n) => ({ t: n.t, type: n.x.type, name: n.x.name ?? n.x.why ?? 'Avalanche' })) } : null }) }
}
