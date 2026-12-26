// The single-player ladder: five fighters, something to break, a rival with an old score to settle, and whoever is waiting at the top.
import { Session } from './session.js'
import { Bonus } from './bonus.js'
import { IDS, byId } from '../data/roster.js'
import { RIVAL, STORY, quote } from '../data/story.js'
import { homeOf } from '../render/stages/index.js'
import { F, FB, G, RULE, SECOND } from '../sim/state.js'
import { load, save } from '../ui/store.js'

const clamp = (v) => Math.max(1, Math.min(9, v)), mix = (l) => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
// what stands between you and the top, easiest first
export function plan(id, base) {
  const rival = RIVAL[id], foes = mix(IDS.filter((i) => i !== id && i !== rival)); return [{ k: 'fight', id: foes[0], lv: clamp(base - 2) }, { k: 'fight', id: foes[1], lv: clamp(base - 1) }, { k: 'bonus' }, { k: 'fight', id: foes[2], lv: clamp(base) }, { k: 'fight', id: foes[3], lv: clamp(base + 1) }, { k: 'rival', id: rival, lv: clamp(base + 1) }, { k: 'boss', id, lv: clamp(base + 2) }].filter((r) => r.k === 'bonus' || r.id)
}
export class Arcade {
  constructor(game, p) { this.g = game; this.id = p.ids[0]; this.pal = p.pals[0]; this.base = game.o.level; this.rungs = plan(this.id, this.base); this.at = 0; this.score = 0; this.falls = 0; this.t0 = Date.now(); this.story = STORY[this.id]; this.scene(this.story.open, () => this.map()) }
  // everything between the fights is a screen the menus know how to draw
  show(screen, extra) { const g = this.g; if (g.ui.get().screen === 'fight') g.quit(screen); g.ui.set({ screen, arc: { id: this.id, pal: this.pal, rungs: this.rungs, at: this.at, score: this.score, falls: this.falls, ...extra } }) }
  scene(panels, then, song) { this.show('scene', { panels }); this.then = then; if (song) this.g.sound.music.play(song) }
  map() { this.show('ladder', {}) }
  go() { const r = this.rungs[this.at]; if (r.k === 'rival') this.scene(this.story.rival, () => this.fight(r), r.id); else if (r.k === 'boss') { this.scene(this.story.boss, () => this.fight(r), 'shadow'); this.g.sound.say('shadow', { at: 0.4 }) } else if (r.k === 'bonus') this.bonus(); else this.fight(r) }
  fight(r) {
    const g = this.g, boss = r.k === 'boss', same = r.id === this.id && !boss, o = g.o
    g.start({ ids: [this.id, r.id], pals: [this.pal, boss ? this.pal : same ? (this.pal + 1) % 4 : 0], names: [byId[this.id].name, boss ? 'Your shadow' : byId[r.id].name], tags: ['', boss ? 'The last one' : r.k === 'rival' ? 'Rival' : `Fight ${this.rungs.slice(0, this.at + 1).filter((q) => q.k !== 'bonus').length}`], stage: boss ? 'clock' : homeOf(r.id), song: boss ? 'shadow' : undefined, ghost: boss, rounds: o.rounds, time: o.time || 99, rules: (o.time === 0 ? RULE.NOTIME : 0) | (boss ? RULE.BOSS : 0), solo: true, mode: 'arcade', build: (c) => [g.human(0), g.cpu(r.lv, r.id, c.seed)], onDone: (w, S) => this.after(w, S, r) }, (c) => new Session(g, c))
  }
  after(w, S, r) {
    if (w !== 0) { this.falls++; this.show('fallen', { by: r.id, ghost: r.k === 'boss', line: r.k === 'boss' ? 'It does not say anything. It just looks pleased.' : quote(r.id, this.id) }); this.g.sound.music.play('select'); return }
    const s = S.w.s, left = Math.max(0, Math.round((100 * s[FB(0) + F.hp]) / S.w.c[0].stats.hp)), secs = this.g.o.time ? Math.floor(s[G.timer] / SECOND) : 0; this.score += 1000 * r.lv + left * 20 + secs * 10 + (s[G.w1] === 0 ? 2000 : 0) + S.stats[0].best * 50; this.step(r)
  }
  bonus() { const g = this.g; g.start({ ids: [this.id, 'mako'], pals: [this.pal, 0], stage: 'harbour', card: false, mode: 'arcade', rounds: 0, label: 'Bonus stage', song: 'title', onDone: (S) => { this.score += S.points; this.step({ k: 'bonus' }) } }, (c) => new Bonus(g, c)) }
  step(r) { this.at++; if (r.k === 'boss') { this.finish(); return } this.map(); this.g.sound.music.play('select') }
  retry(easier) { if (easier) { this.base = clamp(this.base - 1); for (const r of this.rungs) if (r.lv) r.lv = clamp(r.lv - 1) } this.go() }
  finish() {
    const all = load('arcade', {}), was = all[this.id], one = { score: this.score, falls: this.falls, level: this.base, secs: Math.round((Date.now() - this.t0) / 1000) }; this.best = !was || was.score < one.score; if (this.best) all[this.id] = one; save('arcade', all)
    this.g.sound.say('champion', { at: 0.5 }); this.scene(this.story.end, () => { this.show('cleared', { ...one, best: this.best, was: was?.score ?? 0 }); this.g.sound.music.play('title') }, 'title')
  }
  next() { const f = this.then; this.then = null; f?.() }
}

