// Shows one match. Reads the simulation, never writes to it, so it can be handed any frame: live, rolled back or replayed.
import { Actor } from './actor.js'
import { Fx } from './fx.js'
import { Stage, rgb } from './stage.js'
import { SHOTS } from './looks/index.js'
import { F, FB, G, HALF, P, PB, PH, RULE, SHOTS as NSHOT, ST, SUB } from '../sim/state.js'
import { MAT } from './ink.js'
import { DEBRIS } from './props.js'

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), RANKS = { L: 0.25, M: 0.55, H: 1, cmd: 0.8, sp: 0.95, su: 1.25, sys: 0.6, th: 0.9 }
export class FightView {
  constructor(engine, sound, opts) { this.e = engine; this.s = sound; this.o = opts; this.fx = new Fx(engine.scene); this.actors = []; this.stage = null; this.hud = () => {}; this.cam = { x: 0, y: 190, z: 1, roll: 0 }; this.trauma = 0; this.cut = null; this.boxes = false; this.over = null }
  setup(w, ids, pals, stage) {
    for (const a of this.actors) a.remove(this.e.scene); this.actors = ids.map((id, i) => new Actor(i, id, pals[i])); if (ids[0] === ids[1] && pals[0] === pals[1]) this.actors[1].pal = pals[0] + 1; for (const a of this.actors) a.add(this.e.scene); this.w = w; if (this.stage?.id !== stage) { this.stage?.dispose(); this.stage = new Stage(this.e.scene, stage, { detail: this.o.quality === 'low' ? 0.5 : 1 }) } this.stage.set(0); this.fx.clear(); this.options(); this.relight(); this.cam = { x: 0, y: 200, z: 1.25, roll: 0 }; this.trauma = 0; this.introT = 0; this.boss = w.has(RULE.BOSS)
    const g = this.actors[1].mat.uniforms; g.uGhost.value = this.boss ? 1 : 0; for (const a of this.actors) a.big = w.has(RULE.BIGHEAD)
  }
  // swap the scenery under whoever is already there
  place(stage) { if (this.stage?.id === stage) return; this.stage?.dispose(); this.stage = new Stage(this.e.scene, stage, { detail: this.o.quality === 'low' ? 0.5 : 1 }); this.fx.clear(); this.relight() }
  options() { this.fx.blood = !!this.o.blood; this.calm = !!this.o.calm; for (const a of this.actors) a.calm = this.calm }
  relight() { const L = this.stage.look; for (const m of [...this.actors.map((a) => a.mat), this.fx.under.mat, this.fx.over.mat]) { const u = m.uniforms; u.uKey.value.set(...(L.key ?? [1.05, 1, 0.96])); u.uShadeC.value.set(...(L.shade ?? [0.42, 0.36, 0.62])); u.uRim.value.set(...(L.rim ?? [0.9, 0.95, 1.1])); u.uL.value.set(...(L.light ?? [0.42, 0.68, 0.6])).normalize() } for (const a of this.actors) a.shMat.uniforms.uC.value.set(...(L.shadow ?? [0.02, 0.02, 0.05])); const U = this.e.mOut.uniforms; U.uTint.value.set(...(L.tint ?? [1, 1, 1])); U.uSat.value = L.sat ?? 1.08 }
  shake(k) { this.trauma = Math.min(1.4, this.trauma + k * (this.calm ? 0.25 : 1)) }
  impact(mode, n, col) { if (this.calm) return; const f = this.e.fx; f.impact = mode; f.impactT = n; if (col) { const c = rgb(col); this.e.mOut.uniforms.uImpC.value.set(c[0] / 255, c[1] / 255, c[2] / 255) } }
  wave(x, y, k) { const [u, v] = this.e.toScreen(x, y); this.e.mOut.uniforms.uWave.value.set(u, v, 0); this.e.fx.wave = 0; this.e.fx.waveK = k * (this.calm ? 0.3 : 1) }
  focus(x, y) { const [u, v] = this.e.toScreen(x, y); this.e.mOut.uniforms.uC.value.set(u, v) }

