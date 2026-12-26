import * as THREE from 'three'
import { J, basis } from './batch.js'
import { shape } from './geo.js'
import { sat } from './rig.js'
import { TOWERS } from '../content/towers.js'

const W = '#8d5f3c', WD = '#5f3f2a', ST = '#8a8ca3', SD = '#5b5d78', GD = '#e6b450', IR = '#4b5068'
// Towers are modelled with +y pointing away from whatever they are mounted on.
export function defineTowers(B) {
  const d = (k, f, kind, o) => B.define(k, shape(f), kind, o)
  const base = (s, r = 0.55, c = ST) => s.cyl(r * 1.1, r, 0.22, SD, { at: [0, 0.11, 0], n: 10 }).cyl(r * 0.85, r * 0.7, 0.18, c, { at: [0, 0.3, 0], n: 10 })
  d('barricade', (s) => { for (let i = 0; i < 6; i++) { const x = -1.35 + i * 0.54, h = 1.45 + ((i * 7) % 3) * 0.13; s.cyl(0.24, 0.22, h, i % 2 ? W : '#9d6b44', { at: [x, h / 2, 0], n: 7 }).cone(0.23, 0.35, '#c49160', { at: [x, h + 0.17, 0], n: 7 }) } for (const y of [0.45, 1.1]) s.box(3.15, 0.2, 0.16, WD, { at: [0, y, -0.25] }).box(3.15, 0.2, 0.16, WD, { at: [0, y, 0.25] }); for (const x of [-1, 0, 1]) s.cone(0.09, 0.5, ST, { at: [x, 0.8, -0.5], rot: [-1.35, 0, 0], n: 5 }) })
  d('mirror', (s) => s.box(2.9, 1.25, 0.07, '#cfe8ff', { at: [0, 0.95, -0.36], r: 0.03, top: '#ffffff' }).box(2.9, 1.25, 0.07, '#cfe8ff', { at: [0, 0.95, 0.36], r: 0.03, top: '#ffffff' }))
  d('prism.base', (s) => { base(s, 0.5); s.cyl(0.13, 0.1, 0.7, GD, { at: [0, 0.6, 0], n: 7 }); for (let i = 0; i < 3; i++) s.box(0.09, 0.62, 0.14, GD, { at: [Math.cos(i * 2.09) * 0.42, 1.12, Math.sin(i * 2.09) * 0.42], rot: [Math.sin(i * 2.09) * 0.5, 0, -Math.cos(i * 2.09) * 0.5] }) })
  d('prism.gem', (s) => s.add(octa(0.52), '#ffffff', { scale: [0.85, 1.35, 0.85], glow: 1.15 }))
  d('lens', (s) => s.ring(1.12, 0.03, '#ffffff', { glow: 1.5, n: 34 }), 'add')
  d('totem', (s) => { base(s, 0.6, WD); s.cyl(0.42, 0.36, 0.62, W, { at: [0, 0.68, 0], n: 8 }).cyl(0.45, 0.42, 0.6, '#b0703e', { at: [0, 1.28, 0], n: 8 }).cyl(0.4, 0.5, 0.5, W, { at: [0, 1.82, 0], n: 8 }).cone(0.3, 0.42, GD, { at: [0, 2.25, 0], n: 6 }); for (const q of [-1, 1]) s.box(0.55, 0.3, 0.1, '#d95b4a', { at: [q * 0.6, 1.4, 0], rot: [0, 0, q * 0.35] }).box(0.13, 0.13, 0.08, '#1d1726', { at: [q * 0.17, 1.38, -0.42] }).box(0.12, 0.12, 0.08, '#1d1726', { at: [q * 0.15, 0.78, -0.4] }); s.box(0.42, 0.1, 0.08, '#f4e3c0', { at: [0, 1.14, -0.43] }).box(0.36, 0.1, 0.08, '#f4e3c0', { at: [0, 0.56, -0.4] }) })
  d('totem.ring', (s) => s.ring(0.56, 0.06, '#ffd166', { rot: [1.57, 0, 0], glow: 2 }), 'glow')
  d('spire', (s) => { base(s, 0.65); s.cyl(0.42, 0.22, 5.2, ST, { at: [0, 2.9, 0], n: 8, top: '#cfd3e6' }); for (let i = 0; i < 5; i++) s.ring(0.42 - i * 0.04, 0.06, GD, { at: [0, 0.9 + i * 1.05, 0], rot: [1.57, 0, 0], n: 10 }); s.cyl(0.35, 0.8, 0.5, SD, { at: [0, 5.75, 0], n: 8 }).cyl(0.85, 0.85, 0.18, ST, { at: [0, 6.08, 0], n: 8 }).cyl(0.65, 0.65, 0.8, SD, { at: [0, 6.5, 0], n: 8, open: true }).cyl(0.6, 0.6, 0.15, W, { at: [0, 6.92, 0], n: 8 }) })
  d('spire.gem', (s) => s.add(octa(0.26), '#7fffe6', { scale: [1, 1.5, 1], glow: 2.2 }), 'glow')
  d('ballista.base', (s) => { base(s, 0.55, WD); s.cyl(0.16, 0.14, 0.65, W, { at: [0, 0.68, 0], n: 7 }) })
  d('ballista.head', (s) => { s.box(0.24, 0.2, 1.5, W, { at: [0, 0, -0.1] }).box(0.12, 0.08, 1.3, GD, { at: [0, 0.13, -0.15] }); for (const q of [-1, 1]) s.box(0.95, 0.12, 0.16, '#6fd08c', { at: [q * 0.48, 0.02, -0.6], rot: [0, -q * 0.4, 0] }).cyl(0.018, 0.018, 1.0, '#f4e3c0', { at: [q * 0.46, 0.08, -0.12], rot: [0, q * 0.82, 1.57], n: 4 }); s.cone(0.09, 0.32, '#dfe6f5', { at: [0, 0.18, -0.98], rot: [-1.57, 0, 0], n: 5 }).cyl(0.03, 0.03, 0.9, W, { at: [0, 0.18, -0.45], rot: [1.57, 0, 0], n: 5 }) })
  d('net', (s) => { s.box(1.7, 0.14, 1.7, WD, { at: [0, 0.07, 0] }); for (const x of [-1, 1]) for (const z of [-1, 1]) s.box(0.16, 0.42, 0.16, IR, { at: [x * 0.72, 0.28, z * 0.72] }) })
  d('net.bag', (s) => { s.ball(0.72, '#b7a97a', { at: [0, 0.42, 0], scale: [1, 0.45, 1], d: 1 }); for (let i = 0; i < 4; i++) s.ring(0.74, 0.035, '#efe5c2', { at: [0, 0.42, 0], rot: [0, i * 0.785, 0], scale: [1, 0.47, 1], k: 4, n: 12 }); s.ring(0.74, 0.04, '#efe5c2', { at: [0, 0.42, 0], rot: [1.57, 0, 0], n: 12 }) })
  d('cannon.base', (s) => { base(s, 0.72, WD); for (const q of [-1, 1]) s.box(0.16, 0.85, 0.75, W, { at: [q * 0.42, 0.78, 0], taper: 0.6 }) })
  d('cannon.head', (s) => s.cyl(0.4, 0.31, 1.35, IR, { at: [0, 0, -0.35], rot: [-1.57, 0, 0], n: 14 }).ball(0.41, IR, { at: [0, 0, 0.32] }).ring(0.38, 0.08, GD, { at: [0, 0, -0.98], n: 16 }).ring(0.42, 0.06, GD, { at: [0, 0, 0.12], n: 16 }).cyl(0.26, 0.26, 0.05, '#120d1c', { at: [0, 0, -1.04], rot: [1.57, 0, 0], n: 12 }).ball(0.11, GD, { at: [0, 0, 0.74], d: 1 }))
  d('thorn', (s) => { for (let i = 0; i < 15; i++) { const x = -1.5 + (i % 5) * 0.75 + ((i * 13) % 5) * 0.05, z = -0.6 + Math.floor(i / 5) * 0.6, a = ((i * 37) % 10) / 10 - 0.5; s.cone(0.13, 0.62 + (i % 3) * 0.13, '#a7c96a', { at: [x, 0.3, z], rot: [a * 0.8, 0, a], n: 5, top: '#f4e3c0' }) } for (const z of [-0.6, 0, 0.6]) s.cyl(0.09, 0.09, 3.3, '#5c7a3a', { at: [0, 0.09, z], rot: [0, z * 0.1, 1.57], n: 6 }) })
  d('oil.base', (s) => { base(s, 0.48); s.ball(0.42, '#7a5c96', { at: [0, 0.78, 0.1], top: '#a886c9' }).ring(0.43, 0.05, GD, { at: [0, 0.78, 0.1], rot: [1.57, 0, 0] }) })
  d('oil.head', (s) => s.cyl(0.13, 0.19, 0.75, GD, { at: [0, 0, -0.3], rot: [-1.57, 0, 0], n: 9 }).ring(0.2, 0.05, '#7a5c96', { at: [0, 0, -0.68] }).cyl(0.14, 0.14, 0.05, '#120d1c', { at: [0, 0, -0.69], rot: [1.57, 0, 0], n: 9 }))
  d('brazier', (s) => { base(s, 0.5, IR); s.cyl(0.12, 0.12, 0.55, IR, { at: [0, 0.6, 0], n: 7 }).cyl(0.22, 0.56, 0.42, IR, { at: [0, 1.05, 0], n: 9 }).ring(0.55, 0.06, GD, { at: [0, 1.27, 0], rot: [1.57, 0, 0], n: 14 }); for (let i = 0; i < 4; i++) s.cone(0.07, 0.35, GD, { at: [Math.cos(i * 1.57) * 0.56, 1.45, Math.sin(i * 1.57) * 0.56], n: 4 }) })
  d('coals', (s) => { for (let i = 0; i < 6; i++) s.rock(0.17, '#ff8a3a', { at: [Math.cos(i) * 0.26, 1.3, Math.sin(i) * 0.26], glow: 2.2 }) }, 'glow')
  d('frost', (s) => { base(s, 0.38); s.cyl(0.06, 0.06, 0.6, SD, { at: [0, 0.6, 0], n: 6 }).cyl(0.36, 0.4, 0.09, '#dcebfa', { at: [0, 0.85, 0], n: 6 }).cone(0.42, 0.34, '#dcebfa', { at: [0, 1.75, 0], n: 6 }); for (let i = 0; i < 6; i++) s.box(0.06, 0.75, 0.06, '#9fb7d6', { at: [Math.cos(i * 1.047) * 0.33, 1.22, Math.sin(i * 1.047) * 0.33] }) })
  d('frost.gem', (s) => { s.add(octa(0.26), '#aef0ff', { at: [0, 0, 0], scale: [1, 1.4, 1], glow: 2 }) }, 'glow')
  d('aura', (s) => s.ball(1, '#7fd0ff', { d: 2 }), 'add')
  d('tesla', (s) => { base(s, 0.52, IR); s.cyl(0.2, 0.13, 1.3, '#a86a3f', { at: [0, 1.0, 0], n: 8 }); for (let i = 0; i < 6; i++) s.ring(0.3 - i * 0.022, 0.05, '#e0935a', { at: [0, 0.5 + i * 0.2, 0], rot: [1.57, 0, 0], n: 12 }); s.ring(0.42, 0.11, '#cfd8ee', { at: [0, 1.78, 0], rot: [1.57, 0, 0], n: 18 }) })
  d('tesla.orb', (s) => s.ball(0.27, '#9fdcff', { glow: 2.4 }), 'glow')
  // hybrids
  d('sun.head', (s) => { s.cyl(0.3, 0.42, 1.0, GD, { at: [0, 0, -0.3], rot: [-1.57, 0, 0], n: 8 }).ring(0.75, 0.08, '#fff0b8', { n: 24 }); for (let i = 0; i < 8; i++) s.cone(0.1, 0.42, GD, { at: [Math.cos(i * 0.785) * 0.95, Math.sin(i * 0.785) * 0.95, 0], rot: [0, 0, i * 0.785 - 1.57], n: 4 }) })
  d('quake.base', (s) => { base(s, 0.92, WD); s.cyl(0.62, 0.72, 0.62, '#b0703e', { at: [0, 0.68, 0], n: 8 }); for (let i = 0; i < 4; i++) s.box(0.3, 0.45, 0.14, '#d95b4a', { at: [Math.cos(i * 1.57) * 0.72, 0.72, Math.sin(i * 1.57) * 0.72], rot: [0, -i * 1.57 + 1.57, 0] }) })
  d('quake.head', (s) => s.cyl(0.62, 0.72, 1.15, IR, { at: [0, 0.2, 0], n: 14 }).ring(0.72, 0.11, GD, { at: [0, 0.78, 0], rot: [1.57, 0, 0], n: 18 }).cyl(0.52, 0.52, 0.05, '#120d1c', { at: [0, 0.8, 0], n: 14 }))
  d('maw.base', (s) => { base(s, 0.68, IR); s.ball(0.5, '#6e2e35', { at: [0, 0.85, 0.15], top: '#b04a3a' }) })
  d('maw.head', (s) => { s.box(0.62, 0.34, 0.95, '#b04a3a', { at: [0, 0.18, -0.45], taper: 0.9, top: '#e2694a' }).box(0.54, 0.16, 0.8, '#8c3a30', { at: [0, -0.2, -0.4], rot: [0.25, 0, 0] }); for (const q of [-1, 1]) { s.cone(0.1, 0.6, GD, { at: [q * 0.28, 0.5, 0.1], rot: [0.9, 0, -q * 0.3], n: 5 }).ball(0.08, '#ffe08a', { at: [q * 0.25, 0.32, -0.6], glow: 2, d: 1 }); for (let i = 0; i < 3; i++) s.cone(0.05, 0.16, '#fff4d8', { at: [q * 0.24, 0.0, -0.45 - i * 0.18], rot: [3.14, 0, 0], n: 4 }) } })
  d('hail', (s) => { base(s, 0.7, '#dcebfa'); s.cyl(0.24, 0.16, 1.2, '#9fb7d6', { at: [0, 0.95, 0], n: 8 }); for (let i = 0; i < 7; i++) s.cone(0.14, 0.95, '#c9f1ff', { at: [Math.cos(i * 0.9) * 0.6, 1.85, Math.sin(i * 0.9) * 0.6], rot: [Math.sin(i * 0.9) * 0.35, 0, -Math.cos(i * 0.9) * 0.35], n: 5, top: '#ffffff' }); s.ring(0.6, 0.11, '#e0935a', { at: [0, 1.45, 0], rot: [1.57, 0, 0], n: 18 }) })
  d('repulsor', (s) => { s.box(3.3, 1.55, 0.6, '#a87a4a', { at: [0, 0.8, 0], r: 0.12, top: '#d3a263' }); for (const x of [-1.25, 0, 1.25]) s.cyl(0.45, 0.4, 1.95, W, { at: [x, 0.98, 0], n: 8 }).box(0.4, 0.13, 0.95, '#1d1726', { at: [x, 1.35, 0] }).box(0.45, 0.12, 0.92, '#f4e3c0', { at: [x, 1.0, 0] }).cone(0.42, 0.4, GD, { at: [x, 2.1, 0], n: 8 }); s.box(3.4, 0.2, 0.75, '#d95b4a', { at: [0, 0.35, 0] }) })
  d('repulsor.glow', (s) => s.box(3.35, 0.12, 0.8, '#ffd166', { at: [0, 0.62, 0], glow: 2 }).box(3.35, 0.12, 0.8, '#ffd166', { at: [0, 1.65, 0], glow: 2 }), 'glow')
  d('cinder', (s) => { for (let i = 0; i < 21; i++) { const x = -1.6 + (i % 7) * 0.53, z = -0.75 + Math.floor(i / 7) * 0.75, a = ((i * 37) % 10) / 10 - 0.5; s.cone(0.16, 0.85 + (i % 3) * 0.2, '#6a3a30', { at: [x, 0.4, z], rot: [a * 0.7, 0, a], n: 5, top: '#ffb454' }) } for (const z of [-0.75, 0, 0.75]) s.cyl(0.12, 0.12, 3.5, '#4a2a28', { at: [0, 0.1, z], rot: [0, 0, 1.57], n: 6 }) })
  d('stormspire', (s) => { base(s, 0.75, IR); s.cyl(0.46, 0.24, 5.6, '#5f77a8', { at: [0, 3.1, 0], n: 8, top: '#cfe0ff' }); for (let i = 0; i < 8; i++) s.ring(0.52 - i * 0.03, 0.08, '#e0935a', { at: [0, 0.8 + i * 0.68, 0], rot: [1.57, 0, 0], n: 12 }); s.cyl(0.38, 0.9, 0.5, SD, { at: [0, 6.15, 0], n: 8 }).cyl(0.95, 0.95, 0.18, ST, { at: [0, 6.5, 0], n: 8 }).ring(0.9, 0.13, '#cfd8ee', { at: [0, 6.95, 0], rot: [1.57, 0, 0], n: 20 }).cyl(0.6, 0.6, 0.15, W, { at: [0, 7.5, 0], n: 8 }).cyl(0.5, 0.5, 0.9, SD, { at: [0, 7.0, 0], n: 8 }) })
  d('glacial', (s) => { s.box(1.95, 0.16, 1.95, '#9fb7d6', { at: [0, 0.08, 0] }).ball(0.85, '#9fdcff', { at: [0, 0.5, 0], scale: [1, 0.5, 1], d: 1 }); for (let i = 0; i < 8; i++) s.cone(0.13, 0.8, '#e6faff', { at: [Math.cos(i * 0.785) * 0.72, 0.62, Math.sin(i * 0.785) * 0.72], rot: [Math.sin(i * 0.785) * 0.3, 0, -Math.cos(i * 0.785) * 0.3], n: 4 }) })
  d('aurora.base', (s) => { base(s, 0.6, '#dcebfa'); s.cyl(0.16, 0.12, 0.9, '#9fb7d6', { at: [0, 0.75, 0], n: 7 }); for (let i = 0; i < 5; i++) s.cone(0.09, 0.7, '#c9f1ff', { at: [Math.cos(i * 1.257) * 0.62, 1.25, Math.sin(i * 1.257) * 0.62], rot: [Math.sin(i * 1.257) * 0.5, 0, -Math.cos(i * 1.257) * 0.5], n: 4 }) })
  d('tar.head', (s) => s.cyl(0.58, 0.66, 1.1, '#5d4a72', { at: [0, 0.15, 0], n: 12 }).ring(0.66, 0.1, GD, { at: [0, 0.7, 0], rot: [1.57, 0, 0], n: 16 }).cyl(0.52, 0.52, 0.06, '#1b1326', { at: [0, 0.7, 0], n: 12 }).ball(0.16, '#8c6fb0', { at: [0.45, 0.45, -0.4], d: 1 }).ball(0.12, '#8c6fb0', { at: [-0.5, 0.2, -0.35], d: 1 }))
  // projectiles and props
  d('arrow', (s) => s.cyl(0.02, 0.02, 0.8, '#fff0c4', { at: [0, 0.1, 0], n: 5 }).cone(0.055, 0.2, '#ffffff', { at: [0, 0.58, 0], n: 5, glow: 1.6 }).box(0.14, 0.2, 0.02, '#9fffc0', { at: [0, -0.24, 0] }).box(0.02, 0.2, 0.14, '#9fffc0', { at: [0, -0.24, 0] }), 'glow')
  d('bolt', (s) => s.cyl(0.04, 0.04, 1.3, '#c9ffd8', { n: 5 }).cone(0.1, 0.35, '#ffffff', { at: [0, 0.8, 0], n: 5, glow: 1.5 }), 'glow')
  d('orbshot', (s) => s.ball(1, '#ffffff', { glow: 1.8 }), 'glow')
  d('ball', (s) => s.ball(0.27, '#2d2b3d'))
  d('shardshot', (s) => s.add(octa(0.12), '#d8f8ff', { scale: [1, 2.8, 1], glow: 2 }), 'glow')
  d('scrapbit', (s) => s.add(octa(0.17), '#ffd34a', { scale: [1, 1.35, 1], glow: 1.7 }), 'glow')
  d('tarblob', (s) => s.ball(0.3, '#2a1d38', { d: 1 }))
  d('chandelier', (s) => { s.ring(1.7, 0.13, '#d9a94c', { rot: [1.57, 0, 0], n: 28 }).ring(0.95, 0.1, '#d9a94c', { at: [0, 0.6, 0], rot: [1.57, 0, 0], n: 22 }).ball(0.3, '#d9a94c', { at: [0, -0.15, 0], d: 1 }); for (let i = 0; i < 4; i++) s.box(3.4, 0.09, 0.09, '#a87a35', { rot: [0, i * 0.785, 0] }); for (let i = 0; i < 10; i++) s.cyl(0.08, 0.08, 0.34, '#fff4d8', { at: [Math.cos(i * 0.628) * 1.7, 0.27, Math.sin(i * 0.628) * 1.7], n: 6 }) })
  d('candles', (s) => { for (let i = 0; i < 10; i++) s.cone(0.09, 0.26, '#ffbf5a', { at: [Math.cos(i * 0.628) * 1.7, 0.56, Math.sin(i * 0.628) * 1.7], n: 6, glow: 2.6 }) }, 'glow')
  d('chainbit', (s) => s.cyl(0.05, 0.05, 1, '#8b8398', { at: [0, 0.5, 0], n: 5 }))
  d('bell', (s) => s.cyl(1.25, 0.6, 1.5, '#6f9c86', { at: [0, 0, 0], n: 16, top: '#a5cdb0' }).ring(1.25, 0.15, '#4c7565', { at: [0, -0.72, 0], rot: [1.57, 0, 0], n: 22 }).ball(0.6, '#6f9c86', { at: [0, 0.75, 0], scale: [1, 0.6, 1], d: 1 }).ball(0.3, '#d9b45c', { at: [0, -0.85, 0], d: 1 }))
  d('weight', (s) => s.box(2.3, 1.9, 2.3, '#8a6a4a', { r: 0.2, top: '#c29a63' }).box(2.45, 0.3, 2.45, GD, { at: [0, 0.6, 0] }).box(2.45, 0.3, 2.45, GD, { at: [0, -0.6, 0] }).cyl(0.35, 0.25, 0.5, IR, { at: [0, 1.15, 0], n: 8 }))
  d('bob', (s) => s.cyl(1.35, 1.35, 0.5, GD, { rot: [1.57, 0, 0], n: 26 }).cyl(1.0, 1.0, 0.6, '#a87538', { rot: [1.57, 0, 0], n: 26 }).cone(0.6, 0.9, IR, { at: [0, -1.55, 0], rot: [3.14, 0, 0], n: 6 }))
  d('lever', (s) => s.box(0.5, 0.35, 0.5, IR, { at: [0, 0.17, 0] }).cyl(0.06, 0.06, 1.0, W, { at: [0, 0.75, 0], n: 6 }))
  d('lever.top', (s) => s.ball(0.2, '#ff7a4a', { glow: 1.8 }), 'glow')
  d('valve', (s) => { s.ring(0.75, 0.12, '#e05a48', { n: 22 }); for (let i = 0; i < 3; i++) s.box(1.4, 0.12, 0.12, '#e05a48', { rot: [0, 0, i * 1.047] }); s.cyl(0.18, 0.18, 0.6, IR, { rot: [1.57, 0, 0], n: 8 }) })
  d('pad', (s) => s.cyl(1.15, 1.0, 0.16, SD, { at: [0, 0.05, 0], n: 18 }).ring(1.0, 0.09, GD, { at: [0, 0.12, 0], rot: [1.57, 0, 0], n: 26 }))
  d('pad.glow', (s) => { for (let i = 0; i < 3; i++) s.cone(0.26, 0.5, '#7fffe6', { at: [0, 0.16, 0.45 - i * 0.42], rot: [-1.57, 0, 0], scale: [1.4, 0.8, 0.25], n: 3, glow: 1.9 }) }, 'glow')
  d('anchor', (s) => s.ring(0.42, 0.07, '#7fffe6', { n: 20, glow: 1.8 }).add(octa(0.16), '#ffffff', { glow: 2 }), 'glow')
  d('core.base', (s) => { s.cyl(1.9, 1.6, 0.35, ST, { at: [0, 0.17, 0], n: 8, top: '#d9d2e6' }).cyl(1.4, 1.1, 0.3, SD, { at: [0, 0.5, 0], n: 8 }); for (let i = 0; i < 4; i++) s.box(0.3, 1.9, 0.35, GD, { at: [Math.cos(i * 1.57 + 0.785) * 1.25, 1.3, Math.sin(i * 1.57 + 0.785) * 1.25], rot: [Math.sin(i * 1.57 + 0.785) * -0.35, 0, Math.cos(i * 1.57 + 0.785) * 0.35], taper: 0.5 }) })
  d('core.gem', (s) => s.add(octa(0.85), '#8affe9', { scale: [0.85, 1.6, 0.85], glow: 1.5 }))
  d('core.ring', (s) => s.ring(1.35, 0.045, '#d6fff6', { n: 40, glow: 1.6 }), 'glow')
  d('lure', (s) => s.cyl(0.06, 0.06, 1.5, W, { at: [0, 0.75, 0], n: 6 }).box(0.8, 0.12, 0.12, W, { at: [0, 1.05, 0] }).ball(0.28, '#e8cf9a', { at: [0, 1.55, 0], d: 1 }).box(0.5, 0.55, 0.3, '#57a874', { at: [0, 0.95, 0] }).cone(0.36, 0.4, '#3f8a5c', { at: [0, 1.85, 0], n: 8 }))
  d('flower', (s) => { s.cyl(0.07, 0.05, 1.0, '#5c9a3a', { at: [0, 0.5, 0], n: 6 }); for (let i = 0; i < 6; i++) s.ball(0.2, '#ff7ab8', { at: [Math.cos(i * 1.047) * 0.27, 1.05, Math.sin(i * 1.047) * 0.27], scale: [1, 0.5, 1], d: 1 }); s.ball(0.17, '#ffe08a', { at: [0, 1.1, 0], glow: 1.7, d: 1 }) })
  d('mine', (s) => s.ball(0.24, '#6a3a30', { at: [0, 0.15, 0], d: 1 }).ball(0.12, '#ff5a3a', { at: [0, 0.34, 0], glow: 2.4, d: 1 }))
  d('well', (s) => s.ball(0.6, '#07030f', { d: 2 }), 'toon', { outline: false, shadow: false })
  d('sapcharge', (s) => s.ball(0.24, '#b03a30', { d: 1 }).ring(0.25, 0.05, '#ffe08a', { rot: [1.57, 0, 0], glow: 1.8 }))
}
const octa = (r) => new THREE.OctahedronGeometry(r, 0)

