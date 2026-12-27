import { inBox } from '../levels/builder.js'
import { bodyMid, damage, explode, kill } from './anatomy.js'
import { CollisionWorld, makeSolid } from './collision.js'
import { giveAmmo, giveArmor, giveHealth } from './drops.js'
import { makeEnemy } from './enemies/common.js'
import { Nav } from './nav.js'
import { push, refresh } from './player.js'
import { AMMO_MAX, START_AMMO, WEAPONS } from './weapons.js'
import { add, dist, distXZ, norm, sub } from './vec.js'

export const RELICS = {
  heart: ['Second Heart', '+25 health, for good'], plate: ['Bell-Metal Rib', '+25 armour, for good'], sabaton: ['Iron Sabaton', 'Kicks hit and shove much harder'], brand: ['Branding Hook', 'Hooked enemies burn'],
  bandolier: ['Long Bandolier', 'Carry half as much ammo again'], spring: ['Clock Spring', 'Jump higher'], censer: ['Ash Mantle', 'Your own blasts barely hurt'], scorch: ['Scorched Heels', 'Dashing through enemies burns them'],
  third: ['Third Barrel', 'The Confessor fires more pellets'], litany: ['Quick Litany', 'Every weapon fires a quarter faster'], magnet: ['Lodestone', 'Drops fly to you from further away'], incense: ['Heavy Incense', 'Wider rocket blasts'],
}
export const KEYS = { cog: ['Cog Key', '#ff3348'], moon: ['Moon Key', '#a86bff'], eye: ['Eye Key', '#f4f0e6'] }

// The moving side of a level: doors, keys, fights, hazards, pickups, secrets.
export class LevelRun {
  constructor(w, def) {
    this.w = w; this.def = def; this.killY = def.killY
    const c = this.coll = new CollisionWorld(4), W = def.carved()
    for (const s of W.solids()) c.add(makeSolid(s.min, s.max, { ...s.props }))
    for (const r of def.ramps) c.add(makeSolid(r.box.slice(0, 3), r.box.slice(3), { kind: 'ramp', axis: r.axis, dir: r.dir }))
    const dyn = (b, o) => c.add(makeSolid(b.slice(0, 3), b.slice(3), { dynamic: true, ...o }))
    this.doors = def.doors.map((d) => { const o = { ...d, open: 0, want: 0, locked: false, seen: false, height: d.box[4] - d.box[1] }; o.solid = dyn(d.box, { door: d.id, tall: o.height >= 1, onKick: () => { if (d.secret && !o.want) this.openDoor(o) }, onShot: () => { if (d.secret === 'shot' && !o.want) this.openDoor(o) } }); if (d.startOpen) { o.open = o.want = 1; o.solid.active = false } return o })
    this.cracks = def.cracks.map((d) => { const o = { ...d, gone: false }; const hit = (n) => { if (o.gone) return; o.hp -= n; if (o.hp <= 0) { o.gone = true; o.solid.active = false; w.emit('crack', { box: d.box }) } else w.emit('chip', { box: d.box }) }; o.solid = dyn(d.box, { door: d.id, tall: o.height >= 1, onKick: () => hit(99), onShot: (n) => hit(n) }); o.hit = hit; return o })
    this.byId = Object.fromEntries([...this.doors, ...this.cracks].map((d) => [d.id, d]))
    this.movers = def.movers.map((m) => ({ ...m, off: [0, 0, 0], leg: 0, t: m.phase ?? 0, dirn: 1, on: m.mode !== 'lever' && !m.locked, solids: m.boxes.map((b) => dyn(b, { mover: m.id, noWalk: true })) }))
    this.spinners = def.hazards.filter((h) => h.type === 'spinner').map((h) => ({ ...h, a: 0, k: 1, state: 0, t: h.phase ?? 0, solids: [0, 1].map((q) => { const [x, y, z] = h.pos, L = h.half, T = (h.thick ?? 1) / 2; return dyn(q ? [x - T, y, z - L, x + T, y + h.h, z + L] : [x - L, y, z - T, x + L, y + h.h, z + T], { door: h.id + q }) }) }))
    for (const s of this.spinners) { s.solids[1].active = false; s.solids.forEach((q, i) => { this.byId[s.id + i] = { solid: q } }) }
    this.crushers = def.hazards.filter((h) => h.type === 'crusher').map((h) => ({ ...h, t: h.phase ?? 0, y: 0, hurtT: 0, solid: dyn(h.box, { mover: 'crusher', noWalk: true }) }))
    this.lavas = def.hazards.filter((h) => h.type === 'lava'); this.beams = def.hazards.filter((h) => h.type === 'beam').map((h) => ({ ...h, on: false, hot: 0 })); this.bells = def.hazards.filter((h) => h.type === 'bell').map((h) => ({ ...h, at: [...h.pivot], v: [0, 0, 0], cd: 0 })); this.fallers = def.hazards.filter((h) => h.type === 'faller').map((h) => ({ ...h, state: 0, y: h.pos[1], vy: 0 }))
    this.rings = def.rings.map((r) => ({ ...r })); this.pads = def.pads.map((p) => ({ ...p, hit: 0 })); this.items = def.items.map((i, id) => ({ ...i, id, gone: false }))
    this.secrets = def.secrets.map((s) => ({ ...s, found: false })); this.levers = def.levers.map((l) => ({ ...l, on: false, cd: 0 })); this.arenas = def.arenas.map((a) => ({ ...a, state: 0, wave: 0, queue: [] })); this.triggers = def.triggers.map((t) => ({ ...t, done: false })); this.hints = def.hints.map((h) => ({ ...h, done: false })); this.checks = def.checkpoints.map((k) => ({ ...k, done: false }))
    this.pools = []; this.shocks = []; this.visited = new Set(); this.lavaT = 0; this.beamT = 0
    this.nav = new Nav(c, def.bounds, { air: this.lavas.map((l) => l.box) })
    for (const n of this.nav.nodes) for (const d of [...this.doors, ...this.cracks]) if (inBox(d.box, [n.x, n.y + 0.5, n.z], 0.3)) n.door = d.id
    for (const s of this.spinners) for (const n of this.nav.nodes) for (const q of [0, 1]) { const b = s.solids[q]; if (inBox([...b.min, ...b.max], [n.x, n.y + 0.5, n.z], 0.35)) (n.spin ??= []).push(s.id + q) }
  }
  closed = (n) => (n.door !== null && this.byId[n.door].solid.active) || (n.spin !== undefined && n.spin.some((id) => this.byId[id].solid.active))

