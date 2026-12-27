// Everything you hear is synthesised here. Weapons are three layers each: a crack, a body and a tail.
// Every monster has its own pitch band and timbre, so you can tell who is behind you without looking.
export const settings = { master: 0.8, sfx: 0.9, music: 0.6 }
export let ctx = null
let master, sfx, tells, musicBus, verb, noiseBuf, curve, duck
const ear = { pos: [0, 0, 0] }, last = {}
export const bus = () => musicBus
export const buses = () => ({ sfx, tells, music: musicBus })

export function init() {
  if (ctx) return ctx
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext
  if (!AC) return null
  return build(new AC({ latencyHint: 'interactive' }))
}
// Also used by the offline loudness check.
export function build(c) {
  ctx = c; master = c.createGain(); const comp = c.createDynamicsCompressor(); comp.threshold.value = -13; comp.ratio.value = 6; comp.attack.value = 0.002; comp.release.value = 0.14; comp.connect(master)
  // Last stop: straight through up to 0.7, then bending over, so a pile of explosions gets dense instead of crackling.
  const half = c.createGain(), lim = c.createWaveShaper(); half.gain.value = 0.25; lim.curve = new Float32Array(4097).map((_, i) => { const x = (i / 2048 - 1) * 4, m = Math.abs(x); return Math.sign(x) * (m < 0.7 ? m : 0.7 + 0.28 * Math.tanh((m - 0.7) / 0.28)) }); master.connect(half).connect(lim).connect(c.destination)
  ;[sfx, tells, duck] = [0, 0, 0].map(() => { const g = c.createGain(); g.connect(comp); return g }); musicBus = c.createGain(); musicBus.connect(duck)
  noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  // Stone hall: early slaps, then a dark tail.
  const N = Math.floor(c.sampleRate * 2.1), ir = c.createBuffer(2, N, c.sampleRate); for (let k = 0; k < 2; k++) { const b = ir.getChannelData(k); let lp = 0; for (let i = 0; i < N; i++) { const u = i / N; lp += ((Math.random() * 2 - 1) - lp) * (0.55 - 0.42 * u); b[i] = lp * (1 - u) ** 3.4 } for (const t of [0.013, 0.029, 0.047, 0.071]) b[Math.floor((t + k * 0.004) * c.sampleRate)] += 0.7 }
  verb = c.createConvolver(); verb.buffer = ir; const vg = c.createGain(); vg.gain.value = 0.2; verb.connect(vg).connect(comp); sfx.connect(verb)
  curve = new Float32Array(1024).map((_, i) => Math.tanh(((i / 1023) * 2 - 1) * 5)); applyVolumes()
  return c
}
export function resume() { init(); if (ctx?.state === 'suspended') ctx.resume() }
export function suspend() { ctx?.suspend?.() }
export function applyVolumes() { if (!ctx) return; master.gain.value = settings.master; sfx.gain.value = settings.sfx * 0.8; tells.gain.value = settings.sfx * 1.1; musicBus.gain.value = settings.music * 0.5 }
export function setListener(p, f) {
  ear.pos = p
  if (!ctx) return
  const l = ctx.listener
  if (l.positionX) { l.positionX.value = p[0]; l.positionY.value = p[1]; l.positionZ.value = p[2]; l.forwardX.value = f[0]; l.forwardY.value = f[1]; l.forwardZ.value = f[2]; l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0 } else { l.setPosition?.(...p); l.setOrientation?.(...f, 0, 1, 0) }
}
function out(pos, b, roll = 1) {
  if (!pos) return b
  if (Math.hypot(pos[0] - ear.pos[0], pos[1] - ear.pos[1], pos[2] - ear.pos[2]) > 85) return null
  const p = ctx.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = 7; p.rolloffFactor = roll
  if (p.positionX) { p.positionX.value = pos[0]; p.positionY.value = pos[1]; p.positionZ.value = pos[2] } else p.setPosition(...pos)
  p.connect(b); return p
}
export function env(g, t, a, d, peak) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d) }
export function noise(o, t, dur, freq, q = 1, peak = 0.5, type = 'bandpass', sweep = null, a = 0.002) { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q; if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur + a); const g = ctx.createGain(); env(g, t, a, dur, peak); s.connect(f).connect(g).connect(o); s.start(t, Math.random()); s.stop(t + dur + a + 0.05) }
export function tone(o, t, dur, f0, f1, type = 'sine', peak = 0.5, a = 0.003, vib = 0) { const s = ctx.createOscillator(); s.type = type; s.frequency.setValueAtTime(f0, t); if (f1 && f1 !== f0) s.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + a + dur); const g = ctx.createGain(); env(g, t, a, dur, peak); if (vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 6.5; lg.gain.value = f0 * vib; l.connect(lg).connect(s.frequency); l.start(t); l.stop(t + dur + a + 0.05) } s.connect(g).connect(o); s.start(t); s.stop(t + dur + a + 0.05) }
export function grit(o, k = 1) { const w = ctx.createWaveShaper(); w.curve = curve; const g = ctx.createGain(); g.gain.value = k; w.connect(g).connect(o); return w }
function boom(o, t, { click = 3000, body = 70, end = 35, len = 0.3, tail = 0.3, gain = 1 } = {}) { noise(o, t, 0.03, click, 0.8, 0.5 * gain, 'highpass'); tone(grit(o, 0.7), t, len, body, end, 'sine', 0.85 * gain); noise(o, t + 0.01, tail, 900, 0.5, 0.35 * gain, 'lowpass', 120) }
export const chord = (o, t, fs, dur, type = 'triangle', peak = 0.12, gap = 0.06, a = 0.01) => fs.forEach((f, i) => tone(o, t + i * gap, dur, f, null, type, peak, a))
export const bell = (o, t, f, dur, p) => { tone(o, t, dur, f, null, 'sine', p); tone(o, t, dur * 0.6, f * 2.76, null, 'sine', p * 0.45); tone(o, t, dur * 0.3, f * 5.4, null, 'sine', p * 0.2) }
// A throat: a buzzing source through two resonances.
function voice(o, t, dur, f0, f1, v1, v2, peak, { type = 'sawtooth', a = 0.02, rasp = 0, vib = 0 } = {}) { for (const [f, q, k] of [[v1, 5, 1], [v2, 8, 0.55]]) { const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; b.connect(o); tone(b, t, dur, f0, f1, type, peak * k * 2.4, a, vib) } if (rasp) noise(o, t, dur, v1 * 1.4, 1.2, peak * rasp, 'bandpass', v1, a) }
const R = (a, b) => a + Math.random() * (b - a)

