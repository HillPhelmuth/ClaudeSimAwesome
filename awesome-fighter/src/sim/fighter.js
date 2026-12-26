// What a fighter does with an input: stand, move, attack, cancel, escape, fall over, get up.
import { BAR, BARS, BREAK, F, FB, G, HURT, KD, NEUTRAL, P, PB, SHOTS, ST, SUB, idiv } from './state.js'
import { I, MOT, back, dirOf, fwd, held, past, spend, taps } from './input.js'
import { RANK } from './moves.js'

export const PARRY = 8, PERFECT = 2
const cap = BAR * BARS
export const gain = (s, o, n) => { s[o + F.meter] = Math.max(0, Math.min(cap, s[o + F.meter] + n)) }
export function setState(w, i, st, dur = 0) { const s = w.s, o = FB(i); s[o + F.st] = st; s[o + F.t] = 0; s[o + F.dur] = dur; if (st !== ST.MOVE) s[o + F.mv] = -1 }
export function face(w, i) { const s = w.s, o = FB(i), q = FB(1 - i), st = s[o + F.st]; if (NEUTRAL.has(st) || st === ST.LAND || st === ST.RISE || st === ST.PREJ) turn(s, o, q) }
const turn = (s, o, q) => { const d = s[q + F.x] - s[o + F.x]; if (d) s[o + F.face] = d > 0 ? 1 : -1 }
export const moveAt = (w, i) => { const m = w.s[FB(i) + F.mv]; return m >= 0 ? w.c[i].list[m] : null }
const calm = (s, o) => { s[o + F.hitN] = s[o + F.hitD] = s[o + F.jug] = s[o + F.wb] = s[o + F.gb] = s[o + F.kd] = s[o + F.pun] = 0 }
const count = (w, i, m) => { let n = 0; const s = w.s; for (let k = 0; k < SHOTS; k++) { const p = PB(k); if (s[p + P.on] && s[p + P.own] === i && m.shots.some((q) => q.ix === s[p + P.kind])) n++ } return n }

