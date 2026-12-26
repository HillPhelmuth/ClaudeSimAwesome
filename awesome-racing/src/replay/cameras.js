// Where a broadcast crew would stand: spots beside the road with a clear view of it, and the shots a director cuts between.
import * as THREE from 'three'
import { clamp, damp, smooth } from '../sim/noise.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), GAP = 170
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }
export const SHOTS = { tv: 'Broadcast', side: 'Trackside', heli: 'Helicopter', chase: 'Chase', low: 'Camera car', wheel: 'Front wheel', orbit: 'Circling', cockpit: 'Cockpit', helmet: 'Helmet', free: 'Free' }
export const INSIDE = ['cockpit', 'helmet']

// one camera spot for each stretch of road
export function survey(T) {
  const n = Math.max(3, Math.round(T.n / GAP)), step = T.n / n, trees = T.a.trees, cell = new Map(), key = (x, z) => `${Math.floor(x / 6)},${Math.floor(z / 6)}`, f = {}, spots = []; for (let i = 0; i < trees.length; i += 4) { const k = key(trees[i], trees[i + 1]), l = cell.get(k); if (l) l.push(i); else cell.set(k, [i]) }
  const woods = (x, z, r) => { for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const i of cell.get(`${Math.floor(x / 6) + a},${Math.floor(z / 6) + b}`) ?? []) if (Math.hypot(trees[i] - x, trees[i + 1] - z) < r) return true; return false }
  const clear = (e, p) => { for (let i = 1; i < 14; i++) { const k = i / 14, x = e[0] + (p[0] - e[0]) * k, y = e[1] + (p[1] - e[1]) * k, z = e[2] + (p[2] - e[2]) * k; if (T.landHeight(x, z) > y - 0.1 || (i > 1 && i < 12 && woods(x, z, 1.4))) return false } return true }
  for (let i = 0; i < n; i++) {
    let best = null; const mid = (i + 0.5) * step; for (const ds of [-45, -15, 15, 45]) for (const side of [1, -1]) for (const off of [3.2, 6.5, 12, 20]) for (const h of [0.9, 1.9, 4.2, 8]) {
      const s = T.loop ? T.wrap(mid + ds) : clamp(mid + ds, 5, T.n - 6), d = side * (T.half(s, side) + off), p = T.point(s, d), road = T.roadHeight(Math.floor(s), 0), land = T.landHeight(p[0], p[2]), base = land > road + 11 || land < road - 9 ? null : land; if (base === null || T.deck?.[Math.floor(s)] || woods(p[0], p[2], 2.6)) continue; const y = base + h; if (y < road - 0.6) continue
      if (T.loop) { let close = false; for (let k = 0; k < T.n; k += 14) { if (Math.abs(T.gap?.(k, s) ?? k - s) < 60) continue; const L = T.a.line; if (Math.hypot(L[k * 4] - p[0], L[k * 4 + 1] - p[2]) < 11) { close = true; break } } if (close) continue }
      let score = 0; for (let a = -75; a <= 85; a += 20) { const q = T.wrap(s + a); if (!T.loop && (s + a < 2 || s + a > T.n - 3)) continue; const r = T.point(q, 0); if (clear([p[0], y, p[2]], [r[0], r[1] + 0.7, r[2]])) score += 1 } score += (T.raceBend(s) * side < 0 ? 0.7 : 0) - Math.abs(off - 7) * 0.035 - Math.abs(h - (hash(i) > 0.5 ? 1.2 : 4.2)) * 0.09; if (!best || score > best.score) best = { score, s, side, off, h, p: [p[0], y, p[2]] }
    }
    T.frame(mid, f); if (best && best.score > 2.5) spots.push({ ...best, i, a: i * step, b: (i + 1) * step })
  }
  return spots
}

