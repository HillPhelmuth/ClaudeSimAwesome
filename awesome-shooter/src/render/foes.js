import { toWorld } from '../sim/anatomy.js'
import { J, along, limb, posOf } from './batch.js'
import { shape } from './geo.js'

// Monster models. Every body part has a whole and a torn version (key~); severed parts leave a stump. While drawing,
// each monster remembers its pieces in e.view, so when it bursts it bursts into exactly what you were looking at.
export const TAU = Math.PI * 2
export const sat = (v) => Math.max(0, Math.min(1, v)), mix = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t)
const MEAT = '#a50f26', MEAT2 = '#d2163a', BONE = '#f0e2c4'
// Raw flesh and bone showing through a torn part.
export function gash(s, x, y, z, r = 0.14, k = 1) { s.ball(r, MEAT, { at: [x, y, z], scale: [1, 1.25, 0.8], d: 1 }).ball(r * 0.6, MEAT2, { at: [x + r * 0.25, y + r * 0.35, z + (z < 0 ? -0.3 : 0.3) * r], d: 1 }); if (k) s.box(r * 0.3, r * 1.9, r * 0.3, BONE, { at: [x - r * 0.2, y, z + (z < 0 ? -0.55 : 0.55) * r], rot: [0, 0, 0.5], r: 0.01 }).box(r * 0.25, r * 1.5, r * 0.25, BONE, { at: [x + r * 0.4, y - r * 0.3, z + (z < 0 ? -0.5 : 0.5) * r], rot: [0, 0, -0.35], r: 0.01 }) }
export function pair(B, key, fn, torn) { B.define(key, shape((s) => fn(s, 0))); B.define(key + '~', shape((s) => { fn(s, 1); (torn ?? ((q) => gash(q, 0, 0, -0.12)))(s) })) }
export const eyes = (s, y, z, w, r, c, g = 2.6) => { for (const q of [-1, 1]) s.ball(r, c, { at: [q * w, y, z], glow: g, d: 1 }) }

export class Rig {
  constructor(B, e, t, dying = 0) {
    this.B = B; this.e = e; this.t = t; this.view = []; this.dying = dying
    const f = e.flash > 0 ? 1 : 0, st = e.stagger > 0 && Math.sin(t * 22) > -0.2, burn = e.burn > 0
    this.tint = f ? [3, 2.9, 2.7] : st ? [2.2, 1.75, 0.6] : burn ? [1.5, 0.8, 0.45] : undefined
    const sp = e.spawnT > 0 && !e.asleep && !e.woke ? sat(1 - e.spawnT / 0.75) : 1
    this.root = J(null, e.pos[0], e.pos[1], e.pos[2], 0, e.yaw, 0, sp, sp * (sp < 1 ? 1 + (1 - sp) * 1.5 : 1), sp)
  }
  gone(id) { return this.e.parts[id]?.state === 2 }
  torn(id) { return this.e.parts[id]?.state >= 1 }
  // Draw one piece of part `id`. Returns its matrix.
  put(id, key, m, tint) { const k = this.torn(id) && this.B.has(key + '~') ? key + '~' : key; this.B.put(k, m, this.tint ?? tint); this.view.push([id, k, m]); (this.at ??= {})[id] ??= m; return m }
  stump(id, m, s = 1) { const q = J(m, 0, 0, 0, 0, 0, 0, s); this.B.put('gore.stump', q); this.view.push(['-' + id, 'gore.stump', q]) }
  done() {
    const e = this.e, dy = Math.sin(e.yaw), dc = Math.cos(e.yaw)
    for (const w of e.wounds) {
      if (this.gone(w.part) || this.dying > 0.5) continue
      const m = this.at?.[w.part], pd = e.def.parts[w.part], s = Math.sin(-w.yaw), c = Math.cos(-w.yaw), x = w.n[0] * c + w.n[2] * s, z = -w.n[0] * s + w.n[2] * c, n = [x * dc + z * dy, w.n[1], -x * dy + z * dc]
      let o = toWorld(e, pd.at)
      if (m && pd.follow) o = posOf(m, 0, pd.follow, 0)
      this.B.put('gore.wound', along([o[0] + n[0] * pd.r * 0.82, o[1] + n[1] * pd.r * 0.82, o[2] + n[2] * pd.r * 0.82], n, w.s * Math.min(1.8, pd.r * 3.4)), pd.plate ? [0.35, 0.35, 0.4] : undefined)
    }
    e.view = this.view
  }
}

