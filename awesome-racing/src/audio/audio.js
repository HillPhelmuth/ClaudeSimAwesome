// Mixes the engines, road, crashes and weather, and moves the listener between the open air and the cabin.
import url from './engine.worklet.js?url&no-inline'
import { clamp, damp, lerp, smooth } from '../sim/noise.js'

export class Audio {
  constructor(o) { this.o = o; this.ready = false; this.muted = false }
  async start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') await this.ctx.resume(); return } const X = (this.ctx = new AudioContext({ latencyHint: 'interactive' })); await X.audioWorklet.addModule(url); const G = (v = 1) => { const g = X.createGain(); g.gain.value = v; return g }
    this.master = G(this.o.volume ?? 0.8); const comp = X.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.16; this.master.connect(comp).connect(X.destination); this.end = comp
    // cabin: glass and carpet take the top off, the shell adds a boom. Outside: a short slap from walls and trees
    this.engBus = G(); this.worldBus = G(); this.fxBus = G(); this.cabE = X.createBiquadFilter(); this.cabE.type = 'lowpass'; this.cabE.frequency.value = 20000; this.cabE.Q.value = 0.5; this.boom = X.createBiquadFilter(); this.boom.type = 'peaking'; this.boom.frequency.value = 105; this.boom.Q.value = 1.1; this.cabW = X.createBiquadFilter(); this.cabW.type = 'lowpass'; this.cabW.frequency.value = 20000; this.engBus.connect(this.cabE).connect(this.boom).connect(this.master); this.worldBus.connect(this.cabW).connect(this.master); this.fxBus.connect(this.cabW)
    const ir = (sec, taps, lp) => { const n = Math.round(sec * X.sampleRate), b = X.createBuffer(2, n, X.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let z = 0; for (let i = 0; i < n; i++) { z += ((Math.random() * 2 - 1) * Math.exp((-5 * i) / n) - z) * lp; d[i] = z } for (const [t, g] of taps) d[Math.min(n - 1, Math.round((t + c * 0.0013) * X.sampleRate))] += g } const v = X.createConvolver(); v.buffer = b; return v }
    this.room = ir(0.09, [[0.0035, 0.5], [0.0061, 0.35], [0.0098, 0.25]], 0.3); this.roomG = G(0); this.out = ir(1.1, [[0.06, 0.5], [0.13, 0.3]], 0.12); this.outG = G(0.1); this.boom.connect(this.room).connect(this.roomG).connect(this.master); this.engBus.connect(this.outG).connect(this.out).connect(this.master); this.fxBus.connect(this.outG)
    this.world = new AudioWorkletNode(X, 'world', { numberOfInputs: 0, outputChannelCount: [2] }); this.world.connect(this.worldBus); this.noise = X.createBuffer(1, X.sampleRate * 2, X.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.ready = true; if (this.cast) this.setCars(...this.cast)
  }
  setCars(own, rivals) {
    this.cast = [own, rivals]; if (!this.ready) return; const X = this.ctx; this.own?.disconnect(); this.riv?.disconnect(); this.own = new AudioWorkletNode(X, 'own', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { engine: own } }); this.own.connect(this.engBus); this.riv = null; if (rivals.length) { this.riv = new AudioWorkletNode(X, 'rivals', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { engines: rivals } }); this.riv.connect(this.worldBus) }
  }
  setVolume(v) { this.o.volume = v; if (this.ready) this.master.gain.setTargetAtTime(this.quiet ? 0 : v, this.ctx.currentTime, 0.05) }
  hush(on) { this.quiet = on; this.low = 1; this.level() }
  // quieter in slow motion, silent when a replay is paused
  duck(k) { this.low = k; this.level() }
  level() { if (this.ready) this.master.gain.setTargetAtTime(this.quiet ? 0 : (this.o.volume ?? 0.8) * (this.low ?? 1), this.ctx.currentTime, 0.08) }
  // what is heard, as a stream for the video recorder
  stream() { if (!this.ready) return null; if (!this.tap) { this.tap = this.ctx.createMediaStreamDestination(); this.end.connect(this.tap) } return this.tap.stream }
  // ear: camera position and right vector. view: 'cockpit' | 'helmet' | other
  update(dt, race, me, ear, right, inside, pace = 1) {
    if (!this.ready || !this.own) return; const X = this.ctx, t = X.currentTime, S = me.spec, set = (p, v, k = 0.06) => p.setTargetAtTime(v, t, k), E = me.engine; this.in = damp(this.in ?? 0, inside ? 1 : 0, 9, dt); const n = this.in, W = me.wheels
    set(this.cabE.frequency, lerp(17000, S.engineAt[2] > 0 ? 1500 : 2500, n)); set(this.boom.gain, lerp(0, 5.5, n)); set(this.cabW.frequency, lerp(18000, 2300, n)); set(this.roomG.gain, n * 0.5); set(this.outG.gain, lerp(0.16, 0.02, n)); set(this.engBus.gain, lerp(0.8, 1.05, n))
    const lost = me.damage.dead ? 0 : 1; const slow = pace < 0.95 ? 0.45 + 0.55 * pace : 1; this.own.port.postMessage({ rpm: me.rpm * slow, load: E.load * lost, thr: E.throttle * lost, boost: E.boost, pop: E.pop })
    const sq = (w) => (w.c.surface <= 1 || w.c.surface === 5 ? smooth(0.85, 1.9, w.slip) * smooth(1.2, 7, w.slipV) * clamp(w.Fz / 4500, 0, 1.3) * (1 - 0.85 * smooth(0.1, 0.5, w.wet)) : 0), stones = W.reduce((a, w) => a + ([0, 0, 0.12, 0.6, 1, 0][w.c.surface] * clamp(w.Fz / 3000)), 0) / 4 * smooth(2, 22, me.speed), kerb = W.some((w) => w.c.surface === 1 && w.Fz > 200) ? 1 : 0, scr = me.scraping && me.time - me.scraping.t < 0.09 ? clamp(me.scraping.v / 20) : 0, g = me.gear > 0 ? S.gears[me.gear - 1] : S.reverse, spray = clamp(W.reduce((a, w) => a + w.depth, 0) / 3) * smooth(5, 35, me.speed) + 0.35 * W[0].wet * smooth(5, 40, me.speed)
    this.world.port.postMessage([me.speed, W[0].wet, sq(W[0]) + sq(W[2]), sq(W[1]) + sq(W[3]), stones, kerb, clamp(me.speed / 70) ** 2 * (inside ? 0.6 : 1), race?.weather.rain ?? 0, scr, (me.rpm / 60) * 21 * (me.gear < 0 ? 1.4 : 1), (me.gear < 0 ? 2.2 : 0.35 + 1.4 / g) * smooth(3, 25, me.speed) * (0.3 + 0.7 * n) * (0.4 + E.throttle), W.some((w) => Math.abs(w.w) < 1 && me.speed > 4) ? 1 : 0, spray, 0.25 + n])
    if (this.riv && race) this.riv.port.postMessage(race.cars.filter((c) => c !== me).map((c) => { const dx = c.p[0] - ear[0], dy = c.p[1] - ear[1], dz = c.p[2] - ear[2], r = Math.hypot(dx, dy, dz) + 0.1, pan = clamp((dx * right[0] + dz * right[2]) / r, -1, 1), go = ((c.v[0] - me.v[0]) * dx + (c.v[2] - me.v[2]) * dz) / r, v = Math.min(0.75, 7 / (r + 4)) * (1 - 0.35 * n) * (r > 180 ? 0 : 1), a = (pan + 1) * 0.785; return { rpm: c.rpm * clamp(343 / (343 + go), 0.7, 1.4), load: c.damage.dead ? 0 : c.engine.load, thr: c.engine.throttle, boost: 0, pop: c.engine.pop, l: v * Math.cos(a), r: v * Math.sin(a) } }))
  }
  event(e, me) {
    if (!this.ready) return; const far = e.at && me ? 1 : 1; void far
    switch (e.k) {
      case 'flutter': this.own?.port.postMessage({ flutter: clamp(e.a) }); break; case 'shift': this.burst(0.05, 180, 2, 0.16, 'lowpass'); if (e.up) this.burst(0.03, 2400, 1, 0.05); break; case 'crash': this.crash(e.a); break; case 'thump': this.burst(0.18, 95, 1, 0.5 * e.a + 0.1, 'lowpass'); break
      case 'tyres': this.burst(0.25, 150, 1, 0.5 * e.a, 'lowpass'); break; case 'glass': for (let i = 0; i < 9; i++) this.burst(0.05 + Math.random() * 0.18, 3200 + Math.random() * 5200, 14, 0.12 * (e.a ?? 1), 'bandpass', Math.random() * 0.3); break; case 'puncture': this.burst(0.5, 700, 0.6, 0.4); break; case 'panel': case 'wheel': this.crash(0.5); break
      case 'grind': for (let i = 0; i < 6; i++) this.burst(0.05, 900 + Math.random() * 500, 5, 0.2 * e.a, 'bandpass', i * 0.05); break; case 'blow': this.crash(0.9); this.burst(2.2, 1800, 0.5, 0.3); break; default:
    }
  }
  burst(sec, f, q, g, type = 'bandpass', delay = 0) { if (g < 0.002) return; const X = this.ctx, t = X.currentTime + delay, s = X.createBufferSource(), b = X.createBiquadFilter(), a = X.createGain(); s.buffer = this.noise; b.type = type; b.frequency.value = f; b.Q.value = q; a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0004, t + sec); s.connect(b).connect(a).connect(this.fxBus); s.start(t, Math.random() * 1.5, sec + 0.05) }
  crash(a) { this.burst(0.35 + a * 0.4, 110, 0.8, 0.25 + a * 0.9, 'lowpass'); this.burst(0.2 + a * 0.3, 620, 1.2, 0.1 + a * 0.5); for (let i = 0; i < 3 + a * 9; i++) this.burst(0.05 + Math.random() * 0.25, 900 + Math.random() * 3800, 8 + Math.random() * 12, a * 0.2, 'bandpass', Math.random() * (0.1 + a * 0.45)) }
  thunder(k) { if (!this.ready) return; this.burst(3.6, 70, 0.6, 0.9 * k, 'lowpass', 0.3); this.burst(2.4, 130, 0.5, 0.5 * k, 'lowpass', 0.9); this.burst(0.4, 900, 0.5, 0.2 * k, 'bandpass', 0.25) }
  beep(f, sec = 0.12, g = 0.12) { if (!this.ready) return; const X = this.ctx, o = X.createOscillator(), a = X.createGain(); o.frequency.value = f; o.type = 'triangle'; a.gain.setValueAtTime(g, X.currentTime); a.gain.setTargetAtTime(0, X.currentTime + sec, 0.02); o.connect(a).connect(this.master); o.start(); o.stop(X.currentTime + sec + 0.15) }
}
