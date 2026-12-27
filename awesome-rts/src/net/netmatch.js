// A match whose orders come from the server. Everybody runs the same rules on the same list, a tenth of a second at a
// time, so the only thing that travels is what people ordered.
import { DT, World } from '../sim/world.js'
import { expand, squeeze } from '../play/codes.js'
import { pack, unpack } from './pack.js'
import { CHECK, TICKS } from './protocol.js'

export class NetMatch {
  // from: { n, s } a state this page put aside before it was loaded again
  constructor(line, go, from = null) {
    this.kind = 'net'; this.line = line; this.me = go.team; this.w = null; this.n = 0; this.got = new Map(); this.last = 0; this.half = 0; this.acc = 0; this.alpha = 1; this.speed = 1; this.cost = 0; this.log = []; this.out = []; this.parts = null; this.stall = 0; this.want = 0; this.whole = 1; this.fixed = 0; if (from) { this.set(new World(from.s), from.n); this.whole = 0 } this.begin(go)
  }
  get paused() { return false } set paused(_) { /* nobody can stop everybody else's match */ }
  begin(go) { // at: 0 from the start, more: we still hold our own state, -1: a state is on its way
    this.opts = go.opts; this.me = go.team; this.goal = go.n; if (go.at > 0 && this.w) { this.wait = this.up = false; return } this.got.clear(); this.n = this.last = 0; this.log = []; this.half = 0; this.parts = []; this.wait = true; this.whole = go.at === 0 && !go.of ? 1 : 0
    if (this.whole) this.set(new World(structuredClone(go.opts)), 0)
  }
  set(w, n) { const was = this.w; this.w = w; this.n = n; this.half = 0; this.acc = 0; this.wait = false; this.last = Math.max(this.last, n); for (const k of this.got.keys()) if (k <= n) this.got.delete(k); if (was) this.fixed++; this.onWorld?.(w); this.up = false }
  async piece(m) {
    if (!this.parts) return; if (m.i === 0) this.parts = []; const again = () => { this.parts = null; this.line.tell({ t: 'at', n: 0 }) }; if (m.i !== this.parts.length) return again()
    this.parts.push(m.d); if (this.parts.length < m.of) return; const t = this.parts.join(''); this.parts = null; let w; try { w = new World(unpack(await expand(t))) } catch { return again() } this.set(w, m.n)
  }
  turn(n, c) { if (n > this.n) this.got.set(n, c); if (n > this.last) this.last = n }
  missed(m) { for (const [n, c] of m.l) this.turn(n, c); if (m.to) { for (let n = this.n + 1; n <= m.to; n++) if (!this.got.has(n)) this.got.set(n, []); this.last = Math.max(this.last, m.to); this.filled = m.to } }
  send(c) { this.out.push(c); if (this.out.length === 1) queueMicrotask(() => { const l = this.out.splice(0); for (let i = 0; i < l.length; i += 30) this.line.tell({ t: 'c', c: l.slice(i, i + 30) }) }) }
  get behind() { return this.last - this.n }
  one() { // one step; two of them make a turn
    const w = this.w; if (!this.half) { const c = this.got.get(this.n + 1); if (!c) return false; this.got.delete(this.n + 1); if (c.length) this.log.push([w.s.tick + 1, c]); w.step(c) } else w.step([])
    if (++this.half < TICKS) return true; this.half = 0; this.n++; if (this.n % CHECK === 0) this.line.tell({ t: 'h', n: this.n, v: w.hash() }); if (this.want) { this.want = 0; this.share() } return true
  }
  async share() { const n = this.n, t = await squeeze(pack(this.w.save())); this.line.pieces(t, { n }) }
  need() { if (!this.w) return; if (this.half === 0) this.share(); else this.want = 1 }
  advance(dt, budget = 26) {
    if (!this.w || this.wait) { this.alpha = 1; this.stall += dt; return }
    if (!this.up && this.behind < 12) { this.up = true; this.line.tell({ t: 'up' }) }
    const b = this.behind, rate = b > 40 ? 1e3 : b > 4 ? 1 + (b - 3) * 0.3 : b > 2 ? 1.06 : b < 1 ? 0.97 : 1, t = performance.now(); this.acc += Math.min(dt, 0.25) * rate; let n = 0
    while (this.acc >= DT) { if (!this.one()) { this.acc = Math.min(this.acc, DT); this.stall += dt; break } this.stall = 0; this.acc -= DT; n++; if (b > 40) this.trim(); if (performance.now() - t > budget) { this.acc = Math.min(this.acc, DT); break } }
    if (n) this.cost += ((performance.now() - t) / n - this.cost) * 0.05; this.alpha = Math.min(1, this.acc / DT)
  }
  trim() { const w = this.w; if (w.ev.length) w.ev = w.ev.filter((e) => e.k === 'over' || e.k === 'dawn') } // nobody saw it happen: keep only what matters
  record() { return this.whole ? { v: this.w.s.v, opts: this.opts, me: this.me, log: this.log, end: this.w.s.tick, hash: this.w.hash() } : null }
  close() { this.closed = true }
}
