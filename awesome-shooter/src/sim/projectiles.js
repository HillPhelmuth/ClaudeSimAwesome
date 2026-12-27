import { add, dist, dot, norm, sub } from './vec.js'
import { bodyMid, damage, explode, rayEnemies } from './anatomy.js'

// Everything that takes time to arrive. Enemy shots hit you or any other kind of monster in the way.
export function stepShots(w, dt) {
  const p = w.player
  for (const s of w.shots) {
    s.t += dt; s.prev = [...s.pos]
    if (s.t > s.life) { end(w, s, null); continue }
    if (s.stuck) { STUCK[s.kind](w, s, dt); continue }
    if (s.grav) s.vel[1] -= s.grav * dt
    if (s.home && !p.dead) { const to = norm(sub([p.pos[0], p.pos[1] + 1, p.pos[2]], s.pos)), v = Math.hypot(...s.vel), n = norm(s.vel.map((x, a) => x / v + to[a] * s.home * dt)); s.vel = n.map((x) => x * v) }
    if (s.kind === 'choir') choir(w, s, dt)
    const L = Math.hypot(...s.vel) * dt, d = norm(s.vel)
    const wall = w.coll.raycast(s.pos, d, L + s.r * 0.5, (x) => !x.glass || s.owner !== 'player')
    let T = wall ? Math.max(0, wall.t - s.r * 0.5) : L
    if (s.owner !== 'player' && !p.dead) {
      // You are a tall capsule, slightly slimmer than your collision box: near misses should miss.
      const c = [p.pos[0], Math.min(p.pos[1] + 1.5, Math.max(p.pos[1] + 0.3, s.pos[1])), p.pos[2]], m = sub(c, s.pos), t = Math.max(0, Math.min(T, dot(m, d)))
      if (dist(c, add(s.pos, d, t)) < s.r + 0.3) { if (p.iframes <= 0 || s.splash) { s.pos = add(s.pos, d, t); w.hurt(s.dmg, { from: s.pos, src: s.owner, kind: s.kind }); end(w, s, 'player'); continue } }
    }
    const h = rayEnemies(w, s.pos, d, T, { skip: s.owner === 'player' ? s.skip : s.owner, pad: s.r })
    if (h && !(s.owner !== 'player' && h.e.type === s.owner.type)) {
      s.pos = add(s.pos, d, h.t)
      if (s.kind === 'coil') { s.stuck = true; s.on = h.e; s.off = sub(s.pos, h.e.pos); w.emit('coil', { pos: s.pos }); continue }
      if (s.kind === 'choir') { for (let a = 0; a < 3; a++) s.pos[a] += s.vel[a] * dt; continue }
      damage(w, h.e, s.dmg, { src: s.owner, part: h.part, dir: d, pos: [...s.pos], kind: 'shot', knock: s.knock ?? 2, dist: dist(s.pos, p.pos) })
      if (s.bounce > 0 && s.owner === 'player') { s.bounce--; s.skip = h.e; const o = nearest(w, s.pos, 14, h.e); if (o) { const n = norm(sub(bodyMid(o), s.pos)), v = Math.hypot(...s.vel); s.vel = n.map((x) => x * v); continue } }
      end(w, s, h.e); continue
    }
    for (const g of w.kegs) if (!g.dead && dist(add(g.pos, [0, 0.5, 0]), s.pos) < 0.7 + s.r + L) { g.fuse = Math.min(g.fuse ?? 9, 0.03); T = 0 }
    s.pos = add(s.pos, d, T)
    if (wall) {
      wall.solid.onShot?.(s.dmg, s.pos)
      if (s.bounce > 0) { s.bounce--; s.skip = null; const k = dot(s.vel, wall.normal); s.vel = s.vel.map((v, a) => (v - 2 * k * wall.normal[a]) * (s.keep ?? 1)); w.emit('ricochet', { pos: s.pos, n: wall.normal }); continue }
      if (s.kind === 'coil') { s.stuck = true; w.emit('coil', { pos: s.pos }); continue }
      if (s.kind === 'well') { s.stuck = true; s.t = 0; s.life = 3; s.pos = add(s.pos, wall.normal, 1.2); w.emit('well', { pos: s.pos }); continue }
      end(w, s, null, wall)
    }
    if (s.kind === 'well' && s.t > 0.75) { s.stuck = true; s.t = 0; s.life = 3; w.emit('well', { pos: s.pos }) }
    if (s.pos[1] < w.level.killY - 5) s.gone = true
  }
  w.shots = w.shots.filter((s) => !s.gone)
}
const nearest = (w, pos, r, skip) => { let b = null, bd = r; for (const e of w.enemies) { if (e.dead || e === skip || e.ghost) continue; const d = dist(bodyMid(e), pos); if (d < bd && w.coll.lineClear(pos, bodyMid(e))) { bd = d; b = e } } return b }

