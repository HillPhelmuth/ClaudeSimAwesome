import { bodyMid } from './anatomy.js'
import { explore, playerNav } from '../levels/check.js'
import { goalDone } from './goals.js'
import { angDiff, clamp, dist, distXZ, Rng, sub, turn } from './vec.js'
import { DT } from './world.js'

// A stand-in for a person, used to test whole levels. It sees late, turns at a limited speed, aims a little off,
// dodges only some of what comes at it and never uses anything a player could not know.
export const SKILL = {
  normal: { react: 0.26, spin: 7.5, err: 0.05, dodge: 0.45, think: 0.16 },
  clumsy: { react: 0.42, spin: 4.6, err: 0.095, dodge: 0.18, think: 0.3 },
  good: { react: 0.18, spin: 11, err: 0.028, dodge: 0.75, think: 0.1 },
}
const RANGE = { 2: [0, 12], 3: [4, 34], 4: [7, 40], 5: [6, 90], 1: [0, 60], 6: [0, 30] }

export class Bot {
  constructor(w, { skill = 'normal', seed = 5 } = {}) {
    this.w = w; this.k = SKILL[skill]; this.rng = new Rng(seed * 7919); this.yaw = w.player.yaw; this.pitch = 0; this.nav = playerNav(w); this.nav.off = this.off_; this.goals = [...w.def.goals]; this.D = null; this.goalKey = ''; this.off = [0, 0]; this.offTo = [0, 0]; this.seenT = new Map(); this.t = 0; this.side = 1; this.sideT = 0; this.best = Infinity; this.bestT = 0; this.stuck = []; this.log = []; this.trail = []; this.dry = 0; this.roam = null; this.roamT = 0
    void explore
  }
  doneGoal(g) { return goalDone(this.w, g, (this.reached ??= new Set())) }
  target(g) {
    const w = this.w, L = w.level, nav = this.nav, at = (b) => nav.nodes.filter((n) => n.x > b[0] && n.x < b[3] && n.z > b[2] && n.z < b[5] && n.y + 0.6 > b[1] && n.y + 0.6 < b[4])
    if (g === 'exit') return at(w.def.exitBox)
    const i = L.items.find((x) => x.kind === g && !x.gone); if (i) return [nav.find(...i.pos, 3, 2)]
    const a = L.arenas.find((x) => x.id === g); if (a) return at(a.box)
    const l = L.levers.find((x) => x.id === g); if (l) { const near = nav.nodes.filter((n) => Math.hypot(n.x - l.pos[0], n.z - l.pos[2]) < 2.3 && l.pos[1] - n.y > 0 && l.pos[1] - n.y < 3); return near }
    const d = L.byId[g]; if (d) return at([d.box[0] - 1, d.box[1] - 0.5, d.box[2] - 1, d.box[3] + 1, d.box[4], d.box[5] + 1])
    if (g.startsWith('at:')) return [nav.find(...g.slice(3).split(',').map(Number), 3, 2)]
    return []
  }
  // Doors this player could not open now are walls to the bot too.
  turned = (n) => !!n.spin?.some((id) => this.w.level.byId[id].solid.active)
  shut = (n) => { if (n.spin?.length > 1) return true; if (n.door === null) return false; const d = this.w.level.byId[n.door]; if (!d.height) return !d.gone; if (d.open > 0.5) return false; if (d.locked) return true; const p = this.w.player; return !!((d.key && !p.keys.includes(d.key)) || (d.lever && !d.unlocked) || (d.after && !this.w.level.arenas.find((a) => a.id === d.after)?.done) || d.secret || (d.side && !d.unlocked && !this.sideOk(d))) }
  // Lifts that have not been switched on lead nowhere.
  off_ = (l) => !!l.mover && !this.w.level.movers.find((m) => m.id === l.mover).on
  sideOk(d) { const c = d.side[0] ? (d.box[2] + d.box[5]) / 2 : (d.box[0] + d.box[3]) / 2; return (this.w.player.pos[d.side[0] ? 2 : 0] - c) * d.side[1] > 0 }