export function begin(w, i, ix, how = 0) {
  const s = w.s, o = FB(i), m = w.c[i].list[ix]; if (!m) throw new Error(`no move ${ix}`)
  if (!m.air && s[o + F.y] === 0 && !m.script) turn(s, o, FB(1 - i)); if (m.cost) gain(s, o, -m.cost); if (how & 1) gain(s, o, 5)
  const linked = s[o + F.st] === ST.MOVE && s[o + F.con] > 0; setState(w, i, ST.MOVE); s[o + F.mv] = ix; s[o + F.t] = 1; s[o + F.hid] = 0; s[o + F.con] = 0; s[o + F.conT] = 0; s[o + F.arm] = m.armor ? m.armor[2] : 0; if (how & 2) s[o + F.easy] = 1; else if (!linked) { s[o + F.easy] = 0; s[o + F.auto] = 0 }
  if (!m.air && s[o + F.y] === 0) { s[o + F.vx] = 0; s[o + F.vy] = 0 } spend(s, o)
  if (m.freeze) { s[G.freeze] = m.freeze; s[G.freezeBy] = i; w.emit(m.kind === 'su' ? 'super' : 'exflash', i, s[o + F.x], s[o + F.y] + 110 * SUB, m.cost, ix) } else if (m.cost) w.emit('ex', i, s[o + F.x], s[o + F.y] + 100 * SUB, m.cost, ix)
  w.emit('move', i, s[o + F.x], s[o + F.y], ix); frame(w, i, m)
}
// everything that happens on one numbered frame of a move
function frame(w, i, m) {
  const s = w.s, o = FB(i), t = s[o + F.t], f = s[o + F.face]
  for (const [at, x, y] of m.vel) if (at === t) { if (x != null) s[o + F.vx] = x * f; if (y != null) s[o + F.vy] = y }
  for (const p of m.shots) if (p.at === t) spawn(w, i, p.ix, s[o + F.x] + p.x * f, s[o + F.y] + p.y, f, p.vx, p.vy)
  if (m.hits.length && m.hits.some((h) => h.at - 2 === t || (t === 1 && h.at < 3))) w.emit('swing', i, s[o + F.x], s[o + F.y] + 100 * SUB, m.ix, 0)
  if (m.warp && t === m.warp[0]) { const q = FB(1 - i); w.emit('warp', i, s[o + F.x], s[o + F.y] + 90 * SUB); s[o + F.x] = m.warp[1] === 'behind' ? s[q + F.x] + s[o + F.face] * m.warp[2] * SUB : s[o + F.x] + f * m.warp[2] * SUB; s[o + F.cross] = 2; if (m.warp[1] === 'behind') s[o + F.face] = -f; w.emit('warp', i, s[o + F.x], s[o + F.y] + 90 * SUB) }
  if (m.through) s[o + F.cross] = 2; if (m.stance && t === Math.max(1, m.s || 6)) { s[o + F.stance] = m.stance === 3 ? 1 - s[o + F.stance] : m.stance - 1; w.emit('stance', i, s[o + F.x], s[o + F.y] + 90 * SUB, s[o + F.stance]) }
  if (m.script) hold(w, i, m, t)
}
export function spawn(w, i, ix, x, y, f, vx, vy) {
  const s = w.s, d = w.c[i].shots[ix]; let k = -1; for (let n = 0; n < SHOTS; n++) if (!s[PB(n) + P.on]) { k = n; break } if (k < 0) return -1; const p = PB(k)
  s[p + P.on] = 1; s[p + P.own] = i; s[p + P.kind] = ix; s[p + P.x] = x; s[p + P.y] = y; s[p + P.vx] = (vx ?? d.vx) * f; s[p + P.vy] = vy ?? d.vy; s[p + P.t] = 0; s[p + P.hits] = d.hits; s[p + P.stop] = 0; s[p + P.life] = d.life; s[p + P.face] = f; s[p + P.lock] = 0; s[p + P.a] = 0
  w.emit('shot', i, x, y, ix); return k
}
// throws and cinematic supers: the victim is moved along a track fixed to the attacker
function hold(w, i, m, t) {
  const s = w.s, o = FB(i), q = FB(1 - i), S = m.script, f = s[o + F.face]; if (s[q + F.st] !== ST.HELD) { if (t < S.rel) setState(w, i, ST.LAND, 6); return }
  if (S.tech && t <= S.tech && s[q + F.bT] > 0) { for (const [n, d] of [[i, -1], [1 - i, 1]]) { setState(w, n, ST.TECH, 20); const b = FB(n); s[b + F.vx] = 0; s[b + F.kb] = 7 * SUB * d * f; s[b + F.y] = 0; s[b + F.vic] = -1; s[b + F.stop] = 8; spend(s, b) } calm(s, q); w.emit('tech', 1 - i, idiv(s[o + F.x] + s[q + F.x], 2), 120 * SUB); return }
  if (t <= S.rel) { let a = S.vic[0], b = a; for (const v of S.vic) { if (v[0] <= t) a = v; b = v; if (v[0] > t) break } const n = Math.max(1, b[0] - a[0]), k = Math.min(n, Math.max(0, t - a[0])), x = a[1] + idiv((b[1] - a[1]) * k, n), y = a[2] + idiv((b[2] - a[2]) * k, n); s[q + F.x] = s[o + F.x] + x * f; s[q + F.y] = Math.max(0, s[o + F.y] + y); s[q + F.face] = -f; s[q + F.c] = i
    const lim = 640 * SUB - w.c[1 - i].stats.half, ex = s[q + F.x] > lim ? s[q + F.x] - lim : s[q + F.x] < -lim ? s[q + F.x] + lim : 0; if (ex) { s[q + F.x] -= ex; s[o + F.x] -= ex } }
  for (const h of S.hits) if (h.at === t) { const n = ++s[q + F.hitN], kn = Math.max(m.kind === 'su' ? 45 : 30, 100 - Math.max(0, n - S.hits.length - 1) * 8), d = Math.max(1, idiv(h.dmg * kn, 100)); hurt(w, 1 - i, d, i); s[o + F.stop] = s[q + F.stop] = h.stop; w.emit('grabhit', i, s[q + F.x], s[q + F.y] + 80 * SUB, d, m.ix); w.ev.at(-1).fx = h.fx }
  if (t === S.rel) { setState(w, 1 - i, ST.JUG); s[q + F.vic] = -1; s[q + F.vx] = S.vx * f; s[q + F.vy] = S.vy; s[q + F.kd] = S.kd; s[q + F.stun] = 60; s[q + F.jug] = 99; s[q + F.wb] = S.wb ? 1 : 2; if (s[q + F.y] <= 0) s[q + F.y] = 1; if (S.vx < 0) s[q + F.face] = f }
}
export function hurt(w, d, n, a) {
  const s = w.s, o = FB(d); if (w.has(128)) n = idiv(n * 3, 2); const train = w.has(1); s[o + F.hp] = Math.max(train ? 1 : 0, s[o + F.hp] - n); s[o + F.hitD] += n; s[o + F.hurtT] = 60; gain(s, FB(a), idiv(n, 11)); gain(s, o, idiv(n, 16))
}
export function capture(w, i, ix) { const s = w.s, q = FB(1 - i); s[FB(i) + F.vx] = 0; setState(w, 1 - i, ST.HELD); s[q + F.vic] = ix; s[q + F.vx] = s[q + F.vy] = s[q + F.kb] = 0; begin(w, i, ix) }