function end(w, s, hit, wall) {
  s.gone = true
  if (s.kind === 'well') { explode(w, s.pos, 7, 160, { src: 'player', look: 'void', jump: 4, friendly: true }); return }
  if (s.kind === 'choir') { explode(w, s.pos, 11, 520, { src: 'player', look: 'choir', jump: 6, friendly: true }); return }
  if (s.splash) explode(w, wall ? add(s.pos, wall.normal, 0.15) : s.pos, s.blast, s.splash, { src: s.owner, skip: hit !== 'player' ? hit : null, look: s.owner === 'player' ? 'fire' : 'pink' })
  else w.emit('fizzle', { pos: s.pos, n: wall?.normal ?? null, kind: s.kind, owner: s.owner === 'player' ? 'player' : 'foe' })
  if (s.pool) w.level.pool(s.pos, s.pool)
}
const STUCK = {
  // The coil rides whatever it hit and arcs to everything nearby.
  coil(w, s) {
    if (s.on) { if (s.on.dead) { s.on = null; s.t = Math.max(s.t, s.life - 2) } else s.pos = add(s.on.pos, s.off) }
    if (w.time < (s.next ?? 0)) return
    s.next = w.time + 0.24
    const near = w.enemies.filter((e) => !e.dead && !e.ghost && dist(bodyMid(e), s.pos) < 9).slice(0, 6)
    for (const e of near) { damage(w, e, 15, { src: 'player', dir: norm(sub(bodyMid(e), s.pos)), kind: 'arc', dist: dist(e.pos, w.player.pos) }); if (!e.dead && !e.def.boss) e.stun = Math.max(e.stun, 0.1); w.emit('arc', { from: s.pos, to: bodyMid(e) }) }
  },
  well(w, s, dt) {
    for (const e of w.enemies) { if (e.dead || e.ghost || e.def.boss) continue; const q = sub(s.pos, bodyMid(e)), L = Math.hypot(...q); if (L > 13) continue; const k = (e.def.heavy ? 22 : 62) * dt; e.vel = e.vel.map((v, a) => v * (1 - 3 * dt) + q[a] / (L || 1) * k); if (e.vel[1] > 0.5) e.grounded = false; e.stun = Math.max(e.stun, 0.3); e.floatT = 0.1 }
  },
}
// The Organ's note: burns everything it can see on its way.
function choir(w, s, dt) {
  s.next = (s.next ?? 0) - dt
  if (s.next > 0) return
  s.next = 0.12
  for (const e of w.enemies) { if (e.dead || e.ghost) continue; const c = bodyMid(e); if (dist(c, s.pos) < 17 && w.coll.lineClear(s.pos, c)) { damage(w, e, e.def.boss ? 26 : 48, { src: 'player', dir: norm(sub(c, s.pos)), kind: 'arc', dist: dist(c, w.player.pos) }); w.emit('arc', { from: s.pos, to: c, big: true }) } }
}
