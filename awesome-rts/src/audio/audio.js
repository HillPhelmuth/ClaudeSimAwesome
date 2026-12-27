// Every sound is made here from noise and simple tones; there are no files. Building blocks adapted from awesome-towers.
// at() places a sound left or right of the camera and makes it quieter with distance; play() is for the player's ears.
import { UNITS } from '../content/units.js'

let ctx = null, bus = null, noiseBuf, curve
const last = {}, live = { n: 0 }
const env = (g, t, a, d, p) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, p), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d) }
function noise(o, t, dur, freq, q = 1, peak = 0.5, type = 'bandpass', sweep = null, a = 0.002) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf; f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q; if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur); env(g, t, a, dur, peak); s.connect(f).connect(g).connect(o); s.start(t, Math.random() * 1.4); s.stop(t + dur + a + 0.05) }
function tone(o, t, dur, f0, f1, type = 'sine', peak = 0.5, a = 0.003) { const s = ctx.createOscillator(), g = ctx.createGain(); s.type = type; s.frequency.setValueAtTime(f0, t); if (f1 && f1 !== f0) s.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur); env(g, t, a, dur, peak); s.connect(g).connect(o); s.start(t); s.stop(t + dur + a + 0.05) }
function grit(o, k = 1) { const w = ctx.createWaveShaper(), g = ctx.createGain(); w.curve = curve; g.gain.value = k; w.connect(g).connect(o); return w }
function boom(o, t, { click = 2600, body = 70, end = 34, len = 0.3, tail = 0.3, gain = 1 } = {}) { noise(o, t, 0.03, click, 0.8, 0.4 * gain, 'highpass'); tone(grit(o, 0.6), t, len, body, end, 'sine', 0.85 * gain); noise(o, t + 0.01, tail, 900, 0.5, 0.4 * gain, 'lowpass', 120) }
const chord = (o, t, fs, dur, type = 'triangle', peak = 0.12, gap = 0.06, a = 0.01) => fs.forEach((f, i) => tone(o, t + i * gap, dur, f, null, type, peak, a))
const bell = (o, t, f, dur, p) => { tone(o, t, dur, f, null, 'sine', p); tone(o, t, dur * 0.6, f * 2.76, null, 'sine', p * 0.4); tone(o, t, dur * 0.3, f * 5.4, null, 'sine', p * 0.16) }
const horn = (o, t, fs, dur = 0.7) => fs.forEach((f, i) => { const g = grit(o, 0.3), d = i === fs.length - 1 ? dur : 0.26; tone(g, t + i * 0.22, d, f, f * 0.99, 'sawtooth', 0.35, 0.05); tone(g, t + i * 0.22, d, f * 1.5, null, 'sawtooth', 0.16, 0.05) })
const v = () => 0.94 + Math.random() * 0.12

