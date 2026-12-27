import { add, clamp, dirOf, dist, dot, len, norm, sub } from './vec.js'
import { bodyMid, damage, rayEnemies } from './anatomy.js'
import { AMMO_MAX, WEAPONS } from './weapons.js'

export const M = {
  r: 0.4, h: 1.75, eye: 1.58, run: 13, accel: 150, stop: 120, over: 26, air: 62, fast: 26, hop: 1.1, terminal: 46,
  gUp: 25, gDown: 32, jump: 10, coyote: 0.1, buffer: 0.14, dash: 8, dashT: 0.15, dashCd: 0.42, dashExit: 17,
  hook: 34, hookV: 36, hookCd: 0.7, kick: 3, kickCd: 0.55, exec: 5.2,
}
const blocksMe = (s) => !s.ghost

export class Player {
  constructor(o = {}) {
    Object.assign(this, { pos: [0, 0, 0], prev: [0, 0, 0], vel: [0, 0, 0], yaw: 0, pitch: 0, r: M.r, h: M.h, grounded: false, coyote: 0, buf: 0, dj: true, airDash: true, dashT: 0, dashCd: 0, dashDir: [0, -1], groundT: 0, ground: null,
      hook: null, hookCd: 0, kickCd: 0, kickT: 9, iframes: 0, hp: 100, maxHp: 100, armor: 0, maxArmor: 100, dead: false, safe: [0, 0, 0], keys: [], relics: [], owned: [1], cur: 1, last: 1, swapT: 0, cd: WEAPONS.map(() => 0), spin: 0, charge: 0, ammo: [0, Infinity, 0, 0, 0, 0, 0], hurtT: 9, launched: 0, god: false }, structuredClone(o))
  }
  eye() { return [this.pos[0], this.pos[1] + M.eye, this.pos[2]] }
  dir() { return dirOf(this.yaw, this.pitch) }
  has(id) { return this.relics.includes(id) }
  ammoMax(i) { return Math.round(AMMO_MAX[i] * (this.has('bandolier') ? 1.5 : 1)) }
}

export function hurt(w, amount, o = {}) {
  const p = w.player
  if (p.dead || p.god || w.phase !== 'play' || (p.iframes > 0 && !o.pure)) return 0
  // Bosses hit hard as it is, so the harder difficulties add only half as much to them.
  const k = w.diff.dmg
  let d = amount * (o.src?.def?.boss && k > 1 ? 1 + (k - 1) / 2 : k)
  if (p.armor > 0 && !o.pure) { const k = Math.min(p.armor, d * 0.6); p.armor -= k; d -= k }
  // One hit never takes you from healthy to dead.
  if (d >= p.hp && p.hp > 28 && w.diff.mercy) { d = p.hp - 1; p.iframes = 0.6 }
  p.hp -= d; p.hurtT = 0; w.stats.taken += d
  w.emit('hurt', { amount: d, from: o.from ?? null, kind: o.kind ?? 'hit' })
  if (p.hp <= 0) { p.hp = 0; p.dead = true; p.hook = null; w.phase = 'dead'; w.deadT = 0; w.stats.deaths++; w.emit('die', { by: o.src?.type ?? o.kind ?? 'fall' }) }
  return d
}
export function push(p, v) { p.vel[0] += v[0]; p.vel[1] += v[1]; p.vel[2] += v[2]; if (v[1] > 2) { p.grounded = false; p.launched = 0.2 } }
export const refresh = (p) => { p.airDash = true; p.dj = true }