// ---------------------------------------------------------------- choosing a move
// Returns a move index, or -1. how: 1 when done with a classic motion.
let HOW = 0
function pick(w, i, air) {
  const s = w.s, o = FB(i), c = w.c[i], b = (k) => s[o + k] > 0, d = dirOf(held(s, o), s[o + F.face]), mot = s[o + F.mot], L = b(F.bL), M = b(F.bM), H = b(F.bH), S = b(F.bS), atk = L || M || H, m = s[o + F.meter]; HOW = 0
  const has = (n) => { const ix = c.ix[n]; if (ix == null) return -1; const v = c.list[ix]; if (v.cost > m || (v.shotCap && count(w, i, v) >= v.shotCap)) return -1; return ix }, st = s[o + F.stance] ? 't' : '', of = (n) => { if (st) { const x = has(st + n); if (x >= 0) return x } return has(n) }, ex = (n, two) => { if (two && m >= 50) { const x = of(`${n}+`); if (x >= 0) return x } return of(n) }
  if ((b(F.bF) && S) || (atk && (mot === MOT.QCF2 || mot === MOT.QCB2))) { const big = b(F.bF) && S ? d <= 3 : mot === MOT.QCB2; let x = air ? has('jsu1') : big ? of('su3') : of('su1'); if (x < 0 && !air) x = big ? of('su1') : -1; if (x >= 0) return x }
  if (air) { if (S || (atk && mot === MOT.QCF)) { const x = d <= 3 && c.ix.j2S != null ? ex('j2S', H) : ex('jS', S && H); if (x >= 0) return x } if (H) { const x = d <= 3 ? has('j2H') : -1; return x >= 0 ? x : of('jH') } return M ? of('jM') : L ? of('jL') : -1 }
  if (b(F.bT)) return has('throw'); if (b(F.bF)) return has('parry')
  if (S) { const x = ex(d <= 3 ? '2S' : d === 6 || d === 9 ? '6S' : d === 4 || d === 7 ? '4S' : '5S', H || M); if (x >= 0) return x }
  if (atk && mot) { const n = { [MOT.QCF]: '5S', [MOT.QCB]: '4S', [MOT.DP]: '2S', [MOT.HCF]: '6S', [MOT.QCF2]: '5S', [MOT.QCB2]: '4S' }[mot], x = n ? ex(n, (L && M) || (M && H) || (L && H)) : -1; if (x >= 0) { HOW = 1; return x } }
  const lo = d <= 3; for (const [on, n] of [[H, 'H'], [M, 'M'], [L, 'L']]) if (on) { if (d === 6 && n !== 'L') { const x = of(`6${n}`); if (x >= 0) return x } if (d === 4 && n !== 'L') { const x = of(`4${n}`); if (x >= 0) return x } return of((lo ? '2' : '5') + n) }
  return -1
}
function tryMove(w, i, air) { const ix = pick(w, i, air); if (ix < 0) return false; begin(w, i, ix, HOW); return true }
function tryBreak(w, i) { const s = w.s, o = FB(i); if (!(s[o + F.bF] > 0 && s[o + F.bS] > 0) || s[o + F.brk] < BREAK || s[o + F.hp] <= 0) return false; s[o + F.brk] = 0; const y = s[o + F.y]; calm(s, o); s[o + F.kb] = 0; begin(w, i, w.c[i].ix.brk); s[o + F.y] = y; s[o + F.vx] = s[o + F.vy] = 0; w.emit('break', i, s[o + F.x], y + 90 * SUB); return true }
// spend a bar to leave a move that has already touched them
function tryFlash(w, i) {
  const s = w.s, o = FB(i), q = FB(1 - i); if (!(s[o + F.bF] > 0) || s[o + F.bS] > 0 || s[o + F.meter] < BAR || (s[o + F.con] !== 1 && s[o + F.con] !== 2)) return false
  gain(s, o, -BAR); const air = s[o + F.y] > 0, dir = back(held(s, o), s[o + F.face]) ? -1 : 1; setState(w, i, ST.FCAN, air ? 10 : 19); s[o + F.a] = dir; s[o + F.con] = 0; s[o + F.arm] = 0; s[o + F.vx] = s[o + F.face] * dir * SUB * (air ? 6 : 10); s[o + F.vy] = air ? 5 * SUB : 0; s[o + F.stop] = 0; s[G.freeze] = 9; s[G.freezeBy] = i; if (HURT.has(s[q + F.st]) || s[q + F.st] === ST.GUARD || s[q + F.st] === ST.GUARDC) s[q + F.stun] += 9; spend(s, o); w.emit('cancel', i, s[o + F.x], s[o + F.y] + 90 * SUB); return true
}
function tryCancel(w, i, m) {
  const s = w.s, o = FB(i), t = s[o + F.t], c = w.c[i], air = s[o + F.y] > 0
  // two buttons pressed a frame or two apart still count as together
  if (t <= 4 && !s[o + F.con]) { if ((m.name === 'parry' && s[o + F.bS] > 0) || ((m.kind === 'sp' || RANK[m.kind] <= 3) && !m.cost && s[o + F.bF] > 0 && (past(s, o, 0) | past(s, o, 1) | past(s, o, 2) | past(s, o, 3)) & I.SP)) { s[o + F.bS] = s[o + F.bF] = 3; const ix = pick(w, i, m.air); if (ix >= 0 && c.list[ix].kind === 'su') { begin(w, i, ix); return true } if (m.name !== 'parry') s[o + F.bS] = 0; else { s[o + F.bS] = 0; s[o + F.bF] = 0 } }
    if (m.kind === 'sp' && !m.cost && (s[o + F.bH] > 0 || s[o + F.bM] > 0) && c.ix[`${m.name}+`] != null && s[o + F.meter] >= 50) { begin(w, i, c.ix[`${m.name}+`]); return true } if (RANK[m.kind] <= 3 && s[o + F.bS] > 0 && t <= 3 && !m.air) { if (m.kind === 'H' || m.kind === 'M') s[o + F.bH] = 2; const ix = pick(w, i, false); if (ix >= 0) { begin(w, i, ix); return true } } }
  if (m.name === 'parryok') return tryMove(w, i, false) || hop(w, i)
  if (m.next && t >= m.cancelAt && (s[o + F.con] === 1 || s[o + F.con] === 2 || m.next.free)) { const b = m.next, dn = dirOf(held(s, o), s[o + F.face]) <= 3; for (const [k, f] of [['S', F.bS], ['H', F.bH], ['M', F.bM], ['L', F.bL]]) if (s[o + f] > 0) { const n = (dn && b[`2${k}`]) || b[k]; if (n) { const ix = c.ix[n]; if (c.list[ix].cost <= s[o + F.meter]) { begin(w, i, ix); return true } } } }
  if (!s[o + F.con] || s[o + F.con] === 3) return false; if (m.jc && s[o + F.con] === 1 && held(s, o) & I.U) { jump(w, i, true); return true }
  // Light, Light, Light... walks through a full combo at reduced damage
  const chain = s[o + F.stance] && c.autoT ? c.autoT : c.auto, plain = s[o + F.bL] > 0 && !(s[o + F.bM] | s[o + F.bH] | s[o + F.bS] | s[o + F.bF]) && dirOf(held(s, o), s[o + F.face]) > 3; if (plain && chain[s[o + F.auto]] === m.ix && chain[s[o + F.auto] + 1] != null && !air) { const n = s[o + F.auto] + 1; begin(w, i, chain[n], 2); s[o + F.auto] = n; return true }
  const ix = pick(w, i, air); if (ix < 0) return false; const n = c.list[ix]; if (n.kind === 'sys' || n.kind === 'th') return false
  const ok = m.cant ? m.cant.has(n.kind) || m.cant.has(n.name) : m.kind !== 'su' && RANK[n.kind] > RANK[m.kind]; if (!ok) return false; begin(w, i, ix, HOW); return true
}

