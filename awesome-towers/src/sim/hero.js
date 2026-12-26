import { CLASSES } from '../content/classes.js'
import { primary, abilities } from './classes.js'
import { center, damage, explode, launch, rayEnemy } from './combat.js'
import { towerHitByHero, towerTop } from './towers.js'
import { add, clamp, dirOf, dist, distXZ, dot, len, norm, sub } from './vec.js'

export const M = {
  run: 8.4, accel: 90, decel: 70, over: 14, air: 26, r: 0.38, h: 1.75,
  gUp: 25, gDown: 32, jumpH: 1.75, djumpH: 1.6, coyote: 0.1, buffer: 0.12,
  dash: 6.5, dashT: 0.16, dashCd: 1.5, slam: 38, glideFall: 2.4, glideSpeed: 10.5,
  grapple: 30, grappleSpeed: 27, reach: 3.6,
}
const walls = (s) => !s.tower || s.tower.def.wall

export class Hero {
  constructor(i, cls, items = []) {
    Object.assign(this, { i, items, pos: [0, 0, 0], vel: [0, 0, 0], yaw: 0, pitch: 0, r: M.r, h: M.h, grounded: false, coyote: 0, buf: 0, dj: true, dashes: 2, dashT: 0, dashDir: [0, 0], iframes: 0,
      slamming: false, slamFrom: 0, gliding: false, grapple: null, perch: null, dead: false, respawn: 0, hurtT: 0, dealt: 0, face: 0, attackT: 0, charge: 0, combo: 0, comboT: 0, cdA: 0, cdB: 0, cdQ: 0, cdR: 0,
      bubble: 0, stored: 0, hammerOut: false, scoped: false, swapCd: 0, repair: null, safe: [0, 0, 0], safeT: 0, stride: 0, pack: null, anim: '', animT: 0, orbit: 0, latch: null })
    this.setClass(cls)
  }
  setClass(cls) { const k = this.maxHp ? this.hp / this.maxHp : 1; this.cls = cls; this.def = CLASSES[cls]; this.maxHp = this.def.hp; this.hp = this.maxHp * k; this.charge = 0; this.scoped = false; this.hammerOut = false; this.bubble = 0; this.combo = 0 }
  has(id) { return this.items.includes(id) }
  eye() { return [this.pos[0], this.pos[1] + 1.55, this.pos[2]] }
  hand() { const f = this.face; return [this.pos[0] - Math.sin(f) * 0.5 + Math.cos(f) * 0.3, this.pos[1] + 1.25, this.pos[2] - Math.cos(f) * 0.5 - Math.sin(f) * 0.3] }
  play(a) { this.anim = a; this.animT = 0 }
}

// Over-the-shoulder camera. Shared by the sim (aiming) and the renderer, so shots go exactly where the crosshair is.
export function cameraPose(w, h, mode = '') {
  const d = dirOf(h.yaw, h.pitch), right = [Math.cos(h.yaw), 0, -Math.sin(h.yaw)]
  const back = mode === 'build' ? 6.6 : h.scoped ? 1.9 : 4.7, side = h.scoped ? 0.55 : 0.8, up = mode === 'build' ? 1.1 : 0.45
  const piv = [h.pos[0], h.pos[1] + 1.55, h.pos[2]]
  const want = [right[0] * side - d[0] * back, up - d[1] * back * (h.pitch > 0 ? 0.75 : 1), right[2] * side - d[2] * back]
  const L = len(want), n = norm(want)
  const hit = w.coll.raycast(piv, n, L + 0.3, (s) => !s.tower)
  const k = hit ? Math.max(0.5, hit.t - 0.3) : L
  return { pos: add(piv, n, Math.min(k, L)), dir: d, dist: Math.min(k, L) }
}

export function aim(w, h, max = 90, mode = '') {
  const c = cameraPose(w, h, mode), start = Math.max(0, dot(sub(h.eye(), c.pos), c.dir)), o = add(c.pos, c.dir, start)
  const s = w.coll.raycast(o, c.dir, max, (x) => !x.tower)
  let t = s ? s.t : max, enemy = null, weak = null
  for (const e of w.enemies) { if (e.dead) continue; const k = rayEnemy(e, o, c.dir, t, 0.05); if (k && k.t < t) { t = k.t; enemy = e; weak = k.weak } }
  return { o, d: c.dir, t, pos: add(o, c.dir, t), n: enemy || !s ? null : s.normal, solid: enemy ? null : s?.solid ?? null, enemy, weak }
}

