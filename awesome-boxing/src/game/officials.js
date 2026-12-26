// The referee, cornermen and announcer: where they stand and what their hands do.
import * as THREE from 'three'
import { standing } from '../anim/rig.js'
import { CROUCH } from './corner.js'
const V = THREE.Vector3, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
export class Officials {
  constructor(stage) { this.s = stage; this.t = 0; this.p = stage.people; this.tools = {}; this.moving = {}; this.turning = {}; const mk = (n, ...m) => { const g = new THREE.Group(); g.add(...m); g.visible = false; stage.scene.add(g); this.tools[n] = g }, me = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; return o }, steel = new THREE.MeshStandardMaterial({ color: 0xd4d8de, metalness: 0.55, roughness: 0.3 }), black = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.5 })
    mk('enswell', me(new THREE.BoxGeometry(0.046, 0.034, 0.01), steel), me(new THREE.CapsuleGeometry(0.008, 0.07, 4, 12).rotateZ(Math.PI / 2), black, 0.045, 0, -0.014)); const ice = new THREE.MeshPhysicalMaterial({ color: 0xbfd4e6, roughness: 0.25, transmission: 0, clearcoat: 1, clearcoatRoughness: 0.15 }), bag = new THREE.SphereGeometry(0.056, 28, 20), P = bag.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), n = 1 + 0.12 * Math.sin(x * 130) * Math.sin(y * 150 + 1) * Math.cos(z * 120); P.setXYZ(i, x * n, y * n * 0.85, z * n * 0.6) } bag.computeVertexNormals(); mk('ice', me(bag, ice), me(new THREE.CylinderGeometry(0.02, 0.03, 0.03, 16), new THREE.MeshStandardMaterial({ color: 0x2b5fb8, roughness: 0.4 }), 0, 0.05, -0.02))
    const cotton = new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 1 }), stick = new THREE.MeshStandardMaterial({ color: 0xd9c39a, roughness: 0.8 }); mk('vaseline', me(new THREE.CapsuleGeometry(0.0055, 0.016, 4, 10).rotateX(Math.PI / 2), cotton), me(new THREE.CylinderGeometry(0.0015, 0.0015, 0.13, 6).rotateX(Math.PI / 2), stick, 0, 0, -0.07))
    const sp = new THREE.MeshStandardMaterial({ color: 0xb08f3c, roughness: 1 }), sg = new THREE.SphereGeometry(0.05, 40, 28), Q = sg.attributes.position; for (let i = 0; i < Q.count; i++) { const f = (v) => Math.sign(v) * Math.abs(v / 0.05) ** 0.6 * 0.05, x = f(Q.getX(i)), y = f(Q.getY(i)), z = f(Q.getZ(i)), h = 1 + 0.035 * Math.sin(x * 420 + y * 90) * Math.sin(y * 510) * Math.sin(z * 460 + x * 70); Q.setXYZ(i, x * 0.88 * h, y * 0.6 * h, z * 0.4 * h) } sg.computeVertexNormals(); mk('water', me(sg, sp)); const mic = (this.mic = new THREE.Group()); mic.add(me(new THREE.CylinderGeometry(0.012, 0.009, 0.15, 14), black), me(new THREE.SphereGeometry(0.021, 16, 12), steel, 0, 0.085, 0)); mic.visible = false; stage.scene.add(mic) }
  show(n, on) { this.p[n].model.group.visible = on }
  hideAll() { for (const n in this.p) this.show(n, false); for (const t of Object.values(this.tools)) t.visible = false; this.mic.visible = false }
  put(n, x, z, yaw) { const b = this.p[n].body; Object.assign(b, { x, z, vx: 0, vz: 0, yaw }); const r = this.p[n].rig; r.first = true; r.pose = standing(); this.moving[n] = false }
  // Walk somewhere and stop there. Small errors are left alone: people do not shuffle after every centimetre.
  go(n, x, z, face, dt, max = 1.5, slack = 0.5) {
    const b = this.p[n].body, dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz), k = Math.min(1, dt * 5); if (d > slack) this.moving[n] = true; if (d < 0.07) this.moving[n] = false
    const sp = this.moving[n] ? Math.min(max, 0.35 + d * 1.6) : 0; b.vx += ((d > 0.01 ? dx / d : 0) * sp - b.vx) * k; b.vz += ((d > 0.01 ? dz / d : 0) * sp - b.vz) * k; b.x += b.vx * dt; b.z += b.vz * dt
    const turn = wrap(Math.atan2(face.x - b.x, face.z - b.z) - b.yaw); if (Math.abs(turn) > 0.3) this.turning[n] = true; if (Math.abs(turn) < 0.05) this.turning[n] = false; if (this.turning[n] || this.moving[n]) b.yaw += turn * Math.min(1, dt * 4)
  }
  // Hands: a target in front of the body ([side, height, forward]), or null to let that arm hang.
  hands(n, L, R, dt, rate = 6, back = [0.9, 0.3, 0.1], pole = [0.2, -1, -0.35]) { const p = this.p[n].rig.pose, a = p.arms, k = Math.min(1, dt * rate); p.hang ??= { L: 1, R: 1 }; for (const [s, g] of [['L', L], ['R', R]]) { p.hang[s] = g ? 0 : 1; if (g) for (let i = 0; i < 3; i++) a[s][i] += (g[i] - a[s][i]) * k } a.back = back; a.pole = pole }
  referee(dt, fight, camAz) {
    this.t += dt; const [a, b] = fight.f, mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, body = this.p.referee.body, rig = this.p.referee.rig, r = this.stopping ? null : fight.phase
    if (r === 'down') { const o = fight.f[fight.downed], g = this.s.actors[o.id].rig.P[this.s.actors[o.id].rig.ix.spine04], ang = Math.atan2(body.x - g.x, body.z - g.z); this.go('referee', clamp(g.x + Math.sin(ang) * 1.05, -2.3, 2.3), clamp(g.z + Math.cos(ang) * 1.05, -2.3, 2.3), g, dt, 2.2, 0.25); const beat = fight.countT > 0 ? Math.max(0, 1 - (fight.countT % 1) * 2.2) : 0; this.hands('referee', null, [-0.2, 1.05 + 0.62 * (1 - beat), 0.34 + 0.18 * beat], dt, 14, [0.2, 1, 0.3]); rig.pose.lookAt = new V(g.x, 0.4, g.z); return }
    // keep the triangle: off to the side, opposite the main camera, never between the boxers
    const line = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2, s = Math.cos(line - camAz) > 0 ? 1 : -1, clinch = a.clinch > 0, gap = Math.hypot(a.x - b.x, a.z - b.z); this.flank ??= 1; const off = (f) => line + (s > 0 ? Math.PI : 0) + f * 0.85, spot = (f) => [mx + Math.sin(off(f)) * (clinch ? 0.95 : 1.9), mz + Math.cos(off(f)) * (clinch ? 0.95 : 1.9)], cost = (f) => { const [x, z] = spot(f); return Math.hypot(x - body.x, z - body.z) + 2 * Math.max(0, Math.max(Math.abs(x), Math.abs(z)) - 2.35) }
    if (cost(-this.flank) < cost(this.flank) - 0.8) this.flank *= -1; let [x, z] = spot(this.flank); const over = Math.max(Math.abs(x), Math.abs(z)) / 2.4; if (over > 1) { x /= over; z /= over }
    this.go('referee', x, z, { x: mx, z: mz }, dt, 1.7, clinch ? 0.2 : 0.6); rig.pose.lookAt = new V(mx, 1.4, mz)
    // hands come up only when there is something to do; the rest of the time they stay down
    this.alert = Math.max(0, (this.alert ?? 0) - dt); if (gap < 0.82 && !clinch) this.alert = 1.1
    if (this.stopping) { const w = Math.sin(this.t * 7); this.go('referee', mx, mz, { x: mx + Math.sin(camAz) * 3, z: mz + Math.cos(camAz) * 3 }, dt, 2.2); this.hands('referee', [0.3 + 0.26 * w, 1.72, 0.26], [-0.3 - 0.26 * w, 1.72, 0.26], dt, 12, [0, 0, -1]) } else if (clinch) this.hands('referee', [0.14, 1.3, 0.48], [-0.14, 1.3, 0.48], dt, 6, [0.6, 0.6, 0]); else if (this.alert > 0) this.hands('referee', null, [-0.17, 1.12, 0.3], dt, 4, [0.8, 0.5, 0]); else this.hands('referee', null, null, dt)
  }
  // Introductions. `who`: -1 while welcoming the crowd, else the boxer being named.
  announce(dt, who, bodies, t) {
    this.t += dt; const P = this.p.announcer, h = P.rig.P[P.rig.ix.head], b = P.body, tgt = who < 0 ? null : bodies[who]
    // free hand: down at his side, a small open-palm gesture now and then, and a long arm towards the boxer he names
    const beat = Math.sin(t * 1.05 + 0.4) > 0.72; let L = beat && who < 0 ? [0.3, 1.08, 0.3] : null; if (tgt && t > 1.1 && t < 3.9) { const dx = tgt.x - b.x, dz = tgt.z - b.z, l = Math.hypot(dx, dz), c = Math.cos(b.yaw), s = Math.sin(b.yaw), x = (dx * c - dz * s) / l, z = (dx * s + dz * c) / l; L = [Math.max(0.1, x * 0.62), 1.34, Math.max(0.05, z * 0.62)] }
    this.hands('announcer', L, [-0.02, 1.4, 0.21], dt, 4.5, [0.8, 0.35, 0.5], [0.28, -1, -0.1]); const want = tgt ? Math.atan2(tgt.x - b.x, tgt.z - b.z) * 0.35 : 0; b.yaw += wrap(want - b.yaw) * Math.min(1, dt * 1.5)
    P.rig.pose.lookAt = tgt && t > 1.1 ? new V(tgt.x, 1.55, tgt.z) : new V(b.x + Math.sin(this.t * 0.35) * 1.4, 1.62, b.z + 4)
    const w = P.rig.P[P.rig.ix['wrist.R']], d = h.clone().sub(w); this.mic.visible = true; this.mic.position.copy(w).addScaledVector(d, 0.42); this.mic.quaternion.setFromUnitVectors(new V(0, 1, 0), d.normalize())
  }
  // Waiting around, each in his own way. `cue` is 1 while his boxer is being introduced.
  wait(dt, cue) {
    const R = this.p.cornerRed, B = this.p.cornerBlue, clap = (k, r) => { const c = 0.045 + 0.05 * Math.abs(Math.sin(this.t * r)); return [k * c, 1.2, 0.34] }
    if (cue === 0) this.hands('cornerRed', clap(1, 8.3), clap(-1, 8.3), dt, 16, [1, 0, 0.1]); else this.hands('cornerRed', [0.035, 0.94, 0.2], [-0.035, 0.96, 0.22], dt, 4, [0.35, 0.3, 1], [0.35, -1, -0.5])
    if (cue === 1) this.hands('cornerBlue', clap(1, 6.9), clap(-1, 6.9), dt, 16, [1, 0, 0.1]); else this.hands('cornerBlue', null, null, dt); this.hands('referee', [0.05, 0.98, -0.16], [-0.05, 0.96, -0.17], dt, 4, [-0.2, 0.2, -1], [0.7, -0.6, -0.5])
    R.rig.pose.lookAt = B.rig.pose.lookAt = this.p.referee.rig.pose.lookAt = null
  }
  // the cutman leans in and his hand carries the tool to a point on the face (world space), pressing along n
  treat(dt, who, actor, yaw, tool, at, n, free = null) {
    // he works at eye level, down on his haunches; the camera never sees the canvas here, so the crouch is a lowered body
    const low = -CROUCH, lead = free ? 0.6 : 0.5, front = free ? 0.27 : 0.42; this.p[who].model.group.position.y = low
    const b = this.p[who].body, side = 1, c = Math.cos(yaw), s = Math.sin(yaw), x = actor.x + (side * lead) * c + front * s, z = actor.z - (side * lead) * s + front * c; Object.assign(b, { x, z, vx: 0, vz: 0, yaw: Math.atan2(actor.x - x, actor.z - z) }); const rig = this.p[who].rig; rig.pose.lookAt = (at ? at.clone() : new V(actor.x, 1.2, actor.z)).setY((at?.y ?? 1.22) - low); for (const k in this.tools) this.tools[k].visible = k === tool && !!at
    if (at && tool) { const T = this.tools[tool]; T.position.copy(at).addScaledVector(n, tool === 'ice' ? 0.03 : tool === 'water' ? 0.016 : 0.007); { const to = rig.P[rig.ix['upperarm01.R']].clone().add(new V(0, low, 0)).sub(at).normalize(), z = tool === 'vaseline' ? to.clone().multiplyScalar(-0.8).addScaledVector(n, -0.6).normalize() : n.clone().negate(), x = tool === 'enswell' ? to.clone().addScaledVector(z, -to.dot(z)).normalize() : new V(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x); T.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); } const sh = rig.P[rig.ix['upperarm01.R']].clone().add(new V(0, low, 0)), back = sh.clone().sub(at).normalize(), grip = at.clone().addScaledVector(n, tool === 'vaseline' ? 0.06 : tool === 'enswell' ? 0.035 : 0.05).addScaledVector(back, tool === 'ice' || tool === 'water' ? 0.075 : 0.085); const dx = grip.x - b.x, dz = grip.z - b.z, cc = Math.cos(b.yaw), ss = Math.sin(b.yaw), l = [dx * cc - dz * ss, grip.y - low, dx * ss + dz * cc]; this.hands(who, free ?? [0.16, 1.02, 0.3], l, dt, 26, [0.2, 0.3, 1]) } else this.hands(who, free, [-0.14, 1.02, 0.28], dt, 7, [0.6, 0.6, 0.2])
  }
}
