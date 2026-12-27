import { bodyMid } from './anatomy.js'
import { stepDrops } from './drops.js'
import { Director } from './director.js'
import { makeEnemy, separate, stepEnemy } from './enemies/common.js'
import { LevelRun } from './level.js'
import { Player, hookTarget, hurt, stepPlayer } from './player.js'
import { stepShots } from './projectiles.js'
import { Rng } from './vec.js'
import { START_AMMO, stepWeapons } from './weapons.js'

export const DT = 1 / 120
// dmg: damage you take. turns: how many may attack at once. behind: chance that one behind you may start.
export const DIFFS = {
  easy: { name: 'Easy', dmg: 0.55, hp: 0.85, turns: 2, gap: 0.5, behind: 0.02, pace: 0.8, drops: 1.4, mercy: true },
  normal: { name: 'Normal', dmg: 1.05, hp: 1, turns: 4, gap: 0.22, behind: 0.06, pace: 1.05, drops: 1, mercy: true },
  hard: { name: 'Hard', dmg: 1.45, hp: 1.1, turns: 6, gap: 0.13, behind: 0.14, pace: 1.2, drops: 0.9, mercy: false },
  brutal: { name: 'Brutal', dmg: 1.75, hp: 1.15, turns: 8, gap: 0.05, behind: 0.4, pace: 1.35, drops: 0.8, mercy: false },
}
export const IDLE = { mx: 0, mz: 0, yaw: 0, pitch: 0 }

export class World {
  constructor({ level, seed = 1, difficulty = 'normal', gear = null }) {
    this.def = level; this.diff = DIFFS[difficulty]; this.difficulty = difficulty; this.rng = new Rng(seed); this.id = 1; this.time = 0; this.tick = 0; this.phase = 'play'; this.events = []; this.enemies = []; this.shots = []; this.drops = []; this.kegs = []; this.noiseT = -9; this.lastKill = -9; this.boss = null; this.fields = new Map(); this.edt = DT * 2
    this.stats = { kills: 0, secrets: 0, deaths: 0, taken: 0, dealt: 0, severed: 0, execs: 0, infight: 0 }
    this.player = new Player(gear ?? {})
    this.level = new LevelRun(this, level); this.coll = this.level.coll; this.nav = this.level.nav; this.director = new Director(this)
    const p = this.player
    p.pos = [...level.spawn.pos]; p.prev = [...p.pos]; p.safe = [...p.pos]; p.yaw = level.spawn.yaw
    this.level.populate(); this.total = this.enemies.length
    this.checkpoint(p.pos, p.yaw, true)
  }
  emit(type, data) { this.events.push({ type_: type, time: this.time, ...data }) }
  hurt(n, o) { return hurt(this, n, o) }
  shoot(o) { if (o.owner !== 'player') this.emit('foeShot', { pos: [...o.pos], kind: o.kind }); this.shots.push({ id: this.id++, t: 0, prev: [...o.pos], bounce: 0, ...o }) }
  wake(e) { if (e.awake) return; e.awake = true; this.emit('wake', { e, pos: bodyMid(e) }); for (const o of this.enemies) if (!o.awake && !o.dead && Math.hypot(o.pos[0] - e.pos[0], o.pos[1] - e.pos[1], o.pos[2] - e.pos[2]) < 13 && this.coll.lineClear(bodyMid(e), bodyMid(o))) this.wake(o) }
  add(type, pos, o) { const e = makeEnemy(this, type, pos, o); this.enemies.push(e); return e }
  // Walking distances to a target, shared by everyone who is after it.
  field(t) {
    const f = this.fields.get(t)
    if (f && this.time - f.t < (t === this.player ? 0.22 : 0.5)) return f.D
    const n = this.nav.find(...t.pos, 14, 3)
    if (!n) return f?.D ?? null
    if (f && f.n === n && this.time - f.t < 1) return f.D
    const D = this.nav.flood([n], { max: t === this.player ? 95 : 40, closed: this.level.closed, into: f?.D })
    this.fields.set(t, { D, n, t: this.time })
    return D
  }
  checkpoint(pos, yaw, quiet) { const p = this.player; this.saved = { pos: [...pos], yaw, hp: p.hp, armor: p.armor }; if (!quiet) this.emit('checkpoint', {}) }
  respawn() {
    const p = this.player, s = this.saved
    this.level.reset()
    Object.assign(p, { dead: false, pos: [...s.pos], prev: [...s.pos], safe: [...s.pos], vel: [0, 0, 0], yaw: s.yaw, pitch: 0, hp: Math.max(s.hp, Math.min(p.maxHp, 80)), armor: Math.max(s.armor, 25), hook: null, dashT: 0, iframes: 1.2, hurtT: 9 })
    // Never start a retry with empty barrels.
    for (const i of p.owned) if (i > 1 && i < 6) p.ammo[i] = Math.max(p.ammo[i], START_AMMO[i])
    this.shots = []; this.drops = []; this.phase = 'play'; this.director.turns.clear()
    for (const e of this.enemies) { e.act = null; e.target = p; if (!e.arena) { e.pos = [...e.home]; e.prev = [...e.home]; e.vel = [0, 0, 0]; e.awake = false; e.hp = Math.max(e.hp, e.max * 0.5); e.stagger = 0 } }
    this.emit('respawn', {})
  }
  win() { if (this.phase !== 'play') return; this.phase = 'won'; this.emit('won', {}) }
  gear() { const p = this.player; return { owned: [...p.owned], relics: [...p.relics], maxHp: p.maxHp, maxArmor: p.maxArmor, hp: Math.max(p.hp, 75), armor: p.armor, ammo: p.ammo.map((a, i) => (i > 1 && p.owned.includes(i) ? Math.max(a, START_AMMO[i]) : a)), cur: p.cur, last: p.last } }
  aim() { return hookTarget(this, this.player) }

  step(cmd) {
    this.time += DT; this.tick++
    const p = this.player
    if (this.phase === 'dead') this.deadT += DT
    if (this.phase === 'play') {
      if (cmd.altP && p.cur === 2) cmd = { ...cmd, hookP: true }
      stepPlayer(this, p, cmd, DT); stepWeapons(this, p, cmd, DT)
      if (cmd.fire || cmd.alt) this.noiseT = this.time
    } else if (this.phase === 'dead') { p.prev = [...p.pos]; p.vel[1] -= 30 * DT; p.vel[0] *= 0.97; p.vel[2] *= 0.97; const r = this.coll.move(p, p.vel[0] * DT, p.vel[1] * DT, p.vel[2] * DT); if (r.landed) p.vel[1] = 0 }
    if (this.tick % 2 === 0) {
      this.director.step(this.edt)
      for (const e of [...this.enemies]) if (!e.dead) stepEnemy(this, e, this.edt)
      separate(this)
      if (this.enemies.some((e) => e.dead)) { for (const e of this.enemies) if (e.dead) this.fields.delete(e); this.enemies = this.enemies.filter((e) => !e.dead) }
    }
    stepShots(this, DT); stepDrops(this, DT); this.level.step(DT)
  }
}