export function stepHero(w, h, cmd, dt) {
  h.animT += dt
  for (const k of ['cdA', 'cdB', 'cdQ', 'cdR', 'iframes', 'bubble', 'hurtT', 'swapCd', 'comboT', 'attackT']) h[k] = Math.max(0, h[k] - dt)
  if (h.dead) {
    h.respawn -= dt
    if (h.respawn <= 0) { h.dead = false; h.hp = h.maxHp; h.pos = [...w.map.heroSpawn]; h.vel = [0, 0, 0]; h.iframes = 2; w.emit('heroUp', { hero: h.i, pos: h.pos }) }
    return
  }
  h.yaw = cmd.yaw; h.pitch = clamp(cmd.pitch, -1.45, 1.45)
  if (h.hurtT <= 0 && h.hp < h.maxHp) h.hp = Math.min(h.maxHp, h.hp + 9 * dt)
  if (h.bubble <= 0 && h.wasBubble && h.stored > 0 && h.has('aegis')) { explode(w, add(h.pos, [0, 1, 0]), 7, 40 + h.stored * 6, { hero: h, knock: 13, heavy: true }); h.stored = 0 }
  h.wasBubble = h.bubble > 0
  if (h.bubble <= 0) h.stored = 0
  move(w, h, cmd, dt)
  if (h.dead) return
  interact(w, h, cmd, dt)
  if (!h.repair && !cmd.building) { primary(w, h, cmd, dt); abilities(w, h, cmd) }
  if (h.has('orbithammer') && h.cls === 'warden') orbit(w, h, dt)
}

function orbit(w, h, dt) {
  h.orbit += dt * 5
  const p = [h.pos[0] + Math.cos(h.orbit) * 2.6, h.pos[1] + 1, h.pos[2] + Math.sin(h.orbit) * 2.6]
  h.orbitHit = (h.orbitHit ?? []).filter((x) => w.time - x[1] < 0.6)
  for (const e of w.enemiesNear(p, 1)) if (!h.orbitHit.some((x) => x[0] === e.id)) { h.orbitHit.push([e.id, w.time]); damage(w, e, 18, { hero: h, heavy: true, aoe: true }) }
  for (const t of w.towers) if (t.def.touch && dist(p, add(t.pos, t.n, 1)) < 1.2 && !h.orbitHit.some((x) => x[0] === t.id)) { h.orbitHit.push([t.id, w.time + 2]); towerHitByHero(w, t, { hero: h, heavy: true }) }
}

function leavePerch(h) { h.perch = null; h.grounded = false }

