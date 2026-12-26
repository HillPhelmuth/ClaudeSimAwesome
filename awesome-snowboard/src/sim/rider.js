// A rider: one body mass riding on spring legs above a board. Runs at 240 Hz with no knowledge of drawing.
import { clamp, damp, lerp, rng, smooth, wrapPi } from './noise.js'
import { addS, copy, cross, dot, fromBasis, len, norm, rot, set, spin } from './vec.js'
import { BOARD, MAX_EDGE, edgeForces } from './board.js'
import { makeSnow, sinkFor, surface } from './snow.js'

export const DT = 1 / 240, G = 9.81, MASS = 82
const STAND = 0.88, CROUCH = 0.56, REACH = 1.06, K = MASS * 17 * 17, DAMP = 2 * 0.62 * 17 * MASS
export const idle = () => ({ edge: 0, point: 0, brake: 0, bx: 0, by: 0, crouch: 0, grabF: 0, grabB: 0, hike: 0, hikeYaw: 0 })
const UP = [0, 1, 0], deg = Math.PI / 180

export class Rider {
  constructor(world, o = {}) {
    this.world = world; this.id = o.id ?? 0; this.goofy = !!o.goofy; this.assist = o.assist ?? 0.7; this.rand = rng((o.seed ?? 1) * 7919 + 13)
    this.c = [0, 0, 0]; this.v = [0, 0, 0]; this.p = [0, 0, 0]; this.q = [0, 0, 0, 1]; this.n = [0, 1, 0]; this.f = [0, 0, 1]; this.r = [-1, 0, 0]
    this.snow = makeSnow(); this.ef = {}; this.events = []; this.wear = { base: 0, left: 0, right: 0 }; this.input = idle(); this.stats = { air: 0, top: 0, drop: 0, crashes: 0 }
    this.spawn(o.x ?? 0, o.z ?? 0, o.yaw ?? 0)
  }
  spawn(x, z, yaw = 0, speed = 0) {
    const T = this.world.terrain, h = T.height(x, z); T.normal(x, z, this.n, 0.45); this.yaw = yaw; this.w = 0; this.phi = 0; this.L = STAND; this.Lt = STAND; this.sink = 0; this.basis()
    set(this.c, x + this.n[0] * STAND, h + this.n[1] * STAND, z + this.n[2] * STAND); set(this.v, this.f[0] * speed, this.f[1] * speed, this.f[2] * speed); copy(this.p, [x, h, z]); fromBasis(this.n, this.f, this.q)
    this.mode = 'ground'; this.dir = 1; this.t = 0; this.modeT = 0; this.lean = 0; this.fore = 0; this.bal = [0, 0]; this.charge = 0; this.popT = -1; this.wind = 0; this.gload = 1; this.load = 1; this.spinR = 0; this.flipR = 0; this.rollR = 0; this.air = null; this.rail = null; this.brSide = 0; this.sinkRate = 0; this.slipAmt = 0; this.tow = null; this.seat = null; this.combo = null; this.events.length = 0; this.lastY = h; this.wob = 0; this.bv = [0, 0]; this.skid = 0; this.skidK = 0; this.handT = 0; this.Lv = 0; this.wobPh = 0
    return this
  }
  emit(type, d = {}) { this.events.push({ type, id: this.id, x: this.p[0], y: this.p[1], z: this.p[2], t: this.t, ...d }) }
  yawNow() { const f = rot(this.q, [0, 0, 1]); return Math.atan2(f[0], f[2]) }
  get speed() { return len(this.v) }
  setMode(m) { this.mode = m; this.modeT = 0 }
  // forward and right along the slope from yaw and surface normal
  basis() { const n = this.n, sx = Math.sin(this.yaw), sz = Math.cos(this.yaw), d = sx * n[0] + sz * n[2]; set(this.f, sx - n[0] * d, -n[1] * d, sz - n[2] * d); norm(this.f); cross(this.f, n, this.r) }
  step(inp = this.input) {
    this.t += DT; this.modeT += DT; this.input = inp
    if (this.mode === 'ground') this.ground(inp); else if (this.mode === 'air') this.fly(inp); else if (this.mode === 'rail') this.grind(inp); else if (this.mode === 'crash') this.tumble(inp); else if (this.mode === 'getup') this.getup()
    if (this.mode !== 'seat') { this.collide(); const s = this.speed; if (s > this.stats.top) this.stats.top = s; if (this.p[1] < this.lastY) this.stats.drop += this.lastY - this.p[1]; this.lastY = this.p[1] }
    if (!Number.isFinite(this.c[0] + this.v[0] + this.yaw)) { this.emit('reset'); this.spawn(this.p[0] || 0, this.p[2] || 0, 0) }
  }

