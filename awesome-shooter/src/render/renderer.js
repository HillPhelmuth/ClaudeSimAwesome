import * as THREE from 'three'
import { KEYS } from '../sim/level.js'
import { WEAPONS } from '../sim/weapons.js'
import { J, Batch, along, limb, posOf, resetPool } from './batch.js'
import { defineFoes, drawBody, drawFoe } from './foes.js'
import { BLOOD, FIRE, Fx, PINK, add, defineFx, rnd } from './fx.js'
import { shape } from './geo.js'
import { Hands, defineGuns, drawPickup } from './guns.js'
import { DYN, U } from './ink.js'
import { LevelMesh, emblem, themed } from './levelMesh.js'
import { bakeLight } from './lightvol.js'
import { Post } from './post.js'

export const QUALITY = { low: { scale: 0.6, msaa: 0 }, medium: { scale: 0.8, msaa: 2 }, high: { scale: 1, msaa: 4 } }
const EYE = 1.58
function defineProps(B) {
  B.define('it.hp', shape((s) => s.box(0.5, 0.18, 0.18, '#22e06a', { glow: 1.5, r: 0.04 }).box(0.18, 0.5, 0.18, '#22e06a', { glow: 1.5, r: 0.04 }).box(0.62, 0.62, 0.1, '#efe6d2', { at: [0, 0, 0], r: 0.08 })))
  B.define('it.armor', shape((s) => s.box(0.5, 0.42, 0.14, '#2f8cff', { at: [0, 0.08, 0], r: 0.06, glow: 1.4 }).cone(0.3, 0.34, '#2f8cff', { at: [0, -0.28, 0], rot: [Math.PI, Math.PI / 4, 0], scale: [1, 1, 0.34], n: 4, glow: 1.4 }).box(0.09, 0.6, 0.18, '#e8eefc', { at: [0, -0.02, 0], r: 0.02 })))
  B.define('it.ammo', shape((s) => s.box(0.62, 0.36, 0.4, '#5a4a2a', { r: 0.04 }).box(0.66, 0.09, 0.44, '#ffd21f', { at: [0, 0.1, 0], r: 0.02, glow: 1.5 }).cone(0.07, 0.24, '#ffd21f', { at: [-0.15, 0.3, 0], n: 6, glow: 1.5 }).cone(0.07, 0.24, '#ffd21f', { at: [0.02, 0.3, 0], n: 6, glow: 1.5 }).cone(0.07, 0.24, '#ffd21f', { at: [0.19, 0.3, 0], n: 6, glow: 1.5 })))
  B.define('it.relic', shape((s) => { s.ball(0.24, '#ffffff', { d: 1, glow: 1.7 }).ring(0.42, 0.045, '#d9a441', { n: 22, k: 4 }).ring(0.42, 0.045, '#d9a441', { rot: [0, Math.PI / 2, 0], n: 22, k: 4 }); for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283 + 0.785; s.cone(0.06, 0.26, '#d9a441', { at: [Math.cos(a) * 0.56, Math.sin(a) * 0.56, 0], rot: [0, 0, a - 1.57], n: 4 }) } }))
  for (const k in KEYS) B.define('it.key.' + k, shape((s) => emblem(s, k, KEYS[k][1], 0.35, 0, 0.7).box(0.12, 0.9, 0.12, '#d9a441', { at: [0, -0.42, 0], r: 0.03 }).box(0.3, 0.12, 0.1, '#d9a441', { at: [0.14, -0.72, 0], r: 0.02 }).box(0.24, 0.12, 0.1, '#d9a441', { at: [0.12, -0.5, 0], r: 0.02 })))
  B.define('it.base', shape((s) => s.cyl(0.5, 0.62, 0.16, '#4b4658', { at: [0, 0.08, 0], n: 8 })))
  B.define('dr.hp', shape((s) => s.ball(0.13, '#22e06a', { d: 1, glow: 1.8 })), 'glow', { outline: true }); B.define('dr.armor', shape((s) => s.box(0.2, 0.24, 0.08, '#2f8cff', { r: 0.03, glow: 1.6 })), 'glow', { outline: true }); B.define('dr.ammo', shape((s) => s.cone(0.09, 0.32, '#ffd21f', { n: 6, glow: 1.6 })), 'glow', { outline: true })
  B.define('keg', shape((s) => s.cyl(0.42, 0.42, 1, '#c2321a', { at: [0, 0.5, 0], n: 12 }).ring(0.43, 0.05, '#2a2230', { at: [0, 0.18, 0], rot: [1.57, 0, 0], n: 14, k: 4 }).ring(0.43, 0.05, '#2a2230', { at: [0, 0.82, 0], rot: [1.57, 0, 0], n: 14, k: 4 }).box(0.34, 0.34, 0.9, '#ffb02a', { at: [0, 0.5, 0], rot: [0, 0, 0.785], r: 0.02, glow: 1.4 }).cyl(0.05, 0.05, 0.2, '#ffb02a', { at: [0.15, 1.08, 0], n: 6, glow: 2 })))
  B.define('ring', shape((s) => s.ring(0.62, 0.12, '#25d8ff', { n: 22, k: 5, glow: 1.9 })), 'glow', { outline: true }); B.define('ring.core', shape((s) => s.ball(0.16, '#25d8ff', { d: 1, glow: 2.4 })), 'glow')
  B.define('pad', shape((s) => s.cyl(1.35, 1.5, 0.22, '#4b4658', { at: [0, 0.11, 0], n: 16 }).ring(1.0, 0.1, '#25d8ff', { at: [0, 0.24, 0], rot: [1.57, 0, 0], n: 26, k: 4, glow: 1.8 }).cone(0.5, 0.16, '#25d8ff', { at: [0, 0.28, 0], n: 4, glow: 1.8 }))); B.define('pad.chev', shape((s) => { for (const q of [-1, 1]) s.box(0.5, 0.12, 0.12, '#25d8ff', { at: [q * 0.19, 0, 0], rot: [0, 0, -q * 0.7], r: 0.02, glow: 1.8 }) }), 'glow')
  B.define('lever', shape((s) => s.box(0.7, 1.0, 0.22, '#4b4658', { r: 0.05 }).box(0.16, 0.7, 0.1, '#17121c', { at: [0, 0, -0.1], r: 0.02 }))); B.define('lever.arm', shape((s) => s.cyl(0.045, 0.045, 0.62, '#a49cb0', { at: [0, 0.3, 0], n: 7 }).ball(0.13, '#25d8ff', { at: [0, 0.64, 0], d: 1, glow: 1.7 })))
  B.define('bell', shape((s) => { s.cyl(0.95, 0.55, 1.1, '#b98a3a', { at: [0, 0.15, 0], n: 18 }).cyl(0.55, 0.3, 0.35, '#b98a3a', { at: [0, 0.85, 0], n: 18 }).ring(0.97, 0.1, '#e8c05a', { at: [0, -0.4, 0], rot: [1.57, 0, 0], n: 26, k: 5 }).ring(0.7, 0.05, '#e8c05a', { at: [0, 0.35, 0], rot: [1.57, 0, 0], n: 22, k: 4 }).ball(0.24, '#4b4658', { at: [0, -0.52, 0], d: 1 }) })); B.define('rod', shape((s) => s.cyl(0.5, 0.5, 1, '#3a3340', { at: [0, 0.5, 0], n: 6 })))
  B.define('faller', shape((s) => { s.ball(0.72, '#7a5a3a', { scale: [1, 0.85, 1], d: 1 }).ring(0.74, 0.09, '#d9a441', { rot: [1.57, 0, 0], n: 18, k: 4 }).cone(0.5, 0.7, '#d9a441', { at: [0, 0.75, 0], n: 8 }); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; s.ball(0.12, '#ff7a22', { at: [Math.cos(a) * 0.68, -0.18, Math.sin(a) * 0.68], glow: 2.2, d: 1 }) } }))
  B.define('chainlink', shape((s) => s.ring(0.5, 0.15, '#4a4250', { scale: [0.7, 1.3, 1], n: 8, k: 4 })))
  B.define('beam', shape((s) => s.cyl(1, 1, 1, '#fff', { at: [0, 0.5, 0], n: 8 })), 'add'); B.define('emitter', shape((s) => s.ball(0.4, '#4b4658', { d: 1 }).ball(0.22, '#ffffff', { d: 1, glow: 1.8 }).ring(0.44, 0.07, '#d9a441', { n: 16, k: 4 })))
}

