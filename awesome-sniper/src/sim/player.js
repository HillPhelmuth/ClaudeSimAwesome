// You: legs, stances, what the rifle can lean on, and the hands that work the knobs.
import { Shooter, STANCES } from './shooter.js'
import { Rifle } from './rifle.js'
import { clamp, damp, lerp, smooth, wrapPi } from './noise.js'
import { trunk } from './solids.js'
import { ITEMS, weigh } from './kit.js'
import { SUITS } from './sight.js'

const ORDER = ['prone', 'sit', 'kneel', 'stand'], CHANGE = { prone: 1.5, sit: 0.9, kneel: 0.6, stand: 0.8 }
export class Player {
  constructor(world, { at, yaw = 0, pack, err = [0, 0], health = 1 }) {
    this.w = world; this.kind = 'player'; this.slot = 0; this.pack = pack; this.mass = weigh(pack); this.S = new Shooter({ p: [at[0], world.nav.ground(at[0], at[1]), at[1]], yaw, load: this.mass }); this.S.weight = pack.rifle ? 1 : 1; const first = Object.entries(pack.loads).find(([, n]) => n > 0)[0]; this.G = new Rifle(pack.rifle, { scope: pack.scope, load: first, err }); this.stock = { ...pack.loads }; this.fill(first)
    this.can = pack.can && this.G.R.suppressor; this.suit = pack.suit; this.plants = 0; this.health = health; this.bleed = 0; this.dressings = pack.items.includes('bandage') ? 2 : 0; this.busy = 0; this.doing = null; this.tool = 'rifle'; this.scoped = false; this.raise = 0; this.speed = 0; this.vy = 0; this.stride = 0; this.lift = 0; this.tripod = false; this.gone = false; this.watched = 0; this.hood = pack.items.includes('hood'); this.mat = pack.items.includes('mat'); this.restT = 0; this.sprinting = false; this.zoomTool = 20; this.wet = 0; this.battery = 1; this.lookAt = null
  }
  has(i) { return this.pack.items.includes(i) }
  get p() { return this.S.p } get stance() { return this.S.stance } get yaw() { return this.S.yaw }
  fill(id) { const G = this.G, n = Math.min(G.R.mag, this.stock[id] ?? 0); G.loadId = id; G.rounds = n; G.spare = (this.stock[id] ?? 0) - n }
  // change cartridge: what is in the magazine goes back in the pouch
  swap(id) { const G = this.G; if (id === G.loadId || !(this.stock[id] > 0) || G.busy > 0) return false; this.stock[G.loadId] = G.rounds + G.spare; const c = G.R.cycle; this.fill(id); G.busy = G.R.reload + c * 0.5; this.w.emit({ k: 'reload', p: this.eye() }); return true }
  eye() { const S = this.S, c = Math.cos(S.yaw), s = Math.sin(S.yaw), f = this.stance === 'prone' ? 0 : 0.06; return [S.p[0] + s * f + c * (this.lean ?? 0) * 0.32, S.p[1] + S.eyeH + this.lift, S.p[2] - c * f + s * (this.lean ?? 0) * 0.32] }
  turn(dy, dp) { const S = this.S, pr = this.stance === 'prone'; S.yaw = wrapPi(S.yaw + dy); S.pitch = clamp(S.pitch + dp, pr ? -0.5 : -1.3, pr ? 0.62 : 1.3); this.turned = (this.turned ?? 0) + Math.abs(dy) + Math.abs(dp) }
  frame() { const S = this.S, [y, p] = S.aim(), r = S.roll, f = [Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)], R0 = [Math.cos(y), 0, Math.sin(y)], U0 = [-Math.sin(y) * Math.sin(p), Math.cos(p), Math.cos(y) * Math.sin(p)], c = Math.cos(r), s = Math.sin(r); return { f, r: R0.map((v, i) => v * c + U0[i] * s), u: U0.map((v, i) => v * c - R0[i] * s), yaw: y, pitch: p, roll: r } }
  stanceTo(n) { if (n === this.stance || this.busy > 0) return false; this.tripod = false; this.S.to(n); this.busy = CHANGE[n] * (1 + clamp((this.mass - 14) / 30)); this.doing = 'stance'; this.w.emit({ k: 'cloth', p: this.eye(), loud: 1 }); return true }
  shift(d) { const i = ORDER.indexOf(this.stance) + d; return i >= 0 && i < 4 && this.stanceTo(ORDER[i]) }
  // work that takes time and both hands
  task(name, secs, done) { if (this.busy > 0) return false; this.busy = secs; this.doing = name; this.done = done; this.scoped = false; return true }
  update(dt, I = {}) {
    const S = this.S, w = this.w, T = w.T, st = STANCES[this.stance]; if (this.gone) return; if (this.busy > 0) { this.busy -= dt; if (this.busy <= 0) { this.busy = 0; const f = this.done; this.done = null; this.doing = null; f?.() } }
    if (this.bleed > 0) { this.health -= this.bleed * dt; if (this.health <= 0) this.fall('bled out') } else if (this.health < 1 && this.health > 0) this.health = Math.min(1, this.health + dt * 0.0012)
    // turning is slow with the cheek on the stock, and slower still lying down
    this.turn(I.dyaw ?? 0, I.dpitch ?? 0)
    let mx = I.mx ?? 0, mz = I.mz ?? 0; const m = Math.hypot(mx, mz); if (m > 1) { mx /= m; mz /= m } const go = Math.min(1, m); if (go > 0.1 && this.stance === 'sit' && this.busy <= 0) this.stanceTo('kneel'); if (go > 0.1 && this.tripod) this.tripod = false
    this.sprinting = !!I.run && go > 0.5 && mz > 0.2 && this.stance === 'stand' && S.stamina > 0.03 && !this.scoped && this.busy <= 0; const heavy = 1 - clamp((this.mass - 12) / 40, 0, 0.4); let top = (this.sprinting ? lerp(3.1, 4.6, smooth(0, 0.4, S.stamina)) : this.stance === 'stand' ? (I.slow ? 1 : 2) : st.speed * (I.slow ? 0.5 : 1)) * heavy * (this.busy > 0 ? 0.35 : 1) * (this.scoped ? 0.4 : 1) * (this.health < 0.5 ? 0.7 : 1)
    const c = Math.cos(S.yaw), s = Math.sin(S.yaw), dx = c * mx + s * mz, dz = s * mx - c * mz, p = S.p; let slope = 0; if (go > 0.05) { const n = T.normal(p[0], p[2], [0, 1, 0], 0.8); slope = -(n[0] * dx + n[2] * dz) / Math.max(0.15, n[1]) / Math.max(go, 0.1); top *= clamp(1 - Math.max(0, slope) * 0.8 + Math.min(0, slope + 0.5) * 0.5, 0.16, 1.05); const wet = T.water(p[0], p[2]); if (wet !== null && wet > p[1] + 0.25) top *= 0.4 }
    S.v[0] = damp(S.v[0], dx * top, 8, dt); S.v[2] = damp(S.v[2], dz * top, 8, dt); const v = Math.hypot(S.v[0], S.v[2]); this.speed = v; if (v > 0.02) this.walk(S.v[0] * dt, S.v[2] * dt, v, dt)
    const g = w.nav.ground(p[0], p[2], p[1] + 0.05, 0.55), off = p[1] - g; if (off > 0.35) { this.vy -= 9.8 * dt; p[1] += this.vy * dt; if (p[1] <= g) { if (this.vy < -6.5) { this.harm(clamp((-this.vy - 6.5) * 0.14), 'fall'); w.emit({ k: 'land', p: this.eye() }) } p[1] = g; this.vy = 0 } } else { this.vy = 0; p[1] = damp(p[1], g, 16, dt) }
    if (v > 0.08) S.moved = S.t; const loadSlope = Math.max(-0.2, slope); S.update(dt, { move: v * (this.stance === 'prone' ? 2.4 : 1), slope: loadSlope, sprint: this.sprinting, wantHold: !!I.hold && this.scoped, wounded: 1 - this.health }); if (this.turned > 0.012) S.moved = Math.max(S.moved, S.t - 0.9); this.turned = 0
    this.restT -= dt; if (this.restT <= 0) { this.restT = 0.2; this.findRest(v) } this.G.cool(dt); if (this.scoped && (this.sprinting || this.busy > 0 && this.doing !== 'stance')) this.scoped = false; this.raise = damp(this.raise, this.scoped ? 1 : 0, 12, dt); this.lean = damp(this.lean ?? 0, this.stance === 'prone' ? 0 : I.lean ?? 0, 7, dt)
    // lying behind a tuft or a small rise: the head comes up until the glass clears it
    let need = 0; if (this.stance === 'prone' || this.stance === 'sit') { const [y, q] = [S.yaw, S.pitch], b = p[1] + S.eyeH; for (const d of [0.5, 0.9, 1.4, 2, 2.8]) { const h = T.height(p[0] + Math.sin(y) * d, p[2] - Math.cos(y) * d) + 0.1; need = Math.max(need, h - (b + Math.tan(q) * d)) } } this.lift = damp(this.lift, clamp(need, 0, this.stance === 'prone' ? 0.3 : 0.2), 6, dt); this.wet = clamp(this.wet + dt * (w.env.rain * 0.03 - 0.002))
  }
  walk(dx, dz, v, dt) {
    const w = this.w, T = w.T, p = this.S.p, x = p[0], z = p[2]; p[0] += dx; p[2] += dz; if (!T.inside(p[0], p[2], 90)) { p[0] = x; p[2] = z; return } w.solids.push(p, 0.27, STANCES[this.stance].tall); const n = T.normal(p[0], p[2], [0, 1, 0], 0.6), up = T.height(p[0], p[2]) - T.height(x, z), on = w.nav.ground(p[0], p[2], p[1]) - T.height(p[0], p[2]) > 0.4; if (!on && n[1] < 0.64 && up > 0) { p[0] = x; p[2] = z }
    w.woods.trees.near(p[0], p[2], 1, (o) => { const D = w.woods.trees.data, r = 0.24 + 0.2 * D[o + 3], a = p[0] - D[o], b = p[2] - D[o + 2], d = Math.hypot(a, b); if (d < r && d > 1e-4) { p[0] += (a / d) * (r - d); p[2] += (b / d) * (r - d) } }); w.woods.solid.near(p[0], p[2], 2.6, (o) => { const D = w.woods.solid.data, r = 0.2 + (D[o + 4] < 13 ? 0.85 : 0.35) * D[o + 3], a = p[0] - D[o], b = p[2] - D[o + 2], d = Math.hypot(a, b); if (D[o + 3] > 0.55 && d < r && d > 1e-4) { p[0] += (a / d) * (r - d) * 0.6; p[2] += (b / d) * (r - d) * 0.6 } })
    this.stride += v * dt; const L = this.stance === 'prone' ? 0.55 : v > 2.6 ? 1.15 : 0.75; if (this.stride > L) { this.stride = 0; const k = STANCES[this.stance].noise * lerp(0.55, 1.7, clamp(v / 4)) * (1 + clamp((this.mass - 14) / 22)) * (SUITS[this.suit].shape < 1 ? 1.08 : 1); w.step(this.eye(), k, this) }
  }
  // something firm under or beside the rifle?
  findRest(v) {
    const S = this.S, w = this.w, was = S.rest; let r = 'none'; if (v < 0.12 && this.busy <= 0) {
      const e = this.eye(), y = S.yaw, f = [Math.sin(y), 0, -Math.cos(y)], under = (d) => w.nav.ground(e[0] + f[0] * d, e[2] + f[2] * d, e[1] - 0.1, 0.12), drop = [0.45, 0.65].map((d) => e[1] - under(d)); if (this.stance === 'prone') { const a = w.nav.ground(e[0] + f[0] * 0.5, e[2] + f[2] * 0.5, e[1]), h = e[1] - a; r = h > 0.05 && h < 0.62 ? 'bipod' : 'brace' } else if (this.tripod) r = 'tripod'; else if (drop.some((d) => d > 0.08 && d < 0.34)) r = 'bipod'
      else { const at = (a, b) => [e[0] + f[0] * a - f[2] * b, e[1] - 0.2, e[2] + f[2] * a + f[0] * b]; for (const b of [0, 0.32, -0.32]) { const q = at(0, b); if (w.solids.ray(q, f, 0.75, true).length || trunk(w.woods, q, f, 0.75)) { r = 'brace'; break } } if (r === 'none') w.woods.solid.near(e[0] + f[0] * 0.7, e[2] + f[2] * 0.7, 1.1, (o) => { const D = w.woods.solid.data, top = D[o + 1] + (D[o + 4] < 13 ? 0.9 : 0.5) * D[o + 3]; if (top > e[1] - 0.45 && top < e[1] + 0.15) r = 'bipod' }) } }
    S.rest = r; if (r !== was && r !== 'none') w.emit({ k: 'rest', p: this.eye(), rest: r })
  }
  harm(d, why, from = null) { if (this.gone || this.health <= 0) return; this.health -= d * (this.w.help === 'raw' ? 1 : 0.85); this.S.press = 1; this.hitAt = this.w.t; this.w.emit({ k: 'hurt', d, why, from }); if (this.health <= 0) this.fall(why) }
  fall(why) { this.health = 0; if (!this.dead) { this.dead = true; this.scoped = false; this.w.emit({ k: 'lost', why }) } }
  // capsule of the body for bullets
  meets(a, d, len) { const S = this.S, p = S.p, y = S.yaw, pr = this.stance === 'prone', A = pr ? [p[0] + Math.sin(y) * 0.15, p[1] + 0.2, p[2] - Math.cos(y) * 0.15] : [p[0], p[1] + 0.2, p[2]], B = pr ? [p[0] - Math.sin(y) * 1.5, p[1] + 0.16, p[2] + Math.cos(y) * 1.5] : [p[0], p[1] + S.eyeH, p[2]], r = pr ? 0.19 : 0.22, u = B.map((v, i) => v - A[i]), w0 = A.map((v, i) => v - a[i]), uu = u[0] ** 2 + u[1] ** 2 + u[2] ** 2, ud = u[0] * d[0] + u[1] * d[1] + u[2] * d[2], uw = u[0] * w0[0] + u[1] * w0[1] + u[2] * w0[2], dw = d[0] * w0[0] + d[1] * w0[1] + d[2] * w0[2], den = uu - ud * ud, s = clamp(den > 1e-6 ? (ud * dw - uw) / den : 0), t = clamp(dw + s * ud, 0, len), q = Math.hypot(...[0, 1, 2].map((i) => A[i] + u[i] * s - a[i] - d[i] * t)); return { miss: q, hit: q < r, t, head: !pr && s > 0.86 } }
}
export { ITEMS, ORDER }
