// Liveries: plain data that can be saved and shared, and the code that draws them onto the sheet the paint reads.
// Positions are metres on the car. Sides: x forward from the middle, y up from the road. Top: x forward, y to the left.
// Front and rear: x to the car's left, y up. Sizes are metres, turns are degrees.
import { clamp } from '../sim/noise.js'

export const SHEET = [2048, 2560]
const K = 2048 / 5.1, K2 = 1024 / 2.3, Z0 = -2.5, Z1 = 2.6
// where each view of the car sits on the sheet: x, y, width, height in pixels. The shader in render/car.js uses the same numbers.
const BOX = { left: [0, 0, 2048, 600], right: [0, 600, 2048, 600], top: [0, 1200, 2048, 860], front: [0, 2060, 1024, 500], rear: [1024, 2060, 1024, 500] }
export const SIDES = { sides: 'Both sides', left: 'Left', right: 'Right', top: 'Top', front: 'Front', rear: 'Rear' }

const poly = (g, p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill() }
const grid = (g, nx, ny, f) => { for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) f(i, j) }
// every shape fills the square from -0.5 to 0.5, pointing forward (left on the sheet)
export const SHAPES = {
  block: ['Block', (g) => g.fillRect(-0.5, -0.5, 1, 1)],
  disc: ['Disc', (g) => { g.beginPath(); g.ellipse(0, 0, 0.5, 0.5, 0, 0, 7); g.fill() }],
  ring: ['Ring', (g) => { g.beginPath(); g.ellipse(0, 0, 0.5, 0.5, 0, 0, 7); g.ellipse(0, 0, 0.4, 0.4, 0, 0, 7, true); g.fill('evenodd') }],
  wedge: ['Wedge', (g) => poly(g, [[-0.5, 0.5], [0.5, -0.5], [0.5, 0.5]])],
  spear: ['Spear', (g) => poly(g, [[-0.5, 0], [0.5, -0.5], [0.42, 0], [0.5, 0.5]])],
  chevron: ['Chevrons', (g) => { for (let i = 0; i < 3; i++) { const x = -0.5 + i * 0.34; poly(g, [[x, 0], [x + 0.18, -0.5], [x + 0.32, -0.5], [x + 0.14, 0], [x + 0.32, 0.5], [x + 0.18, 0.5]]) } }],
  swoosh: ['Swoosh', (g) => { g.beginPath(); g.moveTo(-0.5, 0.18); g.bezierCurveTo(-0.2, 0.5, 0.15, 0.1, 0.5, -0.5); g.bezierCurveTo(0.2, 0.35, -0.1, 0.62, -0.5, 0.18); g.fill() }],
  wave: ['Wave', (g) => { g.beginPath(); g.moveTo(-0.5, 0.05); g.bezierCurveTo(-0.2, -0.75, 0.1, 0.55, 0.5, -0.3); g.lineTo(0.5, 0.5); g.lineTo(-0.5, 0.5); g.fill() }],
  star: ['Star', (g) => poly(g, Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5 - Math.PI / 2, r = i % 2 ? 0.2 : 0.5; return [Math.cos(a) * r, Math.sin(a) * r] }))],
  hex: ['Hexagon', (g) => poly(g, Array.from({ length: 6 }, (_, i) => [Math.cos((i * Math.PI) / 3) * 0.5, Math.sin((i * Math.PI) / 3) * 0.577]))],
  bolt: ['Bolt', (g) => poly(g, [[-0.5, 0.12], [0.08, -0.5], [0, -0.1], [0.5, -0.16], [-0.1, 0.5], [0, 0.08]])],
  shards: ['Shards', (g) => { for (const p of [[[-0.5, 0.1], [-0.12, -0.5], [-0.2, 0.2]], [[-0.24, 0.4], [0.02, -0.42], [0.1, 0.1]], [[0.0, 0.5], [0.22, -0.3], [0.5, -0.5], [0.3, 0.2]], [[-0.4, 0.5], [-0.2, 0.28], [-0.02, 0.5]]]) poly(g, p) }],
  checker: ['Checks', (g) => grid(g, 12, 3, (i, j) => { if ((i + j) % 2) g.fillRect(-0.5 + i / 12, -0.5 + j / 3, 1 / 12 + 0.001, 1 / 3 + 0.002) })],
  dots: ['Dots', (g) => grid(g, 26, 9, (i, j) => { const r = 0.024 * (1 - i / 26) ** 0.8; g.beginPath(); g.ellipse(-0.5 + (i + 0.5 + (j % 2) * 0.5) / 26.5, -0.5 + (j + 0.5) / 9, r, r * 2.9, 0, 0, 7); g.fill() })],
  lines: ['Speed lines', (g) => { for (let i = 0; i < 7; i++) g.fillRect(-0.5 + 0.5 * ((i * 37) % 11) / 11, -0.5 + i / 7, 1 - 0.5 * ((i * 37) % 11) / 11, 0.018 + 0.011 * ((i * 5) % 7)) }],
  fade: ['Fade', (g, c) => { const f = g.createLinearGradient(-0.5, 0, 0.5, 0); f.addColorStop(0, c); f.addColorStop(1, `${c}00`); g.fillStyle = f; g.fillRect(-0.5, -0.5, 1, 1) }],
}
export const FONTS = [['Race', '700 100px "Bahnschrift", "DIN Alternate", sans-serif'], ['Heavy', '400 100px "Impact", "Haettenschweiler", sans-serif'], ['Wide', '900 100px "Segoe UI Black", "Arial Black", sans-serif'], ['Classic', 'italic 700 100px "Georgia", serif'], ['Script', '700 100px "Segoe Script", "Brush Script MT", cursive'], ['Typed', '700 100px "Consolas", monospace']]
// invented sponsors: words, font, decoration
export const LOGOS = { oren: ['OREN', 1, 'slab'], calder: ['CALDER', 2, 'line'], bracken: ['Bracken', 3, 'box'], halden: ['Halden Oil', 0, 'disc'], marlow: ['marlow optics', 0, ''], kestrel: ['KESTREL', 1, 'wing'], torvald: ['TORVALD', 0, ''], corvane: ['CORVANE', 2, ''], vane: ['Vane & Sons', 4, ''] }

