// Turns what the board and body mass are doing into a riding pose: feet locked in the bindings, knees soaking up terrain,
// hips and chest counter-balancing, hands reaching for the board, the snow or balance.
import * as THREE from 'three'
import { clamp, damp, lerp, smooth } from '../sim/noise.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), M = new THREE.Matrix4(), a1 = V(), a2 = V(), a3 = V(), q1 = Q(), UP = V(0, 1, 0)
// rotation whose z axis is `f` and whose y axis leans to `u`
const aim = (f, u, out) => { a3.copy(f).normalize(); a1.crossVectors(u, a3); if (a1.lengthSq() < 1e-8) a1.set(1, 0, 0); a1.normalize(); a2.crossVectors(a3, a1); return out.setFromRotationMatrix(M.makeBasis(a1, a2, a3)) }
const basis = (d, h, out) => { a1.copy(d).normalize(); a2.copy(h).addScaledVector(a1, -h.dot(a1)); if (a2.lengthSq() < 1e-8) a2.set(a1.y, -a1.x, 0); a2.normalize(); a3.crossVectors(a1, a2); return out.setFromRotationMatrix(M.makeBasis(a1, a2, a3)) }

export class Rig {
  constructor(meta) {
    this.meta = meta; this.names = Object.keys(meta.joints); this.id = Object.fromEntries(this.names.map((n, i) => [n, i])); this.rest = this.names.map((n) => V(...meta.joints[n])); this.parent = this.names.map((n) => (meta.parents[n] ? this.id[meta.parents[n]] : -1)); this.off = this.rest.map((r, i) => (this.parent[i] < 0 ? r.clone() : r.clone().sub(this.rest[this.parent[i]])))
    this.X = this.rest.map((r) => r.clone()); this.Q = this.rest.map(() => Q()); this.matrices = new Float32Array(this.names.length * 16)
  }
  // world position of a joint from its parent's current rotation
  place(n) { const i = typeof n === 'string' ? this.id[n] : n, p = this.parent[i]; if (p >= 0) this.X[i].copy(this.off[i]).applyQuaternion(this.Q[p]).add(this.X[p]); return this.X[i] }
  set(n, q) { this.place(n); this.Q[this.id[n]].copy(q) }
  // skinning matrices relative to an origin near the rider, which keeps precision far from the world's centre
  write(o) { const m = this.matrices, r = V(); for (let i = 0; i < this.names.length; i++) { r.copy(this.rest[i]).applyQuaternion(this.Q[i]); M.makeRotationFromQuaternion(this.Q[i]); M.setPosition(this.X[i].x - r.x - o.x, this.X[i].y - r.y - o.y, this.X[i].z - r.z - o.z); M.toArray(m, i * 16) } return m }
}
// point b between a and c with lengths l1, l2, bending towards `pole`
const bend = (a, c, l1, l2, pole, out) => { const d = V().subVectors(c, a), L = Math.min(d.length(), (l1 + l2) * 0.999), n = d.normalize(), k = clamp((l1 * l1 - l2 * l2 + L * L) / (2 * L), -l1, l1), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)), p = V().copy(pole).addScaledVector(n, -pole.dot(n)); if (p.lengthSq() < 1e-8) p.set(0, 0, 1); p.normalize(); return out.copy(a).addScaledVector(n, k).addScaledVector(p, h) }