const S = {
  shot: (o, t) => { noise(o, t, 0.05, 2300 * v(), 0.8, 0.34, 'bandpass', 700); tone(o, t, 0.05, 210 * v(), 80, 'triangle', 0.22) }, bow: (o, t) => { noise(o, t, 0.08, 2600 * v(), 1.6, 0.16, 'bandpass', 700); tone(o, t, 0.09, 230 * v(), 90, 'triangle', 0.2) }, mortar: (o, t) => { boom(o, t, { click: 1200, body: 130, end: 60, len: 0.13, tail: 0.14, gain: 0.55 }); noise(o, t + 0.05, 0.4, 500, 1.6, 0.08, 'bandpass', 1500, 0.1) },
  blade: (o, t) => { noise(o, t, 0.06, 3400 * v(), 2.4, 0.2, 'bandpass', 1500); tone(o, t, 0.04, 900 * v(), 500, 'square', 0.03) }, thud: (o, t) => boom(o, t, { click: 700, body: 95 * v(), end: 44, len: 0.14, tail: 0.13, gain: 0.5 }), flame: (o, t) => noise(o, t, 0.34, 620 * v(), 0.6, 0.2, 'bandpass', 280, 0.05), spit: (o, t) => { noise(o, t, 0.1, 1500 * v(), 2.5, 0.2, 'bandpass', 420); tone(o, t, 0.1, 340 * v(), 130, 'sine', 0.14) }, frost: (o, t) => { noise(o, t, 0.18, 5200, 1.4, 0.16, 'bandpass', 2600); tone(o, t, 0.14, 1900 * v(), 1300, 'triangle', 0.06) },
  cannon: (o, t) => boom(o, t, { click: 1700, body: 84, end: 32, len: 0.3, tail: 0.4, gain: 0.8 }), boom: (o, t) => boom(o, t, { click: 2000, body: 74 * v(), end: 28, len: 0.34, tail: 0.6, gain: 0.95 }), huge: (o, t) => { boom(o, t, { click: 1500, body: 58, end: 20, len: 0.8, tail: 1.6, gain: 1.5 }); noise(o, t + 0.2, 1.6, 160, 0.6, 0.5, 'lowpass', 60, 0.1) }, crumble: (o, t) => { boom(o, t, { click: 900, body: 62, end: 28, len: 0.4, tail: 0.7, gain: 0.8 }); for (let i = 0; i < 7; i++) noise(o, t + 0.08 + i * 0.07 * v(), 0.06, 700 + Math.random() * 900, 2, 0.2) },
  fall: (o, t) => { noise(o, t, 0.13, 520 * v(), 0.9, 0.16, 'lowpass', 150); tone(o, t, 0.12, 150 * v(), 62, 'sine', 0.18) }, wind: (o, t) => { noise(o, t, 3, 340, 1.4, 0.45, 'bandpass', 900, 0.9); noise(o, t + 0.7, 2.6, 700, 2.5, 0.16, 'bandpass', 380, 0.8) },
  alarm: (o, t) => { for (let i = 0; i < 2; i++) { tone(o, t + i * 0.24, 0.14, 660, 640, 'triangle', 0.24, 0.01); tone(o, t + i * 0.24, 0.14, 440, 430, 'square', 0.04, 0.01) } }, no: (o, t) => { tone(o, t, 0.07, 190, 170, 'square', 0.08); tone(o, t + 0.09, 0.1, 150, 130, 'square', 0.08) }, built: (o, t) => { noise(o, t, 0.04, 1800, 3, 0.2); chord(o, t + 0.05, [392, 587], 0.22, 'triangle', 0.14) }, ready: (o, t) => chord(o, t, [523, 659], 0.13, 'triangle', 0.13, 0.07),
  level: (o, t) => chord(o, t, [523, 659, 784, 1046], 0.4, 'triangle', 0.13, 0.08), good: (o, t) => chord(o, t, [440, 554, 659], 0.4, 'triangle', 0.14, 0.09), horn: (o, t) => horn(o, t, [147, 147, 196], 1.1), rumble: (o, t) => { noise(o, t, 3.4, 110, 0.7, 1, 'lowpass', 220, 0.4); for (let i = 0; i < 10; i++) noise(o, t + 0.3 + i * 0.27 * v(), 0.12, 300, 1, 0.24, 'lowpass') },
  ice: (o, t) => { noise(o, t, 0.05, 4200, 0.9, 0.5, 'highpass'); for (let i = 0; i < 6; i++) tone(o, t + i * 0.03, 0.16, 1500 + Math.random() * 2600, null, 'triangle', 0.07); boom(o, t + 0.03, { click: 2200, body: 90, gain: 0.5 }) }, splash: (o, t) => { noise(o, t, 0.4, 900, 0.7, 0.42, 'bandpass', 300, 0.02); noise(o, t + 0.12, 0.5, 2600, 1, 0.13, 'bandpass', 1300, 0.05) }, snap: (o, t) => { noise(o, t, 0.03, 3000, 2, 0.6); tone(o, t, 0.08, 520, 180, 'square', 0.12) }, cast: (o, t) => { tone(o, t, 0.34, 260, 780, 'sine', 0.2, 0.04); noise(o, t, 0.34, 1400, 1.4, 0.13, 'bandpass', 3600, 0.08) },
  ping: (o, t) => { bell(o, t, 1175, 0.5, 0.18); bell(o, t + 0.14, 1568, 0.5, 0.14) }, hammer: (o, t) => { noise(o, t, 0.03, 2400 * v(), 3, 0.2); tone(o, t, 0.05, 860 * v(), 780, 'triangle', 0.07) }, dig: (o, t) => { noise(o, t, 0.05, 1700 * v(), 2, 0.13); tone(o, t, 0.04, 1250 * v(), 1180, 'triangle', 0.045) }, coin: (o, t) => { tone(o, t, 0.06, 1318, null, 'triangle', 0.08); tone(o, t + 0.05, 0.1, 1760, null, 'triangle', 0.07) },
  win: (o, t) => { horn(o, t, [196, 262, 330, 392], 1.5); chord(o, t + 0.9, [523, 659, 784, 1046], 1.4, 'triangle', 0.13, 0.1) }, lose: (o, t) => { horn(o, t, [196, 175, 147, 110], 1.8); tone(o, t + 0.7, 1.8, 73, 55, 'sine', 0.5, 0.1) }, click: (o, t) => { noise(o, t, 0.016, 3200, 1.5, 0.13); tone(o, t, 0.022, 900, 760, 'sine', 0.06) }, place: (o, t) => { tone(o, t, 0.1, 170, 90, 'sine', 0.4); noise(o, t, 0.06, 900, 1, 0.16) },
}
// shortest time between two of the same kind, so fifty rifles sound like a firefight and not like a buzz
const GAP = { shot: 0.045, bow: 0.06, blade: 0.06, flame: 0.12, spit: 0.07, frost: 0.09, thud: 0.07, fall: 0.07, mortar: 0.09, cannon: 0.09, boom: 0.08, crumble: 0.16, huge: 0.5, hammer: 0.2, dig: 0.24, coin: 0.5, built: 0.3, ready: 0.4, alarm: 1.5, no: 0.2, splash: 0.3, ice: 0.25, rumble: 2, horn: 2, wind: 8, cast: 0.12, snap: 0.15, ping: 0.3 }
// short answers from units: a handful of syllables per kind of throat
const VOICE = { foundry: { f: [150, 190], type: 'sawtooth', band: 900, len: 0.075 }, drift: { f: [210, 280], type: 'triangle', band: 1300, len: 0.07 }, bloom: { f: [90, 130], type: 'square', band: 520, len: 0.09 } }
const TUNE = { pick: [1, 1.12], go: [1, 0.9, 1.06], fight: [1.1, 1.1, 0.8] }
const hz = (k) => 440 * 2 ** ((k - 69) / 12), DORIAN = [0, 2, 3, 5, 7, 9, 10]

