// Holds everything together: the clock, the camera, the pointer and keys, and what the panels are told.
import { ABILITIES } from './content/abilities.js'
import { BUILDINGS } from './content/buildings.js'
import { UNITS } from './content/units.js'
import { SHAPES } from './play/card.js'
import { hudOf } from './play/hud.js'
import { Match, Replay } from './play/match.js'
import { Minimap } from './play/minimap.js'
import { drop, load, loadSettings, save } from './play/settings.js'
import { keepReplay } from './play/shelf.js'
import { dropWinter, keepWinter, openWinter } from './play/winter.js'
import { FACTIONS, PLAYABLE } from './content/factions.js'
import { MAP_IDS } from './maps/index.js'
import { keepBase, keepStars, raidOpts } from './play/raids.js'
import { decodeBase, encodeBase, okForce } from './modes/basecode.js'
import { itemsOf } from './modes/raid.js'
import { Lesson, LESSONS } from './play/lessons.js'
import { Online } from './play/online.js'
import { react } from './play/react.js'
import { Scene } from './render/scene.js'
import { arrange } from './sim/commands.js'
import { canPlace, cellsOf, line } from './sim/build.js'
import { makeStore } from './ui/store.js'
import { Sound } from './audio/audio.js'

const DIG = /^Digit([0-9])$/
export class Game {
  constructor(canvas, map) {
    this.canvas = canvas; this.set = loadSettings(); this.store = makeStore({ screen: 'menu', panel: '', hud: null, alerts: [], note: null, over: null, set: this.set, ready: false, busy: '', net: null, lesson: null })
    this.scene = new Scene(canvas, this.set.quality); this.map = new Minimap(map); this.audio = new Sound(this)
    this.sel = new Set(); this.groups = Array.from({ length: 10 }, () => []); this.ui = { menu: '', shape: 'line', pace: false }; this.view = { team: 0, ally: 0, all: false, sel: this.sel, hover: 0, bars: this.set.bars, calm: this.set.calm }
    this.mouse = { x: 0, y: 0, in: false, down: null, right: null }; this.keys = new Set(); this.t = 0; this.hudT = 0; this.hold = false
    this.listen(); this.last = performance.now(); const tick = (now) => { this.raf = requestAnimationFrame(tick); if (!this.hold) this.frame(now) }; this.raf = requestAnimationFrame(tick)
  }
  get w() { return this.match?.w }
  get T() { return this.w?.s.teams[this.view.team] }
  get free() { return this.w?.s.mode.k === 'plan' } // building for a raid: whatever is in hand stays in hand
  get canPlay() { return this.match && this.match.kind !== 'replay' && this.match.kind !== 'demo' && !this.w.s.over && !this.T?.out }

