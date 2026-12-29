// Where, when and how loud. The simulation says what made a noise; this file lets it travel: speed of sound, air, woods and hills, echoes, and what the ear makes of it.
import { SOUNDS, SR, utter } from './synth.js'
import { Echo } from './echo.js'
import { loss, LOUD } from '../sim/hearing.js'
import { clamp, lerp, smooth } from '../sim/noise.js'

export const settings = { master: 0.8, sfx: 1, ambient: 0.9, voices: false }
let ctx = null, master, sfx, amb, ui, muffle, duckG, T = null, echo = null, W = null, ear = { p: [0, 0, 0], r: [1, 0, 0], f: [0, 0, -1] }, rate = 1, held = false
const store = new Map(), queue = [], loops = new Map(), S = { t: 0, birds: 0, hush: 0, beat: 0, phase: 0, wind: 0, busy: null }
const pick = (n) => Math.floor(Math.random() * n), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
// decibels at the ear to loudspeaker level: the range is squeezed so that a footstep and a rifle fit in one pair of headphones
export const amp = (L) => Math.min(1, 10 ** (((L - 116) * 0.46) / 20))

// ------------------------------------------------ plumbing
export function build(c) {
  ctx = c; const gain = (to, v = 1) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g }
  const lim = c.createWaveShaper(); lim.curve = new Float32Array(4097).map((_, i) => { const x = (i / 2048 - 1) * 4, m = Math.abs(x); return Math.sign(x) * (m < 0.72 ? m : 0.72 + 0.26 * Math.tanh((m - 0.72) / 0.26)) }); lim.connect(c.destination); const half = gain(lim, 0.25); master = gain(half); const press = c.createDynamicsCompressor(); press.threshold.value = -14; press.ratio.value = 4; press.attack.value = 0.002; press.release.value = 0.22; press.connect(master)
  muffle = c.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 20000; muffle.connect(press); duckG = gain(muffle); sfx = gain(muffle); amb = gain(duckG); ui = gain(master); levels(); return c
}
export function resume() { if (!ctx) { const A = globalThis.AudioContext; if (!A) return; build(new A({ latencyHint: 'interactive' })); warm() } if (ctx.state === 'suspended') ctx.resume() }
export const suspend = () => ctx?.suspend?.()
export const parts = () => ({ ctx, master, heard, store }) // for tools/sound.mjs
export function levels() { if (!ctx) return; const t = ctx.currentTime; master.gain.setTargetAtTime(settings.master, t, 0.05); sfx.gain.setTargetAtTime(settings.sfx, t, 0.05); ui.gain.setTargetAtTime(settings.sfx * 0.5, t, 0.05); amb.gain.setTargetAtTime(settings.ambient * (held ? 0.35 : 1), t, 0.2) }
export function hush(on) { held = on; levels(); if (ctx) muffle.frequency.setTargetAtTime(on ? 900 : 20000, ctx.currentTime, 0.25) }
// compute the samples a few at a time while menus are up
function warm() { const l = Object.keys(SOUNDS), go = () => { const t = performance.now(); while (l.length && performance.now() - t < 9) sound(l.shift()); if (l.length) setTimeout(go, 24) }; setTimeout(go, 60) }
const pack = (a) => { const b = ctx.createBuffer(1, a.length, SR); b.copyToChannel(a, 0); return b }
function sound(name) { let b = store.get(name); if (!b) { b = pack(SOUNDS[name]()); store.set(name, b) } return b }
export const setValley = (t) => { T = t; echo = new Echo(t) }

