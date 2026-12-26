// One car, stepped 240 times a second. Springs, tyres, drivetrain, brakes and air push on a rigid body; nothing here is scripted.
// Car axes: x left, y up, z forward. The body turns about its centre of mass.
import { clamp, lerp, smooth } from './noise.js'
import { cross, rot, unrot } from './vec.js'
import { SURFACE } from '../world/track.js'
import { Damage } from './damage.js'

export const RATE = 240, STEP = 1 / RATE, G = 9.81
const SUB = 3, KT = 285e3, CT = 900, KP = 0.1, AP = 0.135 // tyre spring, its damping, and the slip where grip peaks
//                    asphalt kerb  grass dirt  gravel paved
const GRIP = [1, 0.93, 0.46, 0.55, 0.52, 0.93], ROLL = [0.012, 0.014, 0.07, 0.045, 0.24, 0.013], WETDROP = [1, 0.9, 0.72, 0.62, 0.9, 1], SOFT = [0, 0, 0.012, 0.007, 0.016, 0]
export const idleInput = () => ({ steer: 0, throttle: 0, brake: 0, hand: 0, up: false, down: false, lights: 0, horn: 0 })
// grip against slip: rises to a peak at 1, then fades to about three quarters when sliding
const shape = (s) => { const f = (2 * s) / (1 + s * s); return s < 1 ? f : 0.74 + 0.26 * f }

export class CarSim {
  constructor(spec, track, env = {}) {
    this.spec = spec; this.track = track; this.env = env; this.p = [0, 0, 0]; this.q = [0, 0, 0, 1]; this.v = [0, 0, 0]; this.w = [0, 0, 0]; this.o = [0, 0, 0]; this.L = [1, 0, 0]; this.U = [0, 1, 0]; this.F = [0, 0, 1]; this.f = [0, 0, 0]; this.t = [0, 0, 0]; this.tmp = [0, 0, 0]
    this.assist = { abs: true, tc: true, esc: false, auto: true }; this.s = 0; this.d = 0; this.time = 0; this.input = idleInput()
    this.com = [0, spec.cg, spec.cgz]; const m = spec.mass * G, half = [spec.frontShare * m * 0.5, (1 - spec.frontShare) * m * 0.5]
    this.wheels = spec.hubs.map((h, i) => { const front = i < 2, a = front ? 0 : 1; return { i, front, left: i % 2 === 0, side: i % 2 === 0 ? 1 : -1, r: [h[0], h[1] - this.com[1], h[2] - this.com[2]], rest: half[a], R: h[1] + half[a] / KT, y: 0, va: 0, w: 0, spin: 0, steer: 0, camber: 0, kx: 0, ay: 0, h: h[1], Fz: half[a], Fx: 0, Fy: 0, slip: 0, slipV: 0, mu: 1, temp: 62, core: 62, wear: 0, flat: 0, press: 1, disc: 90, abs: 1, drive: 0, stop: 0, c: { y: 0, nx: 0, ny: 1, nz: 0, s: 0, d: 0, surface: 0 }, depth: 0, wet: 0, wf: [0, 0, 1], wl: [1, 0, 0], cp: [0, 0, 0], vb: [0, 0, 0], acc: [0, 0, 0], sum: 0, Vx: 0, Vy: 0 } })
    this.engine = { w: (spec.engine.idle * Math.PI) / 30, boost: 0, cut: 0, throttle: 0, torque: 0, clutch: 0, load: 0, pop: 0 }; this.gear = 1; this.shiftT = 0; this.next = 0; this.up = false; this.blip = 0; this.since = 1; this.revT = 0; this.flex = 0; this.hand = 0; this.rack = 0; this.steerTorque = 0; this.g = [0, 0, 0]; this.tcCut = 0; this.escOn = 0; this.fuel = 1; this.dirt = 0; this.wet = 0; this.speed = 0; this.air = 0; this.draft = 0
    this.events = []; this.damage = new Damage(this)
  }
  get rpm() { return (this.engine.w * 30) / Math.PI }
  // put the car down on the road, still
  place(s, d, yaw = 0, speed = 0) {
    const T = this.track, S = this.spec, P = (a, b) => T.point(s + a, d + b), A = S.hubs[0][2], B = S.hubs[2][2], f = P(A, 0), r = P(B, 0), l = P(0, 0.9), k = P(0, -0.9), fw = [f[0] - r[0], f[1] - r[1], f[2] - r[2]], lf = [l[0] - k[0], l[1] - k[1], l[2] - k[2]], up = cross(fw, lf), n = Math.hypot(...up); up.forEach((v, i) => { up[i] = v / n })
    const fl = Math.hypot(...fw); fw.forEach((v, i) => { fw[i] = v / fl }); if (yaw) { const c = Math.cos(yaw), q = Math.sin(yaw), sd = cross(up, fw); for (let i = 0; i < 3; i++) fw[i] = fw[i] * c + sd[i] * q }
    const L = cross(up, fw), m = [L[0], up[0], fw[0], L[1], up[1], fw[1], L[2], up[2], fw[2]], t = m[0] + m[4] + m[8], q = this.q
    if (t > 0) { const e = 0.5 / Math.sqrt(t + 1); q[3] = 0.25 / e; q[0] = (m[7] - m[5]) * e; q[1] = (m[2] - m[6]) * e; q[2] = (m[3] - m[1]) * e } else if (m[0] > m[4] && m[0] > m[8]) { const e = 2 * Math.sqrt(1 + m[0] - m[4] - m[8]); q[3] = (m[7] - m[5]) / e; q[0] = 0.25 * e; q[1] = (m[1] + m[3]) / e; q[2] = (m[2] + m[6]) / e } else if (m[4] > m[8]) { const e = 2 * Math.sqrt(1 + m[4] - m[0] - m[8]); q[3] = (m[2] - m[6]) / e; q[0] = (m[1] + m[3]) / e; q[1] = 0.25 * e; q[2] = (m[5] + m[7]) / e } else { const e = 2 * Math.sqrt(1 + m[8] - m[0] - m[4]); q[3] = (m[3] - m[1]) / e; q[0] = (m[2] + m[6]) / e; q[1] = (m[5] + m[7]) / e; q[2] = 0.25 * e }
    const mid = (a, b, z) => a + ((b - a) * (0 - z)) / (A - B), o = [mid(r[0], f[0], B), mid(r[1], f[1], B), mid(r[2], f[2], B)], c = rot(q, this.com); for (let i = 0; i < 3; i++) { this.p[i] = o[i] + c[i]; this.v[i] = fw[i] * speed; this.w[i] = 0 }
    for (const w of this.wheels) { w.y = 0; w.va = 0; w.kx = w.ay = 0; w.w = speed / w.R; w.c.s = s } this.s = T.wrap(s); this.d = d; this.gear = 1; if (speed > 3) { while (this.gear < S.gears.length && this.rpmAt(this.gear, speed) > S.engine.red * 0.8) this.gear++; this.engine.w = (this.rpmAt(this.gear, speed) * Math.PI) / 30 } else this.engine.w = (S.engine.idle * Math.PI) / 30
    this.speed = speed; this.vz = speed; this.vx = 0; this.shiftT = 0; this.flex = 0; this.stuck = 0; this.basis(); return this
  }
  rpmAt(g, v) { const S = this.spec; return ((v / this.wheels[2].R) * S.gears[g - 1] * S.final * 30) / Math.PI }
  basis() { rot(this.q, [1, 0, 0], this.L); rot(this.q, [0, 1, 0], this.U); rot(this.q, [0, 0, 1], this.F); const c = rot(this.q, this.com, this.tmp); for (let i = 0; i < 3; i++) this.o[i] = this.p[i] - c[i] }
  // full-throttle torque at an engine speed
  torqueAt(rpm) { const C = this.spec.engine.curve; if (rpm <= C[0][0]) return C[0][1] * clamp(rpm / C[0][0] + 0.2); for (let i = 1; i < C.length; i++) if (rpm < C[i][0]) return lerp(C[i - 1][1], C[i][1], (rpm - C[i - 1][0]) / (C[i][0] - C[i - 1][0])); return C[C.length - 1][1] * clamp(1 - (rpm - C[C.length - 1][0]) / 1500) }

