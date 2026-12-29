// The men on the range: a paper one to zero on, and steel ones that stand, pop up, or walk along a rail. All steel men fall when hit and get up again.
import { clamp, damp, smooth } from './noise.js'
// outline of a standing man, 1.8 m: across and up from his heels, counter-clockwise
const SIDE = [[0.015, 0], [0.16, 0], [0.165, 0.07], [0.135, 0.12], [0.15, 0.46], [0.182, 0.78], [0.215, 0.74], [0.262, 0.78], [0.29, 1.08], [0.268, 1.36], [0.2, 1.47], [0.078, 1.515], [0.07, 1.56], [0.1, 1.62], [0.102, 1.7], [0.07, 1.775]]
const both = (S, mid) => [...S, ...(mid ? [mid] : []), ...S.map(([x, y]) => [-x, y]).reverse()]
export const TALL = 1.8, HEART = 1.25, BASE = 0.45, BOARD = 0.62, SCENE = { 100: 'paper', 200: 'pop', 300: 'walk', 400: 'still', 500: 'pop', 600: 'still', 700: 'run', 800: 'still', 900: 'walk', 1000: 'still' }, RAIL = { walk: [5, 1.4], run: [8, 3] }
export const MAN = [...both(SIDE, [0, 1.8]), [0, 0.74]]
// the printed man: from the hips up, cut off by the edge of the board. The bull is his heart, at 0, 0
export const PRINT = both([[0.268, HEART - 0.6], ...SIDE.slice(8)].map(([x, y], i) => [x, i ? y : HEART - 0.6]), [0, 1.8]).map(([x, y]) => [x, y - HEART])
const inside = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > y !== P[j][1] > y && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c }
export class Target {
  // c: what to aim at. It moves with the man, and everybody who asks for it gets the living one
  constructor(q) { Object.assign(this, q); this.paper = q.kind === 'paper'; this.moving = true; this.rest = [...q.c]; this.c = [...q.c]; this.side = [-Math.sin(q.yaw), 0, Math.cos(q.yaw)]; this.back = [Math.cos(q.yaw), 0, Math.sin(q.yaw)]; this.at = 0; this.v = 0; this.way = 1; this.wait = 0; this.tilt = 0; this.want = 0; this.up = 0; this.clock = q.kind === 'pop' ? 3 + q.d / 100 : 0; this.holes = []; this.hits = 0 }
  update(dt) {
    if (this.paper) return; const r = RAIL[this.kind], was = this.at; if (this.up > 0 && (this.up -= dt) <= 0) this.want = 0
    if (this.kind === 'pop' && this.up <= 0 && (this.clock -= dt) <= 0) { this.want = this.want ? 0 : 1; this.clock = this.want ? 4 : 7 }
    if (r && this.up <= 0 && this.tilt < 0.3) { if (this.wait > 0) this.wait -= dt; else { this.at = clamp(this.at + this.way * r[1] * dt, -r[0], r[0]); if (Math.abs(this.at) >= r[0]) { this.way = -this.way; this.wait = 1.6 } } }
    this.v = (this.at - was) / dt; this.tilt = damp(this.tilt, this.want, this.want ? 11 : 3.2, dt); for (let i = 0; i < 3; i++) this.c[i] = this.rest[i] + this.side[i] * this.at
  }
  get down() { return this.tilt > 0.5 }
  // where a line meets it: distance along, and the place on the man (across, up from the heart)
  ray(p, d, len) { if (this.tilt > 0.35) return null; const n = this.back, k = n[0] * d[0] + n[2] * d[2]; if (Math.abs(k) < 0.05) return null; const t = ((this.c[0] - p[0]) * n[0] + (this.c[2] - p[2]) * n[2]) / k; if (t < 0 || t > len) return null; const x = (p[0] + d[0] * t - this.c[0]) * this.side[0] + (p[2] + d[2] * t - this.c[2]) * this.side[2], y = p[1] + d[1] * t - this.c[1]; if (this.paper ? Math.max(Math.abs(x), Math.abs(y)) > BOARD : !inside(MAN, x, y + HEART)) return null; return { t, x, y, n: n.map((v) => (k > 0 ? -v : v)) } }
  strike(h) { this.holes.push({ x: h.x, y: h.y, old: false }); if (this.holes.length > 24) this.holes.shift(); this.hits++; if (!this.paper) { this.want = 1; this.up = 2.4 } }
  // holes from before the last turn of a knob are pasted over, so that only the new group stands out
  paste() { for (const h of this.holes) h.old = true }
  // columns: across, up, towards the shooter, heart. Falls backwards about its heels
  pose() { const a = smooth(0, 1, this.tilt) * 1.5, c = Math.cos(a), s = Math.sin(a), b = this.back, y = this.paper ? 0 : HEART, o = this.c; return [...this.side, 0, b[0] * s, c, b[2] * s, 0, -b[0] * c, s, -b[2] * c, 0, o[0] + b[0] * s * y, o[1] - y + c * y, o[2] + b[2] * s * y, 1] }
}