// ---------------------------------------------------------------- moving about
function jump(w, i, quick) { const s = w.s, o = FB(i), h = held(s, o), f = s[o + F.face]; setState(w, i, ST.PREJ, quick ? 2 : w.c[i].stats.prej); s[o + F.a] = fwd(h, f) ? 1 : back(h, f) ? -1 : 0; s[o + F.vx] = 0; s[o + F.con] = 0 }
function hop(w, i) { const s = w.s, o = FB(i); if (held(s, o) & I.U) { jump(w, i, false); return true } return false }
function neutral(w, i, inp) {
  const s = w.s, o = FB(i), c = w.c[i].stats, f = s[o + F.face], st = s[o + F.st]; s[o + F.vx] = 0; s[o + F.vy] = 0; s[o + F.y] = 0; if (tryMove(w, i, false)) return; const tp = taps(s, o)
  if (tp > 0) { setState(w, i, ST.DASH, c.dashT); s[o + F.bD] = 0; w.emit('dash', i, s[o + F.x], 0, 1); return } if (tp < 0) { setState(w, i, ST.BDASH, c.bdashT); s[o + F.bD] = 0; s[o + F.inv] = 5; s[o + F.tinv] = 9; w.emit('dash', i, s[o + F.x], 0, -1); return }
  if (inp & I.U) { jump(w, i, false); return } const n = inp & I.D ? ST.CROUCH : fwd(inp, f) ? ST.WALKF : back(inp, f) ? ST.WALKB : ST.IDLE; if (n !== st) setState(w, i, n)
  if (n === ST.WALKF) { s[o + F.x] += c.walkF * f; if (s[o + F.t] % 24 === 23) gain(s, o, 1) } else if (n === ST.WALKB) s[o + F.x] -= c.walkB * f
}
const rest = (w, i, inp) => { calm(w.s, FB(i)); setState(w, i, ST.IDLE); neutral(w, i, inp) }
function fly(w, i, g) { const s = w.s, o = FB(i); s[o + F.x] += s[o + F.vx]; s[o + F.y] += s[o + F.vy]; s[o + F.vy] -= w.has(2) ? idiv(g * 11, 20) : g; if (s[o + F.y] <= 0 && s[o + F.vy] < 0) { s[o + F.y] = 0; return true } return false }
function land(w, i, dur) { const s = w.s, o = FB(i); setState(w, i, ST.LAND, dur); s[o + F.vx] = s[o + F.vy] = 0; s[o + F.con] = 0; w.emit('land', i, s[o + F.x], 0, dur) }

