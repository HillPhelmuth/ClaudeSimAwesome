// One frame of the match. step() is the only way the state ever changes.
import { BAR, BARS, BREAK, F, FB, G, HALF, HB, HIST, MAXSEP, NEUTRAL, P, PB, PH, RULE, SECOND, SHOTS, ST, SUB, clamp, fresh, idiv } from './state.js'
import { I, age, record } from './input.js'
import { act, begin, face, setState } from './fighter.js'
import { collide } from './hit.js'
import { shots } from './shots.js'

const WALL = HALF * SUB, SEP = MAXSEP * SUB
export class World {
  // chars: compiled fighters, boxes: generated boxes for the same two
  constructor(chars, boxes, { seed = 1, rounds = 2, time = 99, rules = 0, hp = [100, 100], meter = [0, 0] } = {}) {
    this.c = chars; this.b = boxes; this.s = fresh(); this.ev = []; this.o = { hp, meter }
    const s = this.s; s[G.seed] = seed | 0 || 1; s[G.need] = rounds; s[G.rules] = rules; s[G.time0] = time * SECOND; for (let i = 0; i < 2; i++) { s[FB(i) + F.ch] = i; s[FB(i) + F.meter] = meter[i]; s[FB(i) + F.brk] = BREAK } this.reset(0)
  }
  has(r) { return (this.s[G.rules] & r) !== 0 }
  // put both fighters back on their marks for a new round
  reset(round) {
    const s = this.s; s[G.phase] = PH.INTRO; s[G.pt] = 0; s[G.timer] = s[G.time0]; s[G.round] = round; s[G.freeze] = 0; s[G.winner] = -1; s[G.wall] = 0
    for (let i = 0; i < 2; i++) {
      const o = FB(i), c = this.c[i], keep = { m: s[o + F.meter], b: s[o + F.brk], st: s[o + F.stance] }; for (let k = 1; k < HB; k++) s[o + k] = 0; for (let k = 0; k < HIST; k++) s[o + HB + k] = 0
      s[o + F.x] = (i ? 118 : -118) * SUB; s[o + F.face] = i ? -1 : 1; s[o + F.hp] = this.has(RULE.ONEHIT) ? 1 : idiv(c.stats.hp * this.o.hp[i], 100); s[o + F.meter] = keep.m; s[o + F.brk] = keep.b; s[o + F.mv] = -1; s[o + F.vic] = -1; s[o + F.stance] = keep.st
    }
    for (let k = 0; k < SHOTS; k++) s[PB(k) + P.on] = 0
  }
  emit(type, who, x, y, a = 0, b = 0) { this.ev.push({ f: this.s[G.frame], type, who, x: x / SUB, y: y / SUB, a, b }) }
  save(to) { if (to) { to.set(this.s); return to } return this.s.slice() }
  load(from) { this.s.set(from) }