// Frame of a mounted tower: y = surface normal, turned by yaw for floor pieces.
function mount(t) {
  const n = t.n
  if (n[1] > 0.7) return J(null, t.pos[0], t.pos[1], t.pos[2], 0, t.yaw)
  if (n[1] < -0.7) return J(null, t.pos[0], t.pos[1], t.pos[2], Math.PI, t.yaw)
  const f = [0, -1, 0]; return basis(t.pos, [f[1] * n[2] - f[2] * n[1], f[2] * n[0] - f[0] * n[2], f[0] * n[1] - f[1] * n[0]], n, f)
}
// Aiming head: position along the normal, -z pointing at the target (world space).
function head(t, y, rest = null) { const p = [t.pos[0] + t.n[0] * y, t.pos[1] + t.n[1] * y, t.pos[2] + t.n[2] * y], a = t.aim ?? rest ?? (Math.abs(t.n[1]) > 0.7 ? [-Math.sin(t.yaw), 0, -Math.cos(t.yaw)] : t.n); t.view ??= [...a]; for (let i = 0; i < 3; i++) t.view[i] += (a[i] - t.view[i]) * 0.18; const l = Math.hypot(...t.view) || 1; return J(null, ...p, Math.asin(Math.max(-1, Math.min(1, t.view[1] / l))), Math.atan2(-t.view[0], -t.view[2])) }

