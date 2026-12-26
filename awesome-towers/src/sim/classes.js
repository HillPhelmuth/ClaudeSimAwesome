import { center, damage, explode, launch, weakPos } from './combat.js'
import { applyElement, freeze } from './elements.js'
import { aim } from './hero.js'
import { towerHitByHero } from './towers.js'
import { add, dist, dot, len, norm, sub } from './vec.js'
import { addZone } from './zones.js'

// Shoot from the hand towards whatever the crosshair is on.
function fire(w, h, speed, p) {
  const a = aim(w, h), from = h.hand()
  let d = sub(a.pos, from)
  if (len(d) < 1.2 || dot(norm(d), a.d) < 0.2) d = a.d
  d = norm(d)
  const perch = h.perch ? w.towers.find((t) => t.id === h.perch) : null
  if (h.perch) { p.dmg *= 1.35; p.life = 6; if (perch?.type === 'stormspire') { p.el = 'shock'; p.zap = true } }
  h.attackT = 0.35
  return w.shoot({ pos: from, from, vel: d.map((v) => v * speed), owner: 'hero', hero: h, ...p, onHit: p.zap ? (ww, q, e, at) => { p.onHit?.(ww, q, e, at); chain(ww, h, e, 2, 12, 7) } : p.onHit })
}
// A lob that lands on the crosshair.
function lob(w, h, p, g = 20) {
  const a = aim(w, h, 34), from = h.hand(), d = sub(a.pos, from), L = Math.hypot(d[0], d[2]), t = Math.max(0.25, L / 24)
  h.attackT = 0.35
  return w.shoot({ pos: from, from, vel: [d[0] / t, d[1] / t + g * t / 2, d[2] / t], g, owner: 'hero', hero: h, r: 0.2, ...p })
}

export function chain(w, h, first, n, dmg, r, src = { hero: h }) {
  const seen = [first.id]
  let cur = first
  for (let i = 0; i < n; i++) {
    const c = center(cur), o = w.enemiesNear(c, r).filter((e) => !seen.includes(e.id)).sort((a, b) => dist(center(a), c) - dist(center(b), c))[0]
    if (!o) break
    seen.push(o.id)
    w.emit('arc', { a: c, b: center(o) })
    damage(w, o, dmg, { ...src, el: 'shock', aoe: true })
    cur = o
  }
  return seen.length
}

const mark = (w, p, e) => { for (const o of w.enemies) o.focus = 0; e.focus = 5; w.stats.syn.mark = (w.stats.syn.mark ?? 0) + 1 }

function melee(w, h, r, dmg, heavy) {
  const f = [-Math.sin(h.yaw), 0, -Math.cos(h.yaw)], at = add(add(h.pos, [0, 1, 0]), f, r * 0.55)
  let n = 0
  // Breakable boss parts within the swing are hit directly.
  const part = (e) => e.weak.filter((k) => k.hp > 0 && !k.dead && k.open !== false).map((k) => [dist(weakPos(e, k), at) - k.r, k]).filter((x) => x[0] < r * 0.8).sort((a, b) => a[0] - b[0])[0]?.[1] ?? null
  for (const e of w.enemies.filter((x) => x.def.boss && !x.dead)) { const k = part(e); if (k) { n++; damage(w, e, dmg, { hero: h, heavy, weak: k, pos: weakPos(e, k) }) } }
  for (const e of w.enemiesNear(at, r)) {
    if (e.def.boss && part(e)) continue
    const d = sub(center(e), h.pos); d[1] = 0
    if (dot(norm(d), f) < -0.1 && len(d) > 1) continue
    n++
    launch(w, e, [f[0] * (heavy ? 11 : 3.4), heavy ? 6.5 : 1.2, f[2] * (heavy ? 11 : 3.4)], { hero: h })
    damage(w, e, dmg, { hero: h, heavy, aoe: true })
  }
  for (const t of w.towers) if (dist(add(t.pos, t.n, 0.9), at) < r + 0.3) towerHitByHero(w, t, { hero: h, heavy: true, k: heavy ? 0.6 : 0.2 })
  w.emit('swing', { pos: at, heavy, hits: n, hero: h.i })
}