export class Crew {
  constructor(track) { this.T = track; this.spots = survey(track); this.fov = 40; this.aim = V(); this.dir = V(0, 0, 1); this.cut = true; this.type = null; this.spot = null; this.t = 0 }
  // the spot covering a place on the road, or the nearest one
  spotAt(s) { let b = null, bd = 1e9; for (const q of this.spots) { const d = Math.abs(this.T.loop ? ((s - q.s + this.T.n * 1.5) % this.T.n) - this.T.n / 2 : s - q.s); if (d < bd) { bd = d; b = q } } return bd < GAP * 1.6 ? b : null }
  // what the director shows: decided by where the car is, so scrubbing back gives the same cut
  direct(car, own) { const k = Math.floor(car.s / GAP), lap = Math.max(0, car.lap ?? 0), h = hash(k * 1.7 + lap * 13.3); if (car.speed < 4) return 'orbit'; if (!this.spotAt(car.s)) return h < 0.6 ? 'heli' : 'low'; return h < 0.64 ? 'side' : h < 0.77 ? 'heli' : h < 0.87 ? 'low' : h < 0.93 ? 'wheel' : own ? 'cockpit' : 'chase' }
  floor(p, gap) { const g = Math.max(this.T.height(p.x, p.z), this.T.sea ?? -1e9) + gap; if (p.y < g) p.y = g }
  // aims the camera for every shot that is not one of the driving views
  film(cam, type, c, dt, time, others = []) {
    const o = V(...c.o), F = V(...c.F), L = V(...c.L), U = V(...c.U), mid = o.clone().addScaledVector(U, 0.55), spot = type === 'side' ? this.spotAt(c.s) : null, cut = this.cut || type !== this.type || (spot && spot !== this.spot); if (type === 'side' && !spot) type = 'heli'; this.type = type; this.spot = spot; this.cut = false; this.t += dt; const sway = (k) => Math.sin(this.t * 0.9 * k) * 0.6 + Math.sin(this.t * 2.3 * k + k) * 0.3 + Math.sin(this.t * 6.1 * k) * 0.1; cam.up.set(0, 1, 0); cam.near = 0.12
    if (type === 'side') {
      // an operator on a tripod: pans with the car, zooms to hold its size, never perfectly steady
      const d = V(...spot.p).distanceTo(mid), want = clamp((Math.atan(4.7 / (d * lerpSize(d) * 2 * cam.aspect)) * 360) / Math.PI, 5, 52), lead = mid.clone().addScaledVector(V(...c.v), 0.05); if (cut) { this.fov = want; this.aim.copy(lead) } this.fov = damp(this.fov, want, 2.6, dt); this.aim.lerp(lead, 1 - Math.exp(-dt * 16)); if (this.aim.distanceTo(lead) > d * 0.08) this.aim.lerp(lead, 0.5); cam.position.set(...spot.p); cam.fov = this.fov; cam.lookAt(this.aim); const w = this.fov * 0.00016; cam.rotateY(sway(1) * w); cam.rotateX(sway(1.37) * w); return { type, cut }
    }
    if (type === 'heli') { const a = Math.sin(time * 0.05 + 1) * 1.4 + 2.6, h = V(F.x, 0, F.z).normalize(); if (cut) this.dir.copy(h); this.dir.lerp(h, 1 - Math.exp(-dt * 0.5)).normalize(); const d = this.dir.clone().applyAxisAngle(UP, a), p = mid.clone().addScaledVector(d, 27); p.y += 15; this.floor(p, 11); if (cut) this.eye = p.clone(); this.eye.lerp(p, 1 - Math.exp(-dt * 6)); cam.position.copy(this.eye); cam.fov = 26; if (cut) this.aim.copy(mid); this.aim.lerp(mid, 1 - Math.exp(-dt * 14)); cam.lookAt(this.aim); cam.rotateZ(sway(0.4) * 0.012); return { type, cut } }
    if (type === 'low') { const h = V(F.x, F.y * 0.7, F.z).normalize(), ahead = hash(Math.floor(c.s / GAP)) > 0.4 ? 1 : -1; const tight = (k) => others.some((q) => Math.hypot(q.o[0] - o.x - this.dir.x * k * 6.6, q.o[2] - o.z - this.dir.z * k * 6.6) < 4.6); if (cut) { this.dir.copy(h); this.side = tight(ahead) && !tight(-ahead) ? -ahead : ahead; this.up = 0 } this.up = damp(this.up, tight(this.side) ? 2.3 : 0, 3, cut ? 9 : dt); this.dir.lerp(h, 1 - Math.exp(-dt * 5)).normalize(); const p = o.clone().addScaledVector(this.dir, this.side * 6.6).addScaledVector(L, 1.3 * Math.sin(time * 0.23)); p.y += 0.62 + this.up; this.floor(p, 0.4); cam.position.copy(p); cam.fov = 40; cam.lookAt(o.x + F.x * 0.4 * this.side, o.y + 0.62, o.z + F.z * 0.4 * this.side); cam.rotateZ(sway(1.7) * 0.004 * smooth(5, 50, c.speed)); return { type, cut } }
    if (type === 'wheel') { const w = c.wheels[0], S = c.spec, x = S.size[0] * 0.5 + 0.42; cam.position.copy(o).addScaledVector(L, x).addScaledVector(U, 0.62).addScaledVector(F, S.hubs[0][2] - 1.75); cam.up.copy(U); cam.fov = 58; cam.near = 0.06; cam.lookAt(o.clone().addScaledVector(L, S.hubs[0][0] * 0.92).addScaledVector(U, 0.42 + w.y * 0.3).addScaledVector(F, S.hubs[0][2] + 0.25)); cam.rotateZ(sway(5) * 0.003 * smooth(5, 50, c.speed)); cam.rotateX(sway(7.3) * 0.0025 * smooth(5, 50, c.speed)); return { type, cut } }
    const a = Math.atan2(F.x, F.z) + time * 0.22, p = mid.clone().add(V(Math.sin(a) * 6.4, 0.75 + 0.5 * Math.sin(time * 0.17), Math.cos(a) * 6.4)); this.floor(p, 0.35); cam.position.copy(p); cam.fov = 38; cam.lookAt(mid); return { type: 'orbit', cut }
  }
}
// close cars fill more of the frame than distant ones
const lerpSize = (d) => 0.2 + 0.16 * smooth(60, 12, d)
