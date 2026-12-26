import { ARM, Chain, LEG, SKULL, along, ear, face, hand, limb, mid, shoe, trunk, turn, wraps } from '../body.js'
import { MAT, curve, shade } from '../ink.js'

const PANT = [[0, 1.25, 1.35], [0.4, 1.3, 1.3], [0.9, 1.1, 1.05], [1.25, 1.12, 1.25], [1.62, 1.05, 1.15], [2, 0.7, 0.7]]
const BODY = [[0, 14, 13], [0.18, 14, 13], [0.42, 12, 12], [0.72, 19, 17], [0.92, 19, 15], [1, 12, 9]]
export default {
  palettes: [
    { skin: '#d08a58', hair: '#1d2433', streak: '#2fd0c4', scarf: '#e8432f', scarf2: '#ff8a4a', vest: '#17496b', trim: '#f4e3c0', pant: '#24304f', band: '#f4e3c0', wrap: '#f1e6d0', sole: '#f1e6d0', aura: '#38e0ff' },
    { skin: '#8a5636', hair: '#f0f0f4', streak: '#ffb52e', scarf: '#f5b820', scarf2: '#fff08a', vest: '#7a1f3d', trim: '#ffe9b8', pant: '#2c2030', band: '#f5b820', wrap: '#e9dccb', sole: '#e9dccb', aura: '#ffc93a' },
    { skin: '#e6b48c', hair: '#7a2a1c', streak: '#ffd0a0', scarf: '#3a63e8', scarf2: '#8ab4ff', vest: '#e9edf2', trim: '#3a63e8', pant: '#6b7486', band: '#e9edf2', wrap: '#2a2f3d', sole: '#e9edf2', aura: '#7aa0ff' },
    { skin: '#5d3a28', hair: '#0f0f14', streak: '#8dff5a', scarf: '#45c04a', scarf2: '#c6ff6a', vest: '#23232b', trim: '#8dff5a', pant: '#3b3f35', band: '#8dff5a', wrap: '#d8d2c0', sole: '#d8d2c0', aura: '#8dff5a' },
  ],
  chains: () => ({ a: new Chain(11, 11.5, { grav: 0.34, drag: 0.9, stiff: 0.9, wind: 0.34 }), b: new Chain(9, 11, { grav: 0.4, drag: 0.88, stiff: 0.7, wind: 0.3 }) }),
  step(J, W, ch, t, f, floor) { const n = W(J.neck[0] - 9, J.neck[1] + 1); ch.a.step(n[0], n[1], -f, 0.35, t, floor); ch.b.step(n[0], n[1] - 3, -f, 0.05, t + 20, floor) },
  draw(k, J, c) {
    const p = c.p, sk = { mat: MAT.skin }, [hN, hF] = c.hs
    const tail = (ch, w, col) => { const P = curve(ch.local(k), false, 3); k.group(() => { k.tube(P, (t) => w * (0.55 + 0.6 * Math.sin(t * 2.6)) * (t > 0.93 ? 0.8 : 1), col); const n = P.length, d = along(P[n - 3], P[n - 1]), L = 7; k.blob([d(0, w * 0.8), d(L * 1.7, w * 0.9), d(L * 0.9, w * 0.1), d(L * 1.5, -w * 0.4), d(L * 0.7, -w * 0.5), d(L, -w * 1.1), d(0, -w * 0.8)], col, { sharp: true }) }); k.line(P.slice(4, -4), 1.1, shade(col, -0.35)) }
    tail(c.ch.b, 6.5, shade(p.scarf, -0.22))
    const arm = (s, el, ha, h) => { k.group(() => { limb(k, s, el, ha, 9.6, p.skin, sk); hand(k, ha, el, h, 9.4, p.wrap) }); if (k.mode) { limb(k, s, el, ha, 9.6, p.wrap, { t0: 1.28, t1: 2, grow: 0.7, cap: 0 }); wraps(k, s, el, ha, 9.6, ARM, 1.32, 1.95, 5, shade(p.wrap, -0.42)); const d = along(s, el); k.line(curve([d(13, 7), d(20, 2.5), d(30, 1)], false, 3), 0.9, shade(p.skin, -0.45)); k.line([d(9, -9), d(15, -5), d(18, 0)], 0.8, shade(p.skin, -0.4)) } }
    const leg = (h, kn, an, to) => { k.group(() => { limb(k, h, kn, an, 11.6, p.skin, { prof: LEG, t0: 1.1, mat: MAT.skin }); shoe(k, an, to, 9.6, p.skin, p.sole, 'bare'); limb(k, h, kn, an, 12, p.pant, { prof: PANT, t1: 1.66, cap: 1 }) }); const d = along(kn, an); k.group(() => k.tube([d(30, 14), d(33, 0), d(30, -15)], () => 3.6, p.band), 1.6); limb(k, h, kn, an, 11.6, p.wrap, { prof: LEG, t0: 1.76, t1: 2, grow: 1, cap: 0 }); wraps(k, h, kn, an, 11.6, LEG, 1.76, 1.98, 3, shade(p.wrap, -0.42)); const u = along(h, kn); k.line(curve([u(4, 9), u(20, 4), u(38, 7)], false, 3), 1.1, shade(p.pant, -0.5)); k.line(curve([u(34, -11), u(44, -3), u(49, 3)], false, 3), 1, shade(p.pant, -0.5)); k.line(curve([d(6, 11), d(18, 5), d(26, 9)], false, 3), 1, shade(p.pant, -0.5)); k.line([u(8, 11.5), u(42, 11), d(10, 11), d(28, 13)], 1.5, p.band) }
    arm(J.shF, J.elF, J.haF, hF); leg(J.hiF, J.knF, J.anF, J.toF)
    let m; k.group(() => { m = trunk(k, J, BODY, p.skin, { mat: MAT.skin }); k.tube([mid(J.chest, J.neck, -0.2), J.neck, mid(J.neck, J.head, 0.4)], () => 7.5, p.skin, sk) })
    if (k.mode) { const s = shade(p.skin, -0.42); k.line(curve([m(0.86, 0.95), m(0.7, 0.62), m(0.7, 0.1)], false, 4), 1.2, s); k.line([m(0.66, 0.28), m(0.2, 0.32)], 1, s); for (const y of [0.56, 0.44, 0.32]) k.line([m(y, 0.05), m(y - 0.02, 0.5)], 0.8, s) }
    k.group(() => { k.blob([m(0.98, 0.35), m(0.8, 0.32), m(0.46, 0.22), m(0.2, 0.36), m(0.14, -0.4), m(0.18, -1.12), m(0.5, -1.16), m(0.84, -1.14), m(1.02, -0.7), m(1.04, 0)], p.vest, { n: 4, mid: m(0.6, -0.5) }) }, 1.8); k.line(curve([m(0.98, 0.38), m(0.8, 0.33), m(0.46, 0.23), m(0.2, 0.37)], false, 4), 2.1, p.trim); k.line(curve([m(0.86, -0.2), m(0.6, -0.42), m(0.24, -0.3)], false, 4), 1.1, shade(p.vest, -0.5))
    leg(J.hiN, J.knN, J.anN, J.toN)
    k.group(() => k.tube(curve([m(0.12, -1.08), m(0.09, 0), m(0.13, 1.08)], false, 4), () => 4.8, p.scarf2, { cap: 3 }), 1.8); { const b = m(0.12, 0.5); k.group(() => { k.tube(curve([b, [b[0] + 3, b[1] - 12], [b[0] + 1, b[1] - 25]], false, 3), (t) => 3.4 + t * 1.4, p.scarf2); k.ell(b[0], b[1], 5.6, 5, 0.3, p.scarf2) }, 1.7) }
    // head
    const r = c.r, f = turn(J.head, J.headA, r), H = (l) => l.map(([x, y]) => f(x, y)); k.group(() => { k.blob(H(SKULL), p.skin, sk) }); ear(k, f, r, p.skin); face(k, f, c.e, { skin: p.skin, brow: p.hair, blink: c.blink, r, scar: true })
    k.group(() => { k.blob(H([[-0.46, -0.34], [-0.52, 0.2], [-0.2, 0.42], [0.1, 0.7], [0.5, 0.52], [0.98, 0.82], [0.86, 1.02], [1.24, 1.3], [0.66, 1.3], [0.72, 1.68], [0.16, 1.36], [-0.12, 1.76], [-0.36, 1.32], [-0.9, 1.52], [-0.84, 1.06], [-1.36, 0.96], [-1, 0.6], [-1.32, 0.2], [-0.92, 0.1], [-0.94, -0.34]]), p.hair, { sharp: true, mid: f(-0.2, 0.9) }) }); k.patch(H([[0.12, 0.74], [0.5, 0.58], [0.94, 0.82], [0.84, 1], [1.18, 1.26], [0.6, 1.2], [0.3, 1.02]]), p.streak, { sharp: true }); k.line(H([[-0.7, 0.4], [-0.5, 0.8], [-0.62, 1.1]]), 1, shade(p.hair, 0.3)); k.line(H([[-0.2, 0.6], [-0.1, 0.95], [-0.2, 1.3]]), 1, shade(p.hair, 0.3))
    // the scarf sits over the shoulders
    k.group(() => { k.tube(curve([[J.neck[0] - 12, J.neck[1] + 1], [J.neck[0] - 1, J.neck[1] - 6], [J.neck[0] + 13, J.neck[1] - 1]], false, 4), (t) => 7 + 2.4 * Math.sin(t * 3.1), p.scarf); k.ell(J.neck[0] - 9, J.neck[1] - 1, 7, 6.4, 0.4, p.scarf) }); k.line(curve([[J.neck[0] - 8, J.neck[1] - 3], [J.neck[0] + 1, J.neck[1] - 8], [J.neck[0] + 11, J.neck[1] - 4]], false, 4), 1.2, shade(p.scarf, -0.4)); k.line(curve([[J.neck[0] - 4, J.neck[1] + 1], [J.neck[0] + 3, J.neck[1] - 3], [J.neck[0] + 12, J.neck[1] + 1]], false, 4), 1, shade(p.scarf, 0.35))
    tail(c.ch.a, 7.6, p.scarf); arm(J.shN, J.elN, J.haN, hN)
  },
}
// projectiles: k draws ink, g draws light. Local space, facing right.
export const shots = {
  wave(k, g, t, p) { swell(k, g, t, p, 1) }, surge(k, g, t, p) { swell(k, g, t, p, 1.35) },
}
function swell(k, g, t, p, s) {
  const b = Math.sin(t * 0.5) * 3 * s, C = (pts) => pts.map(([x, y]) => [x * s, y * s]); k.group(() => { k.blob(C([[34, -2 + b], [26, 22], [4, 36 + b], [-20, 28], [-6, 22], [4, 8], [-8, -4], [-46, -8 + b], [-34, -16], [-64, -26], [-20, -34], [12, -30], [30, -20]]), '#1f9bd8', { n: 4, mid: [6 * s, 2 * s] }) }, 2.6)
  k.patch(C([[30, 0 + b], [22, 20], [4, 31 + b], [-10, 28], [6, 20], [12, 4], [4, -10], [16, -16]]), '#7fe3ff', { n: 4 }); k.patch(C([[28, 6 + b], [20, 22], [4, 32 + b], [-16, 29], [2, 26], [16, 14]]), '#ffffff', { n: 4 }); for (let i = 0; i < 5; i++) { const q = (t * 1.7 + i * 9) % 40; k.ell((-20 - q) * s, (Math.sin(i * 2.3 + t * 0.2) * 20) * s, 3.6 * (1 - q / 40) * s + 0.5, 3.6 * (1 - q / 40) * s + 0.5, 0, '#dff8ff', { seg: 8 }) } g.ell(4, 0, 52 * s, 46 * s, 0, '#1ab8ff', { mat: MAT.glow, alpha: 0.14 })
}