// one sound now or `wait` real seconds from now. cut: lowpass in Hz. pan -1..1
function start(name, { gain = 1, pan = 0, cut = 0, wait = 0, speed = 1, to = sfx } = {}) {
  if (!ctx || ctx.state !== 'running' || gain < 0.0012) return null; const s = ctx.createBufferSource(), g = ctx.createGain(), at = ctx.currentTime + wait; s.buffer = typeof name === 'string' ? sound(name) : name; s.playbackRate.value = speed * lerp(0.35, 1, rate); g.gain.value = gain; let n = s; if (cut && cut < 15000) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(90, cut); f.Q.value = 0.3; n.connect(f); n = f } n.connect(g); n = g; if (pan) { const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); n.connect(p); n = p } n.connect(to); s.start(at); return s
}
// where it seems to come from, what the air has left of it
const side = (p) => { const d = [p[0] - ear.p[0], p[1] - ear.p[1], p[2] - ear.p[2]], l = Math.hypot(...d) || 1; return { pan: ((d[0] * ear.r[0] + d[1] * ear.r[1] + d[2] * ear.r[2]) / l) * 0.85 * smooth(0.2, 2.5, l), back: (d[0] * ear.f[0] + d[1] * ear.f[1] + d[2] * ear.f[2]) / l < -0.2 ? 0.7 : 1, d: l } }
const dull = (d, hidden) => (16000 * Math.exp(-d / 420) + 330 + 900 * Math.exp(-d / 1800)) * (hidden ? 0.5 : 1)
// wait for world time `at`, so slow motion and pauses carry sound with them
const later = (at, fn) => queue.push({ at, fn })
const heard = [] // for tools/sound.mjs: [name, world time, decibels]
function travel(w, p, db, name, o = {}) {
  const d = dist(p, ear.p), L0 = db - 20 * Math.log10(Math.max(1, d)); if (L0 < 14) return; const L = d < 3 ? db : db - loss(w, p, ear.p), t = (o.at ?? w.t) + d / w.air.c; if (L < 16) return; if (heard.on) heard.push([name, t - w.t, L]); const hidden = L < L0 - d * 0.0055 - 9
  later(t, (wait) => { const q = side(p); start(name, { gain: amp(L) * (o.gain ?? 1), pan: q.pan, cut: Math.min(o.cut ?? 20000, dull(q.d, hidden) * q.back), wait, speed: (o.speed ?? 1) * (0.96 + Math.random() * 0.08), to: o.to }) }); return { d, L, t }
}
// a bang also comes back from the valley walls
function answer(w, p, db, big = 1) { if (!echo) return; for (const e of echo.paths(p, ear.p, w.air.c)) { const L = db + 20 * Math.log10(e.gain); if (L < 30) continue; const t = w.t + dist(p, ear.p) / w.air.c + e.delay; if (heard.on) heard.push(['echo', t - w.t, L]); later(t, (wait) => start(`echo${pick(3)}`, { gain: amp(L) * 0.9 * big, pan: side(e.p).pan, cut: 900 - 420 * clamp(e.delay / 4), wait, speed: 0.85 + Math.random() * 0.2 })) } }
const ring = (k) => { if (!ctx) return; const t = ctx.currentTime; duckG.gain.cancelScheduledValues(t); duckG.gain.setTargetAtTime(1 - 0.75 * k, t, 0.01); duckG.gain.setTargetAtTime(1, t + 0.25 + k * 0.9, 0.5 + k) }

