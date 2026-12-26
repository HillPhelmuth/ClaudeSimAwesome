// Developer view (` key): draws what the rules see on top of what the player sees, so a punch that looks wrong can be traced.
//   blue    collision volumes: head, body, gloves and forearms       green   where the punch was aimed
//   yellow  path of the glove in the rules, red the glove as drawn   rings   reach of straight, hook and uppercut on the canvas
//   violet  the player's line of sight
import * as THREE from 'three'
import { PUNCHES, fistAt } from '../sim/punches.js'
import { GLOVE, HEAD, reachOf } from '../sim/fight.js'

const V = THREE.Vector3, deg = (r) => Math.round((r * 1800) / Math.PI) / 10, MAX = 160
const WHY = { short: 'out of range', slipped: 'slipped', ducked: 'ducked', wide: 'off target' }
export class DebugView {
  constructor(scene) {
    const g = (this.g = new THREE.Group()); g.visible = false; g.renderOrder = 99; scene.add(g); this.rows = []
    const line = (c, n = MAX) => { const l = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)), new THREE.LineBasicMaterial({ color: c, depthTest: false, depthWrite: false, transparent: true })); l.frustumCulled = false; l.renderOrder = 99; l.geometry.setDrawRange(0, 0); g.add(l); return l }
    const ball = (c, r, o = 0.5) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), new THREE.MeshBasicMaterial({ color: c, wireframe: true, transparent: true, opacity: o, depthTest: false, depthWrite: false })); m.renderOrder = 99; g.add(m); return m }
    this.plan = line(0x8a7a20); this.path = line(0xffe14a); this.drawn = line(0xff4a3a); this.sight = line(0xb07bff, 2); this.rings = ['jab', 'leadHook', 'leadUpper'].map((n, i) => [n, line([0x62d6ff, 0xffa64a, 0xff6ad0][i], 65)])
    this.aim = ball(0x3dff7a, 0.03, 1); this.head = ball(0x4aa3ff, HEAD); this.fist = ball(0xffe14a, GLOVE, 0.8); this.hands = { L: ball(0x4aa3ff, GLOVE), R: ball(0x4aa3ff, GLOVE) }; this.arms = { L: line(0x4aa3ff, 2), R: line(0x4aa3ff, 2) }
    this.body = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.36, 4, 12), new THREE.MeshBasicMaterial({ color: 0x4aa3ff, wireframe: true, transparent: true, opacity: 0.3, depthTest: false, depthWrite: false })); this.body.renderOrder = 99; g.add(this.body)
  }
  get on() { return this.g.visible }
  toggle() { this.g.visible = !this.g.visible; return this.on }
  fill(l, pts) { const a = l.geometry.attributes.position; pts.slice(-a.count).forEach((p, i) => a.setXYZ(i, p[0], p[1], p[2])); a.needsUpdate = true; l.geometry.setDrawRange(0, Math.min(pts.length, a.count)) }
  event(e, me) {
    if (e.type === 'throw' && e.by === me) this.last = { name: PUNCHES[e.name].label, dist: null, out: 'in flight' }
    if (this.last && e.by === me && (e.type === 'hit' || e.type === 'miss')) { const r = { ...this.last, out: e.type === 'miss' ? `missed, ${WHY[e.why]}` : `${e.quality}, ${(e.force / 1000).toFixed(1)} kN on the ${e.target}` }; this.rows.unshift(r); this.rows.length = Math.min(6, this.rows.length); this.last = null }
  }
  // returns the text panel
  update(fight, me, stage) {
    if (!this.on) return null; const f = fight.f[me], o = fight.f[1 - me], a = f.act, R = stage.actors[me].rig, E = R.eye, dist = fight.dist(), at = (m, p) => m.position.set(...p)
    if (a && a !== this.act) { this.act = a; this.track = []; this.seen = []; if (this.last) this.last.dist = dist }
    if (a) { this.track.push(f.world(f.gloveLocal(a.hand))); const w = R.P[R.ix[`wrist.${a.hand}`]], d = w.clone().sub(R.P[R.ix[`lowerarm01.${a.hand}`]]).setLength(R.seg[a.hand].glove).add(w); this.seen.push(d.toArray()); at(this.aim, f.world(a.aim)); at(this.fist, this.track.at(-1)); this.fill(this.plan, Array.from({ length: 40 }, (_, i) => f.world(fistAt(a.take, a.hand, (i / 39) * a.take.hitTime, a.aim, f.style, a.tight)))) }
    this.aim.visible = this.fist.visible = !!this.act; this.fill(this.path, this.track ?? []); this.fill(this.drawn, this.seen ?? [])
    at(this.head, o.world(o.headLocal())); at(this.body, o.world([0, 1.17 - o.duck * 0.24, 0.015])); for (const h of ['L', 'R']) { const g = o.gloveLocal(h); at(this.hands[h], o.world(g)); this.fill(this.arms[h], [o.world(g), o.world([g[0] * 1.35 + (h === 'L' ? 0.07 : -0.07), 1.13 - o.duck * 0.24, 0.12])]) }
    for (const [n, l] of this.rings) { const r = reachOf(f, PUNCHES[n]); this.fill(l, Array.from({ length: 65 }, (_, i) => [f.x + Math.sin((i / 64) * 6.2832) * r, 0.012, f.z + Math.cos((i / 64) * 6.2832) * r])) }
    const d = stage.cam.getWorldDirection(new V()); this.fill(this.sight, [E.toArray(), E.clone().addScaledVector(d, 2).toArray()])
    const foe = stage.actors[1 - me].rig.eye, inR = (n) => `${n === 'jab' ? 'straight' : n === 'leadHook' ? 'hook' : 'uppercut'} ${reachOf(f, PUNCHES[n]).toFixed(2)}${dist <= reachOf(f, PUNCHES[n]) ? ' in range' : ''}`
    return [`Camera ${stage.cam.position.y.toFixed(2)} m, own eyes ${E.y.toFixed(2)}, his ${foe.y.toFixed(2)}, pitch ${deg(Math.asin(d.y))}°`, `Distance ${dist.toFixed(2)} m. ${['jab', 'leadHook', 'leadUpper'].map(inR).join(', ')}`, ...this.rows.map((r) => `${r.name} at ${r.dist?.toFixed(2) ?? '?'} m: ${r.out}`)].join('\n')
  }
}
