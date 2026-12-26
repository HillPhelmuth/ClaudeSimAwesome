// The game itself: owns the mountain, the riders, the camera and the clock, and tells the menus what is going on.
import * as THREE from 'three'
import { World } from './sim/world.js'
import { decodeWorld } from './sim/terrain.js'
import { Ghost, N, pack } from './sim/state.js'
import { Weather, clockText } from './sim/weather.js'
import { Hazards, loadAt } from './sim/avalanche.js'
import { Crew } from './sim/crew.js'
import { Engine } from './render/engine.js'
import { gunzip, texture } from './render/assets.js'
import { Forest, Rocks } from './render/trees.js'
import { RiderAssets, RiderView } from './render/rider.js'
import { Particles } from './render/particles.js'
import { Props } from './render/props.js'
import { Heli } from './render/heli.js'
import { Mirror } from './render/mirror.js'
import { SlideView } from './render/slides.js'
import { Studio } from './replay/studio.js'
import { Net } from './net/net.js'
import { Sound } from './audio/audio.js'
import { Input, DEFAULTS } from './input/input.js'
import { CameraRig, MODES } from './camera/rig.js'
import { Stage } from './camera/stage.js'
import { makeStore, load, save } from './ui/store.js'
import { Tutorial } from './ui/tutorial.js'
import { WINCHES } from './world/features.js'
import { oldTracks } from './world/traces.js'
import { spotAt } from './world/spots.js'
import { clamp, damp, lerp, smooth } from './sim/noise.js'

export const OPTIONS = { quality: 'medium', mouse: 1, invertY: false, edge: 0.5, recentre: 1, assist: 0.7, master: 0.8, sfx: 1, wind: 1, fov: 62, shake: 1, blur: 1, slides: true, crew: 6, day: 'auto', sky: 'auto', keys: { ...DEFAULTS }, hud: true, perf: false }
export const ME = { name: 'Rider', outfit: 0, board: 0, goofy: false }
const NAMES = [['village', 40, 2720, 296, 2990, 'Village'], ['park', -190, 1650, -10, 2350, 'Terrain Park']]

