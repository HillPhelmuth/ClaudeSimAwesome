import { play, score, setListener, settings, applyVolumes, resume } from './audio/audio.js'
import { CLASSES, CLASS_IDS } from './content/classes.js'
import { ENEMIES } from './content/enemies.js'
import { ITEMS } from './content/items.js'
import { TOWERS, towerStats, towersFor } from './content/towers.js'
import { Input } from './input.js'
import { mapById } from './maps/index.js'
import { grappleTarget } from './render/props.js'
import { Renderer } from './render/renderer.js'
import { checkPlace, surfaceOf } from './sim/build.js'
import { cameraPose } from './sim/hero.js'
import { towerBox } from './sim/towers.js'
import { dirOf, dist, rayBox } from './sim/vec.js'
import { DIFFS, IDLE, TICK, World } from './sim/world.js'

const BOSSES = ['battery', 'crab', 'colossus']
const HALF = Math.PI / 2

// Browser side of the game: clock, input to commands, build cursor, and the numbers the HUD shows.
export class Game {
  constructor(canvas, save, on) {
    this.canvas = canvas; this.save = save; this.on = on
    this.input = new Input(canvas); this.view = new Renderer(canvas, save.opt)
    this.mode = 'menu'; this.acc = 0; this.last = performance.now(); this.pick = null; this.moving = null; this.turn = 0; this.frame = 0; this.toasts = []; this.toastId = 0; this.marks = []; this.hudT = 0; this.menuT = 0; this.fpsMs = 16
    this.onLock = () => { if (this.mode === 'play' && !document.pointerLockElement && !this.input.noLock) this.pause() }
    document.addEventListener('pointerlockchange', this.onLock)
    this.applyOptions()
    this.loop = (t) => { this.raf = requestAnimationFrame(this.loop); this.tick(t) }
    this.raf = requestAnimationFrame(this.loop)
  }
  dispose() { cancelAnimationFrame(this.raf); score.stop(); document.removeEventListener('pointerlockchange', this.onLock); this.input.dispose(); this.view.dispose() }
  useSave(s) { this.save = s; this.applyOptions() }
  applyOptions() { const o = this.save.opt; Object.assign(settings, { master: o.master, sfx: o.sfx, music: o.music }); applyVolumes(); this.view.opts = o; this.view.fov = o.fov; if (this.quality !== o.quality) { this.quality = o.quality; this.view.setQuality(o.quality) } }

  // Slow flight around a map behind the menus.
  showcase(id) {
    if (this.mode === 'menu' && this.w?.map.id === id && this.demo) return
    this.mode = 'menu'; this.demo = true; this.input.enabled = false; this.input.unlock()
    this.w = new World({ map: mapById(id), heroes: [{ cls: this.save.cls }] }); this.view.load(this.w); this.view.view.ghost = this.view.view.select = this.view.view.routes = null
    score.level = 0
  }
  start(id, { endless = false, difficulty = this.save.opt.difficulty, seed = (Math.random() * 1e9) | 0 } = {}) {
    const s = this.save
    this.run = { id, endless, difficulty }
    this.w = new World({ map: mapById(id), seed, heroes: [{ cls: s.cls, items: s.equip }], difficulty, endless, owned: s.owned })
    this.demo = false; this.pick = this.moving = null; this.acc = 0; this.ended = false; this.toasts = []; this.marks = []; this.view.view.orbit = null
    this.view.load(this.w); this.preview()
    score.start(this.w.map.def.theme.music); score.level = 0
    this.toast(this.w.map.name, this.w.map.layout.name, 'big')
    this.play()
  }
  play() { resume(); this.mode = 'play'; this.input.reset(); this.input.enabled = true; this.last = performance.now(); this.input.lock(); this.on.mode?.('play') }
  // Free the mouse for a panel. The sim keeps running only when nothing can go wrong.
  panel(name) { this.mode = name; this.input.enabled = false; this.input.reset(); this.input.unlock(); this.on.mode?.(name) }
  pause() { if (this.mode === 'play') this.panel('pause') }
  toast(title, sub = '', kind = '') { this.toasts.push({ id: ++this.toastId, title, sub, kind, t: kind === 'big' ? 3.6 : 2.6 }); if (this.toasts.length > 3) this.toasts.shift() }
  cmd(c) { const ok = this.w.command(0, c); if (ok && ['place', 'move', 'sell', 'undo', 'redo', 'pack'].includes(c.type)) this.dirty = 0.35; return ok }
  preview() { const w = this.w; if (!w || w.phase !== 'build') { this.view.view.routes = null; return } const ids = new Set((w.waveDef(w.wave) ?? []).map((x) => x[2])); this.view.view.routes = w.routes().filter((r) => r.ok); this.view.view.climbs = w.map.climb.filter((c) => ids.has(c.spawn)).map((c) => c.pts) }