  step() {
    const w = this.w, p = w.player, c = { mx: 0, mz: 0, yaw: this.yaw, pitch: this.pitch }
    this.t += DT
    if (p.dead) return c
    if (w.tick % 24 === 0) this.think()
    this.move(c); this.fight(c)
    c.yaw = this.yaw; c.pitch = this.pitch
    // Movement was worked out as a direction in the world; turn it into keys (eight directions, like a keyboard).
    const [x, z] = this.want ?? [0, 0], L = Math.hypot(x, z)
    if (L > 0.05) { const a = Math.round((Math.atan2(-x, -z) - this.yaw) / (Math.PI / 4)) * (Math.PI / 4); c.mz = Math.round(Math.cos(a) * 1.2) > 0 ? 1 : Math.round(Math.cos(a) * 1.2) < 0 ? -1 : 0; c.mx = -Math.sign(Math.round(Math.sin(a) * 1.2)); if (L < 0.5) { c.mx *= 0.4; c.mz *= 0.4 } }
    return c
  }

  think() {
    const w = this.w, p = w.player, L = w.level
    while (this.goals.length && this.doneGoal(this.goals[0])) { this.log.push([this.goals[0], Math.round(w.time)]); this.goals.shift(); this.goalKey = '' }
    // Doors that changed mean the way may have changed.
    const key = this.goals[0] + '|' + L.doors.map((d) => (d.open > 0.5 ? 1 : 0)).join('') + p.keys.join() + L.movers.map((m) => m.on ? 1 : 0).join('') + L.cracks.map((d) => +d.gone).join('')
    if (key !== this.goalKey && this.goals.length) { this.goalKey = key; this.D = this.nav.flood(this.target(this.goals[0]).filter(Boolean), { closed: this.shut }); this.D = Float32Array.from(this.D); this.best = Infinity; this.bestT = this.t }
    for (const e of w.enemies) { if (e.ghost || e.dead) continue; const c = bodyMid(e), see = dist(c, p.pos) < 80 && w.coll.lineClear(p.eye(), c, (s) => !s.glass), f = p.dir(), q = sub(c, p.eye()), l = Math.hypot(...q); if (see && (q[0] * f[0] + q[1] * f[1] + q[2] * f[2]) / l > 0.4 || (see && l < 9)) { if (!this.seenT.has(e)) this.seenT.set(e, this.t); e.botSee = this.t } else if (this.t - (e.botSee ?? -9) > 1.5) this.seenT.delete(e) }
    for (const e of this.seenT.keys()) if (e.dead) this.seenT.delete(e)
    this.foes = [...this.seenT].filter(([e, t]) => this.t - t > this.k.react && this.t - (e.botSee ?? -9) < 0.5).map(([e]) => e)
    const score = (e) => dist(e.pos, p.pos) * (e.stagger > 0 ? 0.3 : 1) - (e === this.foe ? 4 : 0) + (e.ward ? 14 : 0) - (e.type === 'deacon' ? 12 : 0) - (e.type === 'martyr' ? 4 : 0) + (e.def.boss ? 6 : 0)
    this.foe = this.foes.sort((a, b) => score(a) - score(b))[0] ?? null
    if (p.owned.length > 1 && p.owned.every((i) => i === 1 || p.ammo[i] < 1) && this.foes.length) this.dry += 0.2
    this.off = this.offTo; const big = this.k.err; this.offTo = [this.rng.range(-big, big), this.rng.range(-big, big) * 0.7]
  }

