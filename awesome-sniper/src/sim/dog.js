// A tracking dog and what its nose gives away. It knows two things only: where you have walked, and what the wind carries to it.
import { clamp, damp, lerp, smooth, wrapPi } from './noise.js'

const far = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]), OLD = 15 * 60, STEP = 3
// footprints: one every three metres. Crossing water leaves a gap the dog cannot follow
export function footprints(w) {
  const P = w.player, L = w.trail; if (!P || P.gone || P.dead) return; const x = P.p[0], z = P.p[2], wet = w.T.water(x, z); if (wet !== null && wet > P.p[1] - 0.05) { w.waded = true; return }
  const l = L[L.length - 1]; if (l && Math.hypot(l.x - x, l.z - z) < STEP) return; L.push({ id: (l?.id ?? 0) + 1, x, z, t: w.t, cut: !!w.waded || (l && Math.hypot(l.x - x, l.z - z) > 14) }); w.waded = false; if (L.length > 500) L.shift()
}
export class Dog {
  constructor(world, handler) { this.w = world; this.h = handler; this.p = [...handler.p]; this.yaw = handler.yaw; this.v = 0; this.mode = 'heel'; this.phase = 0; this.at = 0; this.fear = -1e9; this.barkAt = 0; this.barked = -1e9; this.nose = 0; this.said = -1e9; this.unseen = true; handler.squad.dog = this; world.dogs.push(this) }
  // how far the wind carries your scent to it, in metres; 0 when it blows the other way
  reach() { const w = this.w, q = w.player.p, A = w.wind.at([this.p[0], this.p[1] + 0.6, this.p[2]], w.t), s = Math.hypot(A[0], A[2]), d = far(this.p, q) || 1, along = (A[0] * (this.p[0] - q[0]) + A[2] * (this.p[2] - q[2])) / ((s || 1) * d); return s > 0.4 && along > 0.9 ? lerp(25, 80, smooth(0.5, 3.5, s)) * (w.env.rain > 0.2 ? 0.5 : 1) : 0 }
  sniff() {
    const w = this.w, P = w.player, L = w.trail; if (!P || P.gone || P.dead) return; const d = far(this.p, P.p); if (d < 9 || d < this.reach()) { if (this.mode !== 'hot') this.found('He has your scent'); this.mode = 'hot'; return } if (this.mode === 'hot' && d > 60) this.mode = 'cast'
    if (this.mode === 'cast') for (let i = L.length - 1; i >= 0; i--) if (w.t - L[i].t < OLD && Math.hypot(L[i].x - this.p[0], L[i].z - this.p[2]) < 7) { if (w.T.water((L[i].x + this.p[0]) / 2, (L[i].z + this.p[2]) / 2) !== null) continue; if (L[i].id <= this.at && w.t - (this.lost ?? -1e9) < 25) continue; this.at = L[i].id; this.mode = 'track'; this.found(); break }
  }
  found() { const w = this.w, S = this.h.squad; if (w.t - this.said < 40) return; this.said = w.t; this.bark(2); S.say('The dog has something! Follow him!', this.h); w.emit({ k: 'dog', p: [...this.p], what: 'scent', d: far(this.p, w.player.p) }) }
  bark(n = 1) { if (this.w.t < this.barkAt) return; this.barkAt = this.w.t + 0.75 + this.w.R() * 0.7; this.barked = this.w.t; this.w.emit({ k: 'bark', p: [this.p[0], this.p[1] + 0.6, this.p[2]], n }) }
  // a round close by is enough: it runs back to its handler and stays there for a while
  scare() { const t = this.w.t; if (t < this.fear) return; this.fear = t + 50; this.mode = 'heel'; this.w.emit({ k: 'yelp', p: [...this.p] }) }
  update(dt) {
    const w = this.w, h = this.h, t = w.t, S = h.squad, P = w.player; if (h.ride) { this.unseen = true; this.p = [...h.p]; this.yaw = h.yaw; return } this.unseen = false; const H = far(this.p, h.p); let to = null, top = 0, look = null
    if (t < this.fear || !h.up || !S.hot) this.mode = 'heel'; else { if (this.mode === 'heel') this.mode = 'cast'; if (w.tick % 15 === 0) this.sniff() }
    if (this.mode === 'track') {
      const L = w.trail, i = this.at - (L[0]?.id ?? 0), n = L[i + 1]; if (i < 0 || !n) this.mode = 'cast'; else if (n.cut) { this.mode = 'cast'; this.lost = t; S.say('He has lost it. Try the other side.', h) } else if (Math.hypot(n.x - this.p[0], n.z - this.p[2]) < 1.2) this.at = n.id; else { to = [n.x, n.z]; top = 3.3 }
      // the men learn only where the trail leads
      if (to && t > this.nose) { this.nose = t + 5; const far2 = L[Math.min(L.length - 1, i + 5)]; S.bel.point([far2.x, 0, far2.z], 30, t); S.lastNews = t }
    } else if (this.mode === 'hot') { const d = far(this.p, P.p); look = P.p; if (d > 6) { to = [P.p[0], P.p[2]]; top = 5.5 } if (d < 14) { this.bark(); if (t > this.nose) { this.nose = t + 3; S.bel.point([P.p[0] + (w.R() - 0.5) * 8, 0, P.p[2] + (w.R() - 0.5) * 8], 12, t); S.lastNews = t; S.alert('alarm', 'the dog', h) } } }
    if (this.mode === 'cast') { const out = h.team ? 12 : 4, a = h.yaw, s = Math.sin(t * 0.45 + h.id) * out * 1.2; to = [h.p[0] + Math.sin(a) * out + Math.cos(a) * s, h.p[2] - Math.cos(a) * out + Math.sin(a) * s]; top = Math.max(3, (h.speed ?? h.v ?? 0) + 1 + Math.max(0, H - out) * 0.25) } else if (this.mode === 'heel') { const a = h.yaw + 0.3; to = H > 1.6 ? [h.p[0] + Math.cos(a) * 0.9, h.p[2] + Math.sin(a) * 0.9] : null; top = t < this.fear ? 7.5 : Math.max(1.4, (h.speed ?? h.v ?? 0) + (H - 1.5) * 0.8) }
    if ((this.mode === 'track' || this.mode === 'hot') && H > 30) { to = null; look = h.p } // it waits for him
    const dx = to ? to[0] - this.p[0] : 0, dz = to ? to[1] - this.p[2] : 0, r = Math.hypot(dx, dz), want = to && r > 0.4 ? Math.min(top, r * 1.6 + 0.3) : 0; this.v = damp(this.v, want, 4, dt); const Y = r > 0.4 ? Math.atan2(dx, -dz) : look ? Math.atan2(look[0] - this.p[0], -(look[2] - this.p[2])) : this.yaw; this.yaw = wrapPi(this.yaw + clamp(wrapPi(Y - this.yaw), -5 * dt, 5 * dt))
    if (this.v > 0.02) { const s = this.v * dt; for (const k of [0, 0.7, -0.7, 1.4, -1.4]) { const x = this.p[0] + Math.sin(this.yaw + k) * s, z = this.p[2] - Math.cos(this.yaw + k) * s; if (!w.nav.open(x, z) && w.nav.open(this.p[0], this.p[2])) continue; if (H < 22 && w.T.water(x, z) !== null && w.T.water(this.p[0], this.p[2]) === null) continue; /* it only swims after its handler */ this.p[0] = x; this.p[2] = z; break } this.phase += (s / lerp(0.75, 1.9, smooth(1, 6, this.v))) * 6.2832 }
    const g = w.nav.ground(this.p[0], this.p[2], this.p[1] + 0.5); this.p[1] = damp(this.p[1], g, 14, dt); this.down = damp(this.down ?? 0, this.mode === 'track' ? 1 : this.mode === 'cast' ? 0.6 : 0, 4, dt)
  }
}
