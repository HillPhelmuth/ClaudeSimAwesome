// Crash poses: a small rope-and-stick body (Rapier) thrown with the rider's real speed, colliding with the hill beneath it.
// The simulation still decides where the rider ends up; this only decides how they get there limb by limb.
import * as THREE from 'three'
import { clamp, smooth } from '../sim/noise.js'

let R = null; export const loadPhysics = async () => { if (!R) { const m = await import('@dimforge/rapier3d-compat'); await m.default.init(); R = m.default } return R }
const PARTS = [ // name, from joint, to joint, radius, mass, parent, joint type
  ['hips', 'root', 'spine04', 0.13, 14, null], ['chest', 'spine03', 'neck01', 0.15, 22, 'hips'], ['head', 'head', null, 0.125, 5.5, 'chest'],
  ...['L', 'R'].flatMap((s) => [[`ua${s}`, `upperarm01.${s}`, `lowerarm01.${s}`, 0.055, 2.4, 'chest'], [`la${s}`, `lowerarm01.${s}`, `wrist.${s}`, 0.048, 1.8, `ua${s}`], [`ul${s}`, `upperleg01.${s}`, `lowerleg01.${s}`, 0.085, 8, 'hips'], [`ll${s}`, `lowerleg01.${s}`, `foot.${s}`, 0.07, 4.5, `ul${s}`]]),
]
const V = () => new THREE.Vector3(), q0 = new THREE.Quaternion(), v0 = V()
export class Tumble {
  constructor(view, terrain) { this.view = view; this.T = terrain; this.on = false }
  start(s) {
    if (!R) return false; this.stop(); const rig = this.view.rig, W = (this.world = new R.World({ x: 0, y: -9.81, z: 0 })); W.timestep = 1 / 90; W.numSolverIterations = 6; this.o = V().set(...s.p); this.parts = {}; const id = rig.id, vel = s.v
    const w = [(Math.random() - 0.5) * 4, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 4], h = Math.hypot(vel[0], vel[2]) || 1, sp = clamp(h * 0.55, 1, 9); w[0] += (vel[2] / h) * sp; w[2] -= (vel[0] / h) * sp
    for (const [n, a, b, r, m, par] of PARTS) {
      const pa = rig.X[id[a]].clone().sub(this.o), pb = b ? rig.X[id[b]].clone().sub(this.o) : pa.clone().add(V().set(0, 0.12, 0).applyQuaternion(rig.Q[id[a]])), c = pa.clone().add(pb).multiplyScalar(0.5), half = Math.max(0.02, pa.distanceTo(pb) / 2 - r * 0.4), bq = rig.Q[id[a]].clone(); const body = W.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(c.x, c.y, c.z).setRotation(bq).setLinvel(vel[0], vel[1], vel[2]).setAngvel({ x: w[0], y: w[1], z: w[2] }).setLinearDamping(0.05).setAngularDamping(0.9))
      const dir = pb.clone().sub(pa).normalize().applyQuaternion(bq.clone().invert()), cq = q0.clone().setFromUnitVectors(V().set(0, 1, 0), dir); W.createCollider(R.ColliderDesc.capsule(half, r).setRotation(cq).setMass(m).setFriction(0.5).setRestitution(0.05).setCollisionGroups(0x00020001), body); const P = { body, a: pa.clone().sub(c).applyQuaternion(bq.clone().invert()), n, r, half }; this.parts[n] = P
      if (par) { const Q = this.parts[par], pc = V().copy(Q.body.translation()), pq = q0.clone().copy(Q.body.rotation()).invert(), an = pa.clone().sub(pc).applyQuaternion(pq); let j; if (/^l[al]/.test(n)) { const ax = V().set(1, 0, 0); j = R.JointData.revolute(an, P.a, ax); j.limitsEnabled = true; j.limits = n[1] === 'l' ? [-0.05, 2.2] : [-2.3, 0.05] } else j = R.JointData.spherical(an, P.a); j = W.createImpulseJoint(j, Q.body, body, true); P.joint = j; P.rel = pq.clone().multiply(bq) }
    }
    // a patch of hill that follows the body
    this.ground = W.createRigidBody(R.RigidBodyDesc.fixed()); this.gc = null; this.gx = 1e9; this.on = true; this.acc = 0; this.bq = this.view.poser.boardQ.clone(); this.feet = { L: rig.Q[id['foot.L']].clone(), R: rig.Q[id['foot.R']].clone() }; const mid = this.legs(); this.brel = q0.clone().copy(this.parts.llL.body.rotation()).invert().multiply(this.bq); void mid; return true
  }
  legs() { const f = (s) => { const P = this.parts[`ll${s}`], t = P.body.translation(), q = P.body.rotation(); return V().copy(P.a).negate().applyQuaternion(q0.copy(q)).add(t) }; return [f('L'), f('R')] }
  patch(x, z) {
    if (Math.hypot(x - this.gx, z - this.gz) < 2.5) return; this.gx = x; this.gz = z; if (this.gc) this.world.removeCollider(this.gc, false); const n = 20, s = 12, vs = new Float32Array((n + 1) ** 2 * 3), idx = new Uint32Array(n * n * 6); let k = 0; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const a = x + (i / n - 0.5) * s, b = z + (j / n - 0.5) * s, y = this.T.height(a + this.o.x, b + this.o.z) - 0.06; vs[k++] = a; vs[k++] = y - this.o.y; vs[k++] = b } k = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = i + j * (n + 1); idx[k++] = a; idx[k++] = a + n + 1; idx[k++] = a + 1; idx[k++] = a + 1; idx[k++] = a + n + 1; idx[k++] = a + n + 2 }
    this.gc = this.world.createCollider(R.ColliderDesc.trimesh(vs, idx).setFriction(0.35).setCollisionGroups(0x00010002), this.ground)
  }
  stop() { if (this.world) { this.world.free(); this.world = null } this.on = false }
  update(s, dt) {
    const W = this.world, H = this.parts.hips, rig = this.view.rig, id = rig.id; this.acc = Math.min(this.acc + dt, 0.05); const c = V().set(s.p[0] - this.o.x, s.p[1] - this.o.y + 0.25, s.p[2] - this.o.z); this.patch(c.x, c.z)
    while (this.acc >= 1 / 90) {
      this.acc -= 1 / 90; const t = H.body.translation(), v = H.body.linvel(), e = V().set(c.x - t.x, c.y - t.y, c.z - t.z), far = e.length() // keep the tumbling body with the simulated one
      const k = far > 2.5 ? 14 : 5; for (const P of Object.values(this.parts)) { const b = P.body, l = b.linvel(); b.setLinvel({ x: l.x + (s.v[0] - v.x + e.x * k) * 0.09, y: l.y + e.y * k * 0.03, z: l.z + (s.v[2] - v.z + e.z * k) * 0.09 }, true); if (P.joint && !/^l/.test(P.n)) { /* muscles: pull each limb gently back towards how it was held */ const pq = q0.clone().copy(this.parts[PARTS.find((q) => q[0] === P.n)[5]].body.rotation()), want = pq.multiply(P.rel), d = want.multiply(q0.clone().copy(b.rotation()).invert()); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w); const a = 1.6 * (P.n === 'head' || P.n === 'chest' ? 2 : 1), w = b.angvel(); b.setAngvel({ x: w.x + d.x * a - w.x * 0.03, y: w.y + d.y * a - w.y * 0.03, z: w.z + d.z * a - w.z * 0.03 }, true) } } W.step()
    }
    // hand the shapes back to the skeleton
    const set = (n, bones) => { const b = this.parts[n].body, q = q0.clone().copy(b.rotation()); bones.forEach((x) => rig.set(x, q)) }, hq = q0.clone().copy(H.body.rotation()), cq = q0.clone().copy(this.parts.chest.body.rotation()), dq = q0.clone().copy(this.parts.head.body.rotation()); const root = V().copy(H.a).applyQuaternion(hq).add(H.body.translation()).add(this.o); rig.X[0].copy(root); rig.Q[0].copy(hq); for (const x of ['pelvis.L', 'pelvis.R']) rig.set(x, hq); ['spine05', 'spine04', 'spine03', 'spine02', 'spine01'].forEach((b, i) => rig.set(b, q0.clone().copy(hq).slerp(cq, [0.1, 0.35, 0.7, 0.9, 1][i]))); ['neck01', 'neck02', 'neck03', 'head'].forEach((b, i) => rig.set(b, q0.clone().copy(cq).slerp(dq, [0.2, 0.45, 0.75, 1][i])))
    for (const x of ['L', 'R']) { rig.set(`clavicle.${x}`, cq); rig.set(`shoulder01.${x}`, cq); set(`ua${x}`, [`upperarm01.${x}`, `upperarm02.${x}`]); set(`la${x}`, [`lowerarm01.${x}`, `lowerarm02.${x}`, `wrist.${x}`]); set(`ul${x}`, [`upperleg01.${x}`, `upperleg02.${x}`]); set(`ll${x}`, [`lowerleg01.${x}`, `lowerleg02.${x}`]) }
    // the board stays strapped between both feet
    const p = this.view.poser, a = rig.place('foot.L').clone(), b = rig.place('foot.R').clone(), al = b.clone().sub(a); const front = p.goofy ? 1 : -1; al.multiplyScalar(front).normalize(); const sh = V().set(0, -1, 0).applyQuaternion(q0.copy(rig.Q[id['lowerleg01.L']])).add(V().set(0, -1, 0).applyQuaternion(q0.copy(rig.Q[id['lowerleg01.R']]))).multiplyScalar(-0.5), up = sh.addScaledVector(al, -sh.dot(al)); if (up.lengthSq() < 0.05) up.set(0, 1, 0).addScaledVector(al, -al.y); up.normalize(); const x = V().crossVectors(up, al), bq = q0.clone().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, al)); p.boardQ.slerp(bq, 1 - Math.exp(-18 * dt)); p.boardP.copy(a).add(b).multiplyScalar(0.5).addScaledVector(up, -0.14); const T = this.T.height(p.boardP.x, p.boardP.z); if (p.boardP.y < T - 0.05) p.boardP.y = T - 0.05
    const toe = V().set(p.goofy ? 1 : -1, 0, 0).applyQuaternion(p.boardQ); for (const f of ['L', 'R']) { const d = rig.meta.footDir[f], yaw = Math.atan2(d[0], d[2]); const m = new THREE.Matrix4().makeBasis(V().crossVectors(up, toe), up, toe); rig.set(`foot.${f}`, q0.clone().setFromRotationMatrix(m).multiply(q0.setFromAxisAngle(v0.set(0, 1, 0), -yaw))) } p.first = false
  }
}
export { smooth }