let probe; const ruler = () => (probe ??= typeof OffscreenCanvas === 'undefined' ? null : new OffscreenCanvas(4, 4).getContext('2d'))
const width = (text, font) => { const g = ruler(); if (!g) return text.length * 0.6; g.font = FONTS[font][1]; return Math.max(0.2, g.measureText(text).width / 100) }
// width over height that keeps a layer's own proportions
export const natural = (l) => (l.k === 'text' ? width(l.s || ' ', l.f) / 0.74 : l.k === 'logo' ? (width(LOGOS[l.s][0], LOGOS[l.s][1]) + { slab: 0.5, box: 0.5, disc: 1.1, wing: 1.0 }[LOGOS[l.s][2]] || width(LOGOS[l.s][0], LOGOS[l.s][1])) / ({ slab: 1.1, box: 1.15, disc: 1, wing: 0.9, line: 1.05 }[LOGOS[l.s][2]] ?? 0.8) : { checker: 4, lines: 2.4, dots: 2.6, chevron: 1.3, swoosh: 3, wave: 3, fade: 4, block: 6, wedge: 3, spear: 4, hex: 1 }[l.s] ?? 1)

const words = (g, s, f, x0, x1, y0, y1) => { g.font = FONTS[f][1]; const w = g.measureText(s).width || 1; g.save(); g.translate(x0, y1); g.scale((x1 - x0) / w, (y1 - y0) / 74); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(s, 0, 0); g.restore() }
function logo(g, id, c) {
  const [s, f, deco] = LOGOS[id]; if (deco === 'slab') { poly(g, [[-0.46, -0.5], [0.5, -0.5], [0.46, 0.5], [-0.5, 0.5]]); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; words(g, s, f, -0.4, 0.4, -0.33, 0.33); g.globalCompositeOperation = 'source-over' } else if (deco === 'line') { words(g, s, f, -0.5, 0.5, -0.5, 0.2); g.fillRect(-0.5, 0.33, 1, 0.13) } else if (deco === 'box') { g.fillRect(-0.5, -0.5, 1, 0.07); g.fillRect(-0.5, 0.43, 1, 0.07); g.fillRect(-0.5, -0.5, 0.018, 1); g.fillRect(0.482, -0.5, 0.018, 1); words(g, s, f, -0.42, 0.42, -0.28, 0.26) } else if (deco === 'disc') { g.beginPath(); g.ellipse(-0.4, 0, 0.09, 0.46, 0, 0, 7); g.ellipse(-0.4, 0, 0.045, 0.23, 0, 0, 7, true); g.fill('evenodd'); words(g, s, f, -0.27, 0.5, -0.36, 0.36) } else if (deco === 'wing') { for (let i = 0; i < 3; i++) poly(g, [[-0.5 + i * 0.03, -0.45 + i * 0.3], [-0.24, -0.45 + i * 0.3], [-0.27, -0.24 + i * 0.3], [-0.44 + i * 0.03, -0.24 + i * 0.3]]); words(g, s, f, -0.2, 0.5, -0.45, 0.4) } else words(g, s, f, -0.5, 0.5, -0.5, 0.5); void c
}
function figure(g, l) { g.globalAlpha = l.a; g.fillStyle = l.c; if (l.k === 'text') words(g, l.s, l.f, -0.5, 0.5, -0.5, 0.5); else if (l.k === 'logo') logo(g, l.s, l.c); else SHAPES[l.s][1](g, l.c); g.globalAlpha = 1 }