  // ---------------------------------------------------------------- matches
  start(match, { me = match.me, at = null } = {}) {
    this.stop(); this.again = null; this.match = match; const w = match.w, T = w.s.teams[me]; this.view.team = me; this.view.ally = T.ally; this.view.all = false; this.view.fog = false; this.view.ghost = this.view.aim = null; this.view.calm = this.set.calm
    this.sel.clear(); this.groups = this.groups.map(() => []); this.ui = { menu: '', shape: 'line', pace: false }; this.aim = null; this.place = null; this.foreign = 0; this.rateT = undefined; this.rate = [0, 0]; this.alarmAt = null
    this.scene.load(w); this.map.setup(w); const p = at ?? T; this.scene.farthest = 96; this.scene.look(p.x, p.z + 3, 52, true)
    this.store.set({ screen: 'play', panel: '', alerts: [], over: null, note: null, hud: hudOf(this), kind: match.kind }); this.audio.scene('play'); this.overT = 0
  }
  stop() { if (!this.match) return; this.match.close(); this.match = null; this.scene.unload(); this.sel.clear() }
  online() { this.net = new Online(this) }
  leave() { const m = this.match; if (m?.kind === 'net') this.net.quit(!!m.w?.s.over); this.stop(); this.store.set({ screen: 'menu', panel: '', hud: null, over: null, lesson: null, alerts: [] }); this.audio.scene('menu'); this.onOver = this.onFrame = this.onDawn = null; const f = this.onLeave; this.onLeave = null; f?.(); this.demo() }
  onceMore(f) { f(); this.again = () => this.onceMore(f) }
  watch(rec) { this.start(new Replay(rec)); this.view.all = false }
  // what the panels ask for
  giveUp() { this.pause(false); this.send({ k: 'resign' }) }
  tempo(p) { Object.assign(this.match, p) }
  rebind(on) { this.rebinding = on }
  eyes(T) { this.view.all = !T; if (T) { this.view.team = T.id; this.view.ally = T.ally; this.select([]) } }
  seek(tick) { const m = this.match, f = () => { if (this.match !== m) return; if (!m.seek(tick)) requestAnimationFrame(f); else { this.scene.load(m.w); this.map.setup(m.w); this.store.set({ over: null }) } }; f() }
  // ---- the Long Winter
  winter(o) {
    const side = (f, more) => ({ f, ally: 0, hero: FACTIONS[f].heroes[0], ...more }), id = Date.now().toString(36)
    this.start(new Match({ map: 'valley', seed: 1 + Math.floor(Math.random() * 2e9), mode: { k: 'survival', hard: o.hard }, teams: [side(o.f, { hero: o.hero, name: this.set.name || 'You' }), ...o.pals.map((p, i) => side(p.f, { ai: p.lv, name: `Neighbour ${i + 1}` })), { f: 'rime', ally: 1, empty: 1, hero: null, name: 'The Rime' }] })); this.homestead(id)
  }
  async carryOn(e) { const s = await openWinter(e.id); this.start(new Match(null, { me: e.me, from: s })); for (const T of s.teams) if (T.id !== e.me && T.f !== 'rime' && !T.bot) this.match.queue.push({ p: T.id, k: 'bot', lv: 2 }); this.homestead(e.id) }
  homestead(id) {
    this.onDawn = () => { const w = this.w; if (!w.s.teams[this.view.team].out) keepWinter(w, id, this.view.team).then((ok) => ok ? this.note('Settlement saved', 'good') : this.note('There is no room in the browser to save this')) }
    this.onOver = () => dropWinter(id)
  }
  // ---- raids
  raid(o) { const opts = raidOpts({ ...o, seed: 7, name: this.set.name || 'You' }); this.start(new Match(opts)); this.again = () => this.raid(o); this.onOver = () => keepStars(o.base, this.w.s.mode.stars); const b = this.w.s.blds.find((e) => BUILDINGS[e.t].hq); this.scene.farthest = 110; this.scene.look(b.x, 104, 92, true) }
  plan(b) { this.base = b; const m = new Match({ map: b.plot, seed: 1, teams: [{ f: b.f, empty: 1, hero: null }], mode: { k: 'plan', ...(b.code ? { base: b.code } : {}) } }); this.start(m); this.view.all = true; this.scene.farthest = 110; const q = this.w.s.blds[0]; this.scene.look(q.x, q.z + 8, 76, true) }
  keepPlan(name) { const items = itemsOf(this.w), code = encodeBase({ ...this.base, name, items }); try { decodeBase(code) } catch (e) { return { error: e.message } } this.base = { ...this.base, name, code, id: keepBase(this.base.id, code) }; return { code } }
  unsaved(name) { const items = itemsOf(this.w); return items.length > 1 && encodeBase({ ...this.base, name, items }) !== this.base.code }
  tryBase(code) { const b = this.base, o = load('raid', { f: 'foundry', hero: '', force: {} }), f = okForce(o.f, o.force?.[o.f]) ? o.f : 'foundry', force = f === o.f && okForce(f, o.force?.[f]) ? o.force[f] : { rifles: 10, shield: 4, mortar: 4 }; this.raid({ base: code, f, hero: FACTIONS[f].heroes.includes(o.hero) ? o.hero : FACTIONS[f].heroes[0], force }); this.onOver = null; this.onLeave = () => this.plan(b) }
  keepTab(t) { this.raidTab = t }
  // ---- lessons
  lesson(id) {
    const d = LESSONS.find((l) => l.id === id); this.start(new Match(d.opts), { at: { x: d.at[0], z: d.at[1] } }); const L = (this.L = new Lesson(id, this.w)); this.scene.load(this.w); this.again = () => this.lesson(id); let t = 0, mark = 1.2
    this.onFrame = (dt) => { if (this.match.paused) return; mark -= dt; if (mark <= 0) { mark = 1.3; const p = L.where(this.w); if (p) this.scene.ping(p[0], p[1], 'gold', { r: 5, life: 1.2, n: 2 }) } if ((t -= dt) > 0) return; t = 0.2; const was = L.i; if (!L.look(this)) return; if (was >= 0) this.audio.play(L.over ? 'win' : 'good'); if (L.over && !(this.set.learnt ?? []).includes(id)) this.settings({ learnt: [...(this.set.learnt ?? []), id] }); this.tellLesson() }
  }
  tellLesson() { const L = this.L; this.store.set({ lesson: { id: L.def.id, name: L.def.name, i: L.i, n: L.def.steps.length, say: L.over ? L.def.end : L.step.say, over: L.over, at: !!L.step?.at } }) }
  skipStep() { this.L.next(this); this.tellLesson() }
  showStep() { const p = this.L.where(this.w); if (p) this.scene.look(p[0], p[1] + 3) }
  // two computers fight behind the menu
  demo() {
    if (this.match || this.set.quality === 'low' || this.store.get().screen !== 'menu') return
    const F = PLAYABLE, i = Math.floor(Math.random() * 3), m = new Match({ map: MAP_IDS[Math.floor(Math.random() * 3)], seed: 1 + Math.floor(Math.random() * 1e6), teams: [{ f: F[i], ai: 4 }, { f: F[(i + 1) % 3], ai: 4 }], mode: { k: 'skirmish' } }); m.kind = 'demo'; m.speed = 1.6
    this.match = m; const T = m.w.s.teams[0]; Object.assign(this.view, { team: 0, ally: 0, all: true, fog: false, ghost: null, aim: null, hover: 0, calm: true }); this.scene.load(m.w); this.scene.look(T.x, T.z, 46, true); this.tour = { t: 0, x: T.x, z: T.z }
  }
  roam(dt) { // drift slowly to wherever something is going on
    const w = this.w, D = this.tour; D.t -= dt; if (D.t <= 0) { D.t = 9; const l = w.s.units.filter((u) => u.foeT > 0), p = l[Math.floor(Math.random() * l.length)] ?? w.s.units[Math.floor(Math.random() * w.s.units.length)]; if (p) { D.x = p.x; D.z = p.z } }
    const S = this.scene, k = Math.min(1, dt * 0.25); S.look(S.to.x + (D.x - S.to.x) * k, S.to.z + (D.z - S.to.z) * k)
    if (w.s.over) { this.stop(); this.demo() }
  }
  // the match is decided
  finish(e) {
    if (this.match.kind === 'demo') return; const w = this.w, V = this.view, kind = this.match.kind, rec = kind === 'replay' ? null : this.match.record(), win = e.winner === V.ally
    this.last1 = rec; this.store.set({ over: { win, draw: e.winner < 0, why: e.why, mode: w.s.mode.k, time: w.time, kind, stars: w.s.mode.stars, pct: w.s.mode.pct, day: w.s.mode.day, resolve: w.s.mode.resolve, teams: w.s.teams.filter((T) => T.f !== 'rime').map((T) => ({ id: T.id, name: T.name, f: T.f, ally: T.ally, color: T.color, bot: T.bot, got: Math.round(T.got[0] + T.got[1]), ...T.stat, lv: T.hero?.lv ?? 0 })) }, panel: '' })
    if (rec && w.s.mode.k !== 'plan') keepReplay(rec, { win }).catch(() => {}); this.onOver?.(e)
  }
  settings(p) {
    this.set = { ...this.set, ...p }; save('settings', this.set); this.store.set({ set: this.set }); this.view.bars = this.set.bars; if (this.match?.kind !== 'demo') this.view.calm = this.set.calm; this.audio.level()
    if (p.quality) this.scene.setQuality(p.quality)
  }
  send(c) { if (this.canPlay) this.match.send(c) }