  // ------------------------------------------------------------------ on the snow
  ground(I) {
    const T = this.world.terrain, env = this.world.env, { c, v, n, f, r, snow } = this, h = T.height(c[0], c[2]); T.normal(c[0], c[2], n, 0.42); this.basis()
    if ((this.tick = (this.tick ?? 0) + 1) % 4 === 1) { const pk = this.world.tracks.packed(c[0], c[2], this.world.time); surface(T, c[0], c[2], h, env, pk, snow) }
    const sp = len(v), u = dot(v, f), s = dot(v, r), vn = dot(v, n), gn = G * n[1]
    // sinking: slow boards settle, fast ones plane; leaning on the nose drives it under
    const dive = snow.powder * smooth(0.1, 0.8, I.by * 1 + 0.0) * smooth(3, 9, sp), want = sinkFor(snow.depth, sp, this.load) * (1 + 0.9 * dive) * (this.well ? 1.5 : 1); this.sink += (want - this.sink) * (1 - Math.exp(-DT * (want > this.sink ? 5 : 3.2)))
    this.L = (c[1] - (h - this.sink)) * n[1]

    // legs: a crouch stores the pop, release spends it
    let lt = STAND - 0.05 * smooth(8, 24, sp) - 0.12 * I.point - 0.17 * this.wob, F
    if (I.crouch > 0.5) { this.charge = Math.min(1.6, this.charge + DT * 2.7); lt = lerp(lt, CROUCH, smooth(0, 0.45, this.charge)) } else if (this.charge > 0.1 && this.popT < 0) { this.popT = 0; this.popPow = this.charge < 1 ? smooth(0, 0.9, this.charge) : lerp(1, 0.78, (this.charge - 1) / 0.6); this.charge = 0 } else if (I.crouch < 0.5 && this.popT < 0) this.charge = 0
    this.Lt = damp(this.Lt, lt, 13, DT)
    if (this.popT >= 0) {
      this.popT += DT; const tail = clamp(-I.by) * 0.16 + clamp(I.by) * 0.06; F = MASS * gn * (1 + 1.28 * this.popPow * (1 + tail) * (1 - 0.35 * snow.powder * smooth(0.15, 0.6, this.sink))); F = this.L < 0.99 ? F : 0
      if (this.L >= 0.99 || this.popT > 0.42) { this.popT = -1; if (this.L > 0.93 && vn > 0.6) return this.takeoff(I, true) }
    } else F = clamp(K * (this.Lt - this.L) - DAMP * vn, 0, MASS * G * 7.5)
    if (this.L > REACH) return this.takeoff(I, false)
    if (this.L < 0.2 && vn < -1) { this.L = 0.2; addS(v, n, -vn * 0.9); if (-vn > 5) { this.bal[1] += 0.5; this.emit('bottom', { k: -vn }) } }
    this.load = damp(this.load, F / (MASS * G), 22, DT)

    // which way are we riding?
    { const lim = 0.8 + 0.6 * Math.abs(s); if (u > lim) this.dir = 1; else if (u < -lim) this.dir = -1 } // broadside is neither forwards nor switch
    const D = this.dir, side = Math.abs(s) > 0.25 + 0.12 * Math.abs(u), gr = -G * r[1], turning = Math.abs(I.edge) > 0.04
    let phi, loosen, steer, wd
    // still catching a rough landing: the board washes out for a moment, then hunts from edge to edge until it settles
    if (this.skid > 0) this.skid -= DT; if (this.handT > 0) this.handT -= DT; const wash0 = this.skid > 0 ? this.skidK * smooth(0, 0.16, this.skid) : 0, brake = Math.max(I.brake, wash0)
    if (this.wob > 0) { this.wob = Math.max(0, this.wob - DT * (0.55 + 0.5 * Math.abs(I.bx) + 0.35 * (I.crouch > 0.5 ? 1 : 0))); this.wobPh += DT }
    const vmax = lerp(0.3, MAX_EDGE, smooth(1.2, 7.5, sp)), fall = Math.atan2(n[0], n[2])
    // on level ground "downhill" is only the lean of the last bump, so there the board keeps its own heading instead
    const hill = smooth(0.018, 0.055, Math.hypot(n[0], n[2])), back = D < 0 ? Math.PI : 0, stay = sp > 1.5 ? Math.atan2(v[0], v[2]) : this.yaw + back
    if (brake > 0.05) {
      if (!this.brSide) this.brSide = turning ? Math.sign(I.edge) : Math.sign(this.phi * D) || (this.goofy ? 1 : -1)
      if (Math.abs(I.edge) > 0.3) this.brSide = Math.sign(I.edge)
      const vy = sp > 0.7 ? Math.atan2(v[0], v[2]) : fall, off = wrapPi(vy - this.brSide * 1.42 * brake + back - this.yaw) * Math.max(hill, smooth(0.5, 1.8, sp)); wd = clamp(-off * 5.5, -5, 5) // yaw grows to the left, w to the right
      phi = -Math.sign(Math.abs(s) > 0.2 ? s : gr || 1) * lerp(0.2, 0.62, brake); loosen = brake * smooth(0.6, 2.2, sp); steer = 1
    } else {
      this.brSide = 0; phi = D * clamp(I.edge * MAX_EDGE * (1 - 0.3 * I.point), -vmax, vmax)
      if (!turning) phi = side || (sp < 0.6 && I.point < 0.1) ? -Math.sign(Math.abs(s) > 0.1 ? s : gr) * clamp(0.13 + Math.abs(s) * 0.06, 0, 0.36) : 0 // a rider never sits on a flat base while sliding sideways
      const go = I.point * smooth(3, 1.2, sp) * hill; phi *= 1 - go // flatten the base to get moving
      const vy = I.point > (sp > 1.5 ? 0.5 : 0.1) ? stay + wrapPi(fall - stay) * hill : stay, off = wrapPi(vy + back - this.yaw)
      wd = I.edge * lerp(2.3, 0.5, smooth(2, 10, sp)) + I.bx * lerp(1.9, 1.1, smooth(3, 14, sp)) - clamp(off * 3.2, -2.6, 2.6) * (turning && go < 0.3 ? 0.15 : 1) * Math.max(smooth(0.5, 3, sp), I.point); steer = 1
      loosen = clamp(Math.abs(I.bx) - 0.35) * 0.55 * (1 - snow.powder * 0.5)
    }
    if (this.wob > 0.02) { const k = this.wob * smooth(2.5, 7, sp), a = this.wobPh; phi += k * 0.24 * Math.sin(a * 17.5 + 0.6); wd += k * 2.6 * Math.sin(a * 14.2) }
    // rolling onto the downhill edge mid-slide is how edges get caught; riders wait for the skid to finish first
    if (phi * s > 0 && this.assist > 0) phi = lerp(phi, -Math.sign(s) * 0.14, Math.min(1, this.assist * 1.4 * smooth(0.9, 2.6, Math.abs(s))))
    this.phi += clamp((phi - this.phi) * 10, -7.5, 7.5) * DT
    const e = edgeForces(this.ef, u, s, this.w, this.phi, F, snow, { fore: clamp(I.by, -1, 1) * D, loosen, wear: Math.min(1, Math.max(this.wear.left, this.wear.right)), gn, mass: MASS, dt: DT })
    // broadside in deep snow the board shovels, and that stops you fast
    if (snow.powder > 0.02) e.F -= Math.sign(s) * Math.min(0.85 * F, 20 * snow.powder * (this.sink + 0.05) * s * s)
    const lim = 78 * steer * clamp(this.load, 0.15, 1.6), tq = clamp((wd - this.w) * BOARD.inertia * 9, -lim, lim)
    this.w += ((e.T + tq) / BOARD.inertia) * DT; this.w *= 1 - 0.5 * DT; this.yaw = wrapPi(this.yaw - this.w * DT)

    // along the board: glide, ploughing through depth, air
    const plough = this.sink * (0.6 + 0.032 * sp * sp) * (1 + 1.4 * dive) * MASS * clamp(this.load, 0, 1.6), fr = F * snow.glide * (1 + 0.35 * e.E + 0.25 * this.wear.base) + plough
    const uf = Math.min(fr, (Math.abs(u) * MASS) / DT), area = lerp(0.62, 0.4, Math.max(I.point, smooth(0.2, 1, this.charge) * 0.7)), vx = v[0] - env.wind[0], vy = v[1], vz = v[2] - env.wind[2], va = Math.hypot(vx, vy, vz), da = 0.5 * 1.05 * area * va
    const Fx = -Math.sign(u) * uf, m = DT / MASS
    v[0] += (f[0] * Fx + r[0] * e.F + n[0] * F - da * vx) * m; v[1] += (f[1] * Fx + r[1] * e.F + n[1] * F - da * vy) * m - G * DT; v[2] += (f[2] * Fx + r[2] * e.F + n[2] * F - da * vz) * m
    if (sp < 0.35 && Math.abs(I.edge) + I.point + Math.abs(I.bx) < 0.05 && F > 0) { const k = 1 - 9 * DT, un = dot(v, n); addS(v, n, -un); v[0] *= k; v[1] *= k; v[2] *= k; addS(v, n, un) }
    // braking at walking pace on the level: scrub it off on the spot instead of drifting round
    if (brake > 0.3 && hill < 1 && sp < 4 && sp > 0.02 && F > 0) { const k = Math.min(1, (3.4 * brake * (1 - hill) * smooth(4, 2.6, sp) * DT) / sp), un = dot(v, n); addS(v, n, -un); v[0] -= v[0] * k; v[1] -= v[1] * k; v[2] -= v[2] * k; addS(v, n, un) }
    if (this.tow) this.pull(I)
    // out of the back binding and walking: gets you off a flat, or back up to the lip for another go
    if (I.hike > 0.5 && sp < 4 && n[1] > 0.76) { const a = wrapPi(I.hikeYaw - this.yaw); this.yaw = wrapPi(this.yaw + a * 5 * DT); this.w = 0; this.phi *= 1 - 8 * DT; this.dir = 1; const go = 2.1 * (1 - 0.35 * snow.powder) * n[1], hx = Math.sin(I.hikeYaw), hz = Math.cos(I.hikeYaw), d = hx * n[0] + hz * n[2], un = dot(v, n), k = 1 - Math.exp(-7 * DT); for (let i = 0; i < 3; i++) { const want = ([hx, 0, hz][i] - n[i] * d) * go; v[i] += (want - (v[i] - n[i] * un)) * k } addS(v, UP, G * DT); addS(v, n, -G * n[1] * DT); this.walkT = (this.walkT ?? 0) + DT } else this.walkT = 0
    // one foot out: skate across the flats
    if (I.point > 0.5 && brake < 0.3 && sp < 4.2 && n[1] > 0.982 && F > 0) { this.skate = (this.skate ?? 0) + DT; const a = Math.max(0, Math.sin(this.skate * 6)) * (4.8 + 3.5 * snow.powder) * D * DT; addS(v, f, a) } else this.skate = this.walkT
    if (this.assist > 0 && sp > 3 && this.tick % 4 === 0) this.railAim(4 * DT)
    c[0] += v[0] * DT; c[1] += v[1] * DT; c[2] += v[2] * DT; copy(this.p, c); addS(this.p, n, -this.L)

    // lean follows the force that holds the turn; anything unsupported eats into balance
    const lb = Math.atan2(e.F, Math.max(F, MASS * 2.5)); this.lean = damp(this.lean, clamp(lb, -1.15, 1.15), 9, DT); this.fore = damp(this.fore, clamp((-Fx / MASS) * 0.03 * D + I.by * 0.2, -0.5, 0.5), 6, DT)
    this.slipAmt = damp(this.slipAmt, e.slip, 18, DT); this.wind = damp(this.wind, I.bx, 2.6, DT); this.gload = damp(this.gload, this.load, 8, DT); const B = this.bal, vs = smooth(3, 10, sp)
    const wash = Math.max(0, Math.abs(this.phi) - Math.abs(this.lean) - 0.62) * smooth(1.2, 3, e.slip) * vs, As = 1 - 0.55 * this.assist
    B[0] += (Math.sign(this.phi) * D * wash * 3.4 - Math.sign(s * D || 1) * 0) * As * DT; if (e.caught > 1.8 && sp > 4) { B[0] += Math.sign(s * D) * (e.caught - 1.8) * 1.5 * As * DT * (1 - 0.7 * snow.powder) }
    B[1] += (dive * 0.9 + Math.max(0, (fr / MASS - 7) * 0.12)) * As * DT + snow.rock * smooth(3, 9, sp) * 0.7 * DT
    const dn = this.pn ? Math.hypot(n[0] - this.pn[0], n[2] - this.pn[2]) : 0; (this.pn ??= [0, 0, 0]); copy(this.pn, n); if (dn > 0.004) { const k = Math.min(dn, 0.05) * smooth(6, 20, sp) * (1 - 0.6 * snow.powder) * clamp(1.35 - this.L) * As; B[0] += (this.rand() - 0.5) * k * 2.4; B[1] += (this.rand() - 0.45) * k * 2 }
    this.steady(I)
    // base and edges wear on rock and tarmac, hardly at all on snow
    const g = snow.rock * sp * this.load * DT; if (g > 0) { this.wear.base = Math.min(1, this.wear.base + g * 0.0016); this.wear[this.phi > 0 ? 'right' : 'left'] = Math.min(1, this.wear[this.phi > 0 ? 'right' : 'left'] + g * 0.0022 * e.E); if (this.rand() < g * 2) this.emit('scrape', { k: clamp(sp / 14), a: (this.rand() - 0.5) * 1.1, b: this.phi === 0 ? this.rand() * 2 - 1 : Math.sign(this.phi) * (0.4 + 0.6 * this.rand()) }) }
    if (this.combo && this.modeT > 1.2) { this.emit('combo', this.combo); this.combo = null }
    if (this.modeT > 0.05) this.catchRail()
    if (Math.hypot(B[0], B[1]) > 1) this.fall(Math.abs(B[0]) > Math.abs(B[1]) ? (e.caught > 1.8 ? 'Caught an edge' : 'Lost the edge') : 'Over the nose')
  }
  steady(I) {
    const B = this.bal, k = 1 - 1.5 * DT
    // off balance after a bad landing the body swings past upright and back, a little less each time. Steering against it settles it sooner
    if (this.wob > 0.02) { const V = this.bv; for (let i = 0; i < 2; i++) { const u = i ? I.by : I.bx, against = B[i] * u < 0 || V[i] * u < 0 ? Math.abs(u) : 0; V[i] += (-(7 - i * 1.2) * (7 - i * 1.2) * B[i] - (1.7 + 5 * against) * V[i]) * DT; B[i] += V[i] * DT } } else { this.bv[0] = this.bv[1] = 0; B[0] *= k; B[1] *= k }
    if (B[0] * I.bx < 0) B[0] += clamp(I.bx * 2.6 * DT, -Math.abs(B[0]), Math.abs(B[0])); if (B[1] * I.by < 0) B[1] += clamp(I.by * 2.6 * DT, -Math.abs(B[1]), Math.abs(B[1]))
  }
  pull(I) {
    const w = this.tow, dx = w.x - this.c[0], dz = w.z - this.c[2], d = Math.hypot(dx, dz), al = (this.v[0] * dx + this.v[2] * dz) / (d || 1)
    if (d < 1.5 || this.modeT > 25 || I.brake > 0.5) { this.tow = null; this.emit('towoff'); return } if (al < w.speed) { const a = Math.min(5.5, (w.speed - al) * 4) * DT; this.v[0] += (dx / d) * a; this.v[2] += (dz / d) * a }
    // a taut rope also draws you back onto its line
    if (w.from) { const lx = w.x - w.from[0], lz = w.z - w.from[1], l = Math.hypot(lx, lz), sx = -lz / l, sz = lx / l, o = (this.c[0] - w.from[0]) * sx + (this.c[2] - w.from[1]) * sz, a = clamp(-o * 9 - (this.v[0] * sx + this.v[2] * sz) * 5, -4.5, 4.5) * DT; this.v[0] += sx * a; this.v[2] += sz * a }
  }

