// The skeleton. A pose says where hands and feet go; elbows and knees are solved. Lengths are relative to the body, so one
// pose suits every build. Used by the renderer every frame and by tools/bake-boxes.mjs to make the hit and hurt boxes.
//   h hips [x, y] in leg lengths from the ground point · l lean · c extra bend of the chest · hd head tilt (degrees)
//   n / f near and far hand, from the shoulders, in arm lengths · a / b near and far foot [x, y, angle] in leg lengths
//   r whole-body turn · tw which shoulder leads (-1..1) · s squash · w weapon angle · en ef kn kf bend directions
export const N = 23
const SLOT = { h: [0, 2], l: [2, 1], c: [3, 1], hd: [4, 1], n: [5, 2], f: [7, 2], a: [9, 3], b: [12, 3], r: [15, 1], tw: [16, 1], s: [17, 1], w: [18, 1], en: [19, 1], ef: [20, 1], kn: [21, 1], kf: [22, 1] }
const D = Math.PI / 180, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const BASE = { h: [0, 0.86], l: 6, c: 6, hd: -4, n: [0.3, -0.05], f: [0.62, 0.02], a: [-0.36, 0, 0], b: [0.36, 0, 0], r: 0, tw: 0.8, s: 1, w: 70, en: -1, ef: -1, kn: 1, kf: 1, hs: 'ff', e: 'calm' }
export const mix = (...p) => Object.assign({}, ...p)
export function vec(p) { const v = new Float64Array(N); for (const k in SLOT) { const [i, n] = SLOT[k], q = p[k]; if (n === 1) v[i] = q; else for (let j = 0; j < n; j++) v[i + j] = q[j] ?? 0 } v.hs = p.hs; v.e = p.e; return v }

const EASE = { l: (t) => t, o: (t) => 1 - (1 - t) ** 3, i: (t) => t * t, s: (t) => (t < 0.5 ? t * t * 0.6 : 1 - (1 - t) ** 2 * 3.4 * 0.25), io: (t) => t * t * (3 - 2 * t), h: (t) => (t < 1 ? 0 : 1) }
// a track is [[frame, vec, ease], ...]; returns the pose at a (fractional) frame
export function sample(track, t, out = new Float64Array(N)) {
  let i = 0; while (i < track.length - 1 && track[i + 1][0] <= t) i++; const a = track[i], b = track[i + 1]
  if (!b || t <= a[0]) { out.set(a[1]); out.hs = a[1].hs; out.e = a[1].e; return out } const k = clamp((EASE[b[2]] ?? EASE.o)((t - a[0]) / (b[0] - a[0]))); for (let j = 0; j < N; j++) out[j] = a[1][j] + (b[1][j] - a[1][j]) * k; for (let j = 19; j < N; j++) out[j] = b[1][j]; out.hs = b[1].hs; out.e = b[1].e; return out
}
export function blend(a, b, k, out = new Float64Array(N)) { for (let j = 0; j < N; j++) out[j] = a[j] + (b[j] - a[j]) * k; out.hs = b.hs; out.e = b.e; return out }

