// Cameras that ride with a car: chase, bonnet, cockpit and helmet. The head has weight, so it leans, nods and shakes with the car.
import * as THREE from 'three'
import { clamp, damp, lerp, smooth } from '../sim/noise.js'

export const VIEWS = ['chase', 'far', 'bonnet', 'cockpit', 'helmet']
export const VIEW_NAMES = { chase: 'Chase', far: 'Chase, far', bonnet: 'Bonnet', cockpit: 'Cockpit', helmet: 'Helmet' }
const V = () => new THREE.Vector3()
export class Rig {
  constructor(track) { this.track = track; this.view = 'chase'; this.pos = V(); this.dir = V(); this.head = V(); this.headV = V(); this.roll = 0; this.pitch = 0; this.yaw = 0; this.shake = 0; this.t = 0; this.a = V(); this.b = V(); this.c = V(); this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.fresh = true; this.fov = 55; this.move = 1 }
  get inside() { return this.view === 'cockpit' || this.view === 'helmet' }
  set(view) { this.view = view; this.fresh = true }
  next() { this.set(VIEWS[(VIEWS.indexOf(this.view) + 1) % VIEWS.length]) }
  bump(k) { this.shake = Math.min(1.6, this.shake + k) }
  // car: { p, q } as drawn; sim: the simulated car for speed and forces
  update(cam, car, sim, dt, look = [0, 0], back = false) {
    const { a, b, c } = this, S = sim.spec, sp = sim.speed, first = this.fresh; this.fresh = false; this.t += dt; const q = this.q.set(...car.q), o = a.set(...car.p), F = b.set(0, 0, 1).applyQuaternion(q), up = c.set(0, 1, 0).applyQuaternion(q); this.shake *= Math.exp(-dt * 6); const surf = sim.wheels.reduce((n, w) => n + (w.c.surface === 1 ? 0.35 : w.c.surface > 1 && w.c.surface < 5 ? 0.6 : 0.02), 0) / 4, n = (k) => Math.sin(this.t * 37 * k) * 0.5 + Math.sin(this.t * 61.7 * k + 1.3) * 0.3 + Math.sin(this.t * 23.1 * k + 4) * 0.2, buzz = (surf * smooth(3, 30, sp) + this.shake * 1.4 + smooth(40, 95, sp) * 0.08)
    if (this.view === 'chase' || this.view === 'far') {
      const far = this.view === 'far', R = far ? 7.4 : 5.5, H = far ? 2.15 : 1.42, h = V().set(F.x, 0, F.z).normalize(), vel = V().set(sim.v[0], 0, sim.v[2]), go = vel.length(); if (go > 4 && sim.vz > 0) h.lerp(vel.divideScalar(go), 0.42 * smooth(4, 16, go)).normalize(); if (sim.vz < -1.5) h.multiplyScalar(1)
      if (first) this.dir.copy(h); else this.dir.lerp(h, 1 - Math.exp(-dt * lerp(3.4, 7.5, smooth(5, 50, go)))).normalize(); const ang = (back ? Math.PI : 0) + look[0], d = V().copy(this.dir).applyAxisAngle(V().set(0, 1, 0), ang)
      // the gap to the car stretches under power and closes under braking
      this.gap = first ? 0 : damp(this.gap, clamp(sim.g[2], -1.5, 1) * 0.42, 3.2, dt); this.lift = first ? 0 : damp(this.lift, clamp(sim.g[1] - 1, -1, 1) * 0.12, 6, dt); const r = R + this.gap + 0.35 * smooth(20, 90, sp), P = V().set(o.x, o.y + S.size[1] * 0.52, o.z).addScaledVector(up, 0.15), slope = F.y; this.slope = first ? slope : damp(this.slope ?? 0, slope, 3.5, dt); cam.position.copy(P).addScaledVector(d, -r); cam.position.y += H - 0.35 - this.slope * r * Math.cos(ang) - this.lift - look[1] * 2; const g = this.track.height(cam.position.x, cam.position.z, sim.s) + 0.42; if (cam.position.y < g) cam.position.y = g
      const T = V().copy(P).addScaledVector(d, 3.2); T.y += 0.28 + this.slope * 3.2 * Math.cos(ang) * 0.8; cam.up.set(0, 1, 0); cam.lookAt(T); this.fov = first ? 52 : damp(this.fov, lerp(50, 66, smooth(10, 88, sp)), 3, dt); cam.fov = this.fov; cam.near = 0.12; cam.rotateZ(n(0.7) * buzz * 0.0045); cam.rotateX(n(1) * buzz * 0.004); return cam
    }
    const helmet = this.view === 'helmet', eye = this.view === 'bonnet' ? S.bonnet : S.eye; cam.near = this.view === 'bonnet' ? 0.12 : 0.045
    // a head on a neck: a damped spring pushed by g
    const G = sim.g, k = this.view === 'bonnet' ? 0.15 : this.move, tx = -G[0] * 0.035 * k, ty = -(G[1] - 1) * 0.022 * k + n(1.3) * buzz * 0.004, tz = -G[2] * 0.045 * k; if (first) { this.head.set(0, 0, 0); this.headV.set(0, 0, 0) } const st = 190, dp = 19, H = this.head, W = this.headV; for (const [i, w] of [['x', tx], ['y', ty], ['z', tz]]) { W[i] += ((w - H[i]) * st - W[i] * dp) * dt; H[i] += W[i] * dt }
    const slide = sp > 8 ? Math.atan2(sim.vx, Math.max(sim.vz, 6)) : 0, into = this.view === 'bonnet' ? slide * 0.2 : clamp(sim.rack * 0.5 + slide * 0.55, -0.42, 0.42) * k; this.yaw = first ? 0 : damp(this.yaw, into, 5, dt); this.roll = first ? 0 : damp(this.roll, clamp(-G[0] * (helmet ? 0.062 : 0.035), -0.14, 0.14) * k, 6, dt); this.pitch = first ? 0 : damp(this.pitch, clamp(G[2] * (helmet ? 0.03 : 0.016), -0.06, 0.05) * k, 7, dt)
    cam.position.set(eye[0] + H.x, eye[1] + H.y, eye[2] + H.z).applyQuaternion(q).add(o); this.e.set(-0.035 - this.pitch + look[1] + n(1.1) * buzz * 0.0032, Math.PI + this.yaw + look[0] + (back ? Math.PI : 0), this.roll + n(0.8) * buzz * 0.003, 'YXZ'); cam.quaternion.setFromEuler(this.e).premultiply(q); cam.up.copy(up); cam.fov = this.view === 'bonnet' ? lerp(56, 68, smooth(10, 88, sp)) : helmet ? lerp(66, 74, smooth(10, 88, sp)) : 62; return cam
  }
}
