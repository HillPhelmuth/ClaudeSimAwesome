import { J, knee, limb } from './batch.js'

export const TAU = Math.PI * 2
export const sat = (v) => Math.max(0, Math.min(1, v))
export const mix = (a, b, t) => a + (b - a) * t
export const ease = (t) => { t = sat(t); return t * t * (3 - 2 * t) }
export const limbIn = (m, a, b, w) => limb(a, b, w).premultiply(m)

// Two legs with planted feet. phase = stride cycle, k = how much they are moving, air = tucked.
export function legs(B, m, o) {
  const { leg, foot, tint, hip, w, len, phase, k = 1, reach = 0.4, lift = 0.24, air = 0, fw = 1 } = o
  for (const s of [-1, 1]) {
    const p = phase + (s > 0 ? Math.PI : 0), swing = Math.cos(p) * reach * k, up = Math.max(0, Math.sin(p)) * lift * k
    const f = [s * w * 1.05, mix(0.1 + up, hip * 0.42 + s * 0.1, air), mix(-swing, s * 0.22 + 0.1, air)], h = [s * w * 0.8, hip, 0]
    const kn = knee(h, f, len, [s * 0.12, 0, -fw])
    B.put(leg, limbIn(m, h, kn, fw), tint); B.put(leg, limbIn(m, kn, f, fw * 0.88), tint)
    B.put(foot, J(m, f[0], f[1], f[2], mix(Math.max(0, Math.sin(p)) * -0.5 * k, 0.7, air), 0, 0), tint)
  }
}
export const arm = (B, m, key, hand, sh, h, len, tint, out = 1, w = 1) => { const el = knee(sh, h, len, [out * 0.7, -0.6, 0.35]); B.put(key, limbIn(m, sh, el, w), tint); B.put(key, limbIn(m, el, h, w * 0.9), tint); if (hand) B.put(hand, J(m, ...h), tint) }

const T = { flash: [3.2, 3, 2.8], frozen: [0.5, 0.95, 1.7], burn: [1.7, 0.85, 0.5], oil: [0.42, 0.36, 0.5], wet: [0.82, 0.94, 1.08], none: [1, 1, 1], stun: [1.25, 1.2, 0.8] }
export function tintOf(e) { if (e.flash > 0.05) return T.flash; const s = e.st; return s.frozen > 0 ? T.frozen : s.burn > 0 ? T.burn : s.oil > 0 ? T.oil : s.wet > 0 ? T.wet : s.chill > 0.3 ? [0.75, 0.95, 1.25] : s.stun > 0.3 ? T.stun : T.none }
