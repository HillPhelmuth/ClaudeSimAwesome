// A computer opponent that only ever presses buttons. It sees the other player late, like a person does, and makes mistakes.
import { BAR, BREAK, F, FB, G, HURT, NEUTRAL, P, PB, PH, SHOTS, ST, SUB, idiv } from './state.js'
import { I } from './input.js'

// level 1..9:        1    2    3    4    5    6    7    8    9
const delay = [0, 34, 30, 26, 23, 20, 18, 16, 14, 12], guard = [0, 22, 36, 48, 60, 70, 78, 84, 90, 94], parry = [0, 0, 0, 3, 5, 8, 12, 16, 22, 28], skill = [0, 12, 25, 40, 55, 68, 80, 88, 95, 99], nerve = [0, 30, 40, 50, 58, 64, 70, 76, 82, 88], idle = [0, 34, 26, 18, 12, 8, 5, 3, 1, 0]
const D = { 5: 0, 2: I.D, 6: 'f', 4: 'b' }
// the buttons for a named move, as [direction, buttons]
export function press(n, face) {
  const f = face > 0 ? I.R : I.L, b = face > 0 ? I.L : I.R, dir = (d) => (d === 'f' ? f : d === 'b' ? b : d); const two = { su1: I.FL | I.SP, su3: I.FL | I.SP | I.D, jsu1: I.FL | I.SP, throw: I.TH, thB: I.TH | b, cthrow: I.TH, parry: I.FL, cancel: I.FL, break: I.FL | I.SP, walkF: f, walkB: b, dash: I.DA, bdash: I.DA | b, jumpF: I.U | f, jumpU: I.U, jumpB: I.U | b, crouch: I.D, wait: 0, guard: b, guardL: b | I.D }[n]; if (two != null) return two
  const ex = n.endsWith('+'), m = n.replace('+', '').replace(/^t(?=\d)/, '').replace(/S[bcx]+$/, 'S'), k = { L: I.LT, M: I.MD, H: I.HV, S: I.SP }[m.at(-1)] | (ex ? I.HV : 0); if (m[0] === 'j') return k | (m[1] === '2' ? I.D : 0); return dir(D[m[0]] ?? 0) | k
}
// how far in front a move can touch, body to body, travel included; 999 for anything that is not about range
const REACH = new WeakMap()
export function reach(w, i, n) {
  let M = REACH.get(w.c[i]); if (!M) REACH.set(w.c[i], (M = new Map())); const c = w.c[i]; if (M.has(n)) return M.get(n); const m = c.list[c.ix[n]]; let r = 999
  if (m && !m.air && !m.shots.length && !m.warp && (m.hits.length || m.grab)) { const at = m.hits[0]?.at ?? m.s; let x = 0, v = 0; for (let t = 1; t <= at; t++) { for (const k of m.vel) if (k[0] === t && k[1] != null) v = k[1]; x += v } r = m.grab ? m.grab.range + x - c.stats.half : 0; for (const h of m.hits.slice(0, 1)) for (const b of w.b[i].moves[m.ix].hit[h.id]?.[h.at - 1] ?? []) r = Math.max(r, b[2] + x - c.stats.half); r = idiv(r, SUB) }
  M.set(n, r); return r
}
export class Brain {
  constructor(level, seed, data) { this.lv = Math.max(1, Math.min(9, level)); this.s = seed | 0 || 9; this.d = data; this.q = []; this.seen = []; this.plan = null; this.hold = 0; this.think = 0; this.guardT = 0; this.last = 0; this.rep = 0 }
  r(n) { let x = this.s; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; this.s = x | 0 || 1; return (x >>> 0) % n }
  chance(p) { return this.r(100) < p }
  choose(t) { const L = Object.entries(t); let sum = 0; for (const [, w] of L) sum += w; let k = this.r(Math.max(1, sum)); for (const [n, w] of L) { if (k < w) return n; k -= w } return L[0][0] }
  // called once a frame; returns an input. Letting go of a direction and pressing it again reads as a double tap, so a
  // walk that stutters would turn into a dash nobody asked for: brush through the diagonal first, which is not a tap
  act(w, i) {
    const v = this.move(w, i), f = v & (I.L | I.R), pure = f && !(v & (I.U | I.D)); this.tick = (this.tick ?? 0) + 1; let out = v
    if (pure && !(v & I.DA) && this.was !== f && this.ago?.[f] > this.tick - 16) out = v | I.D
    if (this.was && this.was !== f) (this.ago ??= {})[this.was] = this.tick
    this.was = out === v ? (pure ? f : 0) : f; return out
  }
  move(w, i) {
    const s = w.s, o = FB(i), q = FB(1 - i), lv = this.lv, face = s[o + F.face]; this.seen.push([s[q + F.st], s[q + F.mv], s[q + F.t], s[q + F.x], s[q + F.y], s[q + F.vy], s[q + F.stop]]); if (this.seen.length > 40) this.seen.shift(); if (s[G.phase] !== PH.FIGHT) { this.q.length = 0; this.plan = null; return 0 }
    const st = s[o + F.st], dist = idiv(Math.abs(s[q + F.x] - s[o + F.x]), SUB) - idiv(w.c[i].stats.half + w.c[1 - i].stats.half, SUB), past = this.seen[Math.max(0, this.seen.length - 1 - delay[lv])], [ost, omv, ot] = past, om = omv >= 0 ? w.c[1 - i].list[omv] : null, m = s[o + F.mv] >= 0 ? w.c[i].list[s[o + F.mv]] : null, D = this.d, out = (n) => press(n, face), away = out('walkB')
    // caught: hold on, break out, or slip a throw
    if (st === ST.HELD) return s[FB(1 - i) + F.t] > 3 && !this.tried && ((this.tried = true), this.chance(skill[lv] * 0.5)) ? I.TH : 0; this.tried = false
    if (HURT.has(st)) { this.plan = null; this.q.length = 0; if (s[o + F.brk] >= BREAK && s[o + F.hitN] === 3 && s[o + F.t] === 1 && this.chance(lv * 7) && (s[o + F.hp] < 500 || s[o + F.hitD] > 160)) return out('break'); return s[o + F.y] > 0 ? 0 : away }
    if (st === ST.GUARD || st === ST.GUARDC) { this.guardT = 14; const low = om?.hits.length && om.hits.some((h) => h.guard === 1), high = om?.hits.some((h) => h.guard === 2); if (s[o + F.stun] <= 2 && this.last !== 1 && this.chance(3 + lv)) { this.last = 1; return D.reversal && this.chance(60) ? out(D.reversal) : out('parry') } if (s[o + F.stun] > 6) this.last = 0; return high && this.chance(guard[lv]) ? away : low || this.chance(70) ? away | I.D : away }
    if (st === ST.DOWN) return this.chance(30) ? I.LT : 0
    // carrying out a combo: the next button goes in only once the last one has touched
    if (this.plan) { const r = this.combo(w, i, m, st, out); if (r != null) return r }
    if (this.q.length) { const a = this.q[0]; if (--a[1] <= 0) this.q.shift(); return typeof a[0] === 'string' ? out(a[0]) : a[0] }
    if (!NEUTRAL.has(st) && st !== ST.AIR && st !== ST.LAND) return st === ST.MOVE ? 0 : 0
    if (st === ST.AIR) { if (w.c[i].stats.adashV && s[o + F.air] > 0 && s[o + F.t] > 7 && dist > 90 && s[o + F.vx] * face >= 0 && this.chance(skill[lv] * 0.12)) return out('dash'); if (s[o + F.vy] < -SUB && dist < 80 && s[o + F.y] < 130 * SUB && s[o + F.y] > 40 * SUB) { const a = D.jump ?? ['jH', 'jM']; this.plan = { L: [a[this.r(a.length)], ...(D.landing ?? ['5M', '5H', D.ender ?? '6S'])], k: 0, wait: 0 }; return out(this.plan.L[0]) } return 0 }

    const threat = om && ost === ST.MOVE && (om.hits.length > 0 || om.grab) && ot <= (om.hits.at(-1)?.to ?? om.s + om.a) + 2 && dist < 190, near = this.incoming(w, i), shot = near.n, rec = om && ost === ST.MOVE && ot > (om.hits.at(-1)?.to ?? om.shots[0]?.at ?? 0) && om.total - ot > 6
    // something is flying in: swat it if it can be swatted, otherwise barge through, jump, parry or block, and keep closing the gap
    if (shot > 0 && shot < 60 && near.age >= delay[lv]) {
      const S = w.c[i].stats, leap = (near.v + S.jx) * (S.prej + idiv(S.jy, S.g)), sw = D.swat ?? ['2M', 10]
      if (this.shotId !== near.id) { this.shotId = near.id; const x = this.r(100); this.ans = !this.chance(20 + skill[lv] * 0.8) ? 'none' : near.soft ? 'swat' : D.barge && dist < 230 && x < 45 ? 'barge' : x < 58 && dist > 70 && near.dx > leap * 0.6 ? 'over' : x < 58 + parry[lv] * 1.6 ? 'parry' : 'block' }
      if (this.ans === 'done' && shot <= 7 && !near.soft) { if (this.dealt !== near.id * 8 + near.hits) { this.dealt = near.id * 8 + near.hits; this.ans2 = this.chance(guard[lv]) } if (this.ans2) return away | I.D } // it is still coming: a second hit, or a jump that fell short
      const A = this.ans; if (A === 'swat' && shot <= sw[1]) { this.ans = 'done'; return out(sw[0]) } if (A === 'barge' && shot <= 20) { this.ans = 'done'; return this.start(w, i, [D.barge], out) } if (A === 'over' && near.dx <= leap) { this.ans = 'done'; this.q = [[out('jumpF'), 4]]; return out('jumpF') } if (A === 'parry' && shot <= 4) { this.ans = 'done'; return out('parry') }
      if ((A === 'block' || A === 'over') && shot <= 6) { this.guardT = 4; return near.high ? away : away | I.D } if (shot > 8 && A !== 'none' && A !== 'done' && !threat && dist > 80) return out('walkF'); if (A !== 'none' && shot <= 8) return A !== 'swat' && A !== 'parry' ? away : 0
    }
    if (rec && dist < 130 && this.chance(skill[lv] * 0.4)) return this.start(w, i, dist < 70 ? D.punish ?? ['5M', '5H', '6S'] : ['2M', D.ender ?? '6S'], out)
    if (threat && ost === ST.MOVE) { if (om.grab && dist < 90 && this.chance(skill[lv] * 0.4)) return out(this.chance(50) ? 'jumpB' : 'bdash'); if (this.tid !== omv * 100 + (past[6] > 0 ? 1 : 0)) { this.tid = omv * 100 + (past[6] > 0 ? 1 : 0); this.gd = this.chance(guard[lv]); if (this.chance(parry[lv]) && om.kind !== 'th') { this.q = [[0, 6]]; return out('parry') } } if (this.gd) { this.guardT = 8; const hi = om.hits.some((h) => h.guard === 2) || om.air; return hi && this.chance(guard[lv]) ? away : away | I.D } }
    if (this.guardT > 0) { this.guardT--; if (this.chance(80)) return away | (this.chance(60) ? I.D : 0) }
    if (past[4] > 50 * SUB && past[5] < 3 * SUB && dist < 125 && ost !== ST.JUG) { if (this.tair !== 1) { this.tair = 1; if (this.chance(skill[lv] * 0.75)) { const a = D.anti ?? ['2H']; return this.start(w, i, [a[this.r(a.length)]], out) } } return this.chance(guard[lv]) ? away : 0 } this.tair = 0
    if (ost === ST.DOWN || ost === ST.RISE) { if (dist > 95) return out('walkF'); if (this.wk !== 1) { this.wk = 1; const x = this.r(100); if (x < 20) return away; if (x < 38 && D.oki) { this.plan = { L: [D.oki], k: 0, wait: 0 }; return out(D.oki) } this.q = [[lv > 4 && this.chance(guard[lv] * 0.6) ? away | I.D : 0, 6 + this.r(16)]] } return 0 } this.wk = 0
    if (this.think-- > 0) return this.hold; const z = dist < (D.near ?? 75) ? 'N' : dist < (D.mid ?? 190) ? 'M' : 'F', T = { ...D[z] }, mt = s[o + F.meter]; if (z !== 'F' && (mt >= BAR * 3 || (mt >= BAR && s[q + F.hp] < 280)) && this.chance(4 + lv)) return this.start(w, i, [mt >= BAR * 3 && this.chance(60) ? 'su3' : 'su1'], out)
    if (!this.chance(nerve[lv]) && idle[lv] > 0) { this.hold = this.chance(50 + (lv > 4 && dist < 200 ? 35 : 0)) ? away : 0; this.think = 4 + this.r(idle[lv] + 4); return this.hold }
    if (near.n && near.n < 50 && near.age >= delay[lv] && this.chance(skill[lv])) { delete T.dash; T.walkF = (T.walkF ?? 0) + 14 } // a dash cannot block
    let c = this.choose(T); if (c === this.lastC && this.chance(50)) c = this.choose(T); this.lastC = c
    switch (c) { case 'walkF': if (dist < 240 && this.chance(guard[lv] * 0.8)) { this.q = [['walkF', 4 + this.r(6)], [away | (this.chance(60) ? I.D : 0), 5 + this.r(7)]]; return out('walkF') } /* inside their range: step, block, step */ this.hold = out('walkF'); this.think = 8 + this.r(14); return this.hold; case 'walkB': this.hold = away; this.think = 7 + this.r(12); return this.hold; case 'guard': this.hold = away | I.D; this.think = 10 + this.r(16); return this.hold; case 'wait': this.hold = 0; this.think = 5 + this.r(12); return 0; case 'jumpF': case 'jumpB': case 'jumpU': this.q = [[out(c), 5]]; return out(c); case 'dash': case 'bdash': this.q = [[c === 'dash' ? 0 : away, 8]]; return out(c); case 'combo': return this.start(w, i, D.combos[this.r(D.combos.length)], out); default: return this.start(w, i, c.split('>'), out) }
  }
  start(w, i, L, out) { const s = w.s, sh = this.incoming(w, i).n, k = s[FB(i) + F.stance] ? `t${L[0]}` : L[0], R = reach(w, i, w.c[i].ix[k] != null ? k : L[0]), gap = idiv(Math.abs(s[FB(1 - i) + F.x] - s[FB(i) + F.x]) - w.c[0].stats.half - w.c[1].stats.half, SUB); if (gap > R + 4 && this.chance(skill[this.lv])) { const da = gap > R + 90 && !(sh && sh < 50); this.hold = out(da ? 'dash' : 'walkF'); this.think = da ? 0 : 5; if (da) this.q = [[0, 8]]; return this.hold } const n = Math.max(1, this.chance(skill[this.lv]) ? L.length : 1 + this.r(L.length)); this.plan = { L: L.slice(0, n), k: 0, wait: 0, x: L.length }; return out(L[0]) }
  combo(w, i, m, st, out) {
    const p = this.plan, s = w.s, o = FB(i); if (++p.wait > 95) { this.plan = null; return null } const next = p.L[p.k + 1]
    if (st !== ST.MOVE) { if (p.wait < 5 && !p.on) return NEUTRAL.has(st) && p.wait === 3 ? out(p.L[p.k]) : 0; if (next && p.k >= 0 && (st === ST.AIR || st === ST.PREJ) && next[0] === 'j' && p.on) { if (st === ST.AIR && s[o + F.t] > (p.air ?? 2)) { p.k++; p.wait = 0; p.on = false; return out(next) } return 0 } if (st === ST.FCAN && next && s[o + F.t] >= 5) { p.k++; p.wait = 0; p.on = false; return out(next) } if (next && p.on === 1 && NEUTRAL.has(st) && HURT.has(s[FB(1 - i) + F.st])) { p.k++; p.wait = 0; p.on = false; return out(next) } if (st === ST.LAND || st === ST.FCAN || st === ST.PREJ || (st === ST.AIR && s[o + F.vy] < 0 && p.on)) return 0; this.plan = null; return null }
    const con = s[o + F.con]; if (con === 3) { this.plan = null; return 0 } if (!con) return 0; p.on = con; if (!next) { if (con === 1 && !p.spent && s[o + F.meter] >= BAR && m && (m.kind === 'sp' || m.kind === 'H') && this.d.extend && this.chance(this.lv * 5)) { p.L.push('cancel', ...this.d.extend); p.spent = true; return 0 } if (con === 1 && m?.kind === 'sp' && !p.spent && s[o + F.meter] >= BAR * (s[FB(1 - i) + F.hp] < 330 ? 1 : 3) && this.chance(this.lv * 9)) { p.L.push(s[o + F.meter] >= 300 ? 'su3' : 'su1'); p.spent = true } return 0 }
    // blocked: finish the string only sometimes, otherwise stop somewhere safe
    if (con === 2 && p.k >= 0 && !p.dec) { p.dec = true; if (this.chance(35 + this.lv * 5)) { const safe = this.d.safe; if (safe && this.chance(55)) p.L = [...p.L.slice(0, p.k + 1), safe]; else { this.plan = null; this.guardT = 12; return 0 } } }
    if (next === 'jump') { if (!m?.jc || con !== 1) { p.L.splice(p.k + 1, 1); return 0 } p.k++; p.wait = 0; p.on = 1; p.air = 3; return out('jumpF') } if (s[o + F.stop] > 3 || s[o + F.conT] < 1) return 0; const n = p.L[p.k + 1]; if (!n) return 0; p.k++; p.wait = 0; p.on = false; p.dec = false; return out(n)
  }
  // frames until the nearest hostile projectile arrives, or 0
  incoming(w, i) { const s = w.s, o = FB(i), c = w.c[i].stats, mine = s[o + F.st] === ST.WALKF ? c.walkF : s[o + F.st] === ST.DASH ? c.dashV : 0, best = { n: 0, id: -1, soft: false, high: false, dx: 0, v: 0, age: 0, hits: 0 }; for (let k = 0; k < SHOTS; k++) { const p = PB(k), d = w.c[1 - i].shots[s[p + P.kind]]; if (!s[p + P.on] || s[p + P.own] === i || !s[p + P.vx] || s[p + P.y] > 230 * SUB) continue; const dx = s[o + F.x] - s[p + P.x]; if (dx > 0 !== s[p + P.vx] > 0) continue; const n = Math.max(1, idiv(Math.abs(dx) - idiv(d.w, 2) - c.half - 12 * SUB, Math.abs(s[p + P.vx]) + mine)); if (!best.n || n < best.n) { best.n = n; best.id = k + SHOTS * (s[G.frame] - s[p + P.t]); best.soft = !d.solid && !d.boom; best.high = s[p + P.y] > 150 * SUB; best.dx = Math.abs(dx); best.v = Math.abs(s[p + P.vx]); best.age = s[p + P.t]; best.hits = s[p + P.hits] } } return best }
}