// Two-legged body. K: key prefix, S: scale, P: pose { lean, twist, bob, head: [pitch, yaw], armR/armL: [raise, out, elbow], crouch }
export function human(r, K, S, P, o = {}) {
  const { e } = r, hip = 0.84 * S * (1 - (P.crouch ?? 0) * 0.4), sp = Math.hypot(e.vel[0], e.vel[2]), k = e.grounded ? sat(sp / 3) : 0.3, ph = e.stride / ((o.step ?? 1.15) * S) * Math.PI, bob = Math.abs(Math.sin(ph)) * 0.07 * k * S
  let T
  if (e.crawl) T = J(r.root, 0, 0.32 * S, 0.1 * S, -1.25 + Math.sin(ph * 2) * 0.08, 0, Math.sin(ph) * 0.12)
  else T = J(r.root, (P.sway ?? 0) * 0.1, hip + bob, 0, -(P.lean ?? 0), P.twist ?? 0, Math.sin(ph) * 0.05 * k + (P.sway ?? 0))
  const bk = o.body ?? 1
  r.put('torso', K + '.torso', bk === 1 ? T : J(T, 0, 0, 0, 0, 0, 0, bk))
  const sh = (o.shoulder ?? 0.5) * S, sx = (o.wide ?? 0.36) * S, N = J(T, 0, (o.neck ?? 0.6) * S, (o.neckZ ?? -0.04) * S, 0, 0, 0)
  if (r.gone('head')) r.stump('head', N, S * 1.05); else r.put('head', K + '.head', J(N, 0, 0, 0, (P.head?.[0] ?? 0) + (e.crawl ? 1.1 : (P.lean ?? 0) * 0.7), P.head?.[1] ?? 0, P.head?.[2] ?? 0, bk))
  for (const [id, q] of [['armR', 1], ['armL', -1]]) {
    const a = P[id] ?? [0, 0.12, 0.35], swing = Math.sin(ph + (q > 0 ? Math.PI : 0)) * 0.75 * k * (P.swing ?? 1), U = e.crawl ? J(T, q * sx, sh, 0, 2.5 + Math.sin(ph + (q > 0 ? 0 : Math.PI)) * 0.55, 0, q * 0.35, S) : J(T, q * sx, sh, 0, a[0] + swing, 0, q * a[1], S)
    if (r.gone(id)) { r.stump(id, J(U, 0, -0.06, 0, Math.PI)); continue }
    r.put(id, K + '.armU', U)
    const F = J(U, 0, -(o.arm ?? 0.36), 0, a[2] + (e.crawl ? 0.4 : Math.max(0, swing) * 0.4))
    r.put(id, B_has(r, K, id), F, undefined)
    r[id] = F
  }
  const L = (o.leg ?? 0.45) * S, w = (o.hips ?? 0.17) * S
  for (const [id, q] of [['legR', 1], ['legL', -1]]) {
    const H = e.crawl ? posOf(T, q * w, -0.05 * S, 0.1) : posOf(r.root, q * w, hip + bob, 0)
    if (r.gone(id)) { r.stump(id, along(H, [0, -1, 0], S)); continue }
    const a = ph + (q > 0 ? 0 : Math.PI), fz = e.crawl ? 0.75 * S : e.grounded ? -Math.sin(a) * 0.46 * k * S : 0.18 * S * q, fy = e.crawl ? 0.08 : 0.09 * S + (e.grounded ? Math.max(0, Math.cos(a)) * 0.26 * k * S : 0.26 * S), F = posOf(r.root, q * w * 1.15 + (P.stance ?? 0) * q, fy, fz + (P.stride ?? 0) * -q), f = [-Math.sin(e.yaw), 0, -Math.cos(e.yaw)]
    const mx = [(H[0] + F[0]) / 2, (H[1] + F[1]) / 2, (H[2] + F[2]) / 2], d = Math.hypot(H[0] - F[0], H[1] - F[1], H[2] - F[2]), b = Math.sqrt(Math.max(0, L * L - d * d / 4)) * (o.backKnee ? -1 : 1), Kn = [mx[0] + f[0] * b, mx[1] + (e.crawl ? 0.1 : 0), mx[2] + f[2] * b]
    r.put(id, K + '.legU', limb(H, Kn, S)); r.put(id, K + '.legL', limb(Kn, F, S)); r.put(id, K + '.foot', J(null, F[0], F[1], F[2], e.crawl ? 1.2 : -Math.max(0, Math.sin(a)) * 0.35 * k, e.yaw, 0, S))
  }
  return T
}
const B_put = (r, k, m, tint) => { r.B.put(k, m, r.tint ?? tint); r.view.push(['prop', k, m]) }
const B_has = (r, K, id) => (r.B.has(`${K}.${id}F`) ? `${K}.${id}F` : K + '.armF')
// How far through its wind-up and follow-through the current attack is.
export function act(e) { const a = e.act; if (!a) return { name: '', w: 0, h: 0 }; const w = sat(a.t / a.a.wind); return { name: a.name, w: ease(w), h: a.t > a.a.wind ? 1 - sat((a.t - a.a.wind) / 0.25) : 0, t: a.t } }
function limbs(B, K, c, c2, { u = 0.1, l = 0.085, hand = true, foot = '#1c1524' } = {}) {
  pair(B, K + '.armU', (s) => s.cyl(u * 0.95, u * 1.15, 0.38, c, { at: [0, -0.18, 0], n: 7 }), (s) => gash(s, 0.03, -0.16, -0.08, 0.08))
  pair(B, K + '.armF', (s) => { s.cyl(l * 0.8, l * 1.05, 0.34, c2, { at: [0, -0.16, 0], n: 7 }); if (hand) { s.box(0.13, 0.12, 0.15, c2, { at: [0, -0.36, 0], r: 0.04 }); for (let i = 0; i < 3; i++) s.cone(0.03, 0.16, BONE, { at: [-0.045 + i * 0.045, -0.47, -0.03], rot: [Math.PI + 0.25, 0, 0], n: 4 }) } }, (s) => gash(s, -0.02, -0.12, -0.07, 0.07))
  pair(B, K + '.legU', (s) => s.cyl(u * 1.25, u, 1, c, { at: [0, 0.5, 0], n: 7 }), (s) => gash(s, 0, 0.5, -0.09, 0.09))
  pair(B, K + '.legL', (s) => s.cyl(l * 1.1, l * 0.8, 1, c2, { at: [0, 0.5, 0], n: 7 }), (s) => gash(s, 0, 0.4, -0.07, 0.07))
  B.define(K + '.foot', shape((s) => s.box(0.17, 0.13, 0.34, foot, { at: [0, -0.02, -0.07], r: 0.04 })))
}