export class Game {
  constructor(canvas) {
    this.canvas = canvas; this.opts = load('options', OPTIONS); this.opts.keys = { ...DEFAULTS, ...this.opts.keys }; this.me = load('me', ME); this.ui = makeStore({ screen: 'loading', progress: 0, stage: 'Reading the mountain', hud: {}, call: null, prompt: null, toast: null, players: [], cam: 'chase', opts: this.opts, me: this.me, zone: '', tut: null, replay: null, net: 'offline', run: null, page: null, perf: null, title: null }); this.views = new Map(); this.buf = new Float32Array(N); this.alive = true; this.paused = false; this.slow = 1; this.parts = {}; this.calls = []; this.hudT = 0; this.listeners = []; this.lastSpot = load('spot', 'park')
  }
  async load() {
    const P = (progress, stage) => this.ui.set({ progress, ...(stage ? { stage } : {}) }); const buf = await gunzip(`${import.meta.env.BASE_URL}assets/world.bin`, (p) => P(p * 0.35)); P(0.36, 'Raising the peaks'); await tick(); this.world = new World(decodeWorld(buf), { trackCap: 130000 }); oldTracks(this.world); this.weather = new Weather(this.world, 1); this.haz = new Hazards(this.world)
    P(0.5, 'Lighting the sky'); await tick(); const e = (this.e = new Engine(this.canvas, this.opts.quality)); await e.load(this.world); P(0.66, 'Planting the forest'); e.forest = e.add(new Forest(e, await texture('bark_col', { srgb: false }).ready)); e.rocks = e.add(new Rocks(e)); this.particles = e.add(new Particles(e)); P(0.76, 'Waxing boards'); await tick(); this.assets = await RiderAssets.load(e.shared); P(0.84, 'Opening the lifts'); await tick(); e.particles = this.particles; this.props = e.add(await Props.make(e, this.world, (k) => P(0.84 + k * 0.1))); this.heli = new Heli(this); this.replay = new Studio(this); this.tutorial = new Tutorial(this); this.stage = new Stage(this); this.slideView = new SlideView(e, this.props.mats.snow, this.world.terrain); this.mirror = new Mirror(e, this.assets); P(0.95, 'Listening for wind'); await tick(); this.audio = new Sound().build(); if (!this.alive) return
    this.input = new Input(this.canvas, { ...this.opts }); this.input.onUnlock = () => { if (this.ui.get().screen === 'ride') this.pause() }; this.rig = new CameraRig(e); this.applyOptions(); this.crew = new Crew(this.world, this.opts.crew)
    this.player = this.world.add({ x: this.spot('park').x, z: this.spot('park').z, goofy: this.me.goofy, seed: 1 }); this.player.me = true; this.marker = null; this.weather.update(0, true); this.weather.look(e.w); e.weather(true); for (let i = 0; i < 16; i++) { e.sky.envDue = 0; e.weather(true) }
    this.on(window, 'resize', () => e.resize()); this.on(document, 'visibilitychange', () => { if (document.hidden && this.ui.get().screen === 'ride') this.pause() }); P(1, 'Ready'); this.net = new Net(this); if (!this.solo) this.net.connect(); this.menu(); this.last = performance.now(); const loop = (t) => { if (!this.alive) return; this.raf = requestAnimationFrame(loop); this.frame(t) }; this.raf = requestAnimationFrame(loop)
  }
  on(t, k, f) { t.addEventListener(k, f); this.listeners.push(() => t.removeEventListener(k, f)) }
  dispose() { this.alive = false; cancelAnimationFrame(this.raf); for (const f of this.listeners) f(); this.input?.dispose(); this.audio?.dispose(); this.net?.close(); this.e?.r.dispose() }
  applyOptions() { const o = this.opts; Object.assign(this.input.o, o); this.rig.baseFov = o.fov; this.rig.amount = o.shake; this.e.post.view.blur = o.blur; this.haz.on = o.slides; if (this.player) this.player.assist = o.assist; this.weather.kind = this.shared?.sky ?? o.sky; this.weather.fixed = { auto: undefined, dawn: 7.4, noon: 12, golden: 17.3, dusk: 18.35, night: 22.5 }[this.shared?.day ?? o.day]; this.audio?.levels(o) }
  option(p) { this.opts = { ...this.opts, ...p }; save('options', this.opts); this.ui.set({ opts: this.opts }); if (this.rig) this.applyOptions(); if ('sky' in p || 'day' in p) this.net?.world(); if ('crew' in p) this.net?.locals(p.crew) }
  outfit(p) { this.me = { ...this.me, ...p }; save('me', this.me); this.ui.set({ me: this.me }); if (!this.player) return; this.player.goofy = this.me.goofy; if ('outfit' in p || 'board' in p || 'goofy' in p) this.dropView(this.player); this.net?.hello() }

  // -------------------------------------------------------------- places
  loadAt(x, z) { return loadAt(this.world, x, z) }
  spot(id) { return spotAt(this.world, id) }
  async travel(id) {
    const s = this.spot(id); await this.enter(); if (s.kind === 'heli' && this.heli) this.heli.drop(this.player, s); else { this.place(s.x, s.z, s.yaw) } this.rig.fresh = true; this.e.post.cut = true; this.lastSpot = id; save('spot', id); this.ui.set({ zone: s.name, call: null }); this.title = { name: s.name, note: s.note, t: 4 }; this.ui.set({ title: this.title }); this.tutorial.arrive(id); await this.fade(0)
  }
  // go dark, then hand over the controls. From the menu its picture stays up until the lights are out
  async enter() { this.audio?.start(); if (!this.stage.on) this.play(); await this.fade(1); if (this.stage.on) this.play() }
  place(x, z, yaw = 0, speed = 0) { const r = this.player, g = r.goofy; r.spawn(x, z, yaw, speed); r.goofy = g; r.t0 = this.world.time; const u = this.views.get(r)?.u; if (u) u.uCaked.value = 0; this.rig.fresh = true; this.e.post.cut = true; this.safe = { x, z, yaw } }
  fade(to) { return new Promise((ok) => { this.fading = { to, ok } }) }
  // drop in just uphill of a friend
  async visit(r) { await this.enter(); const q = r.seat?.lift ? null : r, l = r.seat && this.world.lifts.get(r.seat.lift); if (q) { const T = this.world.terrain, n = T.normal(q.p[0], q.p[2], [0, 1, 0], 4), h = Math.hypot(n[0], n[2]) || 1; this.place(q.p[0] - (n[0] / h) * 7 + 1.5, q.p[2] - (n[2] / h) * 7, Math.atan2(n[0], n[2])) } else if (l) this.place(l.from[0] + l.r[0] * 14, l.from[1] + l.r[1] * 14, Math.atan2(l.d[0], l.d[1])); await this.fade(0) }
  retry() { const m = this.marker ?? this.safe; if (!m || this.fading) return; this.fade(1).then(() => { this.place(m.x, m.z, m.yaw, 0); this.fade(0) }) }
  mark() { const r = this.player; if (r.mode === 'air' || r.mode === 'seat') return; const h = Math.hypot(r.v[0], r.v[2]), yaw = h > 2 ? Math.atan2(r.v[0], r.v[2]) : Math.atan2(r.n[0], r.n[2]); this.marker = { x: r.p[0], z: r.p[2], yaw, ux: Math.sin(yaw), uz: Math.cos(yaw) }; this.toast('Marker set. Locals nearby will session it.'); this.crew.session(this.marker); this.net?.marker(this.marker); this.sfx('mark') }

