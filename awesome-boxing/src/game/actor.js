// One boxer on screen: model, rig and face, plus everything a punch leaves behind on them.
import * as THREE from 'three'
import { FighterModel } from '../render/fighter.js'
import { LOOKS } from '../render/looks.js'
import { Rig, boxing } from '../anim/rig.js'
import { Face } from '../anim/face.js'
import { Ragdoll } from '../physics/ragdoll.js'

const V = THREE.Vector3, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), a1 = new V(), a2 = new V(), a3 = new V(), q1 = new THREE.Quaternion(), DOWN = new V(0, -1, 0)
export class Actor {
  static async load(name, motion, id) { return new Actor(await FighterModel.load(name, LOOKS[name]), motion, id) }
  constructor(model, motion, id) {
    this.model = model; this.id = id; this.rig = new Rig(model, motion, id); this.face = new Face(model, id); this.look = LOOKS[model.name]; this.sweat = 0.12; this.bleeds = []; this.gloveBlood = { L: 0, R: 0 }; this.glow = 0; this.down = 0
    // a light point cloud of the resting surface, used to snap contact points onto the skin
    this.surf = Object.fromEntries(['head', 'body'].map((n) => { const g = model.meshes[n].geometry, p = g.attributes.position, nn = g.attributes.normal, step = n === 'head' ? 2 : 1, o = []; for (let i = 0; i < p.count; i += step) o.push(p.getX(i), p.getY(i), p.getZ(i), nn.getX(i), nn.getY(i), nn.getZ(i)); return [n, new Float32Array(o)] }))
    this.eyeRest = { L: new V(...model.meta.joints['eye.L']), R: new V(...model.meta.joints['eye.R']) }
  }
  snapPose(dt) { const r = this.rig, mk = () => ({ P: r.P.map((p) => p.clone()), W: r.W.map((q) => q.clone()) }), s = (this.older ??= mk()); r.P.forEach((p, i) => s.P[i].copy(p)); r.W.forEach((q, i) => s.W[i].copy(q)); this.prevDt = dt }
  // drop the body from exactly where it is
  fall(e, mode) { this.ragdoll?.dispose(); this.ragdoll = new Ragdoll(this.rig, this.older, this.prevDt || 1 / 60, e, mode); this.rig.first = false }
  // nearest skin point to a resting-space position
  snap(region, p, out, nor) { const s = this.surf[region]; let b = 1e9, k = 0; for (let i = 0; i < s.length; i += 6) { const d = (s[i] - p.x) ** 2 + (s[i + 1] - p.y) ** 2 + (s[i + 2] - p.z) ** 2; if (d < b) { b = d; k = i } } out.set(s[k], s[k + 1], s[k + 2]); nor?.set(s[k + 3], s[k + 4], s[k + 5]); return out }
  bone(n) { const i = this.rig.ix[n]; return { q: this.rig.W[i], p: this.rig.P[i], r: this.rig.rest[i] } }
  toRest(n, world, out) { const b = this.bone(n); return out.copy(world).sub(b.p).applyQuaternion(q1.copy(b.q).invert()).add(b.r) }
  toWorld(n, rest, out) { const b = this.bone(n); return out.copy(rest).sub(b.r).applyQuaternion(b.q).add(b.p) }
  reset() { this.model.dmgHead.reset(); this.model.dmgBody.reset(); this.bleeds = []; this.sweat = 0.12; this.gloveBlood = { L: 0, R: 0 }; this.trunkBlood = 0; this.down = 0; this.ragdoll?.dispose(); this.ragdoll = null; this.rig.first = true; this.rig.pose = boxing(); this.face.mood = 'fight'; this.watch = this.face.tend = null; this.model.guardIn(true) }
  hit(e, f, ctx) {
    ctx.other.squash(e.hand, clamp((e.force / 1000) * (e.quality === 'glancing' ? 0.25 : e.blocked ? 0.5 : 0.75) + 0.1))
    this.rig.impact(e, 1); const k = e.force / 1000, dir = a1.set(...e.dir).clone(), at = new V(...e.point), M = this.model, wet = clamp(this.sweat)
    if (e.blocked) { ctx.spray.burst(at, dir, dir.clone().negate(), Math.round(3 + k * 5 * wet), 1.6 + k * 0.5, 0, 0.9); return }
    const head = e.target === 'head', bone = head ? 'head' : at.y > 1.24 ? 'spine01' : at.y > 1.12 ? 'spine03' : 'spine05', rest = this.toRest(bone, at, new V()), rd = dir.clone().applyQuaternion(q1.copy(this.bone(bone).q).invert()), n = new V(), p = this.snap(head ? 'head' : 'body', rest, new V(), n)
    M.hit(p, rd, clamp(k * (head ? 0.42 : 0.5), 0.12, 1.5))
    if (head) {
      const D = M.dmgHead, z = e.zone, eye = z?.startsWith('eye'), sw = f.swell[e.side] ?? 0; this.face.hit(e, rd, clamp(k * 0.42, 0.1, 1.4))
      if (e.quality === 'glancing') { D.stamp(p, 0.02, [0.025, 0, 0, 0]); if (!e.cut) { ctx.spray.burst(at, dir, dir.clone().negate(), Math.round(3 + k * 8 * wet), 1.6, 0); return } }
      D.stamp(p, 0.024 + 0.006 * k, [0.02 + 0.026 * k, 0.005 * k, 0, 0])
      if (eye || z?.startsWith('cheek')) { const E = this.eyeRest[e.side], s = e.side === 'L' ? 1 : -1, amt = clamp((e.swell ?? 0) * (eye ? 0.95 : 0.7)); D.stamp(this.snap('head', a2.set(E.x + s * 0.012, E.y - 0.02, E.z + 0.02), new V()), 0.03, [0.012 + amt * 0.9, amt, 0, 0]); D.stamp(this.snap('head', a2.set(E.x + s * 0.012, E.y + 0.02, E.z + 0.02), new V()), 0.024, [0.006 + amt * 0.6, amt * 0.8, 0, 0]); void sw }
      if (e.cut) { const E = this.eyeRest[e.cut], s = e.cut === 'L' ? 1 : -1, high = Math.random() < 0.65, c = this.snap('head', a2.set(E.x + s * (0.006 + Math.random() * 0.016), E.y + (high ? 0.026 : -0.03) + (Math.random() - 0.5) * 0.008, E.z + 0.03), new V()), t = new V(1, (Math.random() - 0.5) * 0.7 - s * 0.2, 0).normalize(); D.stamp(c, 0.0012 + 0.0004 * k, [0, 0.03, 0.3, 1], t, 7 + Math.random() * 5); D.stamp(c, 0.007, [0.22, 0.12, 0.1, 0], t, 1.8); this.bleed(c, 'cut', e.cut, high ? 1 : 0.7) }
      if (e.nose) for (const s of [-1, 1]) if (s > 0 || Math.random() < 0.5) this.bleed(this.snap('head', a2.set(s * 0.008, this.eyeRest.L.y - 0.047, this.eyeRest.L.z + 0.045), new V()), 'nose', null, 0.8)
      if (e.lip) { const c = this.snap('head', a2.set((Math.random() - 0.5) * 0.03, this.eyeRest.L.y - 0.074, this.eyeRest.L.z + 0.03), new V()); D.stamp(c, 0.003, [0.2, 0.2, 0.5, 0.8], new V(0.3, 1, 0).normalize(), 2); this.bleed(c, 'lip', null, 0.5) }
      const bleeding = Math.max(f.cut.L, f.cut.R, f.cut.nose, f.cut.lip), back = n.clone().applyQuaternion(this.bone('head').q)
      ctx.spray.burst(at, dir, back, Math.round((12 + k * 36) * (0.3 + wet)), 1.5 + k * 1.5, 0); if (bleeding > 0.1) { ctx.spray.burst(at, dir, back, Math.round(k * 11 * bleeding), 1.2 + k * 1.15, 1); ctx.other.gloveBlood[e.hand] = clamp(ctx.other.gloveBlood[e.hand] + 0.02 * k * bleeding); D.stamp(p, 0.018, [0, 0, 0.25 * bleeding, 0]) }
    } else { M.dmgBody.stamp(p, 0.05 + 0.012 * k, [0.022 + 0.032 * k, 0.007 * k, 0, 0]); ctx.spray.burst(at, dir, n.clone().applyQuaternion(this.bone(bone).q), Math.round((6 + k * 18) * (0.2 + wet)), 1.2 + k * 0.8, 0, 0.9); if (ctx.other.gloveBlood[e.hand] > 0.12) M.dmgBody.stamp(p, 0.035, [0, 0, 0.35 * ctx.other.gloveBlood[e.hand], 0]) }
  }
  // leather gives where it lands
  squash(hand, k) { this.press ??= { L: 0, R: 0 }; this.press[hand] = Math.max(this.press[hand], k) }
  bleed(p, kind, side, k) { const old = this.bleeds.find((b) => b.kind === kind && b.src.distanceTo(p) < 0.012); if (old) { old.k = Math.min(1.2, old.k + 0.3); return } if (this.bleeds.length < 9) this.bleeds.push({ src: p.clone(), at: p.clone(), kind, side, k, run: 0, t: 0, w: 0.0021 + Math.random() * 0.001 }) }
  // Blood crawls down over the resting surface in whatever direction gravity points for the head right now.
  flow(dt, f, ctx) {
    if (!this.bleeds.length) return; const g = a3.copy(DOWN).applyQuaternion(q1.copy(this.bone('head').q).invert()), D = this.model.dmgHead
    for (const b of this.bleeds) {
      const open = b.kind === 'cut' ? f.cut[b.side] : f.cut[b.kind], rate = clamp(open * 1.5) * b.k; if (rate < 0.03) continue; b.t += dt * (0.3 + rate); if (b.t < 0.07) continue; b.t = 0
      const step = 0.0016 + 0.0022 * rate; b.run += step; const q = this.snap('head', a2.copy(b.at).addScaledVector(g, step * 2.4), new V()); if (q.distanceTo(b.at) < 0.0004) b.stuck = (b.stuck ?? 0) + 1; else b.stuck = 0
      q.lerp(a2.copy(b.at).addScaledVector(g, step), 0.6); q.x += (Math.random() - 0.5) * 0.0009; D.stamp(q, b.w * (0.8 + 0.5 * Math.random()), [0, 0, 0.42, 0], g, 1.7); b.at.copy(q)
      if (b.stuck > 5 || b.run > 0.05 + rate * 0.12 || q.y < 1.6) { if (rate > 0.3 && Math.random() < 0.7) ctx.spray.drip(this.toWorld('head', b.at, a2), 1, 0.0025 + 0.002 * rate); if (rate > 0.35) this.model.dmgBody.stamp(this.snap('body', a2.set(b.src.x * 1.4 + (Math.random() - 0.5) * 0.05, 1.4 + Math.random() * 0.06, 0.12), new V()), 0.006 + Math.random() * 0.006, [0, 0, 0.5, 0], new V(0, 1, 0), 2 + Math.random() * 3); b.at.copy(b.src); b.at.x += (Math.random() - 0.5) * 0.006; b.run = 0; b.stuck = 0; b.w = 0.0017 + Math.random() * 0.0014 }
    }
  }
  // corner treatment: what: 'ice' | 'enswell' | 'vaseline' | 'water'; p is a resting-space point under the tool
  treat(what, p, dt) {
    const D = this.model.dmgHead
    if (what === 'enswell') { D.stamp(p, 0.026, [-0.05 * dt, -0.3 * dt, 0, 0]); D.stamp(p, 0.02, [0, 0, -0.5 * dt, 0]) } else if (what === 'vaseline') D.stamp(p, 0.02, [0, 0, -1.4 * dt, -0.22 * dt]); else if (what === 'ice') { D.stamp(p, 0.05, [-0.05 * dt, -0.05 * dt, -0.6 * dt, 0]); this.model.shared.uFlush.value = Math.max(0, this.model.shared.uFlush.value - dt * 0.03) } else if (what === 'water') { this.sweat = Math.min(1, this.sweat + dt * 0.03); D.stamp(p, 0.035, [0, 0, -0.5 * dt, 0]) }
  }
  update(dt, f, o, ctx, extra = 0) {
    const S = this.model.shared, effort = f.act ? 1 : 0.3; if (ctx.live) this.sweat = clamp(this.sweat + dt * (0.0032 + 0.006 * effort) * (1 + (f.fatigue ?? 0)), 0, 1); S.uSweat.value += (this.sweat - S.uSweat.value) * Math.min(1, dt * 2)
    S.uFlush.value += (clamp(0.12 + (f.fatigue ?? 0) * 0.75 + this.sweat * 0.3) - S.uFlush.value) * Math.min(1, dt * 0.3)
    if (!this.ragdoll) this.snapPose(dt)
    this.rig.update(dt, f, o, extra); if (this.ragdoll) { const k = f.state === 'down' ? 1 : 0; this.down += (k * (this.ragdoll.mode === 'out' ? 1 : 0.55) * (1 - (this.ragdoll.waking ?? 0) * 0.7) - this.down) * Math.min(1, dt * 7); if (this.ragdoll.apply(this.rig, dt)) { this.ragdoll.dispose(); this.ragdoll = null } } else this.down = Math.max(0, this.down - dt)
    this.flow(dt, f, ctx); this.model.group.updateMatrixWorld(true); this.face.update(dt, f, this.rig.breath, this.watch ?? this.rig.look, this.down)
    for (const h of ['L', 'R']) { const u = this.model.meshes[`glove${h}`].material.userData, p = this.press; u.blood.value = this.gloveBlood[h]; if (p) { p[h] *= Math.exp(-dt * 13); u.squash.value = p[h] } } this.model.meshes.trunks.material.userData.blood.value = clamp(Math.max(f.cut?.L ?? 0, f.cut?.R ?? 0, f.cut?.nose ?? 0) * 0.35)
    this.model.update(dt, ctx.renderer)
  }
}
