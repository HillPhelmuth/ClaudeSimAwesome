import { add, clamp, dist, distXZ, norm, sub, turn, yawOf } from '../vec.js'
import { bodyMid, damage, kill, makeParts, toWorld } from '../anatomy.js'
import { DEFS } from './index.js'

// What all monsters share: waking up, walking the nav grid, taking turns, flinching, falling and being thrown.
const G = 30
export function makeEnemy(w, type, pos, o = {}) {
  const def = DEFS[type]
  if (!def) throw new Error('Unknown enemy ' + type)
  const k = w.diff.hp * (o.hp ?? 1), hp = def.hp * k
  return { id: w.id++, type, def, pos: [...pos], prev: [...pos], vel: [0, 0, 0], yaw: o.yaw ?? 0, face: o.yaw ?? 0, r: def.r, h: def.h, hp, max: hp, parts: makeParts(def, k), wounds: [], grounded: false, crawl: false, dead: false, ghost: !!o.arrive, spawnT: o.arrive ? 0.75 : 0,
    awake: !!o.awake, target: w.player, grudgeT: 0, anger: 0, act: null, cool: w.rng.range(0.3, 1.1), stun: 0, stagger: 0, staggered: false, pain: 0, pin: null, flash: 0, burn: 0, burnT: 0, want: [0, 0], see: false, seeT: w.rng.next() * 0.15, pathT: 0, stride: w.rng.next() * 6, side: w.rng.next() < 0.5 ? 1 : -1, sideT: 0, arena: o.arena ?? null, ward: null, home: [...pos], thrown: 0, hop: 0, lastHit: -9, phase: 0, mem: {} }
}
export const lost = (e, id) => e.parts[id]?.state === 2
export const aimPoint = (t, w) => (t === w.player ? [t.pos[0], t.pos[1] + 1.1, t.pos[2]] : bodyMid(t))
export const targetVel = (t) => t.vel

// Direction from a point to where the target will be when a shot of this speed arrives.
export function lead(w, from, t, speed, k = 0.7) { const a = aimPoint(t, w), T = dist(a, from) / speed * k, v = targetVel(t); return norm(sub([a[0] + clamp(v[0], -16, 16) * T, a[1] + (t === w.player ? 0 : 0), a[2] + clamp(v[2], -16, 16) * T], from)) }
export function lob(w, from, to, g, up = 5) { const top = Math.max(from[1], to[1]) + up, vy = Math.sqrt(2 * g * (top - from[1])), t = vy / g + Math.sqrt(2 * (top - to[1]) / g); return [(to[0] - from[0]) / t, vy, (to[2] - from[2]) / t] }
export function strike(w, e, reach, dmg, { knock = 8, up = 3, arc = 0.3 } = {}) {
  const t = e.target, c = aimPoint(t, w), q = sub(c, bodyMid(e)), L = Math.hypot(q[0], q[2]), f = [-Math.sin(e.yaw), -Math.cos(e.yaw)]
  if (L > reach + (t.r ?? 0.4) || Math.abs(q[1]) > reach + 0.4 || (L > 0.8 && (q[0] * f[0] + q[2] * f[1]) / L < arc)) { w.emit('whiff', { pos: bodyMid(e), big: e.def.big }); return false }
  const n = norm([q[0], 0, q[2]])
  if (t === w.player) { if (w.hurt(dmg, { from: bodyMid(e), src: e, kind: 'melee' })) { t.vel[0] += n[0] * knock; t.vel[2] += n[2] * knock; if (up > 4) { t.vel[1] += up; t.grounded = false } } } else damage(w, t, dmg * 2.2, { src: e, dir: n, pos: c, kind: 'melee', knock })
  w.emit('strike', { pos: c, big: e.def.big })
  return true
}

export function begin(w, e, name, target) {
  const a = e.def.acts[name]
  if (e.act || !w.director.ask(e, a.cost ?? 1)) return false
  e.act = { name, t: 0, fired: 0, a, at: target ?? null }
  w.emit('tell', { e, act: name, pos: bodyMid(e) })
  a.start?.(w, e)
  return true
}

