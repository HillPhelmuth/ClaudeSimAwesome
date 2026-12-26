// Holds everything together: loads a place, runs the clock, and tells the picture, the sound and the display what to show.
import * as THREE from 'three'
import { loadTrack } from './world/track.js'
import { Engine } from './render/engine.js'
import { LOOK } from './render/car.js'
import { Race } from './sim/race.js'
import { Water } from './sim/water.js'
import { STEP, idleInput } from './sim/car.js'
import { Driver } from './sim/driver.js'
import { CARS, DEFAULT, KITS, RIMS, buildSpec } from './cars/specs.js'
import { DESIGNS, design, toHex, toLook } from './cars/livery.js'
import { Sheet } from './render/sheet.js'
import { Shop, saved } from './ui/shop.js'
import { Input, nice } from './input/input.js'
import { Rig } from './camera/camera.js'
import { Audio } from './audio/audio.js'
import { Hud } from './ui/hud.js'
import { loadOptions, saveOptions } from './options.js'
import { Weather } from './sim/weather.js'
import { TRACKS } from './world/places.js'
import { Line } from './render/line.js'
import { Recorder } from './replay/recorder.js'
import { Studio } from './replay/studio.js'
import { moveFocus } from './ui/nav.js'
import { lapText } from './sim/race.js'
import { clamp, damp, lerp, rng, smooth } from './sim/noise.js'

export const RIVALS = ['Ines Marlow', 'Teo Brandt', 'Saskia Vane', 'Ravi Kestrel', 'Mika Oduya', 'Luca Fenn', 'Noor Halden', 'Petra Quill']
const PAINTS = [[0.42, 0.006, 0.01], [0.015, 0.08, 0.36], [0.72, 0.72, 0.74], [0.8, 0.32, 0.004], [0.012, 0.16, 0.06], [0.02, 0.02, 0.024], [0.75, 0.6, 0.02], [0.2, 0.03, 0.3]]
const TRIM = [['#f1ece0', '#1a1c20'], ['#ff5a2c', '#f1ece0'], ['#17315e', '#e3c31c'], ['#101214', '#ff5a2c'], ['#e3c31c', '#f1ece0'], ['#7fb7c9', '#f1ece0'], ['#101214', '#ae1016'], ['#f1ece0', '#7fb7c9']], NUMBERS = [8, 21, 44, 63, 5, 77, 32, 96]
const mixq = (q, w, h) => { const [x, y, z, r] = q, k = h * 0.5, o = [x + k * (w[0] * r + w[1] * z - w[2] * y), y + k * (w[1] * r + w[2] * x - w[0] * z), z + k * (w[2] * r + w[0] * y - w[1] * x), r + k * (-w[0] * x - w[1] * y - w[2] * z)], l = Math.hypot(...o); return o.map((v) => v / l) }

