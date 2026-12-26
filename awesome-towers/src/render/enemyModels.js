import { J, along, basis, posOf } from './batch.js'
import { shape } from './geo.js'
import { TAU, arm, ease, legs, mix, sat, tintOf } from './rig.js'

const D = '#4a3f63', DD = '#2d2540', LT = '#75648f', BONE = '#e9dcc0', IRON = '#6b7086', EYE = '#ffb03a', RED = '#ff4d6a'
export function defineEnemies(B) {
  const eyes = (s, y, z, w, r = 0.06, c = EYE) => { for (const q of [-1, 1]) s.ball(r, c, { at: [q * w, y, z], glow: 2.6, d: 1 }) }
  B.define('e.leg', shape((s) => s.cyl(0.11, 0.085, 1, D, { at: [0, 0.5, 0], n: 7 })))
  B.define('e.foot', shape((s) => s.box(0.22, 0.15, 0.32, DD, { at: [0, 0, -0.06] })))
  B.define('e.arm', shape((s) => s.cyl(0.095, 0.08, 1, D, { at: [0, 0.5, 0], n: 7 })))
  B.define('e.hand', shape((s) => s.ball(0.12, DD, { d: 1 })))
  B.define('grunt.body', shape((s) => s.ball(0.42, D, { at: [0, 0.2, 0], scale: [1.05, 1.05, 0.9], top: LT }).box(0.72, 0.16, 0.6, '#7a4a35', { at: [0, -0.05, 0] }).box(0.2, 0.18, 0.05, '#d1a04c', { at: [0, -0.05, -0.32] }).ball(0.2, IRON, { at: [0.4, 0.4, 0], scale: [1.1, 0.7, 1.1], d: 1 })))
  B.define('grunt.head', shape((s) => { s.ball(0.33, LT, { scale: [1.05, 0.9, 1] }).ball(0.35, IRON, { at: [0, 0.1, 0.03], scale: [1.05, 0.72, 1.05], d: 1 }).box(0.5, 0.1, 0.12, BONE, { at: [0, -0.17, -0.25] }); for (const q of [-1, 1]) s.cone(0.09, 0.42, BONE, { at: [q * 0.36, 0.26, 0], rot: [0, 0, -q * 0.75], n: 6 }); eyes(s, 0.0, -0.29, 0.13) }))
  B.define('club', shape((s) => s.cyl(0.05, 0.13, 0.85, '#6b4630', { at: [0, 0.35, 0], n: 7 }).cone(0.05, 0.18, BONE, { at: [0.13, 0.62, 0], rot: [0, 0, -1.57], n: 4 }).cone(0.05, 0.18, BONE, { at: [-0.13, 0.5, 0], rot: [0, 0, 1.57], n: 4 })))
  B.define('runner.body', shape((s) => s.ball(0.26, '#7a3b57', { at: [0, 0.1, 0], scale: [0.9, 0.9, 1.5], top: '#b15a72' }).cone(0.09, 0.7, '#7a3b57', { at: [0, 0.15, 0.6], rot: [1.9, 0, 0], n: 6 }).cone(0.07, 0.25, BONE, { at: [0, 0.36, 0.1], rot: [0.5, 0, 0], n: 4 }).cone(0.07, 0.2, BONE, { at: [0, 0.33, 0.3], rot: [0.6, 0, 0], n: 4 })))
  B.define('runner.head', shape((s) => { s.ball(0.22, '#b15a72', { scale: [0.9, 0.85, 1.15] }).cone(0.12, 0.3, '#7a3b57', { at: [0, -0.05, -0.28], rot: [-1.6, 0, 0], n: 6 }); for (const q of [-1, 1]) s.cone(0.09, 0.55, '#7a3b57', { at: [q * 0.18, 0.27, 0.14], rot: [0.7, 0, -q * 0.4], n: 5 }); eyes(s, 0.05, -0.2, 0.1, 0.05) }))
  B.define('blade', shape((s) => s.box(0.05, 0.62, 0.15, '#c8cfe6', { at: [0, 0.3, 0], taper: 0.3 })))
  B.define('shield.body', shape((s) => s.box(0.74, 0.72, 0.5, '#3f4a68', { at: [0, 0.25, 0], taper: 1.25, r: 0.12, top: '#6b7a9f' }).box(0.8, 0.14, 0.56, '#d1a04c', { at: [0, -0.1, 0] }).ball(0.26, RED, { at: [0, 0.3, 0.32], glow: 1.7, d: 1 }).ring(0.27, 0.05, IRON, { at: [0, 0.3, 0.32] })))
  B.define('shield.head', shape((s) => { s.box(0.42, 0.42, 0.42, IRON, { r: 0.1 }).box(0.46, 0.08, 0.46, '#d1a04c', { at: [0, 0.16, 0] }).box(0.34, 0.06, 0.03, EYE, { at: [0, 0.0, -0.215], glow: 2.6 }).box(0.08, 0.3, 0.4, RED, { at: [0, 0.32, 0.03] }) }))
  B.define('towershield', shape((s) => s.box(1.0, 1.55, 0.12, '#59668c', { r: 0.05, top: '#8494bd' }).box(1.08, 0.12, 0.17, '#d1a04c', { at: [0, 0.72, 0] }).box(1.08, 0.12, 0.17, '#d1a04c', { at: [0, -0.72, 0] }).box(0.12, 1.5, 0.17, '#d1a04c').ball(0.22, '#f0c866', { at: [0, 0.1, -0.07], scale: [1, 1, 0.6], d: 1 })))
  B.define('creeper.body', shape((s) => s.ball(0.42, '#345a4e', { at: [0, 0.4, 0.2], scale: [1, 0.7, 1.25], top: '#64a07f' }).ball(0.24, '#b6ff6a', { at: [0, 0.62, 0.35], scale: [1, 0.6, 1.2], glow: 1.5, d: 1 }).ball(0.26, '#27443c', { at: [0, 0.34, -0.4] }).cone(0.05, 0.25, BONE, { at: [0.1, 0.22, -0.62], rot: [-2.2, 0, 0], n: 4 }).cone(0.05, 0.25, BONE, { at: [-0.1, 0.22, -0.62], rot: [-2.2, 0, 0], n: 4 }).ball(0.055, EYE, { at: [0.12, 0.44, -0.6], glow: 2.6, d: 1 }).ball(0.055, EYE, { at: [-0.12, 0.44, -0.6], glow: 2.6, d: 1 }).ball(0.04, EYE, { at: [0.05, 0.52, -0.58], glow: 2.6, d: 1 }).ball(0.04, EYE, { at: [-0.05, 0.52, -0.58], glow: 2.6, d: 1 })))
  B.define('creeper.leg', shape((s) => s.cyl(0.055, 0.03, 1, '#27443c', { at: [0, 0.5, 0], n: 5 })))
  B.define('sapper.body', shape((s) => s.ball(0.32, '#8a6a34', { at: [0, 0.15, 0], top: '#c99a4a' }).box(0.6, 0.12, 0.5, '#3a2c22', { at: [0, -0.04, 0] }).cyl(0.3, 0.3, 0.62, '#b03a30', { at: [0, 0.3, 0.42], n: 12 }).ring(0.31, 0.035, '#e9dcc0', { at: [0, 0.48, 0.42], rot: [Math.PI / 2, 0, 0] }).ring(0.31, 0.035, '#e9dcc0', { at: [0, 0.12, 0.42], rot: [Math.PI / 2, 0, 0] }).cyl(0.03, 0.03, 0.25, '#e9dcc0', { at: [0, 0.72, 0.42], n: 5 })))
  B.define('sapper.head', shape((s) => { s.ball(0.25, '#c99a4a').ball(0.27, '#3a2c22', { at: [0, 0.07, 0.02], scale: [1.02, 0.75, 1.05], d: 1 }); for (const q of [-1, 1]) s.cyl(0.11, 0.11, 0.1, '#7ff0ff', { at: [q * 0.12, 0, -0.22], rot: [Math.PI / 2, 0, 0], glow: 1.8 }); s.cone(0.05, 0.22, '#c99a4a', { at: [0, -0.1, -0.28], rot: [-1.6, 0, 0], n: 5 }) }))
  B.define('fuse', shape((s) => s.ball(0.12, '#ff5a3a', { glow: 3 })), 'glow')
  B.define('flyer.body', shape((s) => { s.ball(0.3, '#33406e', { scale: [0.9, 0.7, 1.6], top: '#6b84c9' }).cone(0.1, 0.8, '#33406e', { at: [0, 0, 0.75], rot: [1.57, 0, 0], n: 5 }).cone(0.1, 0.25, BONE, { at: [0, -0.04, -0.52], rot: [-1.7, 0, 0], n: 4 }); eyes(s, 0.09, -0.4, 0.13, 0.06, '#7ff0ff') }))
  B.define('flyer.wing', shape((s) => s.box(0.95, 0.04, 0.6, '#4b5fa0', { at: [0.5, 0, 0.05], rot: [0, -0.2, 0], r: 0.015, top: '#8fa8f0' }).cone(0.28, 0.6, '#4b5fa0', { at: [1.05, 0, 0.2], rot: [0, -0.3, -1.57], scale: [1, 1, 0.1], n: 3 }).cyl(0.04, 0.02, 1.1, BONE, { at: [0.52, 0.03, -0.22], rot: [0, -0.2, 1.57], n: 5 })))
  B.define('hexer.body', shape((s) => s.cone(0.55, 1.5, '#4d2a6b', { at: [0, 0.75, 0], n: 9 }).ring(0.42, 0.05, '#e8a3ff', { at: [0, 0.35, 0], rot: [1.57, 0, 0], glow: 1.4 }).box(0.75, 0.2, 0.42, '#7a45a3', { at: [0, 1.15, 0], r: 0.08 }).cone(0.12, 0.5, '#7a45a3', { at: [0.42, 1.35, 0], rot: [0, 0, -0.6], n: 5 }).cone(0.12, 0.5, '#7a45a3', { at: [-0.42, 1.35, 0], rot: [0, 0, 0.6], n: 5 })))
  B.define('hexer.head', shape((s) => { s.ball(0.24, BONE, { scale: [0.85, 1.15, 0.8] }).cone(0.36, 0.7, '#4d2a6b', { at: [0, 0.3, 0.1], rot: [0.25, 0, 0], n: 8 }); eyes(s, 0.02, -0.17, 0.09, 0.055, '#f06bff') }))
  B.define('hexer.rune', shape((s) => s.ring(0.3, 0.035, '#f06bff', { n: 6, k: 4, glow: 2 }).ring(0.18, 0.025, '#f06bff', { n: 3, k: 4, glow: 2 })), 'glow')
  B.define('ward', shape((s) => s.ball(1, '#d06bff', { d: 1, flat: true })), 'add')
  B.define('ogre.body', shape((s) => s.ball(0.95, '#5f7a4a', { at: [0, 0.55, 0], scale: [1.05, 1.05, 0.95], top: '#93b26b' }).ball(0.62, '#c8c190', { at: [0, 0.4, -0.45], scale: [1, 1, 0.7] }).cyl(0.86, 0.9, 0.28, '#6b4630', { at: [0, -0.12, 0], n: 12 }).ball(0.24, '#d1a04c', { at: [0, -0.1, -0.88], scale: [1, 1, 0.4] }).ball(0.42, IRON, { at: [0.88, 1.12, 0], scale: [1, 0.75, 1], d: 1 }).cone(0.1, 0.35, BONE, { at: [1.1, 1.42, 0], rot: [0, 0, -0.5], n: 5 }).cone(0.1, 0.35, BONE, { at: [0.75, 1.5, 0], n: 5 })))
  B.define('ogre.head', shape((s) => { s.ball(0.44, '#93b26b', { scale: [1, 0.92, 1] }).box(0.7, 0.28, 0.42, '#7d9a58', { at: [0, -0.24, -0.14], r: 0.12 }); for (const q of [-1, 1]) s.cone(0.09, 0.42, BONE, { at: [q * 0.24, -0.06, -0.38], rot: [-0.25, 0, q * 0.2], n: 6 }).cone(0.1, 0.4, '#93b26b', { at: [q * 0.5, 0.08, 0.05], rot: [0, 0, -q * 1.2], n: 5 }); s.box(0.62, 0.1, 0.14, '#5f7a4a', { at: [0, 0.14, -0.38] }); eyes(s, 0.04, -0.4, 0.16, 0.065, RED) }))
  B.define('ogre.leg', shape((s) => s.cyl(0.32, 0.25, 1, '#5f7a4a', { at: [0, 0.5, 0], n: 8 })))
  B.define('ogre.foot', shape((s) => s.box(0.52, 0.28, 0.72, '#4d633c', { at: [0, 0.02, -0.1] }).cone(0.08, 0.16, BONE, { at: [0.14, 0, -0.5], rot: [-1.57, 0, 0], n: 4 }).cone(0.08, 0.16, BONE, { at: [-0.14, 0, -0.5], rot: [-1.57, 0, 0], n: 4 })))
  B.define('ogre.arm', shape((s) => s.cyl(0.27, 0.22, 1, '#7d9a58', { at: [0, 0.5, 0], n: 8 })))
  B.define('ogre.hand', shape((s) => s.ball(0.29, '#93b26b', { d: 1 })))
  B.define('maul', shape((s) => s.cyl(0.09, 0.11, 2.0, '#6b4630', { at: [0, 0.6, 0], n: 7 }).box(0.75, 0.62, 0.62, '#7a7f95', { at: [0, 1.6, 0], r: 0.1, top: '#a5abc2' }).cone(0.13, 0.35, BONE, { at: [0.5, 1.6, 0], rot: [0, 0, -1.57], n: 5 }).cone(0.13, 0.35, BONE, { at: [-0.5, 1.6, 0], rot: [0, 0, 1.57], n: 5 })))
  // Old Battery
  B.define('bat.body', shape((s) => { s.ball(1.5, '#7a5a4a', { at: [0, 1.0, 0], scale: [1.05, 1, 0.9], top: '#a87c60' }).box(2.5, 1.7, 0.35, '#596078', { at: [0, 1.05, -1.25], r: 0.12, top: '#8088a5' }).box(2.7, 0.22, 0.5, '#d1a04c', { at: [0, 1.75, -1.2] }).box(2.7, 0.22, 0.5, '#d1a04c', { at: [0, 0.3, -1.2] }).box(2.2, 1.9, 0.3, '#6b4630', { at: [0, 1.25, 1.2] }); for (const q of [-1, 1]) { s.ball(0.75, '#596078', { at: [q * 1.45, 1.9, 0], scale: [1, 0.8, 1], d: 1 }).cone(0.2, 0.7, BONE, { at: [q * 1.75, 2.5, 0], rot: [0, 0, -q * 0.5], n: 6 }); for (const y of [0.6, 1.4]) s.ball(0.12, '#f0c866', { at: [q * 0.95, y, -1.45], d: 1 }) } s.cyl(0.42, 0.55, 1.2, '#3f4459', { at: [0.9, 3.0, 0.3], rot: [-0.5, 0, -0.1], n: 12 }).ring(0.55, 0.1, '#d1a04c', { at: [0.84, 3.52, 0.02], rot: [1.07, 0, 0] }) }))
  B.define('bat.head', shape((s) => { s.ball(0.6, '#a87c60').box(1.0, 0.55, 0.9, '#596078', { at: [0, 0.28, 0], r: 0.15 }).box(0.8, 0.35, 0.6, '#7a5a4a', { at: [0, -0.35, -0.2], r: 0.12 }); for (const q of [-1, 1]) s.cone(0.14, 0.6, BONE, { at: [q * 0.3, -0.1, -0.55], rot: [-0.2, 0, q * 0.15], n: 6 }); eyes(s, 0.05, -0.55, 0.2, 0.1, RED) }))
  B.define('keg', shape((s) => s.cyl(0.42, 0.42, 0.95, '#b03a30', { rot: [0, 0, 1.57], n: 12 }).ring(0.44, 0.06, '#e9dcc0', { at: [0.25, 0, 0], rot: [0, 1.57, 0] }).ring(0.44, 0.06, '#e9dcc0', { at: [-0.25, 0, 0], rot: [0, 1.57, 0] }).box(0.3, 0.3, 0.1, '#ffd34a', { at: [0, 0, 0.42], glow: 1.8 })))
  B.define('ram', shape((s) => s.cyl(0.34, 0.34, 3.6, '#6b4630', { rot: [1.57, 0, 0], n: 10 }).cone(0.55, 0.9, '#9aa0b8', { at: [0, 0, -2.1], rot: [-1.57, 0, 0], n: 8 }).ring(0.4, 0.1, '#d1a04c', { at: [0, 0, -1.5] }).ring(0.4, 0.1, '#d1a04c', { at: [0, 0, 0.6] })))
  // Sluice Crab (local: -z forward, +y out of the wall)
  B.define('crab.shell', shape((s) => { s.ball(2.0, '#a8483f', { at: [0, 1.25, 0.2], scale: [1.15, 0.62, 1], top: '#e2805a' }).cyl(2.1, 1.9, 0.5, '#6e2e35', { at: [0, 0.75, 0.2], n: 16 }); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; s.cone(0.26, 0.75, BONE, { at: [Math.cos(a) * 1.65, 1.85, 0.2 + Math.sin(a) * 1.35], rot: [Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6], n: 5 }) } for (const q of [-1, 1]) s.cyl(0.12, 0.1, 0.6, '#6e2e35', { at: [q * 0.5, 1.3, -1.8], rot: [-0.3, 0, 0], n: 6 }).ball(0.22, EYE, { at: [q * 0.5, 1.65, -1.88], glow: 2.4, d: 1 }) }))
  B.define('crab.vent', shape((s) => s.cyl(0.5, 0.36, 0.5, '#56616e', { n: 12 }).cyl(0.34, 0.34, 0.08, '#ffffff', { at: [0, 0.25, 0], n: 12, glow: 1.6 })))
  B.define('crab.leg', shape((s) => s.cyl(0.26, 0.13, 1, '#8c3a3a', { at: [0, 0.5, 0], n: 7 })))
  B.define('crab.claw', shape((s) => s.ball(0.75, '#e2805a', { scale: [0.8, 0.7, 1.1], d: 1 }).cone(0.32, 1.2, '#e2805a', { at: [0.3, 0, -1.0], rot: [-1.5, 0, 0.2], n: 6 }).cone(0.26, 1.1, BONE, { at: [-0.3, 0, -0.95], rot: [-1.6, 0, -0.2], n: 6 })))
  // The Colossus
  B.define('col.body', shape((s) => { s.box(5.0, 4.4, 3.0, '#6f6a86', { at: [0, 8.6, 0], r: 0.6, taper: 1.25, top: '#a29cb8' }).box(3.2, 2.0, 2.4, '#55506c', { at: [0, 5.6, 0], r: 0.4 }).box(3.8, 0.5, 2.9, '#d1a04c', { at: [0, 6.6, 0] }).cyl(1.3, 1.3, 0.5, '#3a3550', { at: [0, 9.2, -1.7], rot: [1.57, 0, 0], n: 16 }).ring(1.35, 0.22, '#d1a04c', { at: [0, 9.2, -1.95] }); for (const q of [-1, 1]) { s.box(2.4, 2.0, 2.6, '#6f6a86', { at: [q * 3.3, 10.4, 0], r: 0.5, top: '#a29cb8' }).ring(1.0, 0.18, '#d1a04c', { at: [q * 2.6, 10.6, -1.3] }); for (let i = 0; i < 3; i++) s.rock(0.5, '#7fa86a', { at: [q * (2.6 + i * 0.6), 11.5, 0.3 - i * 0.4] }) } }))
  B.define('col.head', shape((s) => { s.box(1.9, 2.1, 1.9, '#8a84a2', { r: 0.4, top: '#b5afca' }).box(1.5, 0.28, 0.1, '#ffcf5a', { at: [0, 0.2, -0.96], glow: 2.6 }).box(2.2, 0.5, 2.1, '#d1a04c', { at: [0, 0.95, 0] }); for (const q of [-1, 1]) s.cone(0.4, 1.8, '#d1a04c', { at: [q * 0.95, 1.7, 0], rot: [0, 0, -q * 0.35], n: 6 }) }))
  B.define('col.limb', shape((s) => s.box(1.25, 1, 1.25, '#6f6a86', { at: [0, 0.5, 0], r: 0.1, taper: 0.85 })))
  B.define('col.hand', shape((s) => s.box(2.1, 1.7, 2.1, '#8a84a2', { r: 0.4, top: '#b5afca' }).box(2.2, 0.35, 2.2, '#d1a04c', { at: [0, 0.6, 0] })))
  B.define('core.on', shape((s) => s.ball(0.95, '#ff8a3a', { glow: 2.4, d: 2 })), 'glow')
  B.define('core.off', shape((s) => s.ball(0.8, '#3a3550', { d: 1 })))
  B.define('ice', shape((s) => { s.rock(1, '#a8e8ff', { scale: [0.95, 1.05, 0.95] }); for (let i = 0; i < 5; i++) s.cone(0.3, 1.1, '#d6f6ff', { at: [Math.cos(i * 1.26) * 0.6, -0.1, Math.sin(i * 1.26) * 0.6], rot: [Math.sin(i * 1.26) * 0.45, 0, -Math.cos(i * 1.26) * 0.45], n: 4 }) }), 'glass')
  B.define('netting', shape((s) => { for (let i = 0; i < 4; i++) s.ring(0.75, 0.03, '#e8dcb8', { at: [0, 0.4, 0], rot: [0, i * 0.785, 0], k: 4, n: 14 }); for (const y of [0.1, 0.6, 1]) s.ring(0.75 * Math.sqrt(1 - ((y - 0.4) / 0.8) ** 2), 0.03, '#e8dcb8', { at: [0, y, 0], rot: [1.57, 0, 0], k: 4, n: 16 }) }))
}

