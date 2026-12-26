// A session: the cars, the road's water, the clock and the rules. Runs the same with or without a screen.
import { clamp, damp, lerp, smooth } from './noise.js'
import { CarSim, STEP } from './car.js'
import { Driver } from './driver.js'
import { hitCars, hitWalls } from './collide.js'
import { Water } from './water.js'
import { Weather } from './weather.js'

export const SPLITS = 3
export class Race {
  // entries: [{ spec, name, pace, player }] in grid order. mode: 'race' or 'free'
  constructor({ track, solids, entries, laps = 3, mode = 'race', weather = {}, damage = 1, wearRate = 1, seed = 1, water = null }) {
    this.track = track; this.solids = solids; this.laps = track.loop ? laps : 1; this.mode = mode; this.weather = new Weather({ ...weather, seed }); this.water = water ?? new Water(track); this.water.soak(...this.weather.start); this.water.rubber.fill(0); this.time = mode === 'race' ? -5.2 : 0; this.over = false; this.tick = 0
    const W = this.water, half = track.half.bind(track), race = track.raceOffset.bind(track); this.env = { wetness: (s, d) => W.wetness(s, d), depth: (s, d) => (Math.abs(d) < half(s, d) + 1 ? W.depth(s, d) : 0), rubber: (s, d) => { const e = (d - race(s)) / 1.5; return Math.exp(-e * e) }, rain: 0, temp: 21, wind: this.weather.wind, damage, wearRate }
    this.cars = entries.map((e, i) => { const c = new CarSim(e.spec, track, this.env), g = this.slot(i, entries.length); c.id = i; c.name = e.name; c.player = !!e.player; c.start = g; c.place(g.s, g.d); c.run = this.gap(g.s, this.line()); c.lap = 0; c.laps = []; c.best = null; c.lapAt = 0; c.valid = true; c.splits = []; c.rank = i + 1; c.out = false; c.finish = null; c.cutT = 0; if (!e.player) { c.driver = new Driver(c, { pace: e.pace ?? 0.96, seed: seed * 17 + i, line: e.line ?? 0 }); c.driver.gridD = g.d - track.raceOffset(g.s) } return c })
    this.player = this.cars.find((c) => c.player) ?? this.cars[0]; this.order = [...this.cars]; this.near = []
  }
  line() { return this.track.loop ? this.track.start : 40 }
  end() { return this.track.loop ? this.track.n * this.laps : this.track.finish }
  slot(i, n) { const T = this.track; if (!T.loop) return { s: Math.max(6, 34 - i * 9), d: i % 2 ? 1.7 : -1.7 }; if (this.mode !== 'race') return { s: T.wrap(T.start - 160), d: 0 }; void n; return { s: T.wrap(T.start - 5 - i * 8), d: i % 2 ? 2.7 : -2.7 } }
  gap(a, b) { let d = a - b; if (this.track.loop) { const n = this.track.n; if (d > n / 2) d -= n; else if (d < -n / 2) d += n } return d }
  step(input) {
    const h = STEP, W = this.weather, E = this.env; this.time += h; this.tick++; W.step(h); E.rain = W.rain; E.temp = W.temp; this.water.step(h, W.rain, W.sun, W.temp); const going = this.time >= 0
    for (const c of this.cars) {
      if (c.driver) c.driver.go = going && !c.out; let I = c.player && !c.auto ? input : c.driver.step(h, this.cars, this); if (!going) { I = this.held ??= { ...I }; I.steer = 0; I.brake = 0; I.hand = 1; I.throttle = c.player ? input.throttle : 0.35 + 0.25 * Math.sin(this.time * 5 + c.id * 2); I.up = I.down = false; I.lights = input.lights } if (c.finish && !this.track.loop) { const left = this.track.n - 25 - c.s; if (c.speed > Math.sqrt(Math.max(0, left) * 11)) I = Object.assign(c.slowI ??= {}, I, { throttle: 0, brake: left < 4 ? 1 : 0.75 }) } if (c.out) { I = c.stopI ??= { steer: 0, throttle: 0, brake: 0.4, hand: 1, lights: 0 } }
      const s0 = c.s; c.wreck = c.damage.dead; if (!going) { c.engineOnly = true; this.rev(c, I, h) } else c.step(I)
      hitWalls(c, this.solids); if (going) this.count(c, this.gap(c.s, s0), h); this.touch(c, h)
    }
    for (let i = 0; i < this.cars.length; i++) for (let k = i + 1; k < this.cars.length; k++) hitCars(this.cars[i], this.cars[k])
    if (this.tick % 24 === 0) this.standings()
  }
  // on the grid the car is held on the brakes with the clutch in
  rev(c, I, h) { const A = c.assist.auto; c.assist.auto = false; const g = c.gear; c.gear = 0; c.stuckN = 9; c.step({ ...I, brake: 1 }); c.gear = g || 1; c.assist.auto = A; void h }
  count(c, ds, h) {
    c.run += clamp(ds, -3, 3); const T = this.track, L = T.loop ? T.n : this.end(), lap = Math.floor(c.run / L + 1e-9)
    const off = c.wheels.every((w) => Math.abs(w.c.d) > T.half(w.c.s, w.c.d > 0 ? 1 : -1) + 0.9); c.cutT = off ? c.cutT + h : 0; if (off && c.cutT > 0.25 && T.loop) c.valid = false
    if (lap >= c.lap + 1 || (c.lap === 0 && !c.begun && c.run >= 0)) {
      if (!c.begun) { c.begun = true; c.lapAt = this.mode === 'race' ? 0 : this.time; c.valid = true; c.splits = [] } else {
        const t = this.time - c.lapAt; c.laps.push({ t, ok: c.valid, splits: [...c.splits, t] }); if (c.valid && (!c.best || t < c.best)) c.best = t; c.last = t; c.lastOk = c.valid; c.lap = lap; c.lapAt = this.time; c.valid = true; c.splits = []; c.events.push({ k: 'lap', t, best: c.best === t })
        if (this.mode === 'race' && c.lap >= this.laps && !c.finish) { c.finish = this.time; c.events.push({ k: 'finish' }) }
      }
    }
    if (c.begun) { const part = ((c.run - c.lap * L) / L) * SPLITS, k = c.splits.length; if (k < SPLITS - 1 && part >= k + 1) { c.splits.push(this.time - c.lapAt); c.events.push({ k: 'split', i: k, t: this.time - c.lapAt }) } }
    if (c.finish && !c.player) { c.driver.pace = Math.min(c.driver.pace, 0.8) }
    if (c.damage.dead && c.speed < 1) c.out = true
    // a computer driver that has stood still for a while gets put back on the road
    if (c.driver && (!c.player || c.auto) && !c.finish && !c.out && !c.damage.dead) { c.still = c.speed < 2 ? (c.still ?? 0) + h : Math.max(0, (c.still ?? 0) - 2 * h); if (c.still > 6) { this.recover(c); c.still = 0; c.events.push({ k: 'reset' }) } }
    if (!T.loop) { c.fell = T.roadHeight(T.wrap(c.s), 0) - c.p[1] > 7 || Math.abs(c.d ?? 0) > 45 ? (c.fell ?? 0) + h : 0; if (c.fell > 2 && !c.damage.dead) { this.recover(c); c.fell = 0; c.events.push({ k: 'reset' }) } } // over the edge: back to the road, and the clock keeps running
  }
  // what tyres do to the road, and the hole a car punches in the air
  touch(c, h) {
    if (this.tick % 4 === c.id % 4) { const k = h * 4; for (const w of c.wheels) { if (w.Fz < 300 || w.c.surface > 1) continue; this.water.sweep(w.c.s, w.c.d, 0.3, c.speed, k, smooth(60, 110, w.temp)); if (w.slip > 1.3 && w.slipV > 2 && w.wet < 0.5) this.water.mark(w.c.s, w.c.d, k * Math.min(1, w.slipV / 8) * 1.4) } let best = 0; for (const o of this.cars) { if (o === c) continue; const g = this.gap(o.s, c.s); if (g > 3 && g < 45 && Math.abs(o.d - c.d) < 2.2) best = Math.max(best, (1 - g / 45) * (1 - Math.abs(o.d - c.d) / 2.6) * smooth(18, 45, o.speed)) } c.draft = damp(c.draft, best, 4, k) }
  }
  standings() {
    const v = (c) => (c.finish ? 1e7 - c.finish : c.out ? c.run - 1e6 : c.run); this.order.sort((a, b) => v(b) - v(a)); this.order.forEach((c, i) => { c.rank = i + 1; const a = this.order[0], f = this.order[i - 1]; c.behind = f ? (c.finish && f.finish ? c.finish - f.finish : (f.run - c.run) / Math.max(12, c.speed)) : 0; c.toLead = c.finish && a.finish ? c.finish - a.finish : (a.run - c.run) / Math.max(12, c.speed) })
    if (this.mode === 'race' && !this.over && this.player.finish && (this.cars.every((c) => c.finish || c.out) || this.time > this.player.finish + 25)) this.over = true
  }
  // put a car back on the road where it left it
  recover(c) { const T = this.track, s = T.wrap(c.s), d = clamp(T.raceOffset(s), -T.half(s, -1) + 1.6, T.half(s, 1) - 1.6); c.place(s, d, 0, 0); c.lost = 0; c.scraping = null; if (T.loop) c.valid = false }
  // nearest car ahead and behind, for the mirrors and the radar
  around(c) { let a = null, b = null; for (const o of this.cars) { if (o === c) continue; const g = this.gap(o.s, c.s); if (g > 0 && (!a || g < a.g)) a = { c: o, g }; if (g <= 0 && (!b || g > b.g)) b = { c: o, g } } return { ahead: a, behind: b } }
  get countdown() { return this.time < 0 ? -this.time : 0 }
}
export const lapText = (t) => (t == null || !Number.isFinite(t) ? '–:––.–––' : `${Math.floor(t / 60)}:${(t % 60).toFixed(3).padStart(6, '0')}`)
export { lerp }
