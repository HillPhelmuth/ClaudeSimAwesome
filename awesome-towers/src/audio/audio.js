// Everything you hear is synthesised here. Building blocks adapted from awesome-shooter.
export const settings = { master: 0.8, sfx: 0.9, music: 0.55 }
let ctx = null, master, sfx, tells, music, verb, noiseBuf, curve
const ear = { pos: [0, 0, 0] }, last = {}

function init() {
  if (ctx) return ctx
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return null
  ctx = new AC()
  master = ctx.createGain(); const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.16
  comp.connect(master).connect(ctx.destination)
  ;[sfx, tells, music] = [0, 0, 0].map(() => { const g = ctx.createGain(); g.connect(comp); return g })
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  const ir = ctx.createBuffer(2, ctx.sampleRate * 1.6, ctx.sampleRate); for (let c = 0; c < 2; c++) { const b = ir.getChannelData(c); for (let i = 0; i < b.length; i++) b[i] = (Math.random() * 2 - 1) * (1 - i / b.length) ** 3.2 }
  verb = ctx.createConvolver(); verb.buffer = ir; const vg = ctx.createGain(); vg.gain.value = 0.22; verb.connect(vg).connect(comp); sfx.connect(verb)
  curve = new Float32Array(1024).map((_, i) => Math.tanh(((i / 1023) * 2 - 1) * 4))
  applyVolumes()
  return ctx
}
export function resume() { init(); if (ctx?.state === 'suspended') ctx.resume() }
export function applyVolumes() { if (!ctx) return; master.gain.value = settings.master; sfx.gain.value = settings.sfx * 0.8; tells.gain.value = settings.sfx; music.gain.value = settings.music * 0.42 }
export function setListener(p, f) {
  ear.pos = p
  if (!ctx) return
  const l = ctx.listener
  if (l.positionX) { l.positionX.value = p[0]; l.positionY.value = p[1]; l.positionZ.value = p[2]; l.forwardX.value = f[0]; l.forwardY.value = f[1]; l.forwardZ.value = f[2]; l.upY.value = 1; l.upX.value = 0; l.upZ.value = 0 } else l.setPosition?.(...p)
}
function out(pos, bus = sfx) {
  if (!pos) return bus
  if (Math.hypot(pos[0] - ear.pos[0], pos[1] - ear.pos[1], pos[2] - ear.pos[2]) > 80) return null
  const p = ctx.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = 6; p.rolloffFactor = 1.1
  if (p.positionX) { p.positionX.value = pos[0]; p.positionY.value = pos[1]; p.positionZ.value = pos[2] } else p.setPosition(...pos)
  p.connect(bus)
  return p
}
function env(g, t, a, d, peak) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d) }
function noise(o, t, dur, freq, q = 1, peak = 0.5, type = 'bandpass', sweep = null, a = 0.002) { const s = ctx.createBufferSource(); s.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q; if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur); const g = ctx.createGain(); env(g, t, a, dur, peak); s.connect(f).connect(g).connect(o); s.start(t, Math.random()); s.stop(t + dur + a + 0.05) }
function tone(o, t, dur, f0, f1, type = 'sine', peak = 0.5, a = 0.003) { const s = ctx.createOscillator(); s.type = type; s.frequency.setValueAtTime(f0, t); if (f1 && f1 !== f0) s.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur); const g = ctx.createGain(); env(g, t, a, dur, peak); s.connect(g).connect(o); s.start(t); s.stop(t + dur + a + 0.05) }
function grit(o, k = 1) { const w = ctx.createWaveShaper(); w.curve = curve; const g = ctx.createGain(); g.gain.value = k; w.connect(g).connect(o); return w }
function boom(o, t, { click = 3000, body = 70, end = 35, len = 0.3, tail = 0.3, gain = 1 } = {}) { noise(o, t, 0.03, click, 0.8, 0.5 * gain, 'highpass'); tone(grit(o, 0.7), t, len, body, end, 'sine', 0.85 * gain); noise(o, t + 0.01, tail, 900, 0.5, 0.35 * gain, 'lowpass', 120) }
const chord = (o, t, fs, dur, type = 'triangle', peak = 0.12, gap = 0.06, a = 0.01) => fs.forEach((f, i) => tone(o, t + i * gap, dur, f, null, type, peak, a))
const bell = (o, t, f, dur, p) => { tone(o, t, dur, f, null, 'sine', p); tone(o, t, dur * 0.6, f * 2.76, null, 'sine', p * 0.45); tone(o, t, dur * 0.3, f * 5.4, null, 'sine', p * 0.2) }