// ------------------------------------------------ rifles
const kindOf = (L) => ({ kestrel: 'kestrel', warden: 'warden', drover: 'drover', hush: 'hush' })[L.rifle] ?? 'mg'
function shot(ev, w) {
  const L = ev.load, id = kindOf(L), mine = ev.who === 'you'; S.hush = w.t + 45 + Math.random() * 40
  if (mine) {
    const quiet = L.quiet && ev.can, name = quiet ? `sub_${id === 'hush' ? 'hush' : 'drover'}` : ev.can && id !== 'hush' ? `can_${id}` : id === 'hush' ? 'can_kestrel' : `gun_${id}`; later(w.t, (wait) => { start(name, { gain: quiet ? 0.3 : ev.can ? 0.62 : 1, wait }); if (!L.quiet) start(`rip${pick(2)}`, { gain: ev.can ? 0.17 : 0.24, wait: wait + 0.05, cut: 5200 }) }); if (!ev.can) ring(id === 'warden' ? 0.8 : 0.55); answer(w, ev.p, ev.loud, 1)
    const G = w.player.G; if (G.R.action === 'bolt') { const c = G.R.cycle; for (const [k, n, g] of [[0.27, 'boltup', 0.2], [0.4, 'boltback', 0.26], [0.5, 'brass', 0.05], [0.66, 'boltfwd', 0.26], [0.78, 'boltdown', 0.2]]) later(w.t + c * k, (wait) => start(n, { gain: g, wait, pan: 0.12 })) } else later(w.t + 0.03, (wait) => { start('boltfwd', { gain: 0.16, wait, speed: 1.25 }); start('brass', { gain: 0.05, wait: wait + 0.35, pan: 0.5 }) }); return
  }
  const d = dist(ev.p, ear.p), n = d < 60 ? 'gun_mg' : d < 260 ? 'gun_mg' : `far${pick(3)}`; travel(w, ev.p, ev.loud, n); if (!ev.mg || Math.random() < 0.25) answer(w, ev.p, ev.loud - 4, 0.8)
}
// ------------------------------------------------ what happened
const HIT = { steel: ['steel', 3], armour: ['steel', 3], sheet: ['tin', 3], glass: ['glass', 2], wood: ['wood', 3], tree: ['wood', 3], brick: ['stone', 3], stone: ['stone', 3], concrete: ['stone', 3], leaves: ['cloth', 3], dirt: ['dirt', 3], earth: ['dirt', 3], cloth: ['cloth', 3], flesh: ['flesh', 3], vest: ['tin', 3], helmet: ['tin', 3], water: ['splash', 0] }
const ground = (w, p) => { const f = w.solids?.floor?.(p[0], p[2], p[1] + 0.4, 0.2) ?? -1e9; if (f > T.height(p[0], p[2]) + 0.12) return 'wood'; if (w.env.wet > 0.7 || T.map(T.damp, p[0], p[2]) > 0.55) return 'wet'; if (T.map(T.path, p[0], p[2]) > 0.45) return 'gravel'; if (T.map(T.rock, p[0], p[2]) > 0.45) return 'rock'; return T.canopy(p[0], p[2]) > 0.4 ? 'forest' : 'grass' }
const DO = {
  shot, step: (e, w) => { const mine = e.who === w.player, d = dist(e.p, ear.p); if (!mine && d > 45) return; const k = ground(w, e.p); travel(w, e.p, LOUD.step + 16 + 9 * Math.log2(Math.max(0.2, e.loud)), `step_${k}${pick(4)}`, { gain: mine ? 1.5 : 1 }); if (mine && e.loud > 0.9) start(`cloth${pick(3)}`, { gain: 0.035 * e.loud, wait: 0.05 }) },
  struck: (e, w) => { const [n, c] = HIT[e.stuff] ?? HIT.dirt, base = e.stuff === 'armour' ? LOUD.plate : n === 'steel' || n === 'tin' ? LOUD.plate - 3 : LOUD.hit + 3; travel(w, e.p, base, n + (c ? pick(c) : '')); if (e.stuff === 'armour') answer(w, e.p, LOUD.plate + 8, 0.7) }, wound: (e, w) => travel(w, e.p, LOUD.hit + 6, `flesh${pick(3)}`), ricochet: (e, w) => travel(w, e.p, LOUD.hit + 6, `whine${pick(3)}`),
  snap: (e, w) => { const near = clamp(1 - e.miss / 30); later(w.t, (wait) => { start(`crack${pick(4)}`, { gain: 0.35 + 0.6 * near, pan: side(e.p).pan, wait }); start(`rip${pick(2)}`, { gain: 0.1 * near, wait: wait + 0.03, cut: 3000 }) }); if (near > 0.6) ring(0.3) }, death: (e, w) => later(w.t + 0.55, () => travel(w, e.p, LOUD.fall + 14, 'body')),
  lightning: (e, w) => { const d = e.dist, near = d < 1500; if (heard.on) heard.push(['thunder', dist(e.p, ear.p) / w.air.c, LOUD.thunder - 20 * Math.log10(d)]); later(w.t + dist(e.p, ear.p) / w.air.c, (wait) => { start(near ? 'thunder0' : `thunder${1 + pick(2)}`, { gain: clamp(1.15 - d / 5200, 0.35, 1), cut: 7000 * Math.exp(-d / 1300) + 260, pan: side(e.p).pan * 0.6, wait, speed: 0.85 + Math.random() * 0.25 }) }) },
  blast: (e, w) => { travel(w, e.p, LOUD.blast, 'boom1', { gain: 1.1, cut: 1400 }); answer(w, e.p, LOUD.blast, 1.3) }, burst: (e, w) => { const q = travel(w, e.p, LOUD.burst, `boom${pick(2)}`, { gain: 1.2 }); answer(w, e.p, LOUD.burst, 1.2); if (q && q.d < 70) later(q.t, () => { ring(1); start('ears', { gain: 0.09 * (1 - q.d / 70) }) }) }, cookoff: (e, w) => travel(w, e.p, LOUD.burst - 14, 'boom0'), mortar: (e, w) => { travel(w, e.p, LOUD.mortar, 'launch'); answer(w, e.p, LOUD.mortar, 0.9) }, whistle: (e) => start('whistle', { gain: 0.32 * Math.exp(-dist(e.p, ear.p) / 260), pan: side(e.p).pan }), smoke: (e, w) => travel(w, e.p, 104, 'cloth1'), engine: (e, w) => travel(w, e.p, 108, 'tin0'), gundown: (e, w) => travel(w, e.p, 112, 'steel0', { speed: 0.6 }),
  reload: (e, w) => { const r = w.player.G.R.reload; for (const [k, n] of [[0.18, 'magout'], [0.3, 'cloth1'], [0.62, 'magin'], [0.86, 'boltfwd']]) later(w.t + r * k, (wait) => start(n, { gain: 0.26, wait })) }, dry: () => start('dry', { gain: 0.25 }), cloth: () => start('rustle', { gain: 0.13 }), rest: () => start(`wood${pick(3)}`, { gain: 0.07, cut: 1800 }), land: () => start('body', { gain: 0.3 }), hurt: () => { start('flesh0', { gain: 0.8 }); ring(0.7) },
  bark: (e, w) => travel(w, e.p, LOUD.shout + 10, `bark${Math.floor(Math.random() * 3)}`, { gain: 0.8 }), yelp: (e, w) => travel(w, e.p, LOUD.shout + 4, 'yelp', { gain: 0.7 }),
  voice: (e, w) => { const seed = (e.who?.id ?? 3) + (e.who?.face ?? 0); travel(w, e.p, LOUD.shout + 6, pack(utter(e.text, seed, 1)), { gain: 0.75 }) }, radio: (e, w) => { if (dist(e.p, ear.p) < 60) { travel(w, e.p, LOUD.radio + 14, 'squelch') } }, drone: () => start('tin1', { gain: 0.2 }), lost: () => start('body', { gain: 0.6 }), say: (e) => { if (settings.voices && e.from === 'mate') speak(e.text) },
}
// a spoken call, only with a voice that lives on this computer, so nothing you play is sent anywhere
function speak(text) { const y = globalThis.speechSynthesis; if (!y) return; const v = y.getVoices().filter((q) => q.localService && q.lang.startsWith('en')), u = new SpeechSynthesisUtterance(text); if (!v.length) return; u.voice = v.find((q) => /david|mark|guy|male/i.test(q.name)) ?? v[0]; u.rate = 1.12; u.pitch = 0.85; u.volume = clamp(settings.master * settings.sfx * 0.8); y.speak(u) }
export function on(ev, w) { if (ctx && ctx.state === 'running') DO[ev.k]?.(ev, w) }
const UI = { click: [0.3], ring: [0.22], beep: [0.2], dry: [0.4], cloth: [0.25], rustle: [0.3], goal: [0.4], pick: [0.5], move: [0.28] }
export function play(name, k = 0) { const g = UI[name]?.[0] ?? 0.3; start(name === 'click' ? `click${k}` : name === 'beep' ? (k ? 'beep2' : 'beep') : name === 'cloth' ? 'cloth0' : name, { gain: g, to: ui, speed: 0.97 + Math.random() * 0.06 }) }

