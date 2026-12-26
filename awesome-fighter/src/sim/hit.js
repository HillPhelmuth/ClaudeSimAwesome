// Who touched whom, and what it means: hit, block, parry, counter, armour, throw.
import { F, FB, GUARD, HALF, HURT, KD, NEUTRAL, ST, SUB, idiv } from './state.js'
import { I, back, held } from './input.js'
import { PARRY, PERFECT, begin, capture, gain, hurt, moveAt, setState } from './fighter.js'

const SCALE = [100, 100, 92, 84, 76, 68, 60, 52, 45, 38, 32, 27, 23], JUG = 13
const STATEBOX = { [ST.CROUCH]: 'crouch', [ST.GUARDC]: 'crouch', [ST.REELC]: 'crouch', [ST.AIR]: 'air', [ST.ADASH]: 'air', [ST.JUG]: 'jug' }
export const hurtBoxes = (w, i) => { const s = w.s, o = FB(i), st = s[o + F.st], b = w.b[i]; if (st === ST.MOVE) { const f = b.moves[s[o + F.mv]].hurt; return f[Math.min(f.length, s[o + F.t]) - 1] } if (st === ST.FCAN && s[o + F.y] > 0) return b.states.air; return b.states[STATEBOX[st] ?? 'stand'] }
const NONE = []
export const hitBoxes = (w, i, h) => { const s = w.s, o = FB(i), f = w.b[i].moves[s[o + F.mv]].hit[h.id]; if (!f) return NONE; return f[Math.min(f.length, s[o + F.t]) - 1] ?? NONE }
// boxes are [x0, y0, x1, y1] facing right; returns the middle of the overlap
export function touch(A, ax, ay, af, B, bx, by, bf) {
  for (const a of A) { const a0 = af > 0 ? ax + a[0] : ax - a[2], a1 = af > 0 ? ax + a[2] : ax - a[0], a2 = ay + a[1], a3 = ay + a[3]; for (const b of B) { const b0 = bf > 0 ? bx + b[0] : bx - b[2], b1 = bf > 0 ? bx + b[2] : bx - b[0], b2 = by + b[1], b3 = by + b[3]; if (a0 < b1 && b0 < a1 && a2 < b3 && b2 < a3) return [idiv(Math.max(a0, b0) + Math.min(a1, b1), 2), idiv(Math.max(a2, b2) + Math.min(a3, b3), 2)] } } return null
}
const within = (r, t) => r && t >= r[0] && t <= r[1]
export function open(w, d, hit) {
  const s = w.s, o = FB(d), st = s[o + F.st]; if (s[o + F.inv] > 0 || st === ST.DOWN || st === ST.RISE || st === ST.HELD || st === ST.DEAD || st === ST.TECH || st === ST.WIN) return false
  if (st === ST.MOVE) { const m = moveAt(w, d); if (within(m.inv, s[o + F.t]) || m.script) return false } if (st === ST.JUG && s[o + F.jug] + hit.j > (hit.lv === 'su' ? JUG + 8 : JUG)) return false; return true
}
function blocks(w, d, hit, dir) {
  const s = w.s, o = FB(d), st = s[o + F.st], h = held(s, o), away = dir > 0 ? h & I.R : h & I.L; if (hit.guard === GUARD.NONE || hit.guard === GUARD.THROW || s[o + F.y] > 0) return false
  const already = st === ST.GUARD || st === ST.GUARDC; if (!already && !NEUTRAL.has(st) && st !== ST.LAND) return false; if (!already && st === ST.LAND && s[o + F.dur] > 6) return false; if (!away && !(already && w.guardAll?.[d])) { if (!w.guardAll?.[d]) return false } const low = (h & I.D) !== 0
  if (w.guardAll?.[d]) return true; return hit.guard === GUARD.LOW ? low : hit.guard === GUARD.HIGH ? !low : true
}

