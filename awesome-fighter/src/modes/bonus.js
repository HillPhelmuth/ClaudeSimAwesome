// Thirty seconds, eight things to break. Each one is a real opponent as far as the fight is concerned, so every combo works on it.
import { Training } from './training.js'
import { F, FB, ST, SUB } from '../sim/state.js'
import { load, save } from '../ui/store.js'

export const PROPS = [['crate', 'Crate', 90], ['barrel', 'Barrel', 110], ['vase', 'Somebody\'s vase', 60], ['speaker', 'Loud speaker', 150], ['safe', 'Safe', 220], ['statue', 'Statue of the mayor', 180], ['vending', 'Vending machine', 240], ['bell', 'The good bell', 300]]
export const TIME = 1800
export class Bonus extends Training {
  constructor(game, cfg) { super(game, { ...cfg, dummy: { pose: 'stand', guard: 'none', after: 'none', life: false, meter: 'normal', tech: false }, meter: [100, 0] }); this.train = false; this.bonus = true; this.n = -1; this.left = TIME; this.broken = 0; this.points = 0; this.over = 0; this.go = 60; this.gap = 0; this.size = FB(1) - FB(0); this.clean = this.w.s.slice(FB(1), FB(1) + this.size); this.bring() }
  tell() {} // no training panel here
  ready() { const h = this.g.hud; h.S[1].face.style.visibility = 'hidden'; this.dressed = true; this.dress(); h.shout('Break it all!', 'round', 1100); this.g.sound.say('bonus') }
  dress() { const p = PROPS[this.n], h = this.g.hud; if (!this.dressed) return; h.S[1].name.textContent = p ? p[1] : ''; h.S[1].tag.textContent = `${this.broken} of ${PROPS.length} broken`; const a = this.g.view.actors[1]; if (a) a.prop = this.prop }
  // the next thing drops in on whichever side has more room
  bring() {
    this.n++; const p = PROPS[this.n]; if (!p) return; const s = this.w.s, a = FB(0), b = FB(1), me = s[a + F.x] / SUB, side = this.n === 0 ? 1 : me > 0 ? -1 : 1, x = Math.max(-560, Math.min(560, me + side * (this.n ? 250 : 200))); s.set(this.clean, b); s[b + F.x] = Math.round(x) * SUB; s[b + F.face] = -side; s[b + F.inv] = 16; this.max = this.hp = p[2]; this.full(); this.prop = { kind: p[0], k: 1, y: 460, v: 0, hide: false, cracks: 0 }; this.dress()
  }
  full() { this.was = Math.max(1, Math.round((this.w.c[1].stats.hp * this.hp) / this.max)); this.w.s[FB(1) + F.hp] = this.was }
  inputs() { return [this.over || this.go > 0 ? 0 : this.me(), 0] }
  smash() { const g = this.g, x = this.w.s[FB(1) + F.x] / SUB, y = this.w.s[FB(1) + F.y] / SUB + 70, V = g.view; this.broken++; this.points += 500 + this.n * 250; this.gap = 22; this.prop.hide = true; V.shatter?.(x, y, this.prop.kind); const s = this.w.s, b = FB(1); s.set(this.clean, b); s[b + F.x] = Math.round(x) * SUB; s[b + F.inv] = 60; if (this.broken === PROPS.length) { this.points += Math.floor(this.left / 60) * 200 + 3000; this.stop('Perfect!', 'perfect') } else this.dress() }
  stop(text, line) { this.over = 1; this.g.hud.shout(text, 'ko', 1700, `${this.broken} of ${PROPS.length}`); this.g.sound.say(line) }
  after() {
    const s = this.w.s, b = FB(1), st = s[b + F.st], P = this.prop; if (this.go > 0) { this.go--; if (this.go === 0) { this.g.hud.shout('Go!', 'fight', 600); this.g.sound.bell() } } else if (!this.over && --this.left <= 0) this.stop('Time', 'time')
    this.w.clock = Math.ceil(this.left / 60); if (this.over && ++this.over === 120) { const best = load('bonus', 0); this.record = this.points > best; if (this.record) save('bonus', this.points); this.cfg.onDone?.(this); return }
    if (P.hide) { if (--this.gap <= 0 && !this.over && s[b + F.st] !== ST.HELD) this.bring(); return } if (P.y > 0) { P.v += 3.4; P.y = Math.max(0, P.y - P.v); if (P.y === 0) this.g.view.landed?.(s[b + F.x] / SUB) }
    if (s[b + F.hp] < this.was) { this.hp -= ((this.was - s[b + F.hp]) * this.w.c[1].stats.hp) / this.w.c[1].stats.hp; P.k = Math.max(0, this.hp / this.max); P.cracks++ } if (this.hp <= 0 && st !== ST.HELD) { this.smash(); return } if (this.hp <= 0) this.hp = 0.5; this.full()
    // things do not lie down and wait to get up
    if (st === ST.DOWN || st === ST.RISE) { const x = s[b + F.x]; s.set(this.clean, b); s[b + F.x] = x; this.full() }
  }
}