function move(w, h, cmd, dt) {
  const v = h.vel, f = [-Math.sin(h.yaw), -Math.cos(h.yaw)], r = [Math.cos(h.yaw), -Math.sin(h.yaw)]
  let wx = f[0] * cmd.mz + r[0] * cmd.mx, wz = f[1] * cmd.mz + r[1] * cmd.mx
  const wl = Math.hypot(wx, wz)
  if (wl > 1) { wx /= wl; wz /= wl }
  const moving = wl > 0.1
  h.coyote = h.grounded ? M.coyote : Math.max(0, h.coyote - dt)
  h.buf = cmd.jumpP ? M.buffer : Math.max(0, h.buf - dt)
  if (h.dashes < 2) h.dashes = Math.min(2, h.dashes + dt / M.dashCd)

  // Perched on a spire: planted until you move off, jump or dash.
  if (h.perch) {
    const t = w.towers.find((x) => x.id === h.perch)
    if (!t || t.building > 0) leavePerch(h)
    else {
      const top = towerTop(t)
      h.pos = [...top]; h.vel = [0, 0, 0]; h.grounded = true; h.face = h.yaw; h.dj = true; h.gliding = false; h.slamming = false
      if (h.buf > 0) { leavePerch(h); v[1] = 11; h.buf = 0; v[0] = wx * 6; v[2] = wz * 6; w.emit('jump', { pos: h.pos }) } else if (cmd.dashP || cmd.slamP || (cmd.grappleP)) leavePerch(h)
      else return
    }
  }

  // Hanging on to a boss: fight from there until it shakes you off or you let go.
  if (h.latch) {
    const e = w.enemies.find((x) => x.id === h.latch.id && !x.dead), q = e?.hold?.(e) ?? []
    if (!q.length || cmd.dashP || cmd.slamP || h.buf > 0) { h.latch = null; v[0] = wx * 6; v[1] = 9; v[2] = wz * 6; h.buf = 0; h.dj = true } else { h.pos = add(q[0], [0, -0.9, 0]); h.vel = [0, 0, 0]; h.grounded = false; h.face = h.yaw; h.gliding = false; return }
  }

  if (cmd.grappleP && !h.grapple) {
    const g = findGrapple(w, h)
    if (g) { h.grapple = { ...g, t: 0 }; h.slamming = false; h.gliding = false; h.play('grapple'); w.emit('grapple', { pos: h.pos, to: g.pos }) } else w.emit('deny', { pos: h.pos })
  }
  // A boss can lose its last handhold while the hook is in the air.
  if (h.grapple?.enemy && !h.grapple.point()) h.grapple = null
  if (h.grapple) {
    const g = h.grapple
    const to = g.enemy ? g.point() : g.pos, d = sub(to, [h.pos[0], h.pos[1] + 0.9, h.pos[2]]), L = len(d)
    g.t += dt
    if (g.tower && L < 2.2) { h.grapple = null; h.perch = g.tower; h.vel = [0, 0, 0]; w.stats.syn.spire = (w.stats.syn.spire ?? 0) + 1; w.emit('perch', { pos: to }); return }
    if (g.enemy && L < 2.4 && !g.enemy.dead) { h.grapple = null; h.latch = { id: g.enemy.id }; w.stats.latches++; w.emit('perch', { pos: to }); return }
    if (L < 1.7 || g.t > 1.8 || cmd.jumpP || (g.enemy && g.enemy.dead)) {
      const s = Math.min(1, 9 / Math.max(1, Math.hypot(v[0], v[2])))
      v[0] *= s; v[2] *= s; v[1] = g.up ? Math.max(v[1] * 0.6, 8.5) : clamp(v[1], 5, 8)
      h.grapple = null; h.dj = true; h.buf = 0
    } else {
      const n = norm(d), k = Math.min(1, dt * 12)
      for (let a = 0; a < 3; a++) v[a] += (n[a] * M.grappleSpeed - v[a]) * k
    }
  }

  if (cmd.dashP && h.dashes >= 1 && h.dashT <= 0) {
    h.dashes--; h.dashDir = moving ? [wx / Math.max(wl, 0.01) , wz / Math.max(wl, 0.01)] : f
    const q = Math.hypot(...h.dashDir) || 1; h.dashDir = h.dashDir.map((x) => x / q)
    h.dashT = M.dashT; h.iframes = Math.max(h.iframes, 0.22); h.grapple = null; h.slamming = false; h.gliding = false; h.play('dash'); w.emit('dash', { pos: h.pos })
  }
  if (h.dashT > 0) {
    h.dashT -= dt
    const s = M.dash / M.dashT
    v[0] = h.dashDir[0] * s; v[2] = h.dashDir[1] * s; v[1] = Math.max(0, v[1]) * 0.6
    if (h.dashT <= 0) { v[0] = h.dashDir[0] * 11; v[2] = h.dashDir[1] * 11 }
    if (h.has('hailwalker') && h.cls === 'storm') { w.surfaces.paint(h.pos, 1.1, 'water', 9); w.surfaces.paint(h.pos, 1.1, 'cold') }
  }

  // Slam: from the air it drops at once, from the ground it is a short hop first.
  if (cmd.slamP && !h.slamming && !h.grapple) {
    if (h.grounded) { v[1] = 8; h.grounded = false; h.slamHop = 0.2 } else { h.slamming = true; h.slamFrom = h.pos[1] }
    h.play('slam')
  }
  if (h.slamHop > 0) { h.slamHop -= dt; if (h.slamHop <= 0) { h.slamming = true; h.slamFrom = h.pos[1] } }
  if (h.slamming) { v[0] *= Math.exp(-5 * dt); v[2] *= Math.exp(-5 * dt); v[1] = -M.slam }

  if (h.dashT <= 0 && !h.grapple && !h.slamming) {
    const cur = Math.hypot(v[0], v[2])
    const top = h.grounded ? M.run * (h.scoped || h.repair ? 0.45 : h.charge > 0.2 ? 0.75 : 1) : h.gliding ? M.glideSpeed : M.run
    if (h.grounded) {
      if (cur > top + 0.5 && moving) { const ns = Math.max(top, cur - M.over * dt * 2), k = Math.min(1, dt * 10); let dx = v[0] / cur, dz = v[2] / cur; dx += (wx - dx) * k; dz += (wz - dz) * k; const q = Math.hypot(dx, dz) || 1; v[0] = dx / q * ns; v[2] = dz / q * ns } else {
        const ax = wx * top - v[0], az = wz * top - v[2], al = Math.hypot(ax, az), acc = (moving ? M.accel : M.decel) * dt
        if (al <= acc) { v[0] = wx * top; v[2] = wz * top } else { v[0] += ax / al * acc; v[2] += az / al * acc }
      }
    } else if (moving) {
      v[0] += wx * M.air * dt; v[2] += wz * M.air * dt
      const n = Math.hypot(v[0], v[2]), cap = Math.max(top, cur - 4 * dt)
      if (n > cap) { v[0] *= cap / n; v[2] *= cap / n }
    }
  }

  if (h.buf > 0 && !h.grapple && !h.slamming) {
    if (h.grounded || h.coyote > 0) { v[1] = Math.sqrt(2 * M.gUp * M.jumpH); h.grounded = false; h.coyote = 0; h.buf = 0; h.play('jump'); w.emit('jump', { pos: h.pos }) } else if (h.dj && cmd.jumpP) { h.dj = false; h.buf = 0; v[1] = Math.sqrt(2 * M.gUp * M.djumpH); h.play('flip'); w.emit('djump', { pos: h.pos }) }
  }
  const wasGlide = h.gliding
  h.gliding = !h.grounded && cmd.jumpH && v[1] < 0.5 && !h.slamming && !h.grapple && h.dashT <= 0
  if (h.gliding && !wasGlide) w.emit('glide', { pos: h.pos })
  if (h.gliding && h.has('leakyglider') && h.cls === 'alchemist') {
    h.leak = (h.leak ?? 0) - dt
    if (h.leak <= 0) { h.leak = 0.12; const g = w.coll.groundBelow(h.pos[0], h.pos[1], h.pos[2], 0.2, 24); if (g > -Infinity) { w.surfaces.paint([h.pos[0], g, h.pos[2]], 1.3, 'oil'); for (const e of w.enemiesNear([h.pos[0], g + 1, h.pos[2]], 1.6)) e.st.oil = 6 } }
  }
  const deep = w.map.water - h.pos[1]
  if (deep > 1.1) { h.slamming = false; h.dj = true; v[1] += (Math.min(4, deep * 3) - v[1]) * Math.min(1, dt * 6); if (cmd.jumpP) { v[1] = 10; h.pos[1] += 0.05 } h.grounded = false } else if (!h.grounded && h.dashT <= 0 && !h.grapple && !h.slamming) { v[1] -= (v[1] > 0 ? M.gUp : M.gDown) * dt; if (h.gliding) v[1] = Math.max(v[1], -M.glideFall); if (v[1] < -45) v[1] = -45 }

  const was = h.grounded
  const res = w.coll.move(h, v[0] * dt, v[1] * dt, v[2] * dt, { stepH: was ? 0.5 : 0.3, filter: walls })
  if (h.grapple && (res.hitX || res.hitZ || res.ceiling)) { h.grapple.t += dt * 5; if (res.hitX || res.hitZ) { h.grapple.up = true } }
  if (res.hitX) v[0] = 0
  if (res.hitZ) v[2] = 0
  if (res.ceiling && v[1] > 0) v[1] = 0
  if ((res.hitX || res.hitZ) && !h.grounded && (moving || h.grapple)) mantle(w, h, h.grapple ? norm([v[0] || f[0], 0, v[2] || f[1]]) : [wx, 0, wz])
  if (res.landed && v[1] <= 0) land(w, h, v)
  else if (v[1] > 0.01 || h.grapple) h.grounded = false
  else {
    const g = w.coll.groundBelow(h.pos[0], h.pos[1] + 0.05, h.pos[2], h.r * 0.95, was ? 0.5 : 0.06)
    if (g > -Infinity && (!w.coll.lastGround?.tower || walls(w.coll.lastGround))) { h.pos[1] = g; if (!h.grounded) land(w, h, v); h.grounded = true; v[1] = 0 } else h.grounded = false
  }
  if (h.grounded) { h.dj = true; h.safeT += dt; if (h.safeT > 0.4 && !w.coll.lastGround?.dynamic) { h.safe = [...h.pos]; h.safeT = 0 } }
  if (moving || h.attackT > 0) { const want = h.attackT > 0 || h.scoped || h.charge > 0 ? h.yaw : Math.atan2(-v[0], -v[2]); let d = (want - h.face) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; h.face += d * Math.min(1, dt * 16) }
  h.stride += Math.hypot(v[0], v[2]) * dt * (h.grounded ? 1 : 0)

  for (const p of w.map.pads) if (h.vel[1] <= 0.1 && distXZ(h.pos, p.pos) < 1.3 && Math.abs(h.pos[1] - p.pos[1]) < 0.6) { h.vel = [...p.vel]; h.pos[1] += 0.05; h.grounded = false; h.dj = true; h.slamming = false; h.play('flip'); w.emit('pad', { pos: p.pos, id: p.id }) }
  if (h.pos[1] < w.map.killY) { h.pos = [...h.safe]; h.vel = [0, 0, 0]; h.slamming = false; h.grapple = null; h.hp = Math.max(1, h.hp - 15); h.iframes = 1; w.emit('fellOut', { hero: h.i, pos: h.pos }) }
}