  fight(c) {
    const w = this.w, p = w.player, e = this.foe, turnTo = (yaw, pitch, k = 1) => { const m = this.k.spin * DT * k, dy = angDiff(yaw, this.yaw); this.yaw += clamp(dy * DT * 14, -m, m); this.pitch += clamp((pitch - this.pitch) * DT * 14, -m, m) }
    const lever = w.level.levers.find((l) => l.id === this.goals[0])
    if (lever && dist(lever.pos, p.eye()) < 3) { const q = sub(lever.pos, p.eye()); turnTo(Math.atan2(-q[0], -q[2]), Math.asin(q[1] / Math.hypot(...q)), 2); if (w.tick % 80 === 0) c.kickP = true; return }
    if (!e || e.dead) { const v = this.want; if (v && Math.hypot(...v) > 0.1) turnTo(Math.atan2(-v[0], -v[1]), 0, 0.55); return }
    const at = e.type === 'lector' && e.parts.lens?.state !== 2 ? bodyMid(e) : bodyMid(e), i = p.cur, lead = i === 4 ? dist(at, p.eye()) / 42 : 0.03
    const q = [at[0] + e.vel[0] * lead - p.pos[0], at[1] + (i === 4 ? -e.h * 0.4 : 0) - p.eye()[1], at[2] + e.vel[2] * lead - p.pos[2]], l = Math.hypot(...q) || 1
    turnTo(Math.atan2(-q[0], -q[2]) + this.off[0], Math.asin(clamp(q[1] / l, -1, 1)) + this.off[1])
    const miss = Math.hypot(angDiff(Math.atan2(-q[0], -q[2]), this.yaw), Math.asin(clamp(q[1] / l, -1, 1)) - this.pitch)
    if (e.stagger > 0 && l < 5 && miss < 0.7) { c.kickP = true; return }
    if (e.type === 'martyr' && l < 3.4 && miss < 0.6) { c.kickP = true; return }
    // Pick a weapon for the distance, now and then.
    if (this.t > (this.pickT ?? 0)) {
      this.pickT = this.t + this.k.think * 4
      const crowd = this.foes.filter((x) => dist(x.pos, e.pos) < 6).length, has = (n) => p.owned.includes(n) && p.ammo[n] >= 1 && l >= RANGE[n][0] && l <= RANGE[n][1]
      const list = l < 10 ? [2, 3, 5, 4, 1] : crowd > 2 ? [4, 3, 5, 1, 2] : e.def.big || l > 26 ? [5, 4, 3, 1, 2] : [3, 4, 5, 1, 2], pick = has(6) && (crowd > 5 || (e.def.boss && this.rng.next() < 0.3)) ? 6 : list.find(has) ?? 1
      if (pick !== p.cur) c.sel = pick
    }
    const tol = (i === 2 ? 0.13 : i === 4 ? 0.07 : 0.03) + e.r / l
    if (miss < tol && (i !== 4 || l > 4.5)) { c.fire = true; c.fireP = !this.wasFire } this.wasFire = c.fire
    if (i === 2 && l > 9 && l < 26 && this.rng.next() < DT * 0.25 && miss < 0.1 && !e.def.boss) c.hookP = true
  }

  // The floor (or a way down that is not a pit) in this direction.
  safe(x, z, d = 1.8) { const p = this.w.player.pos, n = this.nav.near(p[0] + x * d, p[1] + 0.4, p[2] + z * d, 4, 1); return !!n && !this.w.level.unsafe([n.x, n.y + 0.2, n.z]) }

