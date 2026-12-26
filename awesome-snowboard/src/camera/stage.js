// The menu's own set. A rider posed for the camera on open snow, never the one you were just riding, and a short live view of
// each place you can drop in. Nothing here touches the simulation.
import * as THREE from 'three'
import { RiderView } from '../render/rider.js'
import { Ghost } from '../sim/state.js'
import { fromBasis } from '../sim/vec.js'
import { clamp, damp, lerp, smooth } from '../sim/noise.js'
import { scene, scenes } from '../world/shots.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), GOLD = 17.15
// things a rider does while waiting, as [what, seconds]; the list repeats
const IDLE = [['view', 5], ['camera', 2.6], ['far', 4], ['goggles', 2.8], ['view', 4.5], ['board', 2.4], ['far', 4.4], ['camera', 2.2]]
const at = (t) => { let L = 0; for (const [, d] of IDLE) L += d; t %= L; for (const [k, d] of IDLE) { if (t < d) return [k, t, d]; t -= d } return ['view', 0, 1] }

export class Stage {
  constructor(game) { this.g = game; this.on = false; this.list = scenes(game.world); this.shots = {}; this.s = new Ghost(); this.t = 0; this.id = 'home'; this.want = 'home'; this.hold = 0; this.dark = 0; this.look = V(0, 0, 1); this.close = 0; this.eye = V(); this.aim = V() }
  shot(id) { return (this.shots[id] ??= scene(this.g.world, this.list[id] ?? this.list.home)) }
  // the player's own outfit and board, always clean
  rider() { const g = this.g, m = g.me, key = `${m.outfit} ${m.board} ${m.goofy}`; if (this.key !== key) { this.v?.dispose(); this.key = key; const v = (this.v = new RiderView(g.assets, { outfit: m.outfit, board: m.board, goofy: m.goofy, near: 9 })); v.s = this.s; v.terrain = g.world.terrain; v.poser.foot = (x, an) => this.foot(x, an); v.poser.reach = (x, t, sh, b) => this.reach(x, t, sh, b); g.e.scene.add(v.object) } return this.v }
  enter() { this.g.e.pace('menu'); this.on = true; this.id = this.want = 'home'; this.hold = 0; this.dark = 1; this.t = 0; this.close = 0; this.cut() }
  leave() { this.g.e.pace('ride'); if (!this.on) return; this.on = false; if (this.v) this.v.object.visible = false; this.g.e.post.view.dof = 0; this.g.weather.look(this.g.e.w); this.cut() }
  cut() { this.g.rig.fresh = true; this.g.e.post.cut = true; this.g.snap = 2; this.first = true }
  // which place to show; the picture only changes once the pointer has settled
  peek(id) { const w = this.list[id] ? id : 'home'; if (w === this.want) return; this.want = w; this.hold = w === 'home' ? 0.9 : 0.3 }
  // the picture has its own evening unless an hour or sky was picked in Options, which should then be seen
  light(w) { const o = this.g.opts, q = this.g.shared; if ((q?.day ?? o.day) === 'auto') w.hour = this.list[this.id]?.hour ?? GOLD; if ((q?.sky ?? o.sky) === 'auto') { const low = (this.at?.p[1] ?? 1300) < 1150; w.storm = 0.03; w.snow = 0; w.warm = 0.25; w.fresh = 0; w.mist = low ? 0 : 0.5; w.mistY = 760 } }
  // ------------------------------------------------------------ the pose
  // out of the bindings the boots stand on the snow, a shoulder's width apart
  foot(x, an) { if (!this.stood) return null; const A = this.at, sd = x === 'L' ? 1 : -1, r = this.side, f = this.face; an.set(...A.p).addScaledVector(r, sd * 0.155).addScaledVector(f, sd * (this.g.me.goofy ? 1 : -1) * 0.07); an.y = this.g.world.terrain.height(an.x, an.z) + this.v.poser.ankle - 0.045; return f.clone().addScaledVector(r, sd * 0.3).normalize() }
  reach(x, t, sh, { cf, cu, cx }) {
    const sd = x === 'L' ? 1 : -1, [k, a, d] = this.act, w = smooth(0, 0.55, a) * smooth(d, d - 0.6, a), H = this.v.headPos
    if (!this.stood) { t.copy(sh).addScaledVector(cx, sd * 0.2).addScaledVector(cu, -0.42).addScaledVector(cf, 0.15); return }
    if (sd === -this.free) { t.copy(this.grip); return } // one hand on the nose of the board
    t.copy(sh).addScaledVector(cx, sd * 0.085).addScaledVector(cu, -0.44).addScaledVector(cf, 0.13 + 0.012 * Math.sin(this.t * 0.9)); if (k === 'goggles') t.lerp(V().copy(H).addScaledVector(cx, sd * 0.105).addScaledVector(cf, 0.085).addScaledVector(cu, 0.015 * Math.sin(a * 7)), w)
  }
  // ------------------------------------------------------------ each frame
  draw(dt) {
    const g = this.g, e = g.e, T = g.world.terrain, c = e.cam, P = e.post.view, shut = g.menuClose; this.t += dt; if (this.hold > 0) this.hold -= dt; const turn = this.want !== this.id && this.hold <= 0 && !shut; if (turn && this.dark >= 1) { this.id = this.want; this.cut() }
    this.dark = clamp(this.dark + (turn ? dt * 6.5 : -dt * 2.6)); if (!g.fading) P.fade = this.dark * this.dark * (3 - 2 * this.dark); if (shut && this.id !== 'home') { this.id = this.want = 'home'; this.cut() }
    const A = (this.at = this.shot(this.id)), v = this.rider(), s = this.s, home = this.id === 'home', t = this.t, goofy = g.me.goofy; this.stood = home; this.act = at(t + (home ? 0 : 6)); this.free = goofy ? -1 : 1; const ck = (this.close = this.first ? (shut ? 1 : 0) : damp(this.close, shut ? 1 : 0, 3.2, dt))
    // body: at home it stands open to the lens, looking past it; at a drop-in it is strapped in, looking down the line
    const toCam = V(A.cam[0] - A.p[0], 0, A.cam[2] - A.p[2]).normalize(), right = V().crossVectors(toCam, UP).negate(), n = home ? [0, 1, 0] : T.normal(A.p[0], A.p[2], [0, 1, 0], 1.2), sway = Math.sin(t * 0.43) * 0.6 + Math.sin(t * 0.71 + 1) * 0.4
    // right is the picture's right-hand side as seen from the lens
    const face = home ? toCam.clone().multiplyScalar(0.8).addScaledVector(right, -0.6).normalize() : V(Math.sin(A.mid), 0, Math.cos(A.mid)); this.face = face; this.side = V().crossVectors(UP, face) // the rider's own left
    const toe = goofy ? -1 : 1, f = home ? V().crossVectors(UP, face).multiplyScalar(toe) : face.clone().applyAxisAngle(UP, toe * 0.95) // the board lies across the way the body faces
    f.addScaledVector(V(...n), -f.dot(V(...n))).normalize(); s.q = fromBasis(n, f.toArray(), s.q); s.p[0] = A.p[0]; s.p[1] = T.height(A.p[0], A.p[2]) + (home ? -0.02 : 0); s.p[2] = A.p[2]; s.v[0] = s.v[1] = s.v[2] = 0
    Object.assign(s, { mode: 'ground', phi: 0, lean: home ? 0.02 * sway : 0.03 * sway, fore: 0.05 * sway, L: (home ? (v.poser.len.ul + v.poser.len.ll) * 0.985 + v.poser.ankle + 0.03 : 0.88) + 0.004 * Math.sin(t * 1.5), sink: 0, wind: 0, gload: 1, crouch: 0, grab: null, tweak: 0, press: 0, dir: 1, slip: 0, spin: 0, flip: 0, modeT: 9, powder: 0, handF: 0, handB: 0, skate: 0, towed: 0, point: 0 }); s.bal[0] = 0.05 * sway; s.bal[1] = 0
    const eye = v.headPos, cam = V().copy(c.position).sub(eye), out = V(Math.sin(A.mid), 0, Math.cos(A.mid)), look = { view: right.clone().multiplyScalar(-1).addScaledVector(toCam, 0.35).addScaledVector(UP, -0.08), far: right.clone().multiplyScalar(-1).addScaledVector(toCam, -0.15).addScaledVector(UP, 0.05), camera: cam, goggles: toCam.clone().addScaledVector(right, -0.7).addScaledVector(UP, -0.12), board: right.clone().addScaledVector(toCam, 1).addScaledVector(UP, -0.25) }[this.act[0]]
    if (!home) look.copy(this.act[0] === 'camera' ? cam : out).addScaledVector(UP, this.act[0] === 'camera' ? 0 : -0.12); look.normalize(); this.look.lerp(look, this.first ? 1 : 1 - Math.exp(-3.4 * dt)).normalize(); s.look = this.look.toArray()
    // the board stands on its tail in the snow with the graphic to the lens; the hand sits just under the nose
    const bs = V().crossVectors(UP, face).multiplyScalar(-this.free), foot = V(...A.p).addScaledVector(bs, 0.55).addScaledVector(face, 0.1); foot.y = T.height(foot.x, foot.z) - 0.07; const lean = V(0, 1, 0).addScaledVector(bs, -0.13).addScaledVector(face, -0.03).normalize(), mid = foot.clone().addScaledVector(lean, 0.78); this.grip = foot.clone().addScaledVector(lean, 1.17).addScaledVector(bs, -0.145).addScaledVector(toCam, 0.015)
    v.u.uCaked.value = 0; v.u.uFrost.value = 0; v.u.uHide.value = 0; v.waveT = 0; if (this.first) { v.poser.first = true; v.object.visible = true } v.update(s, Math.max(dt, 0.0001), c, g.world.env.wind.map((q) => q * 0.35)); v.object.visible = true
    if (home) { const z = lean, y = toCam.clone().multiplyScalar(-1).addScaledVector(right, -0.25); y.addScaledVector(z, -y.dot(z)).normalize(); v.board.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(y, z), y, z)); v.board.position.copy(mid).sub(v.origin); v.snowTop.value = 0.1 }
    // lens: a slow drift that never leaves the ground it was checked on
    const d = Math.hypot(A.cam[0] - A.p[0], A.cam[2] - A.p[2]), want = lerp(d, 3, ck), swing = Math.sin(t * 0.09) * 0.045, a = A.a + swing + ck * 0.05, px = A.p[0] - Math.sin(a) * want, pz = A.p[2] - Math.cos(a) * want, py = Math.max(lerp(A.cam[1], A.p[1] + 1.12, ck) + Math.sin(t * 0.13) * 0.05, T.height(px, pz) + 0.5); this.eye.set(px, py, pz)
    const m = A.mid + swing * 0.5 + ck * (0.31 - (A.mid - A.a)), tilt = lerp(A.tilt ?? 0, -0.075, ck); this.aim.set(px + Math.sin(m) * 10, py + tilt * 10, pz + Math.cos(m) * 10); c.up.set(0, 1, 0); c.position.copy(this.eye); c.position.x += Math.sin(t * 0.8) * 0.004; c.position.y += Math.sin(t * 1.1 + 2) * 0.004; c.lookAt(this.aim); c.fov = lerp(home ? 40 : 48, 38, ck); c.near = 0.1
    P.fish = P.frost = P.wet = P.desat = P.goggle = P.flash = 0; P.dof = 0; e.post.keep.set(A.p[0], A.p[1] + 1, A.p[2]); g.particles.hero.value.set(0, 1e6, 0); this.first = false
  }
}
