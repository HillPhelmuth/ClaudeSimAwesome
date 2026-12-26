// The training room: a dummy that does what you ask, a recorder, a clock you can stop and rewind, and honest measurements.
import { Session } from './session.js'
import { Meter } from './frames.js'
import { Performer } from './performer.js'
import { expand, squash } from './tape.js'
import { byId } from '../data/roster.js'
import { load, save } from '../ui/store.js'
import { Brain, press } from '../sim/ai.js'
import { I } from '../sim/input.js'
import { BAR, BARS, BREAK, F, FB, G, HURT, NEUTRAL, PH, RULE, ST, SUB } from '../sim/state.js'

export const DUMMY = { pose: 'stand', guard: 'none', after: 'none', tech: false, parry: false, counter: false, life: true, meter: 'full', level: 5, start: 'mid', slots: 'this' }, SHOW = { frames: true, line: true, inputs: true, boxes: false }
const BACK = 600, REC = 900, mirror = (v) => (v & ~12) | (v & 4 ? 8 : 0) | (v & 8 ? 4 : 0), rel = (v, f) => (f > 0 ? v : mirror(v))
export class Training extends Session {
  constructor(game, cfg) {
    super(game, { ...cfg, rules: (cfg.rules ?? 0) | RULE.TRAIN, rounds: 1, meter: cfg.meter ?? [300, 300] }); this.train = true; this.nosave = true; this.own = !cfg.dummy; this.d = { ...DUMMY, ...(this.own ? load('dummy', {}) : cfg.dummy) }; this.show = this.own ? { ...SHOW, ...load('trainshow', {}) } : { frames: false, line: false, inputs: false, boxes: false }; this.slots = load('slots', []).map((s) => { try { return s ? expand(s, REC) : null } catch { return null } }); while (this.slots.length < 4) this.slots.push(null); this.slot = 0
    this.m = new Meter(); this.hist = []; this.log = []; this.frozen = false; this.steps = 0; this.rec = null; this.play = null; this.calm = 0; this.was = 0; this.t = 0; this.w.step(0, 0); this.w.ev = []; this.brain = new Brain(this.d.level, 99, byId[cfg.ids[1]].ai); this.put(this.d.start)
  }
  // where a repetition begins
  put(where, gap = 176) { const s = this.w.s, a = FB(0), b = FB(1), W = 640; let x = 0; if (where === 'corner') x = W - 60 - gap / 2; else if (where === 'cornered') x = -W + 60 + gap / 2; this.fresh(); s[a + F.x] = Math.round(x - gap / 2) * SUB; s[b + F.x] = Math.round(x + gap / 2) * SUB; s[a + F.face] = 1; s[b + F.face] = -1; this.home = this.w.save(); this.home0 = this.home; this.back() }
  fresh() { const w = this.w; w.reset(0); w.s[G.phase] = PH.FIGHT; w.s[G.pt] = 1; for (const i of [0, 1]) { w.s[FB(i) + F.stance] = 0; w.s[FB(i) + F.brk] = BREAK; w.s[FB(i) + F.meter] = this.d.meter === 'full' ? BAR * BARS : this.d.meter === 'none' ? 0 : w.s[FB(i) + F.meter] } }
  back() { this.w.load(this.home); this.w.ev = []; this.hist = []; this.m.clear(); this.play = null; this.calm = 0; this.t = 0; this.w.guardAll = [false, false]; if (this.g.session === this) this.g.jumped() }
  set(p) { Object.assign(this.d, p); if (this.own) save('dummy', this.d); if (p.start) this.put(p.start); if (p.level) this.brain = new Brain(p.level, 99, byId[this.cfg.ids[1]].ai); if (p.meter) { this.fresh(); this.back() } this.tell() }
  see(p) { Object.assign(this.show, p); if (this.own) save('trainshow', this.show); this.g.view.boxes = !!this.show.boxes; this.tell() }
  tell() { this.g.ui.set({ tr: { d: { ...this.d }, show: { ...this.show }, slot: this.slot, full: this.slots.map((s) => s?.length ?? 0), frozen: this.frozen, rec: !!this.rec, play: !!this.play } }) }
  ready() { this.g.view.boxes = !!this.show.boxes; this.tell(); this.say?.() }
  // ---------------------------------------------------------------- keys
  key(c) {
    switch (c) {
      case 'Digit1': this.see({ boxes: !this.show.boxes }); break
      case 'Digit2': this.frozen = !this.frozen; this.tell(); break
      case 'Digit3': this.frozen = true; this.steps = 1; this.tell(); break
      case 'Digit4': this.rewind(); break
      case 'Digit5': this.home = this.w.save(); this.g.toast('Position saved'); break
      case 'Digit6': case 'Backspace': this.back(); break
      case 'Digit7': this.record(); break
      case 'Digit8': this.playback(); break
      case 'Digit9': this.slot = (this.slot + 1) % 4; this.g.toast(`Slot ${this.slot + 1}${this.slots[this.slot] ? '' : ' (empty)'}`, 900); this.tell(); break
      default: return
    } this.g.sound.ui('move')
  }
  pad() { const p = this.g.input.padList()[0]; if (!p) return; const v = [8, 10, 11].reduce((n, b, k) => n | (p.buttons[b]?.pressed ? 1 << k : 0), 0), hit = v & ~this.was; this.was = v; if (hit & 1) this.key('Digit6'); if (hit & 2) this.key('Digit7'); if (hit & 4) this.key('Digit8') }
  rewind(n = 1) { this.frozen = true; let h; while (n-- > 0 && this.hist.length) h = this.hist.pop(); if (h) { this.w.load(h[0]); this.m.cols.length = Math.min(this.m.cols.length, h[1]); this.g.jumped() } this.tell() }
  record() { if (this.rec) { let a = this.rec; while (a.length && !a.at(-1)) a.pop(); this.slots[this.slot] = a.length ? Uint16Array.from(a) : null; save('slots', this.slots.map((s) => (s ? squash(s, s.length) : null))); this.rec = null; this.g.toast(a.length ? `Slot ${this.slot + 1} recorded` : 'Nothing recorded', 1200) } else { this.play = null; this.rec = []; this.g.toast(`You control the other side. Recording slot ${this.slot + 1}`, 2200) } this.tell() }
  playback() { if (this.play) this.play = null; else if (!this.cue(true)) this.g.toast('That slot is empty'); this.tell() }
  cue(loop) { const full = this.slots.filter(Boolean), s = this.d.slots === 'random' && full.length ? full[Math.floor(Math.random() * full.length)] : this.slots[this.slot]; if (!s) return false; this.play = { s, k: 0, rest: 0, loop }; return true }
  // ---------------------------------------------------------------- one frame
  tick() {
    if (this.paused) return null; this.pad(); if (this.frozen && !this.steps) return null; if (this.steps) this.steps--; const w = this.w; this.hist.push([w.save(), this.m.cols.length]); if (this.hist.length > BACK) this.hist.shift(); const [a, b] = this.inputs(); w.step(a, b); this.t++; this.count(w.ev); this.top(); this.m.push(w, w.ev); const l = this.log[0]; if (l && l[0] === a) l[1]++; else { this.log.unshift([a, 1]); if (this.log.length > 14) this.log.pop() } this.after?.(w.ev, a); return w.ev
  }
  me() { return this.g.input.read(0) }
  inputs() { const me = this.me(), f = this.w.s[FB(1) + F.face]; if (this.rec) { if (me || this.rec.length) this.rec.push(rel(me, f)); if (this.rec.length >= REC) this.record(); return [0, me] } return [me, this.dummy(this.w)] }
  // refill between exchanges, never during one
  top() { const s = this.w.s, busy = [0, 1].some((i) => { const st = s[FB(i) + F.st]; return HURT.has(st) || st === ST.HELD || st === ST.DOWN || st === ST.RISE }); this.calm = busy ? 0 : this.calm + 1; if (this.calm < 24) return; for (const i of [0, 1]) { const o = FB(i); if (this.d.life) s[o + F.hp] = this.w.c[i].stats.hp; if (this.d.meter === 'full') s[o + F.meter] = BAR * BARS; s[o + F.brk] = BREAK } }
  dummy(w) {
    const s = w.s, d = this.d, o = FB(1), q = FB(0), st = s[o + F.st], f = s[o + F.face], fm = s[q + F.st] === ST.MOVE ? w.c[0].list[s[q + F.mv]] : null, tap = (n) => (this.t & 1 ? press(n, f) : press(n, f) & 15), G0 = (w.guardAll ??= [false, false]); w.forceCounter = [false, d.counter]
    if (HURT.has(st)) this.struck = this.t; if (d.guard === 'all') G0[1] = true; else if (d.guard === 'none') G0[1] = false; else if (d.guard === 'after') G0[1] = this.struck != null && this.t - this.struck < 40; else if (d.guard === 'random' && !HURT.has(st) && st !== ST.GUARD && st !== ST.GUARDC && (!fm || s[q + F.t] <= 1) && (this.t % 11 === 0 || fm)) G0[1] = Math.random() < 0.5
    if (this.play) { const p = this.play; if (p.k < p.s.length) return rel(p.s[p.k++], f); if (!p.loop) this.play = null; else if (++p.rest > 30) { p.k = 0; p.rest = 0 } }
    if (d.tech && st === ST.HELD) return tap('throw')
    if (d.after !== 'none' && ((st === ST.RISE && s[o + F.t] >= s[o + F.dur] - 4) || ((st === ST.GUARD || st === ST.GUARDC) && s[o + F.stun] <= 3 && !s[o + F.stop]))) { if (d.after === 'recording') { if (!this.play && this.cue(false)) return this.dummy(w) } else return tap({ jab: '5L', throw: 'throw', reversal: byId[this.cfg.ids[1]].ai.reversal, parry: 'parry', jump: 'jumpB', back: 'bdash', super: 'su1' }[d.after]) }
    if (d.parry && fm?.hits.length && NEUTRAL.has(st) && s[q + F.t] >= fm.hits[0].at - 4 && s[q + F.t] <= fm.hits.at(-1).to) return tap('parry')
    if (d.pose === 'cpu') return this.brain.act(w, 1); if (d.pose === 'two') return this.g.input.two?.() ?? 0; return d.pose === 'crouch' ? I.D : d.pose === 'jump' && NEUTRAL.has(st) && this.t % 40 < 3 ? I.U : 0
  }
  dispose() { this.g.view.boxes = false; this.w.guardAll = null; this.g.ui.set({ tr: null, les: null }) }
}
// ---------------------------------------------------------------- lessons
export class Lesson extends Training {
  constructor(game, cfg) { super(game, { ...cfg, dummy: { ...DUMMY, ...cfg.lesson.steps[0].dummy } }); this.L = cfg.lesson; this.k = 0; this.n = 0; this.load(0) }
  get step() { return this.L.steps[this.k] }
  load(k) { this.k = k; this.n = 0; this.wait = 0; this.demo = false; this.note = ''; const S = this.step; this.d = { ...DUMMY, ...S.dummy }; this.put(S.at ?? 'mid', S.gap ?? 176); this.mem = {}; this.say() }
  say() { this.g.ui.set({ les: { id: this.L.id, title: this.L.title, why: this.L.why, k: this.k, of: this.L.steps.length, text: this.step.text, tip: this.step.tip, n: this.n, need: this.step.need, note: this.note, demo: this.demo, end: this.end } }) }
  watch() { this.demo = !this.demo; this.back(); this.mem = {}; this.wait = 0; this.note = this.demo ? 'Watch. Press any attack to take over.' : ''; this.say() }
  me() { const v = super.me(); if (this.demo) { if (v & 0x7f0) { this.watch(); return 0 } return this.step.show(this.w, this) } return v }
  dummy(w) { return this.step.foe ? this.step.foe(w, this) : super.dummy(w) }
  after(ev) {
    if (this.end) return; if (this.wait > 0) { if (--this.wait === 0) { if (this.n >= this.step.need && !this.demo) { if (this.k + 1 < this.L.steps.length) this.load(this.k + 1); else { this.end = true; const d = new Set(load('lessons', [])); d.add(this.L.id); save('lessons', [...d]); this.g.sound.ui('lock'); this.say() } } else { this.back(); this.mem = {}; this.note = ''; this.say() } } return }
    let got = false, bad = null; const S = this.step; if (S.each && S.each(this.w, this)) got = true; for (const e of ev) { if (S.good?.(e, this, this.w)) got = true; bad ??= S.bad?.(e, this, this.w) ?? null }
    if (got) { this.n++; this.note = this.n >= S.need ? 'That is it.' : 'Good. Again.'; this.wait = S.pause ?? 55; if (this.demo) this.n = Math.min(this.n, S.need); this.g.sound.ui('ok'); if (this.demo) { this.shown = (this.shown ?? 0) + 1; this.n = 0; this.note = 'Like that. Now you.' ; this.demo = false } this.say() } else if (bad) { this.note = bad; this.wait = 50; this.say() }
  }
}
// ---------------------------------------------------------------- combo trials
export class Trial extends Training {
  constructor(game, cfg) { super(game, { ...cfg, dummy: { ...DUMMY, meter: 'full' } }); this.T = cfg.trials; this.open(cfg.k ?? 0) }
  open(k) { this.k = k; this.steps_ = this.T[k].steps; this.p = 0; this.won = false; this.perf = null; this.put(this.T[k].at ?? 'mid', this.T[k].gap ?? 88); if (this.steps_[0][0] === 't') { this.w.s[FB(0) + F.stance] = 1; this.home = this.w.save() } this.say() }
  say() { this.g.ui.set({ les: { trial: true, id: this.cfg.ids[0], k: this.k, of: this.T.length, name: this.T[this.k].name, steps: this.steps_, p: this.p, won: this.won, demo: !!this.perf, dmg: this.T[this.k].dmg } }) }
  watch() { this.back(); this.p = 0; this.perf = this.perf ? null : new Performer(this.steps_); this.lead = 24; this.say() }
  me() { const v = super.me(); if (!this.perf) return v; if (v & 0x7f0) { this.perf = null; this.back(); this.p = 0; this.say(); return 0 } return this.lead-- > 0 ? 0 : this.perf.act(this.w, 0) }
  after(ev) {
    if (this.hold > 0) { if (--this.hold === 0) { if (this.won && !this.demoed && this.k + 1 < this.T.length) this.open(this.k + 1); else { this.back(); this.p = 0; this.won = false; this.perf = null; this.say() } } return }
    const w = this.w, s = w.s, was = this.p, q = FB(1), st = s[q + F.st], hurt = HURT.has(st) || st === ST.HELD, at = () => this.steps_[this.p], c = w.c[0]
    // a step counts when the move begins, and the string stays alive only while the opponent is reeling
    for (const e of ev) { if (e.who !== 0 || (e.type === 'move' && c.list[e.a].script)) continue; const n = e.type === 'move' ? c.list[e.a].name : e.type === 'jump' ? 'jump' : e.type === 'cancel' ? 'cancel' : e.type === 'dash' ? 'dash' : null; if (!n) continue; if (n === at() && (this.p === 0 || hurt || s[q + F.stop] > 0)) { this.p++; this.slip = 0 } else if (e.type === 'move' && n === this.steps_[0]) { this.p = 1; this.slip = 0 } else if (e.type === 'move' && this.p) this.slip = 6 }
    // a wrong button resets the string, unless the second half of a two-button move turns it into the right one
    if (this.slip && --this.slip === 0) this.p = 0
    const L = this.steps_.length; if (this.p >= L) { const m = c.list[c.ix[this.steps_[L - 1]]]; if (ev.some((e) => e.who === 0 && (e.type === 'hit' || e.type === 'grabhit' || e.type === 'grab')) || !m) { this.won = true; this.hold = 100; this.demoed = !!this.perf; if (!this.perf) { const d = load('trials', {}); d[this.cfg.ids[0]] = [...new Set([...(d[this.cfg.ids[0]] ?? []), this.T[this.k].name])]; save('trials', d); this.g.sound.ui('lock') } this.say(); return } }
    if (this.p && !hurt && !s[q + F.stop] && this.calm > (this.p === 1 ? 40 : 8)) this.p = 0; if (this.p !== was) this.say()
  }
}