  // ------------------------------------------------------------------ in the air
  takeoff(I, popped) {
    const { v, n, f, r } = this, sp = len(v); fromBasis(n, f, this.q); this.setMode('air'); this.popT = -1; this.charge = 0
    const D = this.dir, thr = popped ? 1 : 0.35, spinIn = I.bx * 4.3 + clamp(I.bx - this.wind, -1.6, 1.6) * 2.5, fl = Math.abs(I.by) > 0.62 && popped && I.crouch < 0.5 ? Math.sign(I.by) * (Math.abs(I.by) - 0.62) * 13.5 : 0
    this.spinR = -(spinIn * thr + this.w * 0.55 * (1 - 0.7 * this.assist)); this.flipR = fl; this.rollR = 0
    // flips turn about a line fixed across the direction of travel, so adding spin makes a cork by itself
    const h = Math.hypot(v[0], v[2]) || 1, tx = sp > 2 ? v[0] / h : f[0] * D, tz = sp > 2 ? v[2] / h : f[2] * D; this.axis = [tz, 0, -tx]
    this.air = { t: 0, spin: 0, flip: 0, grab: null, grabT: 0, grabs: {}, x: this.p[0], y: this.p[1], z: this.p[2], vy: v[1], top: this.p[1], dir: D, popped, sp, tl: 9, nl: [0, 1, 0], look: 0, tweak: 0, held: { edge: Math.abs(I.edge) > 0.2, point: I.point > 0.2, brake: I.brake > 0.2 } }; this.La = this.L; this.Lv = 0; this.wob = 0; this.skid = 0; this.handT = 0; this.air.from = this.world.launch?.(this.p[0], this.p[2]) ?? null; this.phi *= 0.4; this.sink = 0; this.emit('takeoff', { popped, speed: sp, k: popped ? this.popPow : 0 }); void r
    copy(this.p, this.c); addS(this.p, rot(this.q, UP), -this.La)
  }
  fly(I) {
    const { c, v, q, air: A } = this, T = this.world.terrain, W = this.world.env.wind; A.t += DT
    const g = I.grabF > 0.5 || I.grabB > 0.5, area = 0.5 * 1.05 * 0.46, vx = v[0] - W[0], vz = v[2] - W[2], va = Math.hypot(vx, v[1], vz), k = (area * va * DT) / MASS; v[0] -= vx * k; v[1] -= v[1] * k + G * DT; v[2] -= vz * k; addS(c, v, DT)
    const up = rot(q, UP), fw = rot(q, [0, 0, 1]), lf = rot(q, [1, 0, 0])
    if ((A.look -= DT) <= 0) { A.look = 0.05; this.predict(A) }
    // rotation: tuck to speed up, open up to slow down
    const rate = g ? 1.22 : I.crouch > 0.5 ? 0.82 : 1, soon = smooth(0.55, 0.12, A.tl), up2 = dot(up, A.nl), As = this.assist
    this.spinR -= I.bx * 3.4 * DT; const flipping = Math.abs(this.flipR) > 1.2; if (flipping || Math.abs(I.by) > 0.75) this.flipR += I.by * (flipping ? 2.6 : 5) * DT * (1 - soon)
    this.flipR *= 1 - 0.05 * DT; this.spinR *= 1 - 0.08 * DT
    const af = this.flipR * rate * DT, as = this.spinR * rate * DT; spin(q, this.axis, af); spin(q, up, as); A.flip += af; A.spin += as
    if (I.crouch > 0.5) A.bent = A.t
    // small trims: pitch with point/brake, roll with the edge keys. A key still held from the run-up means nothing until it is let go
    const H = A.held; for (const k in H) if (Math.abs(I[k]) < 0.15) H[k] = false; const pn = H.point ? 0 : I.point, bk = H.brake ? 0 : I.brake, eg = H.edge ? 0 : I.edge, pt = (pn - bk) * 1.7 * DT * A.dir, rl = eg * 1.5 * DT; if (!flipping) { spin(q, lf, pt); spin(q, fw, rl * A.dir) } A.flip += flipping ? 0 : 0
    // spotting the landing: bring the board level with the slope it is about to meet
    const lv = As * (flipping ? (up2 > 0.35 ? soon * 4.5 : 0) : (Math.abs(eg) + pn + bk > 0.1 ? 0.6 : 2.1) + soon * 4); if (lv > 0 && up2 > -0.2) { const ax = cross(up, A.nl), l = len(ax); if (l > 1e-4) { const an = Math.atan2(l, up2); ax[0] /= l; ax[1] /= l; ax[2] /= l; spin(q, ax, Math.min(an, an * lv * DT)) } if (flipping && soon > 0.3) this.flipR *= 1 - 6 * As * soon * DT }
    if (soon > 0 && Math.hypot(v[0], v[2]) > 2) { const fy = Math.atan2(fw[0], fw[2]), vy = Math.atan2(v[0], v[2]); let o = wrapPi(vy - fy); if (Math.abs(o) > Math.PI / 2) o = wrapPi(o + Math.PI); if (Math.abs(o) < 0.85) { spin(q, up, o * As * soon * 5 * DT); this.spinR *= 1 - 7 * As * soon * DT } }
    // grabs: which hand, and where the mouse points along the board
    if (g && A.t > 0.08) { const back = I.grabB > 0.5, both = back && I.grabF > 0.5, name = both ? 'Double' : back ? (I.by > 0.35 ? 'Crail' : I.by < -0.35 ? 'Tail' : I.bx * A.dir > 0.35 ? 'Stalefish' : 'Indy') : I.by > 0.35 ? 'Nose' : I.by < -0.35 ? 'Japan' : I.bx * A.dir < -0.35 ? 'Method' : I.bx * A.dir > 0.35 ? 'Melon' : 'Mute'; const hand = both ? 3 : back ? 2 : 1; if (!A.grab || hand !== A.hand) { A.grab = name; A.hand = hand; A.grabT = 0; A.tweak *= 0.4; this.emit('grab', { name }) } A.grabT += DT; A.tweak = damp(A.tweak, 1 - smooth(0.42, 0.16, A.tl), 4 + 8 * soon, DT); A.grabs[A.grab] = (A.grabs[A.grab] ?? 0) + DT } else { A.grab = null; A.tweak = damp(A.tweak, 0, 7, DT) }
    // legs follow with some weight of their own, so tucking up and reaching for the ground both ease in and out
    const Lg = g ? lerp(0.56, 0.78, smooth(0.3, 0.08, A.tl)) : I.crouch > 0.5 ? 1.03 : lerp(lerp(0.88, 0.74, smooth(0.05, 0.4, A.t)), 0.93, smooth(0.6, 0.15, A.tl)); this.Lv += ((Lg - this.La) * 121 - 22 * this.Lv) * DT; this.La += this.Lv * DT; this.L = this.La
    // shoulders lead the spin, then unwind to meet the landing
    this.wind = damp(this.wind, clamp(-this.spinR * 0.17, -0.85, 0.85) * (1 - 1.5 * soon), 5, DT); rot(q, UP, up); copy(this.p, c); addS(this.p, up, -this.La); A.top = Math.max(A.top, this.p[1])
    this.lean = damp(this.lean, 0, 3, DT); this.gload = damp(this.gload, 0, 8, DT); this.load = 0; this.bal[0] *= 1 - 0.8 * DT; this.bal[1] *= 1 - 0.8 * DT; this.slipAmt = 0
    if (As > 0 && ((this.tick = (this.tick ?? 0) + 1) % 4 === 0)) this.railAim(4 * DT)
    if (this.catchRail()) return
    const h = T.height(this.p[0], this.p[2]); if (A.t < 0.12 && dot(v, this.n) > 0) return // still leaving the snow
    if (this.p[1] <= h || c[1] < T.height(c[0], c[2]) + 0.4) this.land(I, h)
  }
  predict(A) { const T = this.world.terrain, { p, v } = this; for (let t = 0.04; t < 4; t += t < 0.4 ? 0.04 : 0.12) { const x = p[0] + v[0] * t, z = p[2] + v[2] * t, y = p[1] + v[1] * t - 4.905 * t * t; if (y < T.height(x, z)) { A.tl = t; T.normal(x, z, A.nl, 0.6); return } } A.tl = 4 }
  land(I, h) {
    const T = this.world.terrain, { v, n, q, air: A } = this, up = rot(q, UP), fw = rot(q, [0, 0, 1]); T.normal(this.p[0], this.p[2], n, 0.42); surface(T, this.p[0], this.p[2], h, this.world.env, this.world.tracks.packed(this.p[0], this.p[2], this.world.time), this.snow)
    const hit = Math.max(0, -dot(v, n)), tilt = Math.acos(clamp(dot(up, n), -1, 1)), d = dot(fw, n); addS(fw, n, -d); norm(fw); this.yaw = Math.atan2(fw[0], fw[2]); this.basis()
    const vt = [...v]; addS(vt, n, dot(v, n) * -1); const sp = len(vt), along = dot(vt, this.f), miss = sp > 1.5 ? Math.acos(clamp(Math.abs(along) / sp)) : 0; this.dir = sp > 1.5 ? Math.sign(along) || 1 : A.dir
    const soft = this.snow.powder * clamp(this.snow.depth), ready = A.t - (A.bent ?? -9) < 0.2 ? 1 : 0.55, limit = lerp(8.2, 11.5, ready) + soft * 6 + this.assist * 1.6, head = this.c[1] < T.height(this.c[0], this.c[2]) + 0.42
    const air = { time: A.t, height: A.top - Math.max(A.y, this.p[1]), drop: A.y - this.p[1], dist: Math.hypot(this.p[0] - A.x, this.p[2] - A.z), spin: A.spin / deg, flip: A.flip / deg, grabs: A.grabs, dir: A.dir, landDir: this.dir, hit, tilt, miss, popped: A.popped, inverted: Math.abs(A.flip) > 2.6, from: A.from, cliff: A.from ? 0 : this.world.cliff?.(A.x, A.z, this.p[0], this.p[2]) ?? 0 }
    // legs and knees set the leftover error; big mistakes are not survivable
    const bad = Math.max(0, tilt / (62 * deg)) ** 2 * 0.95 + Math.max(0, (miss - 0.3) / 0.95) ** 1.5 * smooth(3, 9, sp) * smooth(0.2, 0.65, A.t) * (1 - 0.45 * soft) + Math.max(0, hit / limit) ** 4 * 0.8 + (head ? 1.2 : 0)
    copy(this.c, this.p); this.L = clamp(this.La, 0.4, 1.02); this.c[1] = h + this.L / Math.max(0.3, n[1]) * 1; this.c[0] = this.p[0]; this.c[2] = this.p[2]; this.sink = 0; this.air = null; this.setMode('ground'); this.phi = 0; this.w = -this.spinR * 0.3; this.wind = I.bx; this.load = 1; this.Lt = lerp(0.8, 0.62, ready)
    const clean = clamp(1 - bad * 1.7) * (0.8 + 0.2 * ready), stomp = clean > 0.8 && air.time > 0.45; const rough = smooth(0.08, 0.5, bad) * smooth(0.24, 0.6, A.t)
    // which way it went wrong decides which way the rider is thrown
    const side = Math.abs(miss) > 0.12 ? Math.sign(dot(vt, this.r)) || 1 : this.rand() < 0.5 ? -1 : 1, nose = dot(up, this.f) * this.dir > 0 ? 1 : -1
    if (rough > 0.05) {
      const k = 1 - 0.31 * rough * (1 - 0.35 * soft); v[0] *= k; v[1] *= k; v[2] *= k; air.lost = sp * (1 - k); this.wob = clamp(rough * 1.15); this.wobPh = 0; this.skid = 0.16 + 0.34 * rough; this.skidK = 0.12 + 0.36 * rough; this.brSide = side * this.dir; if (rough > 0.5) this.handT = 0.2 + 0.3 * rough
      this.bal[0] = clamp(this.bal[0] + side * (0.22 + 0.5 * rough) * (1.14 - 0.2 * this.assist), -0.93, 0.93); this.bal[1] = clamp(this.bal[1] + nose * (0.12 + 0.42 * rough), -0.93, 0.93); this.bv[0] = this.bv[1] = 0
    } air.rough = rough
    this.emit('land', { air, clean, stomp, rough, k: hit, soft, kind: this.snow.kind }); if (air.time > 0.28) this.scoreAir(air, clean); if (bad > 1 - 0.12 * (1 - this.assist)) this.fall(head || tilt > 1.1 ? 'Landed on your back' : miss > 0.9 ? 'Landed sideways' : 'Landed too hard')
  }
  scoreAir(air, clean) { const t = this.world.score(air, clean, this); if (!t) return; const c = (this.combo ??= { parts: [], score: 0, clean: 1 }); c.parts.push(t.name); c.score += t.score; c.clean = Math.min(c.clean, clean); this.emit('trick', t) }