  // ---------------------------------------------------------------- one frame
  frame(now) {
    const ms = now - this.last, dt = Math.min(0.1, ms / 1000); this.last = now; if (!this.match) { this.audio.frame(dt); return }
    this.t += dt; this.scene.adapt(ms); this.moveCamera(dt); this.match.advance(dt); this.net?.frame(); this.onFrame?.(dt); this.paint(dt)
  }
  paint(dt) {
    const w = this.w; if (!w) return
    if (this.match.kind === 'demo') { const ev = w.ev; w.ev = []; this.scene.events(w, ev, this.view); this.roam(dt); if (this.w) this.scene.frame(dt, this.w, this.match.alpha, this.view); this.audio.frame(dt); return }
    if (w.ev.length) { const ev = w.ev; w.ev = []; this.scene.events(w, ev, this.view); react(this, ev) }
    for (const id of this.sel) { const e = w.ent(id); if (!e || e.dead) this.sel.delete(id); else if (!e.b && e.under) this.sel.delete(id) }
    this.point(); this.scene.frame(dt, w, this.match.alpha, this.view); this.map.paint(this, dt); this.audio.frame(dt)
    this.hudT -= dt; if (this.hudT <= 0) { this.hudT = 0.125; this.store.set({ hud: hudOf(this) }); const A = this.store.get().alerts, keep = A.filter((a) => a.until > this.t); if (keep.length !== A.length) this.store.set({ alerts: keep }) }
  }
  moveCamera(dt) {
    if (this.match.kind === 'demo') return
    const k = this.set.keys, S = this.scene, v = S.to.dist * 1.05 * this.set.scroll * dt; let x = 0, z = 0; const on = (c) => this.keys.has(k[c])
    if (this.store.get().panel === 'pause') return
    if (on('left')) x--; if (on('right')) x++; if (on('up')) z--; if (on('down')) z++
    const m = this.mouse; if (this.set.edge && m.in && !m.down && !m.mid && document.hasFocus()) { const e = 5; if (m.wx <= e) x--; if (m.wx >= innerWidth - e - 1) x++; if (m.wy <= e) z--; if (m.wy >= innerHeight - e - 1) z++ }
    if (x || z) S.look(S.to.x + Math.sign(x) * v, S.to.z + Math.sign(z) * v)
  }
  alert(text, o = {}) { const A = this.store.get().alerts, id = (this.aid = (this.aid ?? 0) + 1); if (A.some((a) => a.text === text && a.until - this.t > 3)) return; this.store.set({ alerts: [...A.slice(-4), { id, text, kind: o.kind ?? '', until: this.t + (o.life ?? 7), x: o.x, z: o.z }] }); if (o.x !== undefined && o.mark !== false) { this.alarmAt = { x: o.x, z: o.z }; this.map.alarm(o.x, o.z, o.c) } }
  note(text, kind = '') { this.store.set({ note: { text, kind, n: (this.nn = (this.nn ?? 0) + 1) } }); clearTimeout(this.noteT); this.noteT = setTimeout(() => this.store.set({ note: null }), 2600) }

