import * as audio from './audio/audio.js'
import * as music from './audio/music.js'
import { Input } from './input.js'
import { LEVELS, levelById } from './levels/index.js'
import stage from './levels/stage.js'
import { Renderer } from './render/renderer.js'
import { record, wipeSave, writeSave } from './save.js'
import { KEYS, RELICS } from './sim/level.js'
import { hookTarget } from './sim/player.js'
import { WEAPONS } from './sim/weapons.js'
import { DIFFS, DT, World } from './sim/world.js'

const SENS = 0.0021, PAD_TURN = 3.9
const r1 = (v) => Math.ceil(v - 1e-6)

// Ties rules, picture, sound and controls together, and owns the clock.
export class Game {
  constructor(canvas, save) {
    this.canvas = canvas; this.save = save; this.audio = audio; this.music = music; this.w = null; this.listeners = new Set(); this.state = { mode: 'menu' }; this.hud = {}; this.notes = []; this.ready = false; this.last = 0; this.acc = 0; this.stop = 0; this.slow = 0; this.look = { yaw: 0, pitch: 0, dx: 0, dy: 0 }; this.frozen = false; this.marks = []; this.hurts = []
    Object.assign(audio.settings, { master: save.opt.master, sfx: save.opt.sfx, music: save.opt.music })
    this.input = new Input(canvas, save.opt.binds)
    try { this.r = new Renderer(canvas, save.opt) } catch (e) { this.set({ mode: 'fail', why: String(e?.message ?? e) }); return }
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.set({ mode: 'fail', why: 'The graphics driver stopped. Reload the page to continue.' }) })
    this.onLock = () => { if (document.pointerLockElement !== canvas && this.state.mode === 'play' && !this.input.noLock && this.locked) this.pause(); this.locked = document.pointerLockElement === canvas }
    this.onHide = () => { if (document.hidden) { this.pause(); audio.suspend() } else audio.resume() }
    this.onKey = (e) => { if (e.code === 'Escape' && this.state.mode === 'play' && !e.repeat) { e.preventDefault(); this.pause() } }
    this.onSize = () => { this.dirty = true }
    document.addEventListener('pointerlockchange', this.onLock); document.addEventListener('visibilitychange', this.onHide); window.addEventListener('keydown', this.onKey); window.addEventListener('resize', this.onSize)
    this.tick = (t) => { this.raf = requestAnimationFrame(this.tick); this.frame(t) }
    this.raf = requestAnimationFrame(this.tick)
  }
  subscribe = (f) => { this.listeners.add(f); return () => this.listeners.delete(f) }
  snapshot = () => this.state
  set(o) { this.state = { ...this.state, ...o }; for (const f of this.listeners) f() }

  attach(f) { this.overlay = f; return () => { if (this.overlay === f) this.overlay = null } }

  // --- flow
  // Loading blocks the page for a moment, so the loading screen gets two frames to appear first.
  start(id, { fresh = false, gear } = {}) {
    const def = levelById(id), i = LEVELS.findIndex((l) => l.id === id)
    this.ready = false; this.set({ mode: 'load', level: id, name: def.name, blurb: def.blurb, number: i + 1, hud: null, map: false })
    if (i >= 0) { this.save.run = id; writeSave(this.save) }
    const kit = gear ?? (fresh ? null : this.save.gears[id] ?? null)
    this.r.noHands = false
    return new Promise((ok) => requestAnimationFrame(() => setTimeout(() => {
      try {
        this.w = new World({ level: def, seed: (Math.random() * 1e9) | 0, difficulty: this.save.difficulty, gear: kit })
        this.w.gearIn = kit
        this.r.load(this.w); this.look = { yaw: this.w.player.yaw, pitch: 0, dx: 0, dy: 0 }; this.notes = []; this.hurts = []; this.acc = 0; this.stop = 0; this.slow = 0; this.r.post.v.dead = 0; this.r.post.v.fade = 1
        this.w.events = []; music.play(id); this.ready = true; this.set({ mode: 'play', id: (this.state.id ?? 0) + 1 }); this.grab(); this.onLevel?.(def)
      } catch (e) { console.error(e); this.set({ mode: 'fail', why: String(e?.message ?? e) }) }
      ok()
    }, 30)))
  }
  grab() { this.input.reset(); this.input.enabled = true; audio.resume(); if (!this.frozen && !this.input.usingPad) this.input.lock() }
  pause() { if (this.state.mode !== 'play') return; this.pausedAt = performance.now(); this.input.enabled = false; this.input.reset(); this.input.unlock(); this.set({ mode: 'pause', map: false }); this.dirty = true }
  resume() { if (this.state.mode !== 'pause') return; this.set({ mode: 'play' }); this.grab() }
  restart() { this.start(this.state.level, { gear: this.w?.gearIn }) }
  // Back to where the last checkpoint left you, without counting as a death.
  lastCheck() { if (this.state.mode !== 'pause') return; this.w.respawn(); this.look.yaw = this.w.player.yaw; this.look.pitch = 0; this.drain(); this.resume() }
  menu() {
    this.input.enabled = false; this.input.reset(); this.input.unlock(); this.ready = false; this.w = null; this.set({ mode: 'load', number: 0, name: '', blurb: '', hud: null, map: false })
    return new Promise((ok) => requestAnimationFrame(() => setTimeout(() => {
      try { this.w = new World({ level: stage }); this.r.noHands = true; this.r.load(this.w); this.r.post.v.fade = 1; this.r.post.v.dead = 0; music.play('stage'); this.ready = true; this.set({ mode: 'menu' }) } catch (e) { console.error(e); this.set({ mode: 'fail', why: String(e?.message ?? e) }) }
      this.onMenu?.(); ok()
    }, 30)))
  }
  setDifficulty(d) { this.save.difficulty = d; writeSave(this.save); if (this.w && this.state.mode === 'pause') { this.w.diff = DIFFS[d]; this.w.difficulty = d } }
  erase() { wipeSave(); location.reload() }
  finish() {
    const w = this.w, i = LEVELS.findIndex((l) => l.id === w.def.id), next = LEVELS[i + 1], s = this.save, r = { time: w.time, kills: w.stats.kills, total: w.total + (w.arrivals ?? 0), secrets: w.stats.secrets, of: w.def.secrets.length, par: w.def.par, deaths: w.stats.deaths, stats: { ...w.stats } }
    r.best = i >= 0 ? record(s, w.def.id, r) : {}
    if (next) { s.gears[next.id] = w.gear(); s.reached = Math.max(s.reached, i + 1); s.run = next.id } else if (i >= 0) { s.finished = true; s.run = null }
    writeSave(s); this.input.enabled = false; this.input.unlock(); this.set({ mode: 'won', result: r, next: next?.id ?? null })
  }
  setOpt(o) {
    Object.assign(this.save.opt, o); writeSave(this.save); Object.assign(audio.settings, { master: this.save.opt.master, sfx: this.save.opt.sfx, music: this.save.opt.music }); audio.applyVolumes(); this.input.binds = this.save.opt.binds; this.input.rumbleOn = this.save.opt.rumble
    if (o.quality && this.r) { this.r.setQuality(o.quality); if (this.w) this.r.post.mOut.uniforms.uInkC.value.set(this.w.def.theme.ink ?? '#0e0b14') }
    if ('adaptive' in o && !o.adaptive) this.r.scale = 1
    this.dirty = true; this.set({ opt: { ...this.save.opt } })
  }

  // How loud the fight is, for the music: who is awake and near, whether the doors are shut, whether a boss is up.
  heat() {
    const w = this.w, P = w.player.pos; let n = 0
    if (w.phase !== 'play') return 0
    for (const e of w.enemies) if (e.awake && !e.dead && !e.asleep && Math.hypot(e.pos[0] - P[0], e.pos[1] - P[1], e.pos[2] - P[2]) < 38) n += e.def.big ? 2.5 : 1
    return Math.min(1, (w.level.arenas.some((a) => a.state === 1) ? 0.42 : 0) + (n ? 0.2 : 0) + n * 0.055 + (w.boss && !w.boss.dead && !w.boss.asleep ? 0.6 : 0))
  }

  // --- one frame
  frame(t) {
    const raw = t - this.last, dt = Math.min(0.1, raw / 1000)
    this.last = t; this.input.poll(); this.onPad?.()
    const m = this.state.mode, w = this.w
    music.follow(dt, m === 'play' && w ? this.heat() : 0, m === 'play' && !!w?.boss && !w.boss.dead && !w.boss.asleep)
    if (!w || m === 'load' || m === 'fail') return
    if (m === 'menu') { this.t0 = (this.t0 ?? 0) + dt; this.r.render(dt, 1, { yaw: Math.sin(this.t0 * 0.21) * 0.03, pitch: 0.03 + Math.sin(this.t0 * 0.17) * 0.012, dx: 0, dy: 0 }, dt); return }
    if (this.frozen) { if (this.dirty) { this.dirty = false; this.r.render(0, 1, this.look, 0) } return }
    if (m === 'pause') { if (this.dirty) { this.dirty = false; this.r.render(0, 1, this.look, 0) } return }
    if (m === 'won') { this.r.render(dt, 1, this.look, dt * 0.15); return }
    if (this.input.take('pause')) { this.pause(); return }
    if (this.state.map) { this.browse(dt); return }
    this.r.adapt(raw)
    const cmd = this.command(dt)
    // Hit-stop: the world holds its breath for a few hundredths, the camera does not.
    let k = 1
    if (this.stop > 0) { this.stop -= dt; k = 0.04 } else if (this.slow > 0) { this.slow -= dt; k = 0.28 }
    this.advance(dt * k, cmd)
    this.r.render(dt, this.acc / DT, this.look, dt * k)
    const p = w.player, e = p.eye(), d = p.dir(); audio.setListener(e, d); this.sounds(dt * k); this.onFrame?.(dt)
    this.overlay?.(this, dt)
    this.hudT = (this.hudT ?? 0) - dt; if (this.hudT <= 0) { this.hudT = 0.05; this.refresh() }
    if (w.phase === 'dead' && w.deadT > 0.7 && (cmd.fireP || cmd.jumpP)) { this.input.reset(); w.respawn(); this.look.yaw = w.player.yaw; this.look.pitch = 0; this.drain() }
    if (w.phase === 'won') this.finish()
  }
  // The world holds still while the map is open. Moving slides the map, the wheel or the right stick zooms.
  browse(dt) {
    const i = this.input, v = this.mapV, h = (a) => (i.held(a) ? 1 : 0), k = 520 / v.s * dt
    v.x += (h('right') - h('left') + i.padMove[0]) * k; v.z += (h('back') - h('forward') + i.padMove[1]) * k; v.s = Math.max(2.5, Math.min(16, v.s * (1 - Math.sign(i.takeWheel()) * 0.14 - i.padLook[1] * dt * 1.6))); i.takeLook()
    if (this.dirty) { this.dirty = false; this.r.render(0, 1, this.look, 0) }
    if (i.take('map')) { i.reset(); this.set({ map: false }) }
  }
  command(dt) {
    const i = this.input, o = this.save.opt, l = i.takeLook(), k = SENS * o.sens, inv = o.invertY ? -1 : 1, L = this.look
    let dx = -l[0] * k, dy = -l[1] * k * inv
    if (i.usingPad) { const s = PAD_TURN * o.padSens * dt * this.stick(dt); dx -= i.padLook[0] * s; dy -= i.padLook[1] * s * 0.72 * inv }
    L.yaw += dx; L.pitch = Math.max(-1.55, Math.min(1.55, L.pitch + dy)); L.dx = dx / Math.max(dt, 1e-3) * 14; L.dy = -dy / Math.max(dt, 1e-3) * 14
    const h = (a) => (i.held(a) ? 1 : 0), wheel = i.takeWheel(), sel = [1, 2, 3, 4, 5, 6].find((n) => i.take('w' + n)) ?? 0
    if (i.take('map')) { const q = this.w.player.pos; this.mapV = { x: q[0], z: q[2], y: q[1], s: this.mapV?.s ?? 7 }; this.set({ map: true }) }
    return { mx: Math.max(-1, Math.min(1, h('right') - h('left') + i.padMove[0])), mz: Math.max(-1, Math.min(1, h('forward') - h('back') - i.padMove[1])), fire: !!h('fire'), alt: !!h('alt'), sel, wheel: wheel || (i.padEdge.next ? ((i.padEdge.next = false), 1) : 0), jumpP: i.take('jump'), dashP: i.take('dash'), hookP: i.take('hook'), kickP: i.take('kick'), fireP: i.take('fire'), altP: i.take('alt'), lastP: i.take('last') }
  }
  // Gamepad only: the stick slows down over a target and leans towards it a little.
  stick(dt) {
    if (!this.save.opt.assist || !this.w) return 1
    const p = this.w.player, e = p.eye(), d = p.dir(); let best = null, bs = 0.1
    for (const q of this.w.enemies) { if (q.dead || q.ghost) continue; const c = [q.pos[0] - e[0], q.pos[1] + q.h * 0.6 - e[1], q.pos[2] - e[2]], L = Math.hypot(...c); if (L > 45) continue; const a = Math.max(0, Math.acos(Math.min(1, (c[0] * d[0] + c[1] * d[1] + c[2] * d[2]) / L)) - q.r / L); if (a < bs && q.see) { bs = a; best = c } }
    if (!best) return 1
    const yaw = Math.atan2(-best[0], -best[2]), pitch = Math.atan2(best[1], Math.hypot(best[0], best[2])), dy = Math.atan2(Math.sin(yaw - this.look.yaw), Math.cos(yaw - this.look.yaw)), k = (1 - bs / 0.1) * dt * 2.6 * Math.min(1, Math.hypot(...this.input.padLook) + Math.hypot(...this.input.padMove))
    this.look.yaw += dy * k; this.look.pitch += (pitch - this.look.pitch) * k
    return 0.55 + 0.45 * bs / 0.1
  }
  advance(dt, cmd) {
    const w = this.w
    this.acc += dt; this.held = this.held ? { ...cmd, ...Object.fromEntries(['jumpP', 'dashP', 'hookP', 'kickP', 'fireP', 'altP', 'lastP'].map((k) => [k, cmd[k] || this.held[k]])), sel: cmd.sel || this.held.sel, wheel: cmd.wheel || this.held.wheel } : cmd
    let n = 0
    while (this.acc >= DT && n < 24) { w.step({ ...this.held, yaw: this.look.yaw, pitch: this.look.pitch }); this.held = { ...this.held, jumpP: false, dashP: false, hookP: false, kickP: false, fireP: false, altP: false, lastP: false, sel: 0, wheel: 0 }; this.acc -= DT; n++ }
    if (n) this.held = null
    if (n === 24) this.acc = 0
    this.drain(); this.spar?.(w)
  }
  drain() { const w = this.w, l = w.events; w.events = []; for (const e of l) { this.r.event(e); audio.hear(e); this.event(e) } }

  // --- what the player is told
  note(text, kind = '', t = 2.6) { this.notes = [...this.notes.filter((n) => n.kind !== 'hint' || kind !== 'hint').slice(-3), { id: (this.nid = (this.nid ?? 0) + 1), text, kind, t }] }
  halt(s) { if (this.save.opt.stop) this.stop = Math.max(this.stop, s) }
  event(e) {
    const p = this.w.player, i = this.input
    switch (e.type_) {
      case 'hit': if (e.mine) { this.mark = { t: 0.16, big: e.crit, plate: e.plate, kill: this.mark?.kill && this.mark.t > 0.08 } } break
      case 'gib': case 'corpse': if (e.mine) { this.mark = { t: 0.3, kill: true }; this.halt(e.kind === 'exec' ? 0.1 : e.e.def.big ? 0.09 : e.kind === 'pellet' ? 0.055 : 0.025) } if (e.e.def.boss) { this.slow = 1.6; this.r.post.v.impact = this.save.opt.flashes ? 0.3 : 1 } break
      case 'sever': if (!e.e.dead) this.halt(0.035); break
      case 'kick': if (e.hit && !e.wall) { this.halt(0.05); i.rumble(0.6, 0.4, 110) } break
      case 'fire': i.rumble(...[0, [0.05, 0.25, 40], [1, 0.8, 170], [0.1, 0.35, 45], [0.7, 0.4, 130], [0.4, 0.8, 130], [1, 1, 400]][e.weapon]); break
      case 'hurt': if (e.from) this.hurts = [...this.hurts.slice(-5), { from: e.from, t: 1 }]; i.rumble(0.7, 0.5, 140); break
      case 'item': { const [k, a] = e.kind.split(':'); if (k === 'key') this.note(KEYS[a][0], 'key', 3.4); else if (k === 'weapon') { const n = WEAPONS.findIndex((x) => x?.id === a); this.note(WEAPONS[n].name, 'weapon', 3.4); this.note('Alt-fire: ' + WEAPONS[n].alt, 'sub', 4.4) } else if (k === 'relic') { this.note(RELICS[a][0], 'relic', 4); this.note(RELICS[a][1], 'sub', 4) } else this.note({ hp: +a >= 100 ? 'Overfull with health' : 'Health +' + a, armor: 'Armour +' + a, ammo: 'Ammunition' }[k], k, 1.5); break }
      case 'secret': this.note('Secret: ' + e.name, 'secret', 3.6); break
      case 'hint': if (this.save.opt.hints) this.note(e.text, 'hint', 6.5); break
      case 'locked': this.note({ key: `Needs the ${KEYS[e.key]?.[0]}`, lever: 'Opened from somewhere else', after: 'Sealed until the fight is won', side: 'Opens from the other side' }[e.why], 'locked', 2.4); break
      case 'checkpoint': this.note('Checkpoint', 'soft', 1.6); break
      case 'arena': if (!e.start) this.note('Silence', 'soft', 1.8); break
      case 'spawn': this.w.arrivals = (this.w.arrivals ?? 0) + 1; break
      case 'fell': this.look.pitch = 0; break
    }
    void p
  }
  sounds(dt) {
    const p = this.w.player, sp = Math.hypot(p.vel[0], p.vel[2])
    this.stepD = p.grounded && sp > 3 ? (this.stepD ?? 0) + sp * dt : 1.5
    if (this.stepD > 3.1) { this.stepD = 0; audio.play('step', { f: 600 + Math.random() * 300 }) }
  }
  refresh() {
    const w = this.w, p = w.player, a = this.hud, t = w.enemies.length, aim = w.phase === 'play' ? hookTarget(w, p) : null
    this.aim = aim; this.notes = this.notes.filter((n) => (n.t -= 0.05) > 0)
    const h = { hp: r1(p.hp), maxHp: p.maxHp, armor: r1(p.armor), cur: p.cur, owned: p.owned.join(''), ammo: p.owned.map((i) => (i === 1 ? '∞' : Math.floor(p.ammo[i]))).join(), low: p.cur > 1 && p.ammo[p.cur] <= p.ammoMax(p.cur) * 0.2, keys: p.keys.join(), notes: this.notes.map((n) => n.id).join(), boss: w.boss && !w.boss.dead ? Math.ceil(w.boss.hp / w.boss.max * 200) / 200 : null, bossName: w.boss?.def.name, dead: w.phase === 'dead' && w.deadT > 0.7, fight: w.level.arenas.some((q) => q.state === 1), foes: t }
    if (Object.keys(h).every((k) => h[k] === a[k])) return
    this.hud = h; this.set({ hud: { ...h, notes: this.notes, keys: [...p.keys], owned: [...p.owned], ammo: p.owned.map((i) => (i === 1 ? '∞' : Math.floor(p.ammo[i]))), relics: [...p.relics] } })
  }
  dispose() { cancelAnimationFrame(this.raf); document.removeEventListener('pointerlockchange', this.onLock); document.removeEventListener('visibilitychange', this.onHide); window.removeEventListener('keydown', this.onKey); window.removeEventListener('resize', this.onSize); this.input.dispose(); this.r?.dispose() }
}
