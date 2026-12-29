import { ITEMS, ITEM_IDS } from '../content/items.js'
import { COMMANDS, usedDU } from './build.js'
import { tickMines } from './classes.js'
import { CollisionWorld } from './collision.js'
import { center } from './combat.js'
import { spawnEnemy, tickEnemies } from './enemies.js'
import { Hero, stepHero } from './hero.js'
import { MapRuntime } from './mapRuntime.js'
import { Nav } from './nav.js'
import { shoot, tickProjectiles } from './projectiles.js'
import { Surfaces } from './surfaces.js'
import { tickTowers, towerBox } from './towers.js'
import { Rng, add, dist, norm, sub } from './vec.js'
import { endlessWave } from './waves.js'
import { addZone, tickZones } from './zones.js'

export const TICK = 1 / 60
export const DIFFS = { easy: { name: 'Squire', hp: 0.72, dmg: 0.65, scrap: 1.15 }, normal: { name: 'Keeper', hp: 1, dmg: 1, scrap: 1 }, hard: { name: 'Hollow', hp: 1.35, dmg: 1.35, scrap: 0.95 } }
const CROWD = 0.07, BOSSES = new Set(['battery', 'crab', 'colossus'])
export const IDLE = { mx: 0, mz: 0, yaw: 0, pitch: 0 }

// The whole game state. No rendering, no clock, no browser: same seed + same inputs = same result.
// Inputs are one plain object per hero, so more players can be added without touching the rules.
export class World {
  constructor({ map, seed = 1, heroes = [{ cls: 'ranger' }], difficulty = 'normal', endless = false, owned = [] }) {
    this.time = 0; this.tickN = 0; this.ids = 1
    this.rng = new Rng(seed); this.seed = seed
    this.diff = DIFFS[difficulty]; this.difficulty = difficulty; this.endless = endless
    this.events = []
    this.enemies = []; this.towers = []; this.projectiles = []; this.pickups = []; this.zones = []; this.mines = []; this.delays = []; this.fences = []
    this.undo = []; this.redo = []; this.sapClaims = {}; this.seen = new Set()
    this.stats = { kills: 0, scrap: 0, built: 0, merges: 0, lost: 0, deaths: 0, slams: 0, weak: 0, pits: 0, wallHits: 0, hazards: 0, perfect: 0, parts: 0, latches: 0, reactions: {}, syn: {} }
    this.phase = 'build'; this.wave = 0; this.queue = []; this.offer = null; this.gained = []; this.owned = new Set(owned)
    this.coll = new CollisionWorld(6)
    this.map = new MapRuntime(this, map)
    this.core = { pos: [...map.core], hp: 1000, maxHp: 1000, hitT: 0 }
    this.nav = new Nav(this.coll, map.bounds)
    this.surfaces = new Surfaces(this)
    this.scrap = Math.round(map.scrap * this.diff.scrap)
    this.heroes = heroes.map((h, i) => { const o = new Hero(i, h.cls, h.items ?? []); o.pos = add(map.heroSpawn, [i * 1.5, 0, 0]); o.safe = [...o.pos]; o.yaw = o.face = map.heroYaw ?? 0; return o })
    this.map.apply(this.map.layoutFor(0), true)
  }
  nextId() { return this.ids++ }
  emit(type, data = {}) { data.type_ = type; this.events.push(data) }
  after(t, fn) { this.delays.push({ t: this.time + t, fn }) }
  has(id) { return this.heroes.some((h) => h.items.includes(id)) }
  shoot(p) { return shoot(this, p) }
  addZone(z) { return addZone(this, z) }
  triggerHazard(id) { return this.map.trigger(id) }
  enemiesNear(p, r) { const out = []; for (const e of this.enemies) if (!e.dead && dist(center(e), p) < r + e.r) out.push(e); return out }
  dropScrap(p, val) { const a = this.rng.range(0, 6.28), s = this.rng.range(1, 3.5); this.pickups.push({ id: this.nextId(), pos: [...p], vel: [Math.cos(a) * s, this.rng.range(3, 6), Math.sin(a) * s], val: val * this.diff.scrap, life: 16, rest: false }) }