export function drawEnemy(B, e, time) {
  const t = tintOf(e), boss = BOSSES[e.type]
  if (boss) { boss(B, e, time, t); return }
  const spin = e.air && !e.def.fly ? e.airT * 5 : 0, atk = e.act ? sat(e.act.t / e.act.wind) : 0, hit = e.act?.hit ? 1 - sat((e.act.t - e.act.wind) / 0.25) : 0
  const pop = e.spawnT > 0 ? 1 - e.spawnT * 0.8 : 1, froz = e.st.frozen > 0
  let root = e.climb ? climbM(e) : J(null, e.pos[0], e.pos[1], e.pos[2], 0, e.yaw, 0, pop)
  if (spin) root = J(J(root, 0, e.h * 0.5, 0, -spin, 0, spin * 0.4), 0, -e.h * 0.5, 0)
  const T = froz ? 0 : time
  DRAW[e.type](B, e, root, t, { atk, hit, T, ph: e.stride / (e.def.big ? 2.6 : 1.7) * TAU, k: e.air ? 0 : sat(Math.hypot(e.vel[0], e.vel[2]) / 1.5), air: e.air ? 1 : 0 })
  if (froz) B.put('ice', J(null, e.pos[0], e.pos[1] + e.h * 0.45, e.pos[2], 0, e.id, 0, e.r * 1.7, e.h * 0.62, e.r * 1.7), [1, 1, 1])
  if (e.ward > 0) B.put('ward', J(null, e.pos[0], e.pos[1] + e.h * 0.5, e.pos[2], time, time * 0.7, 0, e.h * 0.72), [0.3, 0.3, 0.35])
  if (e.st.root > 0 && !froz && e.st.root < 50) B.put('netting', J(null, e.pos[0], e.pos[1], e.pos[2], 0, e.id, 0, e.r * 1.7, e.h, e.r * 1.7))
}
function climbM(e) { const n = e.climb.n, d = e.climb.d ?? [0, 0, 1]; let f = d; const k = f[0] * n[0] + f[1] * n[1] + f[2] * n[2]; f = [f[0] - n[0] * k, f[1] - n[1] * k, f[2] - n[2] * k]; const l = Math.hypot(...f) || 1; f = f.map((v) => v / l); if (!isFinite(f[0]) || Math.hypot(...f) < 0.5) f = Math.abs(n[1]) > 0.5 ? [0, 0, 1] : [0, 1, 0]; const r = [f[1] * n[2] - f[2] * n[1], f[2] * n[0] - f[0] * n[2], f[0] * n[1] - f[1] * n[0]]; return basis(e.pos, r, n, f) }