export const STANCE = 0.54, DECK = 0.036, FEET = [0.3, -0.12]
// each grab: where the hand goes along the board, which edge (toes 1, heels -1), whose hand, then how the board is tipped and the back arched for it
const HOLD = { Indy: [-0.02, 1, 'b', -0.05, 0], Melon: [0.02, -1, 'f', 0.06, 0.15], Mute: [0.1, 1, 'f', 0.1, 0], Stalefish: [-0.03, -1, 'b', -0.08, 0.2], Method: [0.14, -1, 'f', 0.16, 1], Nose: [0.74, 0.25, 'f', 0.36, 0], Tail: [-0.74, 0.25, 'b', -0.36, 0], Japan: [0.2, 1, 'f', 0.18, 0.7], Crail: [0.6, 0.8, 'b', 0.24, 0], Double: [0, 1, 'x', 0, 0] }, NAMES = Object.keys(HOLD)
export class Poser {
  constructor(rig, o = {}) { this.rig = rig; this.goofy = !!o.goofy; this.style = o.style ?? 0.5; this.hands = [V(), V()]; this.hv = [V(), V()]; this.boardQ = Q(); this.boardP = V(); this.pelvisQ = Q(); this.chestQ = Q(); this.headQ = Q(); this.look = V(0, 0, 1); this.t = Math.random() * 9; this.s = { crouch: 0, open: 0.35, brake: 0, air: 0, twist: 0, press: 0, seat: 0 }; const J = rig.rest, id = rig.id, L = (a, b) => J[id[a]].distanceTo(J[id[b]]); this.len = { ul: L('upperleg01.L', 'lowerleg01.L'), ll: L('lowerleg01.L', 'foot.L'), ua: L('upperarm01.L', 'lowerarm01.L'), la: L('lowerarm01.L', 'wrist.L') }; this.ankle = J[id['foot.L']].y + 0.026; this.first = true; this.bases = {}; this.v0 = V(); this.sv = {}; for (const g of NAMES) this.s[g] = 0 }
  // follows a target like a limb does: eases out of rest and into place, never starting or stopping with a jerk (exact critically damped step)
  ease(n, to, w, dt) { const S = this.s, A = this.sv; if (this.first) { S[n] = to; A[n] = 0; return to } const x = (S[n] ?? to) - to, v = A[n] ?? 0, e = Math.exp(-w * dt), q = (v + w * x) * dt; S[n] = to + (x + q) * e; A[n] = (v - w * q) * e; return S[n] }
  baseOf(a, b, hint) { return (this.bases[a] ??= basis(V().subVectors(this.rig.rest[this.rig.id[b]], this.rig.rest[this.rig.id[a]]), hint, Q()).invert()) }
  // point a whole limb segment (two skin bones) from its joint to the next
  segment(n1, n2, next, to, hint, restHint, twist) { const r = this.rig, inv = this.baseOf(n1, next, restHint); r.place(n1); basis(V().subVectors(to, r.X[r.id[n1]]), hint, q1).multiply(inv); r.Q[r.id[n1]].copy(q1); if (n2) { r.set(n2, q1); if (twist) r.Q[r.id[n2]].copy(q1) } }
  update(s, dt) {
    const R = this.rig, S = this.s, toe = this.goofy ? -1 : 1, D = s.dir || 1, air = s.mode === 'air', rail = s.mode === 'rail', ground = s.mode === 'ground'; this.t += dt; const sp = Math.hypot(...s.v), seat = s.mode === 'seat'
    const q0 = q1.clone().set(...s.q), n = V(0, 1, 0).applyQuaternion(q0), f = V(0, 0, 1).applyQuaternion(q0), rt = V(-1, 0, 0).applyQuaternion(q0), vel = sp > 1 ? V(...s.v).normalize() : f.clone().multiplyScalar(D)
    const k = (x, t, r) => (this.first ? t : damp(x, t, r, dt)), go = (n2, t, w) => this.ease(n2, t, w, dt); go('crouch', clamp((0.9 - s.L) / 0.36), air ? 20 : 34); go('brake', clamp(-(s.point ?? 0)) * (ground ? 1 : 0), 9); go('air', air ? 1 : 0, air ? 9 : 17); go('rail', rail ? 1 : 0, 14); go('press', s.press ?? 0, 10); go('seat', seat && s.L < 0.75 ? 1 : 0, 10); go('twist', s.wind ?? 0, air ? 9 : 12); S.phi = k(S.phi ?? 0, rail ? s.bal[0] * 0.12 : s.phi ?? 0, 30); S.lean = k(S.lean ?? 0, s.lean ?? 0, 16)
    // every grab has its own weight, so changing hands passes through both instead of switching
    const tk = s.tweak ?? 0; let sum = 0, tip = 0, arch = 0; for (const g of NAMES) sum += go(g, s.grab === g ? 1 : 0, s.grab ? 10.5 : 9); for (const g of NAMES) if (S[g] > 0.002) { tip += S[g] * HOLD[g][3]; arch += S[g] * HOLD[g][4] } S.grab = Math.min(1, sum); go('tip', tip * tk, 11); go('arch', arch * tk, 9)
    const wobble = Math.min(1, Math.hypot(...s.bal)); S.flail = this.first ? 0 : damp(S.flail ?? 0, smooth(0.14, 0.62, wobble), smooth(0.14, 0.62, wobble) > (S.flail ?? 0) ? 16 : 2.1, dt); const off = Math.min(1, S.air + S.rail)
    // board
    const phi = S.phi; this.boardQ.copy(q0).multiply(q1.setFromAxisAngle(V(0, 0, 1), phi)); if (S.press) this.boardQ.multiply(q1.setFromAxisAngle(V(1, 0, 0), S.press * 0.2 * D)); if (Math.abs(S.tip) > 0.002) this.boardQ.multiply(q1.setFromAxisAngle(V(1, 0, 0), -S.tip * D)); const bn = V(0, 1, 0).applyQuaternion(this.boardQ), bf = V(0, 0, 1).applyQuaternion(this.boardQ), bt = V(-toe, 0, 0).applyQuaternion(this.boardQ)
    this.boardP.set(...s.p); this.boardP.addScaledVector(n, (Math.abs(Math.sin(phi)) * 0.115 - 0.012 * smooth(0.1, 0.5, Math.abs(phi))) * (1 - off)); if (S.press) this.boardP.addScaledVector(n, Math.abs(S.press) * 0.13)
    // hips: over the feet, dropping back over the heels as the knees fold
    const cr = S.crouch, side = S.lean * toe, U = n.clone().multiplyScalar(Math.cos(S.lean * 0.92)).addScaledVector(rt, Math.sin(S.lean * 0.92)), tf = bt.clone().addScaledVector(U, -bt.dot(U)).normalize(), nose = f.clone().multiplyScalar(D)
    const pel = V(...s.p).addScaledVector(U, Math.max(0.4, s.L - 0.055 - 0.05 * cr)).addScaledVector(tf, -0.05 - 0.17 * cr + 0.13 * clamp(side, -0.5, 1) + 0.03 * S.air - 0.24 * S.seat).addScaledVector(nose, (s.fore ?? 0) * 0.3 * 1 - 0.05 * S.brake * 0 + s.bal[1] * 0.1)
    pel.addScaledVector(rt, clamp(s.bal[0], -1, 1) * 0.15 * (1 - S.air)).addScaledVector(U, -0.05 * S.flail * (1 - S.air)); if (S.arch > 0.002) pel.addScaledVector(tf, 0.16 * S.arch); const open = 0.32 + 0.12 * smooth(6, 18, sp) - 0.25 * clamp(side) + 0.2 * clamp(-side), tw = -S.twist * 0.55 * 1
    const face = (o, u) => tf.clone().multiplyScalar(Math.cos(o)).addScaledVector(nose, Math.sin(o)).applyAxisAngle(U, tw * (u ?? 1)); const upP = U.clone().lerp(n, 0.12).normalize(), fp = face(open, 0.35); upP.applyAxisAngle(V().crossVectors(upP, fp).normalize(), 0.12 + 0.35 * cr - 0.18 * clamp(side)); aim(fp, upP, this.pelvisQ); this.pelvisQ.copy(aim(fp.addScaledVector(upP, -fp.dot(upP)), upP, Q()))
    // chest: folds over the knees, stays more upright than the hips in a turn, and winds up before a spin
    const fc = face(open + 0.28 + 0.1 * smooth(8, 20, sp), 1), uc = U.clone().lerp(UP, 0.34).lerp(V().copy(U).lerp(n, 0.05), off).normalize(); let pitch = 0.2 + 0.72 * cr + 0.12 * smooth(8, 22, sp) - 0.3 * clamp(side) + 0.1 * S.brake + s.bal[1] * 0.5 + 0.28 * S.grab - 0.6 * S.arch; pitch *= 1 - 0.95 * S.seat; uc.applyAxisAngle(V().crossVectors(uc, fc).normalize(), pitch); uc.applyAxisAngle(f, clamp(s.bal[0], -1, 1) * lerp(0.55, 0.3, off)); fc.addScaledVector(uc, -fc.dot(uc)).normalize(); aim(fc, uc, this.chestQ)
    // head: eyes where the rider is going, or on the landing
    const want = vel.clone(); if (air) want.lerp(V(vel.x, Math.min(vel.y, -0.25), vel.z), 0.6); if (s.look) want.set(...s.look); want.normalize(); this.look.lerp(want, this.first ? 1 : 1 - Math.exp(-9 * dt)).normalize(); const hu = uc.clone().lerp(UP, lerp(0.75, 0.3, S.air)).normalize()
    // a neck only turns so far: the eyes hold their target, then whip round to find it again on the other side of a spin
    const lc = this.look.clone().applyQuaternion(q1.copy(this.chestQ).invert()), hy = go('hy', clamp(Math.atan2(lc.x, lc.z), -1.25, 1.25), air ? 15 : 24), hp = go('hp', clamp(Math.asin(clamp(lc.y, -1, 1)), -0.85, 0.6), air ? 15 : 24), hf = V(Math.sin(hy) * Math.cos(hp), Math.sin(hp), Math.cos(hy) * Math.cos(hp)).applyQuaternion(this.chestQ); hf.addScaledVector(hu, -hf.dot(hu) * 0.4).normalize(); aim(hf, hu, this.headQ)
    // spine, neck and head
    R.X[0].copy(pel).sub(V().copy(R.rest[R.id['upperleg01.L']]).setX(0).sub(R.rest[0]).applyQuaternion(this.pelvisQ)); R.Q[0].copy(this.pelvisQ); const hip = () => { for (const b of ['pelvis.L', 'pelvis.R']) R.set(b, this.pelvisQ) }; hip()
    ;['spine05', 'spine04', 'spine03', 'spine02', 'spine01'].forEach((b, i) => R.set(b, q1.copy(this.pelvisQ).slerp(this.chestQ, [0.12, 0.34, 0.6, 0.85, 1][i]))); ['neck01', 'neck02', 'neck03', 'head'].forEach((b, i) => R.set(b, q1.copy(this.chestQ).slerp(this.headQ, [0.2, 0.42, 0.7, 1][i])))
    // legs
    const front = this.goofy ? 'R' : 'L', rf = V(0, 0, 1)
    for (const x of ['L', 'R']) {
      const fr = x === front ? 1 : -1, toes = bt.clone().multiplyScalar(Math.cos(FEET[fr > 0 ? 0 : 1])).addScaledVector(bf, Math.sin(FEET[fr > 0 ? 0 : 1])), an = this.boardP.clone().addScaledVector(bf, fr * STANCE * 0.5).addScaledVector(bn, DECK + this.ankle).addScaledVector(toes, -0.055); let fq = null
      if (s.skate && fr < 0) { const a = this.t * 6; an.addScaledVector(bt, 0.3).addScaledVector(bf, Math.cos(a) * 0.3 * D).addScaledVector(UP, Math.max(0, -Math.sin(a)) * 0.13); fq = f.clone().multiplyScalar(D) } if (this.foot) { const o = this.foot(x, an); if (o) { fq = o } }
      const hipJ = R.place(`upperleg01.${x}`), kn = V(), pole = toes.clone().multiplyScalar(1).addScaledVector(bf, fr * (0.22 + 0.25 * cr)).addScaledVector(U, 0.25); if (fq) pole.copy(fq).addScaledVector(U, 0.2); bend(hipJ, an, this.len.ul, this.len.ll, pole, kn); this.segment(`upperleg01.${x}`, `upperleg02.${x}`, `lowerleg01.${x}`, kn, pole, rf); this.segment(`lowerleg01.${x}`, `lowerleg02.${x}`, `foot.${x}`, an, pole, rf)
      const fd = R.meta.footDir[x], inv = (this.bases[`f${x}`] ??= aim(V(...fd), UP, Q()).invert()); R.set(`foot.${x}`, aim(fq ?? toes, bn, Q()).multiply(inv))
    }
    this.arms(s, dt, { f, n, U, nose, tf, bt, bf, bn, rt, sp, ground, front, D, toe, tw, off, tk }); this.first = false
  }
  arms(s, dt, B) {
    const R = this.rig, S = this.s, { nose, tf, U, bf, bt, bn, rt, sp, ground, front, D, off, tk } = B, cq = this.chestQ, cf = V(0, 0, 1).applyQuaternion(cq), cu = V(0, 1, 0).applyQuaternion(cq), cx = V(1, 0, 0).applyQuaternion(cq), tuck = smooth(13, 23, sp) * (1 - off) * (1 - Math.min(1, Math.abs(S.lean) * 1.6)) * (1 - S.flail), flail = S.flail, G = S.grab, spinK = smooth(2.2, 6, Math.abs(s.spin ?? 0)) * S.air
    for (const x of ['L', 'R']) {
      const i = x === 'L' ? 0 : 1, lead = x === front, sd = x === 'L' ? 1 : -1, fr = lead === (D > 0) ? 1 : -1; for (const b of ['clavicle', 'shoulder01']) R.set(`${b}.${x}`, cq); const sh = R.place(`upperarm01.${x}`).clone()
      // relaxed: hands wide and low, leading hand over the nose
      const out = cx.clone().multiplyScalar(sd), t = sh.clone(); const wide = lerp(0.3, lerp(0.42, 0.25, spinK), S.air) + 0.08 * Math.abs(S.lean) + 0.13 * flail, down = lerp(0.36, 0.2, S.air) - 0.26 * flail - 0.05 * S.crouch, wh = this.t * 8.6 * (s.bal[0] < 0 ? -1 : 1) + i * 2.5
      t.addScaledVector(out, wide).addScaledVector(cu, -down).addScaledVector(cf, 0.17 + 0.05 * S.crouch).addScaledVector(nose, fr * 0.05); t.lerp(sh.clone().addScaledVector(out, 0.1).addScaledVector(cu, -0.36).addScaledVector(cf, 0.24), tuck * 0.8); if (Math.abs(S.twist) > 0.05) t.addScaledVector(nose.clone().cross(U), fr * S.twist * -0.16)
      if (flail > 0.01) t.addScaledVector(cu, Math.sin(wh) * 0.34 * flail).addScaledVector(cf, Math.cos(wh) * 0.3 * flail).addScaledVector(rt, -clamp(s.bal[0], -1, 1) * 0.2 * flail) // arms windmill to win back balance
      t.addScaledVector(U, clamp(1 - (s.gload ?? 1), -0.8, 1) * 0.1 + Math.sin(this.t * 1.7 + i) * 0.008)
      // a hand laid on the snow in a deep turn
      const inside = Math.sign(s.lean || 1), drag = ground && ((s.handF && fr > 0) || (s.handB && fr < 0)) ? 1 : 0; S[`d${i}`] = damp(S[`d${i}`] ?? 0, drag, 7, dt); if (S[`d${i}`] > 0.01) { const w = V(...s.p).addScaledVector(rt, inside * (0.42 + 0.35 * Math.abs(S.lean))).addScaledVector(nose, fr * 0.18).addScaledVector(B.n, 0.05); t.lerp(w, S[`d${i}`]) }
      if (s.towed) t.copy(sh).addScaledVector(out, -0.16).addScaledVector(cu, -0.2).addScaledVector(V(...s.v).setY(0).normalize(), 0.44)
      if (this.wave > 0 && lead) { const w = smooth(0, 0.25, this.wave) * smooth(1.6, 1.3, this.wave); t.lerp(sh.clone().addScaledVector(out, 0.16 + 0.13 * Math.sin(this.t * 11)).addScaledVector(UP, 0.46).addScaledVector(cf, 0.08), w) }
      if (this.reach) this.reach(x, t, sh, { cf, cu, cx, U, nose, tf })
      // grabs: where on the board, and which hand
      let grabbing = 0, other = 0; if (G > 0.004) {
        const p = V(); for (const g of NAMES) { const w = S[g]; if (w < 0.002) continue; const [zz, xx, hand] = HOLD[g]; if (hand === 'x' || (hand === 'f') === (fr > 0)) { grabbing += w; p.addScaledVector(V().copy(this.boardP).addScaledVector(bf, (hand === 'x' ? fr * 0.16 : zz) * D).addScaledVector(bt, xx * 0.135).addScaledVector(bn, 0.02), w) } else other += w }
        // the free arm lifts for balance; the other reaches out and round the knee rather than straight through it
        if (other > 0) t.lerp(sh.clone().addScaledVector(out, 0.42).addScaledVector(cu, 0.16 + 0.12 * tk).addScaledVector(cf, 0.03), Math.min(1, other)); if (grabbing > 0.002) { p.multiplyScalar(1 / grabbing); grabbing = Math.min(1, grabbing); const u = smooth(0.02, 0.94, grabbing), a = Math.sin(Math.PI * u); t.lerp(p, u).addScaledVector(out, 0.1 * a).addScaledVector(cf, 0.09 * a) }
      }
      if (S.rail > 0.01) t.addScaledVector(U, 0.12 * S.rail).addScaledVector(rt, -clamp(s.bal[0], -1, 1) * 0.1 * S.rail)
      // hands lag and settle like real ones
      const rel = V().subVectors(t, sh), h = this.hands[i], v = this.hv[i]; if (this.first) h.copy(rel); else { const w = lerp(13, 26, grabbing), acc = V().subVectors(rel, h).multiplyScalar(w * w).addScaledVector(v, -2 * 0.72 * w); v.addScaledVector(acc, dt); h.addScaledVector(v, dt); if (h.distanceTo(rel) > 1.3) { h.copy(rel); v.set(0, 0, 0) } } const hand = sh.clone().add(h), Lm = (this.len.ua + this.len.la) * 0.985; if (h.length() > Lm) { h.setLength(Lm); hand.copy(sh).add(h) }
      const el = V(), pole = cu.clone().multiplyScalar(-0.75).addScaledVector(out, 0.55).addScaledVector(cf, -0.45); bend(sh, hand, this.len.ua, this.len.la, pole, el); const hint = V(0, 0, 1); this.segment(`upperarm01.${x}`, `upperarm02.${x}`, `lowerarm01.${x}`, el, cf, hint); this.segment(`lowerarm01.${x}`, `lowerarm02.${x}`, `wrist.${x}`, hand, cf.clone().addScaledVector(cu, 0.35), hint)
      const wq = R.Q[R.id[`lowerarm02.${x}`]]; R.set(`wrist.${x}`, wq); if (grabbing) { const inv = (this.bases[`w${x}`] ??= basis(V(...R.meta.hand[x]).sub(R.rest[R.id[`wrist.${x}`]]), V(0, 0, 1), Q()).invert()), d = bn.clone().multiplyScalar(-1).addScaledVector(bt, 0.2); R.Q[R.id[`wrist.${x}`]].slerp(basis(d, bf, Q()).multiply(inv), 0.6 * grabbing) }
    }
  }
}
export { aim, basis }