function land(w, h, v) {
  const fall = -v[1]
  h.grounded = true; v[1] = 0; h.gliding = false
  if (!h.slamming) { if (fall > 3) w.emit('land', { pos: h.pos, hard: fall > 16 }); return }
  h.slamming = false
  slamHit(w, h, Math.max(0, h.slamFrom - h.pos[1]))
}

// The heavy hit everyone has: shatters ice, pops totems, fires cannons, breaks shields.
export function slamHit(w, h, height) {
  const k = Math.min(1, height / 12), r = 3 + k * 2.5, dmg = (h.cls === 'warden' ? 55 : 38) + k * 90, at = add(h.pos, [0, 0.4, 0])
  w.stats.slams++
  w.emit('slam', { pos: [...h.pos], r, k, hero: h.i })
  for (const e of w.enemiesNear(at, r)) {
    const c = center(e), n = norm([c[0] - at[0], 0, c[2] - at[2]])
    launch(w, e, [n[0] * (5 + k * 6), 6 + k * 5, n[2] * (5 + k * 6)], { hero: h })
    damage(w, e, dmg, { hero: h, heavy: true, aoe: true })
  }
  for (const t of w.towers) if (dist(at, t.pos) < r + 0.6) towerHitByHero(w, t, { hero: h, heavy: true, k })
  for (const z of w.map.hazards) if (z.state === 'ready' && z.lever && dist(h.pos, z.lever) < 2.5) w.triggerHazard(z.id)
  if (h.has('quakestep')) w.addZone({ type: 'updraft', pos: [...h.pos], r: 2.2, h: 10, life: 3.5, hero: h })
}