  event(e) {
    const { fx, s, w } = this, A = this.actors[e.who], B = this.actors[1 - e.who], cx = clamp(e.x / 500, -0.8, 0.8), say = (t, d) => this.hud(t, { who: e.who, ...d }), h = e.hit, pw = h ? RANKS[h.lv] ?? 0.6 : 0
    switch (e.type) {
      case 'hit': {
        const ch = e.b & 1, pun = e.b & 2, ko = e.b & 4, k = pw + (ch ? 0.3 : 0) + (ko ? 0.5 : 0), kind = h.fx; fx.impact(e.x, e.y, e.dir, k, kind, k > 0.95); if (B.prop) this.chips(e.x, e.y, B.prop.kind, 3 + k * 6); else if (k > 0.5 && kind !== 'water') fx.bleed(e.x, e.y, e.dir, k * (ko ? 1.5 : 0.8)); B.hit(e.x - e.dir * 20, e.y + 20, 0.8 + k * 0.9, k > 0.5 ? '#ffffff' : null); A.hit(e.x, e.y, 0.5 + k * 0.6); this.stage.flash(e.x, e.y, 0.7 + k); this.shake(0.12 + k * 0.42); this.e.fx.ab = (0.004 + k * 0.012) * (this.calm ? 0.3 : 1); this.focus(e.x, e.y); if (k >= 1) { this.wave(e.x, e.y, 0.012 + k * 0.014); this.impact(ch || ko ? 2 : 1, ko ? 5 : 2, A.p.aura) }
        s.hit(k, kind, cx, { counter: ch, ko }); if (ch) say('counter'); else if (pun) say('punish'); if (this.o.rumble !== false) this.rumble?.(k); this.stage.mood = Math.min(1, this.stage.mood + 0.1 + k * 0.12); break
      }
      case 'block': fx.guard(e.x, e.y, e.dir); B.hot = 0; this.actors[e.who].hit(e.x - e.dir * 14, e.y, 0.5); this.shake(0.05 + pw * 0.12); s.block(pw, cx); break
      case 'armor': fx.impact(e.x, e.y, e.dir, 0.5, 'bell'); A.hit(e.x, e.y, 1, '#ffd27a'); this.shake(0.3); s.armor(cx); say('armor'); break
      case 'parry': fx.parry(e.x, e.y, e.a); A.hit(e.x, e.y, 1.6, e.a ? '#ffe14a' : '#bfefff'); this.stage.flash(e.x, e.y, 1.6); this.wave(e.x, e.y, e.a ? 0.03 : 0.016); this.focus(e.x, e.y); this.e.fx.rad = e.a && !this.calm ? 0.12 : 0.04; if (e.a) this.impact(2, 3); s.parry(e.a, cx); say('parry', { perfect: e.a }); this.stage.mood = Math.min(1, this.stage.mood + 0.4); break
      case 'counter': fx.parry(e.x, e.y, 0); A.hit(e.x, e.y, 1.6, '#ffc247'); s.parry(1, cx); this.impact(1, 3, A.p.aura); say('reversal'); break
      case 'clash': fx.parry(e.x, e.y, 0); s.block(1, cx); this.shake(0.3); break
      case 'swing': s.whoosh(RANKS[w.c[e.who].list[e.a]?.kind] ?? 0.5, cx); break
      case 'move': { const m = w.c[e.who].list[e.a]; if (m.kind === 'sp' && !this.quiet) s.voice(A.id, 'effort', cx); break }
      case 'ex': fx.charge(e.x, e.y, A.p.aura); A.flash = [...rgb(A.p.aura).map((c) => c / 255), 0.8]; s.ex(cx); break
      case 'super': { const big = e.a >= 300; fx.charge(e.x, e.y, A.p.aura); fx.charge(e.x, e.y, '#ffffff'); this.cut = { who: e.who, t: 0, n: w.c[e.who].list[e.b].freeze, big }; s.super(big, cx); s.voice(A.id, 'super', cx); say('super', { big, name: w.c[e.who].list[e.b].label }); this.e.fx.white = this.calm ? 0.12 : 0.4; break }
      case 'cancel': fx.burst(e.x, e.y, '#ffe14a'); A.flash = [1, 0.9, 0.3, 0.9]; this.wave(e.x, e.y, 0.022); this.e.fx.rad = this.calm ? 0 : 0.08; this.focus(e.x, e.y); s.cancel(cx); say('cancel'); break
      case 'break': fx.burst(e.x, e.y, '#ff4fd8'); fx.burst(e.x, e.y, '#ffe14a'); A.flash = [1, 1, 1, 1]; this.impact(2, 4); this.shake(0.8); this.wave(e.x, e.y, 0.04); this.focus(e.x, e.y); s.burst(cx); say('break'); this.stage.mood = 1; break
      case 'grab': s.grab(cx); if (e.b) say('punish'); this.shake(0.1); break
      case 'grabhit': { const big = e.a > 90; fx.impact(e.x, e.y, A.f, big ? 1.25 : 0.7, e.fx, big); if (B.prop) this.chips(e.x, e.y, B.prop.kind, 8); else fx.bleed(e.x, e.y, A.f, big ? 1.1 : 0.4); B.hit(e.x, e.y, 1.4, '#ffffff'); this.stage.flash(e.x, e.y, 1.4); this.shake(big ? 0.9 : 0.35); this.focus(e.x, e.y); if (big) { this.wave(e.x, e.y, 0.03); this.impact(e.a > 130 ? 2 : 1, 4, A.p.aura) } s.hit(big ? 1.3 : 0.7, e.fx, cx, {}); this.stage.mood = 1; break }
      case 'tech': fx.guard(e.x, e.y, 1); fx.guard(e.x, e.y, -1); s.block(0.9, cx); say('tech'); break
      case 'jump': fx.dust(e.x, 0, 4, 0.8); s.jump(cx); break
      case 'land': if (e.a > 6) { fx.slam(e.x, 0.6); this.shake(0.12) } else fx.dust(e.x, 0, 4, 0.8); s.land(e.a > 6 ? 0.7 : 0.35, cx); break
      case 'dash': fx.dust(e.x, -(this.actors[e.who].f || 1) * e.a, 5, 0.9); s.dash(cx); break
      case 'airdash': fx.add({ k: 'ring', x: e.x, y: e.y + 90, r: 12, v: 7, w: 5, c: A.p.aura, life: 12 }); s.dash(cx); break
      case 'down': fx.slam(e.x, e.a === 3 ? 1.5 : 1); this.shake(e.a === 3 ? 0.7 : 0.28); s.fall(e.a === 3 ? 1.3 : 0.8, cx); if (e.a !== 2 && !A.prop && w.s[FB(e.who) + F.hp] > 0) s.voice(A.id, 'hurt', cx); break
      case 'wall': fx.slam(e.x, 0.8); fx.add({ k: 'ring', x: e.x + e.a * 20, y: e.y, r: 20, v: 12, w: 7, c: '#ffffff', life: 14 }); this.shake(0.7); s.fall(1.2, cx); say('wall'); break
      case 'shot': s.shot(A.id, cx); fx.motes(e.x, e.y, 8, A.p.aura); break
      case 'shotend': if (e.b !== 2 || Math.abs(e.x) < HALF) { fx.add({ k: 'ring', x: e.x, y: e.y, r: 12, v: 6, w: 5, c: A.p.aura, life: 12 }); fx.motes(e.x, e.y, 9, A.p.aura) } break
      case 'stance': fx.add({ k: 'ring', x: e.x, y: e.y, r: 24, v: 8, w: 6, c: A.p.aura, life: 16 }); fx.motes(e.x, e.y, 12, A.p.aura); s.stance(e.a, cx); break
      case 'warp': fx.motes(e.x, e.y, 22, A.p.aura); fx.add({ k: 'ring', x: e.x, y: e.y, r: 70, v: -4, w: 6, c: A.p.aura, life: 14 }); s.dash(cx); break
      case 'armorup': fx.charge(e.x, e.y + 90, '#c04bff'); A.flash = [0.7, 0.1, 1, 0.9]; s.ex(cx); break
      case 'ko': say('ko', { double: e.a, perfect: e.b, w: e.who }); this.impact(2, 8); this.e.fx.white = this.calm ? 0.1 : 0.5; this.shake(1.1); this.wave(e.x, e.y, 0.05); this.stage.mood = 1; s.ko(); break
      case 'timeup': say('timeup', { w: e.who }); s.bell(); break
      case 'ready': say('ready', { round: e.a, final: e.b }); break
      case 'fight': say('fight'); break
      case 'tick': s.tick(); break
      case 'win': say('win', { w: e.who, match: e.a }); break
      case 'smash': s.smash(); this.shake(1.2); fx.slam(e.x * 0.95, 1.6); say('smash'); break
      default: break
    }
  }
  // bits of whatever just got hit
  chips(x, y, kind, n) { const C = DEBRIS[kind]; for (let i = 0; i < n; i++) this.fx.add({ k: 'shard', x: x + (Math.random() - 0.5) * 40, y: y + (Math.random() - 0.5) * 50, vx: (Math.random() - 0.5) * 16, vy: Math.random() * 11 + 2, g: 0.55, d: 0.985, r: 4 + Math.random() * 9, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 0.7, c: C[i % C.length], life: 46 + Math.random() * 26 }) }
  shatter(x, y, kind) { this.chips(x, y, kind, 34); this.fx.burst(x, y, DEBRIS[kind][0]); this.fx.slam(x, 1.2); this.s.smash(); this.shake(0.7); this.wave(x, y, 0.03); this.impact(2, 3); this.stage.mood = 1 }
  landed(x) { this.fx.slam(x, 1.1); this.shake(0.35); this.s.fall(0.9, 0) }
  // advance the picture by one tick of the match
  tick(w, ev) {
    this.w = w; const s = w.s; if (this.stage.area !== s[G.area] && (s[G.phase] === PH.INTRO || s[G.area] === 0)) { this.stage.set(s[G.area]); this.relight(); this.fx.clear(); this.cam.z = 1.4 }
    for (const e of ev) this.event(e); const freeze = s[G.freeze] > 0; if (this.cut) { if (++this.cut.t > this.cut.n) this.cut = null } this.actors.forEach((a, i) => { a.tick(w, !freeze || s[G.freezeBy] === i); if (this.cut?.who === i && this.cut.t % 5 === 0) this.fx.motes(a.x, a.y + 100, 3, a.p.aura) }); this.fx.tick(); this.stage.mood += (0.18 - this.stage.mood) * 0.006; this.stage.tick(s[G.round]); this.e.tick(); this.camera(w)
  }
  camera(w) {
    const s = w.s, a = this.actors[0], b = this.actors[1], c = this.cam, ph = s[G.phase], half = (z) => (this.e.viewH * this.e.asp) / 2 / z; let x = (a.x + b.x) / 2, sep = Math.abs(a.x - b.x), z = clamp(960 / (sep + 330), 1, 1.2), y = 192 + Math.max(0, Math.max(a.y, b.y) - 60) * 0.28, roll = 0, k = 0.14
    const cine = [0, 1].find((i) => { const o = FB(i), m = s[o + F.mv]; return s[o + F.st] === ST.MOVE && m >= 0 && w.c[i].list[m].script && w.c[i].list[m].kind === 'su' && s[o + F.t] < w.c[i].list[m].script.rel + 8 })
    if (this.cut) { const q = this.actors[this.cut.who]; x = q.x + q.f * 60; y = q.y + 128; z = this.cut.big ? 1.95 : 1.6; roll = q.f * (this.cut.big ? 0.06 : 0.03); k = 0.24 } else if (cine != null) { x = (a.x + b.x) / 2; y = 150 + Math.max(a.y, b.y) * 0.4; z = 1.5; roll = this.actors[cine].f * -0.03; k = 0.16 }
    else if (ph === PH.KO && s[G.pt] < 70) { z = Math.max(z, 1.26); y = 170 + Math.max(a.y, b.y) * 0.5; roll = 0.02 * (this.actors[1 - s[G.winner]]?.f ?? 1); k = 0.12 } else if (ph === PH.INTRO && s[G.round] === 0) { const t = s[G.pt]; if (t < 100) { const q = this.actors[t < 50 ? 0 : 1]; x = q.x * 0.75; z = 1.5; y = 172; k = 0.12 } } else if ((ph === PH.OVER || ph === PH.DONE) && s[G.winner] < 2 && s[G.winner] >= 0) { const q = this.actors[s[G.winner]]; x = q.x; z = 1.55; y = 165; k = 0.06 }
    const lim = Math.max(0, HALF + 60 - half(z)); if (this.calm) roll = 0; x = clamp(x, -lim, lim); c.x += (x - c.x) * k; c.y += (y - c.y) * k; c.z += (z - c.z) * k; c.roll += (roll - c.roll) * k; const lim2 = Math.max(0, HALF + 60 - half(c.z)); c.x = clamp(c.x, -lim2, lim2); this.trauma *= 0.87; if (this.trauma < 0.01) this.trauma = 0; const q = this.trauma ** 1.5 * 15, v = this.e.view, n = this.stage.t; v.x = c.x; v.y = c.y; v.zoom = c.z; v.roll = c.roll + Math.sin(n * 1.9) * q * 0.0011; v.sx = Math.sin(n * 2.7) * q; v.sy = Math.cos(n * 3.3) * q * 0.9
  }
  draw(time) {
    const w = this.w; if (!w || !this.stage) return; const s = w.s, freeze = s[G.freeze] > 0 && s[G.freezeBy] >= 0, dim = this.cut ? (this.cut.big ? 0.1 : 0.2) : freeze ? 0.4 : 1; this.stage.dark += (dim - this.stage.dark) * 0.35; this.stage.draw(); this.actors.forEach((a, i) => { a.draw(this.cut && this.cut.who !== i ? 0.3 : 1) }); const front = s[FB(0) + F.st] === ST.MOVE && s[FB(1) + F.st] !== ST.MOVE ? 0 : s[FB(1) + F.st] === ST.MOVE ? 1 : 0; this.actors[front].mesh.renderOrder = 101; this.actors[1 - front].mesh.renderOrder = 100
    this.fx.draw(this.actors, (O, g) => { this.shots(O, g, w); if (this.cut) this.lines(g); if (this.boxes) this.drawBoxes(O, w); this.over?.(O, g) }); this.e.render(time)
  }
  shots(O, g, w) { const s = w.s; for (let k = 0; k < NSHOT; k++) { const p = PB(k); if (!s[p + P.on]) continue; const own = s[p + P.own], a = this.actors[own], d = w.c[own].shots[s[p + P.kind]], f = s[p + P.vx] === 0 ? s[p + P.face] : s[p + P.vx] > 0 ? 1 : -1, x = s[p + P.x] / SUB, y = s[p + P.y] / SUB; O.at(x, y, f); g.at(x, y, f); SHOTS[a.id]?.[d.name]?.(O, g, s[p + P.t], a.p, { life: d.life, wake: d.wake, vx: s[p + P.vx] / SUB, vy: s[p + P.vy] / SUB, hits: s[p + P.hits], f }); O.at(0, 0); g.at(0, 0) } }
  // speed lines pour out from behind whoever is taking the stage
  lines(g) { const c = this.cut, a = this.actors[c.who], n = c.big ? 40 : 24, X = a.x, Y = a.y + 105, u = Math.min(1, c.t / 6); for (let i = 0; i < n; i++) { const q = ((i * 137 + c.t * 9) % 100) / 100, an = i * 2.399, r0 = 150 + q * 300, r1 = r0 + 160 + q * 260; g.tube([[X + Math.cos(an) * r0, Y + Math.sin(an) * r0], [X + Math.cos(an) * r1, Y + Math.sin(an) * r1]], (t) => (1.2 + (i % 4) * 1.5) * t, i & 1 ? a.p.aura : '#ffffff', { mat: MAT.glow, cap: 0, alpha: 0.34 * u }) } g.ring(X, Y, 120 + c.t * 3, 3, a.p.aura, 0.5) }
  drawBoxes(O, w) { const safe = !!this.o.safe, { hurtBoxes, hitBoxes } = this.boxFns, s = w.s, R = (b, x, y, f, c, a) => { const x0 = f > 0 ? x + b[0] : x - b[2], x1 = f > 0 ? x + b[2] : x - b[0]; O.quad?.(x0, y + b[1], x1, y + b[3], c, c, { a }); const q = [x0, x1, y + b[1], y + b[3]].map((v) => v / SUB); O.tube([[q[0], q[2]], [q[1], q[2]], [q[1], q[3]], [q[0], q[3]], [q[0], q[2]]], () => 1.1, c, { mat: MAT.flat, cap: 0 }); O.blob([[q[0], q[2]], [q[1], q[2]], [q[1], q[3]], [q[0], q[3]]], c, { sharp: true, mat: MAT.flat, alpha: a, puff: 0 }) }
    for (let i = 0; i < 2; i++) { const o = FB(i), x = s[o + F.x], y = s[o + F.y], f = s[o + F.face], st = s[o + F.st], inv = s[o + F.inv] > 0 || [ST.DOWN, ST.RISE, ST.HELD, ST.DEAD, ST.TECH].includes(st); const h = w.c[i].stats; R([-h.half, 0, h.half, w.tall(i)], x, y, 1, '#ffd23a', 0.06); for (const b of hurtBoxes(w, i)) R(b, x, y, f, inv ? '#8fa0b0' : safe ? '#5ab4ff' : '#36e06a', 0.16); if (st === ST.MOVE) { const m = w.c[i].list[s[o + F.mv]], t = s[o + F.t]; for (const q of m.hits) if (t >= q.at && t <= q.to) for (const b of hitBoxes(w, i, q)) R(b, x, y, f, safe ? '#ff9a1f' : '#ff3348', 0.3); if (m.grab && t >= m.s && t < m.s + m.a) R([0, 20 * SUB, m.grab.range + h.half, 170 * SUB], x, y, f, '#4aa8ff', 0.25) } }
    for (let k = 0; k < NSHOT; k++) { const p = PB(k); if (!s[p + P.on]) continue; const d = w.c[s[p + P.own]].shots[s[p + P.kind]]; R([-d.w >> 1, -d.h >> 1, d.w >> 1, d.h >> 1], s[p + P.x], s[p + P.y], 1, safe ? '#ff9a1f' : '#ff3348', 0.22) } }
  dispose() { for (const a of this.actors) a.remove(this.e.scene); this.actors = []; this.stage?.dispose(); this.stage = null; this.fx.dispose(this.e.scene) }
}