  tick(now) {
    const ms = now - this.last; this.last = now
    const dt = Math.min(0.1, ms / 1000)
    if (!this.w || document.hidden) return
    this.fpsMs += (ms - this.fpsMs) * 0.05
    if (this.mode === 'menu') { this.menuT += dt; this.orbit(); this.view.render(dt, 1); return }
    this.view.adapt(ms)
    this.input.poll()
    const w = this.w, h = w.heroes[0], live = this.mode === 'play' || ['loot', 'hero', 'map'].includes(this.mode) && w.phase !== 'combat'
    if (this.mode === 'play') this.controls(dt)
    else if (this.input.pad.pause && this.input.take('pause') && this.mode === 'pause') this.play()
    if (live) {
      this.acc += this.view.fx.hitstop > 0 ? 0 : dt
      this.view.fx.hitstop = Math.max(0, this.view.fx.hitstop - dt)
      let n = 0
      while (this.acc >= TICK && n++ < 5) {
        this.acc -= TICK
        for (const l of [w.heroes, w.enemies, w.projectiles, w.pickups]) for (const o of l) o.prev = o.pos.slice()
        w.step([this.mode === 'play' ? this.gather() : { ...IDLE, yaw: h.yaw, pitch: h.pitch }])
        this.drain()
      }
      if (n >= 5) this.acc = 0
    }
    if (this.mode === 'play' && w.phase === 'loot') this.panel('loot')
    if ((w.phase === 'won' || w.phase === 'lost') && !this.ended) { this.endT = (this.endT ?? 0) + dt; if (this.endT > (w.phase === 'won' ? 2.2 : 1.6)) { this.ended = true; this.endT = 0; this.finish() } }
    if (this.dirty > 0) { this.dirty -= dt; if (this.dirty <= 0) this.preview() }
    for (const t of this.toasts) t.t -= dt
    this.toasts = this.toasts.filter((t) => t.t > 0)
    this.cursor()
    this.view.render(live ? dt : 0, live ? Math.min(1, this.acc / TICK) : 1)
    setListener([h.pos[0], h.pos[1] + 1.5, h.pos[2]], dirOf(h.yaw, 0))
    this.tells(dt)
    this.on.frame?.(this)
    this.hudT -= dt
    if (this.hudT <= 0) { this.hudT = 0.08; this.on.hud?.(this.snapshot()) }
  }
  orbit() { const b = this.w.map.bounds, c = this.w.core.pos, a = this.menuT * 0.045 + 0.6, ind = this.w.map.def.theme.indoor, R = this.w.map.id === 'gate' ? 25 : ind ? 21 : 44, at = this.w.map.id === 'gate' ? [0, 2, -14] : [0, Math.max(3, c[1] * 0.5), 0]; const y = Math.min(b.max[1] - 2, at[1] + (ind ? 11 : 17)); this.view.view.orbit = { pos: [at[0] + Math.cos(a) * R, y, at[2] + Math.sin(a) * R * (this.w.map.id === 'gate' ? 0.9 : 1)], look: at, fov: 58 } }