// ------------------------------------------------ things that keep sounding
function hold(key, name, gain, { pan = 0, cut = 20000, speed = 1, to = amb, slow = 0.12 } = {}) {
  let l = loops.get(key); if (!l) { if (gain < 0.002) return; const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner(); s.buffer = sound(name); s.loop = true; f.type = 'lowpass'; f.Q.value = 0.3; g.gain.value = 0; s.connect(f).connect(g).connect(p).connect(to); s.start(0, Math.random() * s.buffer.duration); l = { s, f, g, p }; loops.set(key, l) } const t = ctx.currentTime; l.g.gain.setTargetAtTime(gain, t, slow); l.f.frequency.setTargetAtTime(clamp(cut, 60, 20000), t, slow); l.p.pan.setTargetAtTime(clamp(pan, -1, 1), t, slow); l.s.playbackRate.setTargetAtTime(speed * lerp(0.4, 1, rate), t, 0.1); l.seen = S.n
}
const stop = (k) => { const l = loops.get(k); if (!l) return; l.g.gain.setTargetAtTime(0, ctx.currentTime, 0.15); l.s.stop(ctx.currentTime + 0.9); loops.delete(k) }
export function scene(w) { W = w; queue.length = 0; S.hush = 0; S.birds = 0; if (ctx) for (const k of [...loops.keys()]) stop(k); heard.length = 0; globalThis.speechSynthesis?.cancel() }
const LOOP = { saw: 'saw', generator: 'generator', helicopter: 'rotor', jet: 'jet', jeep: 'diesel', truck: 'diesel' }
function machines(w) {
  for (const m of w.maskers) {
    const kind = m.kind ?? m.id, name = LOOP[kind] ?? 'diesel'; let p = m.p; if (m.j) p = m.j.at(w.t - dist(m.j.at(w.t), ear.p) / w.air.c); const d = dist(p, ear.p), db = m.level(w.t - d / w.air.c); if (db <= 0) { continue } const L = db - loss(w, p, ear.p), q = side(p), v = m.v, gone = w.t - (m.at ?? -9), dop = gone > 0.02 && gone < 1 ? clamp(1 - (d - m.was) / (gone * w.air.c), 0.72, 1.4) : 1; m.was = d; m.at = w.t; m.dop = lerp(m.dop ?? 1, dop, 0.2)
    hold(m, name, amp(L + 6) * 1.5, { pan: q.pan, cut: dull(d) * q.back * (kind === 'jet' ? 0.35 : 1), speed: m.dop * (kind === 'saw' ? (db > LOUD.saw - 1 ? 0.9 : 1.02) : v && kind !== 'helicopter' ? 0.8 + Math.abs(v.v ?? 0) * 0.055 : 1), to: sfx })
  }
  for (const d of w.drones ?? []) if (!d.down && !d.gone) { const q = side(d.p), L = 78 - loss(w, d.p, ear.p); hold(d, 'buzz', amp(L + 6), { pan: q.pan, cut: dull(q.d), speed: 0.95 + d.speed * 0.012, to: sfx }) }
}
const BIRDS = ['bird0', 'bird1', 'bird2', 'bird3', 'bird4', 'bird5']
function nature(w, e, t, dt) {
  const p = ear.p, wood = T.canopy(p[0], p[2]), damp = T.map(T.damp, p[0], p[2]), o = [0, 0, 0]; let v = 2.2; if (w) { w.wind.at([p[0], p[1] + 1.5, p[2]], w.t, o); v = Math.hypot(...o) } S.wind = lerp(S.wind || v, v, clamp(dt * 2.5)); const x = S.wind, rain = e.rain ?? 0
  hold('wind', 'wind', amp(38 + x * 5.2) * 0.75, { cut: 420 + x * 130, slow: 0.3 }); hold('leaves', 'leaves', amp(26 + x * 5 + wood * 9) * 0.8, { cut: 3200 + x * 500, slow: 0.25 }); hold('rain', 'rain', rain > 0.02 ? amp(52 + 26 * rain) * 1.5 : 0, { cut: 9000 - wood * 3500 }); hold('patter', 'patter', rain > 0.02 && w ? amp(48 + 22 * rain) * (0.7 + wood * 0.7) : 0)
  if (damp > 0.03 || !w) { const R = T.head.river; let b = 1e9, q = R[0]; for (let i = 0; i < R.length; i += 3) { const d = (R[i][0] - p[0]) ** 2 + (R[i][1] - p[2]) ** 2; if (d < b) { b = d; q = R[i] } } const d = Math.sqrt(b); hold('river', 'river', amp(66 - 13 * Math.log10(Math.max(4, d)) + damp * 6), { pan: side([q[0], q[2], q[1]]).pan * smooth(5, 40, d), cut: 900 + 6000 * Math.exp(-d / 90) }) } else hold('river', 'river', 0)
  const h = e.hour ?? 7, dry = smooth(0.12, 0.02, rain) * (1 - (e.storm ?? 0)), night = Math.max(smooth(19.2, 20.4, h), smooth(5.6, 4.6, h)); hold('crickets', 'crickets', amp(34 + 6 * (1 - wood)) * dry * Math.max(night, smooth(24, 30, e.tempC ?? 10) * 0.8), { cut: 9000 })
  // songbirds, most of them at first light; a shot silences them
  if ((S.birds -= dt) < 0) { const dawn = Math.max(smooth(5.4, 6, h) * smooth(9.5, 7.5, h), 0.32 * smooth(5.4, 6, h) * smooth(20, 19, h)); S.birds = lerp(9, 1.3, dawn) * (0.4 + Math.random() * 1.2); if ((!w || w.t > S.hush) && dry > 0.5) { const a = Math.random() * 6.283, d = 14 + Math.random() * 90, q = [p[0] + Math.sin(a) * d, p[1] + 7, p[2] + Math.cos(a) * d]; if (night > 0.6) { if (Math.random() < 0.12) start('owl', { gain: 0.05, pan: side(q).pan, cut: 1500, to: amb }) } else if (dawn > 0.05 && T.canopy(q[0], q[2]) + 0.15 > Math.random()) start(BIRDS[pick(6)], { gain: amp(74 - 20 * Math.log10(d)) * 1.2, pan: side(q).pan, cut: dull(d * 2.4), speed: 0.9 + Math.random() * 0.22, to: amb }) } }
}
// the shooter hears his own chest
function body(P) {
  const s = P.S, hard = smooth(78, 150, s.hr), close = P.scoped ? 1 : 0; if (s.beat < S.beat) { const g = 0.42 * hard + (s.holding ? 0.22 : 0) + close * 0.05 + (P.health < 0.5 ? 0.3 : 0); if (g > 0.03) start('heart', { gain: g }) } S.beat = s.beat
  if (!s.holding) { if (s.phase < S.phase) start(`in${pick(2)}`, { gain: 0.02 + 0.13 * hard + close * 0.02, speed: 1 + hard * 0.5 }); else if (s.phase >= 0.36 && S.phase < 0.36) start(`out${pick(2)}`, { gain: 0.025 + 0.16 * hard + close * 0.025, speed: 1 + hard * 0.45 }) } S.phase = s.phase; if (s.cough > 0 && !S.gasp) start('out0', { gain: 0.3, speed: 1.3 }); S.gasp = s.cough > 0
}
export function update(w, dt, at = null, r = 1) {
  if (!ctx || ctx.state !== 'running') return; rate = r; S.n = (S.n ?? 0) + 1; if (at) ear = at; const real = dt / Math.max(0.02, r)
  if (w) { for (let i = queue.length - 1; i >= 0; i--) { const q = queue[i]; if (q.at <= w.t + dt * 1.2) { queue.splice(i, 1); q.fn(Math.max(0, (q.at - w.t) / Math.max(0.05, r))) } } body(w.player); if (!held) muffle.frequency.setTargetAtTime(r < 0.8 ? 1300 : 20000, ctx.currentTime, 0.08) }
  if ((S.t -= real) > 0) return; S.t = 0.08; const e = w ? w.env : { hour: 6.7, rain: 0, storm: 0, tempC: 8 }; if (!T) return; if (!w) ear = { p: [-160, T.height(-160, -370) + 1, -370], r: [0.8, 0, -0.6], f: [-0.6, 0, -0.8] }; nature(w, e, w?.t ?? 0, 0.08); if (w) machines(w); for (const [k, l] of loops) if (typeof k !== 'string' && l.seen !== S.n) stop(k); void W
}
