import { Chain, LEG, along, ear, face, hand, limb, mid, shoe, trunk, turn, wraps } from '../body.js'
import { MAT, curve, shade } from '../ink.js'

const PANT = [[0, 1.5, 1.6], [0.4, 1.5, 1.45], [0.9, 1.15, 1.1], [1.3, 1.1, 1.2], [1.75, 0.95, 1], [2, 0.8, 0.8]], BIG = [[0, 1.1, 1.15], [0.3, 1.16, 1.24], [0.7, 0.86, 0.84], [0.95, 0.72, 0.7], [1.3, 1.12, 1.02], [1.7, 0.86, 0.8], [2, 0.66, 0.66]]
const BODY = [[0, 25, 25], [0.2, 27, 28], [0.45, 26, 29], [0.75, 35, 32], [0.93, 34, 26], [1, 24, 15]]
export default {
  palettes: [
    { skin: '#b06a42', hair: '#241820', tie: '#f0b43a', apron: '#a8371f', shirt: '#e6d8bf', pant: '#3a3038', boot: '#4a2f24', glove: '#5c3a2a', bell: '#8b95a3', brass: '#e0a53a', aura: '#ffb347' },
    { skin: '#e2b08c', hair: '#b8401f', tie: '#dfe7ee', apron: '#24486e', shirt: '#d5dde6', pant: '#2b2f3d', boot: '#22242e', glove: '#2f3a55', bell: '#d6a441', brass: '#fff0c0', aura: '#6fb4ff' },
    { skin: '#5a3727', hair: '#e8e2da', tie: '#d64a7a', apron: '#4d2a5e', shirt: '#c9b6d8', pant: '#28202f', boot: '#3b2740', glove: '#43305a', bell: '#54606e', brass: '#d64a7a', aura: '#e074ff' },
    { skin: '#c98a5c', hair: '#101418', tie: '#7bd66a', apron: '#3b5a34', shirt: '#e8e2c8', pant: '#4a4434', boot: '#2f2a20', glove: '#5a5136', bell: '#7f5a3c', brass: '#7bd66a', aura: '#9be86a' },
  ],
  chains: () => ({ b: new Chain(7, 13, { grav: 0.7, drag: 0.86, stiff: 0.2, wind: 0.05 }), s: new Chain(5, 9, { grav: 0.7, drag: 0.85, wind: 0.03 }) }),
  step(J, W, ch, t, f, floor) { const h = W(J.head[0] - 13, J.head[1] + 14); ch.b.step(h[0], h[1], -f, 0.1, t, floor); const s = W(J.hip[0] - 20, J.hip[1] + 6); ch.s.step(s[0], s[1], 0, 0, t, floor) },
  draw(k, J, c) {
    const p = c.p, sk = { mat: MAT.skin }, [hN, hF] = c.hs, r = c.r, line = shade(p.skin, -0.45)
    // the braid
    { const P = curve(c.ch.b.local(k), false, 3); k.group(() => { k.tube(P, (t) => 8.5 * (1 - t * 0.35), p.hair); const e = P.at(-1); k.ell(e[0], e[1], 5, 5, 0, p.tie) }); for (let i = 2; i < P.length - 2; i += 3) { const d = along(P[i], P[i + 1]); k.line([d(0, 7), d(4, 0), d(0, -7)], 1.1, shade(p.hair, 0.34)) } }
    const arm = (s, el, ha, h) => { k.group(() => { limb(k, s, el, ha, 17.5, p.skin, { ...sk, prof: BIG }); hand(k, ha, el, h, 16.5, p.glove, shade(p.glove, -0.5)) }); k.group(() => limb(k, s, el, ha, 17.5, p.glove, { prof: BIG, t0: 1.42, t1: 2, grow: 1.6, cap: 0 }), 1.6); if (k.mode) { wraps(k, s, el, ha, 18.5, BIG, 1.46, 1.94, 3, shade(p.glove, -0.4)); const d = along(s, el); k.line(curve([d(16, 14), d(27, 4), d(42, 3)], false, 3), 1.3, line); k.line(curve([d(12, -17), d(22, -9), d(27, 1)], false, 3), 1.1, line); const e = along(el, ha); k.line(curve([e(6, 12), e(16, 6), e(24, 8)], false, 3), 1, line) } }
    const leg = (h, kn, an, to) => { k.group(() => { shoe(k, an, to, 14, p.boot, shade(p.boot, -0.45)); limb(k, h, kn, an, 15, p.pant, { prof: PANT, t1: 1.8, cap: 1 }); limb(k, h, kn, an, 14, p.boot, { prof: LEG, t0: 1.5, t1: 2, grow: 4, cap: 1 }) }); const d = along(kn, an), u = along(h, kn); k.line(curve([u(4, 13), u(18, 6), u(33, 10)], false, 3), 1.2, shade(p.pant, -0.5)); k.line(curve([d(4, 13), d(14, 5), d(20, 10)], false, 3), 1.1, shade(p.pant, -0.5)); if (k.mode) for (const q of [27, 34]) k.line([d(q, 12), d(q - 1, -13)], 1.6, shade(p.boot, 0.25)) }
    arm(J.shF, J.elF, J.haF, hF); leg(J.hiF, J.knF, J.anF, J.toF)
    let m; k.group(() => { m = trunk(k, J, BODY, p.shirt); k.tube([mid(J.chest, J.neck, 0), J.neck, mid(J.neck, J.head, 0.35)], () => 13, p.skin, sk) }); for (const y of [0.62, 0.46]) k.line(curve([m(y, 0.9), m(y - 0.05, 0.3), m(y, -0.2)], false, 3), 1.1, shade(p.shirt, -0.4))
    leg(J.hiN, J.knN, J.anN, J.toN)
    // a smith's apron, scorched at the hem
    { const L = J.hip, sw = (J.knN[0] + J.knF[0]) / 2 - L[0]; k.group(() => k.blob([m(0.94, 0.42), m(0.7, 0.2), m(0.42, -0.4), m(0.2, -0.95), [L[0] - 21 + sw * 0.4, L[1] - 36], [L[0] - 2 + sw * 0.6, L[1] - 47], [L[0] + 22 + sw * 0.5, L[1] - 40], m(0.16, 1.1), m(0.5, 1.08), m(0.78, 1.06), m(0.96, 0.95)], p.apron, { n: 3, mid: m(0.35, 0.3) })); k.line(curve([m(0.2, 1.02), m(0.16, 0), m(0.2, -0.95)], false, 4), 5, shade(p.boot, 0.05)); k.line(curve([[L[0] - 15 + sw * 0.4, L[1] - 33], [L[0] - 1 + sw * 0.6, L[1] - 42], [L[0] + 18 + sw * 0.5, L[1] - 36]], false, 4), 1.6, shade(p.apron, -0.45)); k.line([m(0.92, 0.45), m(1.02, 0.1)], 3.4, shade(p.apron, -0.3)); const b = m(0.18, 0.2); k.dot(b[0], b[1], 6.5, 5.5, 0, p.brass, MAT.metal); k.dot(b[0], b[1], 3.2, 2.6, 0, shade(p.brass, -0.5)) }
    // head: shaved sides, a topknot like a fist
    const f = turn(J.head, J.headA, r), H = (l) => l.map(([x, y]) => f(x, y)); k.group(() => { k.blob(H([[-0.92, 0.1], [-0.76, 0.76], [-0.05, 1.02], [0.64, 0.84], [0.9, 0.36], [0.9, -0.1], [0.92, -0.56], [0.56, -1.06], [0, -1.02], [-0.6, -0.5]]), p.skin, sk) }); ear(k, f, r, p.skin); face(k, f, c.e, { skin: p.skin, brow: p.hair, blink: c.blink, r }); k.line(H([[0.14, -0.3], [0.32, -0.42]]), 1.3, shade(p.skin, -0.4))
    k.group(() => { k.blob(H([[-0.94, -0.02], [-0.98, 0.62], [-0.62, 1.12], [0.12, 1.22], [0.72, 0.96], [0.92, 0.5], [0.5, 0.62], [0, 0.6], [-0.4, 0.42], [-0.55, 0]]), p.hair, { n: 3, mid: f(-0.3, 0.75) }); k.ell(...f(-0.5, 1.38), r * 0.52, r * 0.44, J.headA, p.hair) }); k.group(() => k.tube([f(-0.8, 1.06), f(-0.14, 1.2)], () => 3.2, p.tie), 1.4); for (const x of [-0.5, -0.1, 0.3]) k.line(H([[x, 0.66], [x - 0.22, 1.08]]), 1.1, shade(p.hair, 0.3))
    arm(J.shN, J.elN, J.haN, hN)
    // the bell
    { const s = J.shN, e = J.elN, d = Math.hypot(s[0] - e[0], s[1] - e[1]) || 1, a = Math.atan2(1.1 + (s[1] - e[1]) / d, (s[0] - e[0]) / d - 0.25) - Math.PI / 2, q = turn([s[0] - 5 * Math.cos(J.headA), s[1] - 5], a, 0.84), P = (l) => l.map(([x, y]) => q(x, y)); k.group(() => { k.ell(...q(0, 33), 6, 6.5, 0, p.brass, { mat: MAT.metal }); k.blob(P([[-37, -20], [-30, -8], [-26, 10], [-16, 26], [0, 31], [16, 26], [26, 10], [30, -8], [37, -20], [18, -25], [-18, -25]]), p.bell, { mat: MAT.metal, n: 4, mid: q(0, 0) }) }, 2.8); k.line(curve(P([[-33, -15], [0, -20], [33, -15]]), false, 5), 3.4, p.brass, MAT.metal); k.line(curve(P([[-27, 6], [0, 2], [27, 6]]), false, 5), 1.8, shade(p.bell, -0.5)); k.line(P([[8, -14], [3, -6], [9, 0], [4, 9]]), 1.4, shade(p.bell, -0.7)); k.line(curve(P([[-17, 16], [-20, 4], [-24, -8]]), false, 4), 2.6, shade(p.bell, 0.55)) }
  },
}