  move(c) {
    const w = this.w, p = w.player, L = w.level, nav = this.nav, P = p.pos
    this.want = [0, 0]
    // Dodge what is about to hit.
    if (w.tick % 6 === 0 && p.dashCd <= 0) for (const s of w.shots) { if (s.owner === 'player' || s.dodged) continue; const q = sub([P[0], P[1] + 1, P[2]], s.pos), v = Math.hypot(...s.vel), t = (q[0] * s.vel[0] + q[1] * s.vel[1] + q[2] * s.vel[2]) / (v * v); if (t > 0.05 && t < 0.42 && Math.hypot(...q.map((x, a) => x - s.vel[a] * t)) < 1) { s.dodged = true; if (this.rng.next() < this.k.dodge) { const n = [-s.vel[2] / v, s.vel[0] / v], k = this.safe(...n, 6) ? 1 : -1; if (this.safe(n[0] * k, n[1] * k, 6)) { this.dodge = [n[0] * k, n[1] * k, this.t + 0.16]; this.want = [n[0] * k, n[1] * k]; c.dashP = true; return } } } }
    for (const s of L.shocks) { const d = distXZ(P, s.pos) - s.r; if (d > 0 && d < s.speed * 0.2 && !s.tried && p.grounded) { s.tried = true; if (this.rng.next() < 0.45 + this.k.dodge * 0.6) c.jumpP = true } }
    if (this.dodge && this.t < this.dodge[2]) { this.want = this.dodge.slice(0, 2); return }
    const busy = this.foe && dist(this.foe.pos, P) < 45, arena = L.arenas.find((a) => a.state === 1)
    // Badly hurt: fetch health that has been seen lying about.
    if (p.hp < 45 && p.grounded && this.t > (this.fetchT ?? 0)) { this.fetchT = this.t + 2; const i = L.items.filter((x) => !x.gone && x.kind.startsWith('hp') && dist(x.pos, P) < 32).sort((a, b) => dist(a.pos, P) - dist(b.pos, P))[0]; if (i) { const n = nav.find(...i.pos, 3, 2); if (n) { const D = Float32Array.from(nav.flood([n], { max: 60, closed: this.shut })), here = nav.find(...P, 6, 2); if (here && D[here.id] < Infinity) this.fetch = { D, i, until: this.t + 6 } } } }
    if (this.fetch && (this.fetch.i.gone || this.t > this.fetch.until)) this.fetch = null
    if (w.level.pads.some((q) => q.hit > 0.4 && dist(q.pos, P) < 4)) { const q = w.level.pads.reduce((a, o) => (dist(a.pos, P) < dist(o.pos, P) ? a : o)); this.air = { to: q.to, from: q.pos, t: 0, kind: 'pad', left: true } }
    if (this.air) { this.fly(c); return }
    // Going to come down in something bad: turn back towards the last good ground, with whatever is left.
    if (!p.grounded && p.vel[1] < 4) { const t = 0.35, q = [P[0] + p.vel[0] * t, P[2] + p.vel[2] * t], m = nav.near(q[0], P[1] + 0.4, q[1], 16, 1); if (!m || L.unsafe([m.x, m.y + 0.2, m.z])) { const s = [p.safe[0] - P[0], p.safe[2] - P[2]], l = Math.hypot(...s) || 1; this.want = [s[0] / l, s[1] / l]; if (p.vel[1] < -4) { if (p.dj) c.jumpP = true; else if (p.airDash && l > 3) c.dashP = true } return } }
    if (this.fetch) { this.follow(c, this.fetch.D); return }
    if (busy || arena) {
      this.bestT = this.t
      const e = this.foe
      if (e && this.near(e)) return this.dance(c, e)
      // Someone is left but out of sight: go and find them.
      const lost = e ?? w.enemies.filter((x) => !x.dead && (!x.ghost || x.woke) && (arena ? x.arena === arena.id : x.awake && dist(x.pos, P) < 40)).sort((a, b) => dist(a.pos, P) - dist(b.pos, P))[0]
      if (lost) { if (this.t > this.roamT || this.roam?.e !== lost) { this.roamT = this.t + 0.8; const n = nav.find(...lost.pos, 14, 3); this.roam = n ? { e: lost, D: Float32Array.from(nav.flood([n], { max: 120, closed: this.shut })) } : null } const here = nav.find(...P, 6, 2); if (this.roam && (arena || !here || this.roam.D[here.id] < Infinity)) { this.follow(c, this.roam.D); return } }
    }
    if (this.D) this.follow(c, this.D, true)
  }
  near(e) { const q = sub(e.pos, this.w.player.pos), l = Math.hypot(q[0], q[2]); return l < 24 || e.def.fly || e.def.fixed }
  // Close in, circle, hop. Forward pressure pays, so it prefers short range.
  dance(c, e) {
    const w = this.w, p = w.player, P = p.pos, q = sub(e.pos, P), l = Math.hypot(q[0], q[2]) || 1, n = [q[0] / l, q[2] / l]
    if (this.t > this.sideT) { this.sideT = this.t + this.rng.range(0.5, 1.5); this.side = this.rng.next() < 0.5 ? -1 : 1; if (this.rng.next() < 0.5 && p.grounded) c.jumpP = true; if (this.rng.next() < 0.16 && p.dashCd <= 0 && l > 8 && this.safe(...n, 7)) { this.dodge = [...n, this.t + 0.15]; this.want = n; c.dashP = true; return } }
    const far = p.cur === 4 ? 11 : p.cur === 5 ? 14 : e.def.boss ? 10 : e.type === 'bellringer' ? 8 : 4.5, push = l > far + 2 ? 1 : l < far - 2 ? -0.7 : 0.1
    let x = n[0] * push - n[1] * this.side * 0.8, z = n[1] * push + n[0] * this.side * 0.8
    const d = w.drops.find((o) => (o.kind === 'hp' ? p.hp < 70 : p.armor < 60) && dist(o.pos, P) < 12 && dist(o.pos, P) > 5); if (d && this.rng.next() < 0.7) { const s = sub(d.pos, P), k = Math.hypot(s[0], s[2]) || 1; x = s[0] / k; z = s[2] / k }
    const k = Math.hypot(x, z) || 1; x /= k; z /= k
    if (p.grounded && !this.safe(x, z)) { this.side *= -1; const o = [[-z, x], [z, -x], [-x, -z]].find((v) => this.safe(...v)); if (!o) { if (this.D) this.follow(c, this.D); return } [x, z] = o }
    this.want = [x, z]
  }