  // ------------------------------------------------------------------ on metal
  // lining up on a rail: drift gently onto its line when already nearly there
  railAim(dt) {
    const { p, v } = this, L = this.world.rails.list, B = this.world.rails.box, h = Math.hypot(v[0], v[2]); if (h < 2) return
    for (let q = 0; q < L.length; q++) {
      const b = B[q]; if (p[0] < b[0] - 9 || p[0] > b[2] + 9 || p[2] < b[1] - 9 || p[2] > b[3] + 9) continue; const r = L[q], a = r.pts[0], e = r.pts[r.pts.length - 1], l = Math.hypot(e[0] - a[0], e[2] - a[2]), tx = (e[0] - a[0]) / l, tz = (e[2] - a[2]) / l, dx = p[0] - a[0], dz = p[2] - a[2], al = dx * tx + dz * tz, off = -dx * tz + dz * tx, go = v[0] * tx + v[2] * tz, vo = -v[0] * tz + v[2] * tx
      if (Math.abs(off) > 0.95 || Math.abs(go) < h * 0.9) continue; const ahead = go > 0 ? -al : al - l; if (ahead > 8 || ahead < -l) continue
      const t = Math.max(0.12, ahead / Math.abs(go)), dv = clamp(-off / t - vo, -9 * dt, 9 * dt) * this.assist; v[0] += -tz * dv; v[2] += tx * dv; return
    }
  }
  catchRail() {
    const { p, v } = this; if (this.railCd > this.t) return false
    const hit = this.world.rails.near(p[0], p[1], p[2], v); if (!hit) return false
    const { rail, s, tan } = hit, sp = dot(v, tan); if (Math.abs(sp) < 1.2) return false
    const fw = this.mode === 'air' ? rot(this.q, [0, 0, 1]) : this.f, side = Math.abs(wrapPi(Math.atan2(fw[0], fw[2]) - Math.atan2(tan[0], tan[2]))), up = this.mode === 'air' ? rot(this.q, UP) : this.n
    if (up[1] < 0.55) return false
    const vy = v[1] - tan[1] * sp; this.rail = { rail, s, sp, off: hit.off, t: 0, rot: wrapPi(this.yaw = Math.atan2(fw[0], fw[2])), switches: 0, slide: 0, spinIn: this.air ? this.air.spin / deg : 0, press: 0 }
    if (this.air && this.air.t > 0.3) this.scoreAir({ time: this.air.t, height: this.air.top - this.air.y, drop: 0, dist: 0, spin: this.air.spin / deg, flip: this.air.flip / deg, grabs: this.air.grabs, dir: this.air.dir, landDir: 1, toRail: true }, 0.9)
    this.air = null; this.setMode('rail'); this.w = -this.spinR * 0.25; this.bal[0] = clamp(hit.off * 1.6 + (this.rand() - 0.5) * 0.16, -0.7, 0.7); this.bal[1] = 0; this.sink = 0; this.phi = 0; this.emit('rail', { kind: rail.kind, k: clamp(-vy / 3, 0.2, 1.3), side }); return true
  }
  grind(I) {
    const R = this.rail, { rail } = R, rails = this.world.rails; R.t += DT; R.s += R.sp * DT; const L = rail.len[rail.len.length - 1], P = rails.at(rail, clamp(R.s, 0, L)), tan = P.tan
    const wear = this.wear, mu = (rail.kind === 'box' ? 0.045 : rail.kind === 'ledge' ? 0.12 : 0.06) + wear.base * 0.03; R.sp += (-tan[1] * G - Math.sign(R.sp) * mu * G) * DT; if (Math.abs(R.sp) < 0.5) return this.offRail(I, false)
    // the board swivels freely; the body keeps it over the line
    const ty = Math.atan2(tan[0] * Math.sign(R.sp), tan[2] * Math.sign(R.sp)); this.w = damp(this.w, I.edge * 3.6, 9, DT); this.yaw = wrapPi(this.yaw - this.w * DT); const off = Math.abs(Math.sin(this.yaw - ty)); R.slide += off * DT; R.press = damp(R.press, (I.grabF > 0.5 ? 1 : 0) - (I.grabB > 0.5 ? 1 : 0), 6, DT)
    if (Math.abs(I.edge) < 0.05) { const near = Math.round(wrapPi(this.yaw - ty) / (Math.PI / 2)) * (Math.PI / 2); this.yaw += clamp(wrapPi(ty + near - this.yaw) * 4, -2, 2) * DT * (0.4 + 0.6 * this.assist) }
    const B = this.bal, tip = rail.kind === 'round' ? 1 : rail.kind === 'flat' ? 0.8 : 0.35, un = (3.4 - 2 * this.assist) * tip * (0.6 + 0.6 * off + 0.5 * Math.abs(R.press)) * lerp(1.5, 0.8, smooth(2, 8, Math.abs(R.sp))); B[0] += (B[0] * un + (this.rand() - 0.5) * 9 * tip) * DT + I.bx * (2.6 + 0.8 * this.assist) * DT; B[1] = R.press * 0.4
    R.off = damp(R.off, 0, 8, DT); const nx = -tan[2], nz = tan[0]; set(this.p, P.p[0] + nx * R.off, P.p[1], P.p[2] + nz * R.off); set(this.v, tan[0] * R.sp, tan[1] * R.sp, tan[2] * R.sp); set(this.n, 0, 1, 0); addS(this.n, tan, -tan[1]); norm(this.n); this.basis()
    if (I.crouch > 0.5) this.charge = Math.min(1.6, this.charge + DT * 2.9); const pop = I.crouch < 0.5 && this.charge > 0.1; this.Lt = I.crouch > 0.5 ? CROUCH : 0.8; this.L = damp(this.L, this.Lt, 10, DT); copy(this.c, this.p); addS(this.c, this.n, this.L); this.lean = damp(this.lean, B[0] * 0.35 * this.dir, 10, DT); this.load = 1; this.gload = 1; this.dir = Math.cos(this.yaw - ty) >= 0 ? 1 : -1; fromBasis(this.n, this.f, this.q)
    wear.base = Math.min(1, wear.base + Math.abs(R.sp) * DT * 0.0007); if (this.rand() < Math.abs(R.sp) * DT * 1.6) this.emit('scrape', { rail: 1, k: 0.6, a: off < 0.4 ? (this.rand() - 0.5) * 1.3 : (this.rand() - 0.5) * 0.16, b: off < 0.4 ? (this.rand() - 0.5) * 0.3 : this.rand() * 2 - 1, across: off })
    if (Math.abs(B[0]) > 1) return this.offRail(I, false, true); if (pop) return this.offRail(I, true); if (R.s < 0 || R.s > L) return this.offRail(I, false)
  }
  offRail(I, popped, slipped) {
    const R = this.rail, off = R.slide / Math.max(0.01, R.t); this.railCd = this.t + 0.35; if (R.t > 0.18) { const t = this.world.scoreRail(R, off, this); if (t) { const c = (this.combo ??= { parts: [], score: 0, clean: 1 }); c.parts.push(t.name); c.score += t.score; this.emit('trick', t) } }
    this.rail = null; const pw = popped ? smooth(0, 0.9, Math.min(1, this.charge)) * 3 : 0; this.popPow = pw / 3; this.v[1] += pw + (slipped ? 0.3 : 0); if (slipped) { const s = Math.sign(this.bal[0]) * 1.4; this.v[0] += this.r[0] * s * this.dir; this.v[2] += this.r[2] * s * this.dir } this.L = Math.max(this.L, 0.8); copy(this.c, this.p); addS(this.c, this.n, this.L); this.takeoff(I, popped); this.emit('unrail', { popped, slipped }); if (slipped) { this.rollR = 0; this.bal[0] = clamp(this.bal[0], -0.6, 0.6) }
  }