  populate() {
    const w = this.w
    for (const f of this.def.foes) w.enemies.push(makeEnemy(w, f.type, f.pos, { yaw: f.yaw, hp: f.hp }))
    for (const a of this.arenas) this.sleep(a)
    for (const k of this.def.kegs) w.kegs.push({ id: w.id++, pos: [...k.pos], home: [...k.pos], vel: [0, 0, 0], hp: 10, fuse: null, dead: false })
  }
  openDoor(d) { if (d.want) return; d.want = 1; this.w.emit('door', { d, open: true }); if (d.secret) this.w.emit('secretDoor', { d }) }
  act(ids) { for (const id of [ids].flat()) { const d = this.byId[id]; if (d?.height) { d.unlocked = true; this.openDoor(d) } const m = this.movers.find((x) => x.id === id); if (m) m.on = true; const s = this.spinners.find((x) => x.id === id); if (s) this.spin(s) } }
  spin(s) { if (s.k < 1) return; s.k = 0; this.w.emit('spinner', { pos: s.pos }) }

  step(dt) {
    const w = this.w, p = w.player, P = p.pos
    if (w.tick % 24 === 0 && !p.dead) this.def.ops.forEach((o, i) => { if (o.dig && !this.visited.has(i) && inBox(o.box, [P[0], P[1] + 0.5, P[2]])) this.visited.add(i) })
    this.stepDoors(dt); this.stepMovers(dt); this.stepHazards(dt)
    if (!p.dead) { this.stepItems(); this.stepTriggers(); for (const d of this.pads) { d.hit = Math.max(0, d.hit - dt); if (d.hit <= 0 && Math.abs(P[1] - d.pos[1]) < 1 && distXZ(P, d.pos) < 1.35) { d.hit = 0.5; p.vel = [...d.vel]; p.grounded = false; p.launched = 0.3; p.dashT = 0; p.hook = null; refresh(p); w.emit('pad', { pos: d.pos }) } } }
    this.stepArenas(dt)
    this.stepKegs(dt)
    if (P[1] < this.killY && !p.dead) this.fell()
  }
  fell() { const w = this.w, p = w.player; w.hurt(20 / w.diff.dmg, { kind: 'fall', pure: true }); if (p.dead) return; p.pos = [...p.safe]; p.prev = [...p.safe]; p.vel = [0, 0, 0]; p.hook = null; p.iframes = 1; w.emit('fell', { pos: p.pos }) }

