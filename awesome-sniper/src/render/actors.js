// Everything alive or moving: soldiers and their rifles, the spotter, vehicles, the drone, and your own arms and rifle.
import * as THREE from 'three'
import { OUTFIT, PART, People, ROWS } from './people.js'
import { Copies, surface } from './surface.js'
import { mesh } from './shapes.js'
import { Ragdoll } from './ragdoll.js'
import { blank, fromBasis, qmul, qrot } from '../sim/body.js'
import { Plot, drone, helicopter, jeep, truck } from '../world/build.js'
import { PARTS, pose as poseDog } from './dog.js'
import { COUNT, draw as drawTargets, PARTS as MEN } from './targets.js'
import { clamp, damp, lerp, smooth, wrapPi } from '../sim/noise.js'

export const mat4 = (p, q) => { const [x, y, z, w] = q; return [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y), 0, 2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x), 0, 2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y), 0, p[0], p[1], p[2], 1] }
const SUIT = { none: { kit: 'field', camo: 0, ghillie: 0 }, forest: { kit: 'sniper', camo: 0, ghillie: 3 }, meadow: { kit: 'sniper', camo: 2, ghillie: 4 }, rock: { kit: 'sniper', camo: 5, ghillie: 5 } }, MAKE = { truck, bare: (p) => truck(p, { tilt: false }), jeep, helicopter }, bit = (n) => 2 ** PART[n]
const ME = ROWS - 1
export class Actors {
  constructor(engine) { this.e = engine; this.object = new THREE.Group(); this.caster = new THREE.Group(); this.dolls = []; this.rowOf = new Map() }
  async load(files, bodies, guns) {
    const e = this.e; this.bodies = bodies; this.guns = guns; this.people = new People(e); await this.people.load(files); this.object.add(this.people.object); this.caster.add(this.people.caster); this.arms = {}; const add = (k, geo, n, o) => { const c = (this.arms[k] = new Copies(e, geo, n, o)); c.count(0); this.object.add(c.object); if (c.caster) this.caster.add(c.caster); return c }
    for (const k of ['rifle', 'mg', 'marksman', 'glass']) add(k, mesh(guns[k].list), 40); this.cars = {}; for (const [k, f] of Object.entries(MAKE)) this.cars[k] = add(k, mesh(f(new Plot(0, 0, 0)).list), 4); this.cars.drone = add('drone', mesh(drone(new Plot(0, 0, 0)).list), 2); for (const [k, f] of Object.entries(PARTS)) add(k, f(), /per$|wer$/.test(k) ? 8 : 2); for (const [k, f] of Object.entries(MEN)) add(k, f(), COUNT[k], { cast: k === 'tgMan' })
    this.blade = add('blade', mesh([{ k: 'box', c: [0, 0, 0], h: [5.4, 0.02, 0.16], m: 'paint', t: [0.02, 0.02, 0.02] }]), 8); this.mine = {}; for (const k of ['kestrel', 'warden', 'drover', 'hush']) { const m = surface(e, { near: true }), o = new THREE.Mesh(mesh(guns[k].list), m); o.frustumCulled = false; o.visible = false; o.renderOrder = -5; this.object.add(o); this.mine[k] = o } this.me = blank(); this.view0 = { off: [0.07, 0.085, 0.02], drop: 0, sprint: 0, lag: [0, 0], bob: 0 }
  }
  // take a world to draw; the previous one's bodies are dropped
  attach(world) { this.w = world; for (const d of this.dolls) d.free(); this.dolls = []; this.rowOf.clear(); this.people.rows.fill(null); this.mineRow = null; this.view0.last = null }
  row(m) { let r = this.rowOf.get(m); if (r === undefined) { r = this.rowOf.size; if (r >= ME) return -1; this.rowOf.set(m, r) } return r }
  fall(m) { if (this.dolls.length > 5) { const i = this.dolls.findIndex((d) => d.done); this.dolls.splice(Math.max(0, i), 1)[0].free() } if (!m.ride) this.dolls.push(new Ragdoll(this.w, m, this.bodies[m.body])) }
  update(dt) {
    const w = this.w; if (!w) return; const e = this.e, n = { rifle: 0, mg: 0, marksman: 0, glass: 0 }, all = w.mate?.man ? [...w.people, w.mate.man] : w.people; for (const d of this.dolls) d.update(dt)
    for (const m of all) {
      const r = this.row(m); if (r < 0) continue; if (m.gone || m.unseen) { this.people.clear(r); continue } // distant people nobody looks at are posed less often
      const d = Math.hypot(m.p[0] - e.cam.position.x, m.p[2] - e.cam.position.z), v = e.view.eye, ahead = (m.p[0] - e.cam.position.x) * v.fwd.x + (m.p[2] - e.cam.position.z) * v.fwd.z > -8; if (ahead || d < 25 || (w.tick + r) % 12 === 0) { m.solve(); const S = m.suit ? SUIT[m.suit] : null, kit = S && m.role === 'mate' ? OUTFIT[S.kit] : OUTFIT[m.outfit]; this.people.put(r, { body: m.body, pose: m.pose, kit, camo: S && m.role === 'mate' ? S.camo : m.camo, ghillie: S && m.role === 'mate' ? S.ghillie : (m.ghillie ?? 3), face: m.face, seed: m.seed, wounds: this.gore === false ? null : m.wounds, paint: m.role === 'mate' || m.role === 'sniper' ? 0.8 : 0, gloves: m.seed > 0.6 ? 1 : 0, light: m.ride ? 0.6 : 1 }, this.bodies[m.body]) }
      const g = m.pose.gun; if (g) { const k = g.glass ? 'glass' : m.gun; if (this.arms[k] && n[k] < 40) this.arms[k].set(n[k]++, mat4(g.p, g.q)) } }
    for (const k in n) this.arms[k].count(n[k]); const c = {}; let b = 0; for (const v of w.vehicles) { const { f, r, u } = v.axes(), i = (c[v.kind] = (c[v.kind] ?? 0) + 1) - 1, M = [...f, 0, ...u, 0, ...r, 0, ...v.p, 1]; this.cars[v.kind].set(i, M); if (v.kind === 'helicopter') { const s = v.off ? 0.6 : 1; for (let j = 0; j < 4; j++) { const a = (v.rot = (v.rot ?? 0) + dt * 6 * s) + (j * Math.PI) / 4, q = v.out([0, 3.16, 0]), x = f.map((h, k) => h * Math.cos(a) + r[k] * Math.sin(a)), z = f.map((h, k) => -h * Math.sin(a) + r[k] * Math.cos(a)); this.blade.set(b++, [...x, 0, ...u, 0, ...z, 0, ...q, 1]) } } } this.blade.count(b); let q = 0; for (const d of w.drones) { if (w.player?.tool === 'drone' && d.home && !d.down) continue; /* you look out of it */ const y = d.yaw, f = [Math.sin(y), 0, -Math.cos(y)], r = [Math.cos(y), 0, Math.sin(y)]; this.cars.drone.set(q++, [...f, 0, 0, 1, 0, 0, ...r, 0, ...d.p, 1]) } for (const k of Object.keys(this.cars)) this.cars[k].count(k === 'drone' ? q : (c[k] ?? 0)); { const L = w.dogs.filter((d) => !d.unseen); L.forEach((d, i) => poseDog(d, w.T, i, (k, j, m) => this.arms[k].set(j, m))); for (const k of Object.keys(PARTS)) this.arms[k].count(L.length * (/per$|wer$/.test(k) ? 4 : 1)) } drawTargets(w.targets, (k, j, m, t) => this.arms[k].set(j, m, t), (k, n) => this.arms[k].count(n)); this.self(dt)
  }
  // your own body: solved like anybody else's, then shifted so that the rifle sits right before the camera
  self(dt) {
    const w = this.w, P = w.player, V = this.view0; for (const k in this.mine) this.mine[k].visible = false; this.shown = false; if (!P || P.gone || this.hideSelf || P.dead) { this.people.clear(ME); this.sway = null; return }
    const B = this.bodies.a, S = P.S, F = this.look ?? P.frame(), G = this.guns[P.G.id], t = w.t, v = P.speed, busy = P.busy > 0 ? 1 : 0; V.bob += v * dt; const last = V.last ?? [F.yaw, F.pitch]; V.lag[0] = damp(V.lag[0], clamp(wrapPi(F.yaw - last[0]) / Math.max(dt, 0.004), -3, 3) * 0.018, 9, dt); V.lag[1] = damp(V.lag[1], clamp((F.pitch - last[1]) / Math.max(dt, 0.004), -3, 3) * 0.014, 9, dt); V.last = [F.yaw, F.pitch]
    const working = P.doing === 'reload' || P.G.busy > 1 || busy, tool = P.tool !== 'rifle' ? 1 : 0; V.sprint = damp(V.sprint, P.sprinting ? 1 : 0, 7, dt); V.drop = damp(V.drop, tool ? 1 : working ? 0.32 : 0, 7, dt); V.act = damp(V.act ?? 0, P.G.busy > 0.05 ? 1 : 0, 11, dt)
    const up = 1 - P.raise, run = V.sprint * up, walk = up * clamp(v / 2), bx = Math.sin(V.bob * 4.1) * 0.006 * walk * (1 + run), by = Math.abs(Math.cos(V.bob * 4.1)) * -0.008 * walk * (1 + run); const yaw = F.yaw - V.lag[0] * up + run * -0.75, pitch = F.pitch - V.lag[1] * up - run * 0.38 - V.drop * 0.55 * up - V.act * 0.03 * up
    const st = { [P.stance]: P.stance === 'stand' ? 0 : 1 }; this.st ??= { kneel: 0, sit: 0, prone: 0, crouch: 0 }; for (const k in this.st) this.st[k] = damp(this.st[k], st[k] ?? 0, 7, dt); const clip = v > 2.7 ? 'run' : 'walk', C = [{ name: 'idle', t, w: 1 - clamp(v / 0.8) }, { name: clip, t: V.bob / (clip === 'run' ? 3.6 : 1.3), w: clamp(v / 0.8) }]; if (P.stance === 'prone' && v > 0.1) { this.st.prone = Math.max(0.03, this.st.prone * 0.9); C[1] = { name: 'crawl', t: V.bob / 0.45, w: 1 } }
    const pose = B.solve({ p: [S.p[0], S.p[1], S.p[2]], yaw: F.yaw, clips: C, stance: this.st, hold: { kind: 'aim', w: 1, yaw, pitch, gun: G, kick: S.back * 0.035, tuck: P.stance === 'prone' && P.speed < 0.1 }, ground: (x, z) => w.nav.ground(x, z, S.p[1] + 0.05) }, this.me), g = pose.gun; if (!g) return
    if (Math.abs(F.roll) > 1e-4) g.q = qmul([g.z[0] * Math.sin(F.roll / 2), g.z[1] * Math.sin(F.roll / 2), g.z[2] * Math.sin(F.roll / 2), Math.cos(F.roll / 2)], g.q)
    // where the eye must be against the rifle: behind the glass when aiming, up and to the left of it otherwise
    const prone = P.stance === 'prone' ? 1 : 0, L = [lerp(0, 0.085, up) + bx, G.sight + lerp(0, lerp(0.075, 0.06, prone), up) + by + V.drop * 0.1 * up - run * 0.03, G.scopeZ - 0.25 - lerp(0, 0.06, up) - S.back * 0.02], E = qrot(g.q, L).map((q, i) => q + g.p[i]), cam = F.eye ?? P.eye(), D = cam.map((q, i) => q - E[i]); for (let i = 0; i < pose.X.length; i += 3) { pose.X[i] += D[0]; pose.X[i + 1] += D[1]; pose.X[i + 2] += D[2] } g.p = g.p.map((q, i) => q + D[i]); this.muzzle = qrot(g.q, G.muzzle).map((q, i) => q + g.p[i]); this.eject = qrot(g.q, G.eject).map((q, i) => q + g.p[i])
    const U = SUIT[P.suit]; this.people.put(ME, { body: 'a', pose, kit: OUTFIT[U.kit] - (U.kit === 'sniper' ? bit('hood') + bit('ghillie') : bit('cap')), camo: U.camo, ghillie: U.ghillie, face: 0, seed: 0.3, paint: 0.6, gloves: 1, light: 1 }, B); const I = B.id, D0 = this.people.data, o = ME * 128 * 4; for (const b of ['head', 'neck03', 'neck02']) { const k = o + I[b] * 12, j = I.neck01 * 3; for (let r = 0; r < 3; r++) { D0[k + r * 4] = D0[k + r * 4 + 1] = D0[k + r * 4 + 2] = 0; D0[k + r * 4 + 3] = pose.X[j + r] - g.z[r] * 0.06 } }
    const o2 = this.mine[P.G.id]; o2.visible = true; o2.material.uniforms.uAt.value.fromArray(mat4(g.p, g.q)); this.shown = true; this.mineId = P.G.id
  }
  view(v) { const own = v.name === 'eye' && this.shown && !(this.w?.player?.raise > 0.97 && this.e.scoped); const r = this.people.rows[ME]; if (r) r.hidden = !own; if (this.mineId) this.mine[this.mineId].visible = own; this.people.view(v) }
  shadow(i, c, r) { const s = this.people.rows[ME]; if (s) s.hidden = i === 0 && false; this.people.shadow(i, c, r) }
}
export { fromBasis, smooth, wrapPi }