// Walk (or hop) along the field to the target. Returns false when there is no way there.
export function chase(w, e, speed) {
  e.pathT -= w.edt
  if (e.pathT <= 0 || !e.path) { e.pathT = 0.13; const D = w.field(e.target), n = w.nav.find(...e.pos, 3, 2); e.path = D && n ? w.nav.steer(D, n, e.pos) ?? { none: true } : { none: true } }
  const s = e.path
  if (s.none) { const q = sub(e.target.pos, e.pos), L = Math.hypot(q[0], q[2]); if (e.see && L > 1 && L < 5 && Math.abs(q[1]) < 1) { walk(e, q[0] / L, q[2] / L, speed); return true } e.want = [0, 0]; return false }
  const q = [s.node.x - e.pos[0], s.node.z - e.pos[2]], L = Math.hypot(...q) || 1
  if (s.kind === 'jump' && e.grounded && !e.crawl) { leap(e, [s.node.x, s.node.y, s.node.z], 0.9); w.emit('hop', { pos: [...e.pos], big: e.def.big }); e.path = null; return true }
  walk(e, q[0] / L, q[1] / L, speed)
  if (L < 0.35) e.path = null
  return true
}
export function walk(e, x, z, speed) { const k = e.crawl ? 0.36 : 1; e.want = [x * speed * k, z * speed * k]; e.face = yawOf(x, z) }
export function leap(e, to, apex = 1.4) { const up = Math.max(0.2, to[1] - e.pos[1]) + apex, vy = Math.sqrt(2 * G * up), t = vy / G + Math.sqrt(2 * Math.max(0.1, up - (to[1] - e.pos[1])) / G); e.vel = [(to[0] - e.pos[0]) / t, vy, (to[2] - e.pos[2]) / t]; e.grounded = false; e.hop = t; e.over = { x: e.vel[0], z: e.vel[2], t: t * 0.95 } }
// Circle around the target at a comfortable distance, turning back at walls and ledges.
export function strafe(w, e, near, far, speed) {
  const t = e.target, q = sub(e.pos, t.pos), L = Math.hypot(q[0], q[2]) || 1
  e.sideT -= w.edt
  if (e.sideT <= 0) { e.sideT = w.rng.range(0.9, 2.2); e.side = w.rng.next() < 0.5 ? 1 : -1 }
  let x = -q[2] / L * e.side, z = q[0] / L * e.side
  const k = L < near ? 0.9 : L > far ? -0.8 : 0
  x += q[0] / L * k; z += q[2] / L * k
  const l = Math.hypot(x, z) || 1
  x /= l; z /= l
  const n = w.nav.near(e.pos[0] + x * 1.3, e.pos[1] + 0.3, e.pos[2] + z * 1.3, 1.2, 0.8)
  if (!n || w.coll.boxBlocked(e.pos[0] + x * 0.8 - e.r, e.pos[1] + 0.8, e.pos[2] + z * 0.8 - e.r, e.pos[0] + x * 0.8 + e.r, e.pos[1] + e.h, e.pos[2] + z * 0.8 + e.r)) { e.side *= -1; e.sideT = 0.7; e.want = [0, 0] } else e.want = [x * speed, z * speed]
  look(w, e)
}
export const look = (w, e) => { const a = aimPoint(e.target, w); e.face = yawOf(a[0] - e.pos[0], a[2] - e.pos[2]) }
export const gap = (e) => distXZ(e.pos, e.target.pos)