  stepDoors(dt) {
    const w = this.w, p = w.player
    for (const d of this.doors) {
      const b = d.box, c = [(b[0] + b[3]) / 2, b[1], (b[2] + b[5]) / 2], near = Math.abs(p.pos[0] - c[0]) < (b[3] - b[0]) / 2 + 6 && Math.abs(p.pos[2] - c[2]) < (b[5] - b[2]) / 2 + 6 && p.pos[1] > b[1] - 2.5 && p.pos[1] < b[4]
      if (near) d.seen = true
      if (d.locked) d.want = 0; else if (near && !d.want && !d.secret && !p.dead) {
        if (d.key && !p.keys.includes(d.key)) this.refuse(d, 'key'); else if (d.lever && !d.unlocked) this.refuse(d, 'lever'); else if (d.after && !this.arenas.find((a) => a.id === d.after)?.done) this.refuse(d, 'after'); else if (d.side && !d.unlocked && (p.pos[d.side[0]] - c[d.side[0]]) * d.side[1] < 0) this.refuse(d, 'side'); else { if (d.key) w.emit('unlocked', { key: d.key }); this.openDoor(d) }
      }
      if (d.want !== d.open) { d.open = d.want > d.open ? Math.min(1, d.open + dt * (d.slow ? 0.9 : 4)) : Math.max(0, d.open - dt * 5); d.solid.active = d.want ? d.open < 0.55 : true }
    }
  }
  refuse(d, why) { if (this.w.time - (d.said ?? -9) < 4) return; d.said = this.w.time; this.w.emit('locked', { d, why, key: d.key }) }

  stepMovers(dt) {
    const w = this.w, bodies = [w.player, ...w.enemies.filter((e) => !e.dead && !e.def.fixed)]
    for (const m of this.movers) {
      if (m.mode === 'ride') { const on = m.solids.some((s) => w.player.ground === s && w.player.grounded); m.idle = on ? 0 : (m.idle ?? 0) + dt; if (on && m.on && m.leg === 0 && !m.go) { m.pre = (m.pre ?? 0) + dt; if (m.pre > 0.25) { m.go = 1; m.pre = 0; w.emit('mover', { pos: m.solids[0].min }) } } else if (m.leg === m.path.length - 1 && m.idle > 3.5 && !m.go) m.go = -1 } else if (m.on && !m.go) { m.t += dt; if (m.t >= m.wait) { m.t = 0; if (m.leg >= m.path.length - 1) { if (m.mode === 'lever') { m.on = false; continue } m.dirn = -1 } else if (m.leg <= 0) m.dirn = 1; m.go = m.dirn } }
      if (!m.go) continue
      const to = m.path[m.leg + m.go], q = sub(to, m.off), L = Math.hypot(...q), s = Math.min(L, m.speed * dt), n = L ? q.map((v) => v / L * s) : [0, 0, 0]
      for (const b of m.solids) w.coll.moveSolid(b, ...n, bodies)
      m.off = add(m.off, n)
      if (L - s < 1e-4) { m.leg += m.go; m.go = m.mode === 'ride' && m.leg > 0 && m.leg < m.path.length - 1 ? m.go : 0 }
    }
    for (const s of this.spinners) {
      if (s.every && s.k >= 1) { s.t += dt; if (s.t > s.every) { s.t = 0; this.spin(s) } }
      if (s.k < 1) { const was = s.k; s.k = Math.min(1, s.k + dt / 0.9); if (was < 0.5 && s.k >= 0.5) { s.state = 1 - s.state; s.solids[0].active = s.state === 0; s.solids[1].active = s.state === 1 } }
    }
  }