export class Renderer {
  constructor(canvas, opt) {
    this.canvas = canvas; this.opt = opt
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.autoClear = false; r.info.autoReset = false
    this.cam = new THREE.PerspectiveCamera(90, 1, 0.08, 400); this.gcam = new THREE.PerspectiveCamera(58, 1, 0.02, 20)
    this.scale = 1; this.ft = 16; this.time = 0; this.roll = 0; this.eyeY = 0; this.kickback = [0, 0]; this.fovNow = 90
    this.setQuality(opt.quality)
  }
  setQuality(q) { this.q = QUALITY[q] ?? QUALITY.medium; this.post?.dispose(); this.post = new Post(this.r, this.q.msaa); this.size = null }
  load(w) {
    this.unload(); this.w = w
    const T = themed(w.def.theme), s = this.scene = new THREE.Scene(), g = this.gun = new THREE.Scene(), L = (this.light = bakeLight(w.def, w.coll, T.ambient))
    U.uLv.value = L.col; U.uLd.value = L.dir; U.uL0.value.copy(L.min); U.uL1.value.copy(L.inv); U.uShade.value.set(T.shade ?? '#3c3350'); U.uInk.value.set(T.ink ?? '#0e0b14'); U.uFog.value.set(T.fog ?? '#2a2236'); U.uFogD.value.set(...T.fogD); this.post.mOut.uniforms.uInkC.value.set(T.ink ?? '#0e0b14')
    this.B = new Batch(s); defineFx(this.B); defineProps(this.B); defineFoes(this.B); defineGuns(this.B)
    this.G = new Batch(g, { min: 0.62, rim: 0.4, line: 0.0052, max: 0.03 }); defineGuns(this.G)
    this.map = new LevelMesh(s, w); this.fx = new Fx(s, w, this.opt); this.fx.B = this.B; this.hands = new Hands(); this.eyeY = w.player.pos[1] + EYE
    // Compile everything now rather than at the first shot.
    this.B.warm(); this.G.warm(); this.resize(); this.post.begin(); this.r.compile(s, this.cam); this.r.compile(g, this.gcam)
  }
  unload() { if (!this.scene) return; this.fx.dispose(); this.map.dispose(); this.B.dispose(); this.G.dispose(); this.light.col.dispose(); this.light.dir.dispose(); this.scene = this.w = null }
  resize() {
    const b = this.canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 1.5), k = this.q.scale * this.scale, W = Math.max(2, Math.round(b.width * dpr * k)), H = Math.max(2, Math.round(b.height * dpr * k)), key = W + 'x' + H
    if (key === this.size) return
    this.size = key; this.r.setSize(W, H, false); this.post.setSize(W, H); this.cam.aspect = this.gcam.aspect = b.width / Math.max(1, b.height); this.lens(this.fovNow, 1); this.gcam.updateProjectionMatrix(); U.uPx.value = 720 / H
  }
  // Drops resolution when frames run long, and climbs back when there is room.
  adapt(ms) {
    if (ms > 400 || !this.opt.adaptive) return
    this.ft += (ms - this.ft) * 0.05; this.adaptT = (this.adaptT ?? 0) + ms
    if (this.adaptT < 1200) return
    this.adaptT = 0
    if (this.ft > 19 && this.scale > 0.5) this.scale = Math.max(0.5, this.scale - 0.1); else if (this.ft < 17.3 && this.scale < 1) this.scale = Math.min(1, this.scale + 0.04)
  }
  // The setting is the horizontal angle at 16:9, as is usual for shooters.
  lens(h, k) { this.fovNow += (h - this.fovNow) * k; this.cam.fov = Math.atan(Math.tan(this.fovNow * Math.PI / 360) * 9 / 16) * 360 / Math.PI; this.cam.updateProjectionMatrix() }

  // What just happened in the rules, shown.
  event(e) {
    const f = this.fx, w = this.w, p = w.player, v = this.post.v, calm = this.opt.flashes ? 0.35 : 1
    switch (e.type_) {
      case 'fire': {
        const k = e.weapon; this.hands.fire(k, e.alt); const from = this.muzzleWorld()
        this.kickback[0] += [0, 0.006, 0.05, 0.006, 0.03, 0.026, 0.05][k] * (this.opt.shake ?? 1); f.jolt([0, 0.02, 0.36, 0.05, 0.2, 0.2, 0.55][k])
        f.flash(from, k === 5 ? [0.3, 1.3, 1.8] : [2, 1.25, 0.5], k === 2 ? 1.5 : 0.7, k === 2 ? 15 : 9, 0.07)
        if (k === 1) f.line(from, e.to, e.alt ? [3, 2, 0.8] : [2.2, 1.7, 0.9], e.alt ? 0.05 : 0.016, e.alt ? 0.16 : 0.05)
        if (k === 2 && e.ends) for (const q of e.ends) f.line(add(from, [(q[0] - from[0]) * 0.1, (q[1] - from[1]) * 0.1, (q[2] - from[2]) * 0.1]), q, [2.4, 1.6, 0.6], 0.014, rnd(0.04, 0.08))
        if (k === 3 && e.to) f.line(from, e.to, [2.6, 1.7, 0.5], 0.022, 0.05)
        if (k === 5 && e.to) { f.line(from, e.to, [0.9, 3, 3.6], 0.07, 0.3); f.line(from, e.to, [0.4, 1.6, 2.4], 0.045, 0.24, { zig: true }) }
        break
      }
      case 'impact': f.sparks(e.pos, e.n, e.big ? 12 : 4, [2.6, 1.9, 0.9]); this.fx.p('fx.smoke', e.pos, e.n.map((x) => x * 1.5), { life: rnd(0.2, 0.4), size: e.big ? 0.16 : 0.08, col: [0.2, 0.17, 0.22], drag: 3, puff: true }); if (e.n && rnd() < 0.7) f.decals.add(e.pos, e.n, e.big ? 0.9 : 0.42, 2); break
      case 'hit': if (e.plate) f.sparks(e.pos, e.dir.map((x) => -x), 5, [2.4, 2.2, 1.6]); else { f.blood(e.pos, e.dir.map((x) => x * (rnd() < 0.5 ? 0.7 : -0.5)), Math.min(9, 2 + e.dmg * 0.14), 0.85); if (e.dmg > 25 && rnd() < 0.5) f.splatter(e.pos, e.dir, 1.1, 2) } break
      case 'sever': { const m = e.e.view?.filter((q) => q[0] === e.part) ?? []; for (const [, key, mm] of m) f.piece(key, mm, [e.dir[0] * rnd(3, 9) + rnd(-3, 3), rnd(4, 8), e.dir[2] * rnd(3, 9) + rnd(-3, 3)]); if (e.plate) { f.sparks(e.pos, [0, 1, 0], 16, [2.6, 2.2, 1.2]); f.jolt(0.15, e.pos) } else { f.blood(e.pos, e.dir, 16, 1.1); f.splatter(e.pos, e.dir, 1.5, 3); f.drips.push({ e: e.e, part: e.part, t: 0, life: 1.6 }) } break }
      case 'gib': f.gib(e.e, e.dir, e.force); if (e.mine) { f.jolt(0.22, e.pos); if (e.kind === 'exec' || (e.kind === 'pellet' && !e.e.def.fodder) || e.e.def.big) v.impact = Math.max(v.impact, 0.85 * calm) } break
      case 'corpse': f.bodies.push({ e: e.e, t: 0, life: 6, y: e.e.pos[1], yaw: Math.atan2(e.dir[0], e.dir[2]) + rnd(-0.4, 0.4), twist: rnd(-0.5, 0.5) }); f.blood(e.pos, e.dir, 14, 1); f.splatter(e.pos, e.dir, 1.8, 3); break
      case 'explode': f.boom(e.pos, e.r, e.look); v.flash = Math.max(v.flash, 0.22 * calm * Math.max(0, 1 - Math.hypot(e.pos[0] - p.pos[0], e.pos[2] - p.pos[2]) / 16)); break
      case 'fizzle': f.sparks(e.pos, e.n ?? [0, 1, 0], 6, e.owner === 'foe' ? PINK : FIRE); if (e.owner === 'foe') { f.flash(e.pos, [1.6, 0.2, 0.8], 0.7, 6, 0.12); f.p('fx.puff', e.pos, [0, 0, 0], { life: 0.18, size: 0.32, col: PINK, col2: [0.9, 0.05, 0.5], puff: true }) } break
      case 'ricochet': f.sparks(e.pos, e.n, 3, [2.6, 2.2, 1.2]); break
      case 'arc': f.line(e.from, e.to, e.big ? [3, 2.6, 1] : [0.8, 2.6, 3.4], e.big ? 0.06 : 0.035, 0.13, { zig: true }); f.sparks(e.to, [0, 1, 0], 2, [0.8, 2.6, 3.4]); break
      case 'hurt': v.hurt = Math.min(1.1, v.hurt + 0.3 + e.amount / 36); f.jolt(0.12 + e.amount / 60); this.kickback[1] += rnd(-0.03, 0.03); break
      case 'die': v.dead = 1; break
      case 'respawn': v.dead = 0; v.fade = 1; this.eyeY = p.pos[1] + EYE; break
      case 'grab': if (e.kind === 'hp') v.heal = Math.min(1, v.heal + 0.35); break
      case 'item': v.heal = e.kind.startsWith('hp') ? 1 : v.heal; f.rings.push({ p: e.pos, t: 0, life: 0.35, r: 1.6, c: [1, 0.9, 0.6] }); f.sparks(add(e.pos, [0, 0.8, 0]), [0, 1, 0], 14, [2, 1.8, 1.1]); break
      case 'swap': this.hands.swap(e.to); break
      case 'land': f.p('fx.smoke', e.pos, [1.5, 0.4, 0], { life: 0.3, size: 0.16, col: [0.24, 0.2, 0.26], puff: true, drag: 3 }); f.p('fx.smoke', e.pos, [-1.5, 0.4, 0], { life: 0.3, size: 0.16, col: [0.24, 0.2, 0.26], puff: true, drag: 3 }); this.dip = e.hard ? 0.34 : 0.16; if (e.hard) f.jolt(0.2); break
      case 'djump': case 'dash': f.rings.push({ p: add(e.pos, [0, 0.1, 0]), t: 0, life: 0.22, r: 1.3, c: [0.5, 0.45, 0.4] }); break
      case 'pad': f.rings.push({ p: add(e.pos, [0, 0.4, 0]), t: 0, life: 0.3, r: 2.6, c: [0.2, 1.2, 1.5] }); break
      case 'spawn': for (let i = 0; i < 3; i++) f.rings.push({ p: add(e.e.pos, [0, 0.2 + i * 0.7, 0]), t: -i * 0.1 - e.delay, life: 0.6, r: e.e.r * 2.6, c: [1.6, 0.15, 0.75] }); f.flash(e.pos, [1.6, 0.15, 0.8], 0.9, 8, 0.7 + e.delay); break
      case 'arrive': f.sparks(e.pos, [0, 1, 0], 14, PINK); break
      case 'kick': if (e.hit) { f.jolt(0.24); f.p('fx.star', e.pos, [0, 0, 0], { life: 0.09, size: 0.5, col: [3, 2.8, 2.2], face: true, grow: 1 }) } break
      case 'exec': f.jolt(0.35); f.p('fx.star', e.pos, [0, 0, 0], { life: 0.14, size: 1.1, col: [3, 2.4, 1], face: true, grow: 1.4 }); break
      case 'slam': case 'pinHit': f.jolt(0.12, e.pos); f.sparks(e.pos, [0, 1, 0], 8, [2.4, 2, 1.4]); f.splatter(e.pos, [0, 0, 0], 1.4, 3); break
      case 'crack': case 'chip': { const b = e.box, n = e.type_ === 'crack' ? 34 : 5; for (let i = 0; i < n; i++) f.chunk('gore.chunk', [rnd(b[0], b[3]), rnd(b[1], b[4]), rnd(b[2], b[5])], [rnd(-5, 5), rnd(1, 7), rnd(-5, 5)], 0.001); for (let i = 0; i < n; i++) f.p('fx.smoke', [rnd(b[0], b[3]), rnd(b[1], b[4]), rnd(b[2], b[5])], [rnd(-3, 3), rnd(0, 5), rnd(-3, 3)], { life: rnd(0.4, 0.9), size: rnd(0.1, 0.42), col: [0.3, 0.26, 0.3], grav: 9, puff: true }); if (n > 9) f.jolt(0.4); break }
      case 'crush': f.jolt(0.5, e.pos); for (let i = 0; i < 8; i++) f.p('fx.smoke', e.pos, [rnd(-7, 7), rnd(0, 2), rnd(-7, 7)], { life: 0.5, size: 0.4, col: [0.25, 0.2, 0.24], drag: 3, puff: true }); break
      case 'bell': f.jolt(0.5, e.pos); f.rings.push({ p: e.pos, t: 0, life: 0.5, r: 6, c: [1.4, 1, 0.3] }); break
      case 'sizzle': f.sparks(e.pos, [0, 1.6, 0], 18, FIRE); v.lava = 1; f.flash(e.pos, [2, 0.8, 0.2], 1, 8, 0.2); break
      case 'phase': v.impact = Math.max(v.impact, 0.9 * calm); f.jolt(0.8, e.pos); for (let i = 0; i < 3; i++) f.rings.push({ p: e.e.pos, t: -i * 0.12, life: 0.7, r: 14, c: PINK }); break
      case 'vent': f.jolt(0.3, e.pos); for (let i = 0; i < 26; i++) f.p('fx.smoke', e.pos, [rnd(-9, 9), rnd(2, 9), rnd(-9, 9)], { life: rnd(0.5, 1), size: rnd(0.4, 0.9), col: [0.75, 0.7, 0.72], drag: 2, puff: true }); break
      case 'snipe': f.line(e.from, e.to, [3, 0.5, 1.8], 0.09, 0.35); f.line(e.from, e.to, [3, 3, 3], 0.035, 0.18); f.sparks(e.to, e.n ?? [0, 1, 0], 10, PINK); f.flash(e.from, [2, 0.3, 1], 1, 8, 0.1); break
      case 'warded': f.rings.push({ p: e.pos, t: 0, life: 0.2, r: 0.8, c: [0.3, 0.6, 2] }); break
      case 'whiff': case 'strike': break
      case 'shock': f.rings.push({ p: add(e.pos, [0, 0.1, 0]), t: 0, life: 0.4, r: 4, c: PINK }); f.jolt(0.55, e.pos); break
    }
  }
  muzzleWorld() { const m = this.hands.muzzle, k = Math.tan(this.gcam.fov * Math.PI / 360) / Math.tan(this.cam.fov * Math.PI / 360); return posOf(this.cam.matrixWorld, m[0] / k, m[1] / k, m[2]) }

  camera(w, dt, look) {
    const p = w.player, c = this.cam, a = this.alpha, t = this.time, f = this.fx, sh = f.shake ** 2 * (this.opt.shake ?? 1)
    const x = p.prev[0] + (p.pos[0] - p.prev[0]) * a, y = p.prev[1] + (p.pos[1] - p.prev[1]) * a, z = p.prev[2] + (p.pos[2] - p.prev[2]) * a, want = y + (p.dead ? 0.35 : EYE)
    // Steps are smoothed; jumps and falls are not.
    if (p.grounded && Math.abs(want - this.eyeY) < 0.8 && !p.dead) this.eyeY += (want - this.eyeY) * Math.min(1, dt * 18); else this.eyeY = p.dead ? this.eyeY + (want - this.eyeY) * Math.min(1, dt * 5) : want
    this.dip = Math.max(0, (this.dip ?? 0) - dt * 1.4)
    const side = (p.vel[0] * Math.cos(look.yaw) - p.vel[2] * Math.sin(look.yaw)) / 13
    this.roll += ((p.dead ? 0.5 : -Math.max(-1.6, Math.min(1.6, side)) * 0.017 * (p.dashT > 0 ? 2.4 : 1)) - this.roll) * Math.min(1, dt * 10)
    this.kickback[0] *= Math.exp(-dt * 13); this.kickback[1] *= Math.exp(-dt * 9)
    c.position.set(x + Math.sin(t * 71) * sh * 0.05, this.eyeY - Math.sin(Math.min(1, this.dip * 4) * 1.57) * this.dip * 0.5 + Math.sin(t * 83 + 1) * sh * 0.05, z + Math.sin(t * 77 + 2) * sh * 0.05)
    c.rotation.set(look.pitch + this.kickback[0] + Math.sin(t * 61) * sh * 0.022, look.yaw + this.kickback[1] + Math.sin(t * 57 + 3) * sh * 0.022, this.roll + Math.sin(t * 49) * sh * 0.03, 'YXZ')
    const sp = Math.hypot(p.vel[0], p.vel[2])
    this.lens(this.opt.fov + (p.dashT > 0 ? 9 : p.hook ? 8 : Math.max(0, Math.min(7, (sp - 14) * 0.7))), Math.min(1, dt * 11)); c.updateMatrixWorld()
    this.post.v.speed += (Math.max(0, Math.min(1, (Math.hypot(...p.vel) - 17) / 16)) - this.post.v.speed) * Math.min(1, dt * 8)
  }
  // Aiming lines, wards and lit fuses.
  extras(e, r, dt) {
    const B = this.B, f = this.fx, w = this.w
    if (r.aim) { const { from, dir, k } = r.aim, h = w.coll.raycast(from, dir, 120), to = add(from, dir, h ? h.t : 120), hot = k > 0.8, blink = hot && Math.sin(this.time * 70) > 0; B.put('fx.seg', limb(from, to, hot ? 0.035 : 0.012 + k * 0.012), hot ? (blink ? [3, 3, 3] : [3, 0.4, 1.6]) : [2.2, 0.15, 0.95]); B.put('shot.tail', J(null, ...to, 0, 0, 0, hot ? 0.14 : 0.07), [3, 0.4, 1.6]) }
    if (e.ward) { const c = [e.pos[0], e.pos[1] + e.h * 0.52, e.pos[2]], d = e.ward.pos; B.put('ward', J(null, ...c, 0, 0, 0, e.r * 1.75, e.h * 0.66, e.r * 1.75), [0.5, 0.75, 3]); B.put('fx.seg', limb([d[0], d[1] + e.ward.h * 0.7, d[2]], c, 0.018), [0.5, 0.75, 3]) }
    if (r.beam) {
      const b = r.beam, y = e.pos[1] + 0.85
      for (let k = 0; k < b.n; k++) {
        const a = b.a + k / b.n * Math.PI * 2, d = [-Math.sin(a), 0, -Math.cos(a)], from = add([e.pos[0], y, e.pos[2]], d, 3.4), h = w.coll.raycast(from, d, 60), to = add(from, d, h ? h.t : 60)
        if (b.hot) { B.put('fx.seg', limb(from, to, 0.2 + Math.sin(this.time * 60) * 0.03), [3, 0.35, 1.5]); B.put('fx.seg', limb(from, to, 0.09), [3.4, 3.2, 3.4]); if (rnd() < 0.6) f.sparks(to, h?.normal ?? [0, 1, 0], 2, PINK); for (let i = 3; i < 26; i += 2.5) if (rnd() < 0.25) f.p('fx.puff', add(from, d, i), [0, 1.5, 0], { life: 0.2, size: 0.12, col: PINK, puff: true }) } else B.put('fx.seg', limb(from, to, 0.02 + b.k * 0.03), Math.sin(this.time * (14 + b.k * 40)) > 0 ? [2.6, 0.2, 1.1] : [1, 0.08, 0.4])
      }
    }
    if (r.fuse && rnd() < dt * 45) f.p('fx.spark', r.fuse, [rnd(-3, 3), rnd(1, 4), rnd(-3, 3)], { life: 0.25, size: 0.025, col: [3, 1.8, 0.4], stretch: 0.05, grav: 12 })
    if (e.burn > 0 && rnd() < dt * 30) f.p('fx.puff', [e.pos[0] + rnd(-e.r, e.r), e.pos[1] + rnd(0.2, e.h), e.pos[2] + rnd(-e.r, e.r)], [0, 2.5, 0], { life: 0.3, size: 0.16, col: FIRE, col2: [0.9, 0.1, 0.03], puff: true })
  }
  things(w, dt) {
    const B = this.B, t = this.time, L = w.level, f = this.fx, eye = this.cam.position, near = (q, d) => (q[0] - eye.x) ** 2 + (q[2] - eye.z) ** 2 < d * d
    for (const i of L.items) {
      if (i.gone || !near(i.pos, 70)) continue
      const [k, a] = i.kind.split(':'), y = i.pos[1] + 0.75 + Math.sin(t * 2.4 + i.id) * 0.1, s = k === 'hp' ? (+a >= 50 ? 1.35 : +a < 20 ? 0.7 : 1) : k === 'armor' ? (+a >= 50 ? 1.4 : 0.8) : 1, m = J(null, i.pos[0], y, i.pos[2], 0, t * 1.6 + i.id, 0, s)
      if (k === 'weapon') { drawPickup(B, WEAPONS.findIndex((q) => q?.id === a), J(m, 0, 0.1, 0, 0.25, 0, 0, 1.7)); B.put('it.base', J(null, ...i.pos)); f.glowAt?.(i.pos) } else if (k === 'key') B.put('it.key.' + a, J(m, 0, 0.25, 0)); else if (k === 'relic') B.put('it.relic', J(m, 0, 0.2, 0)); else B.put('it.' + k, m)
      f.shadow(i.pos, 0.45)
    }
    for (const d of w.drops) { const k = d.t > 6.5 && Math.sin(d.t * 24) > 0 ? 0 : 1; if (k) { const q = this.lerp(d); B.put('dr.' + d.kind, J(null, ...q, t * 4 + d.id, t * 3, 0)) } }
    for (const g of w.kegs) if (!g.dead && near(g.pos, 80)) { const hot = g.lit || g.fuse !== null; B.put('keg', J(null, ...g.pos, g.lit ? t * 13 : 0, g.id, 0), hot && Math.sin(t * 40) > 0 ? [2.4, 2, 1.5] : undefined); f.shadow(g.pos, 0.6) }
    for (const r of L.rings) if (near(r.pos, 60)) { const m = J(null, ...r.pos, 0, 0, 0, 1 + Math.sin(t * 3) * 0.05); m.multiply(this.face()); B.put('ring', m); B.put('ring.core', J(null, ...r.pos)) }
    for (const d of L.pads) if (near(d.pos, 80)) { B.put('pad', J(null, ...d.pos)); const v = d.vel, yaw = Math.atan2(-v[0], -v[2]); for (let i = 0; i < 3; i++) { const k = (t * 0.9 + i / 3) % 1; B.put('pad.chev', J(J(null, d.pos[0], d.pos[1] + 0.5 + k * 2.6, d.pos[2], 0, yaw), 0, 0, 0, 0, 0, 0, 1 - k * 0.6)) } }
    for (const l of L.levers) { const yaw = { n: 0, s: Math.PI, e: -Math.PI / 2, w: Math.PI / 2 }[l.n], m = J(null, ...l.pos, 0, yaw); B.put('lever', m); l.k = (l.k ?? 0) + ((l.on ? 1 : 0) - (l.k ?? 0)) * Math.min(1, dt * 10); B.put('lever.arm', J(m, 0, 0, -0.1, -0.75 - l.k * 1.7), l.on && !l.repeat ? [0.4, 0.4, 0.4] : undefined) }
    for (const b of L.bells) { B.put('bell', J(J(null, ...b.pivot, b.axis === 'z' ? -b.a : 0, 0, b.axis === 'x' ? b.a : 0), 0, -b.len, 0, 0, 0, 0, b.r)); B.put('rod', limb(b.pivot, b.at, 0.3)); f.shadow(b.at, b.r) }
    for (const q of L.fallers) if (q.state < 2) { const p = [q.pos[0], q.y, q.pos[2]]; B.put('faller', J(null, ...p, 0, t * 0.3, 0, 1.25)); if (!q.state) B.put('rod', limb(add(p, [0, 1, 0]), [p[0], q.top ?? p[1] + 12, p[2]], 0.12)) }
    for (const b of L.beams) { const c = b.color ?? [2.4, 0.5, 0.3]; B.put('emitter', J(null, ...b.from, 0, t, 0)); B.put('emitter', J(null, ...b.to, 0, t, 0)); if (b.on) { B.put('beam', limb(b.from, b.to, 0.32), c.map((v) => v * 0.55)); B.put('beam', limb(b.from, b.to, 0.12), [2, 1.8, 1.6]) } else if (b.hot > 0) B.put('beam', limb(b.from, b.to, 0.03 + 0.03 * b.hot), c.map((v) => v * b.hot * 0.8)) }
    for (const s of L.shocks) { const k = 1 - s.r / s.max; for (let i = 0; i < 3; i++) B.put('fx.ring', J(null, s.pos[0], s.pos[1] + 0.08 + i * 0.22, s.pos[2], 0, 0, 0, s.r + 0.35 - i * 0.14), i ? [1.5 * k + 0.4, 0.1, 0.7 * k + 0.2] : [2.4, 1.6, 2]); if (rnd() < dt * 60) { const a = rnd(6.28); f.p('fx.smoke', [s.pos[0] + Math.cos(a) * s.r, s.pos[1] + 0.1, s.pos[2] + Math.sin(a) * s.r], [Math.cos(a) * 3, 2, Math.sin(a) * 3], { life: 0.4, size: 0.25, col: [0.25, 0.2, 0.26], puff: true, drag: 3 }) } }
    for (const q of L.pools) { const k = Math.min(1, q.t); f.shadow(q.pos, q.r * k); for (let i = 0; i < 7; i++) { const a = i * 2.4 + q.pos[0], R = q.r * 0.8 * Math.sqrt((i + 0.5) / 7), h = (0.32 + 0.24 * Math.sin(t * 9 + i * 2)) * k; B.put('shot.flame', J(null, q.pos[0] + Math.cos(a) * R, q.pos[1] + h * 0.7, q.pos[2] + Math.sin(a) * R, 0, t * 3 + i, 0, 0.24 * k, h, 0.24 * k), i % 2 ? [0.9, 0.35, 0.75] : [0.9, 0.16, 0.75]) } }
  }
  shots(w, dt) {
    const B = this.B, t = this.time, f = this.fx
    for (const s of w.shots) {
      let q = this.lerp(s)
      // Your own shots leave the gun, not your eye.
      if (s.from && s.t < 0.14) { const k = 1 - s.t / 0.14; s.m ??= add(this.muzzleWorld(), s.pos, -1); q = add(q, s.m, k * k) }
      if (s.owner !== 'player') { const k = s.kind === 'orb' || s.kind === 'lob' ? 1 : 0.8; if (s.kind === 'lob' || s.kind === 'shell') B.put('shot.shell', J(null, ...q, t * 9, t * 7, 0, s.r)); else if (s.kind === 'spit') B.put('shot.flame', J(null, ...q, t * 9, t * 7, 0, 0.12 + s.t * 0.75), [1, 0.2, 0.8]); else { B.put('shot.orb', J(null, ...q, 0, 0, 0, s.r * 1.25)); const L = Math.hypot(...s.vel) || 1; for (let i = 1; i < 4; i++) B.put('shot.tail', J(null, q[0] - s.vel[0] / L * i * 0.3, q[1] - s.vel[1] / L * i * 0.3, q[2] - s.vel[2] / L * i * 0.3, 0, 0, 0, s.r * (1.05 - i * 0.24)), [1.7, 0.1, 0.75]) } if (rnd() < dt * 40) f.p('fx.spark', q, [rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)], { life: 0.25, size: 0.03, col: PINK, stretch: 0 }); if (s.r > 0.2) this.lampAt(q, [1.3 * k, 0.12 * k, 0.6 * k], 5); continue }
      if (s.kind === 'rocket') { const m = J(null); m.lookAt(new THREE.Vector3(0, 0, 0), new THREE.Vector3(...s.vel), new THREE.Vector3(0, 1, 0)); m.multiply(J(null, 0, 0, 0, 0, 0, 0)); m.setPosition(...q); B.put('shot.rocket', m); const L = Math.hypot(...s.vel); if (s.t > 0.04) f.p('fx.puff', add(q, s.vel, -0.4 / L), [rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)], { life: 0.13, size: 0.13, col: FIRE, col2: [0.9, 0.1, 0.03], puff: true }); if (rnd() < dt * 60 && s.t > 0.09) f.p('fx.smoke', add(q, s.vel, -0.7 / L), [rnd(-0.6, 0.6), rnd(0, 0.8), rnd(-0.6, 0.6)], { life: 0.7, size: 0.16, col: [0.22, 0.19, 0.24], puff: true }); this.lampAt(q, [2, 0.9, 0.25], 8) }
      if (s.kind === 'spike') { const m = J(null); m.lookAt(new THREE.Vector3(0, 0, 0), new THREE.Vector3(...s.vel), new THREE.Vector3(0, 1, 0)); m.setPosition(...q); B.put('shot.spike', m) }
      if (s.kind === 'coil') { B.put('shot.coil', J(null, ...q, t * 5, t * 7, 0)); this.lampAt(q, [0.3, 1.2, 1.7], 8) }
      if (s.kind === 'choir') { B.put('shot.choir', J(null, ...q, t * 2, t * 3, 0, 1 + Math.sin(t * 30) * 0.08)); this.lampAt(q, [2.4, 1.9, 0.7], 17) }
      if (s.kind === 'well') { const k = s.stuck ? 1.7 + Math.sin(t * 9) * 0.12 : 0.6; B.put('shot.well', J(null, ...q, t * 1.4, t * 4, 0, k)); this.lampAt(q, [0.9, 0.4, 1.9], 14); if (s.stuck) { const a = rnd(6.28), R = rnd(2, 6), o = [q[0] + Math.cos(a) * R, q[1] + rnd(-2, 3), q[2] + Math.sin(a) * R]; f.p('fx.spark', o, [(q[0] - o[0]) * 3, (q[1] - o[1]) * 3, (q[2] - o[2]) * 3], { life: 0.32, size: 0.03, col: [1.6, 0.9, 3], stretch: 0.08 }) } }
    }
  }
  lampAt(p, c, r) { this.lamps.push({ p, c, r }) }
  lerp(o) { const a = o.prev, b = o.pos, k = this.alpha; return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) > 3 ? b : [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k] }
  face() { return (this._f ??= new THREE.Matrix4()).extractRotation(this.cam.matrixWorld) }

  // alpha: how far between the last two rule steps this frame falls. look: { yaw, pitch, dx, dy } this very frame.
  render(dt, alpha, look, sdt = dt) {
    const w = this.w
    if (!w) return
    this.time += sdt; this.alpha = alpha; U.uTime.value = this.time; this.lamps = []
    this.resize(); this.camera(w, dt, look)
    this.fx.update(sdt)
    const B = this.B, f = this.fx, back = [], ea = Math.min(1, ((w.tick % 2) + alpha) / 2)
    resetPool(); B.begin(); f.sh.count = 0
    for (const e of w.enemies) { const a = e.prev, b = e.pos; if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 4) { back.push(e, b); e.pos = [a[0] + (b[0] - a[0]) * ea, a[1] + (b[1] - a[1]) * ea, a[2] + (b[2] - a[2]) * ea] } }
    for (const e of w.enemies) if (e.spawnT <= 0.75 || e.asleep || e.woke) { const r = drawFoe(B, e, this.time, sdt); if (r.spark && rnd() < sdt * 50) f.p('fx.spark', r.spark, [rnd(-2, 2), rnd(0, 3), rnd(-2, 2)], { life: 0.2, size: 0.025, col: PINK, stretch: 0.05 }); if (r.spark) this.lampAt(r.spark, [1.2, 0.12, 0.55], 5); f.shadow(e.pos, e.r * 1.35); this.extras(e, r, sdt) }
    for (const b of f.bodies) drawBody(B, b, this.time)
    this.things(w, sdt); this.shots(w, sdt)
    if (w.player.hook) this.chain(w, B)
    f.draw(B, this.cam)
    B.end()
    this.map.update(sdt, this.time, this.cam)
    this.lights(w)
    this.post.begin(); this.r.info.reset(); this.r.render(this.scene, this.cam)
    if (!w.player.dead && !this.noHands) { this.G.begin(); this.hands.draw(this.G, w, dt, [look.dx ?? 0, look.dy ?? 0], this.time); this.G.end(); this.gun.matrixAutoUpdate = false; this.gun.matrix.copy(this.cam.matrixWorld); this.gun.matrixWorldNeedsUpdate = true; this.gcam.matrixAutoUpdate = false; this.gcam.matrix.copy(this.cam.matrixWorld); this.gcam.matrixWorldNeedsUpdate = true; this.r.clearDepth(); this.r.render(this.gun, this.gcam) }
    const v = this.post.v, p = w.player
    v.hurt = Math.max(0, v.hurt - dt * 2.2); v.flash = Math.max(0, v.flash - dt * 2.4); v.impact = Math.max(0, v.impact - dt * 9); v.heal = Math.max(0, v.heal - dt * 1.7); v.lava = Math.max(0, v.lava - dt * 1.8); v.fade = Math.max(0, v.fade - dt * 2.4); v.low = p.dead ? 0 : Math.max(0, 1 - p.hp / 30)
    this.post.finish(this.time)
    for (let i = 0; i < back.length; i += 2) back[i].pos = back[i + 1]
  }
  chain(w, B) { const h = w.player.hook, L = this.hands.left, a = posOf(this.cam.matrixWorld, L[0] * 1.5, L[1] * 1.5, L[2]), to = h.enemy ? this.lerpMid(h.enemy) : h.ring.pos, k = Math.min(1, h.t / Math.max(0.01, h.wait)), b = [0, 1, 2].map((i) => a[i] + (to[i] - a[i]) * k), D = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.min(90, Math.floor(D / 0.24)), d = [(b[0] - a[0]) / D, (b[1] - a[1]) / D, (b[2] - a[2]) / D]; for (let i = 0; i < n; i++) { const m = along(add(a, d, i * D / n), d, 0.17); m.multiply(J(null, 0, 0, 0, 0, i % 2 ? 1.57 : 0, 0)); B.put('fx.link', m) } }
  lerpMid(e) { return [e.pos[0], e.pos[1] + e.h * 0.55, e.pos[2]] }
  lights(w) {
    const c = this.cam.position, list = [...this.fx.flashes.map((f) => ({ p: f.p, c: f.c.map((v) => v * f.k * (1 - f.t / f.life)), r: f.r, s: 1e3 })), ...this.lamps.map((l) => ({ ...l, s: 1 / (1 + (l.p[0] - c.x) ** 2 + (l.p[1] - c.y) ** 2 + (l.p[2] - c.z) ** 2) }))].sort((a, b) => b.s - a.s)
    for (let i = 0; i < DYN; i++) { const l = list[i]; if (l) { U.uDP.value[i].set(l.p[0], l.p[1], l.p[2], l.r); U.uDC.value[i].set(...l.c) } else U.uDC.value[i].set(0, 0, 0) }
    void w; void BLOOD
  }
  project(p) { const v = tmp.set(...p).project(this.cam); return v.z > 1 ? null : [v.x * 0.5 + 0.5, 0.5 - v.y * 0.5] }
  dispose() { this.unload(); this.post.dispose(); this.r.dispose() }
}
const tmp = new THREE.Vector3()
