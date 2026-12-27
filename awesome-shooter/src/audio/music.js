// The score is played live, one sixteenth at a time, so it can follow the fight: a drone and far-off bells while you look around,
// drums and a distorted bass once monsters have seen you, everything at once when it gets crowded or a boss is up.
import { bell, bus, ctx, grit, noise, tone } from './audio.js'

// Riffs are written in semitones above the root (hex), "." is a rest. Sixteen steps a bar.
const SONGS = {
  stage: { bpm: 76, root: 36.7, riff: ['0...............', '................', '1...............', '................'], chords: [[0, 7, 12], [0, 7, 13], [1, 8, 13], [-2, 5, 12]], bells: '0.......7.......' },
  narthex: { bpm: 138, root: 41.2, riff: ['0.00..0.0.00..3.', '0.00..0.0.0.6.5.', '0.00..0.0.00..3.', '1.11..1.3.3.1.0.'], chords: [[0, 7, 12, 15], [0, 6, 12, 15], [1, 8, 13, 17], [-2, 5, 10, 15]], bells: '0.....7...3.....' },
  slagworks: { bpm: 126, root: 36.7, riff: ['00.0.00.0.00.03.', '00.0.00.0.6.5.3.', '00.0.00.0.00.03.', '11.1.11.33.3.1.0'], chords: [[0, 7, 12], [0, 6, 12], [1, 7, 13], [3, 10, 15]], bells: '0...0.......6...' },
  bellshaft: { bpm: 144, root: 32.7, riff: ['0..0..0.0..0..5.', '0..0..0.0..0.6.7', '0..0..0.0..0..5.', '3..3..3.1..1..1.'], chords: [[0, 7, 12, 19], [0, 8, 12, 20], [3, 10, 15, 19], [1, 8, 13, 17]], bells: '0..7..c..7..3...' },
  ossuary: { bpm: 132, root: 38.9, riff: ['0.0.0..00.0.1..0', '0.0.0..00.3.1..0', '0.0.0..00.0.1..0', '8.8.7..7.6.6.5.1'], chords: [[0, 7, 13], [0, 6, 13], [1, 8, 12], [-4, 3, 8]], bells: '0.1...7.......d.' },
  engine: { bpm: 152, root: 36.7, riff: ['0000.0.0000.0.13', '0000.0.0000.6.51', '0000.0.0000.0.13', '1111.1.3333.3.60'], chords: [[0, 7, 12, 15], [0, 6, 12, 18], [1, 8, 13, 16], [3, 6, 12, 15]], bells: '0...6...0...7...' },
}
SONGS.yard = SONGS.narthex
const DRUMS = { fight: { k: 'x.....x.x.....x.', s: '....x.......x...' }, hot: { k: 'x.x...x.x.x...x.', s: '....x.......x..x' }, boss: { k: 'x.xxx.xxx.xxx.xx', s: '....x.......x.x.' } }
const hz = (r, n) => r * 2 ** (n / 12)

let song = null, id = null, step = 0, next = 0, heat = 0, L = null, drone = [], chug = null, home = null, boss = false

