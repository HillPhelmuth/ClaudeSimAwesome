// The sky's plan for a session: hour, cloud, rain, mist, warmth and wind. Same seed, same weather.
import { clamp, lerp, rng, smooth } from './noise.js'

export const WEATHERS = {
  clear: { name: 'Clear', note: 'Dry and warm' }, cloudy: { name: 'Overcast', note: 'Dry, cooler road' }, showers: { name: 'Sudden showers', note: 'Dry, then a downpour, then a drying line' }, storm: { name: 'Storm', note: 'Heavy rain and standing water throughout' }, drying: { name: 'After the rain', note: 'Soaked road, clearing sky' }, fog: { name: 'Sea fog', note: 'Damp road, short view' },
}
export class Weather {
  constructor({ kind = 'clear', hour = 15, clock = 6, seed = 1, length = 480 } = {}) {
    this.kind = kind; this.hour = hour; this.clock = clock; this.t = 0; this.random = rng(seed * 31 + 7); this.storm = 0; this.rain = 0; this.mist = 0; this.wind = [0, 0, 0]; this.temp = 21; this.flash = 0; this.cells = []; const R = this.random
    if (kind === 'showers') { let t = length * (0.12 + R() * 0.14); while (t < length * 4) { const dur = 60 + R() * 90; this.cells.push([t, dur, 0.65 + R() * 0.35]); t += dur + 120 + R() * 160 } } this.dir = R() * 6.28; this.step(0)
  }
  // storm and rain at a time from now, so rivals can plan tyres
  at(t) {
    switch (this.kind) {
      case 'clear': return [0.08, 0]; case 'cloudy': return [0.55, 0]; case 'fog': return [0.4, 0]; case 'storm': return [1, 0.72 + 0.28 * Math.sin(t * 0.021) * Math.sin(t * 0.013 + 1)]
      case 'drying': return [lerp(0.6, 0.12, smooth(0, 150, t)), Math.max(0, 0.12 - t * 0.004)]
      default: { let st = 0.32, r = 0; for (const [a, d, k] of this.cells) { st = Math.max(st, lerp(0.32, 1, smooth(a - 45, a - 4, t) * (1 - smooth(a + d - 5, a + d + 70, t)))); r = Math.max(r, k * smooth(a, a + 9, t) * (1 - smooth(a + d - 14, a + d + 8, t))) } return [st, r] }
    }
  }
  step(h) {
    this.t += h; this.hour = (this.hour + (h * this.clock) / 3600) % 24;[this.storm, this.rain] = this.at(this.t); this.mist = this.kind === 'fog' ? 0.9 : this.kind === 'drying' ? 0.12 : 0; const day = clamp(Math.sin(((this.hour - 6.5) / 12.5) * Math.PI)), gust = 1 + 0.5 * Math.sin(this.t * 0.7) * Math.sin(this.t * 0.23), w = lerp(1.5, 11, this.storm) * gust
    this.wind[0] = Math.cos(this.dir) * w; this.wind[2] = Math.sin(this.dir) * w; this.sun = day * (1 - this.storm); this.temp = 11 + 12 * day - 5 * this.storm; this.flash = Math.max(0, this.flash - h * 5); if (this.storm > 0.92 && this.rain > 0.5 && this.random() < h * 0.05) { this.flash = 1; this.thunder = 0.6 + this.random() * 3 }
  }
  get start() { return this.kind === 'storm' ? [1, 0.8] : this.kind === 'drying' ? [1, 0.35] : this.kind === 'fog' ? [0.35, 0] : [0, 0] }
}