  // --- routes ---
  passable = (n) => n.y > this.map.water - 1.3
  reflood() {
    const c = this.core.pos, src = []
    for (let i = -2; i <= 2; i++) for (let k = -2; k <= 2; k++) { const n = this.nav.near(c[0] + i, c[1] + 0.3, c[2] + k, 1.5, 1.5); if (n) src.push(n) }
    const X = this.nav.extra
    X.fill(0)
    for (const c of this.map.def.costs ?? []) for (const n of this.nav.nodes) if (n && n.x > c.min[0] && n.x < c.max[0] && n.z > c.min[2] && n.z < c.max[2] && n.y > c.min[1] - 0.5 && n.y < c.max[1] + 0.5) X[n.id] = c.cost
    for (const t of this.towers) {
      if (!t.solid || t.carried != null) continue
      const b = towerBox(t, 0.4), cost = 3 + t.def.threat * (t.hp / t.maxHp)
      for (let x = Math.floor(b.min[0]) + 0.5; x <= b.max[0]; x++) for (let z = Math.floor(b.min[2]) + 0.5; z <= b.max[2]; z++) { const n = this.nav.near(x, t.pos[1] + 0.2, z, 0.8, 0.8); if (n) X[n.id] = Math.max(X[n.id], cost) }
    }
    this.distCore = this.nav.flood(src, this.passable)
    this.navCostDirty = false; this.navT = 0
    this.routesDirty = true
  }
  floodTowers() {
    this.sapClaims = {}
    const src = []
    for (const t of this.towers) if (t.disabled <= 0 && t.building <= 0 && t.carried == null) { const p = add(t.pos, t.n, 1), n = this.nav.find(p[0], p[1], p[2], 14, 3); if (n) src.push(n) }
    this.distTower = src.length ? this.nav.flood(src, this.passable) : null
    this.sapT = 0; this.distTowerDirty = false
  }
  // Walking routes for the coming wave, for the preview line and the tests.
  routes(waveIdx = this.wave) {
    const out = [], ids = new Set((this.waveDef(waveIdx) ?? []).filter((x) => !['flyer', 'crab', 'colossus'].includes(x[0])).map((x) => x[2]))
    for (const s of this.map.spawns) { if (!ids.has(s.id)) continue; const n = this.nav.find(...s.pos, 2, 2); if (n) out.push({ id: s.id, ok: this.distCore[n.id] < Infinity, pts: this.nav.path(this.distCore, n) }) }
    return out
  }

  // --- waves ---
  get waveCount() { return this.endless ? Infinity : this.map.waves.length }
  // Later waves bring more of everything but bosses, in the same time, to match how many towers fit on a map.
  waveDef(i) {
    const k = 1 + CROWD * i, rows = this.endless ? endlessWave(this, i) : this.map.waves[i]
    return rows?.map(([type, n, spawn, start = 0, gap = 1]) => (BOSSES.has(type) ? [type, n, spawn, start, gap] : [type, Math.round(n * k), spawn, start, gap * n / Math.round(n * k)]))
  }
  hpScale(i) { return this.diff.hp * (1 + 0.12 * i + (this.endless ? 0.012 * i * i : 0)) }
  startWave() {
    const def = this.waveDef(this.wave)
    this.queue = []
    for (const [type, count, spawn, start = 0, gap = 1] of def) for (let i = 0; i < count; i++) this.queue.push({ t: start + i * gap, type, spawn })
    this.queue.sort((a, b) => a.t - b.t)
    this.waveT = 0; this.phase = 'combat'; this.undo.length = 0; this.redo.length = 0; this.waveTotal = this.queue.length
    this.reflood()
    this.emit('waveStart', { n: this.wave + 1, boss: def.find((x) => ['battery', 'crab', 'colossus'].includes(x[0]))?.[0] ?? null })
  }
  endWave() {
    this.wave++
    const bonus = Math.round((80 + 14 * this.wave) * this.diff.scrap)
    this.scrap += bonus
    for (const t of this.towers) { t.disabled = 0; t.hp = Math.min(t.maxHp, t.hp + t.maxHp * 0.25) }
    this.core.hp = Math.min(this.core.maxHp, this.core.hp + 60)
    this.sapClaims = {}
    this.map.restoreHazards()
    this.emit('waveEnd', { n: this.wave, bonus })
    this.last = !this.endless && this.wave >= this.map.waves.length
    if (this.last || (this.endless ? this.wave % 3 === 0 : this.map.def.loot.includes(this.wave))) this.makeOffer()
    if (!this.offer) this.nextBuild()
  }
  makeOffer() {
    const pool = ITEM_IDS.filter((i) => !this.owned.has(i))
    if (!pool.length) return
    const mine = pool.filter((i) => !ITEMS[i].for || this.heroes.some((h) => h.cls === ITEMS[i].for)), out = []
    const take = (list) => { const c = list.filter((x) => !out.includes(x)); if (c.length) out.push(this.rng.pick(c)) }
    take(mine.filter((i) => ITEMS[i].slot === 'tower')); take(mine.filter((i) => ITEMS[i].slot === 'hero')); take(mine); take(pool); take(pool)
    this.offer = out.slice(0, 3)
    this.phase = 'loot'
    this.emit('loot', { offer: this.offer })
  }
  pickLoot(i) {
    if (this.phase !== 'loot' || !this.offer?.[i]) return false
    const id = this.offer[i], h = this.heroes[0]
    this.owned.add(id); this.gained.push(id); this.offer = null
    if (h.items.length < 4) h.items = [...h.items, id]
    this.emit('looted', { id })
    this.nextBuild()
    return true
  }
  nextBuild() {
    if (this.last) { this.phase = 'won'; this.emit('won', {}); return }
    this.phase = 'build'
    this.map.apply(this.map.layoutFor(this.wave))
    this.navCostDirty = true
    this.emit('build', { n: this.wave + 1 })
  }
  lose() { if (this.phase === 'lost') return; this.phase = 'lost'; this.emit('lost', { wave: this.wave + 1 }) }