export function drawTower(B, t, time, items, o = {}) {
  const off = t.disabled > 0, b = t.building > 0 ? sat(1 - t.building / 3) : 1
  const tint = o.tint ?? (t.hitT > 0 ? [2.4, 2.2, 2] : off ? [0.38, 0.36, 0.48] : t.over > 0 ? [1.25 + Math.sin(time * 14) * 0.2, 1.2, 1] : [1, 1, 1])
  let m = mount(t)
  if (b < 1) m = J(m, 0, 0, 0, 0, 0, 0, 1, 0.15 + b * 0.85, 1)
  if (t.kick > 0 || off) m = J(m, 0, 0, 0, off ? 0.08 : 0, 0, off ? 0.1 : 0, 1 + t.kick * 0.07, 1 - t.kick * 0.09, 1 + t.kick * 0.07)
  if (t.carried != null) m = J(m, 0, 0, 0, 0, 0, 0, 0.42)
  const lit = off || b < 1 ? 0.15 : 1, G = (k = 1) => [lit * k * tint[0], lit * k * tint[1], lit * k * tint[2]], spin = time * (off ? 0 : 1)
  const A = (y) => (t.carried != null ? J(head(t, y * 0.42), 0, 0, 0, 0, 0, 0, 0.42) : head(t, y))
  switch (t.type) {
    case 'barricade': B.put('barricade', m, tint); if (items?.('mirrorwall')) B.put('mirror', m, [1.2, 1.25, 1.35]); break
    case 'prism': case 'auroralens': case 'sunlance': {
      const s = t.type === 'sunlance', a = t.type === 'auroralens', k = 1 + (t.lit > 0 ? t.lit * 0.8 : 0)
      B.put(a ? 'aurora.base' : 'prism.base', m, tint)
      if (s) { const h = A(1.7); B.put('sun.head', J(h, 0, 0, t.kick * 0.3), tint); B.put('prism.gem', J(h, 0, 0, 0, spin, spin), [1.6 * k * lit, 1.3 * k * lit, 0.6 * lit]) } else B.put('prism.gem', J(m, 0, 1.7 + Math.sin(time * 2) * 0.05, 0, 0, spin * 1.2, 0, a ? 1.15 : 1), a ? [0.55 * k * lit, 1.3 * k * lit, 1.5 * k * lit] : [(0.85 + 0.5 * Math.sin(time)) * k * lit, 0.75 * k * lit, (1.2 + 0.3 * Math.cos(time)) * k * lit])
      if (t.carried == null) B.put('lens', J(m, 0, 1.7, 0, time * 0.4, time * 0.6, 0), [0.22 * k * lit, 0.25 * k * lit, 0.32 * k * lit])
      break
    }
    case 'totem': B.put('totem', m, tint); for (let i = 0; i < 3; i++) if (t.charge > i / 3) B.put('totem.ring', J(m, 0, 0.45 + i * 0.75 + Math.sin(time * 5 + i) * 0.04, 0, 0, 0, 0, 1 + t.charge * 0.15), G(0.5 + t.charge * 1.3)); break
    case 'spire': B.put('spire', m, tint); B.put('spire.gem', J(m, 0, 7.35, 0, 0, spin * 2, 0), G()); break
    case 'stormspire': B.put('stormspire', m, tint); B.put('tesla.orb', J(m, 0, 7.95, 0, 0, spin, 0, 0.9 + Math.sin(time * 19) * 0.12 + t.emp * 0.6), G()); break
    case 'ballista': B.put('ballista.base', m, tint); B.put('ballista.head', J(A(1.2), 0, 0, t.kick * 0.28), tint); break
    case 'net': B.put('net', m, tint); if (!(t.cd > 1)) B.put('net.bag', J(m, 0, Math.sin(time * 2) * 0.02, 0), tint); break
    case 'glacialsnare': B.put('net', m, tint); if (!(t.cd > 1)) B.put('glacial', m, G(1)); break
    case 'cannon': B.put('cannon.base', m, tint); B.put('cannon.head', J(A(1.2), 0, 0, t.kick * 0.4), tint); break
    case 'thorn': B.put('thorn', m, tint); break
    case 'cinderhedge': B.put('cinder', m, [tint[0] * (1.1 + Math.sin(time * 6) * 0.15), tint[1], tint[2]]); break
    case 'oil': B.put('oil.base', m, tint); B.put('oil.head', A(0.95), t.flame > 0 ? [2, 1, 0.6] : tint); break
    case 'dragonmaw': B.put('maw.base', m, tint); B.put('maw.head', J(A(1.35), 0, 0, 0, t.stream > 0 ? 0.12 + Math.sin(time * 30) * 0.03 : 0), tint); break
    case 'brazier': B.put('brazier', m, tint); B.put('coals', m, items?.('coldfire') ? [0.3 * lit, 0.9 * lit, 1.7 * lit] : G()); break
    case 'frost': B.put('frost', m, tint); B.put('frost.gem', J(m, 0, 1.25, 0, 0, spin, 0, 1 + Math.sin(time * 3) * 0.08), G()); if (lit === 1 && !o.ghost) B.put('aura', J(null, t.pos[0] + t.n[0] * 1.3, t.pos[1] + t.n[1] * 1.3, t.pos[2] + t.n[2] * 1.3, 0, 0, 0, 5.9 + Math.sin(time * 1.5) * 0.12), [0.028, 0.034, 0.04]); break
    case 'tesla': B.put('tesla', m, tint); B.put('tesla.orb', J(m, 0, 1.95, 0, 0, 0, 0, 0.9 + Math.sin(time * 21 + t.id) * 0.13 + t.emp * 0.8 + t.kick * 0.3), G(1 + t.emp)); break
    case 'hailstorm': B.put('hail', m, tint); B.put('tesla.orb', J(m, 0, 2.05, 0, 0, spin, 0, 1.25 + Math.sin(time * 9) * 0.1 + t.emp * 0.6), G(1.1)); break
    case 'quake': B.put('quake.base', m, tint); B.put('quake.head', J(m, 0, 1.1 - t.kick * 0.3, 0, -0.32, t.view ? Math.atan2(-(t.aim ?? [0, 0, -1])[0], -(t.aim ?? [0, 0, -1])[2]) - t.yaw : 0), tint); t.view ??= [0, 0, 0]; break
    case 'tarmortar': B.put('cannon.base', J(m, 0, 0, 0, 0, 0, 0, 1.12), tint); B.put('tar.head', J(m, 0, 1.0 - t.kick * 0.25, 0, -0.35, Math.atan2(-(t.aim ?? [0, 0, -1])[0], -(t.aim ?? [0, 0, -1])[2]) - t.yaw), tint); break
    case 'repulsor': B.put('repulsor', m, tint); B.put('repulsor.glow', m, G(0.15 + t.charge * 1.5)); if (items?.('mirrorwall')) B.put('mirror', J(m, 0, 0, 0, 0, 0, 0, 1.1), [1.2, 1.25, 1.35]); break
  }
}
export const muzzleOf = (t) => t.pos.map((v, i) => v + t.n[i] * TOWERS[t.type].mz)
