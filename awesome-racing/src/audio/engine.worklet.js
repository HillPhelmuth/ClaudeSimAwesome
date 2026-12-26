// Engines and road noise, computed sample by sample. Each cylinder fires at its crank angle into a pipe that rings, which is what gives every engine its own voice.
const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
class Pipe { constructor(sec, fb, lp) { this.n = Math.max(8, Math.round(sampleRate * sec)); this.b = new Float32Array(this.n); this.i = 0; this.fb = fb; this.lp = lp; this.z = 0 } tick(x) { const d = this.b[this.i]; this.z += (d - this.z) * this.lp; const y = x + this.z * this.fb; this.b[this.i] = y; this.i = this.i + 1 === this.n ? 0 : this.i + 1; return y } }
class Reson { constructor(f, q) { this.set(f, q); this.a = this.b = 0 } set(f, q) { const w = (TAU * clamp(f, 20, sampleRate * 0.45)) / sampleRate; this.g = 2 * Math.sin(w / 2); this.d = 1 / q } tick(x) { this.a += this.g * (x - this.a - this.d * this.b); this.b += this.g * this.a; return this.b } low(x) { this.b += this.g * (x - this.b * this.d - this.a); this.a += this.g * this.b; return this.a } }
class Engine {
  constructor(o, lite) {
    const e = o.engine, t = e.tone; this.e = e; this.t = t; this.lite = lite; this.ph = Math.random() * 720; this.env = new Float32Array(e.cyl).fill(9); this.amp = new Float32Array(e.cyl); this.uneven = Float32Array.from({ length: e.cyl }, (_, i) => 1 + 0.1 * Math.sin(i * 2.3 + 1)); this.rpm = 900; this.load = 0; this.thr = 0; this.boost = 0; this.pop = 0; this.tr = { rpm: 900, load: 0, thr: 0, boost: 0, pop: 0 }
    const k = t.bore; this.pipes = [0, 1].map((b) => [new Pipe(0.0041 * k * (1 + b * 0.045), -0.62, 0.42), new Pipe(0.0113 * k * (1 + b * 0.03), 0.38, 0.22)]); this.body = [new Reson(92 / k, 1.6), new Reson(210 / k, 2.2)]; this.rasp = [new Reson(1450 / k, 1.7), new Reson(2900 / k, 1.9)]; this.air = new Reson(420, 1.4); this.lp = 0; this.dc = 0; this.dx = 0; this.wh = 0; this.cr = 0; this.n1 = 0; this.fl = 0; this.fp = 0; this.gm = 0
  }
  tick() {
    const T = this.tr, s = this.lite ? 0.0016 : 0.0011; this.rpm += (T.rpm - this.rpm) * s * 2; this.load += (T.load - this.load) * s; this.thr += (T.thr - this.thr) * s * 2; this.boost += (T.boost - this.boost) * s * 0.5; this.pop += (T.pop - this.pop) * s
    const e = this.e, t = this.t, rpm = this.rpm, dt = 1 / sampleRate, step = rpm * 6 * dt, was = this.ph; this.ph += step; const wrap = this.ph >= 720; if (wrap) this.ph -= 720; const noise = Math.random() * 2 - 1; this.n1 += (noise - this.n1) * 0.35
    const tau = 0.00045 + 0.55 / (rpm + 900), idle = clamp(1 - (rpm - 1500) / 2500), hot = 0.34 + 0.66 * this.load; let b0 = 0, b1 = 0
    for (let c = 0; c < e.cyl; c++) {
      const a = e.fire[c]; if (wrap ? a >= was || a < this.ph : a >= was && a < this.ph) { let m = this.uneven[c] * (hot + 0.1) * (1 + (Math.random() - 0.5) * (0.12 + 0.3 * idle)); if (this.pop > 0.05 && Math.random() < this.pop * 0.22) m += 1.5 + 2.6 * Math.random() * this.pop; this.env[c] = 0; this.amp[c] = m } // now and then unburnt fuel lights in the pipe
      const x = this.env[c]; if (x > 8) continue; this.env[c] = x + dt / tau; const p = x * Math.exp(1 - x) * this.amp[c] * (1 + this.n1 * (0.35 + 0.5 * hot)); if (e.bank[c]) b1 += p; else b0 += p
    }
    const P = this.pipes; let x = P[0][1].tick(P[0][0].tick(b0)); if (b1 || !this.lite) x += P[1][1].tick(P[1][0].tick(b1)); this.dc += (x - this.dc) * 0.0025; x -= this.dc; x *= 0.32
    const low = this.body[0].low(x) * 0.5 * (0.4 + t.low) + this.body[1].low(x) * 0.42, mid = this.rasp[0].tick(x) * 0.55 + this.rasp[1].tick(x) * 0.35 * t.rasp, dr = 1.7 + 1.7 * this.load * (0.6 + t.rasp * 0.5); let y = Math.tanh((low + x * 0.35 + mid * (0.35 + 0.9 * t.rasp) * (0.3 + 0.7 * hot)) * dr) / (0.7 + dr * 0.3); this.lp += (y - this.lp) * (0.16 + 0.5 * hot); y = this.lp * 0.75 + y * 0.25; if (this.lite) return y * (0.45 + 0.55 * hot)
    // breathing in, valve gear, turbo
    this.air.set(260 + rpm * 0.07, 1.5); const suck = this.air.tick(noise * (0.4 + 0.6 * Math.sin((this.ph / 720) * TAU * e.cyl * 0.5))) * this.thr * (0.12 + 0.18 * (rpm / e.red)); this.cr += (rpm * dt * TAU * 9.5) / 60; const gears = (Math.sin(this.cr) * 0.012 + Math.sin(this.cr * 2.37) * 0.006) * (rpm / e.red); this.wh += (dt * TAU * (1400 + 7600 * this.boost + rpm * 0.12)); const turbo = t.whistle ? (Math.sin(this.wh) * 0.5 + this.n1 * 0.35) * this.boost * this.boost * 0.032 * t.whistle : 0
    if (this.fl > 0.002) { this.fp += dt * (19 + 14 * this.fl); const g = this.fp % 1; this.fl *= 1 - dt * 3.4; y += this.n1 * this.fl * Math.exp(-g * 5) * 0.5 } return (y * (0.66 + 0.34 * hot) + suck + gears + turbo) * 0.9
  }
}
class Own extends AudioWorkletProcessor {
  constructor(o) { super(); const p = o.processorOptions; this.eng = new Engine(p, false); if (p.set) { Object.assign(this.eng, p.set); Object.assign(this.eng.tr, p.set) } this.port.onmessage = (m) => { const d = m.data; if (d.engine) this.eng = new Engine(d, false); else if (d.flutter) { this.eng.fl = d.flutter; this.eng.fp = 0 } else Object.assign(this.eng.tr, d) } }
  process(_, out) { const o = out[0][0]; for (let i = 0; i < o.length; i++) o[i] = this.eng.tick() * 0.5; if (out[0][1]) out[0][1].set(o); return true }
}
class Rivals extends AudioWorkletProcessor {
  constructor(o) { super(); this.list = o.processorOptions.engines.map((e) => ({ e: new Engine({ engine: e }, true), g: 0, l: 0, r: 0, tl: 0, tr: 0 })); this.port.onmessage = (m) => m.data.forEach((d, i) => { const c = this.list[i]; if (!c) return; Object.assign(c.e.tr, d); c.tl = d.l; c.tr = d.r }) }
  process(_, out) { const [L, R] = out[0]; for (const c of this.list) { if (c.tl + c.tr + c.l + c.r < 0.002) continue; for (let i = 0; i < L.length; i++) { c.l += (c.tl - c.l) * 0.0015; c.r += (c.tr - c.r) * 0.0015; const y = c.e.tick(); L[i] += y * c.l; R[i] += y * c.r } } return true }
}
// tyres, wind, rain, stones and scraping metal
class World extends AudioWorkletProcessor {
  constructor() { super(); this.v = new Float32Array(14); this.w = new Float32Array(14); this.sq = [0, 1, 2, 3].map((i) => new Reson(700 + i * 90, 16)); this.r1 = new Reson(140, 0.8); this.r2 = new Reson(900, 0.9); this.wi = new Reson(500, 0.7); this.ra = new Reson(3800, 0.8); this.sc = [new Reson(1900, 7), new Reson(3300, 9), new Reson(820, 5)]; this.st = Array.from({ length: 10 }, () => ({ r: new Reson(1500, 8), e: 0 })); this.k = 0; this.ph = 0; this.gp = 0; this.sp = new Float32Array(4); this.dr = 0; this.port.onmessage = (m) => { this.w.set(m.data) } }
  // values: speed, wet, squeal L, squeal R, gravel, kerb, wind, rain, scrape, gear whine Hz, whine level, skid (locked), spray, inside
  process(_, out) {
    const [L, R] = out[0], v = this.v, w = this.w; for (let i = 0; i < 14; i++) v[i] += (w[i] - v[i]) * (i === 9 ? 0.3 : 0.12); const sp = v[0]; this.r1.set(90 + sp * 1.6, 0.8); this.r2.set(500 + sp * 14, 0.9); this.wi.set(260 + sp * 11, 0.7); for (let i = 0; i < 4; i++) this.sq[i].set((i % 2 ? 1040 : 790) * (1 - 0.18 * v[11]) + i * 37 + 60 * Math.sin(this.k * 0.001 + i), 13)
    for (let i = 0; i < L.length; i++) {
      this.k++; const a = Math.random() * 2 - 1, b = Math.random() * 2 - 1, n = Math.min(1, sp / 45), road = this.r1.tick(a) * n * 0.32 + this.r2.tick(b) * n * n * 0.045, wind = this.wi.tick(b) * v[6] * 0.2, spray = this.ra.tick(a) * v[12] * 0.16; let l = road + wind + spray, r = road + wind + this.ra.tick(b) * v[12] * 0.05 + spray
      // rubber sticks and slips: a rough tone, not a whistle
      this.ph += 0.021; const grain = 0.65 + 0.35 * Math.sin(this.ph * TAU * 1.7) * Math.sin(this.ph * 4.1), sl = (this.sq[0].tick(a) + this.sq[1].tick(b) * 0.7) * v[2], sr = (this.sq[2].tick(b) + this.sq[3].tick(a) * 0.7) * v[3]; l += (sl + sr * 0.35) * 0.075 * grain; r += (sr + sl * 0.35) * 0.075 * grain
      if (v[4] > 0.01 && Math.random() < v[4] * 0.0042) { const s = this.st[(Math.random() * 10) | 0]; s.e = 0.25 + Math.random() * 0.75; s.r.set(700 + Math.random() * 3400, 5 + Math.random() * 7); s.p = Math.random() } for (const s of this.st) if (s.e > 0.003) { const y = s.r.tick(a * s.e) * 0.3; s.e *= 0.9965; l += y * (1 - s.p); r += y * s.p } if (v[4] > 0.01) { const y = this.r2.tick(a) * v[4] * 0.16; l += y; r += y }
      if (v[5] > 0.01) { this.gp += (sp * 2) / sampleRate; const y = Math.exp(-(this.gp % 1) * 7) * (0.6 + a * 0.4) * v[5] * 0.34; l += y; r += y }
      if (v[7] > 0.005) { if (Math.random() < v[7] * 0.03) this.dr = 0.3 + Math.random() * 0.7; const y = this.dr * a * 0.09 * v[13]; this.dr *= 0.985; const h = (a - b) * 0.013 * v[7]; l += y + h; r += y * 0.8 - h }
      if (v[8] > 0.005) { const y = (this.sc[0].tick(a) + this.sc[1].tick(b) * 0.7 + this.sc[2].tick(a)) * v[8] * 0.06 * (0.6 + 0.4 * Math.sin(this.k * 0.013) * Math.sin(this.k * 0.0041)); l += y; r += y }
      if (v[10] > 0.002) { this.gp2 = ((this.gp2 ?? 0) + v[9] / sampleRate) % 1; const y = (Math.sin(this.gp2 * TAU) + 0.4 * Math.sin(this.gp2 * TAU * 2)) * v[10] * 0.022; l += y; r += y }
      L[i] = l; R[i] = r
    } return true
  }
}
registerProcessor('own', Own); registerProcessor('rivals', Rivals); registerProcessor('world', World)