const onto = (l) => (l.on === 'sides' ? ['left', 'right'] : [l.on])
// one layer on one view. Shapes on the right are the mirror image of the left; words always read properly.
function stamp(g, l, view, tmp) {
  const B = BOX[view], reads = l.k !== 'shape', twins = l.m && !['left', 'right'].includes(view) ? [1, -1] : [1]
  for (const t of twins) {
    g.save(); g.beginPath(); g.rect(...B); g.clip(); let k = K, flip = 1; if (view === 'left') g.translate((Z1 - l.x) * K, (600 / K - l.y) * K); else if (view === 'right') { g.translate((l.x - Z0) * K, 600 + (600 / K - l.y) * K); flip = -1 } else if (view === 'top') { g.translate((Z1 - l.x) * K, 1200 + (430 / K + l.y * t) * K); if (t < 0) g.scale(1, reads ? 1 : -1) } else { k = K2; const x = l.x * t * (view === 'front' ? 1 : -1); g.translate(B[0] + (1.15 + x) * K2, 2060 + 500 - l.y * K2); if (t < 0 && !reads) g.scale(-1, 1) }
    if (flip < 0 && !reads) g.scale(-1, 1); g.rotate(((flip < 0 && reads ? -l.r : l.r) * Math.PI) / 180); g.transform(1, 0, flip < 0 && reads ? -l.sk : l.sk, 1, 0, 0); g.scale(l.w * k, l.h * k)
    if (l.k === 'logo' && LOGOS[l.s][2] === 'slab' && tmp) { tmp.save(); tmp.setTransform(1, 0, 0, 1, 0, 0); tmp.clearRect(0, 0, 512, 128); tmp.translate(256, 64); tmp.scale(512, 128); figure(tmp, { ...l, a: 1 }); tmp.restore(); g.globalAlpha = l.a; g.drawImage(tmp.canvas, -0.5, -0.5, 1, 1); g.globalAlpha = 1 } else figure(g, l)
    g.restore()
  }
}
export function draw(g, layers, scale = 1, tmp = null) { g.setTransform(scale, 0, 0, scale, 0, 0); g.clearRect(0, 0, ...SHEET); for (const l of layers) if (!l.hide) for (const v of onto(l)) stamp(g, l, v, tmp) }