// A left-hand copy of a right-hand part: mirrored, with its faces turned the right way round again.
function mirror(B, key) {
  for (const k of ['', '~']) {
    const g = B.parts.get(key + k).geo.clone().scale(-1, 1, 1)
    if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) [a[i], a[i + 1]] = [a[i + 1], a[i]] } else for (const n in g.attributes) { const { array: a, itemSize: z } = g.attributes[n]; for (let i = 0; i < a.length; i += z * 3) for (let j = 0; j < z; j++) [a[i + j], a[i + z + j]] = [a[i + z + j], a[i + j]] }
    B.define(key + 'L' + k, g)
  }
}
export function defineFoes(B) {
  // Penitent: bone-white sackcloth, a nail-studded hood, a candle spike for a hand.
  const W = '#e9dfca', W2 = '#b7a893', DK = '#2a1f2c'
  limbs(B, 'pen', W2, '#c9a68c', {})
  pair(B, 'pen.torso', (s, t) => { s.cone(0.4, 0.62, W, { at: [0, -0.06, 0], n: 8, open: true }).ball(0.33, W, { at: [0, 0.3, 0.02], scale: [1.1, 1, 0.85], d: 1 }).ring(0.29, 0.045, '#8a5a34', { at: [0, 0.06, 0], rot: [1.57, 0, 0], n: 10, k: 4 }); if (!t) s.box(0.16, 0.44, 0.06, '#c22a2a', { at: [0, 0.22, -0.28], r: 0.01 }); for (const q of [-1, 1]) s.ball(0.13, W2, { at: [q * 0.33, 0.44, 0], d: 1 }) }, (s) => { gash(s, 0.08, 0.28, -0.25, 0.17); gash(s, -0.16, 0.05, -0.27, 0.1) })
  pair(B, 'pen.head', (s, t) => { s.ball(0.24, W, { at: [0, 0.14, 0], scale: [0.92, 1.12, 1], d: 1 }).cone(0.25, 0.62, W, { at: [0, 0.42, 0.09], rot: [0.42, 0, 0], n: 7 }).ball(0.17, DK, { at: [0, 0.1, -0.13], scale: [0.95, 1.05, 0.75], d: 1 }); eyes(s, 0.13, -0.262, 0.062, 0.026, '#ff2a1a', 2.6); if (!t) for (const [x, y] of [[0.2, 0.3], [-0.2, 0.3], [0, 0.42]]) s.cyl(0.018, 0.018, 0.2, '#6b6578', { at: [x, y, -0.12], rot: [1.1, 0, -x * 3], n: 4 }) }, (s) => gash(s, 0.1, 0.3, -0.12, 0.13))
  B.define('pen.armRF', shape((s) => s.cyl(0.07, 0.085, 0.34, '#c9a68c', { at: [0, -0.16, 0], n: 7 }).cyl(0.12, 0.12, 0.07, '#8a5a34', { at: [0, -0.36, 0], n: 8 }).cone(0.055, 0.62, '#8b8497', { at: [0, -0.68, 0], rot: [Math.PI, 0, 0], n: 5 })))
  // Cantor: violet robe, a wide horned collar, a throat that glows before it throws.
  const V = '#6a2fb5', V2 = '#8f52e0', VD = '#3d1a70'
  limbs(B, 'can', V, '#b38ad0', { u: 0.105, foot: '#241038' })
  pair(B, 'can.torso', (s, t) => { s.cone(0.46, 0.75, VD, { at: [0, -0.12, 0], n: 8, open: true }).ball(0.37, V, { at: [0, 0.3, 0.02], scale: [1.1, 1.05, 0.85], d: 1 }).box(0.2, 0.8, 0.08, '#e8c86a', { at: [0, 0.02, -0.32], rot: [-0.12, 0, 0], r: 0.02 }); if (!t) for (const q of [-1, 1]) s.cone(0.13, 0.62, V2, { at: [q * 0.44, 0.68, 0.06], rot: [0.1, 0, -q * 0.75], n: 5 }); s.ring(0.3, 0.07, V2, { at: [0, 0.58, 0.02], rot: [1.45, 0, 0], n: 12, k: 4 }) }, (s) => { gash(s, -0.12, 0.3, -0.28, 0.18); gash(s, 0.18, 0.02, -0.33, 0.11) })
  pair(B, 'can.head', (s, t) => { s.ball(0.21, '#c7a4dc', { at: [0, 0.15, 0], scale: [0.9, 1.25, 1], d: 1 }).ball(0.12, '#ff3aa0', { at: [0, 0.03, -0.14], scale: [0.9, 1.1, 0.7], glow: 1.4, d: 1 }); eyes(s, 0.21, -0.18, 0.08, 0.03, '#ffffff', 1.5); s.cone(0.07, 0.42, V2, { at: [0, 0.47, 0.12], rot: [0.6, 0, 0], n: 5 }); if (!t) for (const q of [-1, 1]) s.cone(0.07, 0.5, VD, { at: [q * 0.21, 0.36, 0.05], rot: [0.2, 0, -q * 0.5], n: 5 }) }, (s) => gash(s, -0.1, 0.27, -0.12, 0.12))

  // Ratchet: rust-red, hunched, all legs and shears, a winding key turning in its back.
  const Q = '#c4391d', Q2 = '#7c2415', IR = '#5b5568'
  limbs(B, 'rat', Q, IR, { u: 0.1, hand: false, foot: '#2a1f2c' })
  pair(B, 'rat.torso', (s, t) => { s.ball(0.33, Q, { at: [0, 0.18, -0.04], scale: [1.05, 0.8, 1.35], d: 1 }).ball(0.24, Q2, { at: [0, 0.02, 0.3], d: 1 }).ring(0.3, 0.05, IR, { at: [0, 0.18, -0.05], n: 12, k: 4 }); if (!t) for (let i = 0; i < 4; i++) s.cone(0.06, 0.3, IR, { at: [0, 0.42 - i * 0.05, -0.2 + i * 0.2], rot: [0.5, 0, 0], n: 4 }) }, (s) => { gash(s, 0.12, 0.25, -0.35, 0.15); gash(s, -0.2, 0.2, 0, 0.13) })
  pair(B, 'rat.head', (s, t) => { s.box(0.24, 0.2, 0.42, Q, { at: [0, 0.02, -0.18], r: 0.05 }).box(0.2, 0.08, 0.4, '#2a1f2c', { at: [0, -0.12, -0.2], rot: [0.25, 0, 0], r: 0.02 }); for (let i = 0; i < 4; i++) for (const q of [-1, 1]) s.cone(0.024, 0.1, BONE, { at: [q * 0.09, -0.08, -0.36 + i * 0.09], rot: [Math.PI, 0, 0], n: 4 }); eyes(s, 0.07, -0.34, 0.09, 0.035, '#ffe14a', 2.6); if (!t) for (const q of [-1, 1]) s.cone(0.05, 0.34, IR, { at: [q * 0.13, 0.2, 0.02], rot: [0.9, 0, -q * 0.3], n: 4 }) }, (s) => gash(s, 0.08, 0.1, -0.05, 0.12))
  pair(B, 'rat.armRF', (s) => { s.cyl(0.05, 0.06, 0.3, IR, { at: [0, -0.14, 0], n: 6 }); for (const q of [-1, 1]) s.box(0.03, 0.56, 0.09, '#a9a4b6', { at: [q * 0.07, -0.52, -0.02], rot: [0, 0, q * 0.16], r: 0.01 }).cone(0.05, 0.22, '#d8d4e2', { at: [q * 0.11, -0.86, -0.02], rot: [Math.PI, 0, 0], n: 4 }) })
  B.define('rat.armLF', B.parts.get('rat.armRF').geo.clone()); B.define('rat.armLF~', B.parts.get('rat.armRF~').geo.clone())
  B.define('rat.key', shape((s) => s.cyl(0.035, 0.035, 0.3, '#d9a441', { at: [0, 0, 0.15], rot: [Math.PI / 2, 0, 0], n: 6 }).ring(0.12, 0.035, '#d9a441', { at: [-0.12, 0, 0.32], n: 10, k: 4 }).ring(0.12, 0.035, '#d9a441', { at: [0.12, 0, 0.32], n: 10, k: 4 })))
  // Censer: a brass pot with legs, smoke-black skirt, a glass tank of pink fire on its back.
  const BR = '#d49a35', BD = '#8a5a20', SK = '#33283a'
  limbs(B, 'cen', BD, '#a8795a', { u: 0.13, l: 0.115, foot: SK })
  pair(B, 'cen.torso', (s, t) => { s.ball(0.5, BR, { at: [0, 0.32, 0], scale: [1, 0.92, 0.95], d: 1 }).cone(0.52, 0.55, SK, { at: [0, -0.16, 0], n: 9, open: true }).ring(0.5, 0.06, BD, { at: [0, 0.28, 0], rot: [1.57, 0, 0], n: 14, k: 4 }).cone(0.34, 0.34, BR, { at: [0, 0.76, 0], n: 8 }); if (!t) for (let i = 0; i < 5; i++) s.box(0.07, 0.2, 0.05, '#ff4aa6', { at: [-0.26 + i * 0.13, 0.42, -0.45 + Math.abs(i - 2) * 0.045], r: 0.01, glow: 1.7 }) }, (s) => { gash(s, 0.14, 0.42, -0.4, 0.2); gash(s, -0.24, 0.12, -0.4, 0.14) })
  pair(B, 'cen.head', (s) => { s.ball(0.21, '#a8795a', { at: [0, 0.1, 0], d: 1 }).cyl(0.13, 0.17, 0.26, SK, { at: [0, 0.02, -0.18], rot: [1.3, 0, 0], n: 8 }).cyl(0.17, 0.19, 0.2, BR, { at: [0, 0.28, 0], n: 8 }).cone(0.19, 0.24, BR, { at: [0, 0.48, 0], n: 8 }); eyes(s, 0.15, -0.17, 0.085, 0.045, '#ffffff', 1.5) }, (s) => gash(s, 0.1, 0.2, -0.13, 0.12))
  B.define('cen.tank', shape((s) => { s.cyl(0.3, 0.3, 0.62, '#ff3aa0', { n: 12, glow: 1.5 }).cyl(0.33, 0.33, 0.1, BD, { at: [0, 0.33, 0], n: 12 }).cyl(0.33, 0.33, 0.1, BD, { at: [0, -0.33, 0], n: 12 }); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4; s.box(0.04, 0.62, 0.04, BD, { at: [Math.cos(a) * 0.31, 0, Math.sin(a) * 0.31], r: 0.005 }) } s.cyl(0.05, 0.05, 0.3, BD, { at: [0, 0.5, 0], n: 6 }) }))
  B.define('cen.pot', shape((s) => s.ball(0.2, BR, { d: 1 }).cone(0.14, 0.2, BR, { at: [0, 0.22, 0], n: 7 }).ring(0.2, 0.03, BD, { rot: [1.57, 0, 0], n: 12, k: 4 }).ball(0.12, '#ff3aa0', { at: [0, 0.02, -0.12], glow: 2, d: 1 })))
  // Lector: tall, thin, dark teal. Its head is an open book with one great lens in it.
  const TE = '#0f8f86', TD = '#0a4a50'
  limbs(B, 'lec', TD, '#3f7f7c', { u: 0.075, l: 0.065, foot: '#08282c' })
  pair(B, 'lec.torso', (s) => { s.cone(0.4, 1.0, TD, { at: [0, -0.2, 0], n: 7, open: true }).ball(0.29, TE, { at: [0, 0.32, 0], scale: [1.1, 1.15, 0.8], d: 1 }).box(0.62, 0.12, 0.2, '#e8dcc0', { at: [0, 0.52, 0], r: 0.03 }).box(0.1, 0.9, 0.05, '#e8dcc0', { at: [0, 0, -0.29], rot: [-0.13, 0, 0], r: 0.01 }) }, (s) => { gash(s, 0.1, 0.32, -0.22, 0.15); gash(s, -0.1, -0.02, -0.27, 0.11) })
  pair(B, 'lec.head', (s, t) => { s.cyl(0.07, 0.09, 0.24, '#3f7f7c', { at: [0, 0.06, 0], n: 7 }); for (const q of [-1, 1]) if (!t || q < 0) s.box(0.34, 0.5, 0.05, '#e8dcc0', { at: [q * 0.17, 0.42, 0.02], rot: [0, q * 0.45, 0], r: 0.01 }).box(0.37, 0.56, 0.04, TD, { at: [q * 0.18, 0.42, 0.07], rot: [0, q * 0.45, 0], r: 0.01 }) }, (s) => gash(s, 0.1, 0.35, 0.02, 0.15))
  B.define('lec.lens', shape((s) => s.cyl(0.19, 0.22, 0.16, '#d9a441', { rot: [Math.PI / 2, 0, 0], n: 14 }).cyl(0.15, 0.15, 0.18, '#ff3aa0', { at: [0, 0, -0.01], rot: [Math.PI / 2, 0, 0], n: 14, glow: 1.6 }).cyl(0.06, 0.06, 0.2, '#ffffff', { at: [0, 0, -0.01], rot: [Math.PI / 2, 0, 0], n: 8, glow: 2 })))
  // Seraph: pale gold body, crimson wings, a halo of blades.
  const GO = '#f2d489', CR = '#d41f3c'
  pair(B, 'ser.torso', (s) => { s.ball(0.3, GO, { at: [0, 0.95, 0], scale: [1, 1.25, 0.85], d: 1 }).cone(0.26, 0.95, '#fff4dc', { at: [0, 0.35, 0.04], rot: [Math.PI + 0.15, 0, 0], n: 7 }).ball(0.13, '#ff3aa0', { at: [0, 1.0, -0.22], d: 1, glow: 1.8 }) }, (s) => { gash(s, 0.12, 0.9, -0.22, 0.16); gash(s, -0.12, 0.62, -0.18, 0.12) })
  pair(B, 'ser.head', (s) => { s.ball(0.19, '#fff4dc', { at: [0, 0.02, 0], scale: [0.9, 1.15, 1], d: 1 }).cone(0.09, 0.3, GO, { at: [0, -0.03, -0.24], rot: [-1.75, 0, 0], n: 5 }); eyes(s, 0.05, -0.15, 0.08, 0.034, '#1a0d14', 1) }, (s) => gash(s, 0.08, 0.08, -0.1, 0.1))
  B.define('ser.halo', shape((s) => { s.ring(0.33, 0.03, '#ffd21f', { n: 20, k: 4, glow: 1.6 }); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; s.cone(0.03, 0.16, '#ffd21f', { at: [Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0], rot: [0, 0, a - 1.57], n: 4, glow: 1.6 }) } }))
  pair(B, 'ser.wing', (s, t) => { for (let i = 0; i < (t ? 3 : 6); i++) s.box(0.17, 0.95 - i * 0.07, 0.035, i % 2 ? CR : '#8f1228', { at: [0.28 + i * 0.2, -0.28 + i * 0.09, i * 0.012], rot: [0, 0, 0.28 + i * 0.1], r: 0.015 }); s.cyl(0.05, 0.07, t ? 0.7 : 1.35, GO, { at: [t ? 0.36 : 0.66, 0.2, 0], rot: [0, 0, -1.35], n: 6 }) }, (s) => { gash(s, 0.62, 0.05, -0.05, 0.13); gash(s, 0.3, 0.12, -0.04, 0.1) })
  // Deacon: indigo pillar with a lantern crozier and a mitre as tall as its torso.
  const IN = '#2c3fb8', IL = '#6f86ff'
  limbs(B, 'dea', IN, '#9aa4d8', { u: 0.1, l: 0.085, foot: '#0c1236' })
  pair(B, 'dea.torso', (s) => { s.cone(0.48, 1.35, IN, { at: [0, -0.3, 0], n: 9, open: true }).ball(0.37, IN, { at: [0, 0.4, 0], scale: [1.15, 1.1, 0.85], d: 1 }).box(0.24, 1.3, 0.06, '#f0e8d0', { at: [0, -0.1, -0.35], rot: [-0.1, 0, 0], r: 0.01 }).box(0.13, 0.13, 0.08, IL, { at: [0, 0.3, -0.38], rot: [0, 0, 0.785], r: 0.01, glow: 1.6 }).ring(0.36, 0.07, '#f0e8d0', { at: [0, 0.66, 0], rot: [1.57, 0, 0], n: 14, k: 4 }) }, (s) => { gash(s, 0.16, 0.4, -0.29, 0.18); gash(s, -0.14, -0.1, -0.36, 0.13) })
  pair(B, 'dea.head', (s, t) => { s.ball(0.2, '#9aa4d8', { at: [0, 0.12, 0], scale: [0.9, 1.15, 1], d: 1 }); eyes(s, 0.14, -0.17, 0.075, 0.032, '#ffffff', 1.7); for (const q of t ? [-1] : [-1, 1]) s.cone(0.24, 0.78, '#f0e8d0', { at: [0, 0.62, q * 0.07], rot: [q * 0.08, Math.PI / 4, 0], scale: [1.05, 1, 0.42], n: 4 }); s.box(0.42, 0.09, 0.32, IL, { at: [0, 0.29, 0], r: 0.02, glow: 1.4 }) }, (s) => gash(s, -0.08, 0.36, -0.1, 0.13))
  B.define('dea.staff', shape((s) => s.cyl(0.03, 0.03, 1.95, '#d9a441', { at: [0, -0.1, 0], n: 6 }).ring(0.22, 0.045, '#d9a441', { at: [0, 1.08, 0], n: 16, k: 4 }).ball(0.13, IL, { at: [0, 1.08, 0], glow: 2.2, d: 1 })))
  B.define('ward', shape((s) => s.ball(1, '#ffffff', { d: 2 })), 'ward')
  // Martyr: scarlet, bound in fuse-cord, a keg for a chest.
  const SC = '#ff4a1c'
  limbs(B, 'mar', '#a8240f', '#d8a088', { foot: '#2a1f2c' })
  pair(B, 'mar.torso', (s) => { s.cyl(0.34, 0.3, 0.6, SC, { at: [0, 0.24, 0], n: 10 }).ring(0.33, 0.045, '#2a1f2c', { at: [0, 0.08, 0], rot: [1.57, 0, 0], n: 12, k: 4 }).ring(0.35, 0.045, '#2a1f2c', { at: [0, 0.42, 0], rot: [1.57, 0, 0], n: 12, k: 4 }).cone(0.34, 0.4, '#a8240f', { at: [0, -0.16, 0], n: 8, open: true }) })
  B.define('mar.core', shape((s) => s.ball(0.17, '#ffffff', { at: [0, 0.25, -0.24], glow: 2, d: 1 })), 'glow')
  pair(B, 'mar.head', (s) => { s.ball(0.2, '#d8a088', { at: [0, 0.13, 0], d: 1 }).cyl(0.21, 0.21, 0.13, '#2a1f2c', { at: [0, 0.16, 0], n: 9 }).ball(0.09, '#2a0d10', { at: [0, 0.03, -0.17], d: 1 }).cyl(0.02, 0.02, 0.3, '#d9a441', { at: [0, 0.42, 0], rot: [0.3, 0, 0], n: 5 }) })
  // Bellringer: verdigris giant under a bell for a hood, swinging another by its chain.
  const VG = '#2f9a7a', VL = '#66d0a8', VK = '#173d38'
  limbs(B, 'bel', VK, '#7f9a86', { u: 0.13, l: 0.12, foot: '#1c1524' })
  pair(B, 'bel.torso', (s) => { s.ball(0.42, VK, { at: [0, 0.3, 0], scale: [1.15, 1.1, 0.95], d: 1 }).cone(0.42, 0.6, '#4a3a2c', { at: [0, -0.14, 0], n: 8, open: true }).ring(0.4, 0.05, '#d9a441', { at: [0, 0.02, 0], rot: [1.57, 0, 0], n: 14, k: 4 }) }, (s) => { gash(s, 0.12, 0.36, -0.36, 0.17); gash(s, -0.18, 0.12, -0.34, 0.13) })
  B.define('bel.plateF', shape((s) => { s.box(0.74, 0.62, 0.12, VG, { at: [0, 0.32, -0.42], r: 0.05 }).box(0.24, 0.66, 0.14, VL, { at: [0, 0.32, -0.45], r: 0.03 }); for (const q of [-1, 1]) for (const y of [0.1, 0.54]) s.ball(0.04, '#d9a441', { at: [q * 0.29, y, -0.49], d: 1 }) })); B.define('bel.plateB', shape((s) => s.box(0.74, 0.66, 0.12, VG, { at: [0, 0.34, 0.42], r: 0.05 }).box(0.1, 0.7, 0.16, VL, { at: [0, 0.34, 0.44], r: 0.02 })))
  pair(B, 'bel.head', (s, t) => { s.cyl(0.27, 0.13, 0.34, VG, { at: [0, 0.22, 0], n: 12 }).ring(0.27, 0.035, '#d9a441', { at: [0, 0.07, 0], rot: [1.57, 0, 0], n: 16, k: 4 }).ball(0.1, VL, { at: [0, 0.42, 0], d: 1 }).ball(0.17, '#0e0b14', { at: [0, 0.05, 0], d: 1 }); eyes(s, 0.045, -0.15, 0.065, 0.03, '#ffe14a', 2.4); if (!t) s.box(0.05, 0.3, 0.05, VL, { at: [0, 0.2, -0.22], rot: [-0.35, 0, 0], r: 0.01 }) }, (s) => gash(s, 0.12, 0.2, -0.14, 0.12))
  B.define('bel.bell', shape((s) => s.cyl(0.42, 0.24, 0.5, '#d9a441', { n: 14 }).cyl(0.24, 0.1, 0.16, '#d9a441', { at: [0, 0.32, 0], n: 14 }).ring(0.43, 0.05, '#f0c868', { at: [0, -0.24, 0], rot: [1.57, 0, 0], n: 18, k: 4 }).ball(0.12, IR, { at: [0, -0.28, 0], d: 1 })))
  // The Bellfounder: a soot-black smith with a bell for a helm and a barred furnace in its belly.
  const SO = '#4a3f55', S2 = '#6d5f7a', GD = '#e0a83c', EM = '#a8324e'
  limbs(B, 'fou', SO, EM, { u: 0.15, l: 0.14, foot: '#1c1524' })
  pair(B, 'fou.torso', (s) => { s.ball(0.47, SO, { at: [0, 0.34, 0.02], scale: [1.2, 1.05, 0.95], d: 1 }).cone(0.46, 0.7, '#5a3b2e', { at: [0, -0.18, 0], n: 9, open: true }).ring(0.46, 0.055, GD, { at: [0, 0.04, 0], rot: [1.57, 0, 0], n: 18, k: 4 }).ring(0.25, 0.05, GD, { at: [0, 0.18, -0.4], n: 16, k: 4 }); for (const q of [-1, 1]) { s.ball(0.23, S2, { at: [q * 0.5, 0.58, 0], d: 1 }); for (let i = 0; i < 3; i++) s.cone(0.05, 0.24, GD, { at: [q * (0.42 + i * 0.1), 0.8 - i * 0.05, 0], rot: [0, 0, -q * 0.35 * i], n: 5 }) } }, (s) => gash(s, 0.2, 0.5, -0.36, 0.14))
  B.define('fou.fire', shape((s) => s.cyl(0.22, 0.22, 0.08, '#fff0c0', { at: [0, 0.18, -0.4], rot: [Math.PI / 2, 0, 0], n: 16, glow: 1 })), 'glow')
  B.define('fou.door', shape((s) => { for (let i = -2; i <= 2; i++) s.box(0.04, Math.sqrt(0.0484 - (i * 0.085) ** 2) * 2, 0.05, '#1c1524', { at: [i * 0.085, 0, 0], r: 0.008 }); s.box(0.4, 0.05, 0.06, '#1c1524', { r: 0.01 }) }))
  pair(B, 'fou.head', (s) => { s.cyl(0.3, 0.15, 0.4, GD, { at: [0, 0.24, 0], n: 14 }).ring(0.3, 0.04, '#f5cf7a', { at: [0, 0.05, 0], rot: [1.57, 0, 0], n: 18, k: 4 }).cyl(0.15, 0.08, 0.1, GD, { at: [0, 0.48, 0], n: 14 }).ball(0.19, '#120d18', { at: [0, 0.04, 0], d: 1 }); eyes(s, 0.02, -0.17, 0.075, 0.036, '#ff5a2a', 2.6); for (const q of [-1, 1]) s.cone(0.07, 0.5, S2, { at: [q * 0.33, 0.36, 0], rot: [0, 0, -q * 0.6], n: 6 }); for (let i = 0; i < 5; i++) s.box(0.03, 0.26 - Math.abs(i - 2) * 0.05, 0.03, '#8a7a92', { at: [(i - 2) * 0.07, -0.18, -0.16], r: 0.005 }) }, (s) => gash(s, 0.1, 0.3, -0.16, 0.1))
  B.define('fou.hammer', shape((s) => s.cyl(0.035, 0.035, 1.5, '#5a3b2e', { at: [0, -0.5, 0], n: 6 }).box(0.7, 0.42, 0.42, '#7d7488', { at: [0, -1.25, 0], r: 0.05 }).box(0.09, 0.5, 0.5, GD, { at: [0.3, -1.25, 0], r: 0.02 }).box(0.09, 0.5, 0.5, GD, { at: [-0.3, -1.25, 0], r: 0.02 })))
  // The Mother Engine: a cathedral-sized saint of black iron, porcelain face, pipes for a crown, a heart behind shutters.
  const BI = '#3d3a4c', B2 = '#59556b', PO = '#f4ead6', CR2 = '#d41f3c'
  B.define('mot.skirt', shape((s) => { s.cone(3.9, 5.4, BI, { at: [0, 2.2, 0], n: 14, open: true }); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; s.box(0.22, 4.4, 0.3, i % 2 ? B2 : GD, { at: [Math.cos(a) * 2.75, 1.9, Math.sin(a) * 2.75], rot: [Math.sin(a) * -0.62, 0, Math.cos(a) * 0.62], r: 0.04 }) } for (const [y, r] of [[0.25, 3.8], [1.9, 2.75], [3.4, 1.8]]) s.ring(r, 0.18, GD, { at: [0, y, 0], rot: [1.57, 0, 0], n: 28, k: 5 }) }))
  B.define('mot.torso', shape((s) => { s.ball(2, BI, { at: [0, 5.5, 0], scale: [1.12, 1.1, 0.95], d: 2 }).ball(1.1, B2, { at: [1.7, 7, 0], d: 1 }).ball(1.1, B2, { at: [-1.7, 7, 0], d: 1 }).cyl(0.7, 0.55, 1.6, B2, { at: [0, 7.7, 0], n: 10 }).ring(1.08, 0.2, GD, { at: [0, 5.7, -1.78], n: 24, k: 5 }); for (const q of [-1, 1]) for (let i = 0; i < 4; i++) s.box(1.1, 0.12, 0.2, GD, { at: [q * 1.35, 4.6 + i * 0.62, -1.35], rot: [0, q * -0.7, q * 0.28], r: 0.03 }) }))
  B.define('mot.heart', shape((s) => { s.ball(0.72, CR2, { scale: [0.95, 1.1, 0.7], d: 2 }); for (const [x, y] of [[0.3, 0.7], [-0.25, 0.75], [0, 0.85]]) s.cyl(0.13, 0.13, 0.5, '#7a1226', { at: [x, y, 0.1], n: 7 }) }))
  B.define('mot.shutter', shape((s) => { s.box(0.98, 1.9, 0.14, B2, { at: [0.5, 0, 0], r: 0.04 }); for (let i = 0; i < 4; i++) s.box(0.8, 0.09, 0.2, GD, { at: [0.5, -0.66 + i * 0.44, -0.02], r: 0.02 }) }))
  pair(B, 'mot.head', (s) => { s.ball(0.95, PO, { at: [0, 0.35, 0], scale: [0.85, 1.15, 0.9], d: 2 }).ball(1, BI, { at: [0, 0.6, 0.32], scale: [1.1, 1.2, 1], d: 1 }).box(0.09, 0.62, 0.12, PO, { at: [0, 0.2, -0.86], r: 0.03 }).box(0.34, 0.07, 0.08, '#7a1226', { at: [0, -0.3, -0.72], r: 0.02 }); for (const q of [-1, 1]) { s.ball(0.19, '#140d18', { at: [q * 0.34, 0.42, -0.72], scale: [1.2, 0.7, 0.6], d: 1 }).ball(0.08, '#ff3aa0', { at: [q * 0.34, 0.42, -0.82], glow: 2.4, d: 1 }).box(0.05, 0.75, 0.05, '#140d18', { at: [q * 0.34, -0.02, -0.74], rot: [0.16, 0, 0], r: 0.01 }) } for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.5, L = 2.1 - Math.abs(i - 4) * 0.16; s.cyl(0.14, 0.14, L, GD, { at: [Math.sin(a) * (0.9 + L / 2), 0.6 + Math.cos(a) * (0.9 + L / 2), 0.45], rot: [0, 0, -a], n: 7 }) } }, (s) => gash(s, 0.3, 0.7, -0.6, 0.3))
  pair(B, 'mot.arm', (s, t) => { s.cyl(0.42, 0.5, 2.4, BI, { at: [1.1, 0, 0], rot: [0, 0, Math.PI / 2], n: 9 }).ball(0.8, B2, { at: [2.3, 0, 0], d: 1 }).cyl(0.75, 0.62, 2.3, BI, { at: [2.3, 1, -0.5], rot: [-0.55, 0, 0], n: 12 }).ring(0.72, 0.13, GD, { at: [2.3, 1.95, -1.1], rot: [1.02, 0, 0], n: 20, k: 5 }).cyl(0.5, 0.5, 0.1, '#ff3aa0', { at: [2.3, 1.95, -1.1], rot: [-0.55, 0, 0], n: 14, glow: t ? 0.6 : 1.5 }) }, (s) => { gash(s, 1.2, 0.35, -0.3, 0.34); gash(s, 2.4, 0.6, -0.8, 0.4) })
  pair(B, 'mot.gun', (s, t) => { s.cyl(0.36, 0.42, 2.2, BI, { at: [1, 0, 0], rot: [0, 0, Math.PI / 2], n: 9 }).ball(0.72, B2, { at: [2.1, 0, 0], d: 1 }); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU, X = 2.1 + Math.cos(a) * 0.34, Y = Math.sin(a) * 0.34; s.cyl(0.2, 0.2, 1.7, B2, { at: [X, Y, -0.95], rot: [Math.PI / 2, 0, 0], n: 8 }).cyl(0.14, 0.14, 0.1, '#ff3aa0', { at: [X, Y, -1.8], rot: [Math.PI / 2, 0, 0], n: 8, glow: t ? 0.6 : 1.5 }) } s.ring(0.6, 0.11, GD, { at: [2.1, 0, -1], n: 18, k: 4 }) }, (s) => { gash(s, 1, 0.3, -0.25, 0.3); gash(s, 2.1, 0.5, -0.4, 0.36) })
  mirror(B, 'mot.arm'); mirror(B, 'mot.gun')
}