  // -------------------------------------------------------------- screens
  menu() { this.input?.release(); if (this.input) this.input.active = false; this.paused = false; this.slow = 1; this.tutorial.stop(); this.menuClose = false; this.ui.set({ screen: 'menu', page: null, prompt: null, title: null, call: null }); this.stage.enter() }
  // the first time the menu opens, the loading sheet folds away from the picture
  firstLook() { const t = performance.now(); this.lookAt ??= t; return t - this.lookAt < 1500 }
  // conditions out there now, and what you have done today
  report() { const w = this.world, E = w.env; return { clock: clockText(this.weather.hour), sky: this.weather.now.name, wind: Math.round(Math.hypot(E.wind[0], E.wind[2]) * 3.6), fresh: Math.round((E.fresh ?? 0) * 100) } }
  sheet() { const s = this.player.stats; return { drop: s.drop, top: s.top * 3.6, air: s.air, crashes: s.crashes, best: this.run?.best ?? 0 } }
  // show a place behind the menu while it is being considered
  peek(id) { this.stage?.peek(id) }
  play() { this.menuClose = false; this.stage.leave(); const was = this.ui.get().screen; if (was === 'menu' || (was === 'map' && this.mapFrom === 'menu')) this.replay.rec.clear(); this.ui.set({ screen: 'ride', page: null }); this.paused = false; this.input.active = true; this.input.hit.clear(); this.input.down.clear(); if (!this.noLock) this.input.lock(); this.audio?.start(); this.rig.fresh = true }
  pause() { if (this.ui.get().screen !== 'ride') return; this.input.active = false; this.input.release(); this.paused = !this.net?.live; this.pausedAt = performance.now(); this.ui.set({ screen: 'pause' }) }
  resume() { this.play() }
  map() { const from = this.ui.get().screen; this.mapFrom = from === 'menu' ? 'menu' : 'ride'; this.input.active = false; this.input.release(); this.paused = from !== 'menu' && !this.net?.live; this.pausedAt = performance.now(); this.ui.set({ screen: 'map' }) }
  closeMap() { if (this.mapFrom === 'menu') this.menu(); else this.play() }
  page(p) { const was = this.menuClose; if (p) this.audio?.start(); this.menuClose = p === 'wardrobe'; if (this.ui.get().screen !== 'menu' && this.menuClose !== was) { if (this.menuClose) this.stage.enter(); else this.stage.leave() } this.ui.set({ page: p }) }
  back() { const s = this.ui.get(); if (s.page) this.page(null); else if (s.screen === 'map') this.closeMap(); else if (s.screen === 'pause') this.resume() }
  toast(text) { this.ui.set({ toast: { text, id: performance.now() } }) }
  sfx(k, o) { this.audio?.play(k, o) }

