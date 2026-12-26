// What a hit breaks, and what that does to the car afterwards. Shared by physics (alignment, leaks, lost panels) and the renderer (dents, cracks).
import { clamp, rng, smooth } from './noise.js'
import { unrot } from './vec.js'

export const MAX_DENTS = 10
export const PANELS = ['hood', 'rear', 'doorL', 'doorR']

export class Damage {
  constructor(car) { this.car = car; this.random = rng(7 + Math.round(car.spec.mass)); this.repair() }
  repair() {
    this.power = 1; this.turbo = 1; this.engine = 0; this.gearbox = 0; this.brakes = [1, 1, 1, 1]; this.toe = [0, 0, 0, 0]; this.camber = [0, 0, 0, 0]; this.off = [false, false, false, false]; this.drag = 1; this.lift = [1, 1]; this.dents = []; this.cracks = []; this.lamps = [1, 1, 1, 1]
    this.panels = { hood: 0, rear: 0, doorL: 0, doorR: 0 }; this.loose = { hood: 0, rear: 0, doorL: 0, doorR: 0 }; this.coolant = 1; this.leak = 0; this.temp = 88; this.dead = false; this.scratch = 0; this.total = 0; this.slow = [0, 0, 0, 0]; this.version = 0
    for (const w of this.car.wheels ?? []) { w.press = 1; w.flat = 0 }
  }
  roll(chance) { return this.random() < chance }
  // r: from the centre of mass, in world axes. J: impulse in N·s. vn: closing speed. slide: sideways speed
  hit(r, J, vn, slide, what) {
    const car = this.car, scale = car.env.damage ?? 1, m = car.spec.mass, dv = Math.hypot(...J) / m, S = car.spec; if (dv < 0.12 && slide < 3) return
    const c = unrot(car.q, r); c[0] += car.com[0]; c[1] += car.com[1]; c[2] += car.com[2]; const last = this.lastHit; if (dv > 0.5 && !(last && car.time - last < 0.12)) { this.lastHit = car.time; car.events.push({ k: what === 'ground' ? 'thump' : 'crash', a: clamp(dv / 9), at: [car.p[0] + r[0], car.p[1] + r[1], car.p[2] + r[2]], v: vn }) }
    if (slide > 2 && what !== 'ground') { car.scraping = { at: [car.p[0] + r[0], car.p[1] + r[1], car.p[2] + r[2]], v: slide, t: car.time }; this.scratch = clamp(this.scratch + slide * 0.0006 * scale) } else if (what === 'ground' && slide > 3) car.scraping = { at: [car.p[0] + r[0], car.p[1] + r[1], car.p[2] + r[2]], v: slide, t: car.time, floor: true }
    if (!scale || what === 'ground' && dv < 2.2) return; const sev = dv * scale; if (sev < 0.5) return; this.total += sev; this.version++
    // sheet metal: push the skin in along the blow, joining a dent that is already there
    const dir = unrot(car.q, J), l = Math.hypot(...dir) || 1, depth = clamp(0.012 + sev * 0.024, 0, 0.3), at = [clamp(c[0], S.min[0], S.max[0]), clamp(c[1] + (this.random() - 0.5) * 0.15, S.min[1] + 0.15, S.max[1] - 0.15), clamp(c[2], S.min[2], S.max[2])], R = 0.32 + sev * 0.035; let near = null
    for (const d of this.dents) if (Math.hypot(d.at[0] - at[0], d.at[1] - at[1], d.at[2] - at[2]) < 0.4) near = d; if (!near && this.dents.length >= MAX_DENTS) near = this.dents.reduce((a, b) => (Math.hypot(...a.push) < Math.hypot(...b.push) ? a : b)); if (!near) { near = { at, R, push: [0, 0, 0], crumple: 0 }; this.dents.push(near) }
    for (let i = 0; i < 3; i++) near.push[i] += (dir[i] / l) * depth * (i === 1 ? 0.4 : 1); const pl = Math.hypot(...near.push); if (pl > 0.34) near.push = near.push.map((v) => (v * 0.34) / pl); near.R = Math.min(0.85, Math.max(near.R, R)); near.crumple = Math.min(0.75, near.crumple + sev * 0.07)
    // which end took it
    const front = smooth(0.9, 1.9, c[2]), back = smooth(-0.9, -1.7, c[2]), side = smooth(0.55, 0.95, Math.abs(c[0])), left = c[0] > 0
    if (sev > 1.6) for (const w of car.wheels) { const dx = c[0] - w.r[0], dz = c[2] - car.com[2] - w.r[2], n = Math.exp(-(dx * dx + dz * dz) / 0.45); if (n < 0.08) continue; const k = n * (sev - 1.4); this.toe[w.i] = clamp(this.toe[w.i] + (dir[2] > 0 ? 1 : -1) * w.side * k * 0.012 * (0.5 + this.random()), -0.16, 0.16); this.camber[w.i] = clamp(this.camber[w.i] + k * 0.014 * (this.random() - 0.3), -0.14, 0.14); if (this.roll((k - 1.2) * 0.16)) this.puncture(w.i, 0.6); this.brakes[w.i] = clamp(this.brakes[w.i] - k * 0.05, 0.25, 1); if (k > 11 && this.roll(0.5)) { this.off[w.i] = true; car.events.push({ k: 'wheel', i: w.i }) } }
    if (front > 0.3) { this.drag += sev * 0.012 * front; this.lift[0] = Math.max(0.35, this.lift[0] - sev * 0.05 * front); if (sev > 2.4 && this.roll(sev * 0.07)) this.leak = Math.max(this.leak, 0.004 + this.random() * 0.02 * (sev / 6)); const l0 = left ? 0 : 1; if (sev > 1.5 && Math.abs(c[0]) > 0.35 && this.roll(sev * 0.28)) { if (this.lamps[l0]) car.events.push({ k: 'glass', a: 0.5 }); this.lamps[l0] = 0 } this.open('hood', sev * front * 0.13) }
    if (back > 0.3) { this.drag += sev * 0.01 * back; this.lift[1] = Math.max(0.35, this.lift[1] - sev * 0.05 * back); const l1 = left ? 2 : 3; if (sev > 1.5 && this.roll(sev * 0.25)) this.lamps[l1] = 0; if (sev > 3) { this.gearbox = clamp(this.gearbox + (sev - 3) * 0.05 * back); if (car.spec.engine.na < 1 && this.roll((sev - 3) * 0.07)) { this.turbo = Math.max(0.15, this.turbo - 0.5); car.events.push({ k: 'turbo' }) } } this.open('rear', sev * back * 0.1) }
    if (side > 0.4 && Math.abs(c[2]) < 1.1) this.open(left ? 'doorL' : 'doorR', sev * side * 0.1)
    if (sev > 3.2 && (c[1] > 0.6 || sev > 5) && this.cracks.length < 4 && this.roll(sev * 0.14)) { this.cracks.push({ at: [clamp(c[0] * 0.5, -0.5, 0.5), 0.92 + this.random() * 0.12, (c[2] > 0 ? 0.75 : -0.9) + (this.random() - 0.5) * 0.3], r: 0.18 + this.random() * 0.35 }); car.events.push({ k: 'glass', a: 1 }) }
    if (sev > 4) this.engine = clamp(this.engine + (sev - 4) * 0.016 * (front * (car.spec.engineAt[2] > 0 ? 1.4 : 0.5) + back * (car.spec.engineAt[2] < 0 ? 1.4 : 0.4)))
  }
  open(name, chance) { if (this.panels[name] < 2 && this.roll(chance)) { this.panels[name]++; this.version++; if (this.panels[name] === 2) { this.drag += 0.04; this.car.events.push({ k: 'panel', name }) } else this.drag += 0.03 } }
  puncture(i, fast = 0.1) { if (!this.slow[i]) { this.slow[i] = fast; this.car.events.push({ k: 'puncture', i }) } }
  overrev(k) { this.engine = clamp(this.engine + (k - 1) * 1.6); this.car.events.push({ k: 'grind', a: 0.6 }) }
  step(h, car) {
    const scale = car.env.damage ?? 1; for (const w of car.wheels) { if (this.slow[w.i]) w.press = Math.max(0.08, w.press - h * this.slow[w.i]); if (scale && w.wear > 0.97 && w.press > 0.9 && this.roll(h * 0.2)) this.puncture(w.i, 0.4) }
    if (this.leak) this.coolant = Math.max(0, this.coolant - h * this.leak); const load = car.engine.load * (0.4 + (0.6 * car.rpm) / car.spec.engine.red), want = 88 + (1 - this.coolant) * 95 * (0.35 + load) + (this.drag > 1.12 ? 8 : 0); this.temp += (want - this.temp) * h * 0.06; if (this.temp > 122) this.engine = clamp(this.engine + h * (this.temp - 122) * 0.0011 * scale)
    this.power = clamp(1.04 - this.engine * 0.75, 0.2, 1); if (this.engine >= 1 && !this.dead) { this.dead = true; car.events.push({ k: 'blow' }) }
    // a loose panel swings with speed and finally tears away
    for (const n of PANELS) if (this.panels[n] === 1) { const want2 = n === 'hood' ? smooth(18, 45, car.vz) : n === 'rear' ? 0.25 + 0.2 * smooth(10, 40, car.vz) : clamp(0.35 + car.g[0] * (n === 'doorL' ? -0.5 : 0.5) - car.vz * 0.004, 0.02, 1); this.loose[n] += (want2 - this.loose[n]) * h * 5; if (n === 'hood' && car.vz > 48 && this.roll(h * 0.35)) this.open(n, 1) } else if (this.panels[n] === 0) this.loose[n] = 0
  }
}