// two bones reaching for a point
function reach(ax, ay, tx, ty, l1, l2, sign, J, E) {
  let dx = tx - ax, dy = ty - ay, d = Math.hypot(dx, dy) || 1e-6; const m = l1 + l2 - 0.01, lo = Math.abs(l1 - l2) + 0.01; if (d > m || d < lo) { const k = clamp(d, lo, m) / d; dx *= k; dy *= k; d *= k } const c = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), al = Math.acos(c) * clamp(sign, -1, 1), b = Math.atan2(dy, dx) + al
  J[0] = ax + Math.cos(b) * l1; J[1] = ay + Math.sin(b) * l1; E[0] = ax + dx; E[1] = ay + dy
}
const NAMES = 'hip mid chest neck head shN shF elN elF haN haF hiN hiF knN knF anN anF toN toF grip tip'.split(' ')
export const joints = () => Object.fromEntries(NAMES.map((n) => [n, [0, 0]]))
export function solve(v, B, J = joints()) {
  const L = B.leg, T = B.torso, A = B.arm, l = v[2] * D, l2 = l + v[3] * D, tw = v[16], hx = v[0] * L, hy = v[1] * L, set = (k, x, y) => { J[k][0] = x; J[k][1] = y }
  set('hip', hx, hy); set('mid', hx + Math.sin(l) * T * 0.45, hy + Math.cos(l) * T * 0.45); set('chest', J.mid[0] + Math.sin(l2) * T * 0.55, J.mid[1] + Math.cos(l2) * T * 0.55)
  const nk = l2 * 0.6 + v[4] * D, sx = J.chest[0] - Math.sin(l2) * T * 0.12, sy = J.chest[1] - Math.cos(l2) * T * 0.12, px = Math.cos(l2), py = -Math.sin(l2); set('neck', J.chest[0] + Math.sin(nk) * B.neck, J.chest[1] + Math.cos(nk) * B.neck); set('head', J.neck[0] + Math.sin(nk) * B.head * 0.86, J.neck[1] + Math.cos(nk) * B.head * 0.86); J.headA = -nk
  set('shN', sx - px * B.sh * tw, sy - py * B.sh * tw); set('shF', sx + px * B.sh * tw, sy + py * B.sh * tw + 1); set('hiN', hx - B.hw * tw * 0.7, hy); set('hiF', hx + B.hw * tw * 0.7, hy + 1)
  const ua = A * 0.48, fa = A * 0.52; reach(...J.shN, sx + v[5] * A, sy + v[6] * A, ua, fa, v[19], J.elN, J.haN); reach(...J.shF, sx + v[7] * A, sy + v[8] * A, ua, fa, v[20], J.elF, J.haF)
  const fh = B.ankle ?? 9, ft = B.foot; for (const [h, k, a, t, i, s] of [['hiN', 'knN', 'anN', 'toN', 9, 21], ['hiF', 'knF', 'anF', 'toF', 12, 22]]) { reach(...J[h], v[i] * L, v[i + 1] * L + fh, L * 0.5, L * 0.5, v[s], J[k], J[a]); const g = v[i + 2] * D; set(t, J[a][0] + Math.cos(g) * ft + Math.sin(g) * fh * 0.6, J[a][1] + Math.sin(g) * ft - Math.cos(g) * fh * 0.6) }
  const w = v[18] * D, wl = B.weapon ?? 0; set('grip', J.haN[0] - Math.cos(w) * wl * (B.gripAt ?? 0.3), J.haN[1] - Math.sin(w) * wl * (B.gripAt ?? 0.3)); set('tip', J.haN[0] + Math.cos(w) * wl * (1 - (B.gripAt ?? 0.3)), J.haN[1] + Math.sin(w) * wl * (1 - (B.gripAt ?? 0.3)))
  const r = v[15] * D, q = v[17]; if (r || q !== 1) { const c = Math.cos(-r), s = Math.sin(-r); for (const n of NAMES) { const p = J[n], x = p[0] - hx, y = p[1] - hy; p[0] = hx + (x * c - y * s) / Math.sqrt(q); p[1] = (hy + x * s + y * c) * q } J.headA -= r } J.rot = r; J.tw = tw; J.wa = w - r; return J
}

// ---------------------------------------------------------------- poses into tracks
const full = (base, p) => (p === 'base' || p == null ? base : mix(base, p))
export function tracksOf(def, system) {
  const st = mix(BASE, def.stance), A = def.anims, base = { ground: st, crouch: mix(st, A.crouch), air: mix(st, A.air) }, out = { moves: {}, states: {}, base }
  const moves = { ...system, ...def.moves }, build = (name, d, m) => {
    const b = m.air ? base.air : (d.low ?? /^t?2[LMH]/.test(name)) ? base.crouch : def.stanceT && (name[0] === 't' && /^t\d/.test(name)) ? mix(st, def.stanceT) : st, T = [[0, vec(b), 'o']], end = m.air ? 40 : m.total, P = d.pose
    if (d.keys) { for (const [f, p, e] of d.keys) T.push([f, vec(full(b, typeof p === 'string' && p !== 'base' ? def.poses?.[p] ?? A[p] ?? {} : p)), e ?? 'o']) } else if (P) { const s = m.s || 6, a = m.a || 2, w = Math.max(1, s - 2); T.push([w, vec(full(b, P[0])), 'o'], [s, vec(full(b, P[1])), 's'], [s + a - 1 + (a < 3 ? 1 : 0), vec(full(b, P[1])), 'l']); if (P[2]) T.push([s + a + 3, vec(full(b, P[2])), 'o'], [s + a + Math.min(9, 3 + (m.r >> 2)), vec(full(b, P[2])), 'l']) }
    if (T.at(-1)[0] < end && !d.hold) { const e = vec(m.air && !P && !d.keys ? base.air : b); e[15] = Math.round(T.at(-1)[1][15] / 360) * 360; T.push([end, e, 'io']) }; return T.sort((x, y) => x[0] - y[0])
  }
  return { ...out, build, moves, vecs: Object.fromEntries(Object.entries(A).map(([k, p]) => [k, Array.isArray(p) ? p.map(([f, q, e]) => [f, vec(mix(st, q)), e ?? 'io']) : [[0, vec(mix(st, p)), 'o']]])) }
}
export function moveTracks(def, system, comp) { const T = tracksOf(def, system), list = comp.list.map((m) => { const plus = m.name.endsWith('+'), n = plus ? m.name.slice(0, -1) : m.name, d = plus ? { ...T.moves[n], ...T.moves[n].ex } : T.moves[n]; return T.build(n, d, m) }); return { list, states: T.vecs, base: T.base } }