const S = {
  bow: (o, t, e) => { noise(o, t, 0.09, 1800 + (e.c ?? 0) * 1400, 1.4, 0.3, 'bandpass', 500); tone(o, t, 0.13, 190 + (e.c ?? 0) * 130, 70, 'triangle', 0.4); if (e.c > 0.9) tone(o, t, 0.25, 1300, 600, 'sine', 0.12) },
  throw: (o, t) => noise(o, t, 0.2, 900, 1.5, 0.35, 'bandpass', 350, 0.03), ember: (o, t) => { noise(o, t, 0.16, 1400, 0.8, 0.3, 'bandpass', 380); tone(o, t, 0.12, 320, 130, 'sawtooth', 0.12) },
  shard: (o, t) => { tone(o, t, 0.12, 2100, 1300, 'triangle', 0.13); noise(o, t, 0.07, 5200, 2, 0.2) }, swing: (o, t, e) => { noise(o, t, e.heavy ? 0.26 : 0.17, e.heavy ? 500 : 850, 1.2, 0.45, 'bandpass', 220, 0.03); if (e.hits) boom(o, t + 0.02, { click: 1800, body: e.heavy ? 85 : 120, end: 45, len: 0.16, tail: 0.12, gain: e.heavy ? 0.9 : 0.6 }) },
  hit: (o, t, e) => { if (e.weak) { tone(o, t, 0.09, 1500, 1900, 'triangle', 0.26); tone(o, t + 0.04, 0.12, 2300, null, 'sine', 0.14) } if (e.blocked) bell(o, t, 1500, 0.2, 0.22); else { noise(o, t, 0.06, 1500, 1, 0.26, 'bandpass', 500); tone(o, t, 0.07, 200, 90, 'sine', 0.35) } },
  kill: (o, t, e) => { noise(o, t, 0.16, 800, 0.8, 0.3, 'bandpass', 200); tone(o, t, 0.16, e.big ? 120 : 260, 60, 'sawtooth', 0.16); if (e.src === 'hero') tone(o, t + 0.02, 0.1, 880, 1320, 'triangle', 0.12) },
  shatter: (o, t) => { for (let i = 0; i < 7; i++) tone(o, t + i * 0.022, 0.2, 2200 + Math.random() * 3600, null, 'triangle', 0.11); noise(o, t, 0.25, 5000, 0.8, 0.5, 'highpass'); boom(o, t, { body: 90, gain: 0.7 }) }, freeze: (o, t) => { noise(o, t, 0.3, 3000, 3, 0.25, 'bandpass', 7000); chord(o, t, [1400, 1860, 2480], 0.3, 'sine', 0.09, 0.03) },
  explode: (o, t, e) => { const r = e.r ?? 2; boom(o, t, { click: 2200, body: 90 - r * 6, end: 28, len: 0.2 + r * 0.05, tail: 0.25 + r * 0.09, gain: 0.45 + r * 0.1 }); if (e.el === 'fire') noise(o, t, 0.5, 500, 0.6, 0.3, 'bandpass', 150); if (e.el === 'cold') noise(o, t, 0.2, 6000, 1, 0.22, 'highpass') },
  arc: (o, t) => { noise(o, t, 0.08, 4200, 1.5, 0.3); tone(o, t, 0.08, 1400, 300, 'square', 0.1) }, bolt: (o, t) => { noise(o, t, 0.15, 3800, 0.9, 0.42, 'bandpass', 900); tone(grit(o, 0.3), t, 0.13, 900, 110, 'sawtooth', 0.35) }, electrify: (o, t) => { for (let i = 0; i < 5; i++) noise(o, t + i * 0.05, 0.05, 3000 + Math.random() * 3000, 2, 0.32) },
  heroHurt: (o, t) => { tone(grit(o, 0.4), t, 0.15, 220, 90, 'sawtooth', 0.4); noise(o, t, 0.1, 700, 1, 0.4) }, heroDown: (o, t) => { chord(o, t, [392, 311, 233, 155], 0.6, 'triangle', 0.2, 0.14) }, heroUp: (o, t) => chord(o, t, [262, 392, 523, 784], 0.4, 'triangle', 0.14, 0.07),
  coreHit: (o, t) => { bell(o, t, 185, 1.1, 0.42); tone(o, t, 0.25, 90, 45, 'sine', 0.7) }, prism: (o, t) => chord(o, t, [1320, 1760, 2217], 0.22, 'sine', 0.11, 0.02), reflect: (o, t) => bell(o, t, 1180, 0.4, 0.3), ricochet: (o, t) => tone(o, t, 0.2, 2600, 1000, 'triangle', 0.2),
  catch: (o, t) => { bell(o, t, 640, 0.2, 0.18); tone(o, t, 0.08, 140, 80, 'sine', 0.4) }, bubble: (o, t) => { tone(o, t, 0.5, 220, 520, 'sine', 0.3, 0.05); tone(o, t, 0.5, 330, 780, 'triangle', 0.13, 0.05) }, nova: (o, t) => { noise(o, t, 0.6, 7000, 0.7, 0.42, 'bandpass', 900); chord(o, t, [988, 1318, 1975], 0.7, 'sine', 0.12, 0.02); boom(o, t, { body: 60, gain: 0.7 }) }, blink: (o, t) => tone(o, t, 0.2, 500, 2200, 'sine', 0.24), chain: (o, t) => { for (let i = 0; i < 5; i++) tone(o, t + i * 0.03, 0.05, 1900 + i * 200, null, 'square', 0.09) },
  jump: (o, t) => noise(o, t, 0.08, 500, 1, 0.2, 'bandpass', 900), djump: (o, t) => { noise(o, t, 0.14, 700, 1, 0.24, 'bandpass', 1800); tone(o, t, 0.12, 440, 760, 'sine', 0.12) }, dash: (o, t) => noise(o, t, 0.2, 1700, 0.9, 0.4, 'bandpass', 450), glide: (o, t) => noise(o, t, 0.4, 600, 0.8, 0.25, 'bandpass', 1100, 0.06), land: (o, t, e) => { tone(o, t, 0.1, 110, 55, 'sine', e.hard ? 0.7 : 0.35); noise(o, t, 0.07, 420, 1, 0.24) },
  slam: (o, t, e) => boom(o, t, { click: 1400, body: 68, end: 24, len: 0.4 + (e.k ?? 0) * 0.3, tail: 0.5, gain: 1.05 + (e.k ?? 0) * 0.4 }), grapple: (o, t) => { noise(o, t, 0.2, 2200, 5, 0.32, 'bandpass', 700); tone(o, t, 0.16, 420, 1300, 'square', 0.07) }, perch: (o, t) => { tone(o, t, 0.08, 160, 90, 'sine', 0.5); chord(o, t, [659, 988], 0.2, 'triangle', 0.1) }, deny: (o, t) => { tone(o, t, 0.08, 190, null, 'square', 0.09); tone(o, t + 0.09, 0.1, 150, null, 'square', 0.09) }, pad: (o, t) => { tone(o, t, 0.4, 200, 1200, 'triangle', 0.24); noise(o, t, 0.4, 800, 0.8, 0.3, 'bandpass', 2600) },
  fellOut: (o, t) => tone(o, t, 0.4, 700, 160, 'sine', 0.24), repairPerfect: (o, t) => { bell(o, t, 1046, 0.5, 0.24); chord(o, t, [1046, 1318, 1568], 0.3, 'triangle', 0.11, 0.05) }, repairMiss: (o, t) => bell(o, t, 420, 0.1, 0.18), repaired: (o, t) => chord(o, t, [784, 1046], 0.25, 'triangle', 0.13), towerHit: (o, t) => { noise(o, t, 0.08, 600, 1.2, 0.3); tone(o, t, 0.07, 160, 80, 'triangle', 0.3) }, towerDown: (o, t) => { boom(o, t, { body: 60, len: 0.5, tail: 0.7 }); for (let i = 0; i < 5; i++) noise(o, t + 0.1 + i * 0.08, 0.08, 500 + Math.random() * 700, 2, 0.25) },
  totem: (o, t, e) => { if (e.c < 0) { tone(o, t, 0.18, 110, 60, 'sine', 0.5); return } boom(o, t, { click: 1500, body: 80, end: 26, len: 0.6, tail: 0.6, gain: 0.8 + e.c * 0.6 }); tone(o, t, 0.5, 220, 110, 'triangle', 0.24) }, repulse: (o, t) => { boom(o, t, { body: 75, len: 0.4 }); noise(o, t, 0.35, 400, 0.8, 0.42, 'bandpass', 1500) }, cannon: (o, t) => boom(o, t, { click: 1700, body: 82, end: 32, len: 0.32, tail: 0.38, gain: 0.72 }), ballista: (o, t) => { noise(o, t, 0.08, 2100, 1.4, 0.24, 'bandpass', 700); tone(o, t, 0.12, 170, 70, 'triangle', 0.34) }, net: (o, t) => noise(o, t, 0.3, 1100, 1, 0.34, 'bandpass', 300), brazier: (o, t) => noise(o, t, 0.25, 700, 0.8, 0.26, 'bandpass', 240), beam: (o, t) => { tone(grit(o, 0.22), t, 0.35, 1500, 380, 'sawtooth', 0.28); tone(o, t, 0.4, 2100, 1900, 'sine', 0.1) }, hail: (o, t) => { for (let i = 0; i < 8; i++) tone(o, t + 0.35 + i * 0.03, 0.09, 1800 + Math.random() * 2600, null, 'triangle', 0.07); noise(o, t, 0.5, 2600, 0.7, 0.2, 'highpass') },
  streamLit: (o, t) => { noise(o, t, 0.8, 400, 0.6, 0.5, 'bandpass', 1200, 0.04) }, coilCharged: (o, t) => { tone(o, t, 0.4, 300, 1500, 'sawtooth', 0.14); noise(o, t + 0.1, 0.2, 4000, 2, 0.32) }, overclock: (o, t) => { chord(o, t, [523, 659, 784, 1046], 0.25, 'square', 0.06, 0.05); tone(o, t, 0.4, 200, 800, 'sawtooth', 0.12) }, built: (o, t) => chord(o, t, [523, 784], 0.2, 'triangle', 0.16), place: (o, t) => { tone(o, t, 0.12, 150, 65, 'sine', 0.7); noise(o, t, 0.08, 1100, 1.4, 0.3); chord(o, t + 0.05, [659, 880], 0.14, 'triangle', 0.1) }, fuse: (o, t) => { tone(o, t, 0.5, 160, 640, 'sawtooth', 0.12); chord(o, t + 0.12, [523, 659, 784, 1046, 1318], 0.7, 'triangle', 0.13, 0.05); boom(o, t + 0.12, { body: 70, gain: 0.7 }) }, sell: (o, t) => chord(o, t, [1318, 1046, 1568], 0.12, 'triangle', 0.13, 0.05), undo: (o, t) => tone(o, t, 0.14, 700, 420, 'triangle', 0.18), swap: (o, t) => chord(o, t, [440, 660, 880], 0.24, 'triangle', 0.13, 0.05),
  thud: (o, t) => boom(o, t, { click: 900, body: 90, end: 40, len: 0.16, tail: 0.16, gain: 0.6 }), swipe: (o, t, e) => noise(o, t, 0.15, e.big ? 400 : 1000, 1.2, 0.26, 'bandpass', 250), scrap: (o, t) => { tone(o, t, 0.07, 1568, null, 'triangle', 0.11); tone(o, t + 0.04, 0.09, 2093, null, 'triangle', 0.09) }, gloom: (o, t) => tone(o, t, 0.25, 600, 260, 'triangle', 0.18), hexbolt: (o, t) => tone(o, t, 0.3, 300, 700, 'sawtooth', 0.1), ward: (o, t) => chord(o, t, [370, 466, 554], 0.5, 'sine', 0.1, 0.03), wardBreak: (o, t) => { noise(o, t, 0.2, 3400, 1, 0.3, 'highpass'); tone(o, t, 0.2, 900, 300, 'triangle', 0.2) },
  shift: (o, t) => { noise(o, t, 2.8, 120, 0.8, 0.8, 'lowpass', 260, 0.3); for (let i = 0; i < 9; i++) noise(o, t + 0.2 + i * 0.3, 0.05, 900, 4, 0.24); bell(o, t, 220, 1.6, 0.24) }, settled: (o, t) => boom(o, t, { click: 700, body: 60, len: 0.3, gain: 0.7 }), hazard: (o, t, e) => { if (e.type === 'flood') noise(o, t, 3.2, 500, 0.6, 0.8, 'lowpass', 1300, 0.4); else { tone(o, t, 0.6, 220, 160, 'sawtooth', 0.12); noise(o, t, 0.5, 1500, 5, 0.32, 'bandpass', 700) } }, collapse: (o, t) => { boom(o, t, { body: 55, len: 0.7, tail: 1 }); for (let i = 0; i < 9; i++) noise(o, t + i * 0.09, 0.09, 500 + Math.random() * 1200, 2, 0.34) }, crash: (o, t) => { boom(o, t, { body: 60, len: 0.6, tail: 0.8, gain: 1.3 }); bell(o, t, 260, 1.4, 0.3) },
  waveStart: (o, t, e) => { for (const [i, f] of (e.boss ? [147, 147, 139, 110] : [196, 262, 392]).entries()) { const g = grit(o, 0.14); tone(g, t + i * 0.2, i > 1 ? 0.8 : 0.24, f, null, 'sawtooth', 0.4, 0.03); tone(g, t + i * 0.2, i > 1 ? 0.8 : 0.24, f * 1.5, null, 'sawtooth', 0.2, 0.03) } tone(o, t, 0.6, 70, 40, 'sine', 0.8) }, waveEnd: (o, t) => chord(o, t, [523, 659, 784, 1046], 0.7, 'triangle', 0.16, 0.1), loot: (o, t) => chord(o, t, [659, 831, 988, 1318, 1661], 0.9, 'sine', 0.14, 0.08), looted: (o, t) => { chord(o, t, [784, 1175, 1568], 0.5, 'triangle', 0.15, 0.06) }, won: (o, t) => chord(o, t, [392, 523, 659, 784, 1046, 1318], 1.4, 'triangle', 0.18, 0.13), lost: (o, t) => chord(o, t, [392, 370, 311, 233, 147], 1.4, 'triangle', 0.2, 0.2), partBreak: (o, t) => { boom(o, t, { body: 50, len: 0.8, tail: 0.9, gain: 1.3 }); tone(grit(o, 0.3), t + 0.1, 0.9, 180, 70, 'sawtooth', 0.4) }, stomp: (o, t) => boom(o, t, { click: 600, body: 46, end: 24, len: 0.4, tail: 0.4, gain: 1 }), ram: (o, t) => boom(o, t, { click: 1200, body: 70, len: 0.3 }), mortar: (o, t) => { boom(o, t, { body: 65, gain: 0.9 }); tone(o, t + 0.1, 1.3, 1400, 500, 'sine', 0.1, 0.2) }, colossusClimb: (o, t) => { noise(o, t, 1.6, 90, 0.8, 1, 'lowpass', 200, 0.2); boom(o, t + 0.5, { body: 42, len: 0.8, tail: 1 }) }, shakeOff: (o, t) => tone(grit(o, 0.3), t, 0.8, 120, 60, 'sawtooth', 0.42), crabSpit: (o, t) => noise(o, t, 0.6, 700, 0.8, 0.6, 'bandpass', 2000), ui: (o, t) => tone(o, t, 0.05, 880, 1040, 'triangle', 0.13), click: (o, t) => { tone(o, t, 0.07, 660, 990, 'triangle', 0.18) },
}
const T = { sapTick: (o, t) => { tone(o, t, 0.045, 1760, null, 'square', 0.32); tone(o, t + 0.09, 0.045, 1320, null, 'square', 0.28) }, sapped: (o, t) => { tone(grit(o, 0.3), t, 0.6, 800, 90, 'sawtooth', 0.4); noise(o, t, 0.2, 2500, 1, 0.4) }, telegraph: (o, t) => { tone(o, t, 0.24, 330, null, 'square', 0.16); tone(o, t + 0.28, 0.3, 440, null, 'square', 0.16) } }
const GAP = { hit: 0.035, kill: 0.04, arc: 0.06, bolt: 0.06, scrap: 0.05, explode: 0.05, towerHit: 0.09, impact: 0.05, swipe: 0.09, heroHurt: 0.15, coreHit: 0.18, thud: 0.06, ballista: 0.05, cannon: 0.05, telegraph: 0.6, sapTick: 0.3, coilCharged: 0.4, overclock: 0.2, deny: 0.25, ward: 0.5, land: 0.1 }
export function play(name, pos, e = {}) {
  if (!ctx || ctx.state !== 'running') return
  const f = S[name] ?? T[name], now = ctx.currentTime
  if (!f || (name === 'hit' && e.dot) || now - (last[name] ?? -9) < (GAP[name] ?? 0.015)) return
  last[name] = now
  const o = out(pos, T[name] ? tells : sfx)
  if (o) f(o, now + 0.004, e)
}