export function stepEnemy(w, e, dt) {
  const def = e.def, p = w.player
  e.prev = [...e.pos]; e.flash = Math.max(0, e.flash - dt); e.cool = Math.max(0, e.cool - dt * w.diff.pace); e.pain = Math.max(0, e.pain - dt * 0.12); e.grudgeT -= dt; e.hop = Math.max(0, e.hop - dt)
  if (e.spawnT > 0) { e.spawnT -= dt; if (e.spawnT <= 0) { e.ghost = false; e.awake = true; w.emit('arrive', { e, pos: bodyMid(e) }) } return }
  if (e.burn > 0) { e.burn -= dt; e.burnT -= dt; if (e.burnT <= 0) { e.burnT = 0.4; damage(w, e, 11, { src: 'player', kind: 'fire', dist: dist(p.pos, e.pos) }); if (e.dead) return } }
  if (e.target !== p && (e.target.dead || e.grudgeT <= 0)) e.target = p
  e.seeT -= dt
  if (e.seeT <= 0) { e.seeT = 0.14; const a = aimPoint(e.target, w), o = add(bodyMid(e), [0, e.h * 0.3, 0]); e.see = dist(a, o) < 75 && w.coll.lineClear(o, a, (s) => !s.glass) }
  e.want = [0, 0]
  if (!e.awake) {
    const f = [-Math.sin(e.yaw), -Math.cos(e.yaw)], q = sub(p.pos, e.pos), L = Math.hypot(...q)
    if ((e.see && !p.dead && L < 48 && (L < 9 || (q[0] * f[0] + q[2] * f[1]) / L > -0.1)) || (w.time - w.noiseT < 0.1 && L < 20)) w.wake(e)
  } else if (e.pin) {
    e.pin.t -= dt
    if (e.pin.to) { const q = sub(e.pin.to, e.pos), L = Math.hypot(...q), s = Math.min(L, 60 * dt); if (L > 0.01) for (let a = 0; a < 3; a++) e.pos[a] += q[a] / L * s; if (L < 0.1 && !e.pin.hit) { e.pin.hit = true; w.emit('pinHit', { pos: bodyMid(e) }) } }
    e.vel = [0, 0, 0]
    if (e.pin.t <= 0) e.pin = null
    return
  } else if (e.stagger > 0) { e.stagger -= dt; if (e.stagger <= 0) { e.hp = Math.max(e.hp, e.max * 0.35); e.stun = 0 } } else if (e.stun > 0) e.stun -= dt; else {
    if (e.act) { look(w, e); runAct(w, e, dt * w.diff.pace) }
    if (!e.act && !e.dead && !(p.dead && e.target === p)) def.think(w, e, dt)
  }
  if (e.dead) return
  def.tick?.(w, e, dt)
  if (def.fixed) { e.yaw = turn(e.yaw, e.face, (def.turn ?? 3) * dt); return }
  body(w, e, dt)
}
function runAct(w, e, dt) {
  const c = e.act, a = c.a
  c.t += dt
  a.during?.(w, e, dt)
  if (!e.act) return
  // Aim locks shortly before the blow lands, which is the moment to dodge.
  if (c.t > a.wind * (a.lock ?? 0.75)) e.face = c.face ??= e.face
  while (e.act && c.fired < (a.shots ?? 1) && c.t >= a.wind + c.fired * (a.every ?? 0.12)) { c.fired++; a.fire(w, e, c.fired - 1) }
  if (e.act && c.t >= (a.dur ?? a.wind + 0.35)) { w.director.release(e); e.cool = w.rng.range(...(a.rest ?? [0.6, 1.4])) }
}