  step(I) {
    const S = this.spec, D = this.damage, h = STEP, { p, q, v, w, L, U, F, f, t, wheels } = this, A = this.assist, E = this.engine; this.time += h; this.input = I
    const vz = v[0] * F[0] + v[1] * F[1] + v[2] * F[2], vx = v[0] * L[0] + v[1] * L[1] + v[2] * L[2], sp = Math.hypot(v[0], v[1], v[2]); this.speed = sp; this.vz = vz; this.vx = vx
    // ---- hands and feet
    let thr = clamp(I.throttle), brk = clamp(I.brake); const auto = A.auto
    if (auto) { // hold the brake at a standstill to back up; the pedals swap over
      if (this.gear === -1) { [thr, brk] = [brk, thr]; if (brk > 0.1 && vz > -0.6) { this.gear = 1; this.revT = 0 } } else if (brk > 0.25 && thr < 0.05 && Math.abs(vz) < 0.7) { this.revT += h; if (this.revT > 0.28) { this.gear = -1; this.shiftT = 0.1; this.next = -1; this.blip = 0 } } else this.revT = 0
    }
    if (D.engine >= 1) thr = 0
    const rack = clamp(I.steer, -1, 1) * S.lock, max = 3.2 * h; this.rack += clamp(rack - this.rack, -max, max); this.hand = this.rack * 13; const yaw = w[0] * U[0] + w[1] * U[1] + w[2] * U[2]
    // ---- stability control: only when the rear tyres really slide, brake the outer front wheel and ease the throttle
    let e0 = 0, e1 = 0; const e2 = 0, e3 = 0; this.escOn = 0
    if (A.esc && vz > 8) {
      const back = S.hubs[2][2] - S.cgz, rear = Math.atan2(vx + yaw * back, vz), lim = (1.1 * G) / vz, want = clamp((vz * Math.tan(this.rack)) / (S.base * (1 + (vz * vz) / 1600)), -lim, lim), er = yaw - want, loose = smooth(0.075, 0.13, Math.abs(rear))
      if (loose > 0 && er * rear < 0 && Math.abs(er) > 0.08) { const k = clamp((Math.abs(er) - 0.08) * 4200 + (Math.abs(rear) - 0.075) * 9000, 0, 2800) * loose; if (er > 0) e1 = k; else e0 = k; this.escOn = k > 250 ? 1 : 0; thr *= clamp(1 - (Math.abs(rear) - 0.09) * 9, 0.15, 1) }
    }
    // ---- wheels: where they are, what they stand on, which way they point
    let driven = 0; const k0 = Math.tan(this.rack) / S.base
    for (const o of wheels) {
      const r = o.r, y = r[1] + o.y, a = [L[0] * r[0] + U[0] * y + F[0] * r[2], L[1] * r[0] + U[1] * y + F[1] * r[2], L[2] * r[0] + U[2] * y + F[2] * r[2]], X = p[0] + a[0], Y = p[1] + a[1], Z = p[2] + a[2], c = o.c
      this.track.contact(X, Z, c.s, c); const env = this.env; o.depth = env.depth ? env.depth(c.s, c.d) : 0; o.wet = env.wetness ? env.wetness(c.s, c.d) : 0
      const n0 = c.nx, n1 = c.ny, n2 = c.nz, rough = SOFT[c.surface]; let hub = (Y - c.y) * n1; if (rough) hub += rough * (Math.sin(X * 3.1 + Z * 1.7) + Math.sin(Z * 4.3 - X * 2.3)) * 0.5
      const st = o.front ? Math.atan(k0 * S.base / (1 - k0 * r[0] * 0.6)) : 0; o.steer = st + (S.toe[o.front ? 0 : 1] * -o.side) + D.toe[o.i]; o.camber = S.camber[o.front ? 0 : 1] - o.y * 0.55 + D.camber[o.i]
      const cs = Math.cos(o.steer), sn = Math.sin(o.steer), wf = o.wf, wl = o.wl; wf[0] = F[0] * cs + L[0] * sn; wf[1] = F[1] * cs + L[1] * sn; wf[2] = F[2] * cs + L[2] * sn; const dn = wf[0] * n0 + wf[1] * n1 + wf[2] * n2; wf[0] -= n0 * dn; wf[1] -= n1 * dn; wf[2] -= n2 * dn; const il = 1 / Math.hypot(wf[0], wf[1], wf[2]); wf[0] *= il; wf[1] *= il; wf[2] *= il
      wl[0] = n1 * wf[2] - n2 * wf[1]; wl[1] = n2 * wf[0] - n0 * wf[2]; wl[2] = n0 * wf[1] - n1 * wf[0]; o.h = hub; const cp = o.cp; cp[0] = a[0] - n0 * hub; cp[1] = a[1] - n1 * hub; cp[2] = a[2] - n2 * hub
      const vb = o.vb; vb[0] = v[0] + w[1] * a[2] - w[2] * a[1]; vb[1] = v[1] + w[2] * a[0] - w[0] * a[2]; vb[2] = v[2] + w[0] * a[1] - w[1] * a[0]; const c0 = v[0] + w[1] * cp[2] - w[2] * cp[1], c1 = v[1] + w[2] * cp[0] - w[0] * cp[2], c2 = v[2] + w[0] * cp[1] - w[1] * cp[0]; o.Vx = c0 * wf[0] + c1 * wf[1] + c2 * wf[2]; o.Vy = c0 * wl[0] + c1 * wl[1] + c2 * wl[2]
      o.acc[0] = o.acc[1] = o.acc[2] = 0; this.grip(o); if (!o.front) driven = Math.max(driven, Math.abs(o.kx) / KP)
      // brakes: bias, fade when hot, anti-lock, handbrake on the back
      const bi = o.front ? S.brake[0] * S.bias * 2 : S.brake[1] * (1 - S.bias) * 2, fade = 1 - 0.55 * smooth(620, 950, o.disc) - (o.disc < 60 ? 0.12 : 0); const side = Math.min(0.96, Math.abs(o.ay) / AP), hold = o.mu * o.Fz * o.R * Math.sqrt(1 - side * side); o.hold = hold; let ask = brk * bi * fade * D.brakes[o.i]; o.abs = 1; const most = hold * clamp(1.05 - (-o.kx / KP - 0.95) * 0.8, 0.05, 1.05); if (A.abs && brk > 0 && sp > 2.5) { const lim = A.esc && !o.front ? most * 0.8 : most; if (ask > lim) { o.abs = lim / ask; ask = lim } } // with stability control the rear keeps some grip back for cornering
      o.stop = ask + (o.front ? 0 : I.hand * 3600) + Math.min([e0, e1, e2, e3][o.i], Math.max(0, most - ask)); if (D.off[o.i]) o.stop = 0
    }
    // ---- engine and gearbox
    this.gearbox(I, thr, brk, h, driven); const eng = S.engine, ratio = this.gear === 0 ? 0 : this.gear < 0 ? -S.reverse * S.final : S.gears[this.gear - 1] * S.final, cutting = this.shiftT > 0; let cut = 1
    const rpm0 = this.rpm, holdR = wheels[2].hold + wheels[3].hold, grab = A.tc && ratio ? (holdR * clamp(1.03 - (driven - 0.95) * 0.7, 0.08, 1.03)) / Math.abs(ratio) : 1e9; if (grab < 1e8) cut = clamp((grab * (1 + (E.clutch > 0.95 ? (eng.inertia * ratio * ratio) / (S.mass * 0.156) : 0))) / Math.max(40, this.torqueAt(rpm0) * (eng.na + (1 - eng.na) * E.boost)), 0.05, 1); this.tcCut = lerp(this.tcCut, cut, 0.5)
    let th = thr * this.tcCut; if (cutting) th = this.up ? 0 : this.blip; if (E.cut > 0) { E.cut -= h; th = 0 } else if (rpm0 > eng.red) { E.cut = 0.035; E.pop = Math.max(E.pop, 0.5) } if (rpm0 < eng.idle * 1.02 && !D.dead) th = Math.max(th, clamp((eng.idle * 1.05 - rpm0) / 260)); const was = E.throttle; E.throttle += (th - E.throttle) * 0.22
    // turbo: the wheel spins up on exhaust flow, and flutters when the throttle slams shut
    const flow = eng.na < 1 ? smooth(eng.spool[0], eng.spool[1], rpm0) * (0.12 + 0.88 * E.throttle) * D.turbo : 0; E.boost += (flow - E.boost) * h / (flow > E.boost ? eng.lag : 0.28); if (was - th > 0.35 && E.boost > 0.35 && eng.na < 1 && !this.flutter) { this.flutter = 1; this.events.push({ k: 'flutter', a: E.boost }) } else if (th > 0.5) this.flutter = 0
    if (was > 0.6 && th < 0.15 && rpm0 > eng.red * 0.55) E.pop = Math.max(E.pop, 0.4 + 0.6 * smooth(0.5, 1, rpm0 / eng.red)); E.pop *= Math.exp(-h * 1.6)
    const power = (eng.na + (1 - eng.na) * E.boost) * D.power, wIdle = (eng.idle * Math.PI) / 30, B0 = E.boost; let shaft = 0
    // ---- three finer steps for the stiff parts: wheel spin, tyre carcass, wheel hop
    const s = h / SUB, Iw = S.wheelInertia, mu = S.wheelMass + 16, [a0, a1] = [wheels[2], wheels[3]], Ig = ratio ? (2 * Iw) / (ratio * ratio) : 0; for (const o of wheels) o.sum = 0
    for (let n = 0; n < SUB; n++) {
      const rpm = (E.w * 30) / Math.PI, drag = 14 + 0.0052 * rpm + (1 - E.throttle) * 0.0062 * rpm; let T = (this.torqueAt(rpm) + drag) * E.throttle * power - drag; if (D.dead) T = -drag * 1.5; let Tc = 0
      if (ratio && !cutting) { const wg = (a0.w + a1.w) * 0.5 * ratio, bite = eng.idle * 0.9 + thr * thr * eng.red * 0.36, eng2 = clamp(Math.max((rpm - bite) / 900, (Math.abs(wg) * 9.55 - bite * 0.8) / (bite * 0.2)), 0, 1) * (thr < 0.02 && Math.abs(wg) < wIdle * 1.1 ? 0 : 1), cap = Math.min(1650 * eng2, grab), kc = 160; Tc = clamp((kc * (E.w - wg + (s * T) / eng.inertia)) / (1 + kc * s * (1 / eng.inertia + 1 / Ig)), -cap, cap); E.clutch = eng2 } else E.clutch = 0
      E.w = Math.max(0, E.w + (s * (T - Tc)) / eng.inertia); const out = Tc * ratio, lock = clamp(((a0.w - a1.w) * 900) / (1 + (900 * s * 2) / Iw), -(S.lsd[0] + S.lsd[1] * Math.abs(out)), S.lsd[0] + S.lsd[1] * Math.abs(out)); a0.drive = out * 0.5 - lock * 0.5; a1.drive = out * 0.5 + lock * 0.5; shaft += T / SUB
      for (const o of wheels) {
        const c = o.c, vb = o.vb, vu = vb[0] * U[0] + vb[1] * U[1] + vb[2] * U[2], nu = c.nx * U[0] + c.ny * U[1] + c.nz * U[2], rel = o.va - vu, ax = o.front ? 0 : 1; if (D.off[o.i]) { o.Fz = o.Fx = o.Fy = 0; o.y = -0.05; o.va = vu; continue }
        o.y += rel * s; o.h += (vb[0] * c.nx + vb[1] * c.ny + vb[2] * c.nz + rel * nu) * s
        const pen = o.R * (0.8 + 0.2 * o.press) - o.flat * 0.005 * Math.max(0, Math.cos(o.spin)) ** 8 - o.h, vn = vb[0] * c.nx + vb[1] * c.ny + vb[2] * c.nz + rel * nu; o.Fz = pen > 0 ? Math.max(0, KT * (0.35 + 0.65 * o.press) * S.pressure * pen - CT * vn) : 0
        const mate = wheels[o.i ^ 1], tw = this.flex * (o.front ? 0.5 : -0.5) * o.r[0]; let Fs = o.rest + S.spring[ax] * o.y + S.damp[ax] * (rel > 0 ? 0.8 : 1.15) * clamp(rel, -1.6, 1.6) + S.bar[ax] * (o.y - mate.y + tw * 2); const tr = S.travel[ax]; if (o.y > tr * 0.7) Fs += (o.y - tr * 0.7) * 3.2e5 + Math.max(0, rel) * 2500; if (o.y < -tr) Fs += (o.y + tr) * 3e5; else if (Fs < 0) Fs = 0
        o.va += (s * (o.Fz * nu - Fs)) / mu; o.sum += Fs / SUB
        // tyre: slip builds over a short distance, then grip follows the peak-and-fade curve in the combined direction
        const Vr = Math.sqrt(o.Vx * o.Vx + 0.3), kt = clamp((o.w * o.R - o.Vx) / Vr, -2.5, 2.5), at = clamp(o.Vy / Vr, -2.5, 2.5); o.kx += (kt - o.kx) * (1 - Math.exp((-Vr * s) / 0.16)); o.ay += (at - o.ay) * (1 - Math.exp((-Vr * s) / 0.34))
        const sx = o.kx / KP, sy = (o.ay + o.camber * o.side * 0.05) / AP, ss = Math.hypot(sx, sy) + 1e-6, Q = (o.mu * o.Fz * shape(ss)) / ss; o.Fx = Q * sx; o.Fy = -Q * sy; o.slip = ss
        const roll = (ROLL[c.surface] + (1 - o.press) * 0.05) * o.Fz * o.R + o.stop; let nw = o.w + (s * (o.drive - o.Fx * o.R)) / Iw; const dw = (s * roll) / Iw; nw = Math.abs(nw) <= dw ? 0 : nw - Math.sign(nw) * dw; o.w = nw
        const Fn = o.Fz - 0; o.acc[0] += (o.wf[0] * o.Fx + o.wl[0] * o.Fy + (c.nx - U[0] * nu) * Fn) / SUB; o.acc[1] += (o.wf[1] * o.Fx + o.wl[1] * o.Fy + (c.ny - U[1] * nu) * Fn) / SUB; o.acc[2] += (o.wf[2] * o.Fx + o.wl[2] * o.Fy + (c.nz - U[2] * nu) * Fn) / SUB
      }
    }
    E.torque = shaft; E.load = E.throttle * (eng.na + (1 - eng.na) * B0)
    // ---- everything that pushes on the body
    f[0] = 0; f[1] = -S.mass * G; f[2] = 0; t[0] = t[1] = t[2] = 0; let st = 0, ground = 0
    for (const o of wheels) {
      const r = o.r, y = r[1] + o.y, a = [L[0] * r[0] + U[0] * y + F[0] * r[2], L[1] * r[0] + U[1] * y + F[1] * r[2], L[2] * r[0] + U[2] * y + F[2] * r[2]]; this.push(a, U[0] * o.sum, U[1] * o.sum, U[2] * o.sum); this.push(o.cp, o.acc[0], o.acc[1], o.acc[2]); if (o.Fz > 50) ground++
      if (o.depth > 0.5) { const dr = 0.5 * 1000 * (o.depth / 1000) * S.width[o.front ? 0 : 1] * o.Vx * Math.abs(o.Vx) * 0.55; this.push(o.cp, -o.wf[0] * dr, -o.wf[1] * dr, -o.wf[2] * dr) }
      if (o.front) st -= o.Fy * (0.022 + 0.05 * Math.max(0, 1 - Math.min(o.slip, 3) * 0.75)); this.wearDown(o, h, sp)
    }
    this.steerTorque = lerp(this.steerTorque, st, 0.2); this.air = ground ? 0 : this.air + h
    // twist of the shell between the axles
    const Mf = (wheels[0].sum - wheels[1].sum) * 0.93, Mr = (wheels[2].sum - wheels[3].sum) * 0.93; this.flex += (clamp((Mf - Mr) / (S.flex * 57.3 * 0.5), -0.02, 0.02) - this.flex) * 0.12
    // air: drag, downforce at each axle, side force. Following closely costs front grip and saves drag
    const wind = this.env.wind ?? [0, 0, 0], u0 = v[0] - wind[0], u1 = v[1] - wind[1], u2 = v[2] - wind[2], us = Math.hypot(u0, u1, u2), rho = 0.6, dr = rho * S.cda * D.drag * (1 - 0.32 * this.draft) * us; f[0] -= dr * u0; f[1] -= dr * u1; f[2] -= dr * u2
    const uz = u0 * F[0] + u1 * F[1] + u2 * F[2], ux = u0 * L[0] + u1 * L[1] + u2 * L[2], q2 = rho * uz * Math.abs(uz) * (uz > 0 ? 1 : 0.3), up = clamp(U[1] * 1.4 - 0.2, 0, 1), df = q2 * S.lift[0] * D.lift[0] * (1 - 0.3 * this.draft) * up, db = q2 * S.lift[1] * D.lift[1] * (1 - 0.12 * this.draft) * up, sf = -rho * 1.7 * ux * Math.abs(us); this.push([F[0] * wheels[0].r[2], F[1] * wheels[0].r[2], F[2] * wheels[0].r[2]], -U[0] * df, -U[1] * df, -U[2] * df); this.push([F[0] * wheels[2].r[2], F[1] * wheels[2].r[2], F[2] * wheels[2].r[2]], -U[0] * db, -U[1] * db, -U[2] * db); this.push([F[0] * -0.25, F[1] * -0.25, F[2] * -0.25], L[0] * sf, L[1] * sf, L[2] * sf)
    // ---- move
    const im = h / S.mass, ob = unrot(q, w), tb = unrot(q, t), J = S.inertia; this.g[0] = lerp(this.g[0], (f[0] * L[0] + (f[1] + S.mass * G) * L[1] + f[2] * L[2]) / (S.mass * G), 0.15); this.g[1] = lerp(this.g[1], (f[0] * U[0] + (f[1] + S.mass * G) * U[1] + f[2] * U[2]) / (S.mass * G), 0.15); this.g[2] = lerp(this.g[2], (f[0] * F[0] + (f[1] + S.mass * G) * F[1] + f[2] * F[2]) / (S.mass * G), 0.15)
    v[0] += f[0] * im; v[1] += f[1] * im; v[2] += f[2] * im; ob[0] += ((tb[0] - (J[2] - J[1]) * ob[1] * ob[2]) / J[0]) * h; ob[1] += ((tb[1] - (J[0] - J[2]) * ob[2] * ob[0]) / J[1]) * h; ob[2] += ((tb[2] - (J[1] - J[0]) * ob[0] * ob[1]) / J[2]) * h; rot(q, ob, w)
    const wm = Math.hypot(w[0], w[1], w[2]); if (wm > 14) { const k = 14 / wm; w[0] *= k; w[1] *= k; w[2] *= k }
    this.move(h); for (const o of wheels) o.spin = (o.spin + o.w * h) % (Math.PI * 2)
    const c = wheels[0].c; this.s = c.s; this.d = (c.d + wheels[1].c.d) * 0.5; this.belly(); D.step(h, this)
    this.fuel = Math.max(0, this.fuel - h * (E.throttle * rpm0 * 2.6e-8 + 2e-6))
    const mud = wheels.reduce((n, o) => n + (o.c.surface >= SURFACE.grass && o.c.surface <= SURFACE.gravel && o.Fz > 100 ? 1 : 0), 0); this.dirt = clamp(this.dirt + h * mud * sp * (0.0008 + 0.0022 * wheels[2].wet) + h * sp * 1.2e-6 - h * (this.env.rain ?? 0) * 0.004, 0, 1); this.wet = clamp(this.wet + h * ((this.env.rain ?? 0) * 0.35 + wheels[0].wet * sp * 0.002 - 0.012 - sp * 0.0009))
  }
  push(r, x, y, z) { const f = this.f, t = this.t; f[0] += x; f[1] += y; f[2] += z; t[0] += r[1] * z - r[2] * y; t[1] += r[2] * x - r[0] * z; t[2] += r[0] * y - r[1] * x }
  move(h) { const { p, v, q, w } = this; p[0] += v[0] * h; p[1] += v[1] * h; p[2] += v[2] * h; const [x, y, z, r] = q, k = h * 0.5; q[0] += k * (w[0] * r + w[1] * z - w[2] * y); q[1] += k * (w[1] * r + w[2] * x - w[0] * z); q[2] += k * (w[2] * r + w[0] * y - w[1] * x); q[3] += k * (-w[0] * x - w[1] * y - w[2] * z); const l = 1 / Math.hypot(q[0], q[1], q[2], q[3]); q[0] *= l; q[1] *= l; q[2] *= l; q[3] *= l; this.basis() }

