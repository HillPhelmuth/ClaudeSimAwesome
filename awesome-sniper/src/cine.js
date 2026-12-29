// The bullet camera: follows a shot that is going to find its man. It looks ahead with the same flight rules, then only slows the clock.
import * as THREE from 'three'
import { surface } from './render/surface.js'
import { mesh } from './render/shapes.js'
import { mat4 } from './render/actors.js'
import { fromBasis, strike } from './sim/body.js'
import { trunk } from './sim/solids.js'
import { DT } from './sim/world.js'
import { clamp, lerp, smooth } from './sim/noise.js'

const COPPER = [0.4, 0.2, 0.1], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l) }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
// where this bullet will meet somebody, if nothing stands in the way
export function foresee(w, b0) {
  const b = Object.assign(Object.create(Object.getPrototypeOf(b0)), b0, { p: [...b0.p], v: [...b0.v], w: [0, 0, 0], a: [0, 0, 0] }); for (let t = 0; t < 3.4; t += DT / 2) {
    const a = [...b.p]; b.step(DT / 2); const d = sub(b.p, a), L = Math.hypot(...d), u = d.map((v) => v / L); let best = null; for (const m of w.bodies3()) { if (!m.alive) continue; const k = m.ride ? m.ride.v : m.v, s = [Math.sin(m.yaw) * k * t, 0, -Math.cos(m.yaw) * k * t], o = sub(a, s), c = sub([m.p[0], m.p[1] + 0.8, m.p[2]], o), q = clamp(c[0] * u[0] + c[1] * u[1] + c[2] * u[2], 0, L); if (Math.hypot(...c.map((v, i) => v - u[i] * q)) > 1.9) continue; const H = strike(w.bodies[m.body], m.solve(), o, u, L); if (H && (!best || H.t0 < best.d)) best = { d: H.t0, m, zone: H.zone, t: t + (H.t0 / L) * (DT / 2), p: add(a, u, H.t0) } }
    const wall = w.solids.ray(a, u, best?.d ?? L).find((q) => !/glass|cloth/.test(q.s.stuff)); if (wall) return null; const tr = trunk(w.woods, a, u, best?.d ?? L); if (tr) return null; if (best) return { ...best, dir: u, speed: b.speed }; if (b.p[1] < w.T.height(b.p[0], b.p[2])) return null
  } return null
}
export class Cine {
  constructor(engine) { this.e = engine; const m = surface(engine, { near: true }); this.object = new THREE.Mesh(mesh([{ k: 'cyl', a: [0, 0, -0.017], b: [0, 0, 0.0], r: 0.0042, m: 'steel', t: COPPER, n: 20 }, { k: 'cyl', a: [0, 0, 0], b: [0, 0, 0.011], r: 0.0042, r2: 0.0028, m: 'steel', t: COPPER, n: 20 }, { k: 'cyl', a: [0, 0, 0.011], b: [0, 0, 0.018], r: 0.0028, r2: 0.0006, m: 'steel', t: [0.5, 0.5, 0.5], n: 20 }]), m); this.object.frustumCulled = false; this.object.visible = false; this.on = false }
  start(b, hit, shot) { this.on = true; this.b = b; this.hit = hit; this.shot = shot; this.t0 = shot.t; this.phase = 'fly'; this.age = 0; this.rate = 1; this.side = Math.random() < 0.5 ? -1 : 1; this.after = 0; this.held = [] }
  stop() { this.on = false; this.object.visible = false; this.rate = 1 }
  // how fast the clock may run now, given how long until the hit
  pace(now) { const left = this.t0 + this.hit.t - now; if (this.phase === 'fly') { const close = left * this.hit.speed; this.rate = this.age < 0.16 ? 0.35 : lerp(0.012, Math.max(0.16, this.hit.t / 2.3), smooth(3, 40, close)); if (left <= 0) this.phase = 'hit' } else this.rate = lerp(0.07, 1, smooth(0.8, 2.3, this.after)); return this.rate }
  at(now) { const P = this.b.path, t = now - this.t0; for (let i = P.length - 1; i > 0; i--) if (P[i - 1].t <= t) { const a = P[i - 1], c = P[i], u = clamp((t - a.t) / Math.max(1e-5, c.t - a.t)); return { p: a.p.map((v, k) => v + (c.p[k] - v) * u), d: unit(sub(c.p, a.p)) } } return { p: P[0].p, d: unit(sub((P[1] ?? P[0]).p, P[0].p).map((v) => v + 1e-9)) } }
  // place the camera; returns false when finished
  run(real, now, cam) {
    this.age += real; const c = this.e.cam; if (this.phase === 'fly') {
      const q = this.at(now), left = (this.t0 + this.hit.t - now) * this.hit.speed, k = smooth(60, 6, left), z = q.d, x = unit(cross([0, 1, 0], z)), y = cross(z, x), a = this.age * 0.35 * this.side, back = lerp(0.16, 0.42, k), eye = add(add(add(q.p, z, -back), x, Math.sin(a + 0.35 * this.side) * lerp(0.075, 0.2, k)), y, lerp(0.035, 0.07, k)); this.q = q; this.focus = lerp(back, Math.max(back, left), smooth(14, 5, left)); this.put(cam, eye, add(q.p, z, lerp(0.05, 1.5, k)), 46); const sp = now * 1700, R = fromBasis(x.map((v, i) => v * Math.cos(sp) + y[i] * Math.sin(sp)), y.map((v, i) => v * Math.cos(sp) - x[i] * Math.sin(sp)), z); this.object.visible = true; this.object.material.uniforms.uAt.value.fromArray(mat4(q.p, R))
    } else {
      this.after += real; this.object.visible = false; const h = this.hit, d = h.dir, x = unit(cross([0, 1, 0], d)); if (!this.stand) { let best = null; for (const s of [this.side, -this.side]) for (const r of [2.3, 3.2, 1.7]) { const e = add(add(add(h.p, d, -0.55 * r), x, s * r * 0.85), [0, 1, 0], 0.12), g = this.w.T.height(e[0], e[2]) + 0.35; e[1] = Math.max(e[1], g); const free = this.w.solids.clear(e, h.p) ? 1 : 0; if (!best || free > best.free) best = { free, e } } this.stand = best.e } const m = h.m, X = m.pose.X, i = this.w.bodies[m.body].id.spine03 * 3, t = this.after, look = [lerp(h.p[0], X[i], smooth(0, 0.8, t)), lerp(h.p[1], X[i + 1], smooth(0, 0.8, t)), lerp(h.p[2], X[i + 2], smooth(0, 0.8, t))]; this.put(cam, this.stand, look, 44); if (t > 2.7) { this.stand = null; this.stop(); return false }
    } void c; return true
  }
  put(cam, eye, to, fov) { const d = sub(to, eye); cam.position.set(...eye); cam.rotation.set(Math.atan2(d[1], Math.hypot(d[0], d[2])), -Math.atan2(d[0], -d[2]), 0, 'YXZ'); cam.fov = fov }
}
