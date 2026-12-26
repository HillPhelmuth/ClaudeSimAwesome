import { enemyBlast } from './bosses.js'
import { center, damage, damageCore, damageHero, explode, rayEnemy } from './combat.js'
import { damageTower, lensOf, towerBox, towerHitByHero } from './towers.js'
import { add, dist, len, norm, rayBox, raySphere, rotY, sub } from './vec.js'
import { addZone } from './zones.js'

const notTower = (s) => !s.tower
const CHROMA = ['fire', 'cold', 'shock']

// owner: 'hero' | 'tower' | 'enemy'. Everything that flies goes through here, so prisms, mirrors and shields work on all of it.
export function shoot(w, p) {
  const q = { id: w.nextId(), r: 0.15, g: 0, life: 4, pierce: 0, gen: 0, seen: [], split: [], el: null, dmg: 10, t: 0, ...p, pos: [...p.pos], vel: [...p.vel] }
  w.projectiles.push(q)
  return q
}

export function splitShot(w, p, by, n, spread, dmgK, el) {
  p.split.push(by)
  const h = [p.vel[0], 0, p.vel[2]]
  if (len(h) < 0.1) return
  for (let i = 0; i < n; i++) {
    const a = (i - (n - 1) / 2) * spread
    if (Math.abs(a) < 1e-6) { p.dmg *= dmgK; p.gen++; if (el) p.el = Array.isArray(el) ? el[i % el.length] : el; continue }
    shoot(w, { ...p, id: undefined, vel: rotY(p.vel, a), dmg: p.dmg * (p.gen ? 1 : dmgK), el: el ? (Array.isArray(el) ? el[i % el.length] : el) : p.el, gen: p.gen + 1, seen: [...p.seen], split: [...p.split], ret: false })
  }
  for (const q of w.projectiles) q.id ??= w.nextId()
}

export function tickProjectiles(w, dt) {
  const list = w.projectiles
  for (let i = 0; i < list.length; i++) { const p = list[i]; if (!p.dead) stepOne(w, p, dt) }
  w.projectiles = list.filter((p) => !p.dead)
}

function stepOne(w, p, dt) {
  p.t += dt; p.life -= dt
  if (p.life <= 0) { if (p.fuse) burst(w, p, p.pos); p.dead = true; return }
  if (p.ret) returning(w, p, dt)
  if (p.home) {
    const e = w.enemies.find((x) => x.id === p.home && !x.dead)
    if (e) { const s = len(p.vel), d = norm(sub(center(e), p.pos)); p.vel = p.vel.map((v, a) => v + (d[a] * s - v) * Math.min(1, dt * 6)) }
  }
  p.vel[1] -= p.g * dt
  const L = len(p.vel) * dt
  if (L < 1e-5) return
  const d = norm(p.vel), o = p.pos
  const solid = w.coll.raycast(o, d, L, notTower)
  let end = solid ? solid.t : L

  if (p.owner === 'enemy') { if (enemyShot(w, p, o, d, end)) return } else {
    // Hero-made interactions: prisms split, oil streams light, coils wake up, hazards trigger.
    for (const t of w.towers) {
      if (t.building > 0) continue
      const lens = lensOf(t)
      if (lens && p.gen < 2 && !p.split.includes(t.id) && t.disabled <= 0 && (p.owner === 'hero' || p.owner === 'tower' && p.canSplit) && raySphere(o, d, end, lens.pos, lens.r) >= 0) {
        w.stats.syn.prism = (w.stats.syn.prism ?? 0) + 1
        w.emit('prism', { pos: lens.pos, id: t.id })
        t.lit = 1
        const chroma = w.has('chromatic') ? CHROMA : lens.el
        splitShot(w, p, t.id, lens.n, 0.16, 0.7, chroma)
        if (t.type === 'sunlance') t.over = Math.max(t.over, 4)
        break
      }
      if (p.owner === 'hero' && !p.split.includes(t.id) && t.def.touch) { const b = towerBox(t, 0.25); if (rayBox(o, d, end, b.min, b.max) >= 0) { p.split.push(t.id); towerHitByHero(w, t, { hero: p.hero, el: p.el, heavy: p.heavy, over: p.over }) } }
    }
    if (p.owner === 'hero') for (const z of w.map.hazards) if (z.state === 'ready' && z.shoot && raySphere(o, d, end, z.target ?? z.at, z.shoot) >= 0) w.triggerHazard(z.id)
    if (p.over && friendlyFlask(w, p, o, d, end)) return
    // Enemies, nearest first.
    const hits = []
    for (const e of w.enemies) {
      if (e.dead || p.seen.includes(e.id)) continue
      const h = rayEnemy(e, o, d, end + 0.01, p.r)
      if (h) hits.push([h.t, e, h])
    }
    hits.sort((a, b) => a[0] - b[0])
    for (const [t, e, h] of hits) {
      const at = add(o, d, t)
      p.seen.push(e.id)
      if (p.fuse || p.aoe) { burst(w, p, at, e); p.dead = true; return }
      const wasFrozen = e.st.frozen > 0
      let dmg = p.dmg
      if (p.high && p.from && p.from[1] - e.pos[1] > 4) dmg *= p.high
      damage(w, e, dmg, { el: p.el, elAmt: p.elAmt, weak: h.weak && (h.weak.any || p.owner === 'hero') ? h.weak : null, dir: d, hero: p.hero, tower: p.tower, heavy: p.heavy, pos: at })
      if (p.onHit) p.onHit(w, p, e, at)
      if (wasFrozen && p.hero?.has('ricochet') && (p.bounces ?? 0) < 6) {
        const n = w.enemiesNear(at, 14).filter((x) => !p.seen.includes(x.id)).sort((a, b) => (b.st.frozen > 0) - (a.st.frozen > 0) || dist(center(a), at) - dist(center(b), at))[0]
        if (n) { p.bounces = (p.bounces ?? 0) + 1; p.pos = at; p.vel = norm(sub(center(n), at)).map((v) => v * 55); p.life = 1; p.pierce++; w.emit('ricochet', { pos: at }); return }
      }
      if (p.pierce-- <= 0) { p.pos = at; p.dead = true; return }
    }
  }
  p.pos = add(o, d, end)
  if (solid && !p.ghost) {
    if (p.bounce > 0) { p.bounce--; const k = 2 * (p.vel[0] * solid.normal[0] + p.vel[1] * solid.normal[1] + p.vel[2] * solid.normal[2]); p.vel = p.vel.map((v, a) => (v - k * solid.normal[a]) * 0.6); p.pos = add(p.pos, solid.normal, 0.05); return }
    if (p.ret) { p.back = true; p.pos = add(p.pos, d, -0.2); return }
    p.pos = add(p.pos, d, -0.05)
    if (p.fuse || p.aoe) burst(w, p, p.pos)
    else { if (p.el) w.surfaces.paint(p.pos, 0.6, p.el, 0, false); w.emit('impact', { pos: p.pos, n: solid.normal, el: p.el, kind: p.kind }) }
    if (p.onLand) p.onLand(w, p, p.pos, solid)
    p.dead = true
  }
  if (p.pos[1] < w.map.killY - 10) p.dead = true
}