// a: attacker index, d: defender index. shot is the projectile offset when one did the hitting.
export function apply(w, a, d, hit, x, y, dir, shot = 0) {
  const s = w.s, A = FB(a), D = FB(d), st = s[D + F.st], dm = moveAt(w, d), t = s[D + F.t], ev = (type, who, p, q) => { w.emit(type, who, x, y, p, q); const e = w.ev.at(-1); e.hit = hit; e.dir = dir; e.shot = shot; return e }
  if (st === ST.MOVE && dm.name === 'parry' && t <= PARRY && !hit.unpar) {
    const perfect = t <= PERFECT || w.perfect?.[d]; begin(w, d, w.c[d].ix.parryok); s[D + F.stop] = 7; s[D + F.inv] = 12; gain(s, D, perfect ? 40 : 22); if (!shot) { s[A + F.stop] = perfect ? 18 : 16; s[A + F.con] = 3; if (perfect) { if (s[A + F.y] > 0) { setState(w, a, ST.JUG); s[A + F.stun] = 40; s[A + F.vy] = 4 * SUB; s[A + F.vx] = -dir * 2 * SUB; s[A + F.kd] = 0 } else { setState(w, a, ST.STAG); s[A + F.stun] = 34; s[A + F.b] = 0; s[A + F.vx] = 0 } } } ev('parry', d, perfect ? 1 : 0); return 3
  }
  if (st === ST.MOVE && dm.counter && within([dm.counter.from, dm.counter.to], t) && !hit.unpar) { begin(w, d, dm.counter.ix); s[D + F.stop] = 10; s[D + F.inv] = 14; if (!shot) { s[A + F.stop] = 22; s[A + F.con] = 3 } ev('counter', d); return 3 }
  if (blocks(w, d, hit, dir)) {
    const chip = hit.chip ? Math.max(1, idiv(hit.dmg * hit.chip, 100)) : 0; if (chip && (s[D + F.hp] > chip || hit.lv === 'su')) { s[D + F.hp] = Math.max(w.has(1) ? 1 : 0, s[D + F.hp] - chip) } const low = held(s, D) & I.D; setState(w, d, low ? ST.GUARDC : ST.GUARD); s[D + F.stun] = hit.bstun; s[D + F.stop] = hit.stop - 2; if (!shot) { s[A + F.stop] = hit.stop - 2; s[A + F.con] = 2; s[A + F.conT] = 0 }
    push(w, a, d, dir, idiv(hit.push * 6, 5), shot); gain(s, A, idiv(hit.dmg, 22)); gain(s, D, idiv(hit.dmg, 40)); ev('block', d, hit.guard); return 2
  }
  const armored = s[D + F.arm] > 0 && (st !== ST.MOVE || !dm.armor || within(dm.armor, t)) && hit.lv !== 'su' && !HURT.has(st)
  if (armored) { s[D + F.arm]--; hurt(w, d, Math.max(1, idiv(hit.dmg, 2)), a); s[D + F.stop] = hit.stop; if (s[D + F.hp] <= 0 && !w.has(1)) s[D + F.hp] = 1; if (!shot) { s[A + F.stop] = hit.stop + 2; s[A + F.con] = 2; s[A + F.conT] = 0 } ev('armor', d); return 1 }
  // ---- a clean hit
  const combo = HURT.has(st), first = !combo, attacking = st === ST.MOVE && dm.kind !== 'sys', last = attacking && dm.hits.length ? dm.hits.at(-1).to : 0, ch = first && w.forceCounter?.[d] ? 1 : first && attacking && (dm.hits.length ? t <= last : t < (dm.shots[0]?.at ?? 1)) ? 1 : 0, pun = first && !ch && (st === ST.MOVE || (st === ST.LAND && s[D + F.dur] > 6)) ? 1 : 0
  if (first) { s[D + F.hitN] = s[D + F.hitD] = s[D + F.jug] = 0; s[D + F.wb] = s[D + F.gb] = 0; s[D + F.kd] = 0; s[D + F.pun] = ch ? 1 : pun ? 2 : 0 } const n = s[D + F.hitN]++; let k = Math.max(hit.minScale, SCALE[Math.min(n, SCALE.length - 1)]); if (!shot && s[A + F.easy]) k = idiv(k * 82, 100); if (ch) k = idiv(k * 120, 100); else if (pun) k = idiv(k * 110, 100)
  const dmg = hit.dmg ? Math.max(1, idiv(idiv(hit.dmg * k, 100) * w.c[a].stats.dmg, 100)) : 0; hurt(w, d, dmg, a); const dead = s[D + F.hp] <= 0, air = s[D + F.y] > 0 || st === ST.JUG
  const stop = (hit.stop + (ch ? 4 : pun ? 2 : 0) + (dead ? 8 : 0)) * (w.has(256) ? 2 : 1); s[D + F.stop] = stop; if (!shot) { s[A + F.stop] = stop; s[A + F.con] = 1; s[A + F.conT] = 0 }
  s[D + F.face] = -dir; s[D + F.reel] = hit.reel; s[D + F.vx] = 0; s[D + F.arm] = 0; s[D + F.con] = 0; const bonus = ch ? 5 : pun ? 3 : 0, decay = Math.max(0, s[D + F.hitN] - 5), stun = Math.max(6, hit.hstun + bonus - decay)
  if (hit.cine >= 0 && !dead) { ev('hit', a, dmg, ch).n = s[D + F.hitN]; capture(w, a, hit.cine); s[D + F.stop] = s[A + F.stop] = 12; return 1 }
  const heavy = idiv(100 * 100, w.c[d].stats.weight)
  if (dead) { up(w, d, dir * Math.max(5 * SUB, hit.lx), Math.max(8 * SUB, hit.ly), KD.HARD, 90); s[D + F.wb] = 1 }
  else if (hit.launch) { s[D + F.jug] += hit.lv === 'su' && hit.kd === KD.HARD ? 99 : hit.j; /* the end of a super is the end of the combo */ up(w, d, dir * idiv(hit.lx * heavy, 100), idiv(hit.ly * heavy, 100), Math.max(hit.kd, s[D + F.kd]), stun + 20); if (hit.wb && s[D + F.wb] !== 2) s[D + F.wb] = 1; if (hit.gb && s[D + F.gb] !== 2) s[D + F.gb] = 1 }
  else if (air) { s[D + F.jug] += hit.j; up(w, d, dir * 3 * SUB, idiv(6 * SUB * heavy, 100), Math.max(hit.kd, s[D + F.kd]), stun) }
  else if (hit.kd) up(w, d, dir * 3 * SUB, 5 * SUB, hit.kd, 40)
  else if (hit.crumple) { setState(w, d, ST.STAG); s[D + F.stun] = hit.crumple; s[D + F.b] = 1; push(w, a, d, dir, idiv(hit.push, 2), shot) }
  else { const c = st === ST.CROUCH || st === ST.REELC || st === ST.GUARDC || (st === ST.MOVE && dm.crouch); setState(w, d, c ? ST.REELC : ST.REEL); s[D + F.stun] = stun; push(w, a, d, dir, hit.pull ? -hit.pull : hit.push, shot) }
  ev('hit', a, dmg, ch | (pun << 1) | (dead ? 4 : 0) | (hit.launch ? 8 : 0)).n = s[D + F.hitN]; return 1
}
function up(w, d, vx, vy, kd, stun) { const s = w.s, D = FB(d), wb = s[D + F.wb], gb = s[D + F.gb]; setState(w, d, ST.JUG); s[D + F.vx] = vx; s[D + F.vy] = vy; s[D + F.kd] = kd; s[D + F.stun] = stun; s[D + F.kb] = 0; if (s[D + F.y] <= 0) s[D + F.y] = 1; s[D + F.wb] = wb === 1 ? 0 : wb; s[D + F.gb] = gb === 1 ? 0 : gb }
// with a wall behind the defender, the attacker slides back instead
function push(w, a, d, dir, v, shot) { const s = w.s, D = FB(d), A = FB(a), lim = HALF * SUB - w.c[d].stats.half - 6 * SUB, cornered = dir > 0 ? s[D + F.x] >= lim : s[D + F.x] <= -lim; if (cornered && !shot && v > 0) { if (s[A + F.y] === 0) s[A + F.kb] = -dir * v } else s[D + F.kb] = dir * v }