  // ---------------------------------------------------------------- what is selected
  picked() {
    const w = this.w, units = [], blds = []; for (const id of this.sel) { const e = w.ent(id); if (e && !e.dead && e.team === this.view.team) (e.b ? blds : units).push(e) }
    const types = [...new Set((units.length ? units : blds).map((e) => e.t))].sort((a, b) => rank(b, units.length) - rank(a, units.length)); if (!types.includes(this.sub)) this.sub = types[0]
    return { units, blds: units.length ? [] : blds, sub: this.sub, types }
  }
  select(ids, add) {
    const w = this.w; if (!add) this.sel.clear(); this.foreign = 0; this.ui.menu = ''; this.cancel()
    for (const id of ids) { const e = w.ent(id); if (!e || e.dead) continue; if (e.team !== this.view.team) { if (ids.length === 1 && !add) this.foreign = id; continue } if (add && this.sel.has(id) && ids.length === 1) this.sel.delete(id); else this.sel.add(id) }
    const has = [...this.sel].map((i) => w.ent(i)).filter(Boolean); if (has.some((e) => !e.b)) for (const e of has) if (e.b) this.sel.delete(e.id)
    this.hudT = 0; const u = this.picked(); if (u.units.length) this.audio.say(u.sub, 'pick'); else if (u.blds.length) this.audio.play('click')
  }
  box(x0, y0, x1, y1, add) {
    const w = this.w, ids = [], late = [], S = this.scene, a = Math.min(x0, x1), b = Math.max(x0, x1), c = Math.min(y0, y1), d = Math.max(y0, y1)
    for (const u of w.s.units) { if (u.team !== this.view.team || u.dead || u.under) continue; const p = S.screen(u.x, S.land.standing(w, u.x, u.z) + 0.8, u.z); if (p.x >= a && p.x <= b && p.y >= c && p.y <= d) (['worker', 'herd', 'trade', 'hauler'].includes(UNITS[u.t].role) ? late : ids).push(u.id) }
    if (ids.length || late.length) { this.select(ids.length ? ids : late, add); return }
    const bl = w.s.blds.filter((e) => e.team === this.view.team && !e.dead).filter((e) => { const p = S.screen(e.x, S.land.height(e.x, e.z) + 0.8, e.z); return p.x >= a && p.x <= b && p.y >= c && p.y <= d }), t = bl.find((e) => !BUILDINGS[e.t].wall)?.t ?? bl[0]?.t; if (t) this.select(bl.filter((e) => e.t === t).map((e) => e.id), add); else if (!add) this.select([])
  }
  allOf(t, b) { const w = this.w, S = this.scene; return (b ? w.s.blds : w.s.units).filter((e) => e.t === t && e.team === this.view.team && !e.dead && !e.under).filter((e) => { const p = S.screen(e.x, S.land.height(e.x, e.z), e.z); return p.x > 0 && p.y > 0 && p.x < S.cw && p.y < S.ch }).map((e) => e.id) }
  army() { return this.w.s.units.filter((u) => u.team === this.view.team && !u.dead && !u.under && UNITS[u.t].atk && !['worker', 'herd', 'spread'].includes(UNITS[u.t].role) && u.t !== 'sentry' && u.t !== 'decoy').map((u) => u.id) }
  lead(t) { this.sub = t; this.hudT = 0 }
  onBox(f) { this.drawBox = f }
  center(ids) { let x = 0, z = 0, n = 0; for (const id of ids) { const e = this.w.ent(id); if (e) { x += e.x; z += e.z; n++ } } if (n) this.scene.look(x / n, z / n + 3) }

