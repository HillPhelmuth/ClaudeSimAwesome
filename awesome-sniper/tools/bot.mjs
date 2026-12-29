// A clumsy first-time player for the checks. He sees with a delay, aims with a shaky hand, misreads the card now and then,
// misjudges the wind, and knows only what a player knows: what is in the glass, the data card, and the spotter's words.
import { rng, wrapPi } from '../src/sim/noise.js'
const gauss = (R) => Math.sqrt(-2 * Math.log(1 - R() * 0.99999)) * Math.cos(6.2831853 * R())
const num = (s) => (s === 'half a' ? 0.5 : +s), R2 = Math.hypot
export class Bot {
  constructor(w, { seed = 1, skill = 0 } = {}) { this.w = w; this.P = w.player; this.R = rng(seed * 7919 + 13); this.see = []; this.vel = [0, 0]; this.on = 0; this.wait = 0; this.log = []; this.skill = skill; this.tries = 0; this.heard = 0; this.words = [] }
  g(s = 1) { return gauss(this.R) * s * (1 - this.skill * 0.6) }
  // what was said since he last listened
  listen() { const w = this.w, L = (w.log ?? []).filter((e) => e.k === 'say' && e.t > this.heard); if (L.length) this.heard = L.at(-1).t; return L.map((e) => e.text) }
  // steer the crosshair onto a point: late, jerky, and never quite still
  steer(at, dt) {
    const P = this.P, e = P.eye(), F = P.frame(), d = at.map((v, i) => v - e[i]), x = wrapPi(Math.atan2(d[0], -d[2]) - F.yaw) * 1000, y = (Math.atan2(d[1], R2(d[0], d[2])) - F.pitch) * 1000; this.see.push([x, y]); const q = this.see.length > 13 ? this.see.shift() : this.see[0], far = R2(...q), cap = P.scoped ? 9 : 900, fine = P.scoped ? 0.05 : 1.5
    for (let i = 0; i < 2; i++) { const want = Math.max(-cap, Math.min(cap, q[i] * 2.6)); this.vel[i] += (want + this.g(0.22) * Math.abs(want) + this.g(fine) - this.vel[i]) * Math.min(1, dt * 9) } P.turn(this.vel[0] * dt * 0.001, this.vel[1] * dt * 0.001); return far
  }
  // the number of clicks he puts on for a distance and a wind, as he reads them off the card
  dial(dist, wind) { const P = this.P, G = P.G, rows = G.card(this.w.env, P.p[1], 1300), k = dist / 50 - 1, i = Math.max(0, Math.min(rows.length - 2, Math.floor(k) + (this.R() < 0.12 * (1 - this.skill) ? (this.R() < 0.5 ? -1 : 1) : 0))), u = k - Math.floor(k), up = rows[i].up + (rows[i + 1].up - rows[i].up) * u, side = -(rows[i].wind * wind * (1 + this.g(0.33)) + rows[i].drift), c = G.scope.click / 0.001; G.click(Math.round(up / c) - G.up, Math.round(side / c) - G.side); G.focus = dist; this.wait = 1.5 + this.R() * 2 }
  // turn a spoken distance, wind or correction into something to do
  hear() {
    for (const t of this.listen()) { this.words.push(t); let m = t.match(/^(\d+) metres\. (No wind|Wind (left|right) to \w+, ([\d.]+))/); if (m) { this.told = { d: +m[1], wind: m[3] ? (m[3] === 'left' ? 1 : -1) * +m[4] * (this.R() < 0.05 ? -1 : 1) : 0, t: this.w.t } } m = t.match(/^Miss\. (.*)\.$/); if (m) { const G = this.P.G, c = G.scope.click / 0.001; for (const p of m[1].split(', ')) { const q = p.match(/^(high|low|right|left) (half a|[\d.]+)/); if (!q) continue; const n = Math.round((num(q[2]) * (1 + this.g(0.2))) / c); if (q[1] === 'high') G.click(-n); if (q[1] === 'low') G.click(n); if (q[1] === 'right') G.click(0, -n); if (q[1] === 'left') G.click(0, n) } this.wait = Math.max(this.wait, 1.2 + this.R()) } if (/^Officer/.test(t)) this.desc = { t: this.w.t, text: t } }
  }
  // one step of shooting at somebody. Returns true when he fires
  shoot(m, dt) {
    const P = this.P, G = P.G, I = { hold: false }; this.hear(); if (this.askAt === undefined || (this.askAt < this.w.t - 40 && !this.told)) { this.askAt = this.w.t + 0.4; this.told = null } P.scoped = P.busy <= 0; const far = this.steer(m.chest(), dt); if (!this.told) { if (this.w.t > this.askAt && far < 5 && !this.asked) { this.w.mate?.ask(); this.asked = true } return [I, false] } if (this.dialled !== this.told) { this.dialled = this.told; this.dial(this.told.d, this.told.wind) } this.wait -= dt; if (this.wait > 0 || G.busy > 0) return [I, false]; if (G.rounds < 1) { G.reload(); return [I, false] }
    I.hold = far < 1.5 && P.S.o2 > 0.2; this.tries += dt; const ok = this.tries > 7 ? 0.7 : 0.32; this.on = far < ok ? this.on + dt : 0; if (this.on < 0.12 || m.speed > 0.4) return [I, false]; P.turn(this.g(0.09) * 0.001, this.g(0.09) * 0.001); const out = this.w.fire(); this.on = 0; this.tries = 0; if (out === 'fired') { this.wait = 1.6 + this.R(); return [I, true] } return [I, false]
  }
  // walk or run along a way as someone would with a map: straight from point to point, looking where he goes
  walk(to, dt, { run = false } = {}) {
    const P = this.P, w = this.w; P.scoped = false; if (P.stance !== 'stand' && P.busy <= 0) P.stanceTo('stand'); if (!this.way || this.wayTo !== to) { this.wayTo = to; this.way = w.nav.route([P.p[0], P.p[2]], to) } while (this.way.length > 1 && R2(this.way[0][0] - P.p[0], this.way[0][1] - P.p[2]) < 4) this.way.shift(); const q = this.way[0], y = wrapPi(Math.atan2(q[0] - P.p[0], -(q[1] - P.p[2])) - P.yaw), S = P.S; P.turn(Math.max(-3, Math.min(3, y * 4)) * dt, (0 - S.pitch) * dt * 3); this.puff = this.puff ? S.stamina < 0.65 : S.stamina < 0.12
    if (this.stuckAt === undefined || w.t - this.stuckT > 4) { if (this.stuckAt && R2(P.p[0] - this.stuckAt[0], P.p[2] - this.stuckAt[1]) < 1.5) { this.way = null; this.side = this.R() < 0.5 ? 1 : -1; this.sideT = w.t + 1.5 } this.stuckAt = [P.p[0], P.p[2]]; this.stuckT = w.t } return { mz: Math.abs(y) < 1 ? 1 : 0.2, mx: w.t < (this.sideT ?? 0) ? this.side : 0, run: run && !this.puff && Math.abs(y) < 0.6 }
  }
}