export function act(w, i, live) {
  const s = w.s, o = FB(i), c = w.c[i].stats, inp = live ? held(s, o) : 0, st = s[o + F.st], t = ++s[o + F.t]
  if (!live) spend(s, o); if (s[o + F.inv] > 0) s[o + F.inv]--; if (s[o + F.tinv] > 0) s[o + F.tinv]--; if (s[o + F.cross] > 0) s[o + F.cross]--; if (s[o + F.con]) s[o + F.conT]++; if (s[o + F.hurtT] > 0) s[o + F.hurtT]--
  if (s[o + F.kb]) { s[o + F.x] += s[o + F.kb]; s[o + F.kb] = idiv(s[o + F.kb] * 7, 8); if (Math.abs(s[o + F.kb]) < 40) s[o + F.kb] = 0 }
  switch (st) {
    case ST.IDLE: case ST.WALKF: case ST.WALKB: case ST.CROUCH: calm(s, o); neutral(w, i, inp); break
    case ST.PREJ: if (s[o + F.bF] > 0 && s[o + F.bS] > 0 && tryMove(w, i, false)) break; if (t >= s[o + F.dur]) { const d = s[o + F.a]; setState(w, i, ST.AIR); s[o + F.vy] = c.jy; s[o + F.vx] = c.jx * d * s[o + F.face]; s[o + F.y] = 1; s[o + F.air] = c.airActs; w.emit('jump', i, s[o + F.x], 0, d) } break
    case ST.AIR: if (fly(w, i, c.g)) { land(w, i, 3); break } if (tryMove(w, i, true)) break; if (s[o + F.air] > 0 && t > 4 && c.adashV) { const d = taps(s, o); if (d) { s[o + F.air]--; setState(w, i, ST.ADASH, d > 0 ? 15 : 13); s[o + F.vx] = c.adashV * d * s[o + F.face]; s[o + F.vy] = 0; s[o + F.a] = d; w.emit('airdash', i, s[o + F.x], s[o + F.y], d) } } break
    case ST.ADASH: s[o + F.x] += s[o + F.vx]; if (t > 4 && tryMove(w, i, true)) break; if (t >= s[o + F.dur]) { setState(w, i, ST.AIR); s[o + F.vx] = idiv(s[o + F.vx], 2) } break
    case ST.LAND: if (t >= s[o + F.dur]) rest(w, i, inp); break
    case ST.DASH: { const n = s[o + F.dur], k = c.dash2 && t >= n - 3 && fwd(inp, s[o + F.face]); if (k) s[o + F.t] = n - 4; s[o + F.x] += s[o + F.face] * (t < 3 ? idiv(c.dashV, 2) : t > n - 4 && !k ? idiv(c.dashV, 3) : c.dashV); if (t > 6 && (tryMove(w, i, false) || hop(w, i))) break; if (t >= n) rest(w, i, inp); break }
    case ST.BDASH: { const n = s[o + F.dur]; if (t < n - 6) s[o + F.x] -= s[o + F.face] * (t < 9 ? c.bdashV : idiv(c.bdashV, 2)); s[o + F.y] = t < n - 7 ? Math.max(0, t * (n - 7 - t) * 26) : 0; if (t >= n) rest(w, i, inp); break }
    case ST.FCAN: { const air = s[o + F.y] > 0; if (air) { if (fly(w, i, c.g)) { land(w, i, 3); break } if (t > 3 && tryMove(w, i, true)) break; if (t >= s[o + F.dur]) setState(w, i, ST.AIR); break } s[o + F.x] += s[o + F.vx]; if (t > 8) s[o + F.vx] = idiv(s[o + F.vx] * 3, 4); if (t > 4 && (tryMove(w, i, false) || hop(w, i))) break; if (t >= s[o + F.dur]) rest(w, i, inp); break }
    case ST.MOVE: move(w, i, inp, live); break
    case ST.GUARD: case ST.GUARDC: if (tryBreak(w, i)) break; s[o + F.st] = inp & I.D ? ST.GUARDC : ST.GUARD; if (--s[o + F.stun] <= 0) rest(w, i, inp); break
    case ST.REEL: case ST.REELC: if (tryBreak(w, i)) break; if (--s[o + F.stun] <= 0) rest(w, i, inp); break
    case ST.STAG: if (tryBreak(w, i)) break; if (--s[o + F.stun] <= 0) { if (s[o + F.b]) { setState(w, i, ST.DOWN, 24); s[o + F.kd] = KD.SOFT; s[o + F.inv] = 2 } else rest(w, i, inp) } break
    case ST.JUG: juggle(w, i); break
    case ST.DOWN: s[o + F.vx] = 0; if (s[o + F.hp] <= 0) { setState(w, i, ST.DEAD); break } if (s[o + F.kd] === KD.SOFT && t > 4 && t < 14 && (s[o + F.bL] | s[o + F.bM] | s[o + F.bH] | (inp & I.U))) { s[o + F.b] = back(inp, s[o + F.face]) ? -1 : 0; setState(w, i, ST.RISE, 18); break } if (t >= s[o + F.dur]) { s[o + F.b] = 0; setState(w, i, ST.RISE, 18) } break
    case ST.RISE: if (s[o + F.b]) s[o + F.x] -= s[o + F.face] * 5 * SUB; if (t >= s[o + F.dur]) { s[o + F.tinv] = 7; rest(w, i, inp) } break
    case ST.HELD: { const q = FB(1 - i); if (s[q + F.st] !== ST.MOVE || !moveAt(w, 1 - i)?.script) { setState(w, i, ST.JUG); s[o + F.stun] = 20; s[o + F.vic] = -1; s[o + F.y] = Math.max(1, s[o + F.y]) } break }
    case ST.TECH: if (t >= s[o + F.dur]) rest(w, i, inp); break
    default: break
  }
}
function move(w, i, inp, live) {
  const s = w.s, o = FB(i), m = moveAt(w, i), c = w.c[i].stats, t = s[o + F.t]
  if (live && !m.script && (tryFlash(w, i) || tryCancel(w, i, m))) return
  if (t > m.total) { if (s[o + F.y] > 0) { setState(w, i, ST.AIR); s[o + F.air] = 0; if (m.kind === 'sys') s[o + F.vx] = 0 } else rest(w, i, inp); return }
  frame(w, i, m); if (s[o + F.st] !== ST.MOVE || s[o + F.mv] !== m.ix) return
  const g = m.grav ?? c.g; if (s[o + F.y] > 0 || s[o + F.vy] > 0) { if (m.drift) s[o + F.x] += s[o + F.face] * ((fwd(inp, s[o + F.face]) ? 1 : 0) - (back(inp, s[o + F.face]) ? 1 : 0)) * 3 * SUB; if (fly(w, i, g)) { if (m.air) { land(w, i, m.land); return } s[o + F.vx] = 0; s[o + F.vy] = 0; w.emit('land', i, s[o + F.x], 0, 9) } } else s[o + F.x] += s[o + F.vx]
}
function juggle(w, i) {
  const s = w.s, o = FB(i), t = s[o + F.t]; if (s[o + F.hp] > 0 && t > 2 && tryBreak(w, i)) return
  const g = 150 + Math.min(14, s[o + F.hitN]) * 9, wall = 640 * SUB - w.c[i].stats.half - SUB; if (s[o + F.stun] > 0) s[o + F.stun]--
  if (s[o + F.wb] === 1 && Math.abs(s[o + F.x]) >= wall) { s[o + F.wb] = 2; s[o + F.vx] = -idiv(s[o + F.vx], 4); s[o + F.vy] = 8 * SUB; s[o + F.stop] = 9; s[FB(1 - i) + F.stop] = Math.max(s[FB(1 - i) + F.stop], 5); w.emit('wall', i, s[o + F.x], s[o + F.y] + 60 * SUB, s[o + F.x] > 0 ? 1 : -1); return }
  if (fly(w, i, g)) {
    if (s[o + F.gb] === 1) { s[o + F.gb] = 2; s[o + F.vy] = 9 * SUB; s[o + F.y] = 1; s[o + F.vx] = idiv(s[o + F.vx], 2); w.emit('down', i, s[o + F.x], 0, 2); return }
    w.emit('down', i, s[o + F.x], 0, s[o + F.hp] <= 0 ? 3 : 1); s[o + F.vx] = 0; if (s[o + F.hp] <= 0) { setState(w, i, ST.DEAD); return } if (!s[o + F.kd]) { setState(w, i, ST.LAND, 6); return } setState(w, i, ST.DOWN, s[o + F.kd] === KD.HARD ? 40 : 24); return
  }
  // a plain hit in the air lets them flip out; a launch does not
  if (!s[o + F.kd] && s[o + F.stun] <= 0 && s[o + F.hp] > 0) { calm(s, o); setState(w, i, ST.AIR); s[o + F.air] = 0; s[o + F.inv] = 6 }
}