// ---- editing on the car itself
// which view a spot belongs to; the paint shader decides the same way
export const viewAt = (n) => { const a = n.map(Math.abs); return n[1] > Math.max(a[0], a[2]) ? 'top' : a[0] >= a[2] ? (n[0] > 0 ? 'left' : 'right') : n[2] > 0 ? 'front' : 'rear' }
export const spotOn = (view, p) => (view === 'left' || view === 'right' ? [p[2], p[1]] : view === 'top' ? [p[2], p[0]] : [p[0], p[1]])
export function covers(l, view, [x, y], pad = 0.02) {
  if (l.hide || !(l.on === view || (l.on === 'sides' && (view === 'left' || view === 'right')))) return false
  for (const t of l.m ? [1, -1] : [1]) { let u, v; if (view === 'top') { u = -(x - l.x); v = (y * t - l.y) } else if (view === 'front') { u = x * t - l.x; v = -(y - l.y) } else if (view === 'rear') { u = -(x * t - l.x); v = -(y - l.y) } else { u = -(x - l.x); v = -(y - l.y) } const a = (-l.r * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), q = u * s + v * c, p = u * c - v * s - l.sk * q; if (Math.abs(p) < l.w / 2 + pad && Math.abs(q) < l.h / 2 + pad) return t }
  return false
}
const LIM = { sides: [-2.4, 2.5, 0.1, 1.4], left: [-2.4, 2.5, 0.1, 1.4], right: [-2.4, 2.5, 0.1, 1.4], top: [-2.4, 2.5, -1, 1], front: [-1.1, 1.1, 0.1, 1.1], rear: [-1.1, 1.1, 0.1, 1.1] }
export const limits = (on) => LIM[on]
export const layer = (o) => { const l = { k: 'shape', s: 'block', on: 'sides', x: 0, y: 0.6, w: 0.5, h: 0.2, r: 0, sk: 0, c: '#ffffff', a: 1, f: 0, m: false, ...o }; if (o.w === undefined) l.w = +(l.h * natural(l)).toFixed(3); return l }
const HEX = /^#[0-9a-f]{6}$/i, num = (v, a, b, d) => (Number.isFinite(+v) ? clamp(+v, a, b) : d)
// a shared file can hold anything, so keep only what we understand
export function clean(list) {
  if (!Array.isArray(list)) return []; const out = []
  for (const q of list.slice(0, 80)) { if (!q || typeof q !== 'object') continue; const k = ['shape', 'text', 'logo'].includes(q.k) ? q.k : null; if (!k || (k === 'shape' && !Object.hasOwn(SHAPES, q.s)) || (k === 'logo' && !Object.hasOwn(LOGOS, q.s))) continue; const on = Object.hasOwn(SIDES, q.on) ? q.on : 'sides', L = LIM[on]; out.push({ k, s: k === 'text' ? String(q.s ?? '').slice(0, 24) : q.s, on, x: num(q.x, L[0], L[1], 0), y: num(q.y, L[2], L[3], 0.6), w: num(q.w, 0.02, 6, 0.5), h: num(q.h, 0.02, 3, 0.2), r: num(q.r, -180, 180, 0), sk: num(q.sk, -1.5, 1.5, 0), c: HEX.test(q.c) ? q.c : '#ffffff', a: num(q.a, 0, 1, 1), f: Math.round(num(q.f, 0, FONTS.length - 1, 0)), m: !!q.m, ...(q.hide ? { hide: true } : {}) }) }
  return out
}