  controls(dt) {
    const i = this.input, w = this.w, h = w.heroes[0], o = this.save.opt, [lx, ly] = i.takeLook(), s = 0.0021 * o.sens * (h.scoped ? 0.45 : 1), inv = o.invertY ? -1 : 1
    this.yaw = (this.yaw ?? h.yaw) - lx * s - i.padLook[0] * 3.4 * o.sens * dt; this.pitch = Math.max(-1.4, Math.min(1.4, (this.pitch ?? 0) - ly * s * inv - i.padLook[1] * 2.4 * o.sens * dt * inv))
    if (this.fresh !== w) { this.fresh = w; this.yaw = h.yaw; this.pitch = -0.08 }
    h.yaw = this.yaw; h.pitch = this.pitch
    if (i.take('pause')) { this.pick || this.moving ? this.cancel() : this.pause(); return }
    if (i.take('map')) { this.panel('map'); return }
    if (i.take('hero')) { this.panel('hero'); return }
    if (i.take('ready') && w.phase === 'build') { this.cancel(); if (!w.map.shifting) this.cmd({ type: 'ready' }) }
    if (i.take('undo')) this.cmd({ type: 'undo' })
    if (i.take('redo')) this.cmd({ type: 'redo' })
    const list = towersFor(h.cls, CLASSES)
    for (let k = 0; k < 6; k++) if (i.take('b' + (k + 1))) this.choose(list[k])
    if (i.take('build')) { if (this.pick || this.moving) this.cancel(); else this.choose(this.lastPick && list.includes(this.lastPick) ? this.lastPick : list[0]) }
    for (const [a, d] of [['bnext', 1], ['bprev', -1]]) if (i.take(a)) this.choose(list[((this.pick ? list.indexOf(this.pick) : d > 0 ? -1 : 0) + d + list.length) % list.length], true)
    const wh = i.takeWheel()
    if ((this.pick || this.moving) && (wh || i.take('turn'))) { this.turn += Math.sign(wh) || 1; play('ui') }
    const t = this.look
    if (i.take('sell') && !this.pick && t) this.cmd({ type: 'sell', id: t.id })
    if (i.take('move')) { const mine = w.towers.find((x) => x.carried === 0); if (this.moving) this.cancel(); else if (w.phase === 'build' && !this.pick && t && t.carried == null) { this.moving = t; this.turn = 0; play('ui') } else if (h.has('nomad') && mine) { this.moving = mine } else if (t && h.has('nomad')) this.cmd({ type: 'pack', id: t.id }) }
    if (this.pick || this.moving) { if (i.take('alt')) this.cancel(); else if (i.take('fire')) this.put() }
  }
  choose(id, stay) { if (this.pick === id && !stay) { this.cancel(); return } this.moving = null; this.pick = id; this.lastPick = id; this.turn = 0; play('ui') }
  cancel() { this.pick = this.moving = null; this.view.view.ghost = null }
  put() {
    const g = this.view.view.ghost, w = this.w
    if (!g) return
    if (!g.ok) { w.emit('deny', { why: g.why, pos: w.heroes[0].pos }); return }
    const c = { pos: g.pos, n: g.n, yaw: g.yaw, keep: g.keep, solid: g.solid }
    if (this.moving) { if (this.cmd({ type: 'move', id: this.moving.id, ...c })) this.cancel() } else if (this.cmd({ type: 'place', tower: this.pick, ...c }) && (w.phase === 'combat' || w.scrap < TOWERS[this.pick].cost)) this.cancel()
  }
  gather() {
    const i = this.input, f = (a) => (i.held(a) ? 1 : 0), b = !!(this.pick || this.moving)
    const c = { mx: f('right') - f('left') + i.padMove[0], mz: f('forward') - f('back') - i.padMove[1], yaw: this.yaw, pitch: this.pitch, jumpP: i.take('jump'), jumpH: i.held('jump'), dashP: i.take('dash'), slamP: i.take('slam'), grappleP: i.take('grapple'), fireP: i.take('fire'), fireH: !b && i.held('fire'), altP: i.take('alt'), altH: !b && i.held('alt'), qP: i.take('q'), rP: i.take('r'), useP: i.take('use'), useH: i.held('use'), building: b }
    return c
  }
  // What the crosshair is on: a spot for the ghost, or a tower to inspect.
  cursor() {
    const w = this.w, h = w.heroes[0], v = this.view.view, building = !!(this.pick || this.moving)
    if (this.moving && !w.towers.includes(this.moving)) this.moving = null
    v.mode = building ? 'build' : ''; this.look = null
    const cam = cameraPose(w, h, v.mode), o = cam.pos, d = cam.dir, hit = w.coll.raycast(o, d, 60, (s) => !s.tower)
    if (this.mode !== 'play' || h.dead) { v.ghost = v.select = null; return }
    if (building) {
      const type = this.moving?.type ?? this.pick
      if (!hit) { v.ghost = null; return }
      const n = hit.normal, ax = n.findIndex((x) => Math.abs(x) > 0.7), pos = [0, 1, 2].map((a) => { const p = o[a] + d[a] * hit.t; return a === ax ? p : Math.round(p * 2) / 2 })
      const face = Math.round(h.yaw / HALF) * HALF, yaw = (surfaceOf(n) === 'wall' ? 0 : face) + this.turn * HALF, keep = this.input.held('keep')
      const chk = checkPlace(w, h, type, pos, n, yaw, { solid: hit.solid, keep, ignore: this.moving?.id ?? null })
      const base = chk.fuse && (chk.fuse.r.base === type ? null : chk.fuse.t)
      v.ghost = { tower: v.ghost?.tower, type, pos, n, yaw, at: base ? base.pos : pos, dn: base ? base.n : n, dyaw: base ? base.yaw : yaw, ok: chk.ok, why: chk.why, fuse: chk.fuse, show: chk.ok && chk.fuse ? chk.fuse.r.to : null, solid: hit.solid, keep }
      v.select = this.moving
      return
    }
    v.ghost = null
    let best = hit ? hit.t + 1.2 : 60
    for (const t of w.towers) { if (t.carried != null) continue; const b = towerBox(t, 0.25), k = rayBox(o, d, best, b.min, b.max); if (k >= 0 && k < best && dist(t.pos, h.pos) < 26) { best = k; this.look = t } }
    v.select = this.look; v.selectBad = this.look && this.look.disabled > 0
    if (this.frame++ % 4 === 0) v.grapple = grappleTarget(w, h)
  }

