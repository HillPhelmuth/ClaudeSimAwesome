// Chairlifts. Every chair's place is a pure function of the shared clock, so all players see the same chair arrive.
import { clamp, lerp, smooth, wrapPi } from './noise.js'
import { fromBasis } from './vec.js'

export const HANG = 3.45, SEAT = 0.5, LANE = 2.9, SPEED = 5.4, SLOTS = [0.62, -0.62]
const TURN = Math.PI * LANE
export class Lift {
  constructor(def, T) {
    Object.assign(this, { id: def.id, name: def.name, from: def.from, to: def.to }); const [x0, z0] = def.from, [x1, z1] = def.to, D = (this.D = Math.hypot(x1 - x0, z1 - z0)), d = (this.d = [(x1 - x0) / D, (z1 - z0) / D]); this.r = [-d[1], d[0]]
    const n = Math.max(2, Math.round(D / 105)), g = (t) => { let h = -1e9; for (const l of [-LANE - 1, 0, LANE + 1]) h = Math.max(h, T.height(x0 + d[0] * t + this.r[0] * l, z0 + d[1] * t + this.r[1] * l)); return h }, tw = [], at = (i) => (i === 0 ? 16 : i === n ? D - 16 : (i / n) * D)
    tw.push({ a: 0, y: g(0) + HANG + SEAT }); for (let i = 0; i <= n; i++) tw.push({ a: at(i), y: Math.max(g(at(i)) + (i === 0 || i === n ? 5.4 : 10.5), 0), mast: 1 }); tw.push({ a: D, y: g(D) + HANG + SEAT }); this.tw = tw
    // raise towers until every span clears the snow
    for (let it = 0; it < 40; it++) for (let i = 1; i < tw.length - 2; i++) { let miss = 0; const a = tw[i], b = tw[i + 1]; for (let s = a.a + 6; s < b.a; s += 4) { const ed = Math.min(s, D - s), need = lerp(HANG + SEAT, 7.4, smooth(10, 60, ed)); miss = Math.max(miss, g(s) + need - this.sagY(i, s)) } if (miss > 0) { a.y += miss * (i === 1 ? 0.35 : 0.7); b.y += miss * (i + 1 === tw.length - 2 ? 0.35 : 0.7) } }
    this.step = 4; const m = Math.ceil(D / this.step) + 1; this.ys = Float32Array.from({ length: m }, (_, i) => { const s = Math.min(D, i * this.step); let k = 0; while (k < tw.length - 2 && s > tw[k + 1].a) k++; return this.sagY(k, s) }); this.loop = 2 * D + 2 * TURN; this.count = Math.round(this.loop / 30); this.gap = this.loop / this.count; this.g0 = g(0); this.g1 = g(D); this.load = 5; this.unload = D - 7
  }
  sagY(k, s) { const a = this.tw[k], b = this.tw[k + 1], w = b.a - a.a, t = clamp((s - a.a) / (w || 1)); return lerp(a.y, b.y, t) - (w > 40 ? w * w * 0.00095 * t * (1 - t) : 0) }
  y(a) { const u = clamp(a / this.step, 0, this.ys.length - 1.001), i = u | 0; return lerp(this.ys[i], this.ys[i + 1], u - i) }
  chairS(i, t) { return (i * this.gap + SPEED * t) % this.loop }
  // cable point and heading at loop distance s
  at(s, o = {}) {
    const { D, d, r, from } = this; let a, l, hx, hz; if (s < D) { a = s; l = LANE; hx = d[0]; hz = d[1]; o.up = 1 } else if (s < D + TURN) { const q = (s - D) / LANE; a = D + Math.sin(q) * LANE; l = Math.cos(q) * LANE; hx = d[0] * Math.cos(q) - r[0] * Math.sin(q); hz = d[1] * Math.cos(q) - r[1] * Math.sin(q); o.up = 0 } else if (s < 2 * D + TURN) { a = 2 * D + TURN - s; l = -LANE; hx = -d[0]; hz = -d[1]; o.up = 0 } else { const q = (s - 2 * D - TURN) / LANE; a = -Math.sin(q) * LANE; l = -Math.cos(q) * LANE; hx = -d[0] * Math.cos(q) + r[0] * Math.sin(q); hz = -d[1] * Math.cos(q) + r[1] * Math.sin(q); o.up = 0 }
    o.x = from[0] + d[0] * a + r[0] * l; o.z = from[1] + d[1] * a + r[1] * l; o.y = this.y(clamp(a, 0, D)); o.hx = hx; o.hz = hz; o.a = a; return o
  }
  // the next chair with a free place, and how long until it arrives
  next(t, taken) { let best = null; for (let i = 0; i < this.count; i++) { const s = this.chairS(i, t), w = (((this.load - s) % this.loop) + this.loop) % this.loop; if (w < 5) continue; for (let k = 0; k < SLOTS.length; k++) if (!taken(i, k) && (!best || w < best.w - 0.01)) best = { chair: i, slot: k, w } } return best }
}