  follow(c, D, main) {
    const w = this.w, p = w.player, P = p.pos, nav = this.nav
    // Riding: stand still in the middle until it stops.
    const ride = p.grounded && p.ground?.mover && w.level.movers.find((m) => m.id === p.ground.mover && m.go)
    if (ride) { const b = ride.boxes[0]; this.want = [(b[0] + b[3]) / 2 + ride.off[0] - P[0], (b[2] + b[5]) / 2 + ride.off[2] - P[2]].map((v) => (Math.abs(v) > 0.8 ? Math.sign(v) * 0.4 : 0)); this.bestT = this.t; return }
    const n = nav.near(...P, p.grounded ? 0.8 : 3, 0.9) ?? nav.find(...P, 6, p.ground?.mover ? 7 : 2)
    // On a sill too thin to be on the map: step off towards the nearest floor below.
    if (!n && p.grounded) { let q = null, bs = 9; for (const m of nav.nodes) if (m.y < P[1] + 0.6 && m.y > P[1] - 30 && D[m.id] < Infinity) { const l = Math.hypot(m.x - P[0], m.z - P[2]) + (P[1] - m.y) * 0.1; if (l < bs) { bs = l; q = m } } if (q) { const l = Math.hypot(q.x - P[0], q.z - P[2]) || 1; this.want = [(q.x - P[0]) / l, (q.z - P[2]) / l]; return } }
    if (!n || !p.grounded) { if (this.want[0] === 0 && this.lastWant) this.want = this.lastWant; return }
    const d = D[n.id]
    if (main) { if (d < this.best - 0.5) { this.best = d; this.bestT = this.t } else if (this.t - this.bestT > 5) this.unstick(c, n, d) }
    // Standing where its map ends, such as on a pivot: step to the nearest floor that leads somewhere.
    if (d === Infinity) { this.lost = (this.lost ?? 0) + DT; let q = null, bs = 5; for (const m of nav.nodes) if (Math.abs(m.y - P[1]) < 1 && D[m.id] < Infinity) { const l = Math.hypot(m.x - P[0], m.z - P[2]); if (l < bs) { bs = l; q = m } } if (q) this.want = [(q.x - P[0]) / bs, (q.z - P[2]) / bs]; return }
    if (d < 0.5) { const g = this.goals[0]; void g; return }
    let s = nav.steer(D, n, P, 5)
    if (!s) return
    // A turning wall in the way: walk up to it and wait until it has moved on.
    if (w.level.spinners.length) for (let q = n, i = 0; i < 6; i++) { const m = nav.next(D, q); if (!m) break; if (this.turned(m.node) && !this.turned(n)) { this.bestT = this.t; if (i < 2) { this.want = [0, 0]; return } s = { node: q, kind: 'walk' }; break } if (m.node === s.node) break; q = m.node }
    if (s.kind === 'jump' || s.kind === 'drop') { this.air = { to: [s.node.x, s.node.y, s.node.z], from: [n.x, n.y, n.z], t: 0, kind: s.kind }; this.fly(c); return }
    if (s.kind === 'lift') { this.want = [0, 0]; const m = w.level.movers.find((x) => Math.abs(x.boxes[0][0] + x.off[0] - P[0]) < 12 && Math.abs(x.boxes[0][2] + x.off[2] - P[2]) < 12); if (m) { const b = m.boxes[0], c0 = [(b[0] + b[3]) / 2 + m.off[0], (b[2] + b[5]) / 2 + m.off[2]], y = b[4] + m.off[1]; const onIt = p.ground?.mover === m.id; this.bestT = this.t; if (onIt) { if (Math.abs(y - s.node.y) < 1.5 && Math.abs(y - s.node.y) >= 0) this.want = [s.node.x - P[0], s.node.z - P[2]] } else if (Math.abs(y - P[1]) < 1) this.want = [c0[0] - P[0], c0[1] - P[2]] } return }
    if (s.kind === 'pad') { const pad = w.level.pads.reduce((a, b) => (dist(a.pos, P) < dist(b.pos, P) ? a : b)); this.want = [pad.pos[0] - P[0], pad.pos[2] - P[2]]; const l = Math.hypot(...this.want) || 1; this.want = this.want.map((v) => v / l); this.pad = pad; return }
    const q = [s.node.x - P[0], s.node.z - P[2]], l = Math.hypot(...q) || 1
    this.want = [q[0] / l, q[1] / l]; this.lastWant = this.want
    if (l > 3 && !this.foe && this.rng.next() < DT * 1.2 && p.dashCd <= 0 && nav.straight(P, { x: P[0] + q[0] / l * 8, z: P[2] + q[1] / l * 8 })) c.dashP = true
  }
  // A jump: run up to the edge, leave it, use the second jump or a dash when the first will not do.
  fly(c) {
    const a = this.air, w = this.w, p = w.player, P = p.pos, q = [a.to[0] - P[0], a.to[2] - P[2]], l = Math.hypot(...q) || 1, dy = a.to[1] - P[1], v = p.vel, sp = Math.hypot(v[0], v[2])
    a.t += DT
    if ((a.left && p.grounded && a.t > 0.25) || a.t > 4.5) { this.air = null; return }
    const flat = Math.hypot(a.to[0] - a.from[0], a.to[2] - a.from[2])
    this.want = l > 0.35 ? [q[0] / l, q[1] / l] : [0, 0]
    if (a.left && l < sp * 0.12 + 0.2) this.want = sp > 2 ? [-v[0] / sp, -v[2] / sp] : [0, 0]
    if (p.grounded && !a.left) {
      if (a.kind === 'drop') { this.want = flat > 0.1 ? [(a.to[0] - a.from[0]) / flat, (a.to[2] - a.from[2]) / flat] : this.want; if (P[1] < a.from[1] - 0.6) a.left = true; if (a.t > 1.2) c.jumpP = true; return }
      if (a.t > 0.1 || flat < 4) { c.jumpP = true; a.left = true; a.t = 0 }
      return
    }
    a.left = true
    if (a.kind === 'drop' || (a.kind === 'pad' && a.t < 1.2)) return
    const falling = v[1] < 1.2, eta = l / Math.max(8, sp)
    if (p.dj && falling && a.t > 0.1 && (dy > -0.2 && l > 0.5 || l > 4) && (dy > 0.2 || v[1] * eta - 16 * eta * eta < dy)) c.jumpP = true
    else if (!p.dj && p.airDash && v[1] < 2 && l > 4.5 && dy < 1) c.dashP = true
  }
  unstick(c, n, d) {
    this.tries = (this.tries ?? 0) + 1; this.bestT = this.t - 3.5; this.best = Infinity
    const a = this.rng.range(0, 6.28); this.dodge = [Math.cos(a), Math.sin(a), this.t + 0.4]; c.jumpP = true
    if (this.tries % 6 === 5) { this.stuck.push([this.goals[0], ...this.w.player.pos.map((v) => +v.toFixed(1)), Math.round(this.w.time), d === Infinity ? 'no way' : Math.round(d)]) }
  }
}
export { turn }
