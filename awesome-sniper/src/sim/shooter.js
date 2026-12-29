// The man behind the rifle: heart, breath, tiredness, how steadily each position holds, and what recoil does to him.
import { clamp, damp, lerp, perlin, smooth, wrapPi } from './noise.js'
// eye: height of the eye. sway: how far the aim wanders, milliradians. kick: how much recoil throws it. speed: metres a second. r: reach of the elbows
export const STANCES = {
  prone: { eye: 0.3, sway: 1.05, kick: 0.55, speed: 0.55, tall: 0.4, noise: 0.35 }, sit: { eye: 0.78, sway: 1.9, kick: 0.8, speed: 1.15, tall: 1, noise: 0.55 }, kneel: { eye: 1.05, sway: 3.3, kick: 0.95, speed: 1.6, tall: 1.2, noise: 0.6 }, stand: { eye: 1.62, sway: 6.2, kick: 1.2, speed: 1.9, tall: 1.8, noise: 1 },
}
// what the rifle rests on, and how much wander is left
export const RESTS = { none: { k: 1, name: 'No support' }, brace: { k: 0.42, name: 'Braced' }, tripod: { k: 0.3, name: 'Tripod' }, bipod: { k: 0.24, name: 'Bipod' } }
export class Shooter {
  constructor({ p = [0, 0, 0], yaw = 0, load = 12, fit = 1 } = {}) {
    this.p = [...p]; this.v = [0, 0, 0]; this.yaw = yaw; this.pitch = 0; this.stance = 'stand'; this.eyeH = 1.62; this.hr = 64; this.o2 = 1; this.tired = 0; this.phase = 0; this.beat = 0; this.t = 0; this.hold = 0; this.holding = false; this.rest = 'none'; this.restAt = null; this.load = load; this.fit = fit; this.hurt = 0; this.stamina = 1; this.kick = [0, 0]; this.kickV = [0, 0]; this.back = 0; this.sway = [0, 0]; this.busy = 0; this.moved = 0; this.scoped = false; this.calm = 0; this.eye = [0, 0]; this.roll = 0; this.cough = 0; this.strain = 0; this.weight = 9; this.blood = 1; this.press = 0
  }
  get S() { return STANCES[this.stance] }
  // breath in lung terms: 0 emptied, 1 full. The still moment comes after breathing out
  lung(ph = this.phase) { const x = ph % 1; return x < 0.36 ? smooth(0, 0.36, x) : x < 0.7 ? 1 - smooth(0.36, 0.7, x) : 0 }
  update(dt, { move = 0, slope = 0, sprint = false, wantHold = false, wounded = 0 }) {
    this.t += dt; const heavy = clamp((this.load - 8) / 22, 0, 1.2), work = move * (1 + 6 * Math.max(0, slope)) * (1 + heavy * 0.9), goal = clamp(62 + work * 21 + (sprint ? 26 : 0) + this.press * 26 + wounded * 22 + this.tired * 12, 58, 186); this.hr += (goal - this.hr) * (1 - Math.exp(-dt * (goal > this.hr ? 0.14 : 0.052 * this.fit)))
    this.tired = clamp(this.tired + dt * (work > 3 ? 0.006 * work : -0.004)); this.stamina = clamp(this.stamina + dt * (sprint && move > 0.5 ? -0.075 * (1 + heavy) : 0.055)); this.press = damp(this.press, 0, 0.05, dt)
    // held breath spends oxygen, faster with a quick heart
    const can = this.o2 > 0.12 || this.holding; if (wantHold && can && this.o2 > 0.02) { this.holding = true; this.o2 = Math.max(0, this.o2 - dt * lerp(0.075, 0.2, smooth(70, 150, this.hr))); this.hold += dt } else { if (this.holding && this.o2 < 0.25) this.cough = 1.6; this.holding = false; this.hold = 0; this.o2 = Math.min(1, this.o2 + dt * 0.16) }
    this.cough = Math.max(0, this.cough - dt); const rate = lerp(0.2, 0.62, smooth(62, 165, this.hr)) + (this.cough > 0 ? 0.25 : 0); if (!this.holding) this.phase = (this.phase + dt * rate) % 1; this.beat = (this.beat + (dt * this.hr) / 60) % 1
    const S = this.S, rest = RESTS[this.rest].k, hard = smooth(66, 160, this.hr), base = S.sway * rest, t = this.t, still = smooth(0, 1.4, this.t - this.moved), low = this.holding ? lerp(0.75, 2.4, smooth(0.35, 0, this.o2)) : 1
    // breath lifts the muzzle; the pulse nudges it; muscles tremble and wander
    const breath = this.holding ? 0 : this.lung() * lerp(0.55, 1.6, hard) * lerp(1, 1.4, rest < 0.5 ? 0 : 1), b = this.beat, pulse = Math.exp(-(((b - 0.08) / 0.05) ** 2)) - 0.45 * Math.exp(-(((b - 0.26) / 0.08) ** 2)), w = base * lerp(0.95, 3.2, hard) * (1 + this.tired * 0.8 + wounded * 1.4 + this.strain) * lerp(2.4, 1, still) * lerp(1, 0.8, this.calm)
    const x = (perlin(t * 0.31, 3.1, 5) * 0.8 + perlin(t * 0.95, 9.7, 6) * 0.42 + perlin(t * 3.4, 1.7, 7) * 0.1 * (1 + hard * 1.6)) * w * (this.holding ? 0.62 * low : 1), y = (perlin(t * 0.27, 7.3, 8) * 0.7 + perlin(t * 1.05, 2.9, 9) * 0.4 + perlin(t * 3.7, 5.1, 10) * 0.1 * (1 + hard * 1.6)) * w * (this.holding ? 0.62 * low : 1) + (breath * base * 0.9 - base * 0.3) * (this.holding ? 0 : 1) + pulse * base * lerp(0.06, 0.34, hard)
    this.sway[0] = damp(this.sway[0], x, 14, dt); this.sway[1] = damp(this.sway[1], y, 14, dt)
    // recoil: a jolt, then the position pulls the rifle back
    const k = rest < 0.35 ? 90 : 46, c = rest < 0.35 ? 13 : 9; for (let i = 0; i < 2; i++) { this.kickV[i] += (-this.kick[i] * k - this.kickV[i] * c) * dt; this.kick[i] += this.kickV[i] * dt } this.back = damp(this.back, 0, 7, dt); this.eyeH = damp(this.eyeH, S.eye, 5, dt)
    // the head behind the eyepiece: never quite central, thrown off by recoil and hard work
    const loose = (0.035 + 0.1 * hard) * lerp(1, 2.2, clamp(S.sway / 6) * (rest < 0.5 ? 0.4 : 1)); this.eye[0] = damp(this.eye[0], perlin(t * 0.4, 21, 3) * loose + this.kick[0] * 0.02, 9, dt); this.eye[1] = damp(this.eye[1], perlin(t * 0.37, 33, 4) * loose + this.lung() * 0.05 * hard + this.back * 1.7, 9, dt); this.roll = damp(this.roll, perlin(t * 0.13, 41, 6) * 0.035 * (rest < 0.35 ? 0.35 : 1), 3, dt)
  }
  // turn of the muzzle, radians: aim plus everything that disturbs it
  aim() { return [this.yaw + (this.sway[0] + this.kick[0]) * 0.001, this.pitch + (this.sway[1] + this.kick[1]) * 0.001] }
  shoot(recoil, roll = Math.random) { const S = this.S, r = RESTS[this.rest].k, a = recoil * S.kick * lerp(0.75, 1.25, clamp(r * 1.2)); this.kickV[1] += a * (150 + 60 * roll()); this.kickV[0] += a * (roll() - 0.35) * 95; this.back = Math.min(1, a * 0.62); this.press = Math.min(1, this.press + 0.08); this.phase = 0.3 }
  to(stance) { if (this.stance === stance) return false; this.stance = stance; this.rest = 'none'; this.restAt = null; this.moved = this.t; return true }
  heading() { return wrapPi(this.yaw) }
}
