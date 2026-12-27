import * as THREE from 'three'
import { J, along, limb, posOf } from './batch.js'
import { shape } from './geo.js'

// What you hold. Modelled around the grip: -z is forward, +y up. Drawn with their own camera, over the world.
const IRON = '#4b4658', DARK = '#26212f', BRASS = '#d9a441', BR2 = '#f0c868', WOOD = '#7a3b22', BONE = '#efe3c8', RED = '#c22418'
const tube = (s, r, l, c, at, o = {}) => s.cyl(r, o.r1 ?? r, l, c, { at, rot: [-Math.PI / 2, 0, 0], n: o.n ?? 14, ...o })
export function defineGuns(B) {
  B.define('g.fist', shape((s) => { s.box(0.105, 0.1, 0.12, '#3a2a33', { r: 0.035 }).box(0.12, 0.05, 0.05, '#8c8598', { at: [0, 0.045, -0.045], r: 0.015 }); for (let i = 0; i < 4; i++) s.cyl(0.017, 0.017, 0.075, '#4a3640', { at: [-0.038 + i * 0.026, -0.01, -0.066], rot: [0.3, 0, 0], n: 6 }) }))
  B.define('g.arm', shape((s) => s.cyl(0.056, 0.085, 1, '#5a2230', { at: [0, 0.5, 0], n: 9 }).cyl(0.075, 0.075, 0.12, '#8c8598', { at: [0, 0.1, 0], n: 9 }).cyl(0.082, 0.085, 0.05, BRASS, { at: [0, 0.2, 0], n: 9 })))
  B.define('g.boot', shape((s) => { s.box(0.15, 0.15, 0.4, '#3a2a33', { at: [0, 0, -0.08], r: 0.05 }).box(0.17, 0.05, 0.43, DARK, { at: [0, -0.085, -0.08], r: 0.015 }).cyl(0.085, 0.1, 0.5, '#5a2230', { at: [0, 0.28, 0.06], n: 9 }).box(0.17, 0.05, 0.16, '#a49cb0', { at: [0, 0.03, -0.2], r: 0.02 }).box(0.19, 0.06, 0.2, '#a49cb0', { at: [0, 0.2, 0.05], r: 0.02 }); for (let i = 0; i < 3; i++) s.cone(0.022, 0.09, BONE, { at: [-0.05 + i * 0.05, 0.0, -0.31], rot: [-Math.PI / 2, 0, 0], n: 4 }) }))
  // 1 Rivet Gun: compact slab with a drum of rivets on top
  B.define('g1', shape((s) => { s.box(0.1, 0.15, 0.36, IRON, { at: [0, 0.07, -0.12], r: 0.02 }).box(0.075, 0.2, 0.09, WOOD, { at: [0, -0.06, 0.04], rot: [0.25, 0, 0], r: 0.02 }); tube(s, 0.034, 0.24, DARK, [0, 0.09, -0.4], { n: 10 }); tube(s, 0.046, 0.06, BRASS, [0, 0.09, -0.5], { n: 10 }); s.box(0.03, 0.05, 0.2, '#8c8598', { at: [0, 0.165, -0.14], r: 0.01 }).ring(0.045, 0.012, DARK, { at: [0, -0.02, -0.06], rot: [0, Math.PI / 2, 0], n: 10, k: 4 }) }))
  B.define('g1.drum', shape((s) => { s.cyl(0.075, 0.075, 0.09, BRASS, { rot: [0, 0, Math.PI / 2], n: 12 }); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; s.cyl(0.013, 0.013, 0.11, BONE, { at: [0, Math.cos(a) * 0.052, Math.sin(a) * 0.052], rot: [0, 0, Math.PI / 2], n: 5 }) } }))
  B.define('g1.glow', shape((s) => s.ball(0.04, '#ffb35a', { glow: 2.4, d: 1 })), 'glow')
  // 2 The Confessor: two organ-pipe barrels, brass bands, a saint's skull at the breech
  B.define('g2', shape((s) => { s.box(0.2, 0.15, 0.3, IRON, { at: [0, 0.05, -0.02], r: 0.03 }).box(0.21, 0.05, 0.2, BRASS, { at: [0, 0.03, -0.03], r: 0.015 }).box(0.085, 0.13, 0.36, WOOD, { at: [0, -0.05, 0.24], rot: [-0.35, 0, 0], r: 0.03 }).ball(0.058, BONE, { at: [0, 0.155, 0.02], scale: [0.95, 0.9, 1.15], d: 1 }); for (const q of [-1, 1]) s.ball(0.017, DARK, { at: [q * 0.022, 0.165, 0.076], d: 0 }).cyl(0.014, 0.02, 0.09, '#8c8598', { at: [q * 0.052, 0.14, 0.1], rot: [0.7, 0, 0], n: 6 }) }))
  B.define('g2.barrels', shape((s) => { for (const q of [-1, 1]) { tube(s, 0.058, 0.78, DARK, [q * 0.062, 0.07, -0.55], { n: 16 }); tube(s, 0.07, 0.07, BRASS, [q * 0.062, 0.07, -0.22]); tube(s, 0.07, 0.05, BRASS, [q * 0.062, 0.07, -0.62]); tube(s, 0.078, 0.09, BR2, [q * 0.062, 0.07, -0.93], { r1: 0.066 }); tube(s, 0.05, 0.02, '#050308', [q * 0.062, 0.07, -0.985]) } s.box(0.022, 0.03, 0.72, '#8c8598', { at: [0, 0.135, -0.55], r: 0.006 }).cone(0.014, 0.045, BONE, { at: [0, 0.165, -0.9], n: 4 }).box(0.12, 0.075, 0.3, WOOD, { at: [0, -0.005, -0.48], r: 0.03 }).cyl(0.03, 0.03, 0.2, IRON, { at: [0, -0.045, -0.75], rot: [Math.PI / 2, 0, 0], n: 8 }).cone(0.045, 0.13, '#b9c4d8', { at: [0, -0.045, -0.9], rot: [-Math.PI / 2, 0, 0], n: 4 }) }))
  B.define('g2.vent', shape((s) => { for (const q of [-1, 1]) for (let i = 0; i < 4; i++) s.box(0.012, 0.012, 0.05, '#ff8a2a', { at: [q * 0.122, 0.07, -0.32 - i * 0.075], r: 0.003, glow: 2.6 }) }), 'glow')
  // 3 Rosary: a rotary cannon fed by a string of beads
  B.define('g3', shape((s) => { s.box(0.2, 0.2, 0.34, IRON, { at: [0, 0.05, 0], r: 0.03 }).box(0.08, 0.17, 0.09, WOOD, { at: [0, -0.1, 0.08], rot: [0.25, 0, 0], r: 0.02 }).box(0.05, 0.1, 0.24, BRASS, { at: [0, 0.19, -0.02], r: 0.02 }).ring(0.115, 0.02, BRASS, { at: [0, 0.05, -0.2], n: 16, k: 4 }).ring(0.115, 0.02, BRASS, { at: [0, 0.05, -0.66], n: 16, k: 4 }).box(0.02, 0.02, 0.46, IRON, { at: [0.11, 0.05, -0.43], r: 0.004 }).box(0.02, 0.02, 0.46, IRON, { at: [-0.11, 0.05, -0.43], r: 0.004 }) }))
  B.define('g3.spin', shape((s) => { for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; tube(s, 0.026, 0.6, DARK, [Math.cos(a) * 0.066, Math.sin(a) * 0.066, -0.3], { n: 8 }) } tube(s, 0.034, 0.56, '#8c8598', [0, 0, -0.27], { n: 8 }) }))
  B.define('g3.bead', shape((s) => s.ball(0.028, '#c22418', { d: 1 })))
  // 4 Thurible: an incense burner on a launch tube
  B.define('g4', shape((s) => { tube(s, 0.115, 0.78, IRON, [0, 0.08, -0.3], { n: 16 }); tube(s, 0.135, 0.09, BRASS, [0, 0.08, -0.68]); tube(s, 0.1, 0.02, '#050308', [0, 0.08, -0.735]); tube(s, 0.13, 0.12, BRASS, [0, 0.08, 0.02]); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; s.box(0.02, 0.06, 0.3, RED, { at: [Math.cos(a) * 0.12, 0.08 + Math.sin(a) * 0.12, -0.42], rot: [0, 0, a - 1.57], r: 0.005 }) } s.box(0.08, 0.18, 0.09, WOOD, { at: [0, -0.1, 0.02], rot: [0.2, 0, 0], r: 0.02 }).box(0.07, 0.15, 0.08, WOOD, { at: [0, -0.1, -0.36], r: 0.02 }) }))
  B.define('g4.coal', shape((s) => { for (let i = 0; i < 5; i++) s.box(0.012, 0.05, 0.03, '#ff7a22', { at: [-0.118, 0.08, -0.12 - i * 0.055], r: 0.003, glow: 2.6 }) }), 'glow')
  // 5 Halo: a rail between ringed vanes
  B.define('g5', shape((s) => { s.box(0.1, 0.13, 0.36, BONE, { at: [0, 0.05, 0.02], r: 0.03 }).box(0.075, 0.17, 0.085, DARK, { at: [0, -0.09, 0.08], rot: [0.25, 0, 0], r: 0.02 }); for (const q of [-1, 1]) s.box(0.022, 0.05, 0.8, BRASS, { at: [q * 0.05, 0.07, -0.52], r: 0.006 }).cone(0.02, 0.1, BR2, { at: [q * 0.05, 0.07, -0.96], rot: [-Math.PI / 2, 0, 0], n: 4 }); s.box(0.05, 0.02, 0.5, DARK, { at: [0, 0.13, -0.1], r: 0.006 }) }))
  B.define('g5.ring', shape((s) => { s.ring(0.12, 0.013, BR2, { n: 20, k: 4 }); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; s.cone(0.014, 0.06, BR2, { at: [Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0], rot: [0, 0, a - 1.57], n: 4 }) } }))
  B.define('g5.core', shape((s) => s.cyl(0.018, 0.018, 0.72, '#7fe6ff', { at: [0, 0.07, -0.5], rot: [Math.PI / 2, 0, 0], n: 6, glow: 2.4 })), 'glow')
  // 6 The Organ: seven pipes and a lot of trouble
  B.define('g6', shape((s) => { s.box(0.34, 0.2, 0.36, WOOD, { at: [0, 0.03, 0.02], r: 0.03 }).box(0.36, 0.05, 0.38, BRASS, { at: [0, 0.13, 0.02], r: 0.015 }).box(0.08, 0.17, 0.09, DARK, { at: [0, -0.13, 0.08], rot: [0.2, 0, 0], r: 0.02 }); for (let i = 0; i < 7; i++) { const x = -0.15 + i * 0.05, l = 0.52 + (3 - Math.abs(i - 3)) * 0.09; tube(s, 0.026, l, BR2, [x, 0.06 + (3 - Math.abs(i - 3)) * 0.016, -0.14 - l / 2], { n: 9 }); s.box(0.03, 0.014, 0.05, DARK, { at: [x, 0.09 + (3 - Math.abs(i - 3)) * 0.016, -0.26], r: 0.003 }) } for (let i = 0; i < 9; i++) s.box(0.028, 0.02, 0.09, i % 2 ? DARK : BONE, { at: [-0.13 + i * 0.0325, 0.16, 0.12], r: 0.004 }) }))
  B.define('g6.glow', shape((s) => { for (let i = 0; i < 7; i++) s.ball(0.018, '#ffe28a', { at: [-0.15 + i * 0.05, 0.06 + (3 - Math.abs(i - 3)) * 0.016, -0.66 - (3 - Math.abs(i - 3)) * 0.09], glow: 2.6, d: 1 }) }), 'glow')
  B.define('g.flash', shape((s) => { for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; s.cone(0.16, 0.95, '#ffcf6a', { at: [Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0], rot: [0, 0, a - 1.57], n: 4, scale: [1, 1, 0.4], glow: 2.4 }) } s.ball(0.34, '#fff4d8', { d: 1, glow: 3 }).cone(0.3, 1.3, '#ffe09a', { at: [0, 0, -0.6], rot: [-1.57, 0, 0], n: 6, glow: 2.6 }) }), 'glow')
  B.define('g.shell', shape((s) => s.cyl(0.03, 0.03, 0.1, RED, { n: 8 }).cyl(0.033, 0.033, 0.03, BR2, { at: [0, -0.05, 0], n: 8 })))
}
const REST = [null, [0.25, -0.27, -0.6], [0.17, -0.31, -0.62], [0.24, -0.29, -0.6], [0.26, -0.27, -0.62], [0.22, -0.27, -0.62], [0.13, -0.33, -0.66]]
const KICKS = [0, 0.32, 1.25, 0.28, 0.95, 0.8, 1.4]