// ---- finished designs. Each takes two colours, a race number and a name.
const door = (n, a, b) => [layer({ s: 'disc', x: 0.02, y: 0.6, w: 0.48, h: 0.48, c: a }), layer({ k: 'text', s: `${n}`, f: 0, x: 0.02, y: 0.6, h: 0.26, c: b })]
const roofName = (t, c) => layer({ k: 'text', s: t, f: 0, on: 'sides', x: -0.62, y: 0.79, h: 0.055, c })
const badges = (c) => [layer({ k: 'logo', s: 'oren', x: 1.62, y: 0.31, h: 0.075, c }), layer({ k: 'logo', s: 'bracken', x: -1.28, y: 0.82, h: 0.09, c }), layer({ k: 'logo', s: 'halden', x: 0.72, y: 0.31, h: 0.07, c })]
export const DESIGNS = {
  plain: ['Plain paint', () => []],
  twin: ['Twin stripe', (a, b, n, t) => [layer({ on: 'top', x: 0, y: 0.17, w: 5.1, h: 0.2, c: a, m: true }), layer({ on: 'front', x: 0.17, y: 0.5, w: 0.2, h: 1.1, c: a, m: true }), layer({ on: 'rear', x: 0.17, y: 0.5, w: 0.2, h: 1.1, c: a, m: true }), layer({ x: 0, y: 0.29, w: 2.3, h: 0.05, c: a }), ...door(n, a, b), roofName(t, a)]],
  slash: ['Slash', (a, b, n, t) => [layer({ x: -1.35, y: 0.7, w: 1.5, h: 1.5, sk: -0.5, c: a }), layer({ x: -0.42, y: 0.7, w: 0.12, h: 1.5, sk: -0.5, c: b }), layer({ x: -0.2, y: 0.7, w: 0.06, h: 1.5, sk: -0.5, c: a }), layer({ on: 'top', x: -1.6, y: 0, w: 1.8, h: 2.1, c: a }), layer({ on: 'rear', x: 0, y: 0.56, w: 2.3, h: 1.1, c: a }), ...door(n, '#ffffff', '#101214'), roofName(t, '#ffffff'), ...badges('#ffffff')]],
  spear: ['Spear', (a, b, n, t) => [layer({ s: 'spear', x: 0.25, y: 0.56, w: 3.9, h: 0.34, c: a }), layer({ s: 'spear', x: 0.1, y: 0.47, w: 3.2, h: 0.12, c: b }), layer({ s: 'spear', on: 'top', x: 1.2, y: 0, w: 2.4, h: 0.7, c: a }), layer({ s: 'spear', on: 'top', x: 1.05, y: 0, w: 1.9, h: 0.3, c: b }), ...door(n, '#ffffff', '#101214'), roofName(t, a)]],
  dazzle: ['Dazzle', (a, b, n, t) => [layer({ s: 'shards', x: -1.2, y: 0.65, w: 2.2, h: 1.2, c: a }), layer({ s: 'shards', x: 1.25, y: 0.55, w: 1.9, h: 1, r: 180, c: a }), layer({ s: 'shards', x: -0.4, y: 0.4, w: 1.6, h: 0.6, r: 12, c: b }), layer({ s: 'shards', on: 'top', x: 1.4, y: 0, w: 2, h: 1.6, c: a }), layer({ s: 'shards', on: 'top', x: -1.3, y: 0, w: 2.2, h: 1.8, r: 180, c: b }), ...door(n, '#ffffff', '#101214'), roofName(t, '#ffffff')]],
  dusk: ['Dusk', (a, b, n, t) => [layer({ s: 'fade', x: -1.2, y: 0.7, w: 2.8, h: 1.5, r: 180, c: a }), layer({ s: 'dots', x: 0.45, y: 0.55, w: 2.2, h: 0.95, r: 180, c: a }), layer({ s: 'fade', on: 'top', x: -1.2, y: 0, w: 2.8, h: 2.1, r: 180, c: a }), layer({ on: 'rear', x: 0, y: 0.56, w: 2.3, h: 1.1, c: a }), layer({ x: 0, y: 0.25, w: 4.4, h: 0.035, c: b }), ...door(n, b, '#101214'), roofName(t, b)]],
  wave: ['Coast', (a, b, n, t) => [layer({ s: 'wave', x: 0, y: 0.42, w: 5, h: 0.62, c: a }), layer({ s: 'wave', x: -0.25, y: 0.33, w: 5, h: 0.5, c: b }), layer({ s: 'wave', on: 'top', x: 1.6, y: 0.55, w: 1.9, h: 0.6, c: a, m: true }), layer({ on: 'front', x: 0, y: 0.2, w: 2.3, h: 0.3, c: a }), ...door(n, '#ffffff', '#101214'), roofName(t, b)]],
  checks: ['Clubman', (a, b, n, t) => [layer({ s: 'checker', x: 0, y: 0.4, w: 4.6, h: 0.2, c: a }), layer({ x: 0, y: 0.53, w: 4.6, h: 0.03, c: b }), layer({ s: 'checker', on: 'top', x: -0.25, y: 0, w: 1.3, h: 1, r: 90, c: a }), layer({ on: 'top', x: 1.6, y: 0, w: 1.6, h: 0.36, c: a }), ...door(n, '#ffffff', '#101214'), roofName(t, a), ...badges(a)]],
}
export const design = (id, a, b, n, t) => clean(DESIGNS[id]?.[1](a, b, n, t) ?? [])