  step(in0, in1) {
    const s = this.s; this.ev.length = 0; s[G.frame]++; record(s, FB(0), in0); record(s, FB(1), in1)
    const ph = s[G.phase]
    if (ph === PH.DONE) { s[G.pt]++; return }
    // the last blow plays out at half speed
    if (ph === PH.KO && s[G.pt] < 70 && s[G.pt] > 0 && (s[G.frame] & 1)) { s[G.pt]++; return }
    if (s[G.freeze] > 0) { s[G.freeze]--; return }
    s[G.pt]++; if (ph === PH.INTRO) this.intro(in0, in1); else if (ph === PH.OVER) { if (this.over()) return }
    const fight = s[G.phase] === PH.FIGHT
    for (let i = 0; i < 2; i++) { const o = FB(i); if (s[o + F.stop] > 0) { s[o + F.stop]--; continue } face(this, i); act(this, i, fight); age(s, o); if (s[G.freeze] > 0) { this.bounds(); return } }
    shots(this); this.bounds(); if (fight || ph === PH.KO) collide(this); this.bounds()
    if (fight) this.referee()
    else if (s[G.phase] === PH.KO && s[G.pt] > 110 && this.settled()) this.close()
  }
  intro(a, b) {
    const s = this.s, first = s[G.round] === 0, len = first ? 150 : 84; if (s[G.pt] === 1) this.emit('ready', -1, 0, 0, s[G.round], s[G.w0] === s[G.need] - 1 && s[G.w1] === s[G.need] - 1 ? 1 : 0)
    if (this.has(RULE.TRAIN) || (first && s[G.pt] > 30 && ((a | b) & (I.LT | I.TH)) && s[G.pt] < len - 40 && !this.has(RULE.BOSS))) s[G.pt] = Math.max(s[G.pt], this.has(RULE.TRAIN) ? len : len - 40)
    if (s[G.pt] >= len) { s[G.phase] = PH.FIGHT; s[G.pt] = 0; this.emit('fight', -1, 0, 0) }
  }
  referee() {
    const s = this.s, a = FB(0), b = FB(1), h0 = s[a + F.hp], h1 = s[b + F.hp]
    if (this.has(RULE.METER)) for (const o of [a, b]) s[o + F.meter] = Math.min(BAR * BARS, s[o + F.meter] + 1)
    if (this.has(RULE.BOSS)) { if (s[G.pt] % 6 === 0) s[b + F.meter] = Math.min(BAR * BARS, s[b + F.meter] + 1); if (s[G.pt] % 420 === 419) { s[b + F.arm] = 2; this.emit('armorup', 1, s[b + F.x], s[b + F.y]) } }
    if (this.has(RULE.TRAIN)) return
    if (!this.has(RULE.NOTIME) && s[G.timer] > 0 && --s[G.timer] % SECOND === 0 && s[G.timer] <= 10 * SECOND && s[G.timer] > 0) this.emit('tick', -1, 0, 0, s[G.timer] / SECOND)
    const out = h0 <= 0 || h1 <= 0; if (!out && (s[G.timer] > 0 || this.has(RULE.NOTIME))) return
    // compare as percentages so big fighters gain nothing from a timeout
    const p0 = idiv(h0 * 10000, this.c[0].stats.hp), p1 = idiv(h1 * 10000, this.c[1].stats.hp), w = p0 === p1 || (h0 <= 0 && h1 <= 0) ? 2 : p0 > p1 ? 0 : 1; s[G.winner] = w; s[G.phase] = PH.KO; s[G.pt] = 0; const l = w === 0 ? b : a
    if (out && w < 2) { const x = s[l + F.x]; s[G.wall] = Math.abs(x) > WALL - 190 * SUB ? (x > 0 ? 1 : -1) : 0 }
    this.emit(out ? 'ko' : 'timeup', w, s[l + F.x], s[l + F.y] + 90 * SUB, w === 2 ? 1 : 0, w < 2 && s[(w ? b : a) + F.hp] >= idiv(this.c[w].stats.hp * this.o.hp[w], 100) ? 1 : 0)
  }
  settled() { const s = this.s; for (let i = 0; i < 2; i++) { const o = FB(i), dead = s[o + F.hp] <= 0; if (s[o + F.stop] > 0 || s[o + F.y] > 0) return false; if (dead ? s[o + F.st] !== ST.DEAD : !NEUTRAL.has(s[o + F.st]) && s[o + F.st] !== ST.LAND) return s[G.pt] > 400 } return true }
  // the round is decided: score it and let the winner celebrate
  close() {
    const s = this.s, w = s[G.winner]; s[G.phase] = PH.OVER; s[G.pt] = 0; if (w !== 1) s[G.w0]++; if (w !== 0) s[G.w1]++
    if (s[G.w0] >= s[G.need] && s[G.w1] >= s[G.need]) { if (s[G.round] < 8) { s[G.w0] = s[G.w1] = s[G.need] - 1 } } for (let i = 0; i < 2; i++) if (w === i) setState(this, i, ST.WIN, 999)
    // losing a round refills the Break gauge, a lifeline for whoever is behind
    for (let i = 0; i < 2; i++) if (w !== i) s[FB(i) + F.brk] = BREAK
    if (s[G.wall]) { s[G.area] = 1; this.emit('smash', -1, s[G.wall] * WALL, 100 * SUB, s[G.wall]) } this.emit('win', w, 0, 0, s[G.w0] >= s[G.need] || s[G.w1] >= s[G.need] ? 1 : 0)
  }
  over() { const s = this.s, end = s[G.w0] >= s[G.need] || s[G.w1] >= s[G.need]; if (s[G.pt] < (end ? 170 : 130)) return false; if (end) { s[G.phase] = PH.DONE; s[G.pt] = 0; s[G.winner] = s[G.w0] > s[G.w1] ? 0 : 1; this.emit('done', s[G.winner], 0, 0); return true } this.reset(s[G.round] + 1); return true }

  // walls, the invisible elastic between the fighters, and bodies that cannot overlap
  bounds() {
    const s = this.s, a = FB(0), b = FB(1), A = this.c[0].stats, B = this.c[1].stats, wall = (o, c) => { const m = WALL - c.half; s[o + F.x] = clamp(s[o + F.x], -m, m) }
    wall(a, A); wall(b, B); const gone = (o) => s[o + F.st] === ST.HELD || s[o + F.st] === ST.DOWN || s[o + F.st] === ST.DEAD || s[o + F.cross] > 0, free = !gone(a) && !gone(b)
    if (free) {
      // a jumping body only collides near its feet, so jumps can cross over
      const ya = s[a + F.y], yb = s[b + F.y], up = ya > 0 || yb > 0, ha = up ? idiv(this.tall(0) * 2, 5) : this.tall(0), hb = up ? idiv(this.tall(1) * 2, 5) : this.tall(1); if (ya < yb + hb && yb < ya + ha) {
        const dx = s[b + F.x] - s[a + F.x], need = A.half + B.half, over = need - Math.abs(dx); if (over > 0) { const d = dx > 0 || (dx === 0 && s[a + F.face] > 0) ? 1 : -1, k = Math.max(1, idiv(over, 2)); s[a + F.x] -= d * k; s[b + F.x] += d * (over - k); const xa = s[a + F.x], xb = s[b + F.x]; wall(a, A); wall(b, B); s[b + F.x] += s[a + F.x] - xa; s[a + F.x] += s[b + F.x] - xb; wall(a, A); wall(b, B) }
      }
    }
    const d = s[b + F.x] - s[a + F.x]; if (Math.abs(d) > SEP) { const e = Math.abs(d) - SEP, g = d > 0 ? 1 : -1, ma = Math.abs(s[a + F.vx]) > 0 || s[a + F.st] === ST.WALKB || s[a + F.st] === ST.BDASH, mb = Math.abs(s[b + F.vx]) > 0 || s[b + F.st] === ST.WALKB || s[b + F.st] === ST.BDASH; const k = ma && !mb ? e : mb && !ma ? 0 : idiv(e, 2); s[a + F.x] += g * k; s[b + F.x] -= g * (e - k) }
  }
  tall(i) { const s = this.s, o = FB(i), st = s[o + F.st], h = this.c[i].stats.tall; return st === ST.CROUCH || st === ST.GUARDC || st === ST.REELC ? idiv(h * 2, 3) : st === ST.JUG ? idiv(h, 2) : h }
  begin(i, name) { begin(this, i, this.c[i].ix[name]) }
}