  // The defense limit grows every wave, so scrap keeps its worth to the end.
  get duMax() { return this.map.du + Math.min(80, (this.map.def.duGrow ?? 4) * this.wave) }
  command(i, c) { const h = this.heroes[i]; if (this.map.shifting && ['place', 'move', 'undo', 'redo', 'sell', 'pack', 'ready'].includes(c.type)) { this.emit('deny', { why: 'The map is shifting', pos: h.pos }); return false } return COMMANDS[c.type]?.(this, h, c) ?? false }

  step(inputs = []) {
    const dt = TICK
    this.time += dt; this.tickN++
    if (this.phase === 'won' || this.phase === 'lost') return
    this.map.tick(dt)
    this.heroes.forEach((h, i) => stepHero(this, h, inputs[i] ?? { ...IDLE, yaw: h.yaw, pitch: h.pitch }, dt))
    for (let i = 0; i < this.delays.length; i++) { const d = this.delays[i]; if (d.t <= this.time) { this.delays.splice(i--, 1); d.fn() } }
    this.navT = (this.navT ?? 0) + dt
    if (this.navCostDirty && this.navT > 0.3) this.reflood()
    if (this.phase === 'combat') {
      this.waveT += dt
      while (this.queue.length && this.queue[0].t <= this.waveT && this.enemies.length < 90) { const q = this.queue.shift(); spawnEnemy(this, q.type, q.spawn, { hpK: this.hpScale(this.wave) }) }
      if (this.enemies.some((e) => e.def.saps)) { this.sapT = (this.sapT ?? 9) + dt; if (this.sapT > 1 || this.distTowerDirty) this.floodTowers() }
      tickEnemies(this, dt)
    }
    if (this.phase !== 'lost') {
      tickTowers(this, dt)
      tickProjectiles(this, dt)
      tickZones(this, dt)
      tickMines(this, dt)
      this.surfaces.tick(dt)
      this.enemies = this.enemies.filter((e) => !e.dead)
      this.tickPickups(dt)
      if (this.core.hitT > 0) this.core.hitT -= dt
      if (this.phase === 'combat' && !this.queue.length && !this.enemies.length) this.endWave()
    }
  }
  tickPickups(dt) {
    for (const p of this.pickups) {
      if (this.phase === 'combat') p.life -= dt
      const h = this.heroes.reduce((b, x) => (!x.dead && (!b || dist(x.pos, p.pos) < dist(b.pos, p.pos)) ? x : b), null)
      const d = h ? dist(add(h.pos, [0, 0.9, 0]), p.pos) : 99
      if (d < 0.9) { p.life = 0; this.scrap += p.val; this.stats.scrap += p.val; this.emit('scrap', { pos: p.pos, val: p.val }); continue }
      if (d < 5 || (this.phase !== 'combat' && d < 16)) { const n = norm(sub(add(h.pos, [0, 0.9, 0]), p.pos)), s = 9 + (5 - Math.min(5, d)) * 3; p.vel = n.map((v) => v * s); p.rest = false; p.pos = add(p.pos, p.vel, dt); continue }
      if (p.rest) continue
      p.vel[1] -= 20 * dt
      const L = Math.hypot(...p.vel) * dt, n = norm(p.vel), hit = this.coll.raycast(p.pos, n, L + 0.15, (s) => !s.tower)
      if (hit) { if (hit.normal[1] > 0.5) { p.pos = add(p.pos, n, Math.max(0, hit.t - 0.15)); p.rest = true } else { p.vel = [hit.normal[0] * 1.5, p.vel[1], hit.normal[2] * 1.5] } } else p.pos = add(p.pos, p.vel, dt)
      if (p.pos[1] < this.map.killY) p.life = 0
    }
    this.pickups = this.pickups.filter((p) => p.life > 0)
  }
  get du() { return usedDU(this) }
  // Short fingerprint of everything that matters, for determinism tests (and desync checks later).
  hash() {
    let h = 2166136261
    const f = (v) => { h = Math.imul(h ^ (Math.round(v * 1000) | 0), 16777619) >>> 0 }
    f(this.scrap); f(this.core.hp); f(this.wave); f(this.rng.s % 1e6)
    for (const x of this.heroes) { x.pos.forEach(f); x.vel.forEach(f); f(x.hp) }
    for (const e of this.enemies) { f(e.id); e.pos.forEach(f); f(e.hp) }
    for (const t of this.towers) { f(t.id); t.pos.forEach(f); f(t.hp); f(t.cd) }
    for (const p of this.projectiles) p.pos.forEach(f)
    return h
  }
}