  // how much friction this tyre has right now
  grip(o) {
    const S = this.spec, T = S.tyre, c = o.c, sf = c.surface, hard = sf === SURFACE.asphalt || sf === SURFACE.kerb || sf === SURFACE.paved, w = o.wet; let m = T.grip * GRIP[sf]
    m *= 1 - 0.052 * ((o.Fz - 3800) / 1000) // twice the load gives less than twice the grip
    if (hard) { m *= lerp(1, T.wet, smooth(0, 0.7, w)); if (sf === SURFACE.kerb) m *= lerp(1, 0.86, w); const k = this.env.rubber ? this.env.rubber(c.s, c.d) : 0; m *= 1 + k * lerp(0.035, -0.06, smooth(0.15, 0.6, w)) } else { m = GRIP[sf] * (1.05 + 0.1 * T.wet) * lerp(1, WETDROP[sf], w) }
    if (o.depth > 0.35 && hard) { const vc = (T.aqua * Math.sqrt(clamp(o.Fz / 3800, 0.3, 1.6)) * (1 - 0.35 * o.wear)) / Math.sqrt(o.depth); o.plane = smooth(vc * 0.72, vc * 1.3, Math.abs(o.Vx)); m *= 1 - 0.88 * o.plane } else o.plane = 0
    const dT = o.temp * 0.6 + o.core * 0.4 - T.best; m *= hard ? clamp(1 - (dT < 0 ? (dT / 135) ** 2 : (dT / 80) ** 2), 0.66, 1) : 1; m *= 1 - 0.14 * o.wear - 0.3 * smooth(0.85, 1, o.wear); m *= lerp(0.42, 1, o.press); const lean = Math.abs(o.camber + o.side * (this.L[1] * 0.0)); m *= 1 - 1.4 * Math.max(0, lean - 0.05); o.mu = Math.max(0.03, m)
  }
  wearDown(o, h, sp) {
    const S = this.spec, air = this.env.temp ?? 21, T = S.tyre, hard = o.c.surface <= 1 || o.c.surface === 5; o.slipV = Math.hypot(o.w * o.R - o.Vx, o.Vy); const P = Math.abs(o.Fx * (o.w * o.R - o.Vx)) + Math.abs(o.Fy * o.Vy)
    o.temp += h * ((Math.min(P, 9e4) * (hard ? 0.62 : 0.2) + o.Fz * sp * 0.016) / 6200 - ((o.temp - o.core) * 130 + (o.temp - air) * (24 + 1.9 * sp + 330 * o.wet)) / 6200); o.core += h * ((o.temp - o.core) * 130 - (o.core - air) * 9) / 15000
    if (hard) o.wear = Math.min(1, o.wear + h * P * 3.4e-8 * T.wear * (this.env.wearRate ?? 1) * (1 + 2.2 * smooth(T.best + 18, T.best + 60, o.temp)) * lerp(1, 0.35, o.wet)); if (Math.abs(o.w) < 1 && sp > 8 && hard && o.wet < 0.4 && o.Fz > 500) o.flat = Math.min(1, o.flat + h * sp * 0.012)
    const cool = (16 + 2.1 * sp) * S.fanCool + 120 * o.wet * clamp(sp / 20); o.disc += h * ((Math.min(o.stop, 5200) * Math.abs(o.w)) / (o.front ? 5600 : 4300) - ((o.disc - air) * cool) / (o.front ? 5600 : 4300) - Math.max(0, o.disc - 500) ** 2 * 1.1e-4); o.heat = smooth(430, 980, o.disc)
  }
  gearbox(I, thr, brk, h, driven) {
    const S = this.spec, E = this.engine, n = S.gears.length, rpm = this.rpm; this.since += h; if (this.shiftT > 0) { this.shiftT -= h; if (this.shiftT <= 0) { this.gear = this.next; this.since = 0 } return }
    const go = (g, up) => { this.next = g; this.up = up; this.shiftT = S.shift * (this.damage.gearbox > 0.4 ? 2.4 : 1) + 1e-6; this.blip = up ? 0 : 0.75; this.events.push({ k: 'shift', up, a: clamp(rpm / S.engine.red) }); if (up && E.throttle > 0.7) E.pop = Math.max(E.pop, 0.55) }, D = this.damage
    if (D.gearbox > 0.55 && this.since > 0.5 && this.gear > 1 && D.roll(h * 0.25 * D.gearbox)) { this.next = 0; this.gear = 0; this.stuckN = 0.8; this.events.push({ k: 'grind', a: 1 }) } if (this.gear === 0) { this.stuckN = (this.stuckN ?? 0) - h; if (this.stuckN <= 0 && (this.assist.auto || I.up)) go(Math.max(1, this.bestGear()), true); return }
    const under = this.gear > 1 ? this.rpmAt(this.gear - 1, Math.abs(this.vz)) : 0
    if (this.assist.auto) {
      if (this.gear < 1) return; this.calm = thr < 0.3 && Math.abs(this.g[0]) < 0.35 ? (this.calm ?? 0) + h : 0; const upAt = S.engine.red * (this.calm > 1.6 ? 0.62 : 0.975), /* a short lift or a bend holds the gear */ road = this.rpmAt(this.gear, Math.abs(this.vz)); if (this.gear < n && rpm > upAt && road > upAt * 0.9 && driven < 2.4 && this.since > 0.28 && brk < 0.1) go(this.gear + 1, true)
      else if (this.gear > 1 && this.since > (brk > 0.2 ? 0.16 : 0.3) && under < S.engine.red * (brk > 0.3 ? 0.87 : thr > 0.85 ? 0.78 : 0.52) && (brk > 0.1 || thr > 0.85 || road < S.engine.red * 0.3)) go(this.gear - 1, false)
    } else if (I.up && this.gear < n) go(this.gear < 0 ? 1 : this.gear + 1, true); else if (I.down) { if (this.gear > 1) { if (under < S.engine.red * 1.12) { go(this.gear - 1, false); if (under > S.engine.red * 1.04) D.overrev(under / S.engine.red) } else this.events.push({ k: 'refuse', a: 1 }) } else if (this.gear === 1 && Math.abs(this.vz) < 2) go(-1, false) }
  }
  bestGear() { let g = 1; while (g < this.spec.gears.length && this.rpmAt(g, Math.abs(this.vz)) > this.spec.engine.red * 0.8) g++; return g }

