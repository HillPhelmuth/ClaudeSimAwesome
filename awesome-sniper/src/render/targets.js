// Pictures of the range's men, and the marks bullets leave on them.
import { HEART, MAN } from '../sim/targets.js'
import { mesh } from './shapes.js'
const disc = (r, z, t, c = [0, 0], n = 20) => ({ k: 'cyl', a: [c[0], c[1], z - 0.002], b: [c[0], c[1], z], r, m: 'paint', t, n })
export const PARTS = {
  tgMan: () => mesh([{ k: 'slab', c: [0, -HEART, 0], pts: MAN, w: 0.012, m: 'paint', t: [0.5, 0.49, 0.44] }, disc(0.13, 0.009, [0.06, 0.06, 0.06]), disc(0.1, 0.011, [0.5, 0.49, 0.44])]),
  tgPaper: () => mesh([disc(0.0225, 0.002, [0.02, 0.02, 0.02]), disc(0.0185, 0.004, [0.9, 1, 0.05]), disc(0.0065, 0.006, [0.01, 0.01, 0.01])]),
  tgPatch: () => mesh([disc(0.012, 0.002, [0.32, 0.31, 0.29])]),
  tgSteel: () => mesh([disc(0.05, 0.002, [0.05, 0.05, 0.055]), disc(0.018, 0.004, [0.3, 0.3, 0.32])]),
}
export const COUNT = { tgMan: 12, tgPaper: 26, tgPatch: 26, tgSteel: 230 }, STILL = [1, 1, 1, 1], MOVES = [1.5, 0.5, 0.16, 1]
export function draw(targets, put, count) {
  const n = { tgMan: 0, tgPaper: 0, tgPatch: 0, tgSteel: 0 }; for (const q of targets) {
    const M = q.pose(); if (!q.paper) put('tgMan', n.tgMan++, M, q.kind === 'still' ? STILL : MOVES)
    for (const h of q.holes) { const k = !q.paper ? 'tgSteel' : h.old ? 'tgPatch' : 'tgPaper', z = q.paper ? 0.034 : 0.012, m = [...M]; for (let i = 0; i < 3; i++) m[12 + i] += M[i] * h.x + M[4 + i] * h.y + M[8 + i] * z; if (n[k] < COUNT[k]) put(k, n[k]++, m) }
  } for (const k in n) count(k, n[k])
}
