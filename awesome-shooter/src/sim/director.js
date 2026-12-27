import { dist } from './vec.js'
import { bodyMid } from './anatomy.js'

// Hands out turns to attack you, so a crowd presses you without firing all at once, and keeps the monsters' grudges.
export class Director {
  constructor(w) { this.w = w; this.turns = new Set(); this.wait = 0 }
  step(dt) { this.wait = Math.max(0, this.wait - dt) }
  // Is e in front of the player's camera?
  seen(e) { const p = this.w.player, c = bodyMid(e), d = p.dir(), q = [c[0] - p.pos[0], c[1] - p.pos[1] - 1.5, c[2] - p.pos[2]], L = Math.hypot(...q) || 1; return (q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / L > 0.5 }
  ask(e, cost = 1) {
    if (e.target !== this.w.player) return true
    let used = 0
    for (const x of this.turns) used += x.turnCost ?? 1
    if (used + cost > this.w.diff.turns + (e.def.boss ? 3 : 0) || (this.wait > 0 && !e.def.boss)) return false
    // From behind they hold back, and more so on lower difficulties.
    if (!this.seen(e) && this.w.rng.next() > this.w.diff.behind) return false
    e.turnCost = cost; this.turns.add(e); this.wait = this.w.diff.gap
    return true
  }
  release(e) { this.turns.delete(e); e.act = null }
  grudge(e, src, d) {
    if (!src || src === e || e.def.calm) return
    if (src === 'player') { e.anger = (e.anger ?? 0) + d; if (e.target !== this.w.player && e.anger > e.max * 0.22) { e.target = this.w.player; e.anger = 0 } return }
    if (src.dead || src.type === e.type || (e.target === src && e.grudgeT > 1)) return
    if (d < e.max * 0.03 && !e.def.fodder) return
    if (e.target !== src) this.w.emit('grudge', { e, at: src })
    e.target = src; e.grudgeT = 7; e.anger = 0
    // The one who started it usually takes it up.
    if (src.target !== e && src.def && !src.def.calm && this.w.rng.next() < 0.55) { src.target = e; src.grudgeT = 6 }
  }
  get heat() { let h = 0; for (const e of this.w.enemies) if (!e.dead && e.awake && dist(e.pos, this.w.player.pos) < 60) h += e.def.big ? 3 : e.def.fodder ? 0.6 : 1.2; return Math.min(1, h / 9) }
}