export function play(name) {
  if (name === id && home === ctx) return
  stop(); id = name; song = SONGS[name] ?? SONGS.narthex; step = 0; heat = 0; boss = false
}
function start() {
  home = ctx; next = ctx.currentTime + 0.1; L = {}
  for (const k of ['calm', 'drums', 'bass', 'high']) { L[k] = ctx.createGain(); L[k].gain.value = k === 'calm' ? 1 : 0; L[k].connect(bus()) }
  // One shaper and one filter for every bass note keeps this cheap.
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; f.Q.value = 1.4; f.connect(L.bass); chug = grit(f, 0.34); chug.cut = f
  const lp = ctx.createBiquadFilter(), lfo = ctx.createOscillator(), a = ctx.createGain(), g = ctx.createGain(); lp.type = 'lowpass'; lp.frequency.value = 260; lp.Q.value = 3; lfo.frequency.value = 0.07; a.gain.value = 120; lfo.connect(a).connect(lp.frequency); g.gain.value = 0.16; lp.connect(g).connect(L.calm)
  drone = [lfo, ...[1, 1.004, 1.5, 2.008].map((m) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = song.root * m; o.connect(lp); return o })]; drone.forEach((o) => o.start())
}
export function stop() {
  if (home && L) { const t = home.currentTime; for (const g of Object.values(L)) g.gain.setTargetAtTime(0, t, 0.25); for (const o of drone) o.stop(t + 1.5) }
  home = L = null; drone = []; id = null; song = null
}
// h: 0 nobody has seen you, 1 the room is full. Called every frame; it writes the notes for the next tenth of a second.
export function follow(dt, h = 0, isBoss = false) {
  if (!song || !ctx || ctx.state !== 'running') return
  if (home !== ctx) start()
  heat += (h - heat) * Math.min(1, dt * (h > heat ? 2.2 : 0.28)); boss = isBoss
  const t = ctx.currentTime, set = (k, v) => L[k].gain.setTargetAtTime(v, t, 0.12)
  set('calm', 1 - heat * 0.55); set('drums', Math.min(1, Math.max(0, heat - 0.12) * 3)); set('bass', Math.min(1, Math.max(0, heat - 0.2) * 2.4)); set('high', Math.min(1, Math.max(0, heat - 0.6) * 3)); chug.cut.frequency.setTargetAtTime(420 + heat * 1500, t, 0.2)
  if (next < t - 0.1) next = t + 0.03
  write(t + 0.13)
}
export function write(until) { const s16 = 15 / song.bpm; while (next < until) { note(next, s16); next += s16; step++ } }
function note(t, s16) {
  const i = step % 16, bar = Math.floor(step / 16), r = song.riff[bar % song.riff.length], D = boss ? DRUMS.boss : heat > 0.62 ? DRUMS.hot : DRUMS.fight, c = song.chords[(bar >> 1) % song.chords.length]
  if (heat > 0.1) {
    if (D.k[i] === 'x') { tone(L.drums, t, 0.15, 165, 43, 'sine', 0.95); noise(L.drums, t, 0.012, 3000, 0.8, 0.25, 'highpass') }
    if (D.s[i] === 'x') { noise(L.drums, t, 0.13, 1700, 0.7, 0.5, 'bandpass', 900); tone(L.drums, t, 0.09, 220, 130, 'triangle', 0.4); if (bar % 2) bell(L.drums, t, hz(song.root, 48), 0.16, 0.07) }
    if (heat > 0.35 && i % 2 === 0) noise(L.drums, t, i % 4 === 2 ? 0.06 : 0.025, 7600, 0.8, i % 4 === 2 ? 0.13 : 0.08, 'highpass')
  }
  if (heat > 0.16 && r[i] !== '.') { const f = hz(song.root, parseInt(r[i], 16)), d = s16 * (r[(i + 1) % 16] === '.' ? 1.6 : 0.8); tone(chug, t, d, f, null, 'sawtooth', 0.5, 0.004); tone(chug, t, d, f * 1.498, null, 'sawtooth', 0.28, 0.004) }
  if (heat > 0.6 && i === 0 && bar % 2 === 0) for (const n of c) tone(L.high, t, s16 * 30, hz(song.root * 4, n), null, 'sawtooth', 0.035, 0.25, 0.004)
  if (boss && i % 4 === 0) tone(L.high, t, s16 * 3, hz(song.root * 8, c[(step >> 2) % c.length]), null, 'square', 0.035, 0.01)
  if (heat < 0.35 && bar % 2 === 0 && song.bells[i] !== '.') bell(L.calm, t, hz(song.root * 8, parseInt(song.bells[i], 16)), 2.6, 0.045)
  if (i === 0 && bar % 4 === 0) for (const n of c.slice(0, 3)) tone(L.calm, t, s16 * 54, hz(song.root * 2, n), null, 'triangle', 0.05, 1.2)
}
export const state = () => ({ id, heat, step, boss })
// For the loudness check: write a stretch of music at one fixed heat into whatever context is set up.
export function score(name, h, s, isBoss = false) { play(name); start(); next = 0.02; heat = h; boss = isBoss; for (const [k, v] of [['calm', 1 - h * 0.55], ['drums', Math.min(1, Math.max(0, h - 0.12) * 3)], ['bass', Math.min(1, Math.max(0, h - 0.2) * 2.4)], ['high', Math.min(1, Math.max(0, h - 0.6) * 3)]]) L[k].gain.value = v; chug.cut.frequency.value = 420 + h * 1500; write(s); home = L = null; drone = []; id = null }