function returning(w, p, dt) {
  const h = p.hero
  if (!p.back && p.t > 0.55) { p.back = true; p.seen = [] }
  if (!p.back) return
  p.ghost = true
  const to = [h.pos[0], h.pos[1] + 1.1, h.pos[2]], d = sub(to, p.pos), L = len(d)
  p.vel = d.map((v) => (v / (L || 1)) * 34)
  if (L < 34 * dt + 0.8 || p.t > 4) { p.dead = true; h.hammerOut = false; w.emit('catch', { hero: h.i, pos: to }) }
}

function burst(w, p, at, direct) {
  if (p.owner === 'enemy') { enemyBlast(w, at, p.aoe || 2, p.dmg); return }
  if (p.gravity) { addZone(w, { type: 'gravity', pos: add(at, [0, 1.2, 0]), r: 5, life: 2.2, tower: p.tower, onEnd: (ww, z) => explode(ww, z.pos, 4, p.dmg, { tower: p.tower, knock: 7 }) }); w.emit('impact', { pos: at, kind: p.kind }); return }
  explode(w, at, p.aoe || 2, p.dmg, { el: p.el, elAmt: p.elAmt, hero: p.hero, tower: p.tower, knock: p.knock, heavy: p.heavy, paint: p.paint })
  if (p.onBurst) p.onBurst(w, p, at, direct)
}

function friendlyFlask(w, p, o, d, end) {
  for (const t of w.towers) {
    const b = towerBox(t, 0.4), k = rayBox(o, d, end, b.min, b.max)
    if (k >= 0) { towerHitByHero(w, t, { hero: p.hero, over: true }); p.dead = true; w.emit('explode', { pos: add(o, d, k), r: 1.5, el: 'over' }); return true }
  }
  return false
}

function enemyShot(w, p, o, d, end) {
  const reflect = (n, by) => {
    const k = 2 * (p.vel[0] * n[0] + p.vel[1] * n[1] + p.vel[2] * n[2])
    p.vel = by === 'hero' ? sub(p.from ?? add(p.pos, d, -10), p.pos).map((v, a, arr) => (v / len(arr)) * len(p.vel) * 1.6) : p.vel.map((v, a) => (v - k * n[a]) * 1.2)
    p.owner = by === 'hero' ? 'hero' : 'tower'; p.dmg *= 4; p.life = 2; p.seen = []; p.g = 0
    w.emit('reflect', { pos: [...p.pos] })
  }
  for (const h of w.heroes) {
    if (h.dead) continue
    const c = [h.pos[0], h.pos[1] + 0.95, h.pos[2]]
    if (h.bubble > 0 && raySphere(o, d, end, c, 1.9) >= 0) { h.stored += p.dmg; p.hero = h; reflect([-d[0], -d[1], -d[2]], 'hero'); return true }
    if (rayBox(o, d, end, [h.pos[0] - 0.4, h.pos[1], h.pos[2] - 0.4], [h.pos[0] + 0.4, h.pos[1] + h.h, h.pos[2] + 0.4]) >= 0) { damageHero(w, h, p.dmg, { pos: p.from }); p.dead = true; if (p.aoe) w.emit('explode', { pos: c, r: p.aoe }); return true }
  }
  for (const t of w.towers) {
    const b = towerBox(t), k = rayBox(o, d, end, b.min, b.max)
    if (k < 0) continue
    if (t.def.wall && w.has('mirrorwall')) { p.pos = add(o, d, k); reflect(Math.abs(Math.cos(t.yaw)) > 0.7 ? [0, 0, -Math.sign(d[2]) || 1] : [-Math.sign(d[0]) || 1, 0, 0], 'tower'); return true }
    damageTower(w, t, p.dmg, p); p.dead = true
    if (p.sap) { t.disabled = Math.max(t.disabled, p.sap); w.emit('sapped', { id: t.id, pos: t.pos }) }
    return true
  }
  if (raySphere(o, d, end, add(w.core.pos, [0, 1.5, 0]), 1.6) >= 0) { damageCore(w, p.dmg, p.pos); p.dead = true; return true }
  return false
}
