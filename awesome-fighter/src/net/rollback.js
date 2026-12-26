// Rollback: play your own buttons at once, guess the other player's, and when a guess turns out wrong go back, fix it and catch up, all within one frame.
// Knows nothing about networks: hand it packets, and give it a function to send them.
import { hash } from '../sim/state.js'
import { packInputs, readInputs } from './protocol.js'

export const AHEAD = 8, RING = 64, CHECK = 30
const MASK = 255, FT = 1000 / 60
// these change what the screen says, so they wait until nothing can take them back
const SURE = new Set(['ko', 'timeup', 'win', 'done', 'ready', 'fight', 'smash'])
export const autoDelay = (rtt) => Math.max(1, Math.min(4, Math.ceil(rtt / 2 / FT - 2)))
export class Rollback {
  constructor(w, side, { delay = 2, send = () => {}, id = 0, now = () => performance.now(), onSure = () => {}, onDesync = () => {} } = {}) {
    Object.assign(this, { w, side, delay, send, id, now, onSure, onDesync }); this.f = 0; this.lf = 0; this.rf = 0; this.ack = 0; this.cf = 0; this.bad = -1; this.local = new Uint16Array(MASK + 1); this.remote = new Uint16Array(MASK + 1); this.used = new Uint16Array(MASK + 1); this.states = Array.from({ length: RING }, () => w.save()); this.evs = Array.from({ length: RING }, () => []); this.played = new Map(); this.lastBack = -99
    this.hashes = new Map(); this.nextH = CHECK; this.hf = 0; this.h = 0; this.peerF = 0; this.peerAt = now(); this.peerAdv = 0; this.skew = 0; this.skip = 0; this.rtt = 0; this.seen = 0; this.seenAt = now(); this.stall = 0; this.dead = false; this.stats = { back: 0, deepest: 0, frames: 0, stalls: 0, skips: 0, late: 0 }
  }
  // how far ahead of the other player we are, in frames
  get adv() { return this.f - (this.peerF + (this.now() - this.peerAt + this.rtt / 2) / FT) }
  receive(d) {
    const p = readInputs(d); if (!p || p.id !== this.id || this.dead) return false; const t = this.now()
    for (let i = 0; i < p.inputs.length; i++) { const k = p.first + i; if (k !== this.rf || k > this.f + 120) continue; this.remote[k & MASK] = p.inputs[i]; if (k < this.f && this.used[k & MASK] !== p.inputs[i] && this.bad < 0) this.bad = k; this.rf++ }
    if (p.ack <= this.lf && p.ack > this.ack) this.ack = p.ack; if (p.f >= this.peerF) { this.peerF = p.f; this.peerAt = t; this.peerAdv = p.adv; this.seen = p.ts; this.seenAt = t }
    if (p.echo) { const r = ((Math.round(t) & 0xffff) - p.echo) & 0xffff; if (r < 4000) this.rtt = this.rtt ? this.rtt + (r - this.rtt) * (r < this.rtt ? 0.2 : 0.06) : r }
    if (p.hf && !this.dead) { const mine = this.hashes.get(p.hf); if (mine != null) this.compare(p.hf, mine, p.hash); else if (p.hf > this.nextH - CHECK) this.theirs = [p.hf, p.hash] } return true
  }
  compare(f, a, b) { if (a !== b) { this.dead = true; this.onDesync(f) } }
  packet() { const first = this.ack, inputs = []; for (let k = first; k < this.lf; k++) inputs.push(this.local[k & MASK]); const t = this.now(); this.send(packInputs({ id: this.id, f: this.f, ack: this.rf, first, inputs, adv: this.adv, hf: this.hf, hash: this.h, ts: (Math.round(t) & 0xffff) || 1, echo: this.seen ? (this.seen + Math.round(t - this.seenAt)) & 0xffff || 1 : 0 })) }
  guess(k) { return k < this.rf ? this.remote[k & MASK] : this.rf ? this.remote[(this.rf - 1) & MASK] : 0 }
  run(k, out) {
    this.states[k % RING].set(this.w.s); const r = (this.used[k & MASK] = this.guess(k)), l = this.local[k & MASK]; if (this.side === 0) this.w.step(l, r); else this.w.step(r, l); const ev = (this.evs[k % RING] = this.w.ev.slice())
    for (const e of ev) { if (SURE.has(e.type)) continue; const key = `${e.type}|${e.who}|${e.hit?.id ?? e.a}|${e.n ?? ''}`, p = this.played.get(key); if (p != null && (p === k || (Math.abs(p - k) <= 7 && k - this.lastBack < 12))) continue; this.played.set(key, k); if (k < this.f) { this.stats.late++; if (this.f - k > 5 && (e.type === 'swing' || e.type === 'dash')) continue } out.push(e) }
  }
  // one frame of real time. Returns the things that happened, for drawing and sound.
  advance(input) {
    const out = [], st = this.stats; if (this.dead) return { ev: out, moved: false }
    if (this.bad >= 0) { const from = this.bad, n = this.f - from; this.bad = -1; this.lastBack = this.f; st.back++; st.deepest = Math.max(st.deepest, n); st.frames += n; this.w.load(this.states[from % RING]); for (let k = from; k < this.f; k++) this.run(k, out) }
    // both ends measure who is ahead; whoever is waits a frame now and then
    this.skew += ((this.adv - this.peerAdv) / 2 - this.skew) * 0.08; if (this.f > 20 && this.f % 16 === 0 && this.lastSkip !== this.f && this.skew > 0.75 && this.rf > 0) { this.skip = Math.min(this.f < 120 ? 6 : 1, Math.round(this.skew)); this.skew -= this.skip; this.lastSkip = this.f }
    let moved = false; if (this.f - this.rf >= AHEAD) { this.stall++; st.stalls++ } else if (this.skip > 0) { this.skip--; st.skips++ } else { this.stall = 0; while (this.lf <= this.f + this.delay) { this.local[this.lf & MASK] = this.lf < this.delay ? 0 : input; this.lf++ } this.run(this.f, out); this.f++; moved = true }
    this.confirm(out); this.packet(); return { ev: out, moved }
  }
  confirm(out) {
    const c = Math.min(this.rf, this.f); for (; this.cf < c; this.cf++) { const k = this.cf, ev = this.evs[k % RING], l = this.local[k & MASK], r = this.remote[k & MASK]; for (const e of ev) if (SURE.has(e.type)) out.push(e); this.onSure(k, ev, this.side ? r : l, this.side ? l : r) }
    while (this.nextH <= this.rf && this.nextH < this.f) { const h = hash(this.states[this.nextH % RING]); this.hf = this.nextH; this.h = h; this.hashes.set(this.nextH, h); if (this.theirs?.[0] === this.nextH) this.compare(this.nextH, h, this.theirs[1]); this.hashes.delete(this.nextH - CHECK * 20); this.nextH += CHECK }
    if (this.played.size > 400) for (const [k, v] of this.played) if (v < this.f - 60) this.played.delete(k)
  }
}