  drain() {
    const w = this.w, ev = w.events
    for (const e of ev) {
      if (e.type_ === 'kill') { const E = ENEMIES[e.type]; e.big = E?.big || E?.boss }
      this.view.fx.on(e)
      play(e.type_, NOPOS.has(e.type_) ? null : e.pos ?? e.a ?? null, e)
      ON[e.type_]?.(this, e)
    }
    ev.length = 0
  }
  tells(dt) {
    const w = this.w
    this.tellT = (this.tellT ?? 0) - dt
    if (this.tellT <= 0 && this.mode === 'play') { this.tellT = 0.42; const h = w.heroes[0], s = w.enemies.filter((e) => e.type === 'sapper').sort((a, b) => dist(a.pos, h.pos) - dist(b.pos, h.pos))[0]; if (s) play('sapTick', s.pos) }
    if (w.phase === 'combat') score.level = w.enemies.some((e) => e.def.boss) || w.core.hp < w.core.maxHp * 0.35 ? 2 : 1; else score.level = 0
  }
  finish() {
    const w = this.w, s = this.save, won = w.phase === 'won'
    if (won) { const rank = Object.keys(DIFFS), old = s.cleared[this.run.id]; if (!old || rank.indexOf(this.run.difficulty) > rank.indexOf(old)) s.cleared[this.run.id] = this.run.difficulty }
    if (this.run.endless) s.best[this.run.id] = Math.max(s.best[this.run.id] ?? 0, w.wave)
    this.store(); score.level = 0; this.panel('end')
  }
  store() { this.on.save?.(this.save) }
  loot(i) { const id = this.w.offer?.[i]; if (!this.w.command(0, { type: 'loot', i })) return; const s = this.save; if (!s.owned.includes(id)) s.owned.push(id); s.equip = [...this.w.heroes[0].items]; this.store(); this.drain(); if (this.w.phase === 'won') { this.mode = 'wait'; this.on.mode?.('wait') } else this.play() }
  swap(cls) { if (this.w.command(0, { type: 'swap', cls })) { this.save.cls = cls; this.cancel(); this.store() } this.drain(); this.on.hud?.(this.snapshot()) }
  equip(items) { if (this.w.command(0, { type: 'equip', items })) { this.save.equip = items; this.store() } this.on.hud?.(this.snapshot()) }