const GUN = {
  1: (o, t, e) => { if (e.alt) { boom(o, t, { click: 2600, body: 150, end: 45, len: 0.2, tail: 0.22, gain: 0.85 }); tone(o, t, 0.3, 1900, 700, 'triangle', 0.2); return } noise(o, t, 0.025, 3800, 0.8, 0.42, 'highpass'); tone(grit(o, 0.45), t, 0.06, R(270, 300), 85, 'triangle', 0.5); tone(o, t, 0.05, R(1500, 1700), 900, 'square', 0.06); noise(o, t + 0.045, 0.02, 2600, 5, 0.16) },
  // The Confessor: crack, a chest-high body, sub, a long stone tail, then the barrels snapping shut.
  2: (o, t) => {
    noise(o, t, 0.045, 2400, 0.6, 1.1, 'highpass'); noise(grit(o, 0.75), t, 0.13, 1300, 0.6, 1.3, 'lowpass', 260); tone(grit(o, 0.95), t, 0.24, 165, 38, 'sine', 1.2); tone(o, t, 0.42, 74, 29, 'sine', 1.1); noise(o, t + 0.03, 0.75, 750, 0.4, 0.42, 'lowpass', 90, 0.01); noise(o, t + 0.012, 0.09, 1000, 0.6, 0.8, 'lowpass', 200)
    tone(o, t + 0.24, 0.05, 900, 520, 'square', 0.07); noise(o, t + 0.24, 0.035, 2400, 4, 0.24); noise(o, t + 0.3, 0.03, 4200, 6, 0.12); noise(o, t + 0.58, 0.045, 1500, 3, 0.4); tone(o, t + 0.58, 0.07, 240, 110, 'triangle', 0.4)
  },
  3: (o, t, e) => { if (e.alt) { for (let i = 0; i < 4; i++) noise(o, t + i * 0.012, 0.06, 3200 + i * 500, 2, 0.4); tone(grit(o, 0.5), t, 0.14, 320, 80, 'sawtooth', 0.5); bell(o, t, 1900, 0.2, 0.12); return } noise(o, t, 0.03, 3000, 0.7, 0.5, 'highpass'); tone(grit(o, 0.6), t, 0.07, R(190, 215), 60, 'sawtooth', 0.5); noise(o, t, 0.08, 1100, 0.7, 0.4, 'lowpass', 300) },
  4: (o, t) => { noise(o, t, 0.4, 420, 0.7, 0.8, 'bandpass', 1800, 0.012); tone(grit(o, 0.6), t, 0.18, 125, 48, 'sine', 0.85); noise(o, t, 0.05, 1400, 1, 0.5) },
  5: (o, t, e) => { if (e.alt) { tone(o, t, 0.2, 300, 1100, 'square', 0.14); boom(o, t, { body: 110, gain: 0.5 }); return } noise(o, t, 0.05, 5200, 0.6, 0.7, 'highpass'); tone(grit(o, 0.5), t, 0.3, 1500, 110, 'sawtooth', 0.55); tone(o, t, 0.55, 2100, 1900, 'sine', 0.16); tone(o, t, 0.3, 82, 34, 'sine', 0.9); noise(o, t + 0.05, 0.5, 3400, 2, 0.16, 'bandpass', 700) },
  6: (o, t, e) => { for (const f of e.alt ? [55, 82, 110] : [98, 147, 196, 247, 294, 392]) { tone(grit(o, 0.2), t, 1.2, f, f * (e.alt ? 0.7 : 1.01), 'sawtooth', 0.34, 0.02) } boom(o, t, { body: 55, end: 25, len: 0.7, tail: 0.9, gain: 1.1 }) },
}
// Monsters: wake (noticed you), tell (about to attack), pain, die.
const V = {
  penitent: { wake: (o, t) => voice(o, t, 0.32, 150, 210, 760, 1250, 0.4, { rasp: 0.7 }), tell: (o, t) => { voice(o, t, 0.2, 190, 290, 900, 1500, 0.45, { rasp: 0.8 }) }, die: (o, t) => voice(o, t, 0.35, 230, 95, 700, 1150, 0.4, { rasp: 0.9 }) },
  cantor: { wake: (o, t) => { voice(o, t, 0.32, 330, 330, 640, 1100, 0.42, { vib: 0.02 }); voice(o, t + 0.26, 0.4, 440, 440, 700, 1200, 0.42, { vib: 0.02 }) }, tell: (o, t) => { voice(o, t, 0.36, 440, 660, 800, 1300, 0.5, { vib: 0.02 }); tone(o, t, 0.4, 660, 990, 'sine', 0.16, 0.05) }, die: (o, t) => voice(o, t, 0.55, 440, 165, 700, 1100, 0.45, { vib: 0.05 }) },
  ratchet: { wake: (o, t) => { for (let i = 0; i < 7; i++) noise(o, t + i * (0.07 - i * 0.006), 0.02, 2300, 6, 0.8); voice(o, t + 0.3, 0.2, 520, 760, 1700, 2600, 0.3, { type: 'square' }) }, tell: (o, t) => { for (let i = 0; i < 5; i++) noise(o, t + i * 0.045, 0.018, 1900 + i * 300, 6, 0.9); voice(o, t + 0.12, 0.22, 600, 1100, 1900, 2800, 0.42, { type: 'square' }) }, die: (o, t) => { voice(o, t, 0.3, 900, 250, 1600, 2400, 0.35, { type: 'square' }); for (let i = 0; i < 4; i++) noise(o, t + 0.08 + i * 0.06, 0.03, 1500 - i * 200, 5, 0.5) } },
  censer: { wake: (o, t) => { voice(o, t, 0.6, 72, 88, 300, 620, 0.7, { rasp: 0.3 }); noise(o, t + 0.1, 0.5, 5200, 0.8, 0.16, 'highpass', null, 0.1) }, tell: (o, t) => { for (let i = 0; i < 4; i++) tone(o, t + i * 0.09, 0.09, 110 + i * 26, 160 + i * 34, 'sine', 0.65, 0.01); noise(o, t, 0.45, 4600, 0.9, 0.2, 'highpass', null, 0.2) }, die: (o, t) => { voice(o, t, 0.7, 95, 45, 320, 560, 0.7, { rasp: 0.4 }); noise(o, t, 0.9, 5200, 0.7, 0.2, 'highpass') } },
  lector: { wake: (o, t) => { tone(o, t, 0.5, 1568, null, 'sine', 0.26, 0.02); tone(o, t + 0.12, 0.5, 1661, null, 'sine', 0.24, 0.02) }, tell: (o, t) => { tone(o, t, 1.0, 1480, 2960, 'sine', 0.3, 0.12); tone(o, t, 1.0, 1490, 2990, 'triangle', 0.12, 0.12) }, die: (o, t) => { for (let i = 0; i < 6; i++) tone(o, t + i * 0.03, 0.25, 1400 + Math.random() * 2600, null, 'triangle', 0.14) } },
  seraph: { wake: (o, t) => chord(o, t, [1046, 1318, 1568], 0.5, 'sawtooth', 0.075, 0.05, 0.03), tell: (o, t) => { chord(o, t, [988, 1318], 0.32, 'sawtooth', 0.11, 0.09, 0.02); noise(o, t, 0.3, 900, 1, 0.3, 'bandpass', 2400, 0.1) }, die: (o, t) => { tone(o, t, 0.8, 1568, 260, 'sawtooth', 0.16); tone(o, t, 0.8, 1318, 220, 'sawtooth', 0.13) } },
  deacon: { wake: (o, t) => { for (const f of [110, 165, 220]) voice(o, t, 0.9, f, null, 420, 900, 0.24, { a: 0.12, vib: 0.01 }) }, tell: (o, t) => { for (const f of [147, 220, 294]) voice(o, t, 0.6, f, null, 480, 950, 0.3, { a: 0.1, vib: 0.01 }) }, die: (o, t) => { for (const f of [110, 156, 208]) voice(o, t, 0.9, f * 1.3, f * 0.6, 420, 800, 0.28, { vib: 0.03 }) } },
  martyr: { wake: (o, t) => voice(o, t, 0.5, 520, 880, 1200, 2100, 0.45, { vib: 0.06 }), tell: (o, t) => { for (let i = 0; i < 5; i++) tone(o, t + i * 0.09, 0.06, 1180 + i * 130, null, 'square', 0.17) }, die: (o, t) => voice(o, t, 0.3, 900, 420, 1200, 2000, 0.4) },
  bellringer: { wake: (o, t) => { bell(o, t, 98, 1.6, 0.6); voice(o, t + 0.1, 0.7, 62, 55, 240, 480, 0.8, { rasp: 0.4 }) }, tell: (o, t) => { bell(o, t, 131, 0.9, 0.6); voice(o, t, 0.5, 65, 98, 260, 520, 0.7, { rasp: 0.3 }) }, die: (o, t) => { bell(o, t, 87, 2, 0.6); voice(o, t, 1.1, 80, 36, 240, 460, 0.8, { rasp: 0.5 }) } },
  bellfounder: { wake: (o, t) => { bell(o, t, 65, 2.6, 0.9); voice(o, t, 1.4, 49, 41, 200, 420, 0.9, { rasp: 0.5 }) }, tell: (o, t) => { bell(o, t, 82, 1.2, 0.7); voice(o, t, 0.6, 52, 78, 220, 440, 0.8, { rasp: 0.4 }) }, die: (o, t) => { for (let i = 0; i < 4; i++) bell(o, t + i * 0.35, 87 - i * 9, 2, 0.6); voice(o, t, 2.2, 70, 26, 210, 420, 0.9, { rasp: 0.6 }) } },
  mother: { wake: (o, t) => { for (const f of [41, 61.7, 87.3, 116.5]) voice(o, t, 2.4, f, null, 260, 640, 0.42, { a: 0.3, vib: 0.01 }) }, tell: (o, t) => { for (const f of [58, 87, 123]) voice(o, t, 0.7, f, f * 1.5, 320, 760, 0.42, { a: 0.05 }) }, die: (o, t) => { for (const f of [116, 87, 61, 41]) voice(o, t, 3.5, f * 1.4, f * 0.4, 260, 600, 0.45, { a: 0.1, vib: 0.05 }) } },
}
const S = {
  explode: (o, t, e) => { const r = e.r ?? 4; boom(o, t, { click: 2200, body: 100 - r * 5, end: 26, len: 0.24 + r * 0.05, tail: 0.35 + r * 0.1, gain: 0.7 + r * 0.07 }); noise(o, t, 0.5, 500, 0.6, 0.35, 'bandpass', 110); if (e.look === 'choir') for (const f of [196, 294, 392, 494, 587]) tone(o, t, 1.8, f, null, 'sawtooth', 0.09) },
  hit: (o, t, e) => { if (e.plate) { bell(o, t, R(1250, 1450), 0.12, 0.16); return } noise(o, t, 0.045, 1700, 1, 0.28, 'bandpass', 500); tone(o, t, 0.05, 210, 95, 'sine', 0.35); if (e.weak) tone(o, t, 0.07, 1500, 1900, 'triangle', 0.16) },
  torn: (o, t) => { noise(o, t, 0.12, 900, 1.4, 0.5, 'bandpass', 260); noise(o, t + 0.02, 0.05, 2600, 3, 0.2) },
  sever: (o, t, e) => { if (e.plate) { bell(o, t, 620, 0.5, 0.3); boom(o, t, { click: 3000, body: 140, len: 0.12, tail: 0.15, gain: 0.7 }) } else { noise(o, t, 0.05, 2300, 2, 0.6); noise(o, t + 0.02, 0.2, 700, 1.6, 0.7, 'bandpass', 180); tone(o, t, 0.1, 140, 60, 'sine', 0.6) } },
  gib: (o, t, e) => { const k = e.e?.def?.big ? 1.25 : 1; noise(o, t, 0.22, 800, 1.2, 0.85 * k, 'bandpass', 150); tone(o, t, 0.16, 150, 42, 'sine', 0.8 * k); for (let i = 0; i < 5; i++) noise(o, t + 0.05 + i * R(0.03, 0.07), 0.05, R(350, 1100), 3, 0.42) },
  corpse: (o, t) => { noise(o, t, 0.1, 700, 1, 0.4, 'bandpass', 220); boom(o, t + 0.32, { click: 700, body: 80, len: 0.1, tail: 0.1, gain: 0.45 }) },
  stagger: (o, t) => { tone(o, t, 0.16, 740, 1480, 'square', 0.1); tone(o, t + 0.09, 0.2, 1480, null, 'triangle', 0.18) }, warded: (o, t) => { bell(o, t, 2100, 0.16, 0.14); tone(o, t, 0.1, 500, 380, 'triangle', 0.16) },
  kick: (o, t, e) => { noise(o, t, 0.08, 500, 1, 0.4, 'bandpass', 220); if (e.hit) boom(o, t + 0.01, { click: 1500, body: 115, end: 45, len: 0.15, tail: 0.12, gain: 0.9 }) }, exec: (o, t) => { boom(o, t, { click: 2400, body: 90, end: 30, len: 0.3, tail: 0.3, gain: 1.2 }); chord(o, t + 0.05, [523, 784, 1046], 0.25, 'triangle', 0.14, 0.03) },
  hook: (o, t) => { noise(o, t, 0.16, 2600, 4, 0.5, 'bandpass', 900); for (let i = 0; i < 6; i++) noise(o, t + 0.02 + i * 0.028, 0.02, 3400, 8, 0.3); bell(o, t + 0.1, 900, 0.15, 0.2) }, hookMiss: (o, t) => { noise(o, t, 0.12, 1600, 3, 0.25, 'bandpass', 700) }, hookEnd: (o, t) => noise(o, t, 0.06, 2200, 5, 0.25),
  jump: (o, t) => noise(o, t, 0.08, 500, 1, 0.24, 'bandpass', 900), djump: (o, t) => { noise(o, t, 0.13, 700, 1, 0.34, 'bandpass', 1900); tone(o, t, 0.1, 170, 90, 'sine', 0.3) }, dash: (o, t) => { noise(o, t, 0.2, 2000, 0.9, 0.5, 'bandpass', 420); tone(o, t, 0.12, 120, 55, 'sine', 0.35) }, land: (o, t, e) => { tone(o, t, 0.1, 110, 50, 'sine', e.hard ? 0.8 : 0.4); noise(o, t, 0.07, 420, 1, e.hard ? 0.45 : 0.22) }, step: (o, t, e) => { noise(o, t, 0.035, e.f ?? 700, 1.4, 0.11, 'bandpass', 300); tone(o, t, 0.04, 90, 60, 'sine', 0.1) },
  pad: (o, t) => { tone(o, t, 0.35, 180, 1100, 'triangle', 0.3); noise(o, t, 0.4, 700, 0.8, 0.42, 'bandpass', 2600); boom(o, t, { body: 80, gain: 0.6 }) },
  hurt: (o, t, e) => { const k = Math.min(1.2, 0.5 + e.amount / 30); tone(grit(o, 0.5), t, 0.14, 200, 80, 'sawtooth', 0.5 * k); noise(o, t, 0.1, 700, 1, 0.5 * k) }, die: (o, t) => { boom(o, t, { body: 60, len: 0.6, tail: 0.8 }); chord(o, t, [294, 233, 175, 117], 0.9, 'sawtooth', 0.09, 0.17) }, respawn: (o, t) => { bell(o, t, 196, 1.2, 0.3); noise(o, t, 0.5, 400, 1, 0.25, 'bandpass', 2000, 0.2) },
  grab: (o, t, e) => { const f = { hp: 660, armor: 880, ammo: 494 }[e.kind] ?? 660; tone(o, t, 0.06, f, null, 'triangle', 0.17); tone(o, t + 0.04, 0.09, f * 1.5, null, 'triangle', 0.17) },
  item: (o, t, e) => { const k = e.kind.split(':')[0]; if (k === 'key') { bell(o, t, 784, 0.9, 0.24); chord(o, t, [784, 988, 1175, 1568], 0.5, 'triangle', 0.13, 0.09) } else if (k === 'weapon') { boom(o, t, { click: 1600, body: 85, gain: 0.7 }); for (const f of [147, 220, 294]) tone(grit(o, 0.14), t + 0.08, 0.8, f, null, 'sawtooth', 0.4, 0.02) } else if (k === 'relic') { chord(o, t, [523, 659, 784, 1046, 1318], 0.9, 'sine', 0.16, 0.08) } else chord(o, t, k === 'hp' ? [523, 784] : k === 'armor' ? [698, 1046] : [392, 587], 0.18, 'triangle', 0.18, 0.05) },
  secret: (o, t) => { chord(o, t, [440, 554, 659, 831, 988, 1318], 0.8, 'sine', 0.13, 0.09) }, checkpoint: (o, t) => bell(o, t, 523, 0.9, 0.2), hint: (o, t) => bell(o, t, 1046, 0.3, 0.07),
  door: (o, t, e) => { noise(o, t, 0.4, 220, 1, 0.8, 'lowpass', 600, 0.03); for (let i = 0; i < 4; i++) noise(o, t + i * 0.07, 0.03, 1100, 4, 0.26); if (!e.open) boom(o, t + 0.12, { click: 1200, body: 70, gain: 1 }) }, unlocked: (o, t) => { noise(o, t, 0.04, 2200, 5, 0.5); bell(o, t + 0.06, 587, 0.7, 0.24); bell(o, t + 0.18, 880, 0.7, 0.2) }, locked: (o, t) => { boom(o, t, { click: 800, body: 100, len: 0.09, tail: 0.1, gain: 0.7 }); tone(o, t + 0.09, 0.14, 147, null, 'square', 0.12) }, secretDoor: (o, t) => noise(o, t, 0.8, 180, 1, 0.9, 'lowpass', 340, 0.1), lever: (o, t) => { noise(o, t, 0.05, 900, 3, 0.5); boom(o, t + 0.08, { click: 1400, body: 130, len: 0.12, gain: 0.7 }) }, mover: (o, t) => noise(o, t, 0.8, 240, 2, 0.5, 'bandpass', 320, 0.1), spinner: (o, t) => { noise(o, t, 0.9, 160, 1, 1, 'lowpass', 420, 0.06); boom(o, t + 0.85, { click: 900, body: 65, gain: 0.8 }) },
  arena: (o, t, e) => { if (e.start) { for (const [i, f] of [98, 98, 92.5].entries()) { const g = grit(o, 0.16); tone(g, t + i * 0.17, i > 1 ? 0.8 : 0.14, f, null, 'sawtooth', 0.7, 0.01); tone(g, t + i * 0.17, i > 1 ? 0.8 : 0.14, f * 1.5, null, 'sawtooth', 0.4, 0.01) } } else { bell(o, t, 392, 1.4, 0.24); chord(o, t, [392, 494, 587, 784], 0.9, 'triangle', 0.12, 0.08) } }, spawn: (o, t) => { tone(o, t, 0.6, 85, 420, 'sawtooth', 0.12, 0.2); noise(o, t, 0.6, 300, 2, 0.35, 'bandpass', 1900, 0.3) },
  crack: (o, t) => { boom(o, t, { body: 60, len: 0.4, tail: 0.7 }); for (let i = 0; i < 9; i++) noise(o, t + i * 0.05, 0.07, R(400, 1300), 2, 0.4) }, chip: (o, t) => noise(o, t, 0.06, 900, 2, 0.4), snap: (o, t) => { bell(o, t, 1400, 0.3, 0.3); noise(o, t, 0.1, 3000, 3, 0.4) }, crush: (o, t) => boom(o, t, { click: 700, body: 48, end: 24, len: 0.45, tail: 0.6, gain: 1.2 }), bell: (o, t) => bell(o, t, 131, 2.4, 0.8), beam: (o, t) => { tone(o, t, 0.3, 620, null, 'sawtooth', 0.14, 0.02); noise(o, t, 0.2, 4200, 2, 0.2) }, sizzle: (o, t) => noise(o, t, 0.7, 3200, 0.7, 0.7, 'highpass'), pool: (o, t) => { noise(o, t, 0.4, 500, 1, 0.6, 'bandpass', 1500); noise(o, t, 0.9, 4200, 0.8, 0.16, 'highpass') },
  charge: (o, t) => tone(o, t, 0.55, 180, 720, 'sawtooth', 0.13, 0.05), pinned: (o, t) => { boom(o, t, { click: 2600, body: 130, len: 0.12, gain: 0.8 }) }, pinHit: (o, t) => { bell(o, t, 420, 0.3, 0.3); boom(o, t, { body: 100, len: 0.12, gain: 0.7 }) }, slam: (o, t) => boom(o, t, { click: 900, body: 75, len: 0.2, gain: 0.8 }), thud: (o, t) => boom(o, t, { click: 700, body: 85, len: 0.12, tail: 0.12, gain: 0.55 }), ricochet: (o, t) => tone(o, t, 0.16, R(2200, 3000), 1000, 'triangle', 0.14), arc: (o, t) => { noise(o, t, 0.08, 4200, 1.5, 0.35); tone(o, t, 0.08, 1400, 300, 'square', 0.1) }, coil: (o, t) => { tone(o, t, 0.2, 700, 1300, 'square', 0.08); noise(o, t, 0.05, 2000, 4, 0.4) }, well: (o, t) => { tone(o, t, 2.2, 45, 110, 'sawtooth', 0.4, 0.3); noise(o, t, 2.2, 150, 2, 0.6, 'bandpass', 700, 0.4) }, fizzle: (o, t, e) => (e.owner === 'foe' ? noise(o, t, 0.12, 1100, 1, 0.3, 'bandpass', 400) : 0),
  strike: (o, t) => noise(o, t, 0.12, 800, 1, 0.4, 'bandpass', 250), whiff: (o, t) => noise(o, t, 0.16, 700, 1.2, 0.3, 'bandpass', 220, 0.03), foeShot: (o, t) => { tone(o, t, 0.16, 760, 260, 'sawtooth', 0.16); noise(o, t, 0.12, 1300, 1, 0.3, 'bandpass', 400) }, snipe: (o, t) => { noise(o, t, 0.06, 4000, 0.7, 0.7, 'highpass'); tone(grit(o, 0.4), t, 0.25, 2400, 180, 'sawtooth', 0.5) }, shock: (o, t) => { boom(o, t, { click: 900, body: 55, end: 24, len: 0.5, tail: 0.6, gain: 1.3 }); bell(o, t, 110, 1.2, 0.5) },
  grudge: (o, t) => { tone(o, t, 0.12, 330, 520, 'square', 0.07) }, dry: (o, t) => { noise(o, t, 0.03, 2600, 5, 0.3); tone(o, t, 0.05, 220, null, 'square', 0.07) }, swap: (o, t, e) => { noise(o, t, 0.04, 1500 + e.to * 200, 4, 0.34); noise(o, t + 0.06, 0.04, 900 + e.to * 120, 3, 0.38) }, lowAmmo: (o, t) => tone(o, t, 0.05, 900, null, 'square', 0.05), won: (o, t) => { for (const f of [131, 196, 262, 330, 392]) tone(o, t, 2.6, f, null, 'sawtooth', 0.06, 0.1); bell(o, t, 262, 2.2, 0.3) },
  phase: (o, t) => { boom(o, t, { click: 1200, body: 52, end: 22, len: 0.8, tail: 1.2, gain: 1.2 }); for (const f of [65, 92, 131]) tone(grit(o, 0.15), t + 0.05, 1.3, f * 1.5, f, 'sawtooth', 0.4, 0.05) }, vent: (o, t) => noise(o, t, 0.8, 3600, 0.7, 0.45, 'highpass', null, 0.08),
  impact: (o, t) => { noise(o, t, 0.03, R(1500, 2600), 2, 0.2); tone(o, t, 0.03, 240, 120, 'triangle', 0.12) }, hop: (o, t) => { noise(o, t, 0.06, 1500, 2, 0.25, 'bandpass', 2600) }, fell: (o, t) => { noise(o, t, 0.5, 900, 0.8, 0.4, 'bandpass', 200); boom(o, t + 0.2, { click: 700, body: 70, gain: 0.7 }) },
  move: (o, t) => noise(o, t, 0.03, 1700, 5, 0.18), pick: (o, t) => { boom(o, t, { click: 1500, body: 110, len: 0.1, tail: 0.1, gain: 0.55 }) },
}
const EVERY = { hit: 0.03, impact: 0.05, ricochet: 0.05, gib: 0.03, arc: 0.06, warded: 0.09, foeShot: 0.04, fizzle: 0.05, spawn: 0.07, chip: 0.06, corpse: 0.04, grab: 0.03, grudge: 0.4, crush: 0.15 }
export function play(name, e = {}, pos = null, b = null) {
  if (!ctx || ctx.state !== 'running') return
  const f = S[name], t = ctx.currentTime
  if (!f || (EVERY[name] && t - (last[name] ?? -9) < EVERY[name])) return
  last[name] = t; const o = out(pos, b ?? sfx); if (o) f(o, t + 0.001, e)
}
export function gun(e) { if (!ctx || ctx.state !== 'running') return; const g = ctx.createGain(); g.gain.value = { 1: 1.6, 3: 1.5, 4: 1.2 }[e.weapon] ?? 1; g.connect(sfx); GUN[e.weapon](g, ctx.currentTime + 0.001, e); if (e.weapon === 2 || e.weapon === 6) dip(0.35, 0.25) }
// Measured with tools/sound.mjs: these throats are quieter than the rest, so they are lifted to match.
const LIFT = { penitent: 2.3, cantor: 1.6, seraph: 2.1, martyr: 1.8, mother: 1.6, deacon: 1.25, ratchet: 1.15, bellfounder: 0.8 }
export function shout(type, what, o, t) { const g = ctx.createGain(); g.gain.value = LIFT[type] ?? 1; g.connect(o); V[type][what](g, t) }
export function cry(type, what, pos) { if (!ctx || ctx.state !== 'running') return; const v = V[type]?.[what], t = ctx.currentTime, k = type + what; if (!v || t - (last[k] ?? -9) < (what === 'tell' ? 0.06 : 0.12)) return; last[k] = t; const o = out(pos, what === 'tell' ? tells : sfx, what === 'tell' ? 0.7 : 1); if (o) shout(type, what, o, t + 0.001); if (o && what === 'tell' && Math.hypot(pos[0] - ear.pos[0], pos[2] - ear.pos[2]) < 30) dip(0.5, 0.5) }
// Music steps back for a moment when the big guns speak.
export function dip(k, s) { if (!ctx) return; const t = ctx.currentTime; duck.gain.cancelScheduledValues(t); duck.gain.setValueAtTime(k, t); duck.gain.linearRampToValueAtTime(1, t + s) }

const MINE = new Set(['hurt', 'die', 'respawn', 'dash', 'jump', 'djump', 'land', 'hook', 'hookMiss', 'hookEnd', 'exec', 'grab', 'charge', 'swap', 'dry', 'item', 'secret', 'hint', 'checkpoint', 'unlocked', 'locked', 'arena', 'pad', 'won', 'kick'])
export function hear(e) {
  const k = e.type_
  if (k === 'fire') gun(e)
  else if (k === 'wake' || k === 'tell') cry(e.e.type, k, e.pos)
  else if (k === 'corpse' || k === 'gib') { play(k, e, e.pos); cry(e.e.type, 'die', e.pos) }
  else if (k === 'secretDoor' || k === 'door') { const b = e.d.box; play(k, e, [(b[0] + b[3]) / 2, b[1] + 2, (b[2] + b[5]) / 2]) }
  else if (k === 'crack' || k === 'chip') { const b = e.box; play(k, e, [(b[0] + b[3]) / 2, b[1] + 2, (b[2] + b[5]) / 2]) }
  else if (k === 'lever') play(k, e, e.l.pos)
  else play(k, e, MINE.has(k) ? null : e.pos ?? e.to ?? null)
}
export const VOICES = V, SOUNDS = S, GUNS = GUN