export class Sound {
  constructor(g) { this.g = g; this.mode = 'menu'; this.heat = 0; this.step = 0; this.next = 0; addEventListener('pointerdown', () => this.wake()); addEventListener('keydown', () => this.wake()) }
  wake() { // browsers allow sound only after a click or a key
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return } const AC = window.AudioContext ?? window.webkitAudioContext; if (!AC) return; ctx = new AC()
    const comp = ctx.createDynamicsCompressor(), top = ctx.createGain(); comp.threshold.value = -15; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.18; comp.connect(top).connect(ctx.destination); const g = () => { const q = ctx.createGain(); q.connect(comp); return q }; bus = { top, fx: g(), ui: g(), say: g(), music: g(), air: g() }
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; curve = new Float32Array(1024).map((_, i) => Math.tanh(((i / 1023) * 2 - 1) * 4))
    const ir = ctx.createBuffer(2, ctx.sampleRate * 1.5, ctx.sampleRate); for (let c = 0; c < 2; c++) { const b = ir.getChannelData(c); for (let i = 0; i < b.length; i++) b[i] = (Math.random() * 2 - 1) * (1 - i / b.length) ** 3.4 } const verb = ctx.createConvolver(), wet = ctx.createGain(); verb.buffer = ir; wet.gain.value = 0.16; bus.fx.connect(verb); bus.music.connect(verb); verb.connect(wet).connect(comp)
    // wind that never stops, only changes
    const src = ctx.createBufferSource(), f = (this.windF = ctx.createBiquadFilter()), q = (this.windG = ctx.createGain()); src.buffer = noiseBuf; src.loop = true; f.type = 'bandpass'; f.Q.value = 1.1; f.frequency.value = 300; q.gain.value = 0; src.connect(f).connect(q).connect(bus.air); src.start(); this.next = ctx.currentTime + 0.3; this.level()
  }
  level() { if (!ctx) return; const s = this.g.set; bus.top.gain.value = s.master; bus.fx.gain.value = s.effects * 0.85; bus.ui.gain.value = s.effects * 0.7; bus.air.gain.value = s.effects; bus.say.gain.value = s.voices * 0.55; bus.music.gain.value = s.music * 0.5 }
  tap() { return bus?.top } // for tools that measure loudness
  get on() { return ctx?.state === 'running' && this.g.set.master > 0 }
  make(name, out, gap) { const now = ctx.currentTime, f = S[name]; if (!f || now - (last[name] ?? -9) < gap) return false; last[name] = now; f(out, now + 0.004); return true }
  play(name) { if (this.on && this.mode !== 'menu' || (this.on && name === 'click')) this.make(name, bus.ui, GAP[name] ?? 0.03) }
  at(name, x, z) {
    if (!this.on) return; const c = this.g.scene.at, far = Math.sqrt((x - c.x) ** 2 + (z - c.z) ** 2), k = Math.max(0, 1 - far / (c.dist * 1.35 + 26)); if (k <= 0.02) return
    if (ctx.currentTime - (last[name] ?? -9) < (GAP[name] ?? 0.03) || live.n > 26) return; const g = ctx.createGain(), p = ctx.createStereoPanner(); g.gain.value = k * k * Math.min(1, 62 / (c.dist + 16)); p.pan.value = Math.max(-0.85, Math.min(0.85, (x - c.x) / (c.dist * 0.9))); g.connect(p).connect(bus.fx); live.n++; setTimeout(() => { live.n--; p.disconnect() }, name === 'rumble' || name === 'huge' ? 4200 : 1500); this.make(name, g, 0); if (['shot', 'blade', 'boom', 'cannon', 'thud', 'spit', 'bow'].includes(name)) this.heat = Math.min(1, this.heat + 0.035 * k)
  }
  say(unit, mood) {
    if (!this.on || !unit || this.g.set.voices <= 0) return; const now = ctx.currentTime; if (now - (last.say ?? -9) < 0.28) return; last.say = now; const u = UNITS[unit], V = VOICE[u?.f] ?? VOICE.foundry, big = u.hero ? 0.86 : u.heavy ? 0.6 : u.r < 0.9 ? 1.15 : 1, base = (V.f[0] + Math.random() * (V.f[1] - V.f[0])) * big
    TUNE[mood].forEach((k, i) => { const t = now + 0.01 + i * V.len * 1.35, f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = V.band * (0.8 + Math.random() * 0.6); f.Q.value = 3; f.connect(bus.say); tone(f, t, V.len, base * k, base * k * 0.93, V.type, 0.8, 0.012); noise(f, t, V.len * 0.5, V.band * 1.7, 2, 0.12) })
  }
  scene(name) { this.mode = name; this.heat = 0 }
  frame(dt) {
    if (!this.on) return; const w = this.g.w, X = w?.s.wx, T = ctx.currentTime, blow = X ? { clear: 0.05, snow: 0.08, blizzard: 0.34, freeze: 0.03, thaw: 0.06 }[X.k] ?? 0.05 : 0.04; this.gust = (this.gust ?? 0) + dt; const s = 1 + 0.35 * Math.sin(this.gust * 0.7) + 0.2 * Math.sin(this.gust * 1.9)
    this.windG.gain.setTargetAtTime(blow * s * (this.g.match?.paused ? 0.3 : 1), T, 0.5); this.windF.frequency.setTargetAtTime(240 + blow * 900 * s, T, 0.5); this.heat = Math.max(0, this.heat - dt * 0.055); if (this.g.set.music > 0) this.score()
  }
  // Slow plucked chords while nothing happens; drums and a bass line come in as the fighting gets heavier.
  score() {
    const T = ctx.currentTime, W = this.g.w, F = W?.s.teams[this.g.view.team]?.f, bpm = this.mode === 'menu' ? 66 : { foundry: 84, drift: 96, bloom: 76 }[F] ?? 84, d = 60 / bpm / 4, root = this.mode === 'menu' ? 45 : { foundry: 43, drift: 45, bloom: 41 }[F] ?? 43, L = this.mode === 'menu' ? 0 : this.heat > 0.55 ? 2 : this.heat > 0.18 ? 1 : 0; if (this.next < T - 0.4) this.next = T + 0.05
    while (this.next < T + 0.16) {
      const n = this.step++, t = this.next, i = n % 16, bar = Math.floor(n / 16), m = bus.music, sh = [0, 0, -4, 3, 0, 5, -2, -5][Math.floor(bar / 2) % 8]; this.next += d; if (bar % 24 > 19 && L === 0) continue // room to breathe
      const r = Math.abs(Math.sin(n * 12.9898 + root) * 43758.5453) % 1, scale = (k) => DORIAN[((k % 7) + 7) % 7] + 12 * Math.floor(k / 7)
      if (i === 0 && bar % 2 === 0) for (const k of [0, 7, 15]) tone(m, t, d * 27, hz(root + 12 + sh + k), null, 'triangle', 0.05, 1.4)
      if ((i % 4 === 0 && r < 0.62) || (i % 2 === 0 && r < 0.2) || (L > 0 && r < 0.3)) { const k = root + 24 + sh + scale(Math.floor(r * 71) % 8); tone(m, t, 0.55, hz(k), null, 'triangle', 0.09, 0.006); tone(m, t, 0.24, hz(k + 12), null, 'sine', 0.035) }
      if (i === 0) tone(m, t, 0.9, hz(root + sh - 12), null, 'sine', 0.3, 0.03); if (!L) continue
      if (i === 0 || i === 10 || (L > 1 && i === 6)) { tone(m, t, 0.22, 110, 44, 'sine', 0.7); noise(m, t, 0.03, 1100, 1, 0.09) } if (i === 4 || i === 12) { noise(m, t, 0.13, 1300, 0.8, 0.2, 'bandpass', 600); tone(m, t, 0.1, 190, 130, 'triangle', 0.18) }
      if (i % 2 === 0) tone(grit(m, 0.1), t, 0.14, hz(root + sh - (i % 8 === 6 ? 0 : 12)), null, 'sawtooth', 0.3); if (L > 1 && i % 4 === 2) { const k = root + 24 + sh + scale(Math.floor(r * 53) % 7); tone(grit(m, 0.05), t, 0.3, hz(k), null, 'sawtooth', 0.32, 0.02) } if (L > 1 && i % 2 === 1) noise(m, t, 0.025, 7600, 1, 0.05, 'highpass')
    }
  }
}
