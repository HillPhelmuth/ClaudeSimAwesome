// Everything on screen: renderer, hall, boxers, officials, spray and lights. Knows nothing about rules or menus.
import * as THREE from 'three'
import { arenaEnvironment, buildLights } from '../render/lights.js'
import { Post, QUALITY } from '../render/post.js'
import { Arena } from '../render/arena.js'
import { Crowd } from '../render/crowd.js'
import { Spray } from '../render/spray.js'
import { PersonModel } from '../render/people.js'
import { loadMotion } from '../anim/clips.js'
import { Rig, standing } from '../anim/rig.js'
import { Actor } from './actor.js'

const V = THREE.Vector3
export class Stage {
  constructor(root, quality = 'high') {
    this.q = QUALITY[quality]; const r = (this.r = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', alpha: false })); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.setPixelRatio(1); r.domElement.className = 'view'; root.append(r.domElement)
    const s = (this.scene = new THREE.Scene()); s.background = new THREE.Color(0x030408); s.environment = arenaEnvironment(r); s.environmentIntensity = 0.36; this.lights = buildLights(s, this.q); this.post = new Post(r, this.q); this.cam = new THREE.PerspectiveCamera(24, 1, 0.06, 60); this.cam.rotation.order = 'YXZ'
    this.arena = new Arena(s, this.q); this.crowd = new Crowd(s, this.q.crowd); this.spray = new Spray(s, this.arena); this.t = 0; this.scale = 1; this.hype = 0.2; this.actors = []; this.people = {}; this.events = []; this.dim = 1
    this.popLight = new THREE.PointLight(0xdfe9ff, 0, 0, 1.6); s.add(this.popLight); this.resize = () => this.size(); addEventListener('resize', this.resize); this.size()
  }
  async load(progress = () => {}) {
    const m = (this.motion = await loadMotion()); progress(0.1); const jobs = [Actor.load('drazen', m, 0), Actor.load('vale', m, 1), PersonModel.load('referee', { top: 0xa9c1dc, bottom: 0x101116, split: 1.02 }), PersonModel.load('cornerRed', { top: 0x8d1319, bottom: 0x111216, split: 1.0 }), PersonModel.load('cornerBlue', { top: 0x14265c, bottom: 0x111216, split: 1.02 }), PersonModel.load('announcer')]
    let n = 0; const [a, b, ref, cr, cb, an] = await Promise.all(jobs.map((j) => j.then((v) => { progress(0.1 + (0.75 * ++n) / jobs.length); return v }))); this.actors = [a, b]; a.rig.other = b.rig; b.rig.other = a.rig; for (const x of this.actors) this.scene.add(x.model.group)
    for (const [k, p] of Object.entries({ referee: ref, cornerRed: cr, cornerBlue: cb, announcer: an })) { const rig = new Rig(p, m, 0, 2 + Object.keys(this.people).length); rig.pose = standing(); p.group.visible = false; this.scene.add(p.group); this.people[k] = { model: p, rig, body: { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, fatigue: 0, stamina: 1 } } }
    await new Promise((ok) => { const t0 = performance.now(), t = setInterval(() => { let left = 0; this.scene.traverse((o) => { for (const mt of [].concat(o.material ?? [])) for (const k of ['map', 'normalMap', 'roughnessMap']) { const i = mt[k]?.image; if (mt[k] && !mt[k].isRenderTargetTexture && (!i || i.complete === false)) left++ } }); if (!left || performance.now() - t0 > 20000) { clearInterval(t); ok() } }, 60) }); progress(1)
  }
  size() { const w = innerWidth, h = innerHeight, s = this.scale * this.q.scale * Math.min(1, 1920 / w); this.w = Math.max(2, Math.round(w * s)); this.h = Math.max(2, Math.round(h * s)); this.r.setSize(this.w, this.h, false); this.post.setSize(this.w, this.h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix() }
  setQuality(n) { this.q = QUALITY[n]; const v = this.post.view; this.post = Object.assign(new Post(this.r, this.q), { view: v, exposure: this.post.exposure, haze: this.post.haze }); for (const [i, l] of this.lights.spots.entries()) { if (!l.castShadow && i !== 1) continue; l.castShadow = i === 0 || this.q.shadows > 1; l.shadow.mapSize.set(this.q.shadow, this.q.shadow); l.shadow.map?.dispose(); l.shadow.map = null } this.size() }
  look(x, y, z, tx, ty, tz, fov, focus) { const c = this.cam; c.position.set(x, y, z); c.lookAt(tx, ty, tz); if (fov && fov !== c.fov) { c.fov = fov; c.updateProjectionMatrix() } c.updateMatrixWorld(); this.post.focus = focus ?? c.position.distanceTo(new V(tx, ty, tz)) }
  // Reads simulation events and turns contact into marks, ripples and spray. `extra` is leftover time since the last sim tick.
  consume(events, fight) { for (const e of events) if (e.type === 'hit') { this.actors[e.to].hit(e, fight.f[e.to], { spray: this.spray, other: this.actors[e.by] }); if (!e.blocked && e.force > 2600) this.crowd.flashes(4) } else if (e.type === 'knockdown') { this.crowd.flashes(34); const a = this.actors[e.who]; a.fall(e.hit, e.body ? 'body' : e.out ? 'out' : 'hurt') } else if (e.type === 'rising') this.actors[e.who].ragdoll?.getUp(); else if (e.type === 'stagger') this.crowd.flashes(9) }
  update(dt, bodies, extra = 0, live = true) {
    this.t += dt; const C = this.arena.contacts; C.length = 0
    bodies.forEach((f, i) => { const a = this.actors[i]; a.update(dt, f, f.noFoe ? null : bodies[1 - i], { spray: this.spray, renderer: this.r, live }, extra); this.feet(a.rig, f); for (const [n, r] of [['spine01', 0.165], ['spine04', 0.15], ['root', 0.165], ['upperarm01.L', 0.075], ['upperarm01.R', 0.075], ['upperleg02.L', 0.1], ['upperleg02.R', 0.1], ['head', 0.1]]) { const p = a.rig.P[a.rig.ix[n]]; const far = Math.max(Math.abs(p.x), Math.abs(p.z)); if (far > 2.45 && far < 3.5 && a.model.group.position.y > -0.02) C.push({ x: p.x, y: p.y, z: p.z, r }) } })
    for (const p of Object.values(this.people)) if (p.model.group.visible) { p.rig.update(dt, p.body, null); p.rig.events.length = 0 }
  }
  feet(rig, f) { for (const e of rig.events) { const b = e.p; if (Math.abs(b.x) > 3.4 || Math.abs(b.z) > 3.4 || b.y < -0.5) continue; const d = 0.1, x = b.x + Math.sin(e.yaw) * d, z = b.z + Math.cos(e.yaw) * d; if (e.type === 'pivot') { if (Math.random() < 0.5) this.arena.mark('scuff', x, z, 0.055, e.yaw + Math.random() * 0.6, 0.6, 0.16) } else if (Math.random() < 0.25 + e.speed * 0.2) this.arena.mark('scuff', x, z, 0.04, -e.yaw, 1.6, 0.1 + 0.05 * e.drag); this.events.push({ ...e, id: rig.id, heavy: f.fatigue }) } rig.events.length = 0 }
  render(dt) {
    this.spray.update(dt); this.arena.update(dt, this.r); this.crowd.update(dt, this.hype, this.h); const L = this.lights; L.spots.forEach((s, i) => { s.intensity = L.base[i] * this.dim }); L.bounce.intensity = 0.4 * (0.25 + 0.75 * this.dim); this.scene.environmentIntensity = 0.36 * (0.3 + 0.7 * this.dim); this.arena.lens.material.color.setRGB(1, 0.95, 0.86).multiplyScalar(24 * this.dim)
    if (this.crowd.lastPop && this.crowd.pop > 0.02) { const s = this.crowd.lastPop; this.popLight.position.set(s[0] * 0.8, s[1] + 1.8, s[2] * 0.8); this.popLight.intensity = this.crowd.pop * 26 } else this.popLight.intensity = 0
    // during ring walks one lamp leaves the truss and follows the boxer up the aisle
    const fs = L.spots[2]; if (this.follow) { const p = this.follow; fs.position.set(p.x + 4.2, 6.2, p.z + 2.4); fs.target.position.set(p.x, p.y + 1.1, p.z); fs.intensity = 900; fs.angle = 0.17; fs.color.set(p.color) } else if (this.followed) { fs.position.set(-2.9, 6.4, 2.7); fs.target.position.set(0, 0.4, 0); fs.angle = 0.66; fs.color.set(0xffead2) } if (this.follow || this.followed) fs.target.updateMatrixWorld(); this.followed = !!this.follow
    this.post.render(this.scene, this.cam, L.spots, this.t)
  }
}
