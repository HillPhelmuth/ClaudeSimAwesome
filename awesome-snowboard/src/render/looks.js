// Fictional brands, outfits and board graphics, all drawn in code.
import * as THREE from 'three'
import { rng } from '../sim/noise.js'

const c = (h) => new THREE.Color(h)
// jacket, second jacket colour, bibs, boots, gloves, helmet, strap/pads, buff, skin, frame, lens
export const OUTFITS = [
  { name: 'Signal', pal: ['#c8371f', '#1c2430', '#20242b', '#1a1a1c', '#24211f', '#f0efe9', '#16181c', '#262b33', '#b98466', '#101113'], lens: '#ff8a3c', cut: 1, body: 'a' },
  { name: 'Lichen', pal: ['#8d9a4d', '#3a4430', '#b9a98a', '#3a332b', '#6b4a2e', '#2b2f2a', '#1b1c1a', '#d9c9a1', '#8a5a3f', '#1a1a17'], lens: '#5fd1a5', cut: 2, body: 'b' },
  { name: 'Glacier', pal: ['#2f7fa8', '#d8e6ea', '#17293a', '#22262a', '#1b1e22', '#1c2a38', '#d8e6ea', '#e88a4a', '#e0b090', '#0f1418'], lens: '#6aa8ff', cut: 3, body: 'a' },
  { name: 'Mustard', pal: ['#d59a1c', '#5b3420', '#3c3a37', '#201d1b', '#8a5a2c', '#d8d2c4', '#2a2623', '#7a2f22', '#7a4b34', '#1a1715'], lens: '#ffcf5a', cut: 1, body: 'b' },
  { name: 'Mono', pal: ['#e9e7e1', '#c9c7c2', '#15161a', '#0f1012', '#121214', '#0e0f11', '#2a2c30', '#8b1f2a', '#c99574', '#0a0a0b'], lens: '#b47cff', cut: 0, body: 'a' },
  { name: 'Heather', pal: ['#7b4a86', '#e3b04b', '#2f3345', '#25232b', '#2a2530', '#e3dfe6', '#33283a', '#3f6b73', '#a8714f', '#17141a'], lens: '#ff6fa5', cut: 2, body: 'b' },
  { name: 'Patrol', pal: ['#1d2a3b', '#d6482b', '#1b1e23', '#141518', '#1a1a1a', '#d6482b', '#15161a', '#30343b', '#d2a183', '#0d0e10'], lens: '#9fd0e8', cut: 3, body: 'a' },
  { name: 'Clay', pal: ['#a5583a', '#dcc7a8', '#4a4f45', '#2b2622', '#c0955c', '#3a3f38', '#231f1c', '#efe6d3', '#5f3a29', '#191512'], lens: '#74e0ff', cut: 0, body: 'b' },
].map((o) => ({ ...o, colors: o.pal.map(c), lensColor: c(o.lens) }))
export const BOARDS = [
  { brand: 'KESTREL', model: 'Updraft 156', a: '#10161d', b: '#e2572b', d: '#f3ead9', base: '#e2572b', style: 'peaks' },
  { brand: 'NORDHAL', model: 'Fjell 158', a: '#e9e4d8', b: '#24535c', d: '#c9a24a', base: '#24535c', style: 'topo' },
  { brand: 'OBLIQUE', model: 'Shear 154', a: '#f4f3ef', b: '#111214', d: '#4b7bec', base: '#111214', style: 'cut' },
  { brand: 'TARN', model: 'Tussock 157', a: '#6d4a2c', b: '#d8b98a', d: '#23301f', base: '#d8b98a', style: 'wood' },
  { brand: 'HALCYON', model: 'Low Sun 155', a: '#25123c', b: '#ff7a52', d: '#ffd27a', base: '#6b2c74', style: 'sun' },
  { brand: 'GRIT/08', model: 'Street 152', a: '#d8ff3e', b: '#141414', d: '#ff3d7f', base: '#141414', style: 'type' },
]
// u runs nose to tail; the canvas is 1024 x 192, top sheet above and base below
export function boardArt(b) {
  const W = 1024, H = 192, cv = document.createElement('canvas'); cv.width = W; cv.height = H * 2; const g = cv.getContext('2d'), R = rng(b.brand.length * 31 + 7); const font = (s, w = 800) => `${w} ${s}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`
  g.fillStyle = b.a; g.fillRect(0, 0, W, H)
  if (b.style === 'peaks') { for (let k = 0; k < 5; k++) { g.fillStyle = [b.b, '#b63a1c', '#7c2413', '#3a1a16', '#1d1a1f'][k]; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 32) g.lineTo(x, H * (0.25 + k * 0.15) + (R() - 0.5) * 46 + Math.sin(x * 0.012 + k) * 20); g.lineTo(W, H); g.fill() } g.fillStyle = b.d; g.beginPath(); g.arc(230, 48, 26, 0, 7); g.fill() }
  else if (b.style === 'topo') { g.strokeStyle = b.b; for (let k = 0; k < 26; k++) { g.lineWidth = k % 5 ? 1.2 : 2.6; g.beginPath(); for (let x = 0; x <= W; x += 8) g.lineTo(x, H * 0.5 + (k - 13) * 9 + Math.sin(x * 0.009 + k * 0.16) * 26 + Math.sin(x * 0.021 - k * 0.1) * 12); g.stroke() } g.fillStyle = b.d; g.fillRect(700, 0, 22, H) }
  else if (b.style === 'cut') { g.fillStyle = b.b; g.beginPath(); g.moveTo(380, 0); g.lineTo(W, 0); g.lineTo(W, H); g.lineTo(560, H); g.fill(); g.fillStyle = b.d; g.beginPath(); g.moveTo(330, 0); g.lineTo(368, 0); g.lineTo(548, H); g.lineTo(510, H); g.fill() }
  else if (b.style === 'wood') { for (let y = 0; y < H; y += 2) { g.fillStyle = `rgba(30,16,6,${0.08 + 0.18 * Math.abs(Math.sin(y * 0.23 + Math.sin(y * 0.07) * 3))})`; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= W; x += 32) g.lineTo(x, y + Math.sin(x * 0.008 + y * 0.03) * 5); g.lineTo(W, y + 2); g.lineTo(0, y + 2); g.fill() } g.fillStyle = b.d; for (let i = 0; i < 40; i++) { const x = 90 + R() * 260, h = 40 + R() * 90; g.beginPath(); g.moveTo(x, H); g.quadraticCurveTo(x + 6, H - h * 0.6, x + (R() - 0.5) * 60, H - h); g.lineWidth = 3; g.strokeStyle = b.d; g.stroke() } }
  else if (b.style === 'sun') { const l = g.createLinearGradient(0, 0, W, 0); l.addColorStop(0, b.d); l.addColorStop(0.35, b.b); l.addColorStop(0.7, '#8a2f6b'); l.addColorStop(1, b.a); g.fillStyle = l; g.fillRect(0, 0, W, H); g.fillStyle = b.d; for (let k = 0; k < 9; k++) g.fillRect(250 + k * 17, 0, 12 - k, H) }
  else { g.fillStyle = b.b; g.font = font(250, 900); g.fillText('GRIT', 40, 188); g.fillStyle = b.d; g.fillRect(620, 20, 300, 26); g.fillRect(620, 150, 180, 26) }
  g.font = font(64); g.fillStyle = b.style === 'topo' || b.style === 'cut' ? b.b : b.d; if (b.style !== 'type') { g.save(); g.translate(b.style === 'cut' ? 90 : 640, 116); g.fillText(b.brand, 0, 0); g.font = font(20, 600); g.fillText(b.model.toUpperCase(), 3, 30); g.restore() }
  g.fillStyle = b.base; g.fillRect(0, H, W, H); g.fillStyle = b.base === b.b ? b.a : b.b; if (b.style === 'type') g.fillStyle = b.a; g.font = font(170, 900); const w = g.measureText(b.brand).width; g.save(); g.translate(W / 2, H + 152); g.scale(Math.min(1.5, 800 / w), 1); g.fillText(b.brand, -w / 2, 0); g.restore()
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false; return t
}
export function logoArt(b) { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.font = '900 52px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.fillText(b.brand, 128, 50, 240); const t = new THREE.CanvasTexture(cv); t.anisotropy = 4; t.flipY = false; return t }