export class Game {
  constructor(canvas, ui) {
    this.canvas = canvas; this.o = loadOptions(); const q = new URLSearchParams(location.search).get('q') ?? this.o.quality; this.e = new Engine(canvas, q); this.input = new Input(this.o); this.audio = new Audio(this.o); this.hud = new Hud(ui); this.state = { mode: 'load', load: 0 }; this.subs = new Set(); this.focus = new THREE.Vector3(); this.speed = 1; this.right = [1, 0, 0]; this.shop = new Shop(this); this.studio = new Studio(this); this.sheets = new Map()
    addEventListener('resize', () => this.e.resize()); addEventListener('pointerdown', () => this.audio.start(), { passive: true }); addEventListener('keydown', (e) => { this.audio.start(); const m = this.state.mode; if (m === 'race' || this.input.capture) return; if (m === 'replay' || m === 'photo') { if (e.code === 'Escape' && !e.repeat) this.back?.(); return } const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code]; if (d && !(d[0] && e.target?.type === 'range')) { e.preventDefault(); moveFocus(...d) } if (e.code === 'Escape' && !e.repeat) this.back?.() }); document.addEventListener('visibilitychange', () => { this.audio.hush(document.hidden || this.state.mode === 'pause'); if (document.hidden && this.state.mode === 'race') this.pause() })
  }
  subscribe = (f) => { this.subs.add(f); return () => this.subs.delete(f) }
  put(s) { this.state = { ...this.state, ...s }; for (const f of this.subs) f() }
  save() { saveOptions(this.o) }
  async load(id = TRACKS[this.o.event.track] ? this.o.event.track : 'laguna') {
    this.track = await loadTrack(id); await this.e.load(this.track, ['supercar', 'coupe'], (k) => this.put({ load: k })); this.water = new Water(this.track); this.rig = new Rig(this.track); this.rig.set(this.o.view ?? 'chase'); this.ready = true; this.menu()
  }
  // move to another place; the menus stay up and the old picture stays still until the new one is ready
  async place(id) {
    if (this.busy) { this.next = id; return } if (id === this.track.id) return; this.busy = true; this.put({ busy: TRACKS[id].name })
    try { const T = await loadTrack(id); this.ready = false; await this.e.place(T); this.track = T; this.water = new Water(T); const v = this.rig.view; this.rig = new Rig(T); this.rig.set(v); this.ready = true; this.park(); this.orbit = 0; if (!this.shop.on) this.camera = (cam, dt, real) => this.idleCam(cam, real) } finally { this.busy = false; this.put({ busy: null }) }
    const n = this.next; this.next = null; if (n) await this.place(n)
  }
  // how the player's car is fitted out
  mine(id = this.o.car) { return saved(this.o, id) }
  sheetFor(layers, scale = 1) { return (this.sheet ??= new Sheet()).paint(layers, scale) }
  // each rival keeps the same colours and number from race to race
  colours(i, id) { const key = `${i}|${id}`; let q = this.sheets.get(key); if (!q) { const base = PAINTS[(i + 1) % PAINTS.length], ids = Object.keys(DESIGNS).filter((k) => k !== 'plain'), [a, b] = TRIM[i % TRIM.length]; q = { look: { ...LOOK, ...CARS[id].look, base: [...base, 1], caliper: base }, sheet: new Sheet().paint(design(ids[i % ids.length], a, b, NUMBERS[i % 8], RIVALS[i % 8].split(' ')[1]), 0.5), hex: toHex(base) }; this.sheets.set(key, q) } return q }
  spec(id, choice) { return buildSpec({ ...DEFAULT(id), ...choice, car: id }, this.e.models[CARS[id].model].info) }
  // cfg: { mode, rivals, laps, weather, hour, clock, damage, level }
  begin(cfg) {
    this.cfg = cfg; const n = cfg.rivals ?? 0, id = cfg.car ?? this.o.car, mine = cfg.choice ? { ...DEFAULT(id), ...cfg.choice } : this.mine(id), R = rng((cfg.seed ??= Math.floor(Math.random() * 1e6))), level = cfg.level ?? 0.94, tyre = !cfg.tyre || cfg.tyre === 'auto' ? (['storm', 'drying'].includes(cfg.weather) ? 'wet' : 'sport') : cfg.tyre, list = [], pos = Math.min(n, cfg.grid ?? n)
    for (let i = 0; i < n; i++) { const all = Object.keys(CARS), rid = cfg.rivalCars === 'both' ? all[(i + (cfg.seed & 1)) % all.length] : id, any = (l) => l[Math.floor(R() * l.length)], q = this.colours(i, rid); list.push({ spec: this.spec(rid, { tyre, engine: any(CARS[rid].engines), kit: any(Object.keys(KITS)), rim: any(Object.keys(RIMS)) }), name: RIVALS[i % RIVALS.length], pace: level * (1.012 - 0.0065 * i), look: q.look, sheet: q.sheet, line: (R() - 0.5) * 0.4 }) } list.splice(pos, 0, { spec: this.spec(id, { ...mine, tyre }), name: 'You', player: true, look: cfg.look ? { ...LOOK, ...CARS[id].look, ...cfg.look } : toLook(mine.paint ?? this.mine(id).paint), sheet: !cfg.look && mine.layers?.length ? this.sheetFor(mine.layers) : null })
    this.race = new Race({ track: this.track, solids: this.e.solids, water: this.water, entries: list, laps: cfg.laps ?? 3, mode: cfg.mode, damage: cfg.damage ?? this.o.damage, wearRate: cfg.wear ?? 1, seed: cfg.seed, weather: { kind: cfg.weather ?? 'clear', hour: cfg.hour ?? 16.2, clock: cfg.clock ?? 6 } }); this.me = this.race.player; Object.assign(this.me.assist, this.o.assist)
    // one drawn car per simulated one; the player's own is traced
    for (const c of [...this.e.cars]) this.e.removeCar(c); const order = [this.me, ...this.race.cars.filter((c) => c !== this.me)]; this.draw = order.map((sim) => { const e = list[this.race.cars.indexOf(sim)], car = this.e.addCar(CARS[sim.spec.id].model, { own: sim === this.me }); car.look(e.look); car.setLivery(e.sheet?.tex); this.e.fitOut(car, sim.spec, this.kit(list.indexOf(e), e)); car.sim = sim; car.state = { p: [0, 0, 0], q: [0, 0, 0, 1], wheels: sim.wheels.map(() => ({ y: 0, steer: 0, spin: 0, camber: 0, heat: 0, off: false })) }; return car })
    this.acc = 0; this.paintAll(); this.e.w.wetK = null; this.rig.fresh = true; this.input.clear(); this.input.others = this.race.cars; this.input.lights = this.race.weather.hour > 18.5 || this.race.weather.hour < 6.5 || cfg.weather === 'storm' || cfg.weather === 'fog' ? 1 : 0; this.hud.begin(this.race, this.o.units); this.hud.show(this.o.hud !== false); this.audio.setCars(this.me.spec.engine, order.slice(1).map((c) => c.spec.engine)); this.overT = 0
  }
  // race suits and helmets, a different pair of colours for each driver
  kit(i, e) { const b = e.look.base, dark = [0.022, 0.024, 0.03], pale = [0.6, 0.6, 0.58], bright = b[0] + b[1] + b[2] > 0.12 ? b.slice(0, 3) : [0.5, 0.3, 0.02]; return e.player ? { suit: dark, suit2: bright, helm: pale, helm2: bright, style: 0 } : i % 3 === 0 ? { suit: pale, suit2: bright, helm: bright, helm2: pale, style: 1 } : i % 3 === 1 ? { suit: bright, suit2: dark, helm: dark, helm2: bright, style: 2 } : { suit: dark, suit2: pale, helm: bright, helm2: dark, style: 0 } }
  paintAll() { const r = this.e.road; this.race.water.paint(r.water, 0, this.track.n - 1); r.waterTex.needsUpdate = true; this.row = 0 }
  // refresh the picture's copy of the wet road every second frame: the stretch around the car often, the rest in turn
  paintSome() {
    const W = this.race.water, r = this.e.road, n = this.track.n, k = 224; if (!W.any && !this.wasWet && this.race.tick % 8) return; this.wasWet = W.any; this.beat = !this.beat; if (this.beat) return; this.turn = !this.turn; let a; if (this.turn) { a = Math.floor(this.race.player.s) - 24; if (this.track.loop) a = ((a % n) + n) % n; a = clamp(a, 0, n - 1) } else { a = this.row; this.row = (this.row + k) % n } const b = Math.min(n - 1, a + k); W.paint(r.water, a, b); this.e.patch(r.waterTex, a, b - a + 1)
  }
  // the car waits on the track behind the menus; choosing weather or time changes the real scene
  menu() { this.taping = false; this.rec = null; this.put({ mode: 'menu' }); this.park(); this.orbit = 0; this.camera = (cam, dt, real) => this.idleCam(cam, real); this.audio.hush(true) }
  park() { const T = TRACKS[this.track.id].spot, e = this.o.event; this.auto = false; this.script = null; this.begin({ mode: 'free', rivals: 0, weather: e.weather, hour: e.hour, clock: 0, seed: 4 }); this.hud.show(false); const m = this.me; m.assist.auto = false; m.place(T.s, T.d, T.yaw, 0); m.gear = 0; for (let i = 0; i < 200; i++) this.race.step({ ...idleInput(), brake: 1, hand: 1 }); m.events.length = 0; this.paintAll(); this.e.seen = null }
  // what Esc or B does on the current screen; returns its own undo
  onBack(f) { this.back = f; return () => { if (this.back === f) this.back = null } }
  set(p) { Object.assign(this.o, p); this.apply(); this.put({}) }
  brakeHelp() { const slow = !this.o.assist.slow; this.set({ assist: { ...this.o.assist, slow } }); return slow }
  setEvent(p) { Object.assign(this.o.event, p); this.save(); if (p.track) this.place(p.track).catch((e) => { console.error(e); this.put({ mode: 'fail', why: String(e.message ?? e) }) }); else this.preview(this.o.event); this.put({}) }
  preview(e) { if (this.state.mode !== 'menu' || this.busy) return; const W = (this.race.weather = new Weather({ kind: e.weather, hour: e.hour, clock: 0, seed: 4 })); if (e.weather === 'showers') { W.storm = 0.8; W.rain = 0.6; W.at = () => [0.85, 0.6] } this.race.water.soak(...(e.weather === 'showers' ? [0.8, 0.3] : W.start)); this.race.step({ ...idleInput(), brake: 1, hand: 1 }); this.paintAll(); this.e.w.wetK = null; this.input.lights = e.hour > 18.5 || e.hour < 6.5 || ['storm', 'fog', 'showers'].includes(e.weather) ? 1 : 0 }
  idleCam(cam, dt) { const T = TRACKS[this.track.id].spot.cam, o = this.me.o, f = this.me.F; this.orbit += dt * 0.035; const a = Math.atan2(f[0], f[2]) + T[0] + Math.sin(this.orbit) * 0.55, r = T[1], x = Math.sin(a), z = Math.cos(a); cam.up.set(0, 1, 0); cam.position.set(o[0] + x * r, o[1] + T[2], o[2] + z * r); const g = this.track.height(cam.position.x, cam.position.z) + 0.35; if (cam.position.y < g) cam.position.y = g; cam.fov = 38; cam.near = 0.1; cam.lookAt(o[0] - z * 1.15, o[1] + 0.5, o[2] + x * 1.15) }
  start(kind) { const e = this.o.event, T = TRACKS[e.track], race = kind === 'race'; this.kind = kind; this.go({ mode: race ? 'race' : 'free', rivals: race ? Math.min(e.rivals, T.rivals) : 0, grid: Math.min(e.grid - 1, e.rivals), laps: e.laps, weather: e.weather, hour: e.hour, clock: e.clock, level: e.level, tyre: e.tyre, rivalCars: e.rivalCars }) }
  go(cfg) { this.camera = null; this.auto = !!cfg.auto; this.rig.set(this.o.view); this.begin(cfg); (this.rec ??= new Recorder()).begin(this.race); this.taping = true; this.put({ mode: 'race', results: null }); this.audio.hush(false); document.activeElement?.blur() }
  // the replay desk and the photo booth work from the recording, so both can be opened from the pause screen or the results
  watch() { this.studio.open(false) }
  photo() { this.studio.open(true) }
  restart() { this.go({ ...this.cfg, seed: undefined }) }
  apply() { this.save(); this.audio.setVolume(this.o.volume); this.hud.units = this.o.units; if (this.state.mode !== 'menu') this.hud.show(this.o.hud); if (this.me && this.state.mode !== 'menu') Object.assign(this.me.assist, this.o.assist) }
  results() {
    this.taping = false
    const R = this.race, lead = R.order[0], fast = Math.min(...R.cars.map((c) => c.best ?? 1e9)), rows = R.order.map((c, i) => ({ pos: c.out && !c.finish ? '–' : i + 1, name: c.name, me: c === this.me, time: c.out && !c.finish ? 'Out' : i === 0 ? lapText(c.finish ?? R.time) : `+${c.toLead.toFixed(3)}`, best: lapText(c.best), fast: c.best === fast })); void lead
    this.put({ mode: 'results', results: { title: this.me.out && !this.me.finish ? 'Out of the race' : ['', 'You won', 'Second place', 'Third place'][this.me.rank] ?? `Finished ${this.me.rank}th`, rows } }); this.hud.show(false)
  }
  // menus from a controller or the arrow keys
  nav(dt) { const I = this.input, G = [...(navigator.getGamepads?.() ?? [])].find((g) => g?.connected && g.mapping === 'standard'); if (!G) return; const b = G.buttons.map((x) => x.pressed), was = this.navWas ?? b, hit = (i) => b[i] && !was[i], st = this.studio.on ? 0 : 1, x = G.axes[0] * st, y = G.axes[1] * st, d = b[12] || y < -0.6 ? 'u' : b[13] || y > 0.6 ? 'd' : b[14] || x < -0.6 ? 'l' : b[15] || x > 0.6 ? 'r' : ''; if (!this.navWas) { this.navD = d; this.navT = 0.38 } this.navT = d === this.navD ? this.navT - dt : 0; if (d && this.navT <= 0) { moveFocus(...{ u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] }[d]); this.navT = d === this.navD ? 0.11 : 0.38 } this.navD = d; if (hit(0)) document.activeElement?.click?.(); if (hit(1) || (hit(9) && this.state.mode === 'pause')) this.back?.(); this.navWas = b; I.prev = G.buttons.map((q) => q.value) }
  pause() { if (this.state.mode !== 'race') return; this.put({ mode: 'pause' }); this.audio.hush(true) }
  resume() { this.put({ mode: 'race' }); this.audio.hush(false); this.input.clear() }
  actions() {
    const I = this.input; if (I.take('pause')) { this.pause(); return } const photo = I.take('photo'), tape = I.take('replay'); if ((photo || tape) && !this.rec.empty) { this.pause(); this.studio.open(photo); return } /* closing it lands on the pause menu, not in the middle of a corner */ if (I.take('camera')) { this.rig.next(); this.o.view = this.rig.view; this.save() } if (I.take('lights')) I.lights = I.lights ? 0 : 1; if (I.take('aid')) this.hud.say(this.brakeHelp() ? 'Brake help on' : 'Brake help off: the BRAKE sign warns you', 2.6); if (I.take('recover') && this.race.time > 0) { this.race.recover(this.me); this.rig.fresh = true } if (I.take('hud')) { this.o.hud = this.o.hud === false; this.hud.show(this.o.hud) }
  }
  // run the simulation to now, then draw from slightly ahead of its last step so motion is even
  advance(dt) {
    const R = this.race, me = this.me; const I = this.script ? this.script(dt) : this.auto ? idleInput() : this.input.sample(dt, me); me.auto = !!this.auto; if (this.auto && !me.driver) me.driver = new Driver(me, { pace: 1 }); this.acc = Math.min(this.acc + dt * this.speed, 0.1); let up = I.up, down = I.down; while (this.acc >= STEP) { I.up = up; I.down = down; R.step(I); up = down = false; this.acc -= STEP; if (this.taping) this.rec.take(this.input.lights, this.e.w.wetK); this.onStep?.() } this.events()
  }
  events() {
    const R = this.race, near = (c) => c === this.me; for (const c of R.cars) { for (const e of c.events) { if (this.taping) this.rec.note(c.id, e); const own = near(c), r = own ? 0 : Math.hypot(c.p[0] - this.e.cam.position.x, c.p[2] - this.e.cam.position.z); if (e.k === 'crash') { this.e.fx.burst(e.at, c.v, e.a); if (c.wet < 0.7) this.e.fx.sparks(e.at, c.v, 10 + e.a * 40) } if (e.k === 'panel') this.throwPanel(c, e.name); if (own) { this.audio.event(e, c); this.hud.event(e, R); if (e.k === 'lap' && this.me.lastOk && !this.auto) { const k = `${this.track.id}.${this.me.spec.id}`; if (!(this.o.best[k] <= e.t)) { this.o.best[k] = e.t; this.save() } } if (e.k === 'crash' || e.k === 'thump') { this.rig.bump(e.a * 1.3); this.input.blow = Math.max(this.input.blow ?? 0, e.a * 1.4) } } else if (r < 60 && (e.k === 'crash' || e.k === 'glass')) this.audio.event({ ...e, a: (e.a ?? 1) * (1 - r / 60) }, c) } c.events.length = 0 }
  }
  // a torn-off panel flies on its own until it settles
  throwPanel(sim, name) { const car = this.draw.find((d) => d.sim === sim), g = car?.nodes[name]; if (!g || g.userData.gone) return; g.updateWorldMatrix(true, false); g.userData.home = { parent: g.parent, p: g.position.clone(), q: g.quaternion.clone(), s: g.scale.clone() }; g.userData.gone = true; this.e.scene.attach(g); g.visible = true; (this.bits ??= []).push({ g, car, v: new THREE.Vector3(...sim.v).multiplyScalar(0.8).add(new THREE.Vector3((Math.random() - 0.5) * 3, 3.5 + Math.random() * 2.5, (Math.random() - 0.5) * 3)), w: new THREE.Vector3((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9), t: 0 }) }
  flyBits(dt) { if (!this.bits?.length) return; const q = new THREE.Quaternion(); this.bits = this.bits.filter((b) => { b.t += dt; if (b.t > 40 || !this.draw.includes(b.car)) { b.g.removeFromParent(); return false } const p = b.g.position, y = this.track.height(p.x, p.z) + 0.12; if (b.v.lengthSq() < 0.02 && p.y < y + 0.05) return true; b.v.y -= 9.8 * dt; b.v.multiplyScalar(1 - 0.35 * dt); p.addScaledVector(b.v, dt); if (p.y < y) { p.y = y; b.v.y = Math.abs(b.v.y) * 0.3; b.v.x *= 0.72; b.v.z *= 0.72; b.w.multiplyScalar(0.6) } const l = b.w.length(); if (l > 0.05) b.g.quaternion.premultiply(q.setFromAxisAngle(b.w.clone().divideScalar(l), l * dt)); return true }) }
  // copy the simulation into the drawn cars, carried forward by what is left of the step
  show(rem, dt = 0, tape = null) {
    const cam = this.e.cam.position; for (const car of this.draw) {
      const s = car.sim, o = car.state, q = mixq(s.q, s.w, rem), c = s.com, w = s.wheels; o.q = q; const [x, y, z, r] = q, tx = 2 * (y * c[2] - z * c[1]), ty = 2 * (z * c[0] - x * c[2]), tz = 2 * (x * c[1] - y * c[0]); o.p[0] = s.p[0] + s.v[0] * rem - (c[0] + r * tx + y * tz - z * ty); o.p[1] = s.p[1] + s.v[1] * rem - (c[1] + r * ty + z * tx - x * tz); o.p[2] = s.p[2] + s.v[2] * rem - (c[2] + r * tz + x * ty - y * tx)
      for (let i = 0; i < 4; i++) { const a = o.wheels[i], b = w[i]; a.y = b.y; a.steer = b.steer; a.spin = b.spin + b.w * rem; a.camber = b.camber; a.heat = b.heat; a.off = s.damage.off[i] } o.hand = s.hand; o.throttle = s.input.throttle; o.brake = s.input.brake; const back = s.gear < 0 && s.assist.auto; o.brakeLight = (back ? s.input.throttle : s.input.brake) > 0.03 || s.input.hand > 0.5 ? 1 : 0; o.lights = s.real && s.lights >= 0 ? s.lights : s.player && !s.real ? this.input.lights : this.dark; o.dirt = s.dirt; o.wet = s.wet; o.damage = s.damage; o.g = s.g; o.shift = s.shiftT > 0 ? (s.up ? 1 : -1) : 0; if (o.shift) car.leverT = 0.3; o.lever = (car.leverT = Math.max(0, (car.leverT ?? 0) - dt)) > 0; if (car.dash && (dt || tape)) { car.dash.update(dt || 0.05, s, tape ?? this.race, this.o.units); car.wipers?.update(dt, (tape ?? this.race).weather.rain, s.wet, car.u); car.u.uSlip.value = s.speed }
      const d = Math.hypot(o.p[0] - cam.x, o.p[1] - cam.y, o.p[2] - cam.z) * (this.e.cam.fov / 55); car.setLod(car.own && d < 40 || d < 5.5 ? 0 : d < 62 ? 1 : 2); car.object.visible = d < 1400; car.driver?.setLod(car.own && (this.e.inside || d < 3.4) ? 0 : d < 42 ? 1 : 2); car.update(o, dt)
    }
  }
  air(dt) {
    const w = this.e.w, W = this.race.weather, wa = this.race.water; let k = 0; if (wa.any) for (let i = 0; i < 5; i++) { const s = this.track.wrap(this.me.s + i * 14); k += wa.wetness(s, (i % 3) - 1) / 5 } w.wetK = w.wetK == null ? k : damp(w.wetK, k, 0.8, dt); w.hour = W.hour; w.storm = W.storm; w.rain = W.rain; w.wet = w.wetK; w.mist = W.mist; w.flash = W.flash; const t = this.e.shared.uWind.value; t.set(W.wind[0], 0, W.wind[2]); this.dark = this.e.sky.sun.y < 0.09 || W.storm > 0.75 || W.mist > 0.4 ? 1 : 0; if (W.thunder) { this.audio.thunder(1); W.thunder = 0 }
  }
  frame(now) {
    const dt = Math.min(0.1, (now - (this.last ?? now)) / 1000 || 0.016); this.last = now; if (!this.ready || this.hold) return; const m = this.state.mode; if (this.studio.on) { this.nav(dt); this.studio.frame(dt); return } const live = m === 'race' || m === 'results'; if (m !== 'race') this.nav(dt); else this.navWas = null; /* a button held from driving must not count as a press in the menu */ this.input.active = m === 'race'; if (live) { if (m === 'race') this.actions(); if (this.state.mode !== 'pause') this.advance(dt); if (m === 'race' && (this.race.over || this.me.out || (this.me.finish && this.race.mode === 'race'))) { this.overT += dt; if (this.me.finish) this.auto = true; if (this.overT > (this.me.out ? 3.5 : 4.5)) this.results() } } else if (m === 'menu' && this.script) this.advance(dt); this.view(live || m === 'menu' ? dt : 0, dt)
  }
  view(dt, real = dt) {
    const e = this.e, me = this.me, own = this.draw[0]; this.air(dt); this.show(this.acc, dt); this.flyBits(dt); if (dt) for (const c of this.draw) if (c.object.visible) { const r = c.object.position.distanceTo(e.cam.position); if (r < 160) e.fx.car(c.sim, dt, r < 45 ? 1 : 0.4) } this.paintSome()
    this.rig.move = this.o.headMove; if (this.camera) this.camera(e.cam, dt, real); else this.rig.update(e.cam, own.state, me, Math.max(dt, 1e-4), this.input.look, this.input.lookBack); if (!this.line) { this.line = new Line(e.shared); e.scene.add(this.line.object) } this.line.update(me, this.state.mode === 'race' && !this.studio.on && this.o.line !== false && !me.auto && !me.finish); e.inside = !this.camera && this.rig.inside; this.focus.set(...own.state.p); const m = e.cam.matrixWorld.elements; this.right = [m[0], 0, m[2]]; this.lens(dt); e.render(real, this.focus); if (dt && this.script && this.state.mode === 'menu') this.audio.update(dt, this.race, me, e.cam.position.toArray(), this.right, false); if (dt && this.state.mode !== 'menu') { this.audio.update(dt, this.race, me, e.cam.position.toArray(), this.right, e.inside); this.input.rumble(me, dt); this.hud.update(dt, { lights: this.input.lights, aid: this.input.pad ? 'D-pad left' : nice(this.o.keys.aid) }) }
  }
  lens(dt) { const v = this.e.post.view, r = this.race.weather.rain, out = !this.e.inside; v.wet = damp(v.wet, out ? r * 0.35 * smooth(0, 1, r + 0.2) : 0, 1.2, dt); this.e.post.flow.set(0, lerp(-0.12, 0.2, smooth(5, 50, this.me.speed))); v.blur = this.o.blur ?? 0.8
    // through a visor: its edge, breath that mists it when it is cold and wet, and drops that find their way in
    const hel = this.e.inside && this.rig.view === 'helmet'; v.rim = hel ? 0.92 : 0; if (hel) { const sp = this.me.speed, cold = Math.max(r, this.race.weather.mist * 0.6); this.breath = (this.breath ?? 0) + dt * (1.5 + 0.8 * Math.abs(this.me.g[0])); const puff = Math.max(0, Math.sin(this.breath)) ** 2; v.fog = damp(v.fog, cold * lerp(0.42, 0.1, smooth(4, 30, sp)) * (0.55 + 0.6 * puff), 2.2, dt); v.wet = damp(v.wet, r * 0.3, 1.5, dt) } else v.fog = 0 }
}