const PRIMARY = {
  ranger(w, h, cmd, dt) {
    h.scoped = cmd.altH
    const full = h.scoped ? 0.95 : 0.6
    if (cmd.fireH && h.cdA <= 0) { h.charge = Math.min(1, h.charge + dt / full); return }
    if (h.charge > 0.05) {
      const c = h.charge, max = c >= 0.98
      h.charge = 0; h.cdA = 0.18; h.play('shoot')
      const wind = max && h.has('windwake')
      fire(w, h, 38 + 45 * c + (h.scoped ? 40 : 0), { kind: 'arrow', dmg: (14 + 44 * c) * (h.scoped ? 1.7 : 1), g: h.scoped ? 1 : 5, pierce: max ? 2 : 0, r: 0.1, high: h.scoped ? 1.6 : 1.3, max, onHit: mark, onLand: wind ? (ww, p, at) => ww.addZone({ type: 'updraft', pos: at, r: 2, h: 9, life: 3.5, hero: h }) : null })
      w.emit('bow', { pos: h.pos, c })
    }
  },
  warden(w, h, cmd, dt) {
    if (h.swingT > 0) { h.swingT -= dt; if (h.swingT <= 0) melee(w, h, h.combo === 0 ? 3.2 : 2.7, h.combo === 0 ? 62 : 32, h.combo === 0) }
    if (h.hammerOut) return
    if (cmd.fireH && h.cdA <= 0) {
      if (h.comboT <= 0) h.combo = 0
      h.combo = (h.combo + 1) % 3; h.comboT = 1
      h.cdA = h.combo === 0 ? 0.62 : 0.38; h.swingT = h.combo === 0 ? 0.24 : 0.13; h.attackT = 0.4
      h.play(['heavy', 'swingR', 'swingL'][h.combo])
    }
    if (cmd.altP && h.cdB <= 0) { h.hammerOut = true; h.cdB = 1.2; h.play('throw'); fire(w, h, 34, { kind: 'hammer', dmg: 40, heavy: true, ret: true, pierce: 99, r: 0.45, life: 6, onHit: (ww, p, e) => launch(ww, e, [p.vel[0] * 0.18, 4, p.vel[2] * 0.18], { hero: h }) }); w.emit('throw', { pos: h.pos }) }
  },
  alchemist(w, h, cmd) {
    if (cmd.fireH && h.cdA <= 0) { h.cdA = 0.24; h.play('cast'); fire(w, h, 40, { kind: 'ember', dmg: 15, el: 'fire', r: 0.16, life: 1.6, onHit: mark }); w.emit('ember', { pos: h.pos }) }
    if (cmd.altP && h.cdB <= 0) { h.cdB = 2.2; h.play('throw'); const mine = h.has('volatile'); lob(w, h, { kind: 'oilflask', dmg: 8, aoe: 3, el: 'oil', paint: true, onBurst: mine ? (ww, p, at) => ww.mines.push({ pos: at, hero: h, life: 14 }) : null }); w.emit('throw', { pos: h.pos }) }
  },
  storm(w, h, cmd) {
    if (cmd.fireH && h.cdA <= 0) { h.cdA = 0.19; h.play('cast'); fire(w, h, 46, { kind: 'shard', dmg: 12, el: 'cold', elAmt: 0.16, r: 0.14, life: 1.5, onHit: mark }); w.emit('shard', { pos: h.pos }) }
    if (cmd.altH && h.cdB <= 0) {
      h.cdB = 1.1; h.attackT = 0.35; h.play('cast')
      const a = aim(w, h, 26), from = h.hand()
      let to = a.pos
      // A coil near the line soaks up the bolt and stores it.
      const coil = w.towers.find((t) => t.def.coil && t.building <= 0 && (() => { const c = add(t.pos, t.n, 1.4), k = Math.max(0, Math.min(a.t, dot(sub(c, a.o), a.d))); return dist(add(a.o, a.d, k), c) < 1.3 })())
      if (coil) { to = add(coil.pos, coil.n, 1.8); towerHitByHero(w, coil, { hero: h, el: 'shock' }) } else if (a.enemy) { damage(w, a.enemy, 38, { hero: h, el: 'shock', weak: a.weak, dir: a.d, pos: a.pos }); chain(w, h, a.enemy, 4, 26, 7) } else w.surfaces.paint(a.pos, 1.2, 'shock', 0, false)
      w.emit('bolt', { a: from, b: to })
    }
  },
}
export function primary(w, h, cmd, dt) { PRIMARY[h.cls](w, h, cmd, dt) }