export function stepPlayer(w, p, cmd, dt) {
  p.prev = [...p.pos]; p.yaw = cmd.yaw; p.pitch = clamp(cmd.pitch, -1.55, 1.55)
  p.dashCd = Math.max(0, p.dashCd - dt); p.hookCd = Math.max(0, p.hookCd - dt); p.kickCd = Math.max(0, p.kickCd - dt); p.iframes = Math.max(0, p.iframes - dt); p.launched = Math.max(0, p.launched - dt); p.kickT += dt; p.hurtT += dt
  const v = p.vel, f = [-Math.sin(p.yaw), -Math.cos(p.yaw)], r = [Math.cos(p.yaw), -Math.sin(p.yaw)]
  let wx = f[0] * cmd.mz + r[0] * cmd.mx, wz = f[1] * cmd.mz + r[1] * cmd.mx
  const wl = Math.hypot(wx, wz), moving = wl > 0.1
  if (wl > 1) { wx /= wl; wz /= wl }
  p.coyote = p.grounded ? M.coyote : Math.max(0, p.coyote - dt)
  p.buf = cmd.jumpP ? M.buffer : Math.max(0, p.buf - dt)

  if (cmd.hookP) fireHook(w, p)
  if (p.hook) pullHook(w, p, cmd, dt)
  if (cmd.dashP && p.dashT <= 0 && (p.grounded || p.coyote > 0 ? p.dashCd <= 0 : p.airDash)) {
    if (!p.grounded && p.coyote <= 0) p.airDash = false
    p.dashDir = moving ? [wx / Math.min(1, wl), wz / Math.min(1, wl)] : f
    const q = Math.hypot(...p.dashDir) || 1
    p.dashDir = [p.dashDir[0] / q, p.dashDir[1] / q]; p.dashT = M.dashT; p.dashCd = M.dashCd; p.hook = null; p.iframes = Math.max(p.iframes, M.dashT + 0.04); p.dashKeep = Math.max(M.dashExit, Math.min(M.fast, Math.hypot(v[0], v[2])))
    w.emit('dash', { pos: [...p.pos], dir: p.dashDir })
  }
  if (p.dashT > 0) {
    p.dashT -= dt
    const s = M.dash / M.dashT
    v[0] = p.dashDir[0] * s; v[2] = p.dashDir[1] * s; v[1] = Math.max(0, v[1])
    if (p.has('scorch') && w.tick % 3 === 0) for (const e of w.enemies) if (!e.dead && dist(bodyMid(e), p.pos) < 2.4 && w.time - (e.scorchT ?? -9) > 0.5) { e.scorchT = w.time; damage(w, e, 40, { src: 'player', dir: [p.dashDir[0], 0.3, p.dashDir[1]], knock: 7, kind: 'fire' }) }
    if (p.dashT <= 0) { v[0] = p.dashDir[0] * p.dashKeep; v[2] = p.dashDir[1] * p.dashKeep; if (p.grounded) p.groundT = 0 }
  } else if (!p.hook) {
    const sp = Math.hypot(v[0], v[2])
    if (p.grounded) {
      if (moving && sp > M.run + 0.2) { const s = Math.max(M.run, sp - M.over * dt), l = Math.hypot(v[0] + wx * M.accel * dt, v[2] + wz * M.accel * dt) || 1; v[0] = (v[0] + wx * M.accel * dt) / l * s; v[2] = (v[2] + wz * M.accel * dt) / l * s } else toward(v, wx * M.run, wz * M.run, (moving ? M.accel : M.stop) * dt)
    } else if (moving) {
      const want = Math.max(sp, M.run)
      toward(v, wx * want, wz * want, M.air * dt)
      // Turning in the air bends your path without costing speed; pulling back does brake.
      const now = Math.hypot(v[0], v[2])
      if (sp > M.run && now < sp && v[0] * wx + v[2] * wz > 0) { const k = sp / (now || 1); v[0] *= k; v[2] *= k }
    }
    if (p.buf > 0 && (p.grounded || p.coyote > 0)) {
      v[1] = M.jump * (p.has('spring') ? 1.12 : 1); p.buf = 0; p.coyote = 0; p.grounded = false; p.launched = 0.05
      const s = Math.hypot(v[0], v[2])
      if (p.groundT < 0.12 && s > M.run - 1 && s < M.fast) { const k = Math.min(M.fast, s + M.hop) / s; v[0] *= k; v[2] *= k }
      w.emit('jump', { pos: [...p.pos] })
    } else if (cmd.jumpP && !p.grounded && p.dj) {
      v[1] = Math.max(v[1] * 0.4, 0) + M.jump * (p.has('spring') ? 1.12 : 1); p.dj = false; p.buf = 0
      if (moving) toward(v, wx * Math.max(M.run, Math.hypot(v[0], v[2])), wz * Math.max(M.run, Math.hypot(v[0], v[2])), 14)
      w.emit('djump', { pos: [...p.pos] })
    }
  }
  if (!p.grounded && !p.hook && p.dashT <= 0) v[1] = Math.max(-M.terminal, v[1] - (v[1] > 0 ? M.gUp : M.gDown) * dt)

  const was = p.grounded, belt = p.grounded && p.ground?.belt, fall = v[1]
  const res = w.coll.move(p, (v[0] + (belt ? belt[0] : 0)) * dt, v[1] * dt, (v[2] + (belt ? belt[1] : 0)) * dt, { filter: blocksMe, stepH: 0.62 })
  if (res.hitX && !res.stepped) v[0] = 0
  if (res.hitZ && !res.stepped) v[2] = 0
  if (res.ceiling) v[1] = Math.min(0, v[1])
  p.grounded = false
  if (v[1] <= 0.01) {
    let g = res.landed ? p.pos[1] : -Infinity, on = res.ground
    // Stick to stairs and slopes on the way down instead of skipping off them.
    if (!res.landed) { const t = w.coll.groundBelow(p.pos[0], p.pos[1] + 0.02, p.pos[2], p.r, was && p.launched <= 0 ? 0.55 : 0.03); if (t > -Infinity) { g = t; on = w.coll.lastGround } }
    if (g > -Infinity) {
      p.pos[1] = Math.max(p.pos[1] - 0.6, g); p.grounded = true; p.ground = on; p.vel[1] = 0
      if (!was) { p.groundT = 0; if (fall < -9) w.emit('land', { pos: [...p.pos], hard: fall < -22 }) }
      refresh(p)
    }
  }
  p.groundT = p.grounded ? p.groundT + dt : 0
  if (p.grounded && p.ground && !p.ground.dynamic && p.ground.kind !== 'ramp' && w.tick % 24 === 0 && !w.level.unsafe(p.pos)) p.safe = [...p.pos]
  if (cmd.kickP) kick(w, p)
}
function toward(v, x, z, k) { const dx = x - v[0], dz = z - v[2], l = Math.hypot(dx, dz); if (l <= k) { v[0] = x; v[2] = z } else { v[0] += dx / l * k; v[2] += dz / l * k } }