  stepHazards(dt) {
    const w = this.w, p = w.player, P = p.pos, t = w.time
    this.lavaT -= dt; this.beamT -= dt
    for (const l of this.lavas) {
      if (!p.dead && inBox(l.box, [P[0], P[1] + 0.05, P[2]], 0.1)) { if (this.lavaT <= 0) { this.lavaT = 0.45; w.hurt(l.dmg, { kind: 'lava', pure: true }); w.emit('sizzle', { pos: [...P] }); if (p.vel[1] < 5 && !p.dead) { p.vel[1] = 9.5; p.grounded = false; p.launched = 0.2; refresh(p) } } }
      for (const e of w.enemies) if (!e.dead && !e.def.boss && e.pos[1] < l.box[4] - 0.1 && inBox(l.box, [e.pos[0], e.pos[1] + 0.05, e.pos[2]])) { w.emit('sizzle', { pos: [...e.pos] }); kill(w, e, { src: null, kind: 'env', dir: [0, 1, 0] }) }
    }
    for (const c of this.crushers) {
      c.t += dt * (c.rate ?? 1); c.hurtT -= dt
      const T = c.t % 3.4, was = c.y, y = T < 1.7 ? 0 : T < 1.86 ? (T - 1.7) / 0.16 : T < 2.4 ? 1 : 1 - (T - 2.4)
      c.y = Math.max(0, y)
      const dy = -(c.y - was) * c.drop, s = c.solid
      s.min[1] += dy; s.max[1] += dy
      if (was < 1 && c.y >= 1) w.emit('crush', { pos: [(s.min[0] + s.max[0]) / 2, s.min[1], (s.min[2] + s.max[2]) / 2] })
      if (T > 1.7 && T < 2) {
        const under = (b) => b.pos[0] + b.r > s.min[0] && b.pos[0] - b.r < s.max[0] && b.pos[2] + b.r > s.min[2] && b.pos[2] - b.r < s.max[2] && b.pos[1] + b.h > s.min[1] && b.pos[1] < s.min[1] + 1
        if (!p.dead && c.hurtT <= 0 && under(p)) { c.hurtT = 1; w.hurt(45, { kind: 'crusher', pure: true }) }
        for (const e of w.enemies) if (!e.dead && under(e)) { if (e.def.heavy) damage(w, e, 60, { src: null, kind: 'env' }); else kill(w, e, { src: null, kind: 'env', dir: [0, -1, 0] }) }
      }
    }
    for (const b of this.beams) {
      const T = (t + (b.phase ?? 0)) % b.period, was = b.on
      b.on = T < b.period * (b.duty ?? 0.5); b.hot = b.on ? 1 : Math.max(0, 1 - (b.period - T) / 0.7)
      if (b.on && !was) w.emit('beam', { pos: b.from })
      if (b.on && this.beamT <= 0 && !p.dead) { const c = [P[0], Math.min(P[1] + 1.6, Math.max(P[1] + 0.2, b.from[1])), P[2]], q = sub(b.to, b.from), L = Math.hypot(...q), m = sub(c, b.from), k = Math.max(0, Math.min(1, (m[0] * q[0] + m[1] * q[1] + m[2] * q[2]) / (L * L))); if (dist(c, add(b.from, q, k)) < 0.62) { this.beamT = 0.5; w.hurt(18, { from: b.from, kind: 'beam' }) } }
    }
    for (const b of this.bells) {
      const a = Math.sin((t / b.period + (b.phase ?? 0)) * 6.283) * b.amp, o = b.at, s = Math.sin(a) * b.len
      b.a = a; b.at = [b.pivot[0] + (b.axis === 'x' ? s : 0), b.pivot[1] - Math.cos(a) * b.len, b.pivot[2] + (b.axis === 'z' ? s : 0)]; b.v = sub(b.at, o).map((v) => v / dt); b.cd -= dt
      const hits = (q) => dist(q, b.at) < b.r + 0.4
      if (b.cd <= 0 && !p.dead && hits([P[0], P[1] + 0.9, P[2]])) { b.cd = 0.8; w.hurt(16, { from: b.at, kind: 'bell' }); const n = norm(sub(P, b.at)); p.vel = [b.v[0] * 0.9 + n[0] * 14, 9, b.v[2] * 0.9 + n[2] * 14]; p.grounded = false; p.launched = 0.3; refresh(p); w.emit('bell', { pos: b.at, hit: true }) }
      for (const e of w.enemies) if (!e.dead && !e.def.boss && t - (e.bellT ?? -9) > 1 && hits(bodyMid(e))) { e.bellT = t; damage(w, e, 130, { src: null, kind: 'env', dir: norm([b.v[0], 5, b.v[2]]), knock: 18 }); w.emit('bell', { pos: b.at, hit: true }) }
    }
    for (const f of this.fallers) if (f.state === 1) { f.vy -= 30 * dt; f.y += f.vy * dt; if (f.y <= f.floor + 0.5) { f.state = 2; explode(w, [f.pos[0], f.floor + 0.6, f.pos[2]], f.r ?? 6, f.dmg ?? 170, { src: 'player', look: 'big' }) } }
    for (const q of this.pools) {
      q.t -= dt; q.next = (q.next ?? 0) - dt
      if (q.next > 0) continue
      q.next = 0.4
      if (!p.dead && distXZ(P, q.pos) < q.r && Math.abs(P[1] - q.pos[1]) < 1) w.hurt(q.dmg, { from: q.pos, src: q.owner, kind: 'pool' })
      for (const e of w.enemies) if (!e.dead && e.type !== q.type && !e.def.fly && distXZ(e.pos, q.pos) < q.r && Math.abs(e.pos[1] - q.pos[1]) < 1) damage(w, e, q.dmg * 1.6, { src: q.owner?.dead ? null : q.owner, kind: 'pool' })
    }
    this.pools = this.pools.filter((q) => q.t > 0)
    // Rings that race along the floor. Being off the ground is all it takes.
    for (const s of this.shocks) {
      const was = s.r; s.r += s.speed * dt
      const d = distXZ(P, s.pos), dy = P[1] - s.pos[1]
      if (!s.hit && !p.dead && p.grounded && d > was - 0.5 && d < s.r + 0.35 && Math.abs(dy) < 0.7) { s.hit = true; if (w.hurt(s.dmg, { from: s.pos, src: s.owner, kind: 'shock' })) { p.vel[1] = 8; p.grounded = false; p.launched = 0.2 } }
      for (const e of w.enemies) if (!e.dead && e.type !== s.type && !e.def.heavy && e.grounded && (s.met ??= new Set()).has(e.id) === false && distXZ(e.pos, s.pos) < s.r && distXZ(e.pos, s.pos) > was - 1 && Math.abs(e.pos[1] - s.pos[1]) < 0.8) { s.met.add(e.id); damage(w, e, s.dmg * 2, { src: s.owner?.dead ? null : s.owner, kind: 'shock', dir: [0, 1, 0], knock: 5 }) }
    }
    this.shocks = this.shocks.filter((s) => s.r < s.max)
  }
  pool(pos, o) { const g = this.w.coll.groundBelow(pos[0], pos[1] + 0.3, pos[2], 0.2, 8); if (g > -Infinity) { const q = { pos: [pos[0], g, pos[2]], r: 2.6, t: 6, dmg: 7, ...o }; this.pools.push(q); this.w.emit('pool', { pos: q.pos, r: q.r }) } }
  shock(pos, o) { this.shocks.push({ pos: [...pos], r: 0.8,  max: 18, speed: 15, dmg: 16, type: o.owner?.type, ...o }); this.w.emit('shock', { pos }) }
  unsafe(pos) { return this.lavas.some((l) => inBox(l.box, pos, 1.2)) || this.crushers.some((c) => pos[0] > c.box[0] - 1 && pos[0] < c.box[3] + 1 && pos[2] > c.box[2] - 1 && pos[2] < c.box[5] + 1) }