const Q = {
  ranger: (w, h) => fire(w, h, 60, { kind: 'pin', dmg: 30, aoe: 3, r: 0.2, onBurst: (ww, p, at) => {
    for (const e of ww.enemiesNear(at, 3.2)) { e.st.root = Math.max(e.st.root, e.def.boss ? 1 : 3); e.st.mark = 4 }
    if (h.has('decoy')) addZone(ww, { type: 'lure', pos: at, r: 11, life: 6, hp: 300 })
  } }),
  warden: (w, h) => { h.bubble = 3.5; h.stored = 0; w.emit('bubble', { pos: h.pos }) },
  alchemist: (w, h) => lob(w, h, { kind: 'fireburst', dmg: 55, aoe: 4.2, el: 'fire', knock: 5, paint: true }, 14),
  storm: (w, h) => {
    if (h.has('shatterstep')) { const a = aim(w, h, 18), to = add(a.pos, a.n ?? [0, 0, 0], 0.6); if (!w.coll.boxBlocked(to[0] - h.r, to[1] + 0.05, to[2] - h.r, to[0] + h.r, to[1] + h.h, to[2] + h.r)) { w.emit('blink', { a: [...h.pos], b: to }); h.pos = to; h.vel = [0, 2, 0]; h.grounded = false; h.perch = null } }
    w.emit('nova', { pos: [...h.pos], r: 6.5 })
    w.surfaces.paint(h.pos, 6, 'cold', 0, false)
    for (const e of w.enemiesNear(add(h.pos, [0, 1, 0]), 6.5)) { if (e.st.wet > 0) applyElement(w, e, 'cold', 1, { hero: h }); else if (e.st.chill > 0.05) freeze(w, e, 3); else applyElement(w, e, 'cold', 0.7, { hero: h }); damage(w, e, 20, { hero: h, aoe: true }) }
  },
}
const R = {
  ranger: (w, h) => { const a = aim(w, h, 24), n = w.coll.groundBelow(a.pos[0], a.pos[1] + 0.5, a.pos[2], 0.2, 30); addZone(w, { type: 'updraft', pos: n > -Infinity ? [a.pos[0], n, a.pos[2]] : a.pos, r: 2.6, h: 11, life: 6, hero: h }) },
  warden: (w, h) => {
    const f = [-Math.sin(h.yaw), 0, -Math.cos(h.yaw)]
    let n = 0
    for (const e of w.enemiesNear(h.pos, 15)) {
      const d = sub(e.pos, h.pos), L = len(d)
      if (dot(norm([d[0], 0, d[2]]), f) < 0.75 || n >= 8 || L < 2) continue
      n++; w.emit('chain', { a: h.hand(), b: center(e) })
      launch(w, e, [-d[0] * 1.7 * e.def.mass ** 0.5, 5 * e.def.mass ** 0.5 + Math.max(0, -d[1]) * 1.5, -d[2] * 1.7 * e.def.mass ** 0.5], { hero: h })
      e.st.stun = Math.max(e.st.stun, 0.8); damage(w, e, 15, { hero: h, aoe: true })
    }
  },
  alchemist: (w, h) => lob(w, h, { kind: 'overflask', dmg: 5, aoe: 1.5, over: true, el: null }, 16),
  storm: (w, h) => { const a = aim(w, h, 28), g = w.coll.groundBelow(a.pos[0], a.pos[1] + 0.5, a.pos[2], 0.2, 30); addZone(w, { type: 'rain', pos: [a.pos[0], g > -Infinity ? g : a.pos[1], a.pos[2]], r: 5.5, h: 14, life: 8, hero: h, thunder: h.has('thunderhead') }) },
}
export function abilities(w, h, cmd) {
  if (cmd.qP && h.cdQ <= 0) { h.cdQ = h.def.cdQ; h.play('cast'); h.attackT = 0.4; Q[h.cls](w, h); w.emit('ability', { k: 'q', cls: h.cls, pos: h.pos }) }
  if (cmd.rP && h.cdR <= 0) { h.cdR = h.def.cdR; h.play('cast'); h.attackT = 0.4; R[h.cls](w, h); w.emit('ability', { k: 'r', cls: h.cls, pos: h.pos }) }
}

// Volatile Mixture: oil flasks leave a charge that goes off when fire or lightning reaches it.
export function tickMines(w, dt) {
  for (const m of w.mines) {
    m.life -= dt
    const lit = w.surfaces.at(m.pos)?.t === 'fire' || w.enemiesNear(m.pos, 2.5).some((e) => e.st.burn > 0)
    if (lit) { m.life = 0; explode(w, m.pos, 5, 110, { hero: m.hero, el: 'fire', knock: 11, heavy: true, paint: true }) }
  }
  w.mines = w.mines.filter((m) => m.life > 0)
}