function mantle(w, h, d) {
  const L = Math.hypot(d[0], d[2]) || 1, dx = d[0] / L, dz = d[2] / L, ax = h.pos[0] + dx * (h.r + 0.35), az = h.pos[2] + dz * (h.r + 0.35)
  const top = w.coll.groundBelow(ax, h.pos[1] + 1.7, az, 0.2, 1.7)
  if (top === -Infinity || top < h.pos[1] + 0.3) return
  if (w.coll.boxBlocked(ax - h.r, top + 0.05, az - h.r, ax + h.r, top + M.h, az + h.r, walls)) return
  h.vel[1] = Math.max(h.vel[1], Math.sqrt(2 * M.gUp * (top - h.pos[1] + 0.35))); h.vel[0] = dx * 5; h.vel[2] = dz * 5; h.grapple = null
}

// Grapple targets, best first: spires near the crosshair, anchor rings, boss handholds, then any surface you look at.
export function findGrapple(w, h) {
  const a = aim(w, h, M.grapple + 6), eye = h.eye()
  let best = null, bs = 0.965
  const test = (pos, extra) => {
    const d = sub(pos, eye), L = len(d)
    if (L > (extra.range ?? M.grapple) || L < 2.5) return
    const s = dot(norm(sub(pos, a.o)), a.d)
    if (s + (extra.tower ? 0.014 : 0) > bs && !w.coll.raycast(eye, norm(d), L - 1.4, (x) => !x.tower)) { bs = s + (extra.tower ? 0.014 : 0); best = { pos, ...extra } }
  }
  for (const t of w.towers) if (t.def.perch && t.building <= 0) test(add(towerTop(t), [0, 0.6, 0]), { tower: t.id, range: 36 })
  for (const p of w.map.anchors) test(p, { range: 36, up: true })
  for (const e of w.enemies) if (e.hold) for (const q of e.hold(e)) test(q, { enemy: e, point: () => e.hold(e).reduce((b, x) => (!b || dist(x, h.pos) < dist(b, h.pos) ? x : b), null), up: true })
  if (best) return best
  if (a.solid && dist(a.pos, eye) < M.grapple && dist(a.pos, eye) > 3) return { pos: add(a.pos, a.n, 0.4), up: a.n[1] < 0.5 }
  return null
}