// ---- paint
export const FINISH = { solid: ['Solid', { metal: 0, flake: 0, pearl: 0, coat: 1, rough: 0.4, own: 0 }], metallic: ['Metallic', { metal: 1, flake: 0.8, pearl: 0.12, coat: 1, rough: 0, own: 0 }], pearl: ['Pearl', { metal: 0.9, flake: 0.55, pearl: 0.95, coat: 1, rough: 0, own: 0 }], satin: ['Satin', { metal: 0.85, flake: 0.15, pearl: 0, coat: 0.18, rough: 0.46, own: 1 }], matte: ['Matte', { metal: 0, flake: 0, pearl: 0, coat: 0.03, rough: 0.7, own: 1 }] }
export const PAINT = { supercar: { base: '#ae1016', finish: 'metallic', tint: '#e0611f', second: '#262628', rim: '#aeaeb2', caliper: '#bc261d', leather: '#561e18', carbon: true }, coupe: { base: '#ae1016', finish: 'metallic', tint: '#e0611f', second: '#262628', rim: '#bcbcc0', caliper: '#bc261d', leather: '#5a1f19', carbon: false } }
const lin = (h) => [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
export const toHex = (c) => `#${c.map((v) => Math.round(255 * clamp(v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0')).join('')}`
export const cleanPaint = (p, d) => { const o = { ...d }; for (const k of ['base', 'tint', 'second', 'rim', 'caliper', 'leather']) if (HEX.test(p?.[k])) o[k] = p[k]; if (Object.hasOwn(FINISH, p?.finish ?? '')) o.finish = p.finish; if (typeof p?.carbon === 'boolean') o.carbon = p.carbon; return o }
// what the car shader wants
export const toLook = (p) => { const f = FINISH[p.finish][1]; return { base: [...lin(p.base), f.metal], paint2: lin(p.second), flake: f.flake, pearl: f.pearl, pearlTint: lin(p.tint), carbon: p.carbon, leather: lin(p.leather), rim: lin(p.rim), caliper: lin(p.caliper), coat: f.coat, rough: f.rough, own: f.own } }
export const pack = (name, car, paint, layers) => JSON.stringify({ kind: 'awesome-racing livery', version: 1, name, car, paint, layers }, null, 1)
export function unpack(text, fallback) { const q = JSON.parse(text); if (q?.kind !== 'awesome-racing livery') throw new Error('This is not a livery file'); return { name: String(q.name ?? 'Livery').slice(0, 24), paint: cleanPaint(q.paint, fallback), layers: clean(q.layers) } }