// Procedural score: build phase = plucked chords, wave = drums and bass, boss or trouble = lead on top.
const SC = { minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10] }
export const score = {
  on: false, level: 0, step: 0, next: 0, timer: null,
  start(o) {
    if (!init()) return
    this.stop()
    Object.assign(this, { root: o.root, bpm: o.bpm, on: true, step: 0, next: ctx.currentTime + 0.15 })
    let s = o.seed * 9301 + 49297; const r = () => { s = (s * 9301 + 49297) % 233280; return s / 233280 }, sc = SC[o.scale]
    this.arp = Array.from({ length: 16 }, (_, i) => (i % 2 === 0 || r() < 0.25 ? sc[Math.floor(r() * 4) * 2 % 7] + (r() < 0.4 ? 12 : 0) : null))
    this.bass = Array.from({ length: 16 }, (_, i) => (i % 4 === 0 ? 0 : r() < 0.5 ? [0, 0, 7, 12][Math.floor(r() * 4)] : null))
    this.lead = Array.from({ length: 32 }, (_, i) => (i % 4 === 0 || r() < 0.3 ? sc[Math.floor(r() * 7)] + (r() < 0.35 ? 12 : 0) : null))
    this.ch = [0, sc[5] - 12, sc[3], sc[6] - 12]
    this.timer = setInterval(() => { const d = 60 / this.bpm / 4; if (this.next < ctx.currentTime - 0.5) this.next = ctx.currentTime + 0.05; while (this.next < ctx.currentTime + 0.14) { this.beat(this.step, this.next); this.step = (this.step + 1) % 128; this.next += d } }, 30)
  },
  stop() { this.on = false; clearInterval(this.timer) },
  beat(n, t) {
    if (ctx.state !== 'running') return
    const i = n % 16, bar = Math.floor(n / 16), hz = (k) => 440 * 2 ** ((k - 69) / 12), sh = this.ch[bar % 4], L = this.level, m = music
    if (i === 0) for (const k of [0, 3, 7]) { const q = this.root + 24 + sh + k; tone(m, t, 60 / this.bpm * 4.4, hz(q), null, 'triangle', 0.055, 0.5) }
    const a = this.arp[i]
    if (a !== null && (L < 1 ? n % 2 === 0 : true)) { tone(m, t, 0.32, hz(this.root + 36 + a + sh), null, 'triangle', L ? 0.07 : 0.11); tone(m, t, 0.16, hz(this.root + 48 + a + sh), null, 'sine', 0.045) }
    if (L < 1) { if (i === 0) tone(m, t, 0.7, hz(this.root + sh), null, 'sine', 0.36, 0.02); return }
    if (i % 8 === 0 || i === 6 || (L > 1 && i === 11)) { tone(m, t, 0.2, 125, 42, 'sine', 0.85); noise(m, t, 0.03, 1500, 1, 0.12) }
    if (i % 8 === 4) { noise(m, t, 0.16, 1500, 0.7, 0.36, 'bandpass', 700); tone(m, t, 0.1, 210, 140, 'triangle', 0.24) }
    if (i % 2 === 0) noise(m, t, 0.03, 7800, 1, i % 4 === 2 ? 0.1 : 0.05, 'highpass')
    const b = this.bass[i]
    if (b !== null) { tone(grit(m, 0.16), t, 0.15, hz(this.root + b + sh), null, 'sawtooth', 0.34); tone(m, t, 0.16, hz(this.root + b + sh), null, 'sine', 0.4) }
    const l = this.lead[n % 32]
    if (L > 1 && l !== null) { tone(grit(m, 0.09), t, 0.26, hz(this.root + 36 + l + sh), null, 'square', 0.3, 0.012); tone(m, t, 0.26, hz(this.root + 36 + l + sh) * 1.004, null, 'sawtooth', 0.05, 0.012) }
  },
}