  stepItems() {
    const w = this.w, p = w.player, c = [p.pos[0], p.pos[1] + 0.8, p.pos[2]]
    for (const i of this.items) if (!i.gone && Math.abs(i.pos[0] - c[0]) < 1.5 && Math.abs(i.pos[2] - c[2]) < 1.5 && Math.abs(i.pos[1] + 0.7 - c[1]) < 1.7 && this.take(p, i.kind)) { i.gone = true; w.emit('item', { kind: i.kind, pos: i.pos }) }
  }
  take(p, kind) {
    const [k, a] = kind.split(':')
    if (k === 'hp') return giveHealth(p, +a, +a >= 100)
    if (k === 'armor') return giveArmor(p, +a)
    if (k === 'ammo') return giveAmmo(p, +a / 100)
    if (k === 'key') { p.keys.push(a); return true }
    if (k === 'weapon') { const i = WEAPONS.findIndex((x) => x?.id === a), had = p.owned.includes(i); if (had && p.ammo[i] >= p.ammoMax(i)) return false; if (!had) { p.owned.push(i); p.owned.sort() } p.ammo[i] = Math.min(p.ammoMax(i), p.ammo[i] + (START_AMMO[i] || AMMO_MAX[i] / 2)); if (!had) { p.last = p.cur; p.cur = i; p.swapT = 0.2 } return true }
    if (k === 'relic') { p.relics.push(a); if (a === 'heart') { p.maxHp += 25; p.hp = p.maxHp } if (a === 'plate') { p.maxArmor += 25; p.armor = p.maxArmor } return true }
    return false
  }