// E: pull levers, catch the repair rhythm, speed up construction.
function interact(w, h, cmd, dt) {
  const lever = w.map.hazards.find((z) => z.lever && z.state === 'ready' && dist(h.pos, z.lever) < 2.6)
  if (cmd.useP && lever) { w.triggerHazard(lever.id); return }
  if (!cmd.useH) { h.repair = null; return }
  if (!h.repair) {
    const c = w.towers.filter((t) => (t.hp < t.maxHp || t.disabled > 0 || t.building > 0) && dist(add(t.pos, t.n, 0.8), add(h.pos, [0, 1, 0])) < M.reach + (t.n[1] < 0.5 ? 2.5 : 0))
    if (!c.length) return
    const d = dirOf(h.yaw, 0)
    c.sort((p, q) => dot(norm(sub(q.pos, h.pos)), d) - dot(norm(sub(p.pos, h.pos)), d))
    h.repair = { id: c[0].id, t: 0 }
  }
  const t = w.towers.find((x) => x.id === h.repair.id)
  if (!t || dist(add(t.pos, t.n, 0.8), h.pos) > M.reach + 4) { h.repair = null; return }
  if (t.building > 0) { t.building = Math.max(0, t.building - dt * 2); return }
  h.repair.t = (h.repair.t + dt / 0.9) % 1
  const heal = (n) => { const need = Math.min(n, t.maxHp - t.hp), cost = need / t.maxHp * t.def.cost * 0.35, k = cost > w.scrap ? w.scrap / Math.max(cost, 1e-6) : 1; t.hp += need * k; w.scrap -= cost * k }
  heal(t.maxHp * 0.11 * dt)
  if (t.disabled > 0) t.disabled = Math.max(0, t.disabled - dt * 5)
  if (cmd.fireP) {
    if (h.repair.t > 0.68 && h.repair.t < 0.94) { heal(t.maxHp * 0.28); t.disabled = 0; w.stats.perfect++; w.emit('repairPerfect', { pos: add(t.pos, t.n, 1), id: t.id }) } else w.emit('repairMiss', { pos: t.pos })
    h.repair.t = 0
  }
  if (t.hp >= t.maxHp - 0.01 && t.disabled <= 0) { h.repair = null; w.emit('repaired', { pos: add(t.pos, t.n, 1), id: t.id }) }
}
