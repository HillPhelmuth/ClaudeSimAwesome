// A session is a match being played: who presses the buttons, what gets recorded, what happens at the end.
import { World } from '../sim/world.js'
import { BOXES, COMP } from '../data/roster.js'
import { G, PH, SIZE } from '../sim/state.js'

export const KEY = 60 // a full snapshot every second makes seeking instant
export const makeWorld = (c) => new World(c.ids.map((id) => COMP[id]), c.ids.map((id) => BOXES()[id]), { seed: c.seed, rounds: c.rounds, time: c.time, rules: c.rules, hp: c.hp, meter: c.meter })
export class Tape {
  constructor(cfg) { this.cfg = cfg; this.a = new Uint16Array(4096); this.b = new Uint16Array(4096); this.n = 0; this.keys = [] }
  push(x, y) { if (this.n === this.a.length) { const g = (o) => { const q = new Uint16Array(o.length * 2); q.set(o); return q }; this.a = g(this.a); this.b = g(this.b) } this.a[this.n] = x; this.b[this.n] = y; this.n++ }
  cut(n) { this.n = Math.min(this.n, n); this.keys.length = Math.min(this.keys.length, Math.floor(n / KEY) + 1) }
}
export class Session {
  constructor(game, cfg) { this.g = game; this.cfg = { rounds: 2, time: 99, rules: 0, hp: [100, 100], meter: [0, 0], pals: [0, 0], ...cfg }; this.cfg.seed ??= 1 + Math.floor(Math.random() * 1e9); this.w = makeWorld(this.cfg); this.ctl = this.cfg.ctl; this.tape = new Tape(this.cfg); this.done = false; this.paused = false; this.stats = [0, 1].map(() => ({ hits: 0, best: 0, bestDmg: 0, parries: 0, breaks: 0, cancels: 0, supers: 0, damage: 0 })) }
  inputs() { return [this.ctl[0](this.w, 0) | 0, this.ctl[1](this.w, 1) | 0] }
  // one frame; returns what happened in it
  tick() {
    if (this.paused) return null; const [a, b] = this.inputs(); if (this.tape.n % KEY === 0) this.tape.keys[this.tape.n / KEY] = this.w.save(); this.tape.push(a, b); this.w.step(a, b); this.count(this.w.ev); if (!this.done && this.w.s[G.phase] === PH.DONE && this.w.s[G.pt] >= 1) { this.done = true; this.finish() } return this.w.ev
  }
  count(ev) { for (const e of ev) { const S = this.stats[e.who]; if (!S) continue; if (e.type === 'hit') { S.hits++; S.damage += e.a; if (e.n > S.best) S.best = e.n } else if (e.type === 'grabhit') { S.hits++; S.damage += e.a } else if (e.type === 'parry') S.parries++; else if (e.type === 'break') S.breaks++; else if (e.type === 'cancel') S.cancels++; else if (e.type === 'super') S.supers++ } }
  finish() { this.winner = this.w.s[G.winner]; if (!this.quiet && !this.nosave) this.g.saveTape?.(this); this.cfg.onDone?.(this.w.s[G.winner], this) }
  dispose() {}
}
// Plays a tape. Can jump anywhere, and hand either side to a player at any moment.
export class Replay extends Session {
  constructor(game, tape) { super(game, { ...tape.cfg, ctl: null, onDone: null }); this.src = tape; this.f = 0; this.rate = 1; this.acc = 0; this.keep = []; this.take = -1; this.index() }
  // older tapes arrive without snapshots: rebuild them, and note where the good parts are
  index() { const w = makeWorld(this.src.cfg), S = this.src; this.marks = []; S.keys = []; let last = null; for (let i = 0; i < S.n; i++) { if (i % KEY === 0) S.keys[i / KEY] = w.save(); w.step(S.a[i], S.b[i]); for (const e of w.ev) if (['super', 'break', 'ko', 'fight'].includes(e.type) || (e.type === 'parry' && e.a) || (e.type === 'hit' && e.n === 5)) { if (last && last.k === e.type && i - last.f < 40) continue; last = { f: i, k: e.type, who: e.who }; this.marks.push(last) } } this.len = S.n }
  seek(f) { f = Math.max(0, Math.min(this.src.n - 1, f | 0)); const k = Math.floor(f / KEY); this.w.load(this.src.keys[k]); for (let i = k * KEY; i < f; i++) this.w.step(this.src.a[i], this.src.b[i]); this.f = f; this.w.ev = []; this.take = -1; this.done = false; this.g.jumped() }
  inputs() { const S = this.src, f = Math.min(this.f, S.n - 1), t = [S.a[f], S.b[f]]; if (this.take >= 0) { t[this.take] = this.g.input.read(0); if (this.f >= S.n - 1) t[1 - this.take] = 0 } return t }
  tick(force) {
    this.pad(); if (this.paused && !force) return null; if (this.count3 > 0) { this.count3--; return [] } if (this.take < 0 && this.f >= this.src.n) { this.paused = true; this.g.ui.set({ rp: Math.random() }); return null } if (this.rate < 1 && !force) { this.acc += this.rate; if (this.acc < 1) return null; this.acc -= 1 } const [a, b] = this.inputs(); this.w.step(a, b); this.f++; if (this.take >= 0 && this.w.s[G.phase] >= PH.OVER && this.w.s[G.pt] > 90) this.again(); return this.w.ev
  }
  // ---------------------------------------------------------------- driving it
  toggle() { if (this.f >= this.src.n) this.seek(0); this.paused = !this.paused }
  nudge(n) { this.paused = true; this.seek(this.f + n) }
  slow() { this.rate = this.rate === 1 ? 0.5 : this.rate === 0.5 ? 0.25 : 1 }
  key(c) { if (this.take >= 0) { if (c === 'Digit6' || c === 'Backspace') this.again(); return } if (c === 'Space') this.toggle(); else if (c === 'ArrowLeft' || c === 'KeyA') this.nudge(this.paused ? -1 : -90); else if (c === 'ArrowRight' || c === 'KeyD') { if (this.paused) this.nudge(1); else { this.seek(this.f + 90) } } else if (c === 'Digit1') this.g.view.boxes = !this.g.view.boxes; else if (c === 'Digit2') this.slow() }
  pad() { const p = this.g.input.padList()[0]; if (!p) return; const v = [0, 1, 2, 3, 14, 15].reduce((n, b, k) => n | (p.buttons[b]?.pressed ? 1 << k : 0), 0), hit = v & ~(this.pw ?? 63); this.pw = v; if (this.take >= 0) { if (p.buttons[8]?.pressed) this.again(); return } if (hit & 1) this.toggle(); if (hit & 2) this.g.quit('replays'); if (hit & 4) this.takeover(0); if (hit & 8) this.takeover(1); if (hit & 16) this.key('ArrowLeft'); if (hit & 32) this.key('ArrowRight') }
  leave() { if (this.take >= 0) this.release(); else this.g.quit('replays') }
  // jump into your own replay: the other side keeps doing exactly what it did
  takeover(side) { this.from = this.f; this.take = side; this.paused = false; this.count3 = 50; this.snap = this.w.save(); this.g.input.active = true; this.g.jumped() }
  again() { if (this.snap) { this.w.load(this.snap); this.f = this.from; this.count3 = 40; this.g.jumped() } }
  release() { const f = this.from ?? this.f; this.take = -1; this.snap = null; this.seek(f); this.paused = true }
}
export { SIZE }