const DRAW = {
  grunt(B, e, m, t, a) {
    const bob = Math.abs(Math.sin(a.ph)) * 0.05 * a.k, b = J(m, 0, 0.62 + bob, 0, -0.12 * a.k - a.hit * 0.35 + a.atk * 0.12, Math.sin(a.ph) * 0.12 * a.k, Math.sin(a.ph) * 0.07 * a.k)
    legs(B, m, { leg: 'e.leg', foot: 'e.foot', tint: t, hip: 0.55, w: 0.2, len: 0.3, phase: a.ph, k: a.k, reach: 0.32, lift: 0.2, air: a.air, fw: 1.15 })
    B.put('grunt.body', b, t); B.put('grunt.head', J(b, 0, 0.75, -0.05, 0.1, Math.sin(a.T * 1.7 + e.id) * 0.15), t)
    const up = a.hit ? mix(0.1, 0.4, 1 - a.hit) : mix(0.1, 1.05, ease(a.atk)), R = [0.45, up, a.hit ? -0.55 : -0.2 + Math.sin(a.ph) * 0.2 * a.k]
    arm(B, b, 'e.arm', 'e.hand', [0.4, 0.38, 0], R, 0.32, t, 1, 1.1); arm(B, b, 'e.arm', 'e.hand', [-0.4, 0.38, 0], [-0.5, 0.02, -0.15 - Math.sin(a.ph) * 0.25 * a.k], 0.32, t, -1, 1.1)
    B.put('club', J(b, ...R, a.hit ? -1.7 : mix(-0.5, 0.7, a.atk)), t)
  },
  runner(B, e, m, t, a) {
    const b = J(m, 0, 0.6 + Math.sin(a.ph * 1) * 0.07 * a.k, 0, -0.25 + Math.sin(a.ph) * 0.12 * a.k)
    legs(B, m, { leg: 'e.leg', foot: 'e.foot', tint: t, hip: 0.56, w: 0.14, len: 0.34, phase: a.ph * 0.62, k: a.k, reach: 0.55, lift: 0.35, air: a.air, fw: 0.75 })
    B.put('runner.body', b, t); B.put('runner.head', J(b, 0, 0.32, -0.42, 0.25), t)
    for (const s of [-1, 1]) { const R = [s * 0.3, a.hit ? 0 : mix(0, 0.5, a.atk), -0.3 + Math.sin(a.ph * 0.62 + (s > 0 ? 0 : 3.1)) * 0.3 * a.k - a.hit * 0.25]; arm(B, b, 'e.arm', null, [s * 0.2, 0.18, -0.1], R, 0.24, t, s, 0.7); B.put('blade', J(b, ...R, -1.5 + a.atk * 0.9 - a.hit, 0, s * 0.2), t) }
  },
  shield(B, e, m, t, a) {
    const b = J(m, 0, 0.78 + Math.abs(Math.sin(a.ph)) * 0.04 * a.k, 0, -0.1 - a.hit * 0.25)
    legs(B, m, { leg: 'e.leg', foot: 'e.foot', tint: t, hip: 0.68, w: 0.23, len: 0.36, phase: a.ph, k: a.k, reach: 0.3, lift: 0.16, air: a.air, fw: 1.4 })
    B.put('shield.body', b, t); B.put('shield.head', J(b, 0, 0.82, -0.08), t)
    const S = [-0.12, 0.1 + (a.air ? 0.4 : 0), -0.62 - a.hit * 0.45 + a.atk * 0.15]; arm(B, b, 'e.arm', 'e.hand', [-0.45, 0.45, 0], [-0.3, 0.15, S[2] + 0.12], 0.34, t, -1, 1.2); arm(B, b, 'e.arm', 'e.hand', [0.45, 0.45, 0], [0.3, 0.15, S[2] + 0.12], 0.34, t, 1, 1.2)
    B.put('towershield', J(b, ...S, 0.08, 0, 0), t)
  },
  creeper(B, e, m, t, a) {
    const b = J(m, 0, 0.05 + Math.sin(a.T * 9) * 0.02 + a.atk * 0.12, 0, -a.hit * 0.3 + a.atk * 0.25); B.put('creeper.body', b, t)
    const k = e.air ? 0 : 1, ph = e.stride * 5
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const p = ph + i * 2.1 + (s > 0 ? Math.PI : 0), a0 = [s * 0.25, 0.38, -0.3 + i * 0.3], f = [s * (0.85 + (i === 1 ? 0.12 : 0)), e.air ? 0.5 : Math.max(0, Math.sin(p)) * 0.22, -0.62 + i * 0.62 - Math.cos(p) * 0.2 * k], kn = [s * 0.68, 0.75, (a0[2] + f[2]) / 2]; B.put('creeper.leg', limbM(m, a0, kn), t); B.put('creeper.leg', limbM(m, kn, f), t) }
  },
  sapper(B, e, m, t, a) {
    const plant = e.sapT > 0, b = J(m, 0, plant ? 0.42 : 0.55 + Math.abs(Math.sin(a.ph)) * 0.06 * a.k, 0, plant ? -0.6 : -0.28)
    legs(B, m, { leg: 'e.leg', foot: 'e.foot', tint: t, hip: plant ? 0.36 : 0.5, w: 0.16, len: 0.28, phase: a.ph, k: a.k, reach: 0.36, lift: 0.22, air: a.air, fw: 0.9 })
    B.put('sapper.body', b, t); B.put('sapper.head', J(b, 0, 0.55, -0.15, 0.3), t)
    const w = plant ? Math.sin(a.T * 22) * 0.1 : 0
    arm(B, b, 'e.arm', 'e.hand', [0.28, 0.3, 0], [0.22, 0.05 + w, -0.45], 0.26, t, 1, 0.85); arm(B, b, 'e.arm', 'e.hand', [-0.28, 0.3, 0], [-0.22, 0.05 - w, -0.45], 0.26, t, -1, 0.85)
    B.put('fuse', J(b, 0, 0.9, 0.42, 0, 0, 0, plant ? 1.4 + Math.sin(a.T * 30) * 0.7 : 0.8 + Math.sin(a.T * 7) * 0.4))
  },
  flyer(B, e, m, t, a) { const f = e.st.frozen > 0 || e.air ? 0.7 : Math.sin(a.T * 9 + e.id), b = J(m, 0, 0.45 - f * 0.06, 0, -0.1); B.put('flyer.body', b, t); for (const s of [-1, 1]) B.put('flyer.wing', J(b, s * 0.15, 0.08, -0.05, 0, 0, s * f * 0.6, s, 1, 1), t) },
  hexer(B, e, m, t, a) {
    const b = J(m, 0, 0.25 + Math.sin(a.T * 2 + e.id) * 0.1, 0, -0.08); B.put('hexer.body', b, t); B.put('hexer.head', J(b, 0, 1.52, -0.08, 0.1, Math.sin(a.T) * 0.2), t)
    const c = e.hexT < 1 ? 1 - e.hexT : 0
    for (const s of [-1, 1]) arm(B, b, 'e.arm', 'e.hand', [s * 0.35, 1.15, 0], [s * mix(0.5, 0.6, c), mix(0.85, 1.7, c), -0.4 + c * 0.2], 0.32, t, s, 0.65)
    B.put('hexer.rune', J(b, 0, 1.6, 0.5, 0, 0, a.T * 1.2, 1.2 + c * 0.6), [1 + c, 1 + c, 1 + c])
  },
  ogre(B, e, m, t, a) {
    const b = J(m, 0, 1.0 + Math.abs(Math.sin(a.ph)) * 0.08 * a.k, 0, -0.08 - a.hit * 0.35 + a.atk * 0.18, Math.sin(a.ph) * 0.1 * a.k, Math.sin(a.ph) * 0.06 * a.k)
    legs(B, m, { leg: 'ogre.leg', foot: 'ogre.foot', tint: t, hip: 0.95, w: 0.46, len: 0.52, phase: a.ph, k: a.k, reach: 0.5, lift: 0.28, air: a.air })
    B.put('ogre.body', b, t); B.put('ogre.head', J(b, 0, 1.75, -0.32, 0.12, Math.sin(a.T * 0.8 + e.id) * 0.2), t)
    const R = a.hit ? [0.5, 0.2, -1.25] : [mix(1.15, 0.6, a.atk), mix(0.25, 2.3, ease(a.atk)), mix(-0.4, 0.1, a.atk)]
    arm(B, b, 'ogre.arm', 'ogre.hand', [0.92, 1.05, 0], R, 0.72, t, 1); arm(B, b, 'ogre.arm', 'ogre.hand', [-0.92, 1.05, 0], [-1.2, 0.15, -0.35 - Math.sin(a.ph) * 0.4 * a.k], 0.72, t, -1)
    B.put('maul', J(b, ...R, a.hit ? -1.9 : mix(-0.35, 0.9, a.atk), 0, -0.15), t)
  },
}
const limbM = (m, a, b) => { const p = posOf(m, ...a), q = posOf(m, ...b); return along(p, [q[0] - p[0], q[1] - p[1], q[2] - p[2]], 1, Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])) }
const limbW = (p, q, w) => along(p, [q[0] - p[0], q[1] - p[1], q[2] - p[2]], w, Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]))

