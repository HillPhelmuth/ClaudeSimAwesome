// Turns the simulation's state into a full-body pose: captured torso motion, planted feet, fists steered onto
// the simulated glove positions, and springs that let every hit push through the neck and spine.
import * as THREE from 'three'
import { sample } from './clips.js'

const V = THREE.Vector3, Q = THREE.Quaternion, UP = new V(0, 1, 0), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), sm = (t) => { t = clamp(t); return t * t * (3 - 2 * t) }
const FLEX = { spine05: 0.16, spine04: 0.34, spine03: 0.52, spine02: 0.74, spine01: 1, neck01: 1, neck02: 1, neck03: 1, head: 1, 'clavicle.L': 1, 'clavicle.R': 1, 'upperarm01.L': 1, 'upperarm01.R': 1, 'lowerarm01.L': 1, 'lowerarm01.R': 1 }
// Extra hip turn (radians: loaded, at impact) for captures whose own rotation is slight, and how far the knees dip and drive.
const DRIVE = { jab: [0.05, -0.12, 0.012, 0.045], cross: [-0.12, 0.12, 0.03, 0.085], leadHook: [0.1, -0.22, 0.04, 0.03], rearHook: [-0.42, 0.24, 0.04, 0.07], leadUpper: [0.05, -0.05, 0.085, 0.03], rearUpper: [-0.08, 0.14, 0.095, 0.055], jabBody: [0, 0, 0.03, 0.05], crossBody: [-0.12, 0.14, 0.04, 0.08], leadHookBody: [0.08, -0.12, 0.05, 0.03], rearHookBody: [-0.6, 0.1, 0.05, 0.05] }
// A person standing or walking, as opposed to a boxer in stance: arms hang from the shoulder unless `arms` asks otherwise.
export const standing = (o = {}) => ({ sit: 0, blade: 0, walk: 1, stance: 0, calm: 1, arms: { L: [0.2, 1, 0.2], R: [-0.2, 1, 0.2], pole: [0.22, -0.9, -0.35], back: [1, 0, 0.2] }, armsW: 1, hang: { L: 1, R: 1 }, bend: 0.975, lookAt: null, kneel: 0, ...o })
export const boxing = (o = {}) => ({ sit: 0, arms: null, armsW: 0, blade: -0.62, walk: 0, stance: 1, calm: 0, hang: null, lookAt: null, kneel: 0, ...o })
const HEAD_C = new V(0, 0.048, 0.035), BALL = 0.145
const yq = (a, o = new Q()) => o.setFromAxisAngle(UP, a), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), t1 = new V(), t2 = new V(), t3 = new V(), t4 = new V(), t5 = new V(), q1 = new Q(), q2 = new Q()
// rotation that carries the pair (a, b) onto (c, d): a -> c exactly, b as close as possible
function align(a, b, c, d, out) {
  const x = t1.copy(a).normalize(), z = t2.crossVectors(a, b).normalize(), y = t3.crossVectors(z, x); M.makeBasis(x, y, z)
  const x2 = t1.copy(c).normalize(), z2 = t2.crossVectors(c, d).normalize(), y2 = t3.crossVectors(z2, x2); M2.makeBasis(x2, y2, z2)
  return out.setFromRotationMatrix(M2.multiply(M.transpose()))
}
class Spring { constructor(k, d) { this.k = k; this.d = d; this.x = new V(); this.v = new V() } step(dt, soft = 1) { const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; for (let i = 0; i < n; i++) { this.v.addScaledVector(this.x, -this.k * soft * h).multiplyScalar(Math.exp(-this.d * h)); this.x.addScaledVector(this.v, h) } } }

// A small shift of posture, held for a while and then changed. Never a cycle: each joint has its own, on its own clock.
class Drift {
  constructor(seed, rate, lo, hi, rest = 0.4) { this.s = (seed * 7919) >>> 0; this.rate = rate; this.lo = lo; this.hi = hi; this.rest = rest; this.x = 0; this.v = 0; this.to = 0; this.t = this.r() * hi }
  r() { this.s = (Math.imul(this.s, 1664525) + 1013904223) >>> 0; return this.s / 4294967296 }
  step(dt, pace = 1) { if ((this.t -= dt * pace) < 0) { this.t = this.lo + this.r() * (this.hi - this.lo); this.to = this.r() < this.rest ? this.to * 0.3 : this.r() * 2 - 1 } const w = this.rate * (0.6 + 0.4 * pace); this.v += ((this.to - this.x) * w * w - 2 * w * this.v) * dt; this.x += this.v * dt; return this.x }
}