  snapshot() {
    const w = this.w, h = w.heroes[0], g = this.view.view.ghost, t = this.look, boss = w.enemies.find((e) => e.def.boss), lever = w.map.hazards.find((z) => z.lever && z.state === 'ready' && dist(h.pos, z.lever) < 2.6)
    const list = towersFor(h.cls, CLASSES), near = !t && w.towers.find((x) => (x.hp < x.maxHp || x.disabled > 0) && x.carried == null && dist(x.pos, h.pos) < 4)
    const info = (x) => x && { id: x.id, name: x.def.name, act: x.def.act, tip: x.def.tip, hp: x.hp / x.maxHp, off: x.disabled, over: x.over, building: x.building, type: x.type, stats: towerStats(x.type, { rate: x.over > 0 ? 2 : 1, lit: x.flame > 0 }), back: Math.round(x.spent * (w.phase === 'build' ? 1 : 0.5 * x.hp / x.maxHp)), hybrid: !!x.def.hybrid, near: dist(x.pos, h.pos) < 5.5 }
    return {
      mode: this.mode, phase: w.phase, wave: w.wave + 1, waves: w.endless ? null : w.map.waves.length, left: w.queue.length + w.enemies.length, total: w.waveTotal, scrap: Math.floor(w.scrap), du: w.du, duMax: w.duMax, shifting: w.map.shifting > 0, layout: w.map.layout.name, layoutDesc: w.map.layout.desc,
      core: w.core.hp / w.core.maxHp, coreHit: w.core.hitT > 0, hero: { cls: h.cls, hp: h.hp, max: h.maxHp, dead: h.dead, respawn: h.respawn, cdQ: h.cdQ, cdR: h.cdR, cdB: h.cdB, cdA: h.cdA, dashes: h.dashes, items: h.items, perch: !!h.perch, latch: !!h.latch, swapCd: h.swapCd, repair: h.repair && !(w.towers.find((x) => x.id === h.repair.id)?.building > 0) ? h.repair.t : null },
      towers: list.map((id) => ({ id, name: TOWERS[id].name, cost: TOWERS[id].cost, can: w.scrap >= TOWERS[id].cost && w.du + TOWERS[id].du <= w.duMax + 2 })), pick: this.pick, moving: this.moving?.type ?? null,
      sel: (this.pick || this.moving) && { name: TOWERS[this.moving?.type ?? this.pick].name, stats: towerStats(this.moving?.type ?? this.pick), surf: TOWERS[this.moving?.type ?? this.pick].surf },
      ghost: g && { ok: g.ok, why: g.why, name: TOWERS[g.type].name, tip: TOWERS[g.type].tip, act: TOWERS[g.type].act, stats: towerStats(g.type), fuse: g.fuse ? { stats: towerStats(g.fuse.r.to), name: TOWERS[g.fuse.r.to].name, act: TOWERS[g.fuse.r.to].act, tip: TOWERS[g.fuse.r.to].tip } : null, keep: g.keep },
      look: info(t), near: info(near), lever: lever && { name: lever.name, tip: lever.tip }, boss: boss && { name: boss.def.name, hp: boss.hp / boss.maxHp, ward: false, parts: boss.weak.filter((x) => !x.dead).length, partMax: boss.weak.length, tip: boss.def.tip },
      hazards: w.map.hazards.map((z) => ({ id: z.id, name: z.name, tip: z.tip, state: z.state, cool: z.state === 'cooling' ? z.t : 0 })), next: w.phase === 'build' ? summary(w) : null, offer: w.offer, toasts: this.toasts, stats: w.stats, owned: [...w.owned], gained: w.gained, undo: w.undo.length, redo: w.redo.length, difficulty: w.difficulty, endless: w.endless, map: w.map.name, mapId: w.map.id, core7: dist(h.pos, w.core.pos) < 7, pad: this.input.usingPad, waveIndex: w.wave,
    }
  }
}
const NOPOS = new Set(['waveStart', 'waveEnd', 'loot', 'looted', 'won', 'lost', 'shift', 'settled', 'undo', 'heroHurt', 'heroDown', 'heroUp', 'deny', 'swap', 'place', 'fuse', 'slam', 'jump', 'djump', 'dash', 'glide', 'land', 'bow', 'ember', 'shard', 'throw', 'grapple', 'perch', 'scrap', 'repairPerfect', 'repairMiss', 'coreHit', 'swing'])
const ON = {
  heroHurt(g, e) { if (e.hero) return; g.view.post.view.hurt = Math.min(1, g.view.post.view.hurt + 0.35 + e.amt * 0.012); g.hurtFrom = e.pos ?? null; g.hurtAt = performance.now() },
  hit(g, e) { if (e.hero && !e.dot) g.hitMark = { t: performance.now(), k: e.weak ? 'weak' : e.blocked ? 'block' : '' } },
  kill(g, e) { if (e.src === 'hero') g.hitMark = { t: performance.now(), k: 'kill' } },
  waveStart(g, e) { g.cancel(); g.view.view.routes = null; g.toast(e.boss ? ENEMIES[e.boss].name : `Wave ${e.n}`, e.boss ? ENEMIES[e.boss].tip : '', e.boss ? 'boss' : 'big') },
  waveEnd(g, e) { g.toast('Wave cleared', `+${e.bonus} scrap`, 'good') },
  build(g) { g.preview() }, settled(g) { g.preview() }, undo(g) { g.look = null; g.moving = null },
  shift(g, e) { g.view.view.routes = null; g.toast(e.name, e.desc, 'shift') },
  freed(g, e) { g.toast(e.n > 1 ? `${e.n} towers returned` : 'Tower returned', `Its bridge pulled in. +${e.scrap} scrap`, 'good') },
  fuse(g, e) { g.toast(TOWERS[e.type].name, TOWERS[e.type].act, 'fuse') },
  looted(g, e) { g.toast(ITEMS[e.id].name, ITEMS[e.id].text, 'good') },
  heroDown(g) { g.cancel(); g.toast('You are down', 'Back at the hall in a few seconds', 'bad') },
  partBreak(g, e) { if (e.left) g.toast(`${e.left} left`, '', 'good') },
  crash(g) { g.view.post.view.flash = 0.25 }, nova(g) { g.view.post.view.flash = 0.18 },
  lost(g) { g.toast('The core is gone', '', 'boss') }, won(g) { g.toast(`${g.w.map.name} holds`, '', 'big') },
}
export function summary(w, i = w.wave) { const m = {}; for (const [type, n, spawn] of w.waveDef(i) ?? []) { (m[type] ??= { type, n: 0, from: new Set(), boss: BOSSES.includes(type) }).n += n; m[type].from.add(spawn) } return Object.values(m).map((x) => ({ ...x, from: [...x.from] })) }
export { CLASS_IDS }