  // ---------------------------------------------------------------- pointing at things
  point() {
    const w = this.w, m = this.mouse, V = this.view, S = this.scene; V.ghost = V.aim = V.front = V.goals = null; V.ring = false; V.hover = 0; V.hoverWreck = 0
    const g = (this.over = m.on ? S.ground(m.x / S.cw, m.y / S.ch) : null); if (this.canvas.style.cursor !== this.cursor) this.canvas.style.cursor = this.cursor ?? 'default'; this.cursor = 'default'
    if (this.place) { V.ring = true; if (g) this.ghost(g); this.cursor = 'crosshair'; return }
    const p = this.picked(); V.ring = p.blds.some((b) => BUILDINGS[b.t].heat) || this.ui.menu === 'build'
    if (p.units.length) V.goals = p.units.slice(0, 60).filter((u) => u.o && u.o.x !== undefined && ['move', 'amove', 'patrol'].includes(u.o.k)).map((u) => [u.o.x + (u.o.ox ?? 0), u.o.z + (u.o.oz ?? 0), u.o.k === 'amove'])
    if (this.aim) { this.cursor = 'crosshair'; if (this.aim.do === 'cast') { const u = this.caster(g); V.aim = { k: this.aim.k, from: u ?? p.units[0], ...(g ?? {}), far: u && g && Math.hypot(u.x - g.x, u.z - g.z) > (ABILITIES[this.aim.k].rng ?? 99) } } else if (g) V.aim = { k: '', ...g } }
    if (m.right && g && m.right.g) { const D = Math.hypot(g.x - m.right.g.x, g.z - m.right.g.z); if (D > 4 && p.units.length > 1) { const f = this.front(m.right.g, g, p.units), at = arrange(p.units, f.x, f.z, f.face, f.wide, this.ui.shape); V.front = [...at.values()].map((o) => [f.x + o[0], f.z + o[1]]) } }
    if (m.on && !m.down?.box && this.t - (this.pickT ?? 0) > 0.05) { this.pickT = this.t; const e = S.pick(w, m.x, m.y, V); this.hov = e?.id ?? 0; if (!e && g) { const k = w.s.wrecks.find((q) => Math.hypot(q.x - g.x, q.z - g.z) < 2.4); this.hovW = k?.id ?? 0 } else this.hovW = 0 }
    V.hover = this.hov ?? 0; V.hoverWreck = this.hovW ?? 0; const e = V.hover ? w.ent(V.hover) : null; if (!this.aim) this.cursor = e ? (e.ally !== V.ally && p.units.length ? 'crosshair' : 'pointer') : 'default'
  }
  caster(g) { const p = this.picked(), s = this.aim.slot; let best = null, bd = 1e9; for (const u of p.units) { if (UNITS[u.t].hero ? !u.abs || u.abs[s] > 0 : u.ab > 0 || UNITS[u.t].ab !== this.aim.k) continue; const d = g ? Math.hypot(u.x - g.x, u.z - g.z) : 0; if (d < bd) { bd = d; best = u } } return best }
  snap(g, t, rot) { const d = BUILDINGS[t], W = rot ? d.h : d.w, H = rot ? d.w : d.h; return [Math.floor(g.x / 2 - W / 2 + 0.5), Math.floor(g.z / 2 - H / 2 + 0.5), W, H] }
  ghost(g) {
    const P = this.place, w = this.w, T = this.view.team, d = BUILDINGS[P.t], [cx, cz, W, H] = this.snap(g, P.t, P.rot), W1 = w.g.W; P.cx = cx; P.cz = cz
    if (d.wall) { const s = P.from ?? [cx, cz]; this.view.ghost = { t: P.t, x: 0, cells: line(s[0], s[1], cx, cz).map(([x, z]) => ({ i: z * W1 + x, ok: canPlace(w, T, P.t, x, z) === true })) }; P.why = ''; return }
    const ok = canPlace(w, T, P.t, cx, cz, P.rot, P.unit ?? 0); P.why = ok === true ? '' : ok; this.view.ghost = { t: P.t, rot: P.rot, x: (cx + W / 2) * 2, z: (cz + H / 2) * 2, ok: ok === true, cells: cx > 0 && cz > 0 ? cellsOf(w, P.t, cx, cz, P.rot).map((i) => ({ i, ok: ok === true })) : [] }
    if (this.shown !== P.why) { this.shown = P.why; this.store.set({ hint: P.why }) }
  }
  front(a, b, units) { let mx = 0, mz = 0; for (const u of units) { mx += u.x; mz += u.z } mx /= units.length; mz /= units.length; const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, dx = b.x - a.x, dz = b.z - a.z; let face = Math.atan2(-dz, dx); if (Math.sin(face) * (x - mx) + Math.cos(face) * (z - mz) < 0) face += Math.PI; if (face > Math.PI) face -= Math.PI * 2; return { x, z, face, wide: Math.min(80, Math.hypot(dx, dz)) } }