  // ------------------------------------------------------------------ crashing
  fall(why = 'Bail') { if (this.mode === 'crash') return; if (this.mode === 'ground') fromBasis(this.n, this.f, this.q); this.why = why; this.setMode('crash'); this.stats.crashes++; this.combo = null; this.air = null; this.rail = null; this.tow = null; this.popT = -1; this.charge = 0; this.v[1] += 0.8; this.emit('crash', { why, k: this.speed }) }
  tumble(I) {
    const T = this.world.terrain, { c, v, n } = this; v[1] -= G * DT; const va = len(v), k = (0.5 * 1.05 * 0.7 * va * DT) / MASS; v[0] -= v[0] * k; v[1] -= v[1] * k; v[2] -= v[2] * k; addS(c, v, DT); const h = T.height(c[0], c[2]), gap = c[1] - h - 0.22
    if (gap < 0) { T.normal(c[0], c[2], n, 0.5); c[1] -= gap; const vn = dot(v, n); if (vn < 0) { if (vn < -2.5) this.emit('thud', { k: -vn }); addS(v, n, -vn * 1.12) } if ((this.tick = (this.tick ?? 0) + 1) % 8 === 0) surface(T, c[0], c[2], h, this.world.env, 0, this.snow); const s = len(v), mu = this.snow.ice > 0.5 ? 0.12 : 0.42 + this.snow.powder * 0.5, d = Math.min(s, mu * G * n[1] * DT); if (s > 1e-3) addS(v, v, -d / s); this.contact = 1 } else this.contact = 0
    copy(this.p, c); this.p[1] -= 0.22; this.gload = 1; this.bal[0] *= 0.99; this.bal[1] *= 0.99; const still = len(v) < 1.3
    if ((still && this.modeT > 1.3) || this.modeT > 6 || (I.crouch > 0.5 && this.modeT > 0.9 && len(v) < 5)) { this.setMode('getup'); this.bal = [0, 0]; T.normal(c[0], c[2], n, 0.45); this.yaw = Math.atan2(n[0], n[2]) + (this.goofy ? -1 : 1) * Math.PI / 2; this.basis(); set(v, 0, 0, 0); this.w = 0; this.phi = 0; this.dir = 1; this.emit('getup') }
  }
  getup() { const t = smooth(0, 0.9, this.modeT); const h = this.world.terrain.height(this.c[0], this.c[2]); this.L = lerp(0.3, STAND, t); this.Lt = STAND; set(this.p, this.c[0], h, this.c[2]); this.c[1] = h + this.L / Math.max(0.4, this.n[1]); this.sink = 0; fromBasis(this.n, this.f, this.q); if (this.modeT > 0.9) { this.setMode('ground'); this.load = 1; set(this.v, 0, 0, 0) } }
  collide() {
    if (this.mode === 'rail') return; const hit = this.world.solid(this.p[0], this.p[1], this.p[2], 0.3, this); if (!hit) return
    const { nx, nz, push, kind } = hit, vn = this.v[0] * nx + this.v[2] * nz; this.c[0] += nx * push; this.c[2] += nz * push; this.p[0] += nx * push; this.p[2] += nz * push; if (vn >= 0) return
    const k = -vn; this.v[0] -= nx * vn * 1.25; this.v[2] -= nz * vn * 1.25; if (k > 0.8) this.emit('hit', { kind, k }); if (k > 4.2 && this.mode !== 'crash' && this.mode !== 'getup') { this.v[0] *= 0.6; this.v[2] *= 0.6; this.fall(kind === 'tree' ? 'Met a tree' : kind === 'rock' ? 'Hit a rock' : kind === 'fence' ? 'Hit a fence' : 'Hit a wall') } else if (this.mode === 'ground') this.bal[1] += k * 0.12
  }
}
