// Runs a match: collects orders, steps the rules twenty times a second and keeps the record that a replay needs.
import { DT, VERSION, World } from '../sim/world.js'

export class Match {
  // opts: what new World() takes. from: a saved world to carry on with instead.
  constructor(opts, { me = 0, from = null } = {}) { this.kind = 'local'; this.opts = opts; this.me = me; this.w = new World(from ?? structuredClone(opts)); this.from = from ? 1 : 0; this.speed = 1; this.paused = false; this.acc = 0; this.alpha = 0; this.queue = []; this.log = []; this.cost = 0 }
  send(c) { if (!this.paused) this.queue.push({ ...c, p: this.me }) }
  step(cmds) { const w = this.w; if (cmds.length) this.log.push([w.s.tick + 1, cmds]); const t = performance.now(); w.step(cmds); this.cost += (performance.now() - t - this.cost) * 0.05 }
  advance(dt) {
    if (this.paused) return
    this.acc += Math.min(dt, 0.25) * this.speed; let n = 0; const t = performance.now()
    while (this.acc >= DT && n < 10) { const q = this.queue; this.queue = []; this.step(q); this.acc -= DT; n++; if (performance.now() - t > 30) { this.acc = Math.min(this.acc, DT); break } }
    this.alpha = Math.min(1, this.acc / DT)
  }
  record() { return this.from ? null : { v: VERSION, opts: this.opts, me: this.me, log: this.log, end: this.w.s.tick, hash: this.w.hash() } }
  close() {}
}

// Plays a record back. Every tenth minute or so the whole world is kept, so jumping around stays quick.
export class Replay extends Match {
  constructor(rec) { super(rec.opts, { me: rec.me ?? 0 }); if (rec.v !== VERSION) throw new Error('This replay was made with a different version of the rules'); this.kind = 'replay'; this.rec = rec; this.at = 0; this.keeps = [{ tick: 0, at: 0, s: this.w.save() }] }
  send() {}
  get done() { return this.w.s.tick >= this.rec.end }
  one() { const w = this.w, t = w.s.tick + 1; let cmds = []; while (this.at < this.rec.log.length && this.rec.log[this.at][0] <= t) cmds = cmds.concat(this.rec.log[this.at++][1]); w.step(cmds); if (w.s.tick % 1200 === 0 && !this.keeps.some((k) => k.tick === w.s.tick)) this.keeps.push({ tick: w.s.tick, at: this.at, s: w.save() }) }
  advance(dt) { if (this.paused || this.done) { this.alpha = 1; return } this.acc += Math.min(dt, 0.25) * this.speed; const t = performance.now(); while (this.acc >= DT && !this.done) { this.one(); this.acc -= DT; if (performance.now() - t > 24) { this.acc = Math.min(this.acc, DT); break } } this.alpha = Math.min(1, this.acc / DT) }
  // go to a tick; the caller runs this in slices so the page stays awake
  seek(tick, ms = 24) { tick = Math.max(0, Math.min(this.rec.end, Math.round(tick))); if (this.w.s.tick > tick || this.keeps.some((k) => k.tick > this.w.s.tick && k.tick <= tick)) { const k = this.keeps.filter((e) => e.tick <= tick).sort((a, b) => b.tick - a.tick)[0]; this.w = new World(structuredClone(k.s)); this.at = k.at } const t = performance.now(); while (this.w.s.tick < tick) { this.one(); this.w.ev.length = 0; if (performance.now() - t > ms) return false } this.acc = 0; return true }
}
// Run a record without drawing and say whether it really ends the way it claims.
export function verify(rec, limit = 20 * 60 * 90) { if (rec.v !== VERSION || !(rec.end <= limit)) return null; const w = new World(structuredClone(rec.opts)); let at = 0; for (let t = 1; t <= rec.end; t++) { let c = []; while (at < rec.log.length && rec.log[at][0] <= t) c = c.concat(rec.log[at++][1]); w.step(c); w.ev.length = 0 } return { w, ok: w.hash() === rec.hash } }