// One health bar. Everyone else gets a full one.
export class Survival {
  constructor(game, p) { this.g = game; this.id = p.ids[0]; this.pal = p.pals[0]; this.wins = 0; this.hp = 100; this.meter = 0; this.last = null; this.next(true) }
  next(first) {
    const g = this.g, id = (this.last = mix(IDS.filter((i) => i !== this.last && (this.wins > 4 || i !== this.id)))[0]), lv = clamp(Math.min(9, 2 + Math.floor(this.wins * 0.6))); g.start({ ids: [this.id, id], pals: [this.pal, id === this.id ? (this.pal + 1) % 4 : this.wins % 4], stage: homeOf(id), hp: [this.hp, 100], meter: [this.meter, 0], rounds: 1, time: 99, card: false, label: `Beaten: ${this.wins}`, opener: `Challenger ${this.wins + 1}`, tags: ['', `Level ${lv}`], mode: 'survival', solo: true, build: (c) => [g.human(0), g.cpu(lv, id, c.seed)], onDone: (w, S) => this.after(w, S) }, (c) => new Session(g, c)); if (!first) g.sound.say('next')
  }
  after(w, S) {
    const s = S.w.s; if (w === 0) { this.wins++; this.hp = Math.max(1, Math.min(100, Math.round((100 * s[FB(0) + F.hp]) / S.w.c[0].stats.hp) + 14)); this.meter = s[FB(0) + F.meter]; this.next(); return }
    const best = load('survival', {}), was = best[this.id] ?? 0; if (this.wins > was) { best[this.id] = this.wins; save('survival', best) } const foe = S.cfg.ids[1], win = w === 2 ? 1 : w; this.g.ui.set({ screen: 'result', result: { w: win, ids: S.cfg.ids, pals: S.cfg.pals, stats: S.stats, kicker: `You beat ${this.wins} ${this.wins === 1 ? 'challenger' : 'challengers'}. ${this.wins > was ? 'That is your best yet.' : `Your best is ${Math.max(was, this.wins)}.`}`, quote: quote(foe, this.id), solo: 'survival' } })
  }
}

// Winner stays on: up to eight people, two seats, one queue.
export class Crowd {
  constructor(game, people) { this.g = game; this.people = people.map((p, i) => ({ ...p, n: i, wins: 0, best: 0, played: 0 })); this.q = this.people.map((p) => p.n); this.seat = [this.q.shift(), this.q.shift()]; this.streak = 0; this.game = 0; this.tell(null) }
  tell(last) { const g = this.g; if (g.ui.get().screen === 'fight') g.quit('crowd'); g.ui.set({ screen: 'crowd', crowd: { people: this.people.map((p) => ({ ...p })), seat: [...this.seat], q: [...this.q], streak: this.streak, last, played: this.game } }) }
  dress(n, id, pal) { const p = this.people[n]; p.id = id; p.pal = pal; this.tell(this.lastWin ?? null) }
  play() { const g = this.g, [a, b] = this.seat.map((n) => this.people[n]), same = a.id === b.id && a.pal === b.pal; g.start({ ids: [a.id, b.id], pals: [a.pal, same ? (b.pal + 1) % 4 : b.pal], names: [a.name, b.name], tags: this.seat.map((n) => (n === this.champ && this.streak ? `${this.streak} in a row` : 'Challenger')), stage: homeOf(this.game % 2 ? a.id : b.id), rounds: g.o.rounds, time: g.o.time || 99, rules: g.o.time === 0 ? RULE.NOTIME : 0, solo: false, mode: 'crowd', build: () => [g.human(0), g.human(1)], onDone: (w) => this.after(w) }, (c) => new Session(g, c)) }
  after(w) {
    this.game++; if (w === 2) { this.tell({ draw: true }); return } const win = this.seat[w], lose = this.seat[1 - w], p = this.people[win]; p.wins++; this.people[win].played++; this.people[lose].played++; this.streak = this.champ === win ? this.streak + 1 : 1; this.champ = win; p.best = Math.max(p.best, this.streak); this.q.push(lose); this.seat[1 - w] = this.q.shift(); this.lastWin = { win, lose }; this.tell(this.lastWin)
  }
}
