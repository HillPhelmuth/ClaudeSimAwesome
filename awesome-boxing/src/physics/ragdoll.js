// Knockdowns. There is no knockdown animation: the body leaves the last posed frame with its real momentum, takes the
// punch as an impulse, and falls under muscles that switch off according to where and how hard it was hit.
import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { RING } from '../sim/fight.js'

const V = THREE.Vector3, Q = THREE.Quaternion, H = 1 / 240, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), sm = (t) => { t = clamp(t); return t * t * (3 - 2 * t) }
export const ready = RAPIER.init()
// name: [driving bone, parent, mass, capsule end (bone or offset), radius, joint kind, cone limit]
const S = (s) => ({ [`uarm${s}`]: [`upperarm01.${s}`, 'chest', 2.9, `lowerarm01.${s}`, 0.052, 'ball', 1.75], [`farm${s}`]: [`lowerarm01.${s}`, `uarm${s}`, 2.3, `glove.${s}`, 0.058, 'elbow'], [`thigh${s}`]: [`upperleg01.${s}`, 'pelvis', 9.6, `lowerleg01.${s}`, 0.078, 'ball', 1.7], [`shin${s}`]: [`lowerleg01.${s}`, `thigh${s}`, 4.4, `foot.${s}`, 0.052, 'knee'], [`foot${s}`]: [`foot.${s}`, `shin${s}`, 1.3, [0, -0.028, 0.15], 0.042, 'ball', 0.65] })
const BODY = { pelvis: ['root', null, 13, null, 0.115, null], belly: ['spine04', 'pelvis', 12, 'spine02', 0.115, 'ball', 0.5], chest: ['spine02', 'belly', 24, 'neck01', 0.14, 'ball', 0.5], head: ['head', 'chest', 6.2, [0, 0.075, 0.03], 0.098, 'ball', 0.85], ...S('L'), ...S('R') }
const DRIVE = { root: 'pelvis', spine05: 'pelvis', spine04: 'belly', spine03: 'belly', spine02: 'chest', spine01: 'chest', 'clavicle.L': 'chest', 'clavicle.R': 'chest', head: 'head', neck01: 'chest', neck02: 'chest', neck03: 'head', ...Object.fromEntries(['L', 'R'].flatMap((s) => [[`upperarm01.${s}`, `uarm${s}`], [`lowerarm01.${s}`, `farm${s}`], [`wrist.${s}`, `farm${s}`], [`upperleg01.${s}`, `thigh${s}`], [`lowerleg01.${s}`, `shin${s}`], [`foot.${s}`, `foot${s}`]])) }