  // ---------------------------------------------------------------- giving orders
  act(slot, e = {}) {
    const c = this.store.get().hud?.card?.[slot]; if (!c || !this.canPlay) return; if (c.why) { this.note(c.why); this.audio.play('no'); return }
    const a = c.act, p = this.picked(), ids = p.units.map((u) => u.id), mine = p.blds.filter((b) => b.t === p.sub).map((b) => b.id); this.audio.play('click')
    if (a.do !== 'place' && a.do !== 'deploy') this.cancel()
    switch (a.do) {
      case 'menu': this.ui.menu = a.to; break
      case 'place': this.aim = null; this.place = { t: a.t, rot: 0 }; this.shown = undefined; break
      case 'deploy': this.aim = null; this.place = { t: a.t, rot: 0, unit: a.unit }; this.shown = undefined; break
      case 'shape': this.ui.shape = SHAPES[(SHAPES.indexOf(this.ui.shape) + 1) % SHAPES.length]; break
      case 'pace': this.ui.pace = !this.ui.pace; break
      case 'order': this.send({ k: a.k, ids }); break
      case 'aim': this.aim = a; break
      case 'cast': { if (c.cool > 0 && !p.units.some((u) => u.t === p.sub && (u.abs ? u.abs[a.slot] : u.ab) <= 0)) { this.note(`Ready in ${c.secs} s`); this.audio.play('no'); break } if (ABILITIES[a.k].aim === 'none') this.send({ k: 'cast', slot: a.slot, ids: p.units.filter((u) => u.t === p.sub).map((u) => u.id) }); else this.aim = a; break }
      case 'train': { const b = p.blds.filter((q) => q.t === p.sub && q.done).sort((x, y) => x.q.length - y.q.length || x.id - y.id)[0]; if (b) this.send({ k: 'train', id: b.id, t: a.t, n: e.shift ? 5 : 1 }); break }
      case 'strain': for (const id of mine) this.send({ k: 'strain', id, t: a.t, n: 0 }); break
      case 'repeat': for (const id of mine) this.send({ k: 'repeat', id, on: !this.w.ent(id).rep }); break
      case 'module': this.send({ k: 'module', ids: mine, mod: a.m }); break
      case 'pack': this.send({ k: 'pack', ids: mine }); break
      case 'sell': this.send({ k: 'sell', ids: mine }); for (const id of mine) if (!this.w.ent(id)?.done) this.send({ k: 'cancel', id }); break
    }
    this.hudT = 0
  }
  cancel() { this.aim = null; if (this.place) { this.place = null; this.shown = undefined; this.store.set({ hint: '' }) } }
  // left click while an order is waiting for a place
  aimed(g, e) {
    const a = this.aim, p = this.picked(), ids = p.units.map((u) => u.id), q = e.shiftKey ? 1 : 0; if (!g) return
    if (a.do === 'cast') this.send({ k: 'cast', slot: a.slot, x: g.x, z: g.z, ids: p.units.filter((u) => u.t === p.sub).map((u) => u.id), q })
    else { const t = a.k === 'amove' && this.view.hover ? this.w.ent(this.view.hover) : null; if (t && t.ally !== this.view.ally) this.send({ k: 'atk', ids, id: t.id, q }); else this.send({ k: a.k, ids, x: g.x, z: g.z, q, shape: this.ui.shape, pace: this.ui.pace, ...(a.t ? { t: a.t } : {}) }) }
    this.scene.ping(g.x, g.z, a.k === 'amove' || a.do === 'cast' ? 'warn' : 'own'); if (a.t) return; this.audio.say(p.sub, 'go'); if (!e.shiftKey) this.aim = null
  }
  build(e) {
    const P = this.place, d = BUILDINGS[P.t], ids = this.picked().units.map((u) => u.id), q = e.shiftKey ? 1 : 0
    if (P.unit) { if (P.why) { this.note(P.why); this.audio.play('no'); return } this.send({ k: 'deploy', id: P.unit, cx: P.cx, cz: P.cz, rot: P.rot }); this.cancel(); return }
    if (d.wall) { const f = P.from ?? [P.cx, P.cz]; this.send({ k: 'wall', t: P.t, ids, x0: f[0], z0: f[1], x1: P.cx, z1: P.cz, q }); P.from = null; if (!e.shiftKey && !this.free) this.cancel(); return }
    if (P.why) { this.note(P.why); this.audio.play('no'); return }
    this.send({ k: 'place', t: P.t, ids, cx: P.cx, cz: P.cz, rot: P.rot, q }); this.audio.play('place'); if (this.free ? d.hq : !e.shiftKey) { this.cancel(); this.ui.menu = '' }
  }
  // the right button means whatever makes sense there
  smart(g, ent, wreck, q, front) {
    const w = this.w, p = this.picked(), s = w.s, V = this.view, ids = p.units.map((u) => u.id); if (!g || !this.canPlay) return
    if (!ids.length) { if (p.blds.length) { const n = s.nodes.find((e) => e.amt > 0 && Math.hypot(e.x - g.x, e.z - g.z) < 4); this.send({ k: 'rally', ids: p.blds.map((b) => b.id), x: g.x, z: g.z, ...(n ? { node: n.id } : {}) }); this.scene.ping(g.x, g.z, 'own') } return }
    const near = (l, r) => l.find((e) => Math.hypot(e.x - g.x, e.z - g.z) < r), any = (f) => p.units.some((u) => f(UNITS[u.t], u)), go = (c, col = 'own') => { this.send({ ids, q, ...c }); this.scene.ping(ent?.x ?? g.x, ent?.z ?? g.z, col); this.audio.say(p.sub, col === 'warn' ? 'fight' : 'go') }
    if (front) return go({ k: 'move', ...front, shape: this.ui.shape, pace: this.ui.pace })
    if (ent && ent.ally !== V.ally) return go({ k: 'atk', id: ent.id }, 'warn')
    if (ent?.b && ent.ally === V.ally) {
      const d = BUILDINGS[ent.t]; if (any((u) => u.builds) && (!ent.done || ent.hp < ent.mhp) && !d.mobile) return go({ k: 'repair', id: ent.id })
      if (d.tunnel) { const o = s.blds.filter((b) => b.t === ent.t && b.id !== ent.id && b.team === V.team && b.done); if (o.length === 1) return go({ k: 'enter', id: ent.id, to: o[0].id }); if (o.length > 1) { this.aim = null; this.tunnel = { id: ent.id, ids }; this.note('Now click the Mouth to come out of'); return } this.note('You need a second Root Mouth to come out of') }
      if (ent.mod === 'step' && any((u) => u.mv === 'foot' && u.r < 1.3)) return go({ k: 'perch', id: ent.id }); if (ent.t === 'depot' && any((u) => u.role === 'hauler')) return go({ k: 'haul', id: ent.id })
      if (d.drop && any((u, e) => e.load > 0)) return go({ k: 'stop' })
    }
    const n = near(s.nodes.filter((e) => e.amt > 0), 4); if (n && any((u) => u.role === 'worker')) return go({ k: 'gather', id: n.id })
    const t = near(s.towns, 6); if (t && any((u) => u.role === 'trade')) return go({ k: 'trade', town: t.id })
    if (wreck && any((u) => u.role === 'worker' || u.builds > 1 || u.salvage)) return go({ k: 'salv', id: wreck })
    const b = s.bridges.find((e) => e.hp < e.mhp && Math.hypot(e.x - g.x, e.z - g.z) < w.m.bridges[e.id].len / 2 + 2); if (b && any((u) => u.builds) && (b.hp <= 0 || !any((u) => u.role === 'army'))) return go({ k: 'span', id: b.id })
    if (any((u) => u.graze) && !any((u) => u.role === 'army')) { this.send({ k: 'move', ids, x: g.x, z: g.z, q }); this.send({ k: 'graze', ids, q: 1 }); this.scene.ping(g.x, g.z, 'own'); return }
    go({ k: 'move', x: g.x, z: g.z, shape: this.ui.shape, pace: this.ui.pace })
  }