export function throwable(w, d, air) { const s = w.s, o = FB(d), st = s[o + F.st]; if (s[o + F.inv] > 0 || s[o + F.tinv] > 0 || s[o + F.stop] > 0) return false; const up = s[o + F.y] > 0; if (air ? !up || st === ST.JUG || st === ST.HELD : up) return false; if (st === ST.MOVE) { const m = moveAt(w, d), t = s[o + F.t]; if (within(m.inv, t) || within(m.tinv, t) || m.script || m.name === 'throw') return m.name === 'throw' && !within(m.tinv, t) } return air ? st === ST.AIR || st === ST.ADASH || st === ST.MOVE : NEUTRAL.has(st) || st === ST.LAND || st === ST.DASH || st === ST.BDASH || st === ST.MOVE || st === ST.FCAN || st === ST.STAG }

export function collide(w) {
  const s = w.s, found = []
  for (let a = 0; a < 2; a++) {
    const A = FB(a), D = FB(1 - a); if (s[A + F.st] !== ST.MOVE || s[A + F.stop] > 0) continue; const m = moveAt(w, a), t = s[A + F.t]
    for (let n = 0; n < m.hits.length; n++) { const h = m.hits[n]; if (t < h.at || t > h.to || s[A + F.hid] & (1 << n) || !open(w, 1 - a, h)) continue; const p = touch(hitBoxes(w, a, h), s[A + F.x], s[A + F.y], s[A + F.face], hurtBoxes(w, 1 - a), s[D + F.x], s[D + F.y], s[D + F.face]); if (p) { found.push([a, n, h, p]); break } }
  }
  // both worked out before either lands, so trades are fair
  const dir = found.map(([a]) => (s[FB(1 - a) + F.x] === s[FB(a) + F.x] ? s[FB(a) + F.face] : s[FB(1 - a) + F.x] > s[FB(a) + F.x] ? 1 : -1)); if (found.length === 2) w.emit('clash', -1, ...found[0][3])
  found.forEach(([a, n, h, p], k) => { const o = FB(a); s[o + F.hid] |= 1 << n; const kept = s[o + F.mv], m = w.c[a].list[kept]; apply(w, a, 1 - a, h, p[0], p[1], m && !m.air ? s[o + F.face] : dir[k]) })
  if (found.length) return
  const want = [false, false]; for (let a = 0; a < 2; a++) { const o = FB(a), q = FB(1 - a), m = moveAt(w, a); if (s[o + F.st] !== ST.MOVE || !m.grab || s[o + F.stop] > 0 || s[o + F.t] < m.s || s[o + F.t] >= m.s + m.a) continue; const dx = (s[q + F.x] - s[o + F.x]) * s[o + F.face]; want[a] = throwable(w, 1 - a, m.grab.air) && dx > -20 * SUB && dx < m.grab.range + w.c[1 - a].stats.half && Math.abs(s[q + F.y] - s[o + F.y]) < (m.grab.air ? 120 : 1) * SUB }
  if (want[0] && want[1]) { for (const n of [0, 1]) { const o = FB(n); setState(w, n, ST.TECH, 20); s[o + F.kb] = -s[o + F.face] * 7 * SUB; s[o + F.stop] = 8 } w.emit('tech', 0, idiv(s[FB(0) + F.x] + s[FB(1) + F.x], 2), 120 * SUB); return }
  for (let a = 0; a < 2; a++) if (want[a]) { const o = FB(a), q = FB(1 - a), m = moveAt(w, a), c = w.c[a]; let ix = m.grab.ix; if (m.name === 'throw' && back(held(s, o), s[o + F.face])) ix = c.ix.thB; const pun = s[q + F.st] === ST.MOVE ? 1 : 0; s[q + F.hitN] = s[q + F.hitD] = 0; s[q + F.pun] = pun ? 2 : 0; w.emit('grab', a, s[q + F.x], s[q + F.y] + 110 * SUB, m.ix, pun); capture(w, a, ix); s[q + F.y] = m.grab.air ? s[q + F.y] : 0; return }
}