// --- chain hook: into the enemy or ring nearest the crosshair
export function hookTarget(w, p) {
  const o = p.eye(), d = p.dir(), wall = w.coll.raycast(o, d, M.hook + 4, (s) => !s.glass)
  let best = null, bs = 1
  for (const r of w.level.rings) {
    const q = sub(r.pos, o), L = len(q), a = Math.acos(clamp(dot(q, d) / (L || 1), -1, 1))
    if (L > M.hook + 6 || L < 2.5 || a > 0.17) continue
    if (a / 0.17 < bs && w.coll.lineClear(o, r.pos, (s) => !s.glass)) { bs = a / 0.17; best = { ring: r, pos: r.pos, d: L } }
  }
  for (const e of w.enemies) {
    if (e.dead || e.ghost) continue
    const c = bodyMid(e), q = sub(c, o), L = len(q)
    if (L > M.hook || L < 2) continue
    const a = Math.max(0, Math.acos(clamp(dot(q, d) / L, -1, 1)) - Math.atan(e.r / L)) / 0.09
    if (a < bs && (!wall || wall.t > L - e.r - 0.5 || a > 0) && w.coll.lineClear(o, c, (s) => !s.glass)) { bs = a; best = { enemy: e, pos: c, d: L } }
  }
  return best
}
function fireHook(w, p) {
  if (p.hook) { endHook(w, p); return }
  if (p.hookCd > 0) return
  const t = hookTarget(w, p)
  if (!t) { p.hookCd = 0.25; w.emit('hookMiss', { from: p.eye(), dir: p.dir() }); return }
  p.hook = { ...t, t: 0, wait: Math.min(0.12, t.d / 280) }; refresh(p); p.dashT = 0
  if (t.enemy) { t.enemy.stun = Math.max(t.enemy.stun, 0.9); w.wake(t.enemy); if (p.has('brand')) { t.enemy.burn = 4; t.enemy.burnT = 0 } }
  w.emit('hook', { from: p.eye(), to: t.pos })
}
function endHook(w, p, keep = 1) { const s = Math.hypot(p.vel[0], p.vel[2]), k = Math.min(1, M.fast / (s || 1)) * keep; p.vel[0] *= k; p.vel[2] *= k; p.hook = null; p.hookCd = M.hookCd; p.launched = 0.1; refresh(p); w.emit('hookEnd', {}) }
function pullHook(w, p, cmd, dt) {
  const h = p.hook, v = p.vel
  h.t += dt
  if (h.t < h.wait) return
  const to = h.enemy ? bodyMid(h.enemy) : h.ring.pos, d = sub(to, [p.pos[0], p.pos[1] + 1, p.pos[2]]), L = len(d)
  h.pos = to
  if (cmd.jumpP) { endHook(w, p, 0.85); v[1] = clamp(v[1], 8, 13); return }
  if (h.enemy?.dead || h.t > 1.7) { endHook(w, p, 0.7); return }
  if (h.enemy && L < h.enemy.r + 1.9) { endHook(w, p, 0.3); v[1] = Math.max(3, Math.min(v[1], 5)); return }
  if (h.ring && L < 1.8) { endHook(w, p, 0.9); v[1] = clamp(v[1] + 3, 9, 14); return }
  const n = norm(d), k = Math.min(1, dt * 14)
  for (let a = 0; a < 3; a++) v[a] += (n[a] * M.hookV - v[a]) * k
  p.grounded = false
  // Snagged on a corner: let go.
  h.stuck = dist(p.pos, h.was ?? [1e9, 0, 0]) < 0.04 ? (h.stuck ?? 0) + dt : 0; h.was = [...p.pos]
  if (h.stuck > 0.15) endHook(w, p, 0.5)
}