// The world model of a weapon lying around, spinning.
export function drawPickup(B, i, m) { const M = J(m, 0, 0, 0.2); B.put('g' + i, M); if (i === 1) B.put('g1.drum', J(M, 0, 0.19, -0.05)); if (i === 2) { B.put('g2.barrels', M); B.put('g2.vent', M) } if (i === 3) B.put('g3.spin', J(M, 0, 0.05, -0.16)); if (i === 4) B.put('g4.coal', M); if (i === 5) { B.put('g5.core', M); B.put('g5.ring', J(M, 0, 0.07, -0.35)); B.put('g5.ring', J(M, 0, 0.07, -0.62, 0, 0, 0.4, 0.8)) } if (i === 6) B.put('g6.glow', M) }

export class Hands {
  constructor() { this.kick = 0; this.kv = 0; this.sway = [0, 0]; this.bob = 0; this.spin = 0; this.flash = 0; this.drop = 0; this.heat = 0; this.shells = []; this.side = 0; this.shown = 1; this.muzzle = [0, 0, 0] }
  fire(weapon, alt) { this.kv += KICKS[weapon] * (alt ? 1.25 : 1) * 14; this.flash = weapon === 2 ? 0.075 : 0.05; this.heat = 1; this.side = Math.random() * 2 - 1; if (weapon === 2) for (const q of [-1, 1]) this.shells.push({ t: -0.2, p: [q * 0.08, 0.1, 0.05], v: [q * 1.3 + 0.8 + Math.random() * 0.4, 1.9 + Math.random() * 0.4, 0.1], r: Math.random() * 6 }) }
  swap(to) { this.drop = 1; this.next = to }
  // cam: camera world matrix. Everything below is in camera space.
  draw(B, w, dt, look, t) {
    const p = w.player, i = p.cur
    this.kv += (-this.kick * 260 - this.kv * 19) * dt; this.kick += this.kv * dt
    this.sway[0] += (Math.max(-1, Math.min(1, look[0] * 0.014)) - this.sway[0]) * Math.min(1, dt * 12); this.sway[1] += (Math.max(-1, Math.min(1, look[1] * 0.014)) - this.sway[1]) * Math.min(1, dt * 12)
    const sp = p.grounded ? Math.min(1, Math.hypot(p.vel[0], p.vel[2]) / 13) : 0
    this.bob += dt * 11 * sp; this.amp = (this.amp ?? 0) + (sp - (this.amp ?? 0)) * Math.min(1, dt * 9); this.drop = Math.max(0, this.drop - dt * 8.5); this.flash = Math.max(0, this.flash - dt); this.heat = Math.max(0, this.heat - dt * 1.5); this.fall = (this.fall ?? 0) + (Math.max(-1, Math.min(1, -p.vel[1] / 24)) - (this.fall ?? 0)) * Math.min(1, dt * 9)
    const R = REST[i], k = this.kick, kick = p.kickT < 0.42 ? Math.sin(Math.min(1, p.kickT / 0.42) * Math.PI) : 0, hook = p.hook ? 1 : 0
    this.lift = (this.lift ?? 0) + (hook - (this.lift ?? 0)) * Math.min(1, dt * 16)
    const G = J(null, R[0] - this.sway[0] * 0.05 + Math.sin(this.bob * 0.5) * 0.016 * this.amp - kick * 0.06, R[1] + this.sway[1] * 0.04 - Math.abs(Math.cos(this.bob * 0.5)) * 0.016 * this.amp - this.drop * 0.42 - kick * 0.12 + this.fall * 0.05, R[2] + k * 0.085, k * 0.16 - this.drop * 0.8 + this.fall * 0.06, 0.03 + this.sway[0] * 0.09 + kick * 0.3, this.sway[0] * -0.12 + kick * 0.25 + this.side * k * 0.03)
    const hand = (x, y, z, rx, from) => { const m = J(G, x, y, z, rx, 0, 0); B.put('g.fist', m); const a = posOf(m, 0, 0, 0.03); B.put('g.arm', limb(a, from, 1)) }
    if (i === 1) { this.spin += (p.cd[1] > 0 ? 22 : 0) * dt; B.put('g1', G); B.put('g1.drum', J(G, 0, 0.19, -0.05, this.spin)); if (p.charge > 0) B.put('g1.glow', J(G, 0, 0.09, -0.54, 0, 0, 0, 0.5 + p.charge * 1.6)); hand(0, -0.08, 0.05, 0.25, [0.5, -0.75, 0.25]); this.tip = [0, 0.09, -0.62] }
    if (i === 2) { const T = Math.max(0, 1 - p.cd[2] / 0.78), open = p.cd[2] > 0 ? Math.sin(Math.min(1, Math.max(0, (T - 0.22) / 0.55)) * Math.PI) : 0; B.put('g2', G); B.put('g2.barrels', J(G, 0, 0, open * -0.02, -open * 0.5)); if (this.heat > 0) B.put('g2.vent', J(G, 0, 0, open * -0.02, -open * 0.5), [this.heat, this.heat, this.heat]); hand(0, -0.09, 0.2, 0.2, [0.45, -0.75, 0.4]); if (!hook) hand(-0.02, -0.07 - open * 0.2, -0.46, 0, [-0.55, -0.7, 0.1]); this.tip = [0, 0.07, -1.12] }
    if (i === 3) { this.spin += p.spin * 34 * dt; B.put('g3', G); B.put('g3.spin', J(G, 0, 0.05, -0.16, 0, 0, this.spin)); for (let b = 0; b < 11; b++) { const u = (b + (this.spin * 0.9) % 1) / 11; B.put('g3.bead', J(G, -0.12 - Math.sin(u * 3.1) * 0.13, 0.04 - u * 0.42, 0.02)) } hand(0, -0.12, 0.08, 0.25, [0.5, -0.8, 0.35]); if (!hook) hand(-0.17, -0.02, -0.3, 0.2, [-0.6, -0.65, 0.2]); this.tip = [0, 0.05, -0.85] }
    if (i === 4) { B.put('g4', G); const q = 0.55 + 0.25 * Math.sin(t * 5) + this.heat * 0.6; B.put('g4.coal', G, [q, q, q]); hand(0, -0.12, 0.03, 0.2, [0.5, -0.8, 0.35]); if (!hook) hand(0, -0.14, -0.36, 0, [-0.5, -0.75, 0.2]); this.tip = [0, 0.08, -0.85] }
    if (i === 5) { const c = 1 - p.cd[5] / 0.9; B.put('g5', G); B.put('g5.core', G, [0.35 + c * 0.75, 0.35 + c * 0.75, 0.35 + c * 0.75]); this.spin += (1 + c * 5) * dt; for (let r = 0; r < 3; r++) B.put('g5.ring', J(G, 0, 0.07, -0.3 - r * 0.24, 0, 0, this.spin * (r % 2 ? -1 : 1), 1 - r * 0.17)); hand(0, -0.11, 0.08, 0.25, [0.5, -0.8, 0.35]); if (!hook) hand(0, -0.02, -0.2, 0, [-0.5, -0.7, 0.2]); this.tip = [0, 0.07, -1.05] }
    if (i === 6) { B.put('g6', G); const q = 0.6 + 0.4 * Math.sin(t * 7); B.put('g6.glow', G, [q, q, q]); hand(0.02, -0.15, 0.08, 0.2, [0.5, -0.8, 0.35]); if (!hook) hand(-0.19, 0, -0.05, 0, [-0.6, -0.65, 0.2]); this.tip = [0, 0.1, -0.95] }
    this.muzzle = posOf(G, ...this.tip)
    if (this.flash > 0) { const s = (i === 2 ? 0.62 : i === 1 ? 0.2 : i === 3 ? 0.3 : 0.45) * (0.8 + Math.random() * 0.4); B.put('g.flash', J(null, ...this.muzzle, 0, 0, Math.random() * 6, s)) }
    // the left hand throws the chain
    if (this.lift > 0.05) { const m = J(null, -0.26, -0.55 + this.lift * 0.36, -0.55, 0.5, 0.1, 0); B.put('g.fist', m); B.put('g.arm', limb(posOf(m, 0, 0, 0.03), [-0.5, -0.95, 0.2], 1)); this.left = posOf(m, 0, 0.02, -0.08) } else this.left = [-0.26, -0.3, -0.6]
    if (kick > 0) B.put('g.boot', J(null, 0.02, -0.72 + kick * 0.44, -0.55 - kick * 0.45, 2.5 - kick * 0.55, 0.08, 0.1, 1.1))
    for (const s of this.shells) { s.t += dt; if (s.t < 0) continue; s.v[1] -= 13 * dt; s.p = s.p.map((v, a) => v + s.v[a] * dt); const q = posOf(G, ...s.p); B.put('g.shell', J(null, ...q, s.r + s.t * 14, s.t * 9, 0, 0.6)) }
    this.shells = this.shells.filter((s) => s.t < 0.7)
  }
}
export { along, THREE }
