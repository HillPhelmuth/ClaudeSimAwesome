// Hurt and hit boxes read straight off the drawn skeleton, in whole pixels, facing right.
import { joints, sample, solve, moveTracks } from './rig.js'

const J = joints(), R = Math.round
const around = (pts, p) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of pts) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y) } return [R(a - p), R(Math.max(0, b - p)), R(c + p), R(d + p)] }
const even = (b) => b.map((v) => R(v / 2) * 2)
export function hurtOf(v, B) {
  solve(v, B, J); const L = B.leg, th = B.thick, out = [], low = [J.hip, J.hiN, J.hiF]
  for (const [k, a, t] of [[J.knN, J.anN, J.toN], [J.knF, J.anF, J.toF]]) { const far = Math.abs(a[0] - J.hip[0]) > L * 0.72 || a[1] - Math.min(J.anN[1], J.anF[1]) > L * 0.42; if (far) { low.push([(J.hip[0] + k[0]) / 2, (J.hip[1] + k[1]) / 2]); out.push(even(around([k, a, t], 8))) } else low.push(k, a) }
  out.unshift(even(around(low, 9)), even(around([J.hip, J.mid, J.chest], th))); out.push(even(around([J.head], B.head)))
  for (const [e, h] of [[J.elN, J.haN], [J.elF, J.haF]]) if (Math.abs(h[0] - J.chest[0]) > B.arm * 0.7) out.push(even(around([e, h], 8))); return out
}
export function hitOf(v, B, part, k = 14) {
  solve(v, B, J); const half = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; const P = { hn: [half(J.elN, J.haN), J.haN], hf: [half(J.elF, J.haF), J.haF], both: [half(J.elN, J.haN), J.haN, half(J.elF, J.haF), J.haF], arm: [J.shN, J.elN, J.haN], leg: [J.hiN, J.knN, J.toN], fn: [half(J.knN, J.anN), J.toN], ff: [half(J.knF, J.anF), J.toF], feet: [J.anN, J.toN, J.anF, J.toF], kn: [half(J.hiN, J.knN), J.knN], head: [J.head], body: [J.hip, J.chest, J.head], wp: [J.haN, J.tip], wpt: [half(J.haN, J.tip), J.tip], fans: [J.haN, J.haF, J.tip] }[part]
  if (part === 'burst') return [-112, 0, 112, 230]; if (!P) throw new Error(`unknown part ${part}`); return even(around(P, k))
}
// every frame of every move for one fighter, with repeats stored once
export function bake(def, system, comp) {
  const T = moveTracks(def, system, comp), b = [], bi = new Map(), f = [], fi = new Map(), box = (q) => { const k = q.join(); if (!bi.has(k)) { bi.set(k, b.length); b.push(q) } return bi.get(k) }, set = (l) => { const s = l.map(box), k = s.join(); if (!fi.has(k)) { fi.set(k, f.length); f.push(s) } return fi.get(k) }
  const m = {}; comp.list.forEach((mv, i) => {
    const tr = T.list[i], n = mv.air && !mv.total0 ? 60 : mv.total, raw = def.moves[mv.name.replace('+', '')] ?? system[mv.name] ?? {}, ex = mv.name.endsWith('+') ? raw.ex : null, H = ex?.hits ?? (ex?.hit && raw.hit ? [{ ...raw.hit, ...ex.hit }] : ex?.hit ? [ex.hit] : null) ?? raw.hits ?? (raw.hit ? [raw.hit] : [])
    const h = []; for (let t = 1; t <= n; t++) h.push(set(hurtOf(sample(tr, t), def.body)))
    m[mv.name] = { h, a: mv.hits.map((q, j) => { const o = H[j] ?? {}, l = []; for (let t = q.at; t <= Math.min(q.to, 60 + q.at); t++) l.push(box(o.box ? o.box.map(R) : sweep(mv, q, def.stats.push[0], near(mv, grow(hitOf(sample(tr, t), def.body, o.part ?? ex?.part ?? mv.part, o.rad ?? (mv.kind === 'L' ? 12 : 16)), o.grow))))); return [q.at, l] }) }
  })
  const s = {}; const st = (k, ...l) => { s[k] = l.map((q) => box(even(q))) }, B = def.body, tall = Math.round(def.stats.push[1]), w = def.stats.push[0] + 7
  st('stand', [-w, 0, w, tall - B.head * 2 - 4], [-B.head + 6, tall - B.head * 2 - 8, B.head + 10, tall + 8]); st('crouch', [-w - 2, 0, w + 4, Math.round(tall * 0.66)]); st('air', [-w + 3, 34, w, tall + 4]); st('jug', [-w - 16, 10, w + 16, Math.round(tall * 0.5)]); return { b, f, m, s }
}
// standing attacks reach all the way back to the attacker, so nothing whiffs through someone standing too close
const near = (m, b) => (m.air ? reachDown(m, b) : b[0] <= 20 || b[2] < 20 ? b : [20, b[1], b[2], b[3]])
// jumping normals cover from the hip out to the limb, so a rising chase cannot sail over the person it is chasing
const reachDown = (m, b) => (!['L', 'M', 'H'].includes(m.kind) ? b : [Math.min(b[0], 6), Math.min(b[1], 60), b[2], b[3]])
// a rising blow travels up through whoever is stood in front, so its box covers the whole path and not only where the fist ends up
const sweep = (m, q, half, b) => (m.air || !q.launch || b[1] <= 96 ? b : [b[0], 96, Math.max(b[2], half + 52), b[3]])
const grow = (b, g) => (g ? [b[0] - g[0], b[1] - g[1], b[2] + g[0], b[3] + g[1]] : b)
