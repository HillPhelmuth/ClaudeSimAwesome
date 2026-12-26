// The locals: riders who pick runs, hit the park, queue for the chair, and session a spot with you when you mark one.
import { Brain, TRICKS, boosterHits, parkHits } from './ai.js'
import { rng } from './noise.js'

export const LOCALS = [
  { name: 'Ines', outfit: 1, board: 3, style: 'park', goofy: 1 }, { name: 'Tobi', outfit: 2, board: 0, style: 'all' }, { name: 'Mags', outfit: 3, board: 4, style: 'pow', goofy: 1 }, { name: 'Koa', outfit: 4, board: 2, style: 'park' },
  { name: 'Wren', outfit: 5, board: 1, style: 'all' }, { name: 'Dev', outfit: 6, board: 5, style: 'groom' }, { name: 'Sol', outfit: 7, board: 3, style: 'pow' }, { name: 'Pim', outfit: 0, board: 4, style: 'park', goofy: 1 },
]
const RUNS = { top: { park: ['backbone', 'longway'], all: ['backbone', 'corvane', 'longway'], pow: ['corvane', 'corvane', 'backbone'], groom: ['backbone', 'longway'] }, mid: { park: ['parkway'], all: ['lantern', 'parkway', 'lantern'], pow: ['lantern'], groom: ['lantern'] } }
export class Crew {
  constructor(world, n = 6, seed = 3) { this.w = world; this.rand = rng(seed); this.list = []; for (let i = 0; i < n; i++) this.add(LOCALS[i % LOCALS.length], i) }
  add(who, i) {
    const w = this.w, H = w.head.routes, id = ['parkway', 'lantern', 'backbone', 'corvane', 'longway', 'parkway', 'lantern', 'backbone'][i % 8], L = H[id].line, k = Math.floor(this.rand() * L.length * 0.55) + 2, q = L[k], r = w.add({ x: q[0], z: q[1], yaw: Math.atan2(L[k + 1][0] - q[0], L[k + 1][1] - q[1]), goofy: !!who.goofy, seed: i + 11 }); r.who = who; r.bot = true; const c = { r, who, id, t: 0, state: 'ride' }; this.list.push(c); this.go(c, id); return c
  }
  pick(c, a) { return a[Math.floor(this.rand() * a.length)] }
  go(c, id) {
    const w = this.w, R = w.head.routes[id]; c.id = id; c.state = 'ride'; c.t = 0; const tr = () => TRICKS[Math.floor(this.rand() * (c.who.style === 'park' ? 5 : 3))], P = w.head.park
    if (id === 'parkway') { const lane = this.rand() < 0.55 ? 'jumps' : 'rails', hits = parkHits(w, lane, tr), line = R.line.slice(0, -3).map((q) => q.slice()), x = hits[0].x; for (let z = -8; z < 660; z += 8) line.push([x, P.z + z]); line.push(...w.head.routes.parkout.line.slice(1)); this.plan(c, { line, speed: 12.5, swing: 3, hits }); return }
    this.plan(c, { line: R.line, speed: R.groomed ? 14 + this.rand() * 4 : 12.5, swing: R.groomed ? 4 + this.rand() * 5 : 2.5, hits: R.groomed ? [] : boosterHits(w, id, tr) })
  }
  plan(c, p) { if (c.r.brain) c.r.brain.set(p); else new Brain(c.r, p, c.r.id + 5) }
  // ride the few metres from the end of a run to the chair
  walk(c) { const l = this.nearest(c.r), x = l.from[0] + l.r[0] * 2.9 - l.d[0] * 3, z = l.from[1] + l.r[1] * 2.9 - l.d[1] * 3, [a, , b] = c.r.p, line = []; for (let i = 0; i <= 12; i++) line.push([a + ((x - a) * i) / 12, b + ((z - b) * i) / 12]); c.state = 'walk'; c.t = 0; c.lift = l; this.plan(c, { line, speed: 4, swing: 0 }) }
  nearest(r) { return this.w.lifts.list.reduce((b, l) => (Math.hypot(l.from[0] - r.p[0], l.from[1] - r.p[2]) < Math.hypot(b.from[0] - r.p[0], b.from[1] - r.p[2]) ? l : b)) }
  // join a player's marker: a few laps of the same feature
  session(spot, n = 3) { this.spot = spot; let k = 0; for (const c of this.list) { if (k >= n) break; if (c.r.mode === 'seat' && !spot) continue; if (Math.hypot(c.r.p[0] - spot.x, c.r.p[2] - spot.z) < 1800 && c.who.style !== 'groom') { c.laps = 4; k++ } } }
  step(dt, people) {
    for (const c of this.list) {
      const r = c.r, seen = people.some((p) => Math.hypot(p[0] - r.p[0], p[2] - r.p[2]) < 170); c.t += dt
      if (r.mode === 'seat') { if (r.seat.wait) continue; if (r.seat.t > 9 && !seen && !people.some((p) => Math.hypot(p[0] - r.p[0], p[2] - r.p[2]) < 420) && this.rand() < dt * 0.05) this.w.lifts.skip(r); c.state = 'lift'; continue }
      if (c.state === 'lift') { const top = this.w.terrain.height(r.p[0], r.p[2]) > 1000 ? 'top' : 'mid', id = this.pick(c, RUNS[top][c.who.style]); if (top === 'mid' && this.rand() < 0.35 && c.who.style !== 'park') { this.walk(c); continue } this.go(c, id); continue }
      // session laps: drop in above the marked spot, out of sight of nobody but quick about it
      if (c.laps > 0 && this.spot && (r.brain.done || c.state !== 'session' || c.t > 40) && !(seen && c.state !== 'session')) { c.laps--; const s = this.spot, line = []; for (let i = -4; i < 14; i++) line.push([s.x + s.ux * i * 8, s.z + s.uz * i * 8]); r.spawn(line[0][0] + (this.rand() - 0.5) * 3, line[0][1], Math.atan2(s.ux, s.uz), 3); c.state = 'session'; c.t = 0; const hits = [...parkHits(this.w, 'jumps', () => this.pick(c, TRICKS)), ...parkHits(this.w, 'rails')].filter((h) => Math.abs(h.x - s.x) < 6 && h.z > s.z - 26 && h.z < s.z + 90); this.plan(c, { line, speed: 12, swing: 0, hits }); continue }
      if (r.brain.done) { if (c.state === 'walk') { if (!this.w.lifts.board(r, c.lift)) c.t = 0; continue } this.walk(c); continue }
      if (c.state === 'walk' && c.t > 26) { this.w.lifts.board(r, c.lift); continue }
      if (r.brain.stuck > 9 && !seen) { const L = r.brain.plan.line, q = L[Math.min(L.length - 3, r.brain.i + 4)], q2 = L[Math.min(L.length - 1, r.brain.i + 6)]; r.spawn(q[0], q[1], Math.atan2(q2[0] - q[0], q2[1] - q[1]), 3); r.brain.stuck = 0 }
    }
  }
}