  stepTriggers() {
    const w = this.w, P = [w.player.pos[0], w.player.pos[1] + 0.6, w.player.pos[2]]
    for (const s of this.secrets) if (!s.found && inBox(s.box, P)) { s.found = true; w.stats.secrets++; w.emit('secret', { name: s.name }) }
    for (const h of this.hints) if (!h.done && inBox(h.box, P)) { h.done = true; w.emit('hint', { text: h.text }) }
    for (const c of this.checks) if (!c.done && inBox(c.box, P)) { c.done = true; w.checkpoint(c.pos, c.yaw) }
    for (const t of this.triggers) if (!t.done && inBox(t.box, P) && (!t.key || w.player.keys.includes(t.key))) { t.done = true; if (t.open) this.act(t.open); (t.foes ?? []).forEach((f, i) => this.arrive(f, null, i * 0.12)); if (t.say) w.emit('hint', { text: t.say }) }
    if (this.def.exitBox && inBox(this.def.exitBox, P) && !(this.def.exitOpts.after && !this.arenas.find((a) => a.id === this.def.exitOpts.after)?.done)) w.win()
  }
  arrive([type, x, y, z, o = {}], arena, delay = 0) { const w = this.w, e = makeEnemy(w, type, [x, y, z], { arrive: true, arena, ...o }); e.spawnT += delay; e.yaw = e.face = Math.atan2(-(w.player.pos[0] - x), -(w.player.pos[2] - z)); w.enemies.push(e); w.emit('spawn', { e, pos: bodyMid(e), delay }); return e }

  stepArenas(dt) {
    const w = this.w, p = w.player
    for (const a of this.arenas) {
      if (a.state === 0 && !p.dead && inBox(a.box, [p.pos[0], p.pos[1] + 0.6, p.pos[2]]) && (!a.key || p.keys.includes(a.key))) {
        a.state = 1; a.wave = 0; a.queue = []; a.t = 0
        w.checkpoint([...p.pos], p.yaw)
        for (const id of a.locks) { const d = this.byId[id]; d.locked = true; if (d.open > 0) w.emit('door', { d, open: false }) }
        w.emit('arena', { a, start: true }); this.wave(a)
      }
      if (a.state !== 1) continue
      a.t += dt; this.strays(a, dt)
      const alive = w.enemies.filter((e) => e.arena === a.id && !e.dead && !e.minion).length
      if (a.wave < a.waves.length && alive <= (a.waves[a.wave].when ?? Math.max(1, Math.round(a.size * 0.25))) && a.t > 1.5) { this.wave(a) } else if (a.wave >= a.waves.length && alive === 0 && a.t > 1) {
        a.state = 2; a.done = true
        for (const e of w.enemies) if (e.arena === a.id && !e.dead) kill(w, e, { src: null, kind: 'env' })
        for (const id of a.locks) { const d = this.byId[id]; d.locked = false; this.openDoor(d) }
        if (a.open) this.act(a.open)
        for (const i of a.gives ?? []) this.items.push({ kind: i[0], pos: i.slice(1), id: this.items.length, gone: false })
        w.emit('arena', { a, start: false }); w.checkpoint([...p.safe], p.yaw)
      }
    }
  }
  // Someone who fell where there is no way back to you comes in again where they first did.
  strays(a, dt) {
    const w = this.w
    this.strayT = (this.strayT ?? 0) - dt
    if (this.strayT > 0 || w.player.dead) return
    this.strayT = 1
    const D = w.field(w.player), late = w.time - w.lastKill > 10 && a.t > 10
    for (const e of w.enemies) {
      // The last few do not sit a fight out behind a pillar: after a while they come looking for you.
      if (late && e.arena === a.id && !e.see) e.mem.hunt = true
      if (e.arena !== a.id || e.dead || e.ghost || e.def.fly || e.def.fixed || e.def.boss) continue
      const n = this.nav.find(...e.pos, 3, 2); e.strayT = !e.see && D && w.player.grounded && (!n || D[n.id] === Infinity) ? (e.strayT ?? 0) + 1 : 0
      if (e.strayT > 5 && dist(e.home, w.player.pos) > 4) { Object.assign(e, { pos: [...e.home], prev: [...e.home], vel: [0, 0, 0], ghost: true, spawnT: 0.75, strayT: 0, act: null, path: null }); w.director.release(e); w.emit('spawn', { e, pos: bodyMid(e), delay: 0, again: true }) }
    }
  }
  // Somebody who can be seen in the room long before their fight begins, and wakes with it.
  sleep(a) { if (!a.sleeper) return; const [type, ...pos] = a.sleeper, e = makeEnemy(this.w, type, pos, { arrive: true, arena: a.id, yaw: Math.PI }); e.asleep = true; e.spawnT = 1e9; this.w.enemies.push(e) }
  wake(a, f) { const e = this.w.enemies.find((x) => x.asleep && x.arena === a.id && x.type === f[0]); if (e) { e.asleep = false; e.woke = true; e.spawnT = 1.8; this.w.emit('wake', { e, pos: bodyMid(e) }) } return e }
  wave(a) { const v = a.waves[a.wave++], list = v.foes ?? v; a.t = 0; a.size = list.length; list.forEach((f, i) => { const e = this.wake(a, f) ?? this.arrive(f, a.id, i * 0.18); if (e.def.boss) this.w.boss = e }); if (a.wave > 1) this.w.emit('wave', {}) }
  // After a death the fight you were in starts over; everything else stays as you left it.
  reset() { const w = this.w; for (const a of this.arenas) if (a.state === 1) { a.state = 0; for (const id of a.locks) { const d = this.byId[id]; d.locked = false; d.want = d.open = 1; d.solid.active = false } w.enemies = w.enemies.filter((e) => e.arena !== a.id); if (w.boss?.arena === a.id) w.boss = null; this.sleep(a) } this.pools = []; this.shocks = [] }

