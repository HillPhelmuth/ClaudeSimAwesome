// A rifle with its scope: knobs, zero, magazine, heat. Angles are radians unless a name says mil or clicks.
import { MIL, RIFLES, SCOPES } from './arms.js'
import { airAt } from './air.js'
import { card, zeroAngle } from './ballistics.js'
import { clamp } from './noise.js'
export const HOME = { tempC: 15, humidity: 0.5, alt: 1000 } // the day the armourer zeroed it
export class Rifle {
  // err: how far the armourer's zero is off, [right, up] in mil
  constructor(id, { scope = 'mil', load, err = [0, 0], mags = 3 } = {}) {
    this.R = RIFLES[id]; this.id = id; this.scope = SCOPES[scope]; this.loadId = load ?? Object.keys(this.R.loads)[0]; this.err = [...err]; this.up = 0; this.side = 0; this.base = [0, 0]; this.power = Math.min(12, this.scope.maxPower); this.focus = 300; this.rounds = this.R.mag; this.spare = this.R.mag * mags; this.heat = 0; this.busy = 0; this.lit = 0; this.kind = this.loadId; this.zeros = {}; this.shots = 0; this.count = {}
  }
  get load() { return this.R.loads[this.loadId] }
  // bore over sight for the 100 m zero with this load on the zeroing day
  zeroFor(id = this.R.loads.match ? 'match' : this.loadId) { return (this.zeros[id] ??= zeroAngle(this.R.loads[id], airAt(HOME, HOME.alt), this.R.zero, this.R.sight)) }
  click(up, side = 0) { const s = this.scope, u = clamp(this.up + up, -20, s.max), w = clamp(this.side + side, -s.wmax, s.wmax), moved = u !== this.up || w !== this.side; this.up = u; this.side = w; return moved }
  zoom(k) { this.power = clamp(this.power * k, this.scope.min, this.scope.maxPower) }
  // where the barrel points relative to the crosshair: [right, up]
  bore() { return [this.err[0] * MIL + (this.side - 0) * this.scope.click, this.zeroFor() + this.err[1] * MIL + this.up * this.scope.click] }
  // call the present knob setting zero
  slip() { this.err[0] += (this.side * this.scope.click) / MIL; this.err[1] += (this.up * this.scope.click) / MIL; this.up = this.side = 0 }
  dial() { const c = this.scope.click, u = this.scope.unit === 'mil' ? 0.001 : Math.PI / 10800; return { up: (this.up * c) / u, side: (this.side * c) / u, unit: this.scope.unit, turn: Math.floor(Math.abs(this.up) / this.scope.perTurn) } }
  card(weather, alt, to = 1200, id = this.loadId) { const L = this.R.loads[id], main = this.R.loads.match ? 'match' : this.loadId, rows = card(L, airAt(weather, alt), { zero: this.R.zero, sight: this.R.sight, from: 50, to: L.quiet ? Math.min(to, 400) : to, every: L.quiet ? 25 : 50, zeroAir: airAt(HOME, HOME.alt) }); const shift = ((zeroAngle(L, airAt(HOME, HOME.alt), this.R.zero, this.R.sight) - this.zeroFor(main)) * 1000); return rows.map((r) => ({ ...r, up: r.up + shift })) }
  cool(dt) { this.heat = Math.max(0, this.heat - dt * 0.012); this.busy = Math.max(0, this.busy - dt) }
  get ready() { return this.busy <= 0 && this.rounds > 0 }
  fired() { this.rounds--; this.shots++; this.count[this.loadId] = (this.count[this.loadId] ?? 0) + 1; this.heat = Math.min(1.5, this.heat + 0.055); this.busy = this.R.cycle }
  reload() { const n = Math.min(this.R.mag - this.rounds, this.spare); if (n <= 0 || this.busy > 0) return false; this.busy = this.R.reload; this.rounds += n; this.spare -= n; return true }
}