  // Body against the ground: floor, bumpers and roof
  belly() {
    const S = this.spec, a = S.min, b = S.max, lo = a[1] - 0.02, hw = b[0] - 0.12, roof = b[1] - 0.05; this.scrape = 0; if (this.U[1] > 0.93 && this.wheels.every((o) => o.y < S.travel[0] * 1.15 && o.y > -S.travel[0] * 1.3)) return
    for (let k = 0; k < 14; k++) { const top = k >= 8, x = k < 8 ? (k & 1 ? hw : -hw) : (k & 1 ? hw * 0.72 : -hw * 0.72), z = k < 8 ? [a[2] + 0.1, a[2] + 0.1, -0.5, -0.5, 0.5, 0.5, b[2] - 0.15, b[2] - 0.15][k] : [-0.9, -0.9, 0, 0, 0.55, 0.55][k - 8], y = top ? (k > 11 ? roof - 0.2 : roof) : k < 2 || k > 5 ? lo + 0.12 : lo, r = rot(this.q, [x, y - this.com[1], z - this.com[2]]), X = this.p[0] + r[0], Y = this.p[1] + r[1], Z = this.p[2] + r[2], c = this.track.contact(X, Z, this.s, (this.bc ??= {})), pen = (c.y - Y) * c.ny; if (pen <= 0) continue
      const n = [c.nx, c.ny, c.nz]; this.impulse(r, n, 0.08, 0.38, pen, 'ground') }
  }
  velAt(r, o = [0, 0, 0]) { const { v, w } = this; o[0] = v[0] + w[1] * r[2] - w[2] * r[1]; o[1] = v[1] + w[2] * r[0] - w[0] * r[2]; o[2] = v[2] + w[0] * r[1] - w[1] * r[0]; return o }
  // 1 / effective mass at an offset, along a direction
  give(r, n) { const c = unrot(this.q, cross(r, n)), J = this.spec.inertia; return 1 / this.spec.mass + (c[0] * c[0]) / J[0] + (c[1] * c[1]) / J[1] + (c[2] * c[2]) / J[2] }
  kick(r, j) { const m = this.spec.mass, J = this.spec.inertia, c = unrot(this.q, cross(r, j)); c[0] /= J[0]; c[1] /= J[1]; c[2] /= J[2]; const d = rot(this.q, c); for (let i = 0; i < 3; i++) { this.v[i] += j[i] / m; this.w[i] += d[i] } }
  // Stop a point of this car moving into something fixed. n points away from it.
  impulse(r, n, bounce, rub, pen, what) {
    const u = this.velAt(r), vn = u[0] * n[0] + u[1] * n[1] + u[2] * n[2]; for (let i = 0; i < 3; i++) this.p[i] += n[i] * Math.min(pen, 0.4) * 0.5; if (vn >= 0) return 0
    const j = (-(1 + (vn < -1.5 ? bounce : 0)) * vn) / this.give(r, n), t = [u[0] - n[0] * vn, u[1] - n[1] * vn, u[2] - n[2] * vn], tl = Math.hypot(t[0], t[1], t[2]), J = [n[0] * j, n[1] * j, n[2] * j]; if (tl > 0.01) { const d = [t[0] / tl, t[1] / tl, t[2] / tl], jt = Math.min(rub * j, tl / this.give(r, d)); for (let i = 0; i < 3; i++) J[i] -= d[i] * jt } this.kick(r, J)
    this.damage.hit(r, J, -vn, tl, what); return j
  }
  // what the renderer and the replay need
  pose(o) { o.p = [...this.o]; o.q = [...this.q]; return o }
}
