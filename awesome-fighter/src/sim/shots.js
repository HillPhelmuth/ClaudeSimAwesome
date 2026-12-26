// Projectiles: waves, moths, gears, bombs.
import { F, FB, G, HALF, P, PB, SHOTS, ST, SUB, idiv } from './state.js'
import { apply, hitBoxes, hurtBoxes, open, touch } from './hit.js'
import { moveAt, spawn } from './fighter.js'

export const shotDef = (w, p) => w.c[w.s[p + P.own]].shots[w.s[p + P.kind]]
const easy = (d) => [[-idiv(d.w, 2) - 8 * SUB, -idiv(d.h, 2) - 36 * SUB, idiv(d.w, 2) + 8 * SUB, idiv(d.h, 2) + 36 * SUB]] // swatting is forgiving: the thing bobs up and down
const box = (d) => [[-idiv(d.w, 2), -idiv(d.h, 2), idiv(d.w, 2), idiv(d.h, 2)]]
export function kill(w, p, why) { const s = w.s, d = shotDef(w, p); s[p + P.on] = 0; w.emit('shotend', s[p + P.own], s[p + P.x], s[p + P.y], s[p + P.kind], why); if (d.boom && why !== 2 && !(why === 0 && d.ay)) { const c = w.c[s[p + P.own]], ix = c.shots.findIndex((q) => q.name === d.boom); spawn(w, s[p + P.own], ix, s[p + P.x], s[p + P.y], s[p + P.face]) } }
// a fragile projectile has to reach the body: an arm on its way out to swat it does not count
const swinging = (w, i) => { const s = w.s, o = FB(i); if (s[o + F.st] !== ST.MOVE || s[o + F.y] > 0) return false; const h = moveAt(w, i).hits; return h.length > 0 && s[o + F.t] <= h[0].to }
export function shots(w) {
  const s = w.s; for (let k = 0; k < SHOTS; k++) {
    const p = PB(k); if (!s[p + P.on]) continue; if (s[p + P.stop] > 0) { s[p + P.stop]--; continue } const d = shotDef(w, p), own = s[p + P.own], q = FB(1 - own), t = ++s[p + P.t]; if (s[p + P.lock] > 0) s[p + P.lock]--
    if (d.home) { const dx = s[q + F.x] - s[p + P.x], dy = s[q + F.y] + 90 * SUB - s[p + P.y]; s[p + P.vx] += dx > 0 ? d.home : -d.home; s[p + P.vy] += dy > 0 ? d.home : -d.home; const m = Math.abs(d.vx) || 3 * SUB; s[p + P.vx] = Math.max(-m, Math.min(m, s[p + P.vx])); s[p + P.vy] = Math.max(-m, Math.min(m, s[p + P.vy])) }
    if (t <= d.sinkT) s[p + P.y] -= d.sinkV // leaves the hand high, then settles low enough to jump
    if (d.sway) { const c = t % 48, tri = c < 24 ? c - 12 : 36 - c; s[p + P.y] += idiv(d.sway * tri, 12) } s[p + P.vy] += d.ay; s[p + P.x] += s[p + P.vx]; s[p + P.y] += s[p + P.vy]
    if (s[p + P.y] < idiv(d.h, 2) && s[p + P.vy] < 0) { if (d.bounce && s[p + P.a] < 2) { s[p + P.a]++; s[p + P.vy] = -idiv(s[p + P.vy] * 3, 4); s[p + P.y] = idiv(d.h, 2); w.emit('shotbounce', own, s[p + P.x], 0, d.ix) } else if (d.ay) { s[p + P.y] = idiv(d.h, 2); s[p + P.vy] = 0; s[p + P.vx] = 0; if (d.boom && !d.trig && !d.wake) { kill(w, p, 1); continue } } }
    if (t >= s[p + P.life] || Math.abs(s[p + P.x]) > (HALF + 60) * SUB) { kill(w, p, t >= s[p + P.life] ? 1 : 2); continue }
    if (d.trig && t > d.wake && Math.abs(s[q + F.x] - s[p + P.x]) < d.trig && s[q + F.y] < 120 * SUB && s[q + F.st] !== ST.DOWN && s[q + F.st] !== ST.RISE) { kill(w, p, 1); continue }
  }
  if (s[G.phase] !== 1 && s[G.phase] !== 2) return
  for (let k = 0; k < SHOTS; k++) {
    const p = PB(k); if (!s[p + P.on]) continue; const d = shotDef(w, p), own = s[p + P.own]
    // two projectiles that meet wear each other down
    for (let j = k + 1; j < SHOTS; j++) { const r = PB(j); if (!s[r + P.on] || s[r + P.own] === own) continue; const e = shotDef(w, r); if (!d.solid && !e.solid) continue; const at = touch(box(d), s[p + P.x], s[p + P.y], 1, box(e), s[r + P.x], s[r + P.y], 1); if (at && s[p + P.lock] === 0 && s[r + P.lock] === 0) { w.emit('clash', -1, at[0], at[1], 1); for (const b of [p, r]) { s[b + P.lock] = 8; s[b + P.stop] = 5; if (--s[b + P.hits] <= 0) kill(w, b, 2) } } if (!s[p + P.on]) break } if (!s[p + P.on]) continue
    const f = FB(1 - own), foe = 1 - own
    // fragile ones can be swatted
    if (!d.solid && s[f + F.st] === ST.MOVE) { const m = moveAt(w, foe), t = s[f + F.t]; let hit = false; for (const h of m.hits) if (t >= h.at && t <= h.to && touch(hitBoxes(w, foe, h), s[f + F.x], s[f + F.y], s[f + F.face], easy(d), s[p + P.x], s[p + P.y], 1)) hit = true; if (hit) { kill(w, p, 2); continue } }
    if (s[p + P.lock] > 0 || s[p + P.t] <= d.wake || !d.hit.dmg || d.trig || !open(w, foe, d.hit)) continue
    const at = touch(box(d), s[p + P.x], s[p + P.y], 1, !d.solid && swinging(w, foe) ? w.b[foe].states.stand : hurtBoxes(w, foe), s[f + F.x], s[f + F.y], s[f + F.face]); if (!at) continue
    const dir = d.vx || s[p + P.vx] ? (s[p + P.vx] > 0 || (s[p + P.vx] === 0 && s[p + P.face] > 0) ? 1 : -1) : s[f + F.x] >= s[p + P.x] ? 1 : -1; const r = apply(w, own, foe, d.hit, at[0], at[1], dir, p); if (r === 3) { kill(w, p, 2); continue } s[p + P.lock] = d.gap; s[p + P.stop] = 3; if (--s[p + P.hits] <= 0) kill(w, p, 0)
  }
}
