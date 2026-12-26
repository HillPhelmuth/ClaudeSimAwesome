// Cameras that ride along. Each one has weight: it swings, lags, dodges the hill and trees, and feels speed and impacts.
import * as THREE from 'three'
import { clamp, damp, lerp, smooth, wrapPi } from '../sim/noise.js'

const V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), e = new THREE.Euler(0, 0, 0, 'YXZ')
export const MODES = [{ id: 'chase', name: 'Chase' }, { id: 'low', name: 'Low follow' }, { id: 'drone', name: 'Drone' }, { id: 'helmet', name: 'Helmet cam' }, { id: 'chest', name: 'Chest cam' }]
export class CameraRig {
  constructor(engine) { this.e = engine; this.cam = engine.cam; this.mode = 'chase'; this.yaw = 0; this.pos = V(); this.vel = V(); this.at = V(); this.dist = 4.6; this.h = 1.6; this.shake = 0; this.jolt = V(); this.fov = 62; this.roll = 0; this.t = 0; this.fresh = true; this.side = 1; this.q = new THREE.Quaternion(); this.a = V(); this.b = V(); this.baseFov = 62 }
  set(m) { this.mode = m; this.fresh = true; this.e.post.cut = true }
  next() { const i = MODES.findIndex((m) => m.id === this.mode), n = MODES[(i + 1) % MODES.length]; this.set(n.id); return n.name }
  kick(k) { this.shake = Math.min(1.4, this.shake + k) }
  get first() { return this.mode === 'helmet' || this.mode === 'chest' }
  floor(p, min) { const T = this.e.world.terrain, h = T.height(p.x, p.z) + min; if (p.y < h) p.y = h; return h }
  update(s, view, dt, look = [0, 0]) {
    const c = this.cam, v = this.a.set(...s.v), sp = v.length(), P = this.b.set(...s.p); this.t += dt; this.shake = damp(this.shake, 0, 5.5, dt); const air = s.mode === 'air', V2 = this.e.post.view; let fish = 0, fov = this.baseFov, near = 0.12
    if (this.first) {
      const head = this.mode === 'helmet', q = head ? view.poser.headQ : view.poser.chestQ, f = V().set(0, 0, 1).applyQuaternion(q), u = V().set(0, 1, 0).applyQuaternion(q); if (head) { const vl = V().copy(v).normalize(); if (sp > 3) f.lerp(vl, 0.35).normalize() } else { f.lerp(V().copy(v).normalize(), sp > 3 ? 0.55 : 0).normalize(); f.y -= 0.22; f.normalize() } u.lerp(UP, 0.25).normalize(); const m = new THREE.Matrix4().lookAt(V(), f, u), tq = new THREE.Quaternion().setFromRotationMatrix(m); if (this.fresh) this.q.copy(tq); else this.q.slerp(tq, 1 - Math.exp(-(head ? 13 : 16) * dt))
      const o = head ? view.headPos : view.chestPos; this.pos.copy(o).addScaledVector(V().set(0, 1, 0).applyQuaternion(q), head ? 0.13 : 0.02).addScaledVector(V().set(0, 0, 1).applyQuaternion(q), head ? 0.06 : 0.17); c.position.copy(this.pos); c.quaternion.copy(this.q).multiply(new THREE.Quaternion().setFromEuler(e.set(look[1], look[0], 0))); fov = head ? 92 : 98; fish = head ? 0.3 : 0.5; near = 0.05
    } else {
      const hs = Math.hypot(s.v[0], s.v[2]); if (this.fresh) { this.yaw = hs > 1.5 ? Math.atan2(s.v[0], s.v[2]) : Math.atan2(...V().set(0, 0, s.dir || 1).applyQuaternion(new THREE.Quaternion(...s.q)).toArray().filter((_, i) => i !== 1)) }
      const want = hs > 1.5 ? Math.atan2(s.v[0], s.v[2]) : this.yaw; this.yaw = wrapPi(this.yaw + wrapPi(want - this.yaw) * (1 - Math.exp(-dt * (air ? 1.4 : 3.2) * smooth(0.8, 6, hs)))); const drone = this.mode === 'drone', low = this.mode === 'low'
      let yaw = this.yaw + look[0], d, h, ty; if (drone) { this.side = damp(this.side, Math.sin(this.t * 0.11) > 0 ? 1 : -1, 0.35, dt); yaw += this.side * 0.75; d = 8.5 + sp * 0.12; h = 3.6 + Math.sin(this.t * 0.31) * 1.2 + (air ? 1 : 0); ty = 0.8; fov = 50 } else if (low) { d = 3.1 + sp * 0.035; h = 0.55; ty = 0.75; fov = 78; fish = 0.12 } else { d = 4.5 + sp * 0.055; h = 1.75 + (air ? 0.35 : 0); ty = 1.05 }
      const slope = V().copy(v).normalize(), dir = V().set(Math.sin(yaw), 0, Math.cos(yaw)); const drop = clamp(sp > 2 ? slope.y : 0, -0.75, 0.3) * (low ? 0.9 : 0.72); this.vy = this.fresh ? drop : damp(this.vy, drop, 2.4, dt); const t = V().copy(P).addScaledVector(dir, -d); t.y += h - this.vy * d - look[1] * d * 0.7; this.floor(t, low ? 0.35 : 0.75)
      if (this.fresh) { this.pos.copy(t); this.at.copy(P); this.vel.copy(v) } else { const w = drone ? 2.4 : low ? 11 : 8.2, z = drone ? 0.95 : 1; const rel = V().subVectors(t, this.pos), dv = V().subVectors(v, this.vel); this.vel.addScaledVector(rel, w * w * dt).addScaledVector(dv, 2 * z * w * dt * (drone ? 0.8 : 1)); this.pos.addScaledVector(this.vel, dt); if (this.pos.distanceToSquared(t) > 900) this.pos.copy(t) }
      // step around trunks and rocks between lens and rider
      const W = this.e.world; W.eachSolid(this.pos.x, this.pos.z, 3, (A, i, tree) => { const dx = this.pos.x - A[i], dz = this.pos.z - A[i + 1], r = tree ? (drone ? 2.4 : 0.9) : A[i + 2] + 0.5, q = Math.hypot(dx, dz); if (q < r && q > 1e-3) { const k = Math.min(1, dt * 14) * (r - q) / q; this.pos.x += dx * k; this.pos.z += dz * k } return false }); this.floor(this.pos, low ? 0.3 : 0.6)
      this.at.lerp(V().copy(P).setY(P.y + 0), this.fresh ? 1 : 1 - Math.exp(-(drone ? 5 : 22) * dt)); const aim = V().copy(this.at); aim.y += ty; aim.addScaledVector(v, drone ? 0.1 : 0.05); c.position.copy(this.pos); c.up.set(0, 1, 0); c.lookAt(aim); this.roll = damp(this.roll, drone ? 0 : clamp(-(s.lean ?? 0) * 0.12, -0.12, 0.12) + clamp(s.bal[0], -1, 1) * 0.07 * (air ? 0 : 1), 5, dt); c.rotateZ(this.roll); fov += 16 * smooth(9, 30, sp) * (drone ? 0.3 : 1)
    }
    const j = (this.shake + 0.05 * smooth(17, 33, sp) + 0.1 * (s.slip ? smooth(2, 7, s.slip) : 0)) * (this.amount ?? 1); if (j > 0.002) { const n = (k) => Math.sin(this.t * (31 + k * 7.3) + k * 11) * 0.6 + Math.sin(this.t * (53 + k * 5.1) + k * 3) * 0.4; c.rotateX(n(1) * j * 0.014); c.rotateY(n(2) * j * 0.012); c.rotateZ(n(3) * j * 0.012) }
    this.fov = this.fresh ? fov : damp(this.fov, fov, 4, dt); c.fov = this.fov; c.near = near; V2.fish = damp(V2.fish, fish, 6, dt); V2.goggle = 0; view.u.uHide.value = this.mode === 'helmet' ? 1 : 0; this.e.post.keep.set(P.x, P.y + 0.8, P.z); this.fresh = false
  }
}
export { lerp }