export class Ragdoll {
  // prev: bone positions and rotations one frame earlier, for momentum. e: the punch. mode: 'out' | 'hurt' | 'body'
  constructor(rig, prev, dt, e, mode, seed = Math.random()) {
    this.rig = rig; this.mode = mode; this.t = 0; this.acc = 0; this.seed = seed; this.rise = -1; this.w = 1; this.thuds = []; const J = (n) => (n.startsWith('glove.') ? new V(...rig.model.meta.fingers[n.slice(6)]) : rig.rest[rig.ix[n]]), W = (this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })); W.timestep = H; W.numSolverIterations = 10
    const fix = (d, x, y, z, f = 0.95) => W.createCollider(d.setFriction(f).setRestitution(0.08).setCollisionGroups(0x0001_0002), W.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z)))
    fix(RAPIER.ColliderDesc.cuboid(3.62, 0.5, 3.62), 0, -0.5, 0); fix(RAPIER.ColliderDesc.cuboid(12, 0.5, 12), 0, -1.62, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) fix(RAPIER.ColliderDesc.cylinder(0.8, 0.2), a * (RING + 0.08), 0.85, b * (RING + 0.08), 0.4)
    this.b = {}; this.j = []
    for (const [n, [bone, par, mass, end, r, kind, lim]] of Object.entries(BODY)) {
      const i = rig.ix[bone], q = rig.W[i], p = rig.P[i], rb = W.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }).setLinearDamping(0.12).setAngularDamping(0.9).setCcdEnabled(true)), o = J(bone)
      const E = Array.isArray(end) ? new V(...end) : end ? J(end).clone().sub(o) : new V(), A = new V(); let col
      if (n === 'pelvis') col = RAPIER.ColliderDesc.capsule(0.075, r).setRotation(quat(new V(1, 0, 0))).setTranslation(0, -0.02, 0.05); else if (n === 'chest') col = RAPIER.ColliderDesc.capsule(0.09, r).setRotation(quat(new V(1, 0, 0))).setTranslation(0, 0.12, 0.045); else if (n === 'belly') col = RAPIER.ColliderDesc.capsule(0.05, r).setRotation(quat(new V(1, 0, 0))).setTranslation(0, 0.06, 0.05)
      else { const L = E.length(), h = Math.max(0.01, n.startsWith('foot') ? L / 2 : L / 2 - r * 0.3); A.copy(E).multiplyScalar(0.5); col = RAPIER.ColliderDesc.capsule(h, r).setRotation(quat(E.clone().normalize())).setTranslation(A.x, A.y, A.z) }
      // limbs collide with the canvas and the trunk, but not with each other's joints
      W.createCollider(col.setMass(mass).setFriction(n.startsWith('foot') ? 1.15 : 0.75).setRestitution(0.05).setCollisionGroups(0x0002_0001), rb)
      if (prev) { const pp = prev.P[i], v = p.clone().sub(pp).divideScalar(dt).clampLength(0, 4), dq = q.clone().multiply(prev.W[i].clone().invert()); if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w); const s = Math.hypot(dq.x, dq.y, dq.z), a = 2 * Math.atan2(s, dq.w), k = s > 1e-5 ? Math.min(12, a / dt) / s : 0; rb.setLinvel(v, true); rb.setAngvel({ x: dq.x * k, y: dq.y * k, z: dq.z * k }, true) }
      this.b[n] = rb; rb.userData = { n, lim, kind }
      if (par) {
        const P = this.b[par], pj = J(BODY[par][0]), a1 = o.clone().sub(pj), zero = { x: 0, y: 0, z: 0 }; let jd
        if (kind === 'ball') jd = RAPIER.JointData.spherical(a1, zero); else { let ax, lo, hi; if (kind === 'knee') { ax = new V(1, 0, 0); lo = 0.04; hi = 2.45 } else { const s = n.slice(-1), ua = J(`lowerarm01.${s}`).clone().sub(J(`upperarm01.${s}`)).normalize(), fa = J(`wrist.${s}`).clone().sub(J(`lowerarm01.${s}`)).normalize(); ax = ua.clone().cross(fa).normalize(); const f = Math.acos(ua.dot(fa)); lo = 0.08 - f; hi = 2.45 - f } jd = RAPIER.JointData.revolute(a1, zero, ax); jd.limitsEnabled = true; jd.limits = [lo, hi]; this.ax ??= {}; this.ax[n] = ax }
        W.createImpulseJoint(jd, P, rb, true); const rel = q.clone(); rel.premultiply(rig.W[rig.ix[BODY[par][0]]].clone().invert()); this.j.push({ n, a: P, b: rb, rel, kind, lim: lim ?? 9, I: Math.min(mass, BODY[par][2]) * (n === 'belly' || n === 'chest' ? 0.05 : n.startsWith('thigh') ? 0.05 : n === 'head' ? 0.018 : 0.012) })
      }
    }
    // remember how each bone sat relative to its driving body, so the change-over is invisible
    this.map = Object.entries(DRIVE).map(([bn, n]) => { const i = rig.ix[bn]; return { i, n, rel: rig.W[rig.ix[BODY[n][0]]].clone().invert().multiply(rig.W[i]) } })
    if (e) { const k = Math.min(5.5, e.force / 1000), d = new V(...e.dir), T = e.target === 'head' ? this.b.head : this.b.belly, J2 = d.clone().multiplyScalar(k * (e.target === 'head' ? 6.4 : 11)); if (e.kind !== 'upper') J2.y *= 0.4; T.applyImpulseAtPoint(J2, { x: e.point[0], y: e.point[1], z: e.point[2] }, true); this.b.chest.applyImpulse(d.clone().multiplyScalar(k * 7), true) }
  }
  // how much each part is still trying, at time t after the blow
  effort(n) {
    const t = this.t, m = this.mode, r = this.seed, leg = /thigh|shin|foot/.test(n), wake = this.waking ?? 0
    let k = m === 'out' ? (t < 0.12 ? 0.55 : 0.05) : m === 'body' ? (leg ? 0.75 * Math.exp(-t * 2.1) + 0.1 : 0.62) : leg ? 0.95 * Math.exp(-t * (2 + 3.4 * r)) + 0.05 : 0.5 * Math.exp(-t * (0.7 + r)) + 0.12
    if (n === (r > 0.5 ? 'thighL' : 'thighR') && m === 'hurt') k *= 0.45; return Math.max(k, wake * (n === 'head' ? 0.7 : leg ? 0.12 : 0.3))
  }
  goal(j) { // body shots fold the man over the pain; otherwise he clings to the stance he had
    if (this.mode === 'body') { const u = sm(this.t / 0.5), q = new Q(); if (/belly|chest/.test(j.n)) return j.rel.clone().slerp(q.setFromAxisAngle(new V(1, 0, 0), 0.42), u); if (j.n.startsWith('thigh')) return j.rel.clone().slerp(q.setFromAxisAngle(new V(1, 0, 0), -1.35), u); if (j.n.startsWith('shin')) return j.rel.clone().slerp(q.setFromAxisAngle(new V(1, 0, 0), 1.5), u); if (j.n === 'head') return j.rel.clone().slerp(q.setFromAxisAngle(new V(1, 0, 0), 0.4), u) } return j.rel
  }
  step() {
    const W = this.world, qa = new Q(), qb = new Q(), e = new Q(), t = new V()
    for (const b of Object.values(this.b)) b.resetTorques(false), b.resetForces(false)
    for (const j of this.j) {
      const A = j.a.rotation(), B = j.b.rotation(), k = this.effort(j.n); qa.set(A.x, A.y, A.z, A.w); qb.set(B.x, B.y, B.z, B.w); const wa = j.a.angvel(), wb = j.b.angvel(), w = 15, base = 0.04
      e.copy(qa).multiply(this.goal(j)).multiply(qb.clone().invert()); if (e.w < 0) e.set(-e.x, -e.y, -e.z, -e.w); const s = Math.hypot(e.x, e.y, e.z), ang = 2 * Math.atan2(s, e.w); if (s > 1e-5) t.set(e.x, e.y, e.z).multiplyScalar((ang / s) * w * w * k * j.I); else t.set(0, 0, 0)
      const d = 2 * w * j.I * (0.35 * Math.sqrt(k) + base); t.x += (wa.x - wb.x) * d; t.y += (wa.y - wb.y) * d; t.z += (wa.z - wb.z) * d
      if (j.kind === 'ball') { // ligaments
        e.copy(qa).multiply(qb.clone().invert()); if (e.w < 0) e.set(-e.x, -e.y, -e.z, -e.w); const s2 = Math.hypot(e.x, e.y, e.z), a2 = 2 * Math.atan2(s2, e.w), over = a2 - j.lim; if (over > 0) { const f = (Math.min(over, 0.6) * 900 * j.I) / s2; t.x += e.x * f; t.y += e.y * f; t.z += e.z * f; t.x += (wa.x - wb.x) * j.I * 14; t.y += (wa.y - wb.y) * j.I * 14; t.z += (wa.z - wb.z) * j.I * 14 } }
      j.b.addTorque(t, true); j.a.addTorque(t.negate(), true)
    }
    // the ropes catch and throw back
    for (const [n, b] of Object.entries(this.b)) { const p = b.translation(), v = b.linvel(); if (p.y < 0.24 || p.y > 1.6) continue; for (const a of ['x', 'z']) { const over = Math.abs(p[a]) + BODY[n][4] - RING; if (over > 0) { const s = Math.sign(p[a]), f = -(over * 1500 + over * over * 5200) - Math.max(0, v[a] * s) * 45; b.addForce({ x: a === 'x' ? s * f : -v.x * 6, y: -v.y * 9, z: a === 'z' ? s * f : -v.z * 6 }, true); this.onRope = true } } }
    const vy = this.b.head.linvel().y, cy = this.b.pelvis.linvel().y, hy = this.b.head.translation().y, py = this.b.pelvis.translation().y; W.step()
    if (!this.hitP && py < 0.22 && cy < -0.7) { this.hitP = true; this.thuds.push({ v: -cy, what: 'body', x: this.b.pelvis.translation().x, z: this.b.pelvis.translation().z }) } if (!this.hitH && hy < 0.17 && vy < -0.6) { this.hitH = true; this.thuds.push({ v: -vy, what: 'head', x: this.b.head.translation().x, z: this.b.head.translation().z }) }
  }
  get pos() { return this.b.pelvis.translation() }
  still() { return Object.values(this.b).every((b) => { const v = b.linvel(); return Math.hypot(v.x, v.y, v.z) < 0.08 }) }
  getUp() { if (this.rise < 0) this.rise = 0 }
  apply(rig, dt) {
    this.t += dt; if (this.rise < 0) { this.acc += Math.min(dt, 0.05); while (this.acc >= H) { this.step(); this.acc -= H } } else this.rise += dt
    this.w = this.rise < 0 ? 1 : 1 - sm(this.rise / 1.25); if (this.w <= 0) return true
    const q = new Q(), p = this.b.pelvis.translation(), r = rig.P[rig.ix.root]; r.lerp(new V(p.x, p.y, p.z), this.w)
    for (const m of this.map) { const R = this.b[m.n].rotation(); q.set(R.x, R.y, R.z, R.w).multiply(m.rel); if (this.w >= 1) rig.W[m.i].copy(q); else rig.W[m.i].slerp(q, this.w) } for (const n of ['neck02', 'neck03']) { const a = rig.ix[n], t = n === 'neck02' ? 0.4 : 0.75; rig.W[a].copy(rig.W[rig.ix.spine01]).slerp(rig.W[rig.ix.head], t) }
    for (const s of ['L', 'R']) rig.mid[s][1].copy(rig.W[rig.ix[`lowerarm01.${s}`]]).slerp(rig.W[rig.ix[`wrist.${s}`]], 0.5); rig.fk(); rig.write(); return false
  }
  dispose() { this.world.free() }
}
const quat = (dir) => { const q = new Q().setFromUnitVectors(new V(0, 1, 0), dir); return { x: q.x, y: q.y, z: q.z, w: q.w } }