  // -------------------------------------------------------------- each frame
  frame(t) {
    const dt = Math.min(0.1, Math.max(0.0001, (t - this.last) / 1000)); this.last = t; const st = this.ui.get(), scr = st.screen; if (scr === 'loading') return
    if (this.replay?.active) { this.replay.frame(dt); if (!this.net?.live) this.net?.update(dt); this.fades(dt); this.fps(dt); return }
    const w = this.world, r = this.player, e = this.e, riding = scr === 'ride', live = !this.paused; this.input.sample(dt, r.mode === 'air'); if (riding) this.keys(r)
    if (riding) { const O = this.input.out, on = this.input.is('interact') && r.mode === 'ground' && !this.spotted(r); O.hike = on ? 1 : 0; if (on) { const d = e.cam.getWorldDirection(this.dv ??= new THREE.Vector3()); O.hikeYaw = Math.atan2(d.x, d.z) } }
    if (live) { if (!r.brain) r.input = riding ? this.input.out : (this.rest ??= { ...this.input.out, edge: 0, point: 0, brake: 0.4, bx: 0, by: 0, crouch: 0, grabF: 0, grabB: 0 }); this.weather.update(dt); w.advance(dt * this.slow); this.crew.step(dt, this.people()); this.heli?.step(dt) } this.net?.update(dt)
    this.weather.look(e.w); if (this.stage.on) this.stage.light(e.w); if (this.snap > 0) { if (this.snap-- === 2) e.sky.jump(); e.weather(true) } e.shared.uWind.value.set(w.env.wind[0], 0, w.env.wind[2]); this.events(dt); this.draw(live ? dt * this.slow : 0, dt, scr); this.audio?.update(dt, this, this.listen ?? null); this.tutorial.update(dt); this.fades(dt); this.hud(dt, r, riding); this.extras(r, scr); e.render(live ? dt : 0.0001); this.fps(dt)
  }
  // headlamp, winch rope and the picture in the goggles
  extras(r) { const v = this.stage.on ? this.stage.rider() : this.view(r), S = this.e.shared, on = this.lamp && !this.stage.on && S.uLit.value > 0.05, h = v.headPos, f = new THREE.Vector3(0, -0.28, 1).applyQuaternion(v.rig.Q[v.rig.id.head]).normalize(); S.uHeadP.value.set(h.x, h.y + 0.12, h.z, on ? 0.42 : 0); S.uHeadD.value.copy(f); if (r.tow && !this.stage.on) this.props.rope(r, v.rig.X[v.rig.id['wrist.L']].clone().lerp(v.rig.X[v.rig.id['wrist.R']], 0.5)); this.mirror.update(v, !this.rig.first || this.stage.on) }
  people() { return [this.player.p, ...w_remote(this.world)] }
  // what to press here
  spotted(r) {
    if (r.mode === 'seat') return r.seat.heli ? { id: 'jump', text: 'Drop in', key: 'pop' } : r.seat.wait ? null : { id: 'skip', text: 'Skip to the top', key: 'interact' }; if (r.mode !== 'ground' || r.speed > 7) return null; const [x, , z] = r.p, l = this.world.lifts.near(x, z, 15); if (l) return { id: 'lift', text: `Ride the ${l.name}`, key: 'interact', lift: l }
    for (const q of WINCHES) if (!r.tow && Math.hypot(q.from[0] - x, q.from[1] - z) < 6) return { id: 'winch', text: `Grab the ${q.name.toLowerCase()}`, key: 'interact', winch: q }; if (this.heli?.pad(x, z)) return { id: 'heli', text: 'Call the helicopter', key: 'interact' }; return null
  }
  keys(r) {
    const I = this.input; if (I.take('camera')) { const n = this.rig.next(); this.ui.set({ cam: this.rig.mode }); this.toast(n) } if (I.take('retry')) this.retry(); if (I.take('mark')) this.mark(); if (I.take('map')) return this.map(); if (I.take('pause')) return this.pause(); if (I.take('replay')) return this.replay.open(); if (I.take('horn')) { this.lamp = !this.lamp; this.toast(this.lamp ? 'Headlamp on' : 'Headlamp off') } if (I.take('wave')) { this.waveT = 1.6; this.net?.wave(); this.sfx('whoop') }
    if (I.take('interact')) { const s = this.spotted(r); if (s?.id === 'lift') { const mate = this.world.riders.find((q) => q !== r && q.seat?.wait && q.seat.lift === s.lift.id); this.world.lifts.board(r, s.lift, mate) } else if (s?.id === 'skip') this.fade(1).then(() => { this.world.lifts.skip(r); this.net?.event({ type: 'skip' }, r); r.events.length = 0; this.rig.fresh = true; this.fade(0) }); else if (s?.id === 'winch') { r.tow = { x: s.winch.to[0], z: s.winch.to[1], speed: s.winch.speed, id: s.winch.id, from: s.winch.from }; r.modeT = 0; this.sfx('winch') } else if (s?.id === 'heli') this.map() }
    if (r.mode === 'seat' && r.seat.heli && I.is('pop') && this.heli.ready) this.heli.release(r)
  }
  view(r) {
    let v = this.views.get(r); if (!v) { const who = r.me ? this.me : r.who ?? r.info ?? ME; v = new RiderView(this.assets, { outfit: who.outfit, board: who.board, goofy: r.me ? this.me.goofy : r.goofy, near: { low: 2.6, medium: 4.2, high: 12 }[this.e.q.name] }); v.s = new Ghost(); v.terrain = this.world.terrain; this.e.scene.add(v.object); this.views.set(r, v) } return v
  }
  dropView(r) { const v = this.views.get(r); if (v) { v.dispose(); this.views.delete(r) } }
  draw(dt, real, scr) {
    const w = this.world, e = this.e, acc = w.acc, b = this.buf; if (dt > 0 && scr === 'ride') this.replay.begin(); else this.replay.taking = false; for (const r of w.riders) {
      const v = this.view(r); if (r.remote && !r.seat) r.sample?.(b); else { pack(r, b); if (r.mode !== 'seat') { b[0] += r.v[0] * acc; b[1] += r.v[1] * acc; b[2] += r.v[2] * acc } } if (dt > 0) this.replay.put(r, b); v.s.read(b); v.s.look = null; v.waveT = r.me ? this.waveT : r.waveT; v.lamp = r.me ? this.lamp : false; v.pull = r.tow; v.update(v.s, dt || 0.0001, e.cam, w.env.wind); v.frost(e.w, v.s, dt); if (r.hidden || (r.me && this.stage.on)) { v.object.visible = false; v.flew = 0; continue } if (v.dist > 25 && !this.seen(v.origin)) v.object.visible = false; v.flew = dt > 0 ? this.particles.spray(v.s, v, dt, r.snow) : 0
    }
    for (const [r, v] of this.views) if (!w.riders.includes(r)) { v.dispose(); this.views.delete(r) } if (this.waveT > 0) this.waveT -= real
    if (this.stage.on) this.stage.draw(real); else { const v = this.view(this.player); if (this.heli?.camera(real, this.player)) return; this.particles.hero.value.set(v.s.p[0], v.s.p[1] + 0.8, v.s.p[2]); if (this.rig.first) this.particles.hero.value.y += 1e6; this.rig.update(v.s, v, real, [this.input.lookX, this.input.lookY]); this.lens(real, v) }
  }
  // is anything within three metres of this point on screen?
  seen(p) { const c = this.e.cam; if (this.frAt !== this.last) { this.frAt = this.last; (this.fr ??= new THREE.Frustum()).setFromProjectionMatrix((this.frM ??= new THREE.Matrix4()).multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse), c.coordinateSystem, c.reversedDepth); this.ball ??= new THREE.Sphere(new THREE.Vector3(), 5) } this.ball.center.copy(p); return this.fr.intersectsSphere(this.ball) }
  // ice creeps over the lens in a storm at speed, and warmth or stillness clears it
  lens(dt, v) { const V = this.e.post.view, w = this.world, r = this.player, W = this.e.w, st = W.storm, face = this.rig.first ? 1 : 0.45; this.ice = clamp((this.ice ?? 0) + dt * ((W.snow > 0.3 ? 0.012 * W.snow * (0.4 + r.speed * 0.05) : 0) - (W.snow > 0.3 ? 0.004 : 0.03)), 0, 0.85); V.frost = damp(V.frost, this.ice * face, 1.5, dt); V.wet = damp(V.wet, clamp(w.env.warm - 0.5) * (r.mode === 'ground' ? smooth(4, 14, r.speed) : 0) * face + (r.mode === 'crash' ? 0.3 : 0), 0.8, dt); V.goggle = this.rig.mode === 'helmet' ? 1 : 0; V.dof = 0; V.desat = damp(V.desat, st * 0.25, 1, dt); V.flash = damp(V.flash, 0, 5, dt); void v }
  // the visible half of an event; replays call it too
  burst(x, r, v, d) { const P = this.particles; if (d < 180) { if (x.type === 'land') P.burst(x.x, x.y, x.z, clamp(0.25 + x.k * 0.12 + (x.soft ?? 0) * 1.6 + (x.rough ?? 0) * 0.9, 0.2, 3), r.v, x.soft ?? 0); if (x.type === 'crash' || x.type === 'thud') { P.burst(x.x, x.y, x.z, clamp((x.k ?? 4) * 0.16, 0.4, 2.6), r.v, 1); v.u.uCaked.value = Math.min(0.9, v.u.uCaked.value + 0.25) } if (x.type === 'twigs') { P.burst(x.x, x.y + 0.5, x.z, 0.35 + 0.5 * x.k, r.v, 0.6) } if (x.type === 'takeoff' && x.k > 0.3) P.burst(x.x, x.y, x.z, 0.3, r.v, 0.3); if (x.type === 'scrape') { v.scrape(x); if (x.rail && Math.random() < 0.5) P.sparks(x.x, x.y, x.z, r.v, 2) } if (x.type === 'rail') P.sparks(x.x, x.y, x.z, r.v, 8); if (x.type === 'hit' && x.kind === 'tree') this.dump?.(x) } }
  events(dt) {
    const w = this.world; for (const r of w.riders) {
      const ev = r.events; if (!ev.length) continue; const v = this.view(r), d = Math.hypot(r.p[0] - this.e.cam.position.x, r.p[2] - this.e.cam.position.z); for (const x of ev) {
        this.burst(x, r, v, d)
        this.audio?.event(x, r, d); this.replay?.note(x, r); if (r.me) this.mine(x, r); this.net?.event(x, r)
      } ev.length = 0
    }
    for (const x of this.haz.events) { this.audio?.slide(x); this.replay?.note(x); if (x.by === this.player.id || Math.hypot(x.x - this.player.p[0], x.z - this.player.p[2]) < 500) { this.call({ name: 'Avalanche', sub: 'Point it and get out', kind: 'bad', t: 3 }); this.rig.kick(0.8) } if (!x.net) this.net?.slide(x) } this.haz.events.length = 0; this.slides(dt)
  }
  // a knocked tree lets go of its snow, top branches first
  dump(x, k = 1) {
    const P = this.particles; for (let i = 0; i < 150 * k; i++) { const a = Math.random() * 6.283, h = Math.random() ** 1.3, q = lerp(2.5, 0.5, h) * (0.75 + 0.45 * Math.random()), c = Math.cos(a), s = Math.sin(a), y = x.y + 1.2 + h * 6.5; P.put(x.x + c * q, y, x.z + s * q, c * 0.9, -0.8 - Math.random() * 2.2, s * 0.9, 1.4 + Math.random() * 1.8, 0.3 + Math.random() * 0.75, 0, 1.4); P.put(x.x + c * q, y, x.z + s * q, c * 0.7, -1.5 - Math.random() * 3, s * 0.7, 0.7 + Math.random() * 0.9, 0.025 + Math.random() * 0.07, 1, 0) }
  }
  // the slide itself is drawn from its parcels; it shakes the camera as it closes in
  slides(dt) { const k = this.slideView.update(this.haz.list, dt, this.particles, this.e.cam.position); if (k > 0) this.rig.shake = Math.max(this.rig.shake, k * 0.7); this.rumble = k }
  mine(x, r) {
    const R = (this.run ??= { score: 0, best: 0 }); if (x.type === 'trick') { this.combo = { ...(r.combo ?? { parts: [x.name], score: x.score }) }; this.call({ name: r.combo ? r.combo.parts.slice(-3).join(' + ') : x.name, grade: x.rail ? null : x.clean > 0.8 ? 'Stomped' : x.clean > 0.5 ? 'Clean enough' : 'Sketchy', sub: x.rail ? `${x.dist.toFixed(0)} m` : `${x.from && !x.name.includes(x.from) ? `${x.from}, ` : ''}${x.time.toFixed(1)} s, ${x.dist.toFixed(0)} m`, lost: x.lost > 0.8 ? Math.round(x.lost * 3.6) : 0, score: r.combo?.score ?? x.score, kind: x.rail || x.clean > 0.8 ? 'good' : x.clean > 0.5 ? 'mid' : 'rough', t: 2.6 }) }
    else if (x.type === 'combo') { R.score += x.score; R.best = Math.max(R.best, x.score); this.ui.set({ run: { ...R } }) } else if (x.type === 'crash') { this.rig.kick(clamp(x.k * 0.09, 0.3, 1.3)); this.call({ name: x.why, sub: '', kind: 'bad', t: 2 }) } else if (x.type === 'land') { r.stats.air = Math.max(r.stats.air, x.air?.time ?? 0); this.rig.kick(clamp(x.k * 0.07 + (x.rough ?? 0) * 0.55, 0, 1.2)); if (x.rough > 0.4 && x.air.time > 0.45 && !r.events.some((q) => q.type === 'trick')) this.call({ name: 'Rough landing', sub: '', lost: Math.round((x.air.lost ?? 0) * 3.6), kind: 'rough', t: 1.8 }) } else if (x.type === 'well') this.toast('Tree well. Pop to climb out.'); else if (x.type === 'unload') { this.safe = { x: r.p[0], z: r.p[2], yaw: r.yaw } } else if (x.type === 'bottom') this.rig.kick(0.5); else if (x.type === 'hit') this.rig.kick(0.3); this.tutorial.event(x, r)
  }
  call(c) { this.callT = c.t; this.ui.set({ call: { ...c, id: performance.now() } }) }
  fades(dt) { const f = this.fading, V = this.e.post.view; if (f) { V.fade += clamp(f.to - V.fade, -dt * 3.6, dt * 3.6); if (Math.abs(V.fade - f.to) < 0.01) { V.fade = f.to; this.fading = null; f.ok() } } else if (V.fade > 0 && !this.hold) V.fade = Math.max(0, V.fade - dt * 3.6) }
  hud(dt, r, riding) {
    if (this.callT > 0 && (this.callT -= dt) <= 0) this.ui.set({ call: null }); if (this.title && (this.title.t -= dt) <= 0) { this.title = null; this.ui.set({ title: null }) } if ((this.hudT += dt) < 0.066) return; this.hudT = 0; if (!riding) return
    const w = this.world, y = r.p[1], [x, , z] = r.p; let zone = (r.seat?.lift && w.lifts.get(r.seat.lift).name) || ''; if (!zone) for (const n of NAMES) if (x > n[1] && z > n[2] && x < n[3] && z < n[4]) zone = n[5]; if (!zone) { let b = 70; for (const q of Object.values(w.head.routes)) for (let i = 0; i < q.line.length; i += 6) { const d = Math.hypot(q.line[i][0] - x, q.line[i][1] - z) * (q.groomed ? 0.5 : 1); if (d < b) { b = d; zone = q.name } } zone ||= y > 1500 ? 'High alpine' : y > 900 ? 'Backcountry' : 'Lower mountain' }
    // nearly stopped for a while: say that you can walk, since nothing else on screen does
    const s = this.spotted(r); this.slowAt = r.mode === 'ground' && !r.tow && r.speed < 2.8 ? Math.min(this.slowAt ?? r.t, r.t) : null; const pr = s ? { key: s.key, text: s.text, id: s.id } : this.slowAt !== null && r.t - this.slowAt > 3.5 && !this.ui.get().tut ? { key: 'interact', text: 'Hold to walk where you look', id: 'walk' } : null, old = this.ui.get().prompt; if (pr?.text !== old?.text) this.ui.set({ prompt: pr }); const sl = r.mode === 'seat' ? 1e9 : Math.min(1e9, ...this.haz.list.filter((q) => q.live).map((q) => q.gap(x, z)))
    this.ui.set({ zone, hud: { kmh: Math.round(r.speed * 3.6), alt: Math.round(y), snow: r.mode === 'ground' ? r.snow.kind : null, depth: Math.round(r.snow.depth * 100), mode: r.mode, bal: r.bal[0], balF: r.bal[1], edge: r.phi, charge: r.charge, air: r.mode === 'air' ? r.air.t : 0, clock: clockText(this.weather.hour), sky: this.weather.now.name, slide: sl < 260 ? Math.max(1, Math.round(sl)) : 0, stick: [...this.input.stick], pad: this.input.pad, rail: r.mode === 'rail', wear: r.wear.base } })
  }
  fps(dt) { if (!this.opts.perf) return; this.pT = (this.pT ?? 0) + dt; if (this.pT < 0.5) return; this.pT = 0; const e = this.e; this.ui.set({ perf: { fps: Math.round(1000 / e.ms), cpu: e.cpu.toFixed(1), gpu: (e.gms ?? 0).toFixed(1), scale: Math.round(e.post.scale * 100), px: `${e.post.w}×${e.post.h}`, tris: Math.round(e.r.info.render.triangles / 1000), calls: e.r.info.render.calls } }) }
}
const w_remote = (w) => w.riders.filter((r) => r.remote).map((r) => r.p), tick = () => new Promise((r) => setTimeout(r, 0))
export { MODES, lerp }