function body(w, e, dt) {
  const def = e.def, v = e.vel
  e.yaw = turn(e.yaw, e.face, (def.turn ?? 9) * dt)
  if (def.fly && !lostWing(e)) {
    const k = Math.min(1, dt * 3.2)
    if (e.stun <= 0) { v[0] += (e.want[0] - v[0]) * k; v[1] += ((e.wantY ?? 0) - v[1]) * k; v[2] += (e.want[1] - v[2]) * k } else { v[0] *= 1 - dt * 2; v[1] = v[1] * (1 - dt * 2) - 3 * dt; v[2] *= 1 - dt * 2 }
    const res = w.coll.move(e, v[0] * dt, v[1] * dt, v[2] * dt)
    if (res.hitX) v[0] *= -0.4
    if (res.hitZ) v[2] *= -0.4
    if (res.hitY) v[1] *= -0.4
    e.floatT = 0; return
  }
  if (e.grounded && e.thrown <= 0) { const k = (def.accel ?? 55) * dt, dx = e.want[0] - v[0], dz = e.want[1] - v[2], l = Math.hypot(dx, dz); if (l <= k) { v[0] = e.want[0]; v[2] = e.want[1] } else { v[0] += dx / l * k; v[2] += dz / l * k } }
  if (!e.grounded && !(e.floatT > 0)) v[1] -= G * dt
  if (e.over && !e.grounded) { e.over.t -= dt; if (e.over.t > 0 && e.thrown <= 0 && e.stun <= 0) { v[0] = e.over.x; v[2] = e.over.z } else e.over = null }
  e.floatT = Math.max(0, (e.floatT ?? 0) - dt)
  const sp = Math.hypot(v[0], v[2]), was = e.grounded, fall = v[1], res = w.coll.move(e, v[0] * dt, v[1] * dt, v[2] * dt, { stepH: 0.65 })
  if ((res.hitX || res.hitZ) && e.thrown > 0 && sp > 9) { e.thrown = 0; w.emit('slam', { pos: bodyMid(e) }); damage(w, e, 30, { src: 'player', kind: 'slam', dir: res.wallNormal, dist: dist(w.player.pos, e.pos) }); if (e.dead) return }
  if (res.hitX) v[0] = 0
  if (res.hitZ) v[2] = 0
  if (res.ceiling) v[1] = 0
  e.grounded = res.landed
  if (!e.grounded && was && v[1] <= 0) { const g = w.coll.groundBelow(...e.pos, e.r, 0.6); if (g > -Infinity) { e.pos[1] = g; e.grounded = true } }
  // Pushing against a stair or kerb that is a hair too high: hop over it instead of walking on the spot.
  const go = Math.hypot(...e.want)
  e.jam = e.grounded && go > 2 && e.thrown <= 0 && Math.hypot(e.pos[0] - e.prev[0], e.pos[2] - e.prev[2]) < go * dt * 0.2 ? (e.jam ?? 0) + dt : 0
  if (e.jam > 0.3) { e.jam = 0; e.over = { x: e.want[0], z: e.want[1], t: 0.7 }; e.grounded = false; v[1] = Math.sqrt(2 * G * 1.15); e.pathT = 0; return }
  if (e.grounded) { v[1] = 0; if (!was && fall < -10) { w.emit('thud', { pos: [...e.pos], big: def.big }); def.landed?.(w, e, fall) } if (e.thrown > 0) { e.thrown -= dt * 3; v[0] *= 1 - 5 * dt; v[2] *= 1 - 5 * dt } }
  e.stride += Math.hypot(v[0], v[2]) * dt
  if (e.pos[1] < w.level.killY) kill(w, e, { src: null, kind: 'env' })
}
export const lostWing = (e) => lost(e, 'wingL') || lost(e, 'wingR')

// Keep bodies apart: monsters give way to you, except the heavy ones.
export function separate(w) {
  const E = w.enemies, p = w.player
  for (let i = 0; i < E.length; i++) {
    const a = E[i]
    if (a.dead || a.ghost || a.def.fixed || a.pin) continue
    for (let j = i + 1; j < E.length; j++) {
      const b = E[j]
      if (b.dead || b.ghost || b.def.fixed || b.pin || Math.abs(a.pos[1] - b.pos[1]) > 1.6) continue
      const dx = b.pos[0] - a.pos[0], dz = b.pos[2] - a.pos[2], R = a.r + b.r + 0.12, d2 = dx * dx + dz * dz
      if (d2 > R * R || d2 < 1e-6) continue
      const d = Math.sqrt(d2), k = (R - d) * 5, ma = b.def.big && !a.def.big ? 1 : a.def.big && !b.def.big ? 0 : 0.5
      a.vel[0] -= dx / d * k * ma; a.vel[2] -= dz / d * k * ma; b.vel[0] += dx / d * k * (1 - ma); b.vel[2] += dz / d * k * (1 - ma)
    }
    if (p.dead || p.hook || Math.abs(a.pos[1] - p.pos[1]) > 1.7) continue
    const dx = p.pos[0] - a.pos[0], dz = p.pos[2] - a.pos[2], R = a.r + p.r + 0.15, d = Math.hypot(dx, dz)
    if (d < R && d > 0.01) { const k = (R - d) * 14; if (a.def.heavy) { p.vel[0] += dx / d * k; p.vel[2] += dz / d * k } else { a.vel[0] -= dx / d * k; a.vel[2] -= dz / d * k } }
  }
}
export { toWorld }