// --- kick: shoves, finishes staggered enemies, opens cracked walls and hidden doors, throws levers
function kick(w, p) {
  if (p.kickCd > 0) return
  p.kickCd = M.kickCd; p.kickT = 0
  const o = p.eye(), d = p.dir()
  let best = null, bs = Infinity
  for (const e of w.enemies) {
    if (e.dead || e.ghost) continue
    const c = bodyMid(e), q = sub(c, o), L = len(q) - e.r, reach = e.stagger > 0 ? M.exec : M.kick
    if (L > reach || dot(q, d) / (len(q) || 1) < (L < 1.2 ? 0.2 : 0.72) || !w.coll.lineClear(o, c)) continue
    const s = L - (e.stagger > 0 ? 6 : 0)
    if (s < bs) { bs = s; best = e }
  }
  if (best) {
    const c = bodyMid(best), dir = norm(sub(c, o))
    if (best.stagger > 0) {
      p.vel[0] = dir[0] * 20; p.vel[2] = dir[2] * 20; p.iframes = Math.max(p.iframes, 0.35); refresh(p)
      w.stats.execs++; w.emit('exec', { e: best, pos: c, dir })
      damage(w, best, 9999, { src: 'player', dir, pos: c, kind: 'exec', knock: 14, dist: 1 })
    } else {
      damage(w, best, p.has('sabaton') ? 70 : 25, { src: 'player', dir, pos: c, kind: 'kick', dist: 1 })
      const k = (best.def.heavy ? 3 : 17) * (p.has('sabaton') ? 1.4 : 1)
      best.vel[0] += dir[0] * k; best.vel[2] += dir[2] * k; best.vel[1] = Math.max(best.vel[1], best.def.heavy ? 1 : 6); best.grounded = false; best.thrown = 1; best.stun = Math.max(best.stun, best.def.heavy ? 0.2 : 0.7)
      if (best.def.kicked) best.def.kicked(w, best, dir)
    }
    w.emit('kick', { pos: c, dir, hit: true }); return
  }
  const hit = w.coll.raycast(o, d, 3)
  if (hit?.solid?.onKick) hit.solid.onKick(add(o, d, hit.t))
  w.level.kick(o, d)
  const g = w.kegs.find((k) => !k.dead && dist(k.pos, add(o, d, 1.6)) < 1.8)
  if (g) { g.vel = [d[0] * 22, Math.max(4, d[1] * 22 + 5), d[2] * 22]; g.lit = 1.2 }
  w.emit('kick', { pos: hit ? add(o, d, hit.t) : add(o, d, 1.5), dir: d, hit: !!hit || !!g, wall: !!hit })
}
export { rayEnemies }
