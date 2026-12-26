// Sparks, ink, dust, rings and floor stains. Purely for show: it uses its own randomness and never touches the match.
import * as THREE from 'three'
import { Ink, MAT, inkMaterial, rgb, shade } from './ink.js'

const R = Math.random, TAU = Math.PI * 2, rr = (a, b) => a + R() * (b - a), pick = (l) => l[Math.floor(R() * l.length)]
export const FXC = { blunt: ['#ffb03a', '#fff3c4'], slash: ['#ff5a7a', '#fff0f4'], fire: ['#ff6a1f', '#ffe08a'], water: ['#2fd0ff', '#e4fbff'], ink: ['#a04bff', '#f0dcff'], gear: ['#ffc247', '#fff6d0'], flash: ['#ffe14a', '#ffffff'], moth: ['#9dff6a', '#f2ffd8'], block: ['#6fb8ff', '#f0f8ff'], bell: ['#ffd27a', '#fff8e0'] }
export class Fx {
  constructor(scene) {
    const mk = (n, order, extra) => { const ink = new Ink(n), mat = inkMaterial(extra), mesh = new THREE.Mesh(ink.geo, mat); mesh.frustumCulled = false; mesh.renderOrder = order; scene.add(mesh); return { ink, mat, mesh } }
    this.under = mk(16000, 95); this.over = mk(24000, 120); this.glow = mk(26000, 130, { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor }); this.L = []; this.stains = []; this.blood = true; this.k = 1; this.calm = false
  }
  add(o) { if (this.L.length < 420) this.L.push({ t: 0, life: 20, vx: 0, vy: 0, g: 0, d: 0.9, ...o }) }
  clear() { this.L = []; this.stains = [] }
  // ---------------------------------------------------------------- recipes
  impact(x, y, dir, power, kind = 'blunt', big = false) {
    const [c, w] = FXC[kind] ?? FXC.blunt, n = Math.round(6 + power * 7); this.add({ k: 'star', x, y, r: 20 + power * 24, n: 5 + Math.round(power * 2), rot: R() * 6, c: w, c2: c, life: 7 + power * 3, dir }); this.add({ k: 'ring', x, y, r: 14, v: 9 + power * 5, w: 5 + power * 3, c, life: 11 })
    for (let i = 0; i < n; i++) { const a = (dir > 0 ? 0 : Math.PI) + rr(-1.15, 1.15), v = rr(6, 15) * (0.6 + power * 0.5); this.add({ k: 'streak', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 1.5, g: 0.25, d: 0.88, w: rr(1.4, 3.2), c: i & 1 ? c : w, life: rr(10, 20) }) } for (let i = 0; i < power * 4; i++) { const a = R() * TAU; this.add({ k: 'shard', x, y, vx: Math.cos(a) * rr(2, 8) + dir * 3, vy: Math.sin(a) * rr(2, 8) + 3, g: 0.45, r: rr(2.5, 6), rot: R() * 6, spin: rr(-0.5, 0.5), c, life: rr(18, 34) }) }
    if (big) { this.add({ k: 'cut', x, y, a: rr(-0.5, 0.5) + (dir > 0 ? 0 : Math.PI), len: 260, c: w, life: 10 }); this.add({ k: 'cut', x, y, a: rr(1.1, 2), len: 170, c, life: 9 }); this.add({ k: 'ring', x, y, r: 20, v: 20, w: 9, c: w, life: 13 }) }
    if (kind === 'water') this.splash(x, y, dir, power); if (kind === 'fire') this.flames(x, y, 5 + power * 5); if (kind === 'moth') this.motes(x, y, 8, c)
  }
  bleed(x, y, dir, power) { if (!this.blood) return; const n = Math.round(4 + power * 9); for (let i = 0; i < n; i++) { const a = rr(-0.5, 1.2), v = rr(3, 11) * (0.7 + power * 0.4); this.add({ k: 'drop', x, y, vx: Math.cos(a) * v * dir, vy: Math.sin(a) * v + 1, g: 0.5, d: 0.985, r: rr(1.4, 3.8 + power), c: '#c5122e', life: 90, stain: R() < 0.6 }) } this.add({ k: 'blot', x: x + dir * 10, y, r: 13 + power * 14, rot: R() * 6, c: '#c5122e', life: 9, dir }) }
  splash(x, y, dir, p) { for (let i = 0; i < 9 + p * 8; i++) { const a = rr(0.1, 2.6); this.add({ k: 'drop', x, y, vx: Math.cos(a) * rr(3, 10) + dir * 2, vy: Math.sin(a) * rr(4, 11), g: 0.5, d: 0.985, r: rr(1.6, 4.6), c: pick(['#bff4ff', '#4fd2ff', '#ffffff']), life: 40 }) } }
  flames(x, y, n) { for (let i = 0; i < n; i++) this.add({ k: 'flame', x: x + rr(-14, 14), y: y + rr(-12, 12), vx: rr(-1.5, 1.5), vy: rr(1.5, 5), r: rr(6, 15), c: pick(['#ff6a1f', '#ffb03a', '#ff3b1a']), life: rr(12, 24), d: 0.94 }) }
  motes(x, y, n, c) { for (let i = 0; i < n; i++) { const a = R() * TAU; this.add({ k: 'mote', x, y, vx: Math.cos(a) * rr(0.5, 4), vy: Math.sin(a) * rr(0.5, 4) + 0.6, r: rr(1.4, 3.4), c, life: rr(20, 46), d: 0.94 }) } }
  dust(x, dir, n = 5, k = 1) { for (let i = 0; i < n; i++) this.add({ k: 'puff', x: x + rr(-9, 9), y: rr(2, 9), vx: dir * rr(0.6, 4) * k + rr(-0.7, 0.7), vy: rr(0.3, 1.8) * k, r: rr(5, 12) * k, life: rr(16, 28), d: 0.9 }) }
  slam(x, k = 1) { this.dust(x, 1, 6, k); this.dust(x, -1, 6, k); this.add({ k: 'ring', x, y: 4, r: 24, v: 13 * k, w: 5, c: '#fff1d0', life: 13, flat: 0.17 }); for (let i = 0; i < 7 * k; i++) this.add({ k: 'chip', x, y: 4, vx: rr(-6, 6), vy: rr(4, 10) * k, g: 0.55, r: rr(2, 5), rot: R() * 6, spin: rr(-0.4, 0.4), life: 44, d: 0.99 }) }
  guard(x, y, dir) { const [c, w] = FXC.block; this.add({ k: 'arc', x: x - dir * 4, y, r: 34, a: dir > 0 ? Math.PI : 0, c, life: 10 }); this.add({ k: 'star', x, y, r: 21, n: 4, rot: 0, c: w, c2: c, life: 6, dir }); for (let i = 0; i < 6; i++) { const a = (dir > 0 ? Math.PI : 0) + rr(-1.2, 1.2); this.add({ k: 'streak', x, y, vx: Math.cos(a) * rr(4, 9), vy: Math.sin(a) * rr(4, 9), w: 1.6, c: i & 1 ? c : w, life: 11, d: 0.86 }) } }
  parry(x, y, perfect) { const c = perfect ? '#ffe14a' : '#8fe3ff'; for (const [v, w] of [[14, 8], [8, 4]]) this.add({ k: 'ring', x, y, r: 12, v, w, c, life: 16 }); this.add({ k: 'star', x, y, r: perfect ? 104 : 66, n: 4, rot: 0, c: '#ffffff', c2: c, life: perfect ? 16 : 11, dir: 1, thin: 1 }); for (let i = 0; i < (perfect ? 26 : 14); i++) { const a = R() * TAU, v = rr(4, 15); this.add({ k: 'streak', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: rr(1.2, 2.8), c: i & 1 ? c : '#ffffff', life: rr(12, 24), d: 0.87 }) } }
  burst(x, y, c) { for (const v of [22, 15, 9]) this.add({ k: 'ring', x, y, r: 20, v, w: 11, c, life: 18 }); this.add({ k: 'star', x, y, r: 150, n: 9, rot: R(), c: '#ffffff', c2: c, life: 13, dir: 1 }); for (let i = 0; i < 40; i++) { const a = R() * TAU, v = rr(7, 24); this.add({ k: 'streak', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: rr(1.5, 4), c: i & 1 ? c : '#ffffff', life: rr(14, 28), d: 0.88 }) } }
  charge(x, y, c) { for (let i = 0; i < 24; i++) { const a = R() * TAU, r = rr(70, 190); this.add({ k: 'suck', x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, tx: x, ty: y, w: rr(1.2, 3), c: i & 1 ? c : '#ffffff', life: rr(14, 26) }) } this.add({ k: 'ring', x, y, r: 170, v: -7, w: 5, c, life: 22 }) }
  // ---------------------------------------------------------------- life
  tick() {
    for (const o of this.L) { o.t++; o.vx *= o.d; o.vy *= o.d; o.vy -= o.g; o.x += o.vx; o.y += o.vy; if (o.spin) o.rot += o.spin; if ((o.k === 'drop' || o.k === 'chip' || o.k === 'shard') && o.y < 2 && o.vy < 0) { if (o.k === 'drop') { o.t = 1e3; if (o.stain && this.stains.length < 70) this.stains.push({ x: o.x, z: rr(-40, 50), r: o.r * rr(1.4, 2.8), c: o.c, t: 0 }) } else { o.vy *= -0.4; o.vx *= 0.6; o.y = 2; o.spin *= 0.5 } } } this.L = this.L.filter((o) => o.t < o.life); for (const s of this.stains) s.t++; this.stains = this.stains.filter((s) => s.t < 1500)
  }
  draw(actors, shots) {
    const U = this.under.ink, O = this.over.ink, g = this.glow.ink; U.begin(); O.begin(); g.begin(); for (const s of this.stains) { U.z = s.z; U.ell(s.x, 0.5, s.r * 1.6, s.r * 0.32, 0, s.c, { mat: MAT.flat, alpha: Math.min(0.85, (1500 - s.t) / 300) }) } U.z = 0
    for (const a of actors) a?.swoosh(g); shots?.(O, g, U)
    for (const o of this.L) {
      const u = o.t / o.life, e = 1 - u; switch (o.k) {
        case 'star': { const r = o.r * (0.55 + 0.65 * (1 - (1 - Math.min(1, u * 2.2)) ** 3)) * (u > 0.5 ? 1.2 - (u - 0.5) * 0.6 : 1), th = o.thin ? 0.09 : 0.36; g.star(o.x, o.y, r * th * e, r, o.n, o.rot, o.c2, 0.9 * e); g.star(o.x, o.y, r * th * 0.6 * e, r * 0.66, o.n, o.rot + 0.25, o.c, e); if (!o.thin && o.t < 4) O.group(() => O.star(o.x, o.y, r * 0.34, r * 0.62, o.n + 2, o.rot + 0.5, o.c, 1, MAT.flat), 2); break }
        case 'ring': g.ring(o.x, o.y, Math.max(1, o.r + o.v * o.t * (1 - u * 0.35)), o.w * e, o.c, 0.8 * e, Math.max(1, (o.r + o.v * o.t * (1 - u * 0.35)) * (o.flat ?? 1))); break
        case 'streak': { const l = 2.4; g.tube([[o.x - o.vx * l, o.y - o.vy * l], [o.x, o.y]], (t) => o.w * t * e + 0.2, o.c, { mat: MAT.glow, cap: 0, alpha: 0.95 }); break }
        case 'suck': { const q = 1 - (1 - u) ** 2, x = o.x + (o.tx - o.x) * u * u, y = o.y + (o.ty - o.y) * u * u, x2 = o.x + (o.tx - o.x) * q, y2 = o.y + (o.ty - o.y) * q; g.tube([[x, y], [x2, y2]], (t) => o.w * t + 0.2, o.c, { mat: MAT.glow, cap: 0 }); break }
        case 'cut': { const c = Math.cos(o.a), s = Math.sin(o.a), l = o.len * (0.5 + u); g.tube([[o.x - c * l, o.y - s * l], [o.x, o.y], [o.x + c * l, o.y + s * l]], (t) => 7 * e * Math.sin(t * Math.PI) + 0.2, o.c, { mat: MAT.glow, cap: 0, alpha: e }); break }
        case 'shard': case 'chip': { const c = Math.cos(o.rot) * o.r, s = Math.sin(o.rot) * o.r; O.group(() => O.blob([[o.x + c, o.y + s], [o.x - s * 0.7, o.y + c * 0.7], [o.x - c * 0.8, o.y - s * 0.8], [o.x + s * 0.6, o.y - c * 0.6]], o.k === 'chip' ? '#8f8478' : o.c, { sharp: true, mat: MAT.metal }), 1.2); break }
        case 'drop': { const v = Math.hypot(o.vx, o.vy) || 1, l = Math.min(4, 1 + v * 0.22), dx = o.vx / v, dy = o.vy / v; O.tube([[o.x - dx * o.r * l, o.y - dy * o.r * l], [o.x, o.y]], (t) => o.r * (0.2 + 0.8 * t), o.c, { mat: MAT.metal, cap: 2 }); break }
        case 'blot': { const w = (i) => 0.6 + ((i * 7919) % 10) / 14; O.star(o.x + o.dir * u * 26, o.y, o.r * 0.5 * (0.6 + u), o.r * (0.8 + u * 0.9), 9, o.rot, o.c, e, MAT.flat, w); break }
        case 'puff': { const r = o.r * (0.6 + u * 1.3); O.a = Math.min(1, e * 1.7); O.ell(o.x, o.y + r * 0.4, r, r * 0.86, 0, '#efe6d8', { mat: MAT.cloth, seg: 10, alpha: 0.75 }); O.a = 1; break }
        case 'flame': { const r = o.r * e; g.ell(o.x, o.y, r * 0.8, r * 1.25, 0, o.c, { mat: MAT.glow, seg: 9, alpha: 0.7 }); g.ell(o.x, o.y - r * 0.2, r * 0.4, r * 0.7, 0, '#fff3b0', { mat: MAT.glow, seg: 8, alpha: 0.8 }); break }
        case 'mote': g.ell(o.x, o.y, o.r * e + 0.3, o.r * e + 0.3, 0, o.c, { mat: MAT.glow, seg: 7, alpha: 0.9 }); break
        case 'arc': { const p = []; for (let i = 0; i <= 10; i++) { const a = o.a + (i / 10 - 0.5) * 2.2, r = o.r + u * 12; p.push([o.x + Math.cos(a) * r, o.y + Math.sin(a) * r * 1.5]) } g.tube(p, (t) => 6 * e * Math.sin(t * Math.PI) + 0.2, o.c, { mat: MAT.glow, cap: 0, alpha: 0.9 * e }); break }
        default: break
      }
    }
    U.end(); O.end(); g.end()
  }
  dispose(scene) { for (const q of [this.under, this.over, this.glow]) { scene.remove(q.mesh); q.ink.geo.dispose(); q.mat.dispose() } }
}
export { shade, rgb }