const POSE = {
  penitent(r) {
    const e = r.e, a = act(e), run = 0.32
    human(r, 'pen', 1, { lean: run + a.h * 0.5 - a.w * 0.25, twist: a.w * 0.5 - a.h * 1.1, head: [-0.1, Math.sin(r.t * 9 + e.id) * 0.12, Math.sin(r.t * 5 + e.id) * 0.15], armR: a.name ? [0.6 + a.w * 1.9 - a.h * 1.9, 0.25, 0.5 - a.h * 0.4] : [0.55, 0.1, 0.8], armL: [0.9, 0.2, 0.7], ...limp(r) })
  },
  cantor(r) {
    const e = r.e, a = act(e), th = a.name === 'throw' || a.name === 'volley', main = r.gone('armR') ? 'armL' : 'armR', up = [2.5 * a.w - a.h * 2.1, 0.35, 0.9 - a.h * 0.7], idle = [0.5 + Math.sin(r.t * 3 + e.id) * 0.1, 0.35, 1.1]
    human(r, 'can', 1.14, { lean: 0.1 + a.h * 0.4 - a.w * 0.12, twist: th ? (main === 'armR' ? 1 : -1) * (a.w * 0.6 - a.h * 1.2) : 0, head: [-a.w * 0.35, 0, 0], armR: th && main === 'armR' ? up : a.name === 'bite' ? [1.5, 0.4, 0.4] : idle, armL: th && main === 'armL' ? up : a.name === 'bite' ? [1.5, 0.4, 0.4] : idle, ...limp(r) })
    if (th && a.w > 0 && a.h === 0 && r[main]) { const p = posOf(r[main], 0, -0.5, 0); r.B.put('shot.orb', J(null, ...p, 0, 0, 0, 0.1 + a.w * 0.2)); r.spark = p }
  },
  ratchet(r) {
    const e = r.e, a = act(e), air = e.mem.air && !e.grounded, claw = a.name === 'claw' ? Math.sin(Math.min(1, a.t / 0.6) * TAU * 1.5) : 0
    const T = human(r, 'rat', 0.95, { lean: 0.75 + a.w * (a.name === 'pounce' && !air ? 0.35 : 0), crouch: a.name === 'pounce' && !air ? 0.9 * a.w : 0.35, head: [0.2, Math.sin(r.t * 7 + e.id) * 0.1, 0], armR: air ? [2.5, 0.5, 0.2] : [1.0 + claw * 0.9, 0.3, 0.6], armL: air ? [2.5, 0.5, 0.2] : [1.0 - claw * 0.9, 0.3, 0.6], swing: 0.5, ...limp(r) }, { neck: 0.3, neckZ: -0.42, shoulder: 0.26, wide: 0.34, step: 1.5, leg: 0.5 })
    r.put('torso', 'rat.key', J(T, 0, 0.3, 0.3, 0.5, 0, r.t * (a.name === 'pounce' ? 16 : 3)))
  },
  censer(r) {
    const e = r.e, a = act(e), lob = a.name === 'lob', br = a.name === 'breathe', main = r.gone('armR') ? 'armL' : 'armR', up = [2.7 * a.w - a.h * 2.2, 0.3, 0.3], puff = br ? 1 + Math.sin(r.t * 40) * 0.03 : 1 + Math.sin(r.t * 2 + e.id) * 0.015
    const T = human(r, 'cen', 1.2 * puff, { lean: 0.12 - a.w * (br ? 0.35 : 0.15) + a.h * 0.4, twist: lob ? (main === 'armR' ? 1 : -1) * (a.w * 0.5 - a.h) : 0, head: [br ? -0.2 : 0, 0, 0], sway: Math.sin(e.stride * 1.6) * 0.09, armR: lob && main === 'armR' ? up : [0.35, 0.35, 0.7], armL: lob && main === 'armL' ? up : [0.35, 0.35, 0.7], swing: 0.5, ...limp(r) }, { neck: 0.86, shoulder: 0.56, wide: 0.52, hips: 0.21, step: 0.9 })
    if (!r.gone('tank')) r.put('tank', 'cen.tank', J(T, 0, 0.55, 0.6, 0.1, 0, 0, 1.15 + (br ? a.w * 0.1 : 0)))
    if (lob && r[main] && a.h === 0) B_put(r, 'cen.pot', J(r[main], 0, -0.62 + a.w * 0.05, 0, 0, 0, r.t * 6, 1.1)); else if (r[main]) { const p = posOf(r[main], 0, -0.42, 0); B_put(r, 'cen.pot', J(null, p[0], p[1] - 0.42, p[2], Math.sin(r.t * 3 + e.id) * 0.3, 0, Math.sin(r.t * 2.3) * 0.3)); r.B.put('rod', limb([p[0], p[1] - 0.2, p[2]], p, 0.03)) }
    if (br && a.t > a.w * 0.5) r.spark = posOf(T, 0, 0.98, -0.5)
  },
  lector(r) {
    const e = r.e, a = act(e), sn = a.name === 'snipe', T = human(r, 'lec', 1.22, { lean: sn ? 0.05 : 0.12, head: [0, 0, sn ? 0 : Math.sin(r.t * 0.9 + e.id) * 0.2], armR: a.name === 'jab' ? [1.7 * a.w - a.h * 0.6, 0.2, 0.3] : sn ? [1.5, 0.75, 1.2] : [0.5, 0.2, 1.2], armL: sn ? [1.5, 0.75, 1.2] : [0.5, 0.2, 1.2], ...limp(r) }, { leg: 0.47 })
    if (!r.gone('lens') && r.at?.head) r.put('lens', 'lec.lens', J(r.at.head, 0, 0.42, -0.12, 0, 0, sn ? r.t * 4 : 0, sn ? 1 + a.w * 0.35 : 1))
    void T
    if (sn && e.act.fired === 0 && e.mem.dir && !r.gone('lens')) { const o = toWorld(e, [0, 2.02, 0.42]); r.aim = { from: o, dir: e.mem.dir, k: e.act.t / e.act.a.wind } }
  },
  seraph(r) {
    const e = r.e, a = act(e), down = r.gone('wingL') || r.gone('wingR'), dive = a.name === 'stoop' && e.act.fired, flap = Math.sin(r.t * (dive ? 0 : 8.5) + e.id) * (dive ? 0 : 0.55), bank = Math.max(-0.5, Math.min(0.5, (e.vel[0] * Math.cos(e.yaw) - e.vel[2] * Math.sin(e.yaw)) * -0.05))
    const T = J(r.root, 0, down ? -0.25 : Math.sin(r.t * 8.5 + e.id) * -0.07, 0, down ? -0.7 : dive ? -1.1 : -0.15 - a.w * 0.2, 0, bank + (r.dying ? 0.6 : 0))
    r.put('torso', 'ser.torso', T); const N = J(T, 0, 1.43, -0.1, down ? 0.6 : dive ? 0.9 : 0.1)
    if (r.gone('head')) r.stump('head', N); else { r.put('head', 'ser.head', N); r.put('head', 'ser.halo', J(N, 0, 0.1, 0.2, 0, 0, r.t * 1.4)) }
    for (const [id, q] of [['wingR', 1], ['wingL', -1]]) { const W = J(T, q * 0.24, 1.12, 0.14, 0, q * (dive ? 0.9 : 0.25), q * (dive ? -0.6 : flap + 0.15), q, 1, 1); if (r.gone(id)) r.stump(id, J(T, q * 0.24, 1.12, 0.14, 0, 0, -q * 1.3), 1.1); else r.put(id, 'ser.wing', J(T, q * 0.24, 1.12, 0.14, 0, q > 0 ? -(dive ? 0.9 : 0.25) : Math.PI + (dive ? 0.9 : 0.25), (dive ? -0.6 : flap + 0.15)), undefined); void W }
    if (a.name === 'fan' && a.w > 0 && a.h === 0) { const p = posOf(T, 0, 1.0, -0.42); r.B.put('shot.orb', J(null, ...p, 0, 0, 0, 0.08 + a.w * 0.2)); r.spark = p }
  },
  deacon(r) {
    const e = r.e, a = act(e), T = human(r, 'dea', 1.36, { lean: 0.04, twist: a.w * 0.2, head: [0, 0, 0], armR: [0.95 + a.w * 1.3 - a.h * 1.2, 0.28, 0.75], armL: [1.0 + Math.sin(r.t * 1.7) * 0.15, 0.55, 0.9], swing: 0.2, ...limp(r) }, { leg: 0.46 })
    void T
    if (r.armR) { const p = posOf(r.armR, 0, -0.42, 0), S = J(null, p[0], p[1] + 0.2, p[2], 0, e.yaw, 0, 1.15); r.put('armR', 'dea.staff', S); if (a.w > 0 && a.h === 0) { const o = posOf(S, 0, 1.08, 0); r.B.put('shot.orb', J(null, ...o, 0, 0, 0, 0.1 + a.w * 0.3)); r.spark = o } }
  },
  martyr(r) {
    const e = r.e, a = act(e), near = a.name ? 1 : 0, hot = 0.5 + 0.5 * Math.sin(r.t * (near ? 60 : 14)), T = human(r, 'mar', 0.98, { lean: 0.3 - a.w * 0.5, head: [-0.4, Math.sin(r.t * 13) * 0.2, 0], armR: near ? [2.6, 0.7, 0.2] : [2.2 + Math.sin(r.t * 15) * 0.3, 0.5, 0.4], armL: near ? [2.6, 0.7, 0.2] : [2.2 - Math.sin(r.t * 15) * 0.3, 0.5, 0.4], swing: 0.2, ...(e.mem.kicked ? { armR: [1, 1.3, 0], armL: [1, 1.3, 0], lean: -0.6 } : limp(r)) }, {})
    const k = 1 + a.w * 0.8; r.B.put('mar.core', J(T, 0, 0, 0), [1 + hot * k, 0.5 + hot * 0.6 * k, 0.2 + hot * 0.3 * k]); r.fuse = posOf(r.at.head ?? T, 0, 0.6, 0)
  },
  bellringer(r) {
    const e = r.e, a = act(e), sl = a.name === 'slam', ch = a.name === 'charge', run = ch && e.act.fired
    const T = human(r, 'bel', 1.86, { lean: (run ? 0.75 : 0.18) + (sl ? a.h * 0.7 - a.w * 0.35 : 0), crouch: sl ? a.h * 0.6 : ch ? 0.4 : 0.1, head: [run ? 0.2 : 0, 0, 0], sway: Math.sin(e.stride * 0.9) * 0.05, armR: sl ? [2.9 * a.w - a.h * 2.4, 0.2, 0.2] : a.name === 'toll' ? [1.6, 0.9, 0.1] : ch ? [0.9, 0.5, 1.2] : [0.3, 0.25, 0.35], armL: sl ? [2.9 * a.w - a.h * 2.4, 0.2, 0.2] : ch ? [1.4, 0.3, 1.4] : [0.35, 0.3, 0.5], swing: 0.45, ...limp(r) }, { hips: 0.2, wide: 0.46, shoulder: 0.54, neck: 0.62, step: 1.0, body: 1.8 })
    for (const id of ['plateF', 'plateB']) if (!r.gone(id)) r.put(id, 'bel.' + id, J(T, 0, 0, 0, 0, 0, 0, 1.86), r.torn(id) ? [0.55, 0.55, 0.6] : undefined)
    const h = r.armR ?? r.armL; if (h) { const p = posOf(h, 0, -0.45, 0), tl = a.name === 'toll', sw = tl ? Math.sin(r.t * 16) * 0.9 : Math.sin(r.t * 1.8 + e.id) * 0.2, up = sl && a.h === 0 ? a.w : 0, q = [p[0], p[1] - (1 - up * 2) * 0.75, p[2]]; r.put('armR', 'bel.bell', J(null, q[0], q[1], q[2], sw, e.yaw, up * Math.PI, 1.35)); r.B.put('rod', limb(q, p, 0.05)) }
  },
  bellfounder(r) {
    const e = r.e, a = act(e), sl = a.name === 'slam', po = a.name === 'pour', to = a.name === 'toss', va = a.name === 'vault', S = 2.9, air = e.mem.air && !e.grounded
    const T = human(r, 'fou', S, { lean: 0.12 + (sl ? a.h * 0.6 - a.w * 0.3 : po ? -a.w * 0.35 : va ? a.w * 0.5 : 0), crouch: va && !air ? 0.8 * a.w : sl ? a.h * 0.5 : 0.08, twist: to ? a.w * 0.5 - a.h : 0, head: [po ? -0.3 * a.w : 0, 0, 0], sway: Math.sin(e.stride * 0.6) * 0.05, armR: sl || air ? [2.9 * (air ? 1 : a.w) - a.h * 2.4, 0.15, 0.25] : [0.45, 0.35, 0.5], armL: sl || air ? [2.9 * (air ? 1 : a.w) - a.h * 2.4, 0.15, 0.25] : to ? [2.8 * a.w - a.h * 1.6, 0.2, 0.2] : po ? [0.2, 1.1, 0.5] : [0.4, 0.4, 0.6], swing: 0.4, ...limp(r) }, { hips: 0.2, wide: 0.52, shoulder: 0.56, neck: 0.68, step: 1.0, arm: 0.4, body: S })
    const open = po && e.act.t > 0.35 && e.act.t < 2.8 ? 1 : 0, hot = open ? 3 : 0.7 + Math.sin(r.t * 3) * 0.15; r.B.put('fou.fire', J(T, 0, 0, 0, 0, 0, 0, S), [2.2 * hot, 0.75 * hot, 0.2 * hot])
    const D = J(T, open ? -0.3 * S : 0, 0.18 * S, (open ? -0.52 : -0.44) * S, 0, open ? -1.9 : 0, 0, S); r.put('torso', 'fou.door', D); if (open) r.spark = posOf(T, 0, 0.18 * S, -0.6 * S)
    if (r.armR) r.put('armR', 'fou.hammer', J(r.armR, 0, -0.42, 0, -1.9 + (sl ? a.w * 1.2 : 0), 0, 0, 1.75)); if (r.armL && to && a.h === 0) { const p = posOf(r.armL, 0, -0.7, 0); r.B.put('bel.bell', J(null, p[0], p[1], p[2], Math.sin(r.t * 12) * 0.4, e.yaw, 0, 1.5)) }
  },
  mother(r) {
    const e = r.e, a = act(e), m = e.mem, breath = Math.sin(r.t * 1.6) * 0.5, open = sat((m.open ?? 0) * 3) || 0, R = r.root, T = J(R, 0, breath * 0.05, 0, a.name === 'mortar' ? 0.08 * a.w : 0, Math.sin(r.t * 0.7) * 0.03, 0)
    r.put('skirt', 'mot.skirt', J(R, 0, 0, 0)); r.put('torso', 'mot.torso', T)
    const beat = 1 + Math.max(0, Math.sin(r.t * (6 + e.phase * 3))) * 0.12, H = J(T, 0, 5.7, -1.62 - open * 0.25, 0, 0, 0, beat); r.put('heart', 'mot.heart', H, open ? [2.2, 1.4, 1.5] : [0.8, 0.8, 0.8])
    for (const q of [-1, 1]) r.put('torso', 'mot.shutter', J(T, q * 0.98, 5.7, -1.86, 0, q > 0 ? Math.PI - open * -1.9 : open * -1.9, 0, 1))
    r.put('head', 'mot.head', J(T, 0, 8.95, -0.35, a.name === 'sweep' ? 0.3 * a.w : Math.sin(r.t * 0.9) * 0.05, Math.sin(r.t * 0.5) * 0.12, Math.sin(r.t * 0.63) * 0.08))
    for (const [id, k, y, q] of [['armR', 'mot.arm', 7.1, 1], ['armL', 'mot.arm', 7.1, -1], ['gunR', 'mot.gun', 4.2, 1], ['gunL', 'mot.gun', 4.2, -1]]) {
      const kick = (k === 'mot.arm' && a.name === 'mortar') || (k === 'mot.gun' && a.name === 'fan') ? a.w * 0.25 + Math.sin(r.t * 30) * 0.03 * a.w : 0, M = J(T, q * 1.6, y, -0.2, kick, 0, Math.sin(r.t * 1.3 + q + y) * 0.05)
      if (r.gone(id)) r.stump(id, J(T, q * 1.9, y, -0.2, 0, 0, -q * 1.57), 2.6); else r.put(id, q > 0 ? k : k + 'L', M)
    }
    if (open && Math.random() < 0.5) r.spark = posOf(T, 0, 5.7, -2.4)
    r.beam = m.beam
  },
}
// Flinching, staggering and falling over change any pose the same way.
export function limp(r) {
  const e = r.e
  if (r.dying) return { lean: 0.2, armR: [2.2, 0.8, 0.4], armL: [2.0, 0.9, 0.5], head: [0.5, 0.4, 0] }
  if (e.pin) return { lean: -0.1, armR: [1.4, 1.2, 0.2], armL: [1.3, 1.2, 0.3], head: [0.6, 0, 0.3], swing: 0 }
  if (e.stagger > 0) return { lean: 0.55 + Math.sin(r.t * 5) * 0.12, sway: Math.sin(r.t * 3.1) * 0.25, crouch: 0.6, armR: [0.25, 0.25, 0.3], armL: [0.2, 0.3, 0.3], head: [0.5, Math.sin(r.t * 4) * 0.4, 0] }
  if (e.stun > 0) return { lean: -0.35, armR: [0.7, 0.9, 0.6], armL: [0.6, 1, 0.6], head: [-0.5, 0, 0.2] }
  return {}
}
export { POSE }

export function drawFoe(B, e, t, dt = 0) { const r = new Rig(B, e, t); r.dt = dt; (POSE[e.type] ?? POSE.penitent)(r); r.done(); return r }
// A body falling over: k runs 0..1 while it topples, then it lies still and sinks.
export function drawBody(B, b, t) {
  const e = b.e, r = new Rig(B, e, t, 1), k = ease(sat(b.t / 0.42)), sink = Math.max(0, b.t - b.life + 1.2) * 0.7
  r.root = J(J(null, e.pos[0], b.y - sink, e.pos[2], 0, b.yaw), 0, k * 0.16, 0, k * 1.45, b.twist * k, 0)
  r.tint = undefined; (POSE[e.type] ?? POSE.penitent)(r); r.done()
}