  // ---------------------------------------------------------------- pointer and keys
  listen() {
    const c = this.canvas, m = this.mouse, at = (e) => { const r = c.getBoundingClientRect(); m.x = e.clientX - r.left; m.y = e.clientY - r.top; m.wx = e.clientX; m.wy = e.clientY; m.in = true }
    c.addEventListener('contextmenu', (e) => e.preventDefault())
    c.addEventListener('pointerdown', (e) => {
      this.audio.wake(); if (!this.match || this.match.kind === 'demo') return; at(e); m.on = true; c.setPointerCapture(e.pointerId); const g = this.scene.ground(m.x / this.scene.cw, m.y / this.scene.ch)
      if (e.button === 1) { m.mid = { x: m.x, y: m.y, cx: this.scene.to.x, cz: this.scene.to.z }; e.preventDefault(); return }
      if (e.button === 2) { if (this.place || this.aim) { this.cancel(); this.skipRight = true; return } m.right = { x: m.x, y: m.y, g }; return }
      if (this.place) { if (BUILDINGS[this.place.t].wall && g) { const [cx, cz] = this.snap(g, this.place.t, 0); this.place.from = [cx, cz] } m.down = { x: m.x, y: m.y, place: 1 }; return }
      if (this.aim) { this.aimed(g, e); m.down = { used: 1 }; return }
      m.down = { x: m.x, y: m.y }
    })
    c.addEventListener('pointermove', (e) => { at(e); m.on = true; if (m.mid) { const k = (this.scene.at.dist * 1.25) / this.scene.ch; this.scene.look(m.mid.cx - (m.x - m.mid.x) * k, m.mid.cz - (m.y - m.mid.y) * k * 1.25); return } if (m.down && !m.down.used && !m.down.place && (m.down.box || Math.hypot(m.x - m.down.x, m.y - m.down.y) > 7)) { m.down.box = 1; this.drawBox?.(m.down.x, m.down.y, m.x, m.y) } })
    c.addEventListener('pointerup', (e) => {
      at(e); if (!this.match || this.match.kind === 'demo') { m.down = m.right = m.mid = null; return } const S = this.scene, g = S.ground(m.x / S.cw, m.y / S.ch)
      if (e.button === 1) { m.mid = null; return }
      if (e.button === 2) { if (this.skipRight) { this.skipRight = false; return } const r = m.right; m.right = null; if (!r) return; const p = this.picked(), D = g && r.g ? Math.hypot(g.x - r.g.x, g.z - r.g.z) : 0, px = Math.hypot(m.x - r.x, m.y - r.y); const hit = px < 14 ? S.pick(this.w, r.x, r.y, this.view, (q) => !(q.team === this.view.team && !q.b)) : null; this.smart(r.g ?? g, hit, hit ? 0 : this.hovW, e.shiftKey ? 1 : 0, px >= 14 && D > 4 && p.units.length > 1 ? this.front(r.g, g, p.units) : null); return }
      const d = m.down; m.down = null; this.drawBox?.(); if (!d || d.used) return
      if (d.place) { if (this.place) this.build(e); return }
      if (d.box) { this.box(d.x, d.y, m.x, m.y, e.shiftKey); return }
      const hit = S.pick(this.w, m.x, m.y, this.view); if (this.tunnel && hit?.b && BUILDINGS[hit.t].tunnel) { this.send({ k: 'enter', ...this.tunnel, to: hit.id }); this.tunnel = null; return } this.tunnel = null
      const twice = hit && this.lastHit === hit.id && this.t - this.lastT < 0.35; this.lastHit = hit?.id; this.lastT = this.t
      if (hit && hit.team === this.view.team && (twice || e.ctrlKey)) this.select(this.allOf(hit.t, hit.b), e.shiftKey); else this.select(hit ? [hit.id] : [], e.shiftKey && hit)
    })
    c.addEventListener('pointerleave', () => { m.on = false }); addEventListener('pointermove', (e) => { m.wx = e.clientX; m.wy = e.clientY; m.in = true }); document.addEventListener('mouseleave', () => { m.in = false }); addEventListener('blur', () => { this.keys.clear(); m.down = m.right = m.mid = null; this.drawBox?.() })
    c.addEventListener('wheel', (e) => { if (!this.match || this.match.kind === 'demo') return; e.preventDefault(); const S = this.scene, k = Math.exp(Math.sign(e.deltaY) * Math.min(1, Math.abs(e.deltaY) / 100) * 0.13), g = S.ground(m.x / S.cw, m.y / S.ch), was = S.to.dist; S.look(S.to.x, S.to.z, was * k); if (g && k < 1) { const f = 1 - S.to.dist / was; S.look(S.to.x + (g.x - S.to.x) * f, S.to.z + (g.z - S.to.z) * f) } }, { passive: false })
    const M = this.map.c; let drag = false; M.addEventListener('contextmenu', (e) => e.preventDefault())
    M.addEventListener('pointerdown', (e) => { if (!this.match) return; M.setPointerCapture(e.pointerId); const p = this.map.at(e); if (e.button === 2) this.smart(p, null, 0, e.shiftKey ? 1 : 0); else if (this.aim) this.aimed(p, e); else if (e.altKey) this.send({ k: 'ping', ...p }); else { drag = true; this.scene.look(p.x, p.z + 4) } }); M.addEventListener('pointermove', (e) => { if (drag) { const p = this.map.at(e); this.scene.look(p.x, p.z + 4) } }); M.addEventListener('pointerup', () => { drag = false })
    addEventListener('keydown', (e) => this.key(e)); addEventListener('keyup', (e) => this.keys.delete(e.code))
    document.addEventListener('visibilitychange', () => { this.last = performance.now(); if (document.hidden && this.match?.kind === 'local' && !this.w.s.over && this.store.get().screen === 'play') this.pause(true) })
  }
  pause(on) { if (!this.match) return; if (this.match.kind !== 'net') this.match.paused = on; this.store.set({ panel: on ? 'pause' : '' }); this.keys.clear() }
  key(e) {
    if (!this.match || this.match.kind === 'demo' || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || this.rebinding) return
    const k = this.set.keys, S = this.store.get(), code = e.code
    if (code === 'Escape') { e.preventDefault(); if (this.place || this.aim) this.cancel(); else if (this.ui.menu) { this.ui.menu = ''; this.hudT = 0 } else if (S.panel) this.pause(false); else this.pause(true); return }
    if (S.panel === 'pause' || S.panel === 'settings') return
    const held = this.keys.has(code); this.keys.add(code); const n = DIG.exec(code)?.[1]
    if (Object.values(k).includes(code) || k.cards.includes(code) || n || /^F\d+$/.test(code)) { if (!(e.ctrlKey && /Key[RCVTNW]/.test(code)) && !/^F(5|11|12)$/.test(code)) e.preventDefault() }
    if (held) return
    if (n !== undefined) { const i = +n; if (e.ctrlKey || e.altKey) { this.groups[i] = [...this.sel]; this.audio.play('click'); this.note(`Group ${i} set`) } else { const ids = this.groups[i].filter((id) => this.w.ent(id)); if (!ids.length) return; if (this.lastG === i && this.t - this.lastGT < 0.4) this.center(ids); this.select(ids, e.shiftKey); this.lastG = i; this.lastGT = this.t } return }
    if (e.ctrlKey || e.metaKey) return
    if (code === k.home) { const T = this.T, b = this.w.s.blds.find((q) => q.team === T.id && BUILDINGS[q.t].hq && !q.dead) ?? this.w.s.units.find((u) => u.team === T.id && u.pack); if (b) this.scene.look(b.x, b.z + 4) }
    else if (code === k.alert) { if (this.alarmAt) this.scene.look(this.alarmAt.x, this.alarmAt.z + 3) }
    else if (code === k.hero) this.selectHero()
    else if (code === k.army) this.select(this.army())
    else if (code === k.idle) this.idle()
    else if (code === k.doctrine) this.store.set({ panel: S.panel === 'doctrine' ? '' : 'doctrine' })
    else if (code === k.economy) this.store.set({ panel: S.panel === 'economy' ? '' : 'economy' })
    else if (code === k.next) { const p = this.picked(); if (p.types.length > 1) { this.sub = p.types[(p.types.indexOf(p.sub) + 1) % p.types.length]; this.hudT = 0 } }
    else if (code === k.bars) this.settings({ bars: this.set.bars === 'all' ? 'auto' : 'all' })
    else if (code === k.pause) { if (this.match.kind !== 'net') { this.match.paused = !this.match.paused; this.note(this.match.paused ? 'Paused' : 'Carry on') } }
    else if (this.place && code === 'KeyR' && !this.place.t.includes('wall')) this.place.rot ^= 1
    else { const i = k.cards.indexOf(code); if (i >= 0) this.act(i, { shift: e.shiftKey }) }
  }
  selectHero() { const id = this.T?.hero?.id; if (!id) return; if (this.sel.has(id) && this.sel.size === 1) this.center([id]); this.select([id]) }
  idle() { const l = this.w.s.units.filter((u) => u.team === this.view.team && !u.dead && !u.o && ['worker', 'spread'].includes(UNITS[u.t].role) || (u.team === this.view.team && u.pack && !u.o)); if (!l.length) { this.note('Nobody is idle'); return } this.idleN = ((this.idleN ?? -1) + 1) % l.length; this.select([l[this.idleN].id]); this.center([l[this.idleN].id]) }
}
const rank = (t, unit) => (unit ? (UNITS[t].hero ? 9999 : UNITS[t].role === 'army' || UNITS[t].role === 'siege' ? 2000 + UNITS[t].cost[0] : UNITS[t].role === 'support' ? 1000 : 0) : BUILDINGS[t].train || BUILDINGS[t].hatch ? 2 : 1)
export { Match, load, save, drop }