const UPV = [0, 1, 0], tmp = {}
export class Lifts {
  constructor(world) { this.w = world; this.list = world.head.lifts.map((d) => new Lift(d, world.terrain)) }
  taken(lift, me) { return (c, k) => this.w.riders.some((r) => r !== me && r.seat?.lift === lift.id && r.seat.chair === c && r.seat.slot === k) }
  get(id) { return this.list.find((l) => l.id === id) }
  near(x, z, r = 16) { return this.list.find((l) => Math.hypot(l.from[0] + l.r[0] * LANE - x, l.from[1] + l.r[1] * LANE - z) < r) }
  board(r, lift, together = null) {
    const t = this.w.clock; let n = null; if (together?.seat?.lift === lift.id && !this.taken(lift, r)(together.seat.chair, 1 - together.seat.slot)) n = { chair: together.seat.chair, slot: 1 - together.seat.slot }; n ??= lift.next(t, this.taken(lift, r)); if (!n) return false
    r.seat = { lift: lift.id, chair: n.chair, slot: n.slot, wait: true, from: [...r.p], t: 0 }; r.setMode('seat'); r.phi = 0; r.combo = null; r.tow = null; r.emit('queue', { lift: lift.id }); return true
  }
  // hop to a chair close to the top (used for the fast-forward)
  skip(r) { const l = this.get(r.seat?.lift); if (!l || r.seat.wait) return false; const t = this.w.clock, tk = this.taken(l, r); let b = null; for (let i = 0; i < l.count; i++) { const s = l.chairS(i, t); if (s < l.unload - 14 && s > (b?.s ?? l.chairS(r.seat.chair, t)) && !tk(i, r.seat.slot)) b = { i, s } } if (b) { r.seat.chair = b.i; r.emit('skip') } return !!b }
  step(r, dt) {
    const S = r.seat, l = this.get(S.lift); if (!l) return; S.t += dt; const s = l.chairS(S.chair, this.w.clock), side = SLOTS[S.slot]
    if (S.wait) { const x = l.from[0] + l.d[0] * l.load + l.r[0] * (LANE + side), z = l.from[1] + l.d[1] * l.load + l.r[1] * (LANE + side), k = smooth(0, 1.1, S.t), px = lerp(S.from[0], x, k), pz = lerp(S.from[2], z, k); r.p[0] = px; r.p[2] = pz; r.p[1] = this.w.terrain.height(px, pz); r.v[0] = r.v[1] = r.v[2] = 0; r.L = 0.86; this.pose(r, l.d[0], l.d[1], 0.85); const dist = (((l.load - s) % l.loop) + l.loop) % l.loop; if (S.t > 1.1 && (dist < SPEED * dt * 2 || dist > l.loop - 1.5)) { S.wait = false; S.t = 0; r.emit('seat', { lift: l.id }) } return }
    const o = l.at(s, tmp), k = smooth(0, 0.35, S.t), sway = Math.sin(this.w.clock * 0.9 + S.chair) * 0.03 * smooth(20, 80, o.a), rx = -o.hz, rz = o.hx; r.L = lerp(0.8, 0.6, k); r.p[0] = o.x + rx * (side + sway * 2) + o.hx * 0.34; r.p[2] = o.z + rz * (side + sway * 2) + o.hz * 0.34; const y = o.y - HANG - SEAT + 0.02; r.p[1] = lerp(Math.max(y, this.w.terrain.height(r.p[0], r.p[2])), y, smooth(0, 1.5, S.t)); const y2 = l.at(Math.min(l.D, s + 1), {}).y; r.v[0] = o.hx * SPEED; r.v[1] = (y2 - o.y) * SPEED; r.v[2] = o.hz * SPEED; this.pose(r, o.hx, o.hz, 0.85); r.modeT += dt
    if (s > l.unload && s < l.D + 6) this.drop(r, l)
  }
  pose(r, hx, hz, turn) { const a = Math.atan2(hx, hz) + (r.goofy ? -turn : turn); r.yaw = a; r.q = fromBasis(UPV, [Math.sin(a), 0, Math.cos(a)], r.q); r.n[0] = 0; r.n[1] = 1; r.n[2] = 0; r.c[0] = r.p[0]; r.c[1] = r.p[1] + r.L; r.c[2] = r.p[2] }
  drop(r, l) { const x = l.from[0] + l.d[0] * (l.D + 2) + l.r[0] * (LANE + 1.5 + SLOTS[r.seat.slot]), z = l.from[1] + l.d[1] * (l.D + 2) + l.r[1] * (LANE + 1.5 + SLOTS[r.seat.slot]), g = r.goofy; r.spawn(x, z, Math.atan2(l.d[0], l.d[1]), 4); r.goofy = g; r.emit('unload', { lift: l.id }) }
}
export { wrapPi }