const BOSSES = {
  battery(B, e, time, t) {
    const ph = (e.dist = (e.dist ?? 0) + Math.hypot(e.vel[0], e.vel[2]) / 60) / 3 * TAU, k = sat(Math.hypot(e.vel[0], e.vel[2])), stun = e.st.stun > 0
    const m = J(null, e.pos[0], e.pos[1], e.pos[2], 0, e.yaw), a = e.act ? sat(e.act.t / 1.1) : 0, hit = e.act?.hit ? 1 - sat((e.act.t - 1.1) / 0.6) : 0
    legs(B, m, { leg: 'ogre.leg', foot: 'ogre.foot', tint: t, hip: 1.5, w: 0.75, len: 0.85, phase: ph, k, reach: 0.65, lift: 0.4, fw: 1.7 })
    const b = J(m, 0, 1.45 + Math.abs(Math.sin(ph)) * 0.12 * k, 0, stun ? -0.4 + Math.sin(time * 3) * 0.05 : -0.08 + a * 0.16 * (hit ? 0 : 1) - hit * 0.3, Math.sin(ph) * 0.07 * k, Math.sin(ph) * 0.05 * k)
    B.put('bat.body', b, t); B.put('bat.head', J(b, 0, 2.55, -0.6, stun ? 0.5 : 0.1, Math.sin(time * 0.7) * 0.2), t)
    const rz = -1.2 + (hit ? -2.2 * hit : a * 1.5)
    B.put('ram', J(b, 0, 0.55, rz, 0.04), t)
    for (const s of [-1, 1]) arm(B, b, 'ogre.arm', 'ogre.hand', [s * 1.45, 1.7, 0], [s * 0.55, 0.6, rz + (s > 0 ? 0.5 : -0.4)], 1.1, t, s, 1.5)
    for (const w of e.weak) if (!w.dead) B.put('keg', J(m, ...w.off, 0, 0, w.id === 2 ? 0 : 0, 1 + Math.sin(time * 5 + w.id) * 0.03), [1.1, 1.1, 1.1])
  },
  crab(B, e, time, t) {
    const F = e.frame, m = basis(e.pos, F.r, F.u, F.f), stun = e.st.stun > 0, b = J(m, 0, stun ? -0.25 : 0.25 + Math.sin(time * 2) * 0.06, 0, e.act ? Math.sin(e.act.t * 5) * 0.15 : 0)
    B.put('crab.shell', b, t)
    const ph = e.stride * 2.2
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const p = ph + i * 1.6 + (s > 0 ? Math.PI : 0), a0 = posOf(b, s * 1.6, 0.7, -0.9 + i * 0.75), f = posOf(m, s * 3.3, Math.max(0, Math.sin(p)) * 0.5, -1.7 + i * 1.25 - Math.cos(p) * 0.4), kn = posOf(m, s * 2.8, 1.9, -1.3 + i * 1.0); B.put('crab.leg', limbW(a0, kn, 1), t); B.put('crab.leg', limbW(kn, f, 0.85), t) }
    for (const s of [-1, 1]) { const up = e.act ? Math.sin(sat(e.act.t / 1.2) * Math.PI) : 0, c = J(b, s * 1.9, 0.9 + up * 1.5, -2.2 - up * 0.5, up * 0.7, s * 0.3, 0, s, 1, 1); B.put('crab.claw', c, t); B.put('crab.leg', limbW(posOf(b, s * 1.5, 0.8, -1.0), posOf(b, s * 1.9, 0.9 + up * 1.5, -1.8), 1.2), t) }
    for (const w of e.weak) B.put('crab.vent', J(m, ...w.off, 0, 0, 0, w.open ? 1.35 : 1), w.dead ? [0.25, 0.2, 0.2] : w.open ? [1.3 + Math.sin(time * 12) * 0.4, 1.6, 1.7] : [0.35, 0.4, 0.45])
  },
  colossus(B, e, time, t) {
    const m = J(null, e.pos[0], e.pos[1], e.pos[2], 0, e.yaw), stun = e.st.stun > 0, sh = e.shake > 5 ? Math.sin(time * 40) * 0.06 : 0, b = J(m, 0, Math.sin(time * 1.1) * 0.12, 0, stun ? -0.12 : 0, 0, sh)
    B.put('col.body', b, t); B.put('col.head', J(b, 0, 12.1, -0.4, stun ? 0.35 : 0.1, Math.sin(time * 0.5) * 0.25), t)
    for (const s of [-1, 1]) {
      const act = e.act && !stun ? sat(e.act.t / 1.5) : 0, me = e.act && (e.act.hand ? 1 : -1) === s, up = me ? (e.act.t < 1.35 ? ease(act) : 0) : 0, down = me && e.act.t >= 1.35 && e.act.t < 2.3 ? 1 : 0
      const sdr = posOf(b, s * 3.6, 10.3, 0), hand = posOf(m, s * (4.6 - down * 2.2), 5.6 + up * 8 + Math.sin(time * 1.1 + s) * 0.2 - down * 0.2, -4.2 + up * 1.5 - down * 5.5), kn = [(sdr[0] + hand[0]) / 2 + (hand[0] - sdr[0]) * 0.05, (sdr[1] + hand[1]) / 2 + 0.3, (sdr[2] + hand[2]) / 2 + s * 1.4]
      B.put('col.limb', limbW(sdr, kn, 1), t); B.put('col.limb', limbW(kn, hand, 0.9), t); B.put('col.hand', J(null, ...hand, 0, e.yaw, 0), t)
      B.put('col.limb', limbW(posOf(m, s * 1.1, 5, 0), posOf(m, s * 1.6, -6, 0.5), 1.15), t)
    }
    for (const w of e.weak) if (w.dead) B.put('core.off', J(m, ...w.off)); else { const on = w.open !== false; if (on) B.put('core.on', J(m, ...w.off, 0, time, 0, 1 + Math.sin(time * 6) * 0.07)); else B.put('core.off', J(m, ...w.off, 0, 0, 0, 1.1), [1.3, 1.1, 1.4]) }
  },
}
