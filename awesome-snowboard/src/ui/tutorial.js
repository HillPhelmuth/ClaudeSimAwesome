// The first lesson: each step waits until you have actually done the thing.
import { load, save } from './store.js'
import { clamp } from '../sim/noise.js'

const S = [
  { text: 'Point the board downhill and let it run.', keys: ['point'], tick: (L, r) => r.speed / 7 },
  { text: 'Roll onto an edge, one side and then the other. The board is curved, so an edge turns by itself.', keys: ['left', 'right'], tick: (L, r, dt) => { if (r.mode === 'ground' && r.speed > 2.5) { if (r.phi > 0.3) L.a += dt; if (r.phi < -0.3) L.b += dt } return (Math.min(L.a, 0.8) + Math.min(L.b, 0.8)) / 1.6 } },
  { text: 'Swing the board sideways to scrub off speed. Come almost to a stop.', keys: ['brake'], tick: (L, r) => { L.a = Math.max(L.a, r.speed); return r.input?.brake > 0.3 && L.a > 3 ? 1 - (r.speed - 1.6) / Math.max(1, L.a - 1.6) : 0 } },
  { text: 'You are the mouse. Get moving, hold an edge and push your weight into the turn. It bites harder and carves a clean line.', keys: ['body', 'left', 'right'], tick: (L, r, dt) => { const I = r.input; if (r.mode === 'ground' && r.speed > 4 && I && I.edge * I.bx > 0.12) L.a += dt; return L.a / 1.6 } },
  { text: 'Hold to crouch, let go to pop. A longer crouch loads the board more.', keys: ['pop'], event: (L, x) => x.type === 'land' && x.air?.popped && x.air.time > 0.3 },
  { text: 'Crouch again before you touch down. Bent knees and a flat board make a clean landing.', keys: ['pop'], event: (L, x) => x.type === 'land' && x.air?.time > 0.3 && x.clean > 0.93 },
  { text: 'To spin, lean the mouse one way as you crouch, then throw it the other way as you pop.', keys: ['body', 'pop'], event: (L, x) => x.type === 'land' && Math.abs(x.air?.spin ?? 0) > 130 },
  { text: 'While you are in the air, reach for the board. The mouse chooses where you hold it.', keys: ['grabF', 'grabB'], event: (L, x) => x.type === 'grab' },
  { text: 'That is all of it. Set a marker anywhere to session a spot, and open the map to go somewhere bigger.', keys: ['mark', 'retry', 'map'], tick: (L, r, dt) => { L.a += dt; return L.a / 9 } },
]
export class Tutorial {
  constructor(g) { this.g = g; this.on = false; this.done = load('lesson', false) }
  start() { this.on = true; this.i = 0; this.reset(); this.g.travel('mid'); this.show() }
  reset() { this.L = { a: 0, b: 0 }; this.k = 0; this.ok = 0 }
  arrive(id) { if (this.on && id !== 'mid') this.stop() }
  stop() { this.on = false; this.g.ui.set({ tut: null }) }
  skip() { if (this.on) this.next() }
  next() { this.i++; this.reset(); if (this.i >= S.length) { this.done = true; save('lesson', true); this.stop() } else this.show() }
  show() { const s = S[this.i], k = Math.round(this.k * 50) / 50, t = this.g.ui.get().tut; if (!t || t.i !== this.i || t.k !== k || t.ok !== this.ok > 0) this.g.ui.set({ tut: { i: this.i, n: S.length, text: s.text, keys: s.keys, k, ok: this.ok > 0 } }) }
  event(x) { const s = S[this.i]; if (this.on && !this.ok && s.event?.(this.L, x)) { this.k = 1; this.ok = 1 } }
  update(dt) { if (!this.on || this.g.paused || this.g.ui.get().screen !== 'ride') return; const s = S[this.i]; if (this.ok) { if ((this.ok += dt) > 1.9) return this.next() } else if (s.tick) { this.k = Math.max(s.keys[0] === 'brake' ? 0 : this.k, clamp(s.tick(this.L, this.g.player, dt))); if (this.k >= 1) { this.ok = 1; this.g.sfx('mark') } } this.show() }
}
