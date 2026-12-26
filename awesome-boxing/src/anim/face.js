// Expression from condition: grit while punching, shock on contact, mouth-breathing, heavy lids, wandering eyes.
import * as THREE from 'three'
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), sm = (t) => { t = clamp(t); return t * t * (3 - 2 * t) }
const E = new THREE.Euler(), Q = new THREE.Quaternion(), V = new THREE.Vector3()
export class Face {
  constructor(model, id) { this.m = model; this.id = id; this.cur = {}; this.t = id * 5; this.blink = 1 + id; this.b = 0; this.hitT = 9; this.hitK = 0; this.jaw = { x: 0, v: 0, o: 0, ov: 0 }; this.gaze = { x: 0, y: 0 }; this.dart = { x: 0, y: 0, t: 0 }; this.seed = id * 11.3; this.mood = 'fight' }
  // dir in the head's own space: +x is the boxer's left
  hit(e, dir, strength) { this.hitT = 0; this.hitK = strength; const j = this.jaw, low = e.zone === 'jaw' || e.zone === 'mouth' ? 1 : 0.4; j.v += dir.x * strength * 62 * low; j.ov += strength * (e.kind === 'upper' ? -14 : 9) * low; if (e.kind === 'upper') this.clack = 0.12 }
  update(dt, f, breath, look, down = 0) {
    this.t += dt; this.hitT += dt; const T = {}, tired = f.fatigue ?? 0, stun = Math.max(f.stun ?? 0, down), daze = Math.max(f.daze ?? 0, down), act = f.act && !f.act.done, n = (k, s = 1) => Math.sin(this.t * s + this.seed + k * 2.1)
    const gas = sm((tired - 0.22) / 0.6), inhale = 0.5 + 0.5 * Math.sin(breath), out = Math.max(0, -Math.sin(breath)), shock = Math.exp(-this.hitT * 7) * clamp(this.hitK * 1.3), wince = Math.exp(-((this.hitT - 0.16) ** 2) * 60) * clamp(this.hitK * 1.5), slack = clamp(daze * 0.9 + stun * 0.5 - 0.15), pain = clamp(Math.exp(-this.hitT * 1.6) * this.hitK * 1.2 + (1 - (f.wind ?? 1)) * 0.5)
    const rest = this.mood === 'rest' ? 1 : 0, live = 1 - rest, tend = this.tend, calm = this.mood !== 'fight' ? 0.35 : 1, win = this.mood === 'win' ? 1 : 0
    T.browDown = 0.27 * calm * (1 - slack) + 0.3 * (act ? 1 : 0) + wince * 0.6 - shock * 0.7 - win * 0.3; T.browInnerUp = gas * (0.42 - 0.24 * rest) + slack * 0.45 + shock * 0.6 + pain * 0.25 + win * 0.2; T.squint = 0.11 * calm + (act ? 0.3 : 0) + wince * 0.6 + pain * 0.2 + win * 0.35; T.sneer = (act ? 0.4 : 0) + wince * 0.55 + pain * 0.3 * live + gas * 0.08 * live
    T.wide = shock * 0.9 + slack * 0.08; T.stretch = (act ? 0.26 : 0) + shock * 0.35 + pain * 0.2 + wince * 0.4; T.press = act ? 0.3 : (1 - gas) * 0.22 * calm; T.upper = (act ? 0.16 : 0) + gas * 0.07 * inhale * live + wince * 0.45 + pain * 0.14 * live + win * 0.35; T.lower = (act ? 0.12 : 0) + gas * 0.12 * live + slack * (0.35 - 0.2 * rest) + shock * 0.3 + win * 0.3; T.frown = gas * (0.18 - 0.08 * rest) + pain * (0.36 - 0.24 * rest) + slack * 0.2; T.funnel = gas * out * (0.4 - 0.12 * rest) + (act ? 0.15 : 0); T.puff = out * gas * 0.3 + wince * 0.12; T.pucker = act ? 0.12 : gas * out * 0.22
    // the jaw is a loose hinge: springs shut when fresh, hangs when spent, and gets knocked sideways
    const j = this.jaw, open = 0.02 + gas * (rest ? 0.04 + 0.12 * inhale : 0.17 + 0.22 * inhale) + (tend?.drink ? 0.2 : 0) + slack * (0.4 - 0.25 * rest) + shock * 0.35 + win * 0.32 - (act ? 0.02 : 0), h = Math.min(dt, 0.033), tight = 1 - 0.55 * slack
    for (let i = 0; i < 4; i++) { const s = h / 4; j.v += (-j.x * 420 * tight - j.v * 22) * s; j.x = clamp(j.x + j.v * s, -1.25, 1.25); j.ov += ((open - j.o) * 260 * tight - j.ov * 24) * s; j.o = clamp(j.o + j.ov * s, 0, 0.95) }
    if (this.clack > 0) { this.clack -= dt; j.o = Math.min(j.o, 0.02) }
    // lids: blinks slow down with fatigue, droop when dazed, and swell shut
    if ((this.blink -= dt) < 0) { this.blink = Math.random() < 0.14 ? 0.24 : 1.6 + 3.4 * Math.random() + 0.6 * tired; this.b = 1; this.bd = 0.13 + tired * 0.16 + daze * 0.25 } if (this.b > 0) this.b = Math.max(0, this.b - dt / (this.bd ?? 0.14)); const bl = Math.sin(this.b * Math.PI), droop = sm((tired - 0.45) / 0.6) * (0.12 - 0.07 * rest) + daze * (0.34 - 0.14 * rest) + down * 0.5, flinch = Math.exp(-((this.hitT - 0.05) ** 2) * 500) * clamp(this.hitK * 2)
    const L = clamp(droop + Math.max(0, this.gaze.y) * 0.5 + 0.06 * n(1, 0.7) * daze + bl + flinch), sw = f.swell ?? { L: 0, R: 0 }, ease = (k, v, r) => { const c = this.cur[k] ?? 0; const x = c + (v - c) * Math.min(1, dt * r); this.cur[k] = x; this.m.morph(k, x) }
    for (const [S, s, q] of [['Left', 'L', 1], ['Right', 'R', -1]]) {
      // swelling narrows the eye slowly and finally closes it completely; it never parks at a thin bright slit
      const w = sw[s] ?? 0, shut = 0.5 * sm((w - 0.16) / 0.42) + 0.5 * sm((w - 0.5) / 0.2), asym = 1 + q * 0.12 * n(4, 0.3), near = tend ? (tend.side === s ? tend.near : tend.near * 0.25) : 0
      ease(`browDown${S}`, clamp(T.browDown * asym - w * 0.2), 16); ease(`eyeSquint${S}`, clamp(T.squint + w * 0.4 + near * (0.3 + (tend?.sting ?? 0) * 0.5)), 12); ease(`eyeWide${S}`, clamp((T.wide + Math.max(0, -this.gaze.y) * 0.9 + 0.05) * (1 - w) * (1 - near)), 30); ease(`eyeBlink${S}`, clamp(Math.max(L, shut, near * 0.96), 0, 1), near > 0.05 ? 14 : 42)
      ease(`noseSneer${S}`, clamp(T.sneer * asym), 18); ease(`mouthStretch${S}`, clamp(T.stretch), 18); ease(`mouthPress${S}`, clamp(T.press), 14); ease(`mouthUpperUp${S}`, clamp(T.upper * asym), 16); ease(`mouthLowerDown${S}`, clamp(T.lower), 14); ease(`mouthFrown${S}`, clamp(T.frown), 8); ease(`cheekSquint${S}`, clamp(T.squint * 0.8 + wince * 0.4 + w * 0.25), 16); ease(`browOuterUp${S}`, clamp(shock * 0.5 + slack * 0.12), 20)
    }
    ease('browInnerUp', clamp(T.browInnerUp), 10); ease('mouthFunnel', clamp(T.funnel), 12); ease('cheekPuff', clamp(T.puff), 14); ease('mouthPucker', clamp(T.pucker), 12); this.m.morph('jawOpen', j.o); this.m.morph('jawLeft', clamp(j.x)); this.m.morph('jawRight', clamp(-j.x)); this.m.morph('mouthLeft', clamp(j.x * 0.55)); this.m.morph('mouthRight', clamp(-j.x * 0.55))
    // eyes: quick darts between head and shoulders when sharp, slow unfocused drift when hurt
    const d = this.dart; if ((d.t -= dt) < 0) { d.t = (0.25 + Math.random() * 0.9) * (1 + rest); d.x = n(8, 17) * 0.05; d.y = n(9, 19) * 0.05 - 0.03 } const head = this.m.bones.head, glaze = clamp(daze * 1.2 + down)
    head.getWorldQuaternion(Q).invert(); V.copy(look).sub(head.getWorldPosition(new THREE.Vector3())).applyQuaternion(Q); const gx = clamp(Math.atan2(V.x, V.z) + d.x, -0.5, 0.5), gy = clamp(-Math.atan2(V.y - 0.04, Math.hypot(V.x, V.z)) + d.y, -0.2, 0.35), r = Math.min(1, dt * (26 - 21 * glaze))
    this.gaze.x += ((gx * (1 - glaze * 0.8) + n(5, 0.9) * 0.3 * glaze) - this.gaze.x) * r; this.gaze.y += ((gy * (1 - glaze * 0.8) - 0.2 * glaze + n(6, 0.6) * 0.16 * glaze - down * 0.5) - this.gaze.y) * r
    for (const [b, q] of [['eye.L', 1], ['eye.R', -1]]) this.m.bones[b].quaternion.setFromEuler(E.set(this.gaze.y, this.gaze.x + q * glaze * 0.07, 0, 'YXZ'))
    const eye = this.m.meshes.eyes.material.userData; eye.red.value = clamp(0.15 + tired * 0.35 + Math.max(sw.L, sw.R) * 0.4 + daze * 0.2); eye.glaze.value = glaze
  }
}
