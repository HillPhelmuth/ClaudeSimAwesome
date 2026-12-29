// One soldier: where they stand, what their body is doing, what has hit them. Decisions come from the squad; this carries them out.
import { blank } from './body.js'
import { clamp, damp, lerp, wrapPi } from './noise.js'

export const GAIT = { crawl: [0.42, 0.45], sneak: [0.95, 0.93], walk: [1.32, 1.3], alert: [1.7, 1.15], run: [3.7, 3.6] } // speed wanted, speed the motion was recorded at
const STILL = new Set(['idle', 'idle2', 'smoke', 'work', 'wary', 'sit', 'sit2', 'ground'])
export const EYE = { stand: 1.62, kneel: 1.08, crouch: 0.98, prone: 0.3, sit: 0.8 }
let serial = 0
export class Person {
  constructor(world, o) {
    this.w = world; this.id = serial++; this.role = 'rifleman'; this.side = 'enemy'; this.body = 'a'; this.face = 0; this.camo = 0; this.outfit = 'rifleman'; this.gun = 'rifle'; this.rank = 0; this.skill = 0.5; this.stance = 'stand'; this.yaw = 0; this.seed = (this.id * 0.618) % 1; this.mag = 1
    Object.assign(this, o); this.p = [...o.p]; this.p[1] = world.nav.ground(this.p[0], this.p[2], this.p[1] || 1e9); this.v = 0; this.path = []; this.gait = 'walk'; this.act = 'idle'; this.look = [0, 0]; this.want = this.yaw; this.pose = blank(); this.solved = -1; this.w8 = { idle: 1 }; this.ph = { walk: this.seed, run: this.seed, sneak: this.seed, alert: this.seed, crawl: this.seed }; this.st = { kneel: 0, crouch: 0, prone: 0, sit: 0 }; this.holdW = 0; this.hold = this.gun === 'none' ? 'none' : 'ready'; this.aimAt = null; this.aimYaw = this.yaw; this.aimPitch = 0; this.kick = 0
    this.alive = true; this.down = false; this.wounds = []; this.bleed = 0; this.blood = 1; this.stun = 0; this.sus = 0; this.nerve = 0; this.clock = this.seed * 9; this.routine = o.routine ?? null; this.step = -1; this.till = 0; this.rounds = 30; this.fireAt = 0; this.tilt = null; this.speed = 0; this.busy = null; this.heard = 0; this.near = 0
  }
  get up() { return this.alive && !this.down }
  eye() { const c = Math.sin(this.yaw), s = -Math.cos(this.yaw), h = EYE[this.stance] ?? 1.6; return [this.p[0] + c * 0.1, this.p[1] + h, this.p[2] + s * 0.1] }
  chest() { return [this.p[0], this.p[1] + { stand: 1.28, kneel: 0.85, crouch: 0.75, prone: 0.2, sit: 0.62 }[this.stance], this.p[2]] }
  // go somewhere; then() runs on arrival
  go(x, z, gait = 'walk', then = null, danger = null) { this.gait = gait; this.then = then; this.goal = [x, z]; this.path = this.w.nav.route([this.p[0], this.p[2]], [x, z], danger); if (this.act !== 'idle' && gait) this.act = 'idle'; if (this.stance !== 'stand' && gait !== 'crawl' && gait !== 'sneak') this.stance = 'stand'; this.stuck = 0; return this }
  halt() { this.path = []; this.then = null; this.goal = null }
  get moving() { return this.path.length > 0 }
  turn(yaw) { this.want = yaw }
  faceTo(p) { this.want = Math.atan2(p[0] - this.p[0], -(p[2] - this.p[2])) }
  update(dt) {
    this.clock += dt; if (!this.alive) { this.v = 0; this.speed = 0; return } if (this.bleed > 0) { this.blood -= this.bleed * dt; if (this.blood <= 0) { this.die('bled'); return } } this.stun = Math.max(0, this.stun - dt); this.nerve = Math.max(0, this.nerve - dt * 0.02); this.near = Math.max(0, this.near - dt * 0.25)
    let goal = 0; const lame = this.limp ? 0.45 : 1
    if (this.path.length && !this.down && this.stun <= 0) {
      const q = this.path[0], dx = q[0] - this.p[0], dz = q[1] - this.p[2], d = Math.hypot(dx, dz), last = this.path.length === 1; if (this.near0 !== q || d < this.nearD - 0.08) { this.near0 = q; this.nearD = d; this.nearT = 0 } else this.nearT += dt; if (d < (last ? 0.25 : q[2] ? 0.24 : 0.7) || (this.nearT > (q[2] ? 2 : 0.7) && d < 1.3)) { this.path.shift(); if (!this.path.length) { const f = this.then; this.then = null; f?.(this) } } else {
        goal = GAIT[this.gait][0] * lame * (this.stance === 'crouch' ? 0.8 : 1); if (last) goal = Math.min(goal, 0.5 + d * 1.6); this.want = Math.atan2(dx, -dz); const off = Math.abs(wrapPi(this.want - this.yaw)); if (off > 0.9) goal *= 0.25
        const g = this.w.T.normal(this.p[0], this.p[2], [0, 1, 0], 0.8), up = -(g[0] * dx + g[2] * dz) / (d * Math.max(0.2, g[1])); goal *= clamp(1 - up * 0.75, 0.35, 1.1) } }
    this.v = damp(this.v, goal, goal > this.v ? 4 : 7, dt); if (!this.path.length || this.aimAt) { if (this.aimAt && !this.path.length) this.want = Math.atan2(this.aimAt[0] - this.p[0], -(this.aimAt[2] - this.p[2])) } const da = wrapPi(this.want - this.yaw), tr = (this.stance === 'prone' ? 0.9 : this.v > 2 ? 5 : 3.2) * dt; this.yaw = wrapPi(this.yaw + clamp(da, -tr, tr))
    if (this.v > 0.03) { const x0 = this.p[0], z0 = this.p[2]; this.p[0] += Math.sin(this.yaw) * this.v * dt; this.p[2] -= Math.cos(this.yaw) * this.v * dt; if (this.w.nav.site(this.p[0], this.p[2])) this.w.solids.push(this.p, 0.24, 1.7); if (!this.ride) for (const o of this.w.vehicles) o.push(this.p); if ((this.id + this.w.tick) % 3 === 0) for (const o of this.w.people) if (o !== this && o.alive) { const ex = this.p[0] - o.p[0], ez = this.p[2] - o.p[2], e = ex * ex + ez * ez; if (e < 0.4 && e > 1e-5) { const k = (0.64 - Math.sqrt(e)) * 0.3 / Math.sqrt(e); this.p[0] += ex * k; this.p[2] += ez * k } }
      const y = this.w.nav.ground(this.p[0], this.p[2], this.p[1], 0.6); this.p[1] = Math.abs(y - this.p[1]) > 1.2 ? y : damp(this.p[1], y, 14, dt); const moved = Math.hypot(this.p[0] - x0, this.p[2] - z0); if ((moved < this.v * dt * 0.3 || this.nearT > 1.6) && goal > 0.3) { this.stuck = (this.stuck ?? 0) + dt; if (this.stuck > 1 && this.goal) { this.nearT = 0; const [gx, gz] = this.goal, f = this.then; this.stuck = 0; this.tries = (this.tries ?? 0) + 1; if (this.tries > 3) { this.tries = 0; this.path = []; this.then = null; f?.(this) } else { this.go(gx, gz, this.gait, f) } } } else this.stuck = 0 }
    this.speed = this.v; this.animate(dt)
  }
  animate(dt) {
    const v = this.v, W = {}, G = this.gait; if (v > 0.12) { const run = clamp((v - 2) / 1.2), n = G === 'crawl' ? 'crawl' : G === 'sneak' ? 'sneak' : G === 'alert' || this.nerve > 0.3 ? 'alert' : 'walk', k = clamp(v / (GAIT[n][1] * 0.6)); W[n] = k * (1 - run); W.run = run; W[STILL.has(this.act) ? 'idle' : 'idle'] = 1 - k } else W[this.act] = 1
    for (const k of new Set([...Object.keys(W), ...Object.keys(this.w8)])) { const x = damp(this.w8[k] ?? 0, W[k] ?? 0, 6, dt); if (x < 0.004) delete this.w8[k]; else this.w8[k] = x } for (const k in this.ph) this.ph[k] += (dt * Math.max(v, 0.15)) / GAIT[k][1]
    for (const k in this.st) this.st[k] = damp(this.st[k], this.stance === k ? 1 : 0, k === 'prone' ? 3.2 : 5, dt); if (this.gait === 'crawl' && v > 0.1) this.st.prone = Math.min(this.st.prone, 0.02)
    const hold = this.aimAt && this.up && this.gun !== 'none' && (v < 2.4) ? 'aim' : this.hold; if (hold !== this.holdNow) { this.holdW = damp(this.holdW, 0.3, 12, dt); if (this.holdW < 0.4 || this.holdNow === undefined) this.holdNow = hold } else this.holdW = damp(this.holdW, this.act === 'smoke' || this.act === 'work' ? 0 : 1, 7, dt)
    if (this.aimAt) { const e = this.chest(), dx = this.aimAt[0] - e[0], dy = this.aimAt[1] - e[1], dz = this.aimAt[2] - e[2]; this.aimYaw = this.yaw + damp(wrapPi(this.aimYaw - this.yaw), clamp(wrapPi(Math.atan2(dx, -dz) - this.yaw), -1, 1), 8, dt); this.aimPitch = damp(this.aimPitch, clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.7, 0.9), 8, dt) } else { this.aimYaw = this.yaw; this.aimPitch = damp(this.aimPitch, 0, 5, dt) } this.kick = damp(this.kick, 0, 14, dt)
  }
  // body, bones and rifle for this moment; worked out only when somebody needs them
  solve() {
    if (this.solved === this.w.tick || this.frozen) return this.pose; this.solved = this.w.tick; const B = this.w.bodies[this.body], T = this.w.T, clips = Object.entries(this.w8).map(([name, w]) => ({ name, w, t: STILL.has(name) ? this.clock : this.ph[name] ?? this.clock })), pr = this.st.prone
    if (pr > 0.05) { const n = T.normal(this.p[0], this.p[2], [0, 1, 0], 0.7), l = Math.hypot(n[2], n[0]), a = Math.min(0.7, Math.acos(clamp(n[1]))); this.tilt = l > 1e-3 ? [(n[2] / l) * Math.sin(a / 2), 0, (-n[0] / l) * Math.sin(a / 2), Math.cos(a / 2)] : null }
    const g = this.w.guns[this.gun]; return B.solve({ p: this.p, yaw: this.yaw, clips, stance: this.st, tilt: this.tilt, hold: g && this.holdNow !== 'none' ? { kind: this.holdNow ?? 'ready', w: this.holdW, yaw: this.aimYaw, pitch: this.aimPitch, gun: g, kick: this.kick } : this.hold === 'glass' ? { kind: 'glass', w: this.holdW, gun: this.w.guns.glass } : null, look: this.look, flinch: this.stun > 0 ? [Math.sin(this.clock * 9) * 0.1 * this.stun, 0.12 * this.stun] : null, ground: (x, z) => this.w.nav.ground(x, z, this.p[1]) }, this.pose)
  }
  // a bullet or splinter arrives. h: what strike() found; e: joules left behind; d: direction of travel
  hurt(h, e, d, why = {}) {
    const R = this.w.R, big = clamp(e / 1600, 0.15, 1.6); if (this.wounds.length < 8) { const r = 0.028 + 0.03 * Math.min(1.2, big); if (h.rest0) this.wounds.push([...h.rest0, r]); if (h.rest1 && why.through && this.wounds.length < 8) this.wounds.push([...h.rest1, -(r * 1.7)]) } if (!this.alive) return 'dead'
    const z = h.zone, c = h.off ?? 0.05; let out = 'hurt'; if (z === 'head') out = 'dead'; else if (z === 'neck') out = R() < 0.8 ? 'dead' : 'down'; else if (z === 'chest') out = c < 0.045 || e > 1400 ? 'dead' : c < 0.1 ? (R() < 0.55 * big ? 'dead' : 'down') : 'down'; else if (z === 'belly') out = c < 0.03 && R() < 0.4 ? 'dead' : 'down'; else if (z === 'thigh') { out = R() < 0.65 ? 'down' : 'hurt'; this.bleed += R() < 0.3 ? 0.025 : 0.006 } else if (z === 'shin' || z === 'foot') { this.limp = true; this.bleed += 0.003 } else { this.bleed += 0.003; if (z === 'upper arm') this.shaky = true }
    if (out === 'down') this.bleed += z === 'chest' ? lerp(0.02, 0.05, R()) : 0.011; this.hitBy = { zone: z, dir: [...d], e, t: this.w.t, ...why }; if (out === 'dead') this.die(z, d, e); else if (out === 'down') { this.down = true; this.halt(); this.stance = 'prone'; this.act = 'idle'; this.aimAt = null; this.hold = 'none'; this.holdNow = 'none' } else { this.stun = 0.9; this.limp ||= z === 'thigh' } this.nerve = 1; return out
  }
  die(why, d = [0, 0, 0], e = 0) { if (!this.alive) return; this.alive = false; this.diedAt = this.w.t; this.path = []; this.aimAt = null; this.solve(); this.death = { why, dir: [...d], e }; this.w.emit({ k: 'death', who: this, p: [...this.p], why }) }
}