export class Rig {
  constructor(model, motion, id, seed = id) {
    this.seed = seed * 2.399 + 0.7; this.hang = { L: 0, R: 0 }; this.calm = 0; this.swing = 0; this.shift = { x: 0, to: 0, t: 1 + seed * 1.3 }; this.chain = 0; this.bounce = 0; this.other = null
    this.model = model; this.motion = motion; this.id = id; const J = model.meta.joints, par = model.meta.parents
    this.names = Object.keys(J); this.ix = Object.fromEntries(this.names.map((n, i) => [n, i])); this.par = this.names.map((n) => (par[n] ? this.ix[par[n]] : -1))
    this.off = this.names.map((n) => { const a = J[n], b = par[n] ? J[par[n]] : [0, 0, 0]; return new V(a[0] - b[0], a[1] - b[1], a[2] - b[2]) }); this.rest = this.names.map((n) => new V(...J[n]))
    this.W = this.names.map(() => new Q()); this.P = this.names.map(() => new V()); this.bones = this.names.map((n) => model.bones[n]); this.mainIx = motion.bones.map((b) => this.ix[b]); this.main = new Set(this.mainIx)
    const d = (a, b) => this.rest[this.ix[b]].clone().sub(this.rest[this.ix[a]]); this.seg = {}
    for (const s of ['L', 'R']) {
      const h = model.meta.hands[s], g = new V(...model.meta.fingers[s]).sub(new V(...J[`wrist.${s}`]))
      this.seg[s] = { ua: d(`upperarm01.${s}`, `lowerarm01.${s}`), fa: d(`lowerarm01.${s}`, `wrist.${s}`), th: d(`upperleg01.${s}`, `lowerleg01.${s}`), sh: d(`lowerleg01.${s}`, `foot.${s}`), knuckle: new V(...h.y), back: new V(...h.z), glove: g.length() * 0.92 }
    }
    this.gq = new Float32Array(96); this.pq = new Float32Array(96); this.gr = [0, 0, 0]; this.pr = [0, 0, 0]; this.pr0 = [0, 0, 0]; this.loopT = seed * 40; this.t = seed * 3.7
    this.feet = { L: { p: new V(), yaw: 0, t: 1, from: new V(), fy: 0, heel: 0 }, R: { p: new V(), yaw: 0, t: 1, from: new V(), fy: 0, heel: 0 } }
    this.glove = { L: new V(), R: new V() }; this.gOff = { L: new V(), R: new V() }; this.gSrc = { L: null, R: null }
    this.sHead = new Spring(230, 15); this.sSpine = new Spring(120, 12); this.sHip = new Spring(90, 11); this.sBody = new Spring(110, 13)
    const D = (k, ...a) => new Drift(k + seed * 31 + 3, ...a); this.drift = { twist: D(1, 2.6, 1.1, 3.4), lean: D(2, 2.1, 1.4, 4.2), roll: D(3, 2.3, 1.2, 3.8), shL: D(4, 3.4, 0.9, 3), shR: D(5, 3.1, 1.1, 3.6), gLx: D(6, 4.2, 0.7, 2.6), gLy: D(7, 3.7, 0.8, 2.9), gLz: D(8, 4, 0.7, 2.8), gRx: D(9, 3.6, 1, 3.4), gRy: D(10, 3.3, 1.1, 3.6), gRz: D(11, 3.5, 1, 3.2) }
    this.ready = 0; this.brace = 0; this.seen = null; this.own = false; this.events = []; this.look = new V(); this.pw = 0; this.pose = boxing(); this.first = true; this.breath = seed * 1.9; this.rootRest = this.rest[this.ix.root].y; this.eye = new V(0, 1.6, 0)
  }
  i(n) { return this.ix[n] }
  fk(from = 0) { for (let i = from; i < this.names.length; i++) { const p = this.par[i]; if (p < 0) continue; if (!this.main.has(i)) this.W[i].copy(this.W[p]); this.P[i].copy(this.off[i]).applyQuaternion(this.W[p]).add(this.P[p]) } }
  bend(axis, angle) { if (Math.abs(angle) < 1e-5) return; for (const n in FLEX) { q1.setFromAxisAngle(axis, angle * FLEX[n]); this.W[this.ix[n]].premultiply(q1) } }
  // A blow at world point `at` along `dir`: head, spine and hips take it by lever arm.
  impact(e, soft = 1) {
    const dir = t4.set(...e.dir), k = (e.force / 1000) * soft, head = e.target === 'head', at = t5.set(...e.point)
    const q = e.quality === 'glancing' ? 0.4 : Math.min(1.3, 0.72 + k * 0.3) // routine punches move him a little; heavy ones a lot
    // a caught punch drives the glove back towards the face
    if (e.blocked) { const s = (e.off?.[0] ?? 0) > 0 ? 'L' : 'R'; this.gOff[s].addScaledVector(dir, Math.min(0.12, 0.012 + k * (e.target === 'guard' ? 0.065 : 0.03))); this.sHead.v.addScaledVector(t2.crossVectors(UP, dir), k * (e.quality === 'partial' ? 0.7 : 0.35)); this.sSpine.v.addScaledVector(t1.crossVectors(UP, dir), k * 0.55); this.sBody.v.addScaledVector(dir, k * 0.11); return }
    if (head) { const r = t1.copy(at).sub(this.P[this.ix.neck02]); this.sHead.v.add(t2.crossVectors(r, dir).multiplyScalar(k * 27 * q)); this.sSpine.v.addScaledVector(t2.crossVectors(UP, dir), k * 1.2 * q); this.sBody.v.addScaledVector(dir, k * 0.2 * q) }
    else { this.sSpine.v.addScaledVector(t2.crossVectors(UP, dir), -k * 2.3); this.sSpine.v.add(t2.crossVectors(t1.copy(at).sub(this.P[this.ix.spine04]), dir).multiplyScalar(k * 6)); this.sBody.v.addScaledVector(dir, k * 0.33); this.sHead.v.addScaledVector(t2.crossVectors(UP, dir), k * 1.6) }
  }
  setFeet(f) { const s = this.stance(f); for (const h of ['L', 'R']) { this.feet[h].p.copy(s[h].p); this.feet[h].yaw = s[h].yaw; this.feet[h].t = 1; this.feet[h].heel = 0 } }
  stance(f) {
    const p = this.pose, st = p.stance, Y = yq(f.yaw, q2), sp = 0.62 * (1 - p.walk), tired = f.fatigue ?? 0, w = 1 + 0.12 * tired
    const L = new V((0.125 + 0.03 * tired) * w, 0, 0.25 * st), R = new V(-(0.15 + 0.03 * tired) * w, 0, -0.25 * st)
    if (p.walk) { const m = Math.min(1, Math.hypot(f.vx, f.vz) * 2), a = 0.105 - 0.035 * m; L.set(a, 0, 0.02 * Math.sin(this.seed) * (1 - m)); R.set(-a, 0, -0.02 * Math.sin(this.seed) * (1 - m)) }
    if (p.kneel) { L.lerp(t1.set(0.17, 0, 0.3), p.kneel); R.lerp(t1.set(-0.17, 0, -0.36), p.kneel) }
    if (p.sit) { L.lerp(t1.set(0.24, 0, 0.42), p.sit); R.lerp(t1.set(-0.24, 0, 0.42), p.sit) }
    return { L: { p: L.applyQuaternion(Y).add(t1.set(f.x, 0, f.z)), yaw: f.yaw + (p.sit ? 0.3 : -0.32 * sp + 0.13 * p.walk) }, R: { p: R.applyQuaternion(Y).add(t1.set(f.x, 0, f.z)), yaw: f.yaw + (p.sit ? -0.3 : -1.25 * sp - 0.13 * p.walk) } }
  }
  step(f, dt) {
    const s = this.stance(f), v = t2.set(f.vx, 0, f.vz), sp = v.length(), F = this.feet, busy = F.L.t < 1 || F.R.t < 1, dur = this.pose.walk ? clamp(0.6 / Math.max(sp, 0.9), 0.42, 0.6) : 0.2 - Math.min(0.06, sp * 0.035) + (f.stun ?? 0) * 0.05
    for (const h of ['L', 'R']) s[h].p.addScaledVector(v, dur * (this.pose.walk ? 0.5 : 0.8))
    // never plant a boot on the other man's foot
    if (this.other && !this.pose.walk) for (const h of ['L', 'R']) for (const k of ['L', 'R']) { const q = this.other.feet[k].p, e = t3.copy(s[h].p).sub(q); e.y = 0; const l = e.length(); if (l < 0.19 && l > 1e-3) s[h].p.addScaledVector(e, (0.19 - l) / l) }
    if (!busy) {
      let best = null, bd = 0
      for (const h of ['L', 'R']) { const e = t3.copy(s[h].p).sub(F[h].p); let d = e.length() + Math.abs(wrap(s[h].yaw - F[h].yaw)) * 0.12; if (sp > 0.3 && this.last !== h) d *= this.pose.walk ? 6 : 1.6; if (d > bd) { bd = d; best = h } }
      if (bd > (this.pose.walk ? (sp > 0.25 ? 0.05 : 0.09) : f.act ? 0.2 : sp > 0.25 ? 0.1 : 0.075)) { const b = F[best]; b.t = 0; b.from.copy(b.p); b.fy = b.yaw; b.len = bd; this.last = best }
    }
    for (const h of ['L', 'R']) {
      const b = F[h]; if (b.t >= 1) continue
      b.t = Math.min(1, b.t + dt / dur); const u = sm(b.t); b.p.lerpVectors(b.from, s[h].p, u); b.yaw = b.fy + wrap(s[h].yaw - b.fy) * u; b.lift = Math.sin(Math.PI * b.t) * (this.pose.walk ? 0.035 + 0.045 * Math.min(1, sp) : 0.03 + Math.min(0.03, b.len * 0.12)) * (1 - 0.5 * (f.fatigue ?? 0))
      if (b.t >= 1) { b.lift = 0; b.land = 1; this.events.push({ type: 'step', p: b.p.clone(), yaw: b.yaw, speed: sp, len: b.len, drag: (f.fatigue ?? 0) }) }
    }
  }
  update(dt, f, o, extra = 0) {
    this.t += dt; const ps = this.pose, tired = f.fatigue ?? 0, stun = Math.max(f.stun ?? 0, (f.daze ?? 0) * 0.5), act = f.act, ix = this.ix, W = this.W, P = this.P, C = this.motion.clips
    if (this.first) { this.setFeet(f); this.first = false; this.calm = this.pose.calm ?? 0; this.swing = 0; for (const h of ['L', 'R']) this.hang[h] = this.pose.hang?.[h] ?? 0 }
    this.step(f, dt)
    const fx = f.x + f.vx * extra, fz = f.z + f.vz * extra, yaw = f.yaw, side = t4.set(Math.cos(yaw), 0, -Math.sin(yaw)).clone(), fwd = new V(Math.sin(yaw), 0, Math.cos(yaw))
    // 1. captured torso: guard loop, with the punch layered over it
    const sp = Math.hypot(f.vx, f.vz); this.calm += ((ps.calm ?? 0) - this.calm) * Math.min(1, dt * 5); const calm = this.calm
    // the loop is short, so a boxer holding his ground settles towards its average pose instead of cycling through it
    // the captured loop only shows while he is stepping; a man holding his ground is close to still
    const alive = (0.04 + 0.34 * Math.min(1, sp * 0.8)) * (1 - calm); this.loopT += dt * 60 * (0.42 + 0.12 * Math.sin(this.t * 0.31 + this.seed) - 0.15 * tired + Math.min(0.4, sp * 0.3)); sample(C.guard, this.loopT, this.gq, this.gr)
    for (let k = 0; k < 96; k += 4) { const R = C.guard.rest, d = R[k] * this.gq[k] + R[k + 1] * this.gq[k + 1] + R[k + 2] * this.gq[k + 2] + R[k + 3] * this.gq[k + 3] < 0 ? -alive : alive; let l = 0; for (let j = 0; j < 4; j++) { this.gq[k + j] = R[k + j] * (1 - alive) + this.gq[k + j] * d; l += this.gq[k + j] ** 2 } l = Math.sqrt(l); for (let j = 0; j < 4; j++) this.gq[k + j] /= l }
    let w = 0
    // a punch stopped short stops the body behind it too: hips and shoulders stall with the fist, then unwind as it comes back
    let clock = act ? act.t + extra * act.speed : 0, stall = 1; if (act?.stop) { const early = clamp((0.8 - act.stop.t / act.take.hitTime) / 0.2), late = Math.max(0, clock - act.stop.t); clock -= late * 0.85 * early; stall = 1 - early * sm((late - act.stop.dwell) / 0.28) }
    if (act) { const frame = act.take.start + clock * act.take.fps; const clip = C[act.take.clip]; sample(clip, frame, this.pq, this.pr); sample(clip, act.take.start, new Float32Array(96), this.pr0); w = Math.min(sm(act.t / 0.09), sm((act.take.end - act.t) / 0.2)) * stall }
    if (w > 0) this.pLast = [w, act]; this.pw = w
    const blade = ps.blade * (1 - ps.walk) * (1 - ps.sit), Yg = yq(yaw + blade), Yp = yq(yaw), key = act ? act.take.clip : null
    this.mainIx.forEach((b, k) => { W[b].set(this.gq[k * 4], this.gq[k * 4 + 1], this.gq[k * 4 + 2], this.gq[k * 4 + 3]).premultiply(Yg); if (w > 0) { q1.set(this.pq[k * 4], this.pq[k * 4 + 1], this.pq[k * 4 + 2], this.pq[k * 4 + 3]).premultiply(Yp); W[b].slerp(q1, w) } })
    // hand-over between punches in a combination: ease out whatever jump the new clip causes
    if (key !== this.key && this.prevW) { this.jump = this.mainIx.map((b, k) => this.prevW[k].clone().multiply(q1.copy(W[b]).invert())); this.jumpT = 1 } this.key = key
    if (this.jumpT > 0) { this.jumpT = Math.max(0, this.jumpT - dt / 0.13); const u = sm(this.jumpT); this.mainIx.forEach((b, k) => { q1.identity().slerp(this.jump[k], u); W[b].premultiply(q1) }) }
    this.prevW = this.mainIx.map((b, k) => (this.prevW ? this.prevW[k].copy(W[b]) : W[b].clone()))
    if (ps.sit) for (const b of this.mainIx) W[b].slerp(Yp, ps.sit * 0.85)
    if (calm > 0.001) for (const b of this.mainIx) W[b].slerp(Yp, calm)
    // walking: pelvis turns with the leading leg, shoulders answer the other way
    const gait = calm * Math.min(1, sp * 1.6); { const d = t1.copy(this.feet.R.p).sub(this.feet.L.p).dot(fwd) / 0.6; this.swing += (clamp(d, -1, 1) * gait - this.swing) * Math.min(1, dt * 14) }
    // Awareness. Out of range he is loose and mostly still. As the gap closes, or a punch starts, he sets himself: shoulders up,
    // gloves in, movement tightened. Fatigue slows all of it down and lets the hands sag; being hurt makes him sway.
    const gap = o ? Math.hypot(o.x - f.x, o.z - f.z) : 3, threat = o?.act && !o.act.done && gap < 1.6, alert = o ? Math.max(1 - sm((gap - 1.05) / 0.55), threat ? 0.8 : 0) * (1 - 0.35 * tired) : 0, DR = this.drift
    this.ready += (alert - this.ready) * Math.min(1, dt * (alert > this.ready ? 7 : 1.6)); if (threat && o.act !== this.seen) { this.seen = o.act; this.cue = 0.1 + 0.1 * tired + 0.12 * stun } if (this.cue > 0 && (this.cue -= dt) <= 0) this.brace = act ? 0.3 : 1 - 0.5 * tired; this.brace *= Math.exp(-dt * 4.5)
    const pace = (0.55 + 0.7 * this.ready + 0.5 * Math.min(1, sp)) * (1 - 0.45 * tired), amp = (1 - calm) * (1 - ps.sit) * (1 - 0.45 * this.ready) * (1 - 0.7 * w); for (const k in DR) DR[k].step(Math.min(dt, 0.05), pace)
    const twist = (n, a) => { if (Math.abs(a) > 1e-4) W[ix[n]].premultiply(q1.setFromAxisAngle(UP, a)) }
    if (calm > 0.001) { const s = this.swing; twist('root', 0.1 * s); twist('spine05', 0.06 * s); twist('spine03', -0.04 * s); twist('spine02', -0.09 * s); twist('spine01', -0.13 * s) }
    // kinetic chain: knees load, the hips turn first, the shoulders follow, and the weight arrives with the glove
    if (amp > 0.01) { const a = DR.twist.x * 0.075 * amp; twist('spine05', a * 0.3); twist('spine03', a * 0.5); twist('spine01', a) }
    let dip = 0, lunge = 0; if (act && w > 0) {
      const D = DRIVE[act.name] ?? DRIVE.jab, u = clock / act.take.hitTime, load = sm(u / 0.34) * (1 - sm((u - 0.34) / 0.45)), go = (d) => sm((u - 0.4 - d) / 0.42) * (1 - sm((u - 1.15) / 0.9)), pw = 0.6 + 0.4 * (f.plant ?? 1), hip = (D[0] * load + D[1] * go(0)) * pw, sh = (D[0] * load + D[1] * go(0.14)) * pw * 1.25
      twist('root', hip); twist('spine05', hip); twist('spine04', hip * 0.6 + sh * 0.4); for (const n of ['spine03', 'spine02', 'spine01']) twist(n, sh); dip = D[2] * (load + (act.p.kind === 'upper' ? -0.35 : 0.45) * go(0)); lunge = D[3] * go(0.05) * pw
    }
    // 2. hips
    // bounce comes in spells, and only for a boxer who is light on his feet; otherwise the stance is still
    const spell = sm((Math.sin(this.t * 0.43 + this.seed) + 0.6 * Math.sin(this.t * 0.19 + this.seed * 2)) * 1.4), live = (f.style?.bounce ?? 0.3) * (0.04 + 0.96 * Math.min(1, sp * 1.2)) * spell * (act ? 0 : 1) * (1 - (f.guard ?? 0) * 0.6); this.bounce += (live - this.bounce) * Math.min(1, dt * 3)
    const bob = Math.sin(this.t * 8.1) * 0.012 * this.bounce * (1 - tired) * (1 - stun) * (1 - ps.sit) * (1 - calm), root = P[ix.root], sway = Math.sin(this.t * 1.9) * (0.004 + 0.055 * stun) * (1 - calm)
    // standing people rest on one leg, then after a while on the other
    const S = this.shift; if ((S.t -= dt) < 0) { S.t = 4.5 + 6 * Math.abs(Math.sin(this.t * 12.9 + this.seed)); S.to = S.to ? (Math.sin(this.t * 7.7 + this.seed) > 0.2 ? -S.to : 0) : Math.sin(this.t * 5.3 + this.seed) > 0 ? 1 : -1 } S.x += (S.to * (1 - gait) * calm * (1 - ps.sit) - S.x) * Math.min(1, dt * 1.7)
    root.set(fx, (0.915 - 0.05 * stun - 0.02 * tired) * (1 - calm) + (this.rootRest - 0.012 - 0.034 * this.swing ** 2 - 0.006 * Math.abs(S.x)) * calm + bob - dip, fz).addScaledVector(side, (this.gr[0] - C.guard.mean[0]) * 0.8 * alive + sway + S.x * 0.032 + gait * 0.02 * ((this.feet.L.lift ?? 0) > 0 ? -1 : (this.feet.R.lift ?? 0) > 0 ? 1 : 0)).addScaledVector(fwd, (this.gr[2] - C.guard.mean[2]) * 0.8 * alive - 0.02 * (1 - calm) + lunge)
    if (Math.abs(S.x) > 0.01) { W[ix.root].premultiply(q1.setFromAxisAngle(fwd, 0.035 * S.x)); W[ix.spine04].premultiply(q1.setFromAxisAngle(fwd, -0.02 * S.x)); W[ix.spine02].premultiply(q1.setFromAxisAngle(fwd, -0.03 * S.x)) }
    if (w) root.addScaledVector(side, (this.pr[0] - this.pr0[0]) * 0.6 * w).addScaledVector(fwd, (this.pr[2] - this.pr0[2]) * 0.45 * w).y += (this.pr[1] - this.pr0[1]) * 0.7 * w
    this.sBody.step(dt); this.sSpine.step(dt, 1 - 0.45 * stun); this.sHead.step(dt, 1 - 0.55 * stun); this.sHead.x.clampLength(0, 0.85); this.sSpine.x.clampLength(0, 0.6); root.add(this.sBody.x)
    if (ps.sit) root.lerp(t1.set(fx, 0.56, fz), ps.sit)
    const kn = ps.kneel ?? 0; if (kn) root.lerp(t1.set(fx, 0.5, fz), kn)
    // 3. posture: crouch, breathing, slump
    const rate = 1.5 + 2.6 * (1 - (f.stamina ?? 1)); this.breath += dt * rate * (2 - 1.05 * calm * (1 - tired)); const heave = Math.sin(this.breath) * (0.006 + 0.034 * tired)
    this.bend(side, 0.15 * (1 - calm) * (1 - ps.sit) + 0.02 * gait + 0.13 * tired + 0.12 * stun + (f.duck ?? 0) * 0.42 + DR.lean.x * 0.035 * amp + this.brace * 0.05 * (1 - calm) - heave + ps.sit * (0.06 + 0.12 * tired) + kn * 0.62)
    if (amp > 0.01) this.bend(fwd, DR.roll.x * 0.028 * amp)
    const sx = this.sSpine.x, sl = sx.length(); if (sl > 1e-4) this.bend(t1.copy(sx).divideScalar(sl).clone(), sl)
    this.fk()
    // 4. put the head where the simulation says it is, so what connects on screen is what connects in the rules
    const head = (out) => out.copy(HEAD_C).applyQuaternion(W[ix.head]).add(P[ix.head])
    if (!ps.sit && calm < 0.5 && f.headLocal && kn < 0.98) {
      const h = f.headLocal(), g = new V(fx, 0, fz).addScaledVector(side, h[0]).addScaledVector(fwd, h[2]); g.lerp(head(t1), kn); g.y = h[1] * (1 - kn) + head(t1).y * kn + bob * 0.8 - (ps.walk ? -0.06 : 0); g.y -= dip * 0.7; g.addScaledVector(fwd, lunge * 0.8); g.addScaledVector(this.sBody.x, 1).add(t1.copy(this.sSpine.x).cross(UP).multiplyScalar(0.5))
      if (stun > 0.05) g.addScaledVector(side, sway * 1.6)
      for (let n = 0; n < 3; n++) { const e = t5.copy(g).sub(head(t1)); root.y = clamp(root.y + e.y * 0.85, 0.42, 0.985); const l = Math.hypot(e.x, e.z), ax = new V(e.z, 0, -e.x); if (l > 1e-3) this.bend(ax.divideScalar(l), Math.min(0.5, l / 0.68)); root.addScaledVector(t2.set(e.x, 0, e.z), 0.12); this.fk() }
    }
    // 5. head: eyes on the opponent, dragged around by the neck springs
    const tgt = ps.lookAt ?? (o ? t5.set(o.x, 1.52 - (o.duck ?? 0) * 0.3, o.z) : t5.set(fx, 1.5, fz).addScaledVector(fwd, 3)); this.look.lerp(tgt, this.lookInit ? 1 - Math.exp(-dt * (9 - 5 * tired)) : 1); this.lookInit = true
    const e = head(t1).clone(), d = this.look.clone().sub(e), hy = Math.atan2(d.x, d.z), hp = clamp(-Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.6, 0.6), chest = Math.atan2(t2.set(0, 0, 1).applyQuaternion(W[ix.spine01]).x, t2.z), dy = clamp(wrap(hy - chest), -1.25, 1.25)
    const loll = stun * 0.22, want = new Q().setFromEuler(new THREE.Euler(hp + (ps.sit ? 0 : 0.14 * (1 - calm)) + 0.05 * tired + loll * Math.sin(this.t * 2.3), chest + dy + loll * Math.sin(this.t * 1.7), loll * Math.sin(this.t * 1.3 + 1) + (f.slip ?? 0) * -0.16, 'YXZ'))
    const hs = this.sHead.x, hl = hs.length(), hax = hl > 1e-4 ? hs.clone().divideScalar(hl) : UP
    ;[['neck01', 0.25], ['neck02', 0.45], ['neck03', 0.7], ['head', 1]].forEach(([n, k]) => { W[ix[n]].copy(q1.copy(W[ix.spine01])).slerp(want, k); if (hl > 1e-4) W[ix[n]].premultiply(q2.setFromAxisAngle(hax, hl * k)) }); this.fk(ix.neck01)
    this.eye.set(0, 0.041, 0.1).applyQuaternion(W[ix.head]).add(P[ix.head])
    // 6. arms
    for (const s of ['L', 'R']) this.arm(s, dt, f, o, act, w, tired, stun, side, fwd, extra)
    // 7. legs
    for (const s of ['L', 'R']) this.leg(s, dt, f, act, w, yaw)
    this.fk(); this.write()
  }
  arm(s, dt, f, o, act, w, tired, stun, side, fwd, extra) {
    const { W, P, ix } = this, ps = this.pose, S = this.seg[s], sg = s === 'L' ? 1 : -1, cl = ix[`clavicle.${s}`], ua = ix[`upperarm01.${s}`], fa = ix[`lowerarm01.${s}`], wr = ix[`wrist.${s}`], mine = act && act.hand === s
    // glove target in world space
    const g = f.gloveLocal ? (() => { if (mine && extra) { const t = act.t; act.t += extra * act.speed; const r = f.gloveLocal(s); act.t = t; return r } return f.gloveLocal(s) })() : [sg * 0.12, 1.4, 0.3]
    const T = new V(f.x, 0, f.z).addScaledVector(side, g[0]).addScaledVector(fwd, g[2]); T.y = g[1]
    if (!mine) { const D = this.drift, j = (1 - this.calm) * (1 - 0.5 * this.ready) * (1 - 0.8 * (f.guard ?? 0)), B = this.brace * (1 - this.calm) * (1 - (f.guard ?? 0)); T.y += D[`g${s}y`].x * 0.024 * j + 0.035 * B + Math.sin(this.breath) * 0.012 * tired; T.addScaledVector(fwd, D[`g${s}z`].x * 0.03 * j - 0.035 * B).addScaledVector(side, D[`g${s}x`].x * 0.016 * j - sg * 0.02 * B)
      // his own guard, seen from behind it: a little lower, wider and further off, so there is a gap to look through
      if (this.own) { const u = f.guard ?? 0; T.addScaledVector(side, sg * (0.015 + 0.03 * u)).addScaledVector(fwd, 0.05).y -= 0.03 + 0.02 * u } if (w) { const c = t1.copy(P[ix.spine01]).sub(t2.set(f.x, 1.33, f.z)); T.addScaledVector(side, c.dot(side) * 0.5 * w) } T.addScaledVector(this.sBody.x, 0.8) }
    if (f.clinch > 0 && o) { const k = sm(Math.min(f.clinch * 4, 1)), c = new V(o.x, s === 'L' ? 1.4 : 1.2, o.z).addScaledVector(side, sg * (s === 'L' ? 0.25 : 0.29)).addScaledVector(fwd, s === 'L' ? -0.06 : -0.1); T.lerp(c, k) }
    if (ps.kneel) { const c = new V(f.x, s === 'R' ? 0.12 : 0.62, f.z).addScaledVector(side, s === 'R' ? -0.3 : 0.16).addScaledVector(fwd, s === 'R' ? 0.4 : 0.38); T.lerp(c, ps.kneel) }
    if (ps.arms) { const a = ps.arms[s], c = new V(f.x, a[1], f.z).addScaledVector(side, a[0]).addScaledVector(fwd, a[2]); T.lerp(c, ps.armsW) }
    const hang = (this.hang[s] += ((ps.hang?.[s] ?? 0) - this.hang[s]) * Math.min(1, dt * 5)), armsW = ps.arms ? ps.armsW * (1 - hang) : 0
    // absorb target jumps when a punch starts or ends
    const src = mine ? act : 0; if (this.gSrc[s] !== src && this.gSrc[s] !== null) this.gOff[s].copy(this.glove[s]).sub(T); this.gSrc[s] = src
    this.gOff[s].multiplyScalar(Math.exp(-dt * 17)); T.add(this.gOff[s])
    // shoulder girdle follows the reach and sags with fatigue
    const roll = q1.setFromAxisAngle(fwd, sg * (-0.02 - 0.16 * tired - 0.05 * this.calm + (s === 'L' && !mine ? 0.09 * (1 - this.calm) * (1 - tired) : 0) + (mine ? 0.12 * w : 0.07 * (f.guard ?? 0)) + this.drift[`sh${s}`].x * 0.05 * (1 - this.calm) * (1 - 0.4 * this.ready) + this.brace * 0.09 * (1 - this.calm) + Math.sin(this.breath) * 0.05 * tired)); W[cl].copy(W[ix.spine01]).premultiply(roll)
    const L = S.ua.length(), F = S.fa.length(), max = (L + F) * 0.992, ax = new V(), n = new V(); let sh
    const place = () => { P[cl].copy(this.off[cl]).applyQuaternion(W[ix.spine01]).add(P[ix.spine01]); const a = ix[`shoulder01.${s}`]; W[a].copy(W[cl]); P[a].copy(this.off[a]).applyQuaternion(W[cl]).add(P[cl]); P[ua].copy(this.off[ua]).applyQuaternion(W[a]).add(P[a]); sh = P[ua] }
    place()
    if (hang > 0.001) { // the arm hangs from the shoulder and swings with the stride, a little more bent when it comes forward
      const a = sg * this.swing * (sg * this.swing > 0 ? 0.42 : 0.3) + 0.06, b = (ps.bend ?? 0.975) - 0.05 * Math.abs(this.swing), out = this.model.meshes?.gloveL ? 0.2 : 0.13, r = (L + F) * b + S.glove
      T.lerp(t1.copy(sh).addScaledVector(UP, -Math.cos(a) * r).addScaledVector(fwd, Math.sin(a) * r).addScaledVector(side, sg * out * r), hang)
    }
    this.glove[s].copy(T)
    // elbow swings as captured during a punch, and tucks to the ribs otherwise
    const pole = new V(0, -1, 0).addScaledVector(side, sg * (0.13 + 0.2 * tired)).addScaledVector(fwd, 0.05)
    if (mine) pole.lerp(t1.copy(S.ua).normalize().applyQuaternion(W[ua]), 0.9 * w); if (f.clinch > 0) pole.set(0, -1, 0).addScaledVector(side, sg * 0.75); if (ps.arms?.pole) pole.lerp(t1.set(0, ps.arms.pole[1], 0).addScaledVector(side, sg * ps.arms.pole[0]).addScaledVector(fwd, ps.arms.pole[2]), armsW); if (hang) pole.lerp(t1.copy(fwd).multiplyScalar(-1).addScaledVector(side, sg * 0.28), hang)
    // The forearm, not the shoulder, points the glove, so the wrist depends on the elbow: settle the two together.
    const elbow = sh.clone().addScaledVector(pole.normalize(), L * 0.95), wrist = new V(), dir = new V(), bendDir = new V(); let l = 0
    for (let it = 0; it < 5; it++) {
      wrist.copy(T).sub(n.copy(T).sub(elbow).setLength(S.glove)); dir.copy(wrist).sub(sh); l = dir.length()
      if (l > max && it < 4) { ax.crossVectors(t1.copy(sh).sub(P[cl]), dir).normalize(); if (!it) { W[cl].premultiply(q1.setFromAxisAngle(ax, clamp((l - max) / 0.2, 0, 0.42))); place() } dir.copy(wrist).sub(sh); l = dir.length() }
      dir.divideScalar(l || 1); l = clamp(l, 0.13, max); bendDir.copy(pole).addScaledVector(dir, -pole.dot(dir)); if (bendDir.lengthSq() < 1e-4) bendDir.set(0, -1, 0).addScaledVector(dir, dir.y); bendDir.normalize()
      const ca = clamp((L * L + l * l - F * F) / (2 * L * l), -1, 1); elbow.copy(sh).addScaledVector(dir, L * ca).addScaledVector(bendDir, L * Math.sqrt(1 - ca * ca))
    }
    wrist.copy(sh).addScaledVector(dir, l); const U = elbow.clone().sub(sh), Fv = wrist.clone().sub(elbow)
    align(S.ua, S.fa, U, Fv, W[ua]); W[ix[`shoulder01.${s}`]].copy(W[cl]); W[ix[`upperarm02.${s}`]].copy(W[ua]); align(S.fa, S.ua, Fv, U, W[fa])
    // glove: knuckles down the forearm, back of the hand turned for the kind of punch
    const k = Fv.normalize(), b = new V().addScaledVector(side, sg).addScaledVector(UP, 0.18)
    if (mine) { const u = Math.min(sm(act.t / act.take.hitTime), sm((act.take.end - act.t) / 0.16)), z = act.p.kind === 'straight' ? t1.copy(UP).addScaledVector(side, sg * 0.25) : act.p.kind === 'hook' ? t1.copy(UP).multiplyScalar(0.8).addScaledVector(fwd, 0.75) : t1.copy(fwd).addScaledVector(side, sg * 0.35); b.lerp(z, u) }
    if (ps.arms?.back) b.lerp(t1.set(0, ps.arms.back[1], 0).addScaledVector(side, sg * ps.arms.back[0]).addScaledVector(fwd, ps.arms.back[2]), armsW); if (hang) b.lerp(t1.copy(side).multiplyScalar(sg).addScaledVector(fwd, 0.3), hang)
    align(S.knuckle, S.back, k, b, W[wr]); const mid = ix[`lowerarm02.${s}`]; W[mid].copy(W[fa]).slerp(W[wr], 0.5); this.mid ??= {}; this.mid[s] = [mid, W[mid].clone(), wr]
    P[ix[`lowerarm01.${s}`]].copy(elbow); P[wr].copy(wrist)
  }
  leg(s, dt, f, act, w, yaw) {
    const { W, P, ix } = this, S = this.seg[s], b = this.feet[s], hip = P[ix[`upperleg01.${s}`]], ps = this.pose
    // driving off the back foot: hip rotation past the stance pivots the boot on its ball and lifts the heel
    const hz = t1.set(0, 0, 1).applyQuaternion(W[ix.root]), hipYaw = Math.atan2(hz.x, hz.z), turn = clamp(wrap(hipYaw - yaw - ps.blade), -0.2, 1.6) * w
    let heelT; const piv = s === 'R' ? turn * 0.75 : clamp(-wrap(hipYaw - yaw + 0.62), -0.5, 0.7) * -0.45 * w; heelT = (s === 'R' ? 0.13 + 0.42 * clamp(turn) : 0.03 + 0.25 * clamp(-piv * 2)) * (1 - ps.sit) * (1 - this.calm) * (1 - ps.walk * 0.8) * (1 - 0.45 * (f.fatigue ?? 0))
    if (ps.kneel) heelT = heelT * (1 - ps.kneel) + (s === 'R' ? 1.15 : 0.05) * ps.kneel
    b.heel += (heelT - b.heel) * Math.min(1, dt * 18); const pv = b.piv ?? 0; b.piv = pv + (piv - pv) * Math.min(1, dt * 22); if (Math.abs(b.piv - pv) / Math.max(dt, 0.004) > 4 && b.t >= 1) this.events.push({ type: 'pivot', p: b.p.clone(), yaw: b.yaw + b.piv, amount: Math.abs(b.piv - pv) })
    const lift = b.lift ?? 0, Y = b.yaw + b.piv + (s === 'L' ? 0.04 : -0.04), stride = Math.min(1, Math.hypot(f.vx, f.vz) * 1.4) * this.calm
    // walking: the heel peels up behind, the toe lifts through the swing, and the foot lands heel first
    let roll = 0; if (stride > 0.02) { const rel = (b.p.x - f.x) * Math.sin(yaw) + (b.p.z - f.z) * Math.cos(yaw); roll = b.t < 1 ? 0.62 * (1 - sm(b.t / 0.5)) - 0.3 * sm((b.t - 0.45) / 0.4) : rel < -0.06 ? 0.62 * sm((-rel - 0.06) / 0.28) : -0.3 * (b.land = Math.max(0, (b.land ?? 0) - dt / 0.12)); roll *= stride }
    b.roll = (b.roll ?? 0) + (roll - (b.roll ?? 0)) * Math.min(1, dt * 26)
    const pitch = b.heel + b.roll + (lift > 0 && !stride ? Math.sin(b.t * Math.PI) * 0.22 * (b.t < 0.6 ? 1 : -0.2) : 0)
    const fq = W[ix[`foot.${s}`]].setFromEuler(new THREE.Euler(pitch, Y, 0, 'YXZ')), ball = new V(0, -0.066, BALL)
    const an = new V(b.p.x, 0.01 + lift + Math.max(0, Math.sin(-pitch)) * 0.2, b.p.z).add(t2.set(0, 0, BALL - 0.06).applyQuaternion(yq(b.yaw))).sub(ball.applyQuaternion(fq))
    const A = S.th.length(), B = S.sh.length(), max = (A + B) * 0.995; let d = t3.copy(an).sub(hip).clone(), l = d.length()
    if (l > max) { // leg at full stretch: the heel comes up rather than the foot sliding
      const k = (l - max) / l; an.addScaledVector(d, -k); l = max }
    d = an.clone().sub(hip).normalize(); const pole = new V(Math.sin((Y + hipYaw) / 2 + wrap(hipYaw - Y) * 0), 0, Math.cos((Y + hipYaw) / 2)); { const m = Y + wrap(hipYaw - Y) * 0.4; pole.set(Math.sin(m), ps.sit * 0.6, Math.cos(m)) } pole.addScaledVector(d, -pole.dot(d)).normalize()
    const ca = clamp((A * A + l * l - B * B) / (2 * A * l), -1, 1), knee = hip.clone().addScaledVector(d, A * ca).addScaledVector(pole, A * Math.sqrt(1 - ca * ca)), u = knee.clone().sub(hip), v = an.clone().sub(knee), fr = t5.set(0, 0, 1).clone(), px = pole.clone()
    align(S.th, fr, u, px, W[ix[`upperleg01.${s}`]]); align(S.sh, fr, v, px, W[ix[`lowerleg01.${s}`]])
  }
  write() {
    const { W } = this
    for (const s of ['L', 'R']) { const m = this.mid[s]; W[m[0]].copy(m[1]) }
    for (let i = 0; i < this.names.length; i++) { const p = this.par[i], b = this.bones[i]; if (this.names[i].startsWith('eye')) continue; if (p < 0) { b.quaternion.copy(W[i]); b.position.copy(this.P[i]) } else b.quaternion.copy(W[p]).invert().multiply(W[i]) }
  }
}