  stepKegs(dt) {
    const w = this.w
    for (const g of w.kegs) {
      if (g.dead) continue
      if (g.lit) { g.lit -= dt; if (g.lit <= 0) g.fuse = 0 }
      const L = Math.hypot(...g.vel)
      if (L > 0.01) {
        g.vel[1] -= 28 * dt
        const n = norm(g.vel), h = w.coll.raycast(add(g.pos, [0, 0.45, 0]), n, L * dt + 0.45)
        if (h) { if (h.normal[1] > 0.6 && L < 12) g.vel = [0, 0, 0]; else if (g.lit) g.fuse = 0; else g.vel = [0, -1, 0] } else g.pos = add(g.pos, g.vel, dt)
        if (g.lit) for (const e of w.enemies) if (!e.dead && dist(bodyMid(e), g.pos) < e.r + 1) g.fuse = 0
        if (g.pos[1] < this.killY) g.dead = true
      }
      if (g.fuse !== null && g.fuse !== undefined && (g.fuse -= dt) <= 0) { g.dead = true; explode(w, add(g.pos, [0, 0.6, 0]), 5.5, 130, { src: 'player', look: 'big' }) }
    }
  }
  // Things that react to bullets, blasts and boots without being walls.
  shot(o, d, max, dmg) {
    const near = (c, r) => { const m = sub(c, o), t = Math.max(0, Math.min(max, m[0] * d[0] + m[1] * d[1] + m[2] * d[2])); return dist(c, add(o, d, t)) < r }
    for (const f of this.fallers) if (!f.state && dmg > 0 && near([f.pos[0], f.y, f.pos[2]], 1.2)) { f.state = 1; this.w.emit('snap', { pos: f.pos }) }
    for (const l of this.levers) if (near(l.pos, 0.6)) this.pull(l)
  }
  kick(o, d) { for (const l of this.levers) if (dist(l.pos, add(o, d, 1.4)) < 1.9) this.pull(l) }
  pull(l) { if (this.w.time < l.cd || (l.on && !l.repeat)) return; l.on = !l.on; l.cd = this.w.time + 1.1; this.w.emit('lever', { l }); this.act(l.opens) }
  blast(pos, r, dmg) { for (const c of this.cracks) if (!c.gone && inBox(c.box, pos, r * 0.8)) c.hit(dmg); for (const f of this.fallers) if (!f.state && dist([f.pos[0], f.y, f.pos[2]], pos) < r) f.state = 1 }
}
export { push }
