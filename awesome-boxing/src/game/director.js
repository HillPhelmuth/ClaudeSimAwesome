// Cameras: the broadcast truck (long lens, follows the action, cuts on big moments) and the fighter's own eyes.
import * as THREE from 'three'
const V = THREE.Vector3, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), q = new THREE.Quaternion(), v1 = new V(), q2 = new THREE.Quaternion(), e1 = new THREE.Euler()
export class Director {
  constructor(stage) { this.s = stage; this.p = new V(0, 1.9, 6); this.t = new V(0, 1, 0); this.fov = 30; this.az = 0; this.shake = 0; this.cut = null; this.time = 0; this.seed = 3; this.kick = new V(); this.kickV = new V() }
  snap() { this.jump = true }
  punch(k) { this.shake = Math.min(1, this.shake + k) }
  // where "screen right" and "screen up" are on the canvas, for camera-relative movement
  axes() { const d = v1.copy(this.t).sub(this.p); const a = Math.atan2(d.x, d.z); return { fx: Math.sin(a), fz: Math.cos(a), rx: -Math.cos(a), rz: Math.sin(a) } }
  place(p, t, fov, dt, rate = 5, focus) {
    const k = this.jump ? 1 : 1 - Math.exp(-dt * rate); this.p.lerp(p, k); this.t.lerp(t, k); this.fov += (fov - this.fov) * k; this.jump = false; this.time += dt; this.shake *= Math.exp(-dt * 7); const T = this.time, h = 0.0035, s = this.shake * 0.02
    const px = this.p.x + Math.sin(T * 0.9) * h * 2, py = this.p.y + Math.sin(T * 1.3 + 1) * h * 1.6 + (Math.random() - 0.5) * s, tx = this.t.x + Math.sin(T * 1.1 + 2) * h * 2 + (Math.random() - 0.5) * s, ty = this.t.y + Math.sin(T * 0.8) * h + (Math.random() - 0.5) * s
    this.s.look(px, py, this.p.z, tx, ty, this.t.z, this.fov, focus); this.s.post.aperture = 0.35 * (30 / Math.max(14, this.fov))
  }
  // thin out whatever stands between a ringside camera and the boxers
  clear(dt, on) { this.s.arena.fade(this.p, this.t, on, dt) }
  hideHead(i) { if (this.hidden === i) return; this.hidden = i; this.s.actors.forEach((a, k) => { const M = a.model.meshes, on = k !== i; for (const n of ['head', 'mouth', 'eyes', 'lashes', 'brows', 'teeth', 'tongue']) M[n].visible = on; a.model.hair.visible = on; a.model.shared.uFp.value = on ? 0 : 1; a.rig.own = !on }) }
  broadcast(dt, fight) {
    this.hideHead(-1); const [a, b] = fight.f, mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, d = Math.hypot(a.x - b.x, a.z - b.z); let want = Math.atan2(b.x - a.x, b.z - a.z) - Math.PI / 2, off = wrap(want - this.az); if (Math.abs(off) > Math.PI / 2) off = wrap(off + Math.PI)
    // hold the shot until the boxers have turned well off the camera's line, then ease round
    const busy = a.act || b.act || a.stun > 0.3 || b.stun > 0.3, wide = Math.max(0, Math.abs(off) - 0.45), lim = (busy ? 0.22 : 0.6) + wide * 1.8; if (Math.abs(off) > 0.3) this.turning = true; if (Math.abs(off) < 0.08) this.turning = false
    const go = this.turning ? clamp(off * 1.6, -lim, lim) : 0; this.pan = (this.pan ?? 0) + (go - (this.pan ?? 0)) * Math.min(1, dt * 2.5); this.az += this.pan * dt; const down = fight.phase === 'down', o = down ? fight.f[fight.downed] : null
    const R = 5.1, x = Math.sin(this.az), z = Math.cos(this.az); let p = new V(mx * 0.45 + x * R, 1.86, mz * 0.45 + z * R), t = new V(mx, 0.79, mz), fov = clamp(25.5 + d * 4.6, 29.5, 37)
    if (down) { const g = this.s.actors[o.id].rig.P[this.s.actors[o.id].rig.ix.spine01]; t = new V(g.x * 0.85 + mx * 0.15, 0.5, g.z * 0.85 + mz * 0.15); p = new V(g.x * 0.5 + x * 4.5, 2.5, g.z * 0.5 + z * 4.5); fov = 29 }
    this.place(p, t, fov, dt, down ? 2.6 : 4)
  }
  // a jolt to the view: x pitches it down, y turns it left, z pushes it forward (metres)
  jolt(x, y, z) { this.kickV.x += x * 26; this.kickV.y += y * 26; this.kickV.z += z * 26 }
  // Through the boxer's eyes: the skull's real motion, steadied the way vision is. The camera sits at the height of his own
  // eyes, looks across at the other man's face, and follows a ducking head only part of the way down.
  eyes(dt, fight, i) {
    this.hideHead(i); const a = this.s.actors[i], f = fight.f[i], o = this.s.actors[1 - i], c = this.s.cam, H = a.rig.ix.head, lie = a.ragdoll ? a.ragdoll.w : 0; q.copy(a.rig.W[H]); const eye = a.rig.eye.clone().set(0, lie > 0.5 ? 0.085 : 0.046, lie > 0.5 ? 0.06 : -0.015).applyQuaternion(q).add(a.rig.P[H]), foe = o.rig.eye.clone().lerp(o.rig.P[o.rig.ix.spine01], 0.42); if (lie > 0) { const r = this.s.people.referee.rig; foe.lerp(r.P[r.ix.head], Math.min(1, lie * 1.5)); eye.y = Math.max(eye.y, 0.2 * lie) }
    const flat = Math.hypot(foe.x - eye.x, foe.z - eye.z), upright = 1 - Math.min(1, lie * 2); if (upright > 0) foe.y += (eye.y + clamp((foe.y - eye.y) / flat, -0.2, 0.2) * flat - foe.y) * upright
    const m = new THREE.Matrix4().lookAt(eye, foe, new V(0, 1, 0)), aim = new THREE.Quaternion().setFromRotationMatrix(m), raw = q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new V(0, 1, 0), Math.PI)).multiply(new THREE.Quaternion().setFromAxisAngle(new V(1, 0, 0), 0.06)), hx = a.rig.sHead.x.length(); aim.slerp(raw, clamp(0.06 + hx * 1.5 + (f.stun ?? 0) * 0.35 + lie * 0.4))
    this.vq ??= aim.clone(); if (this.jump) this.vq.copy(aim); this.vq.slerp(aim, 1 - Math.exp(-dt * (13 - 7 * (f.daze ?? 0)))); if (this.jump) this.ve = eye.clone(); this.ve ??= eye.clone(); this.ve.lerp(eye, 1 - Math.exp(-dt * 24)); this.jump = false
    const K = this.kick, S = this.kickV; for (let n = 0; n < 3; n++) { const h = dt / 3; S.addScaledVector(K, -520 * h).multiplyScalar(Math.exp(-24 * h)); K.addScaledVector(S, h) }
    // A field of view close to a real one keeps gloves and shoulders in proportion; very wide screens see more to the sides.
    const fov = clamp((Math.atan(1.04 / c.aspect) * 360) / Math.PI, 55, 68); if (Math.abs(c.fov - fov) > 0.01) { c.fov = fov; c.updateProjectionMatrix() }
    c.quaternion.copy(this.vq).multiply(q2.setFromEuler(e1.set(-K.x, K.y, 0))); c.position.copy(this.ve).addScaledVector(v1.set(0, 0, -1).applyQuaternion(c.quaternion), K.z); c.updateMatrixWorld(); this.fov = fov
    this.s.post.focus = eye.distanceTo(foe); this.s.post.aperture = 0.05 + (f.daze ?? 0) * 0.22; this.p.copy(eye); this.t.copy(foe)
  }
  // What damage does to sight. Full strength in first person, a hint of it on television.
  vision(dt, f, fp, extra = {}) {
    const v = this.s.post.view, k = fp ? 1 : 0, S = f.swell, set = (n, x, r = 6) => { v[n] += (x - v[n]) * Math.min(1, dt * r) }, sq = (x) => clamp((x - 0.1) / 0.8) ** 1.25
    set('closeL', sq(S.L) * 0.97 * k); set('closeR', sq(S.R) * 0.97 * k); set('blood', clamp(Math.max(f.cut.L, f.cut.R) * 1.1 - 0.12) * 0.85 * k, 1.2); set('blur', clamp(f.daze * 0.55 + f.stun * 0.7 + (extra.down ?? 0)) * (fp ? 0.9 : 0), 8); set('dbl', clamp(f.daze * 0.8 + f.stun * 0.5 - 0.2) * k, 4)
    const beat = 0.5 + 0.5 * Math.sin(this.time * (5 + 5 * f.fatigue)); set('pulse', clamp(f.fatigue * 0.55 + f.trauma * 0.35 - 0.2) * (0.55 + 0.45 * beat) * (fp ? 1 : 0.16), 9); set('desat', clamp(f.trauma * 0.4 + f.daze * 0.45) * (fp ? 1 : 0.12), 3); v.flash *= Math.exp(-dt * 13); if (extra.eyelids !== undefined && fp) { v.closeL = Math.max(v.closeL, extra.eyelids); v.closeR = Math.max(v.closeR, extra.eyelids) } v.fp = k; if (fp) this.time += dt
  }
  clearVision() { Object.assign(this.s.post.view, { closeL: 0, closeR: 0, blood: 0, blur: 0, dbl: 0, pulse: 0, desat: 0, flash: 0, fp: 0 }) }
}
