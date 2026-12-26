import { ENEMIES } from '../content/enemies.js'
import { World } from '../sim/world.js'
import { add, dist, dot, mul, norm, sub } from '../sim/vec.js'

// Static checks on a map. Returns a list of problems (empty = fine).
export function validateMap(def) {
  const bad = [], w = new World({ map: def, seed: 1 }), c = w.coll
  const clear = (p, r = 0.4, h = 1.75) => !c.boxBlocked(p[0] - r, p[1] + 0.1, p[2] - r, p[0] + r, p[1] + h, p[2] + r)
  const floor = (p) => { const g = c.groundBelow(p[0], p[1] + 0.3, p[2], 0.3, 1.2); return g > -Infinity }
  for (const [n, p] of [['hero spawn', def.heroSpawn], ['core', def.core], ...def.spawns.map((s) => ['spawn ' + s.id, s.pos])]) { if (!clear(p)) bad.push(n + ' is inside a wall'); if (!floor(p)) bad.push(n + ' has no floor') }
  for (const p of def.pads) { if (!clear(p.pos)) bad.push(p.id + ' is buried'); if (!floor(p.pos)) bad.push(p.id + ' floats'); if (!clear(add(p.to, [0, 0.1, 0]))) bad.push(p.id + ' lands in a wall'); if (!floor(p.to)) bad.push(p.id + ' lands on nothing: ' + p.to) }
  for (const a of def.anchors) if (c.pointInSolid(...a)) bad.push('anchor inside a wall: ' + a)
  // Climb routes must hug a surface all the way (corners get a little slack).
  const hug = (name, pts) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], L = dist(a.p, b.p), n = Math.max(2, Math.ceil(L))
      let miss = 0
      for (let k = 0; k <= n; k++) { const p = add(a.p, sub(b.p, a.p), k / n), o = add(p, a.n, 0.3), h = c.raycast(o, mul(a.n, -1), 1.3); if (!h) miss++; if (k > 0 && k < n && !(L < 1.3 && dot(a.n, b.n) < 0.5) && c.pointInSolid(...add(p, a.n, 0.12))) bad.push(`${name} seg ${i} passes through a wall at ${p.map((v) => v.toFixed(1))}`) }
      if (miss > (L < 1.5 ? 2 : 1)) bad.push(`${name} seg ${i} leaves the surface (${miss}/${n + 1})`)
    }
  }
  for (const r of def.climb) hug('climb ' + r.spawn, r.pts)
  if (def.bossPath) hug('boss path', def.bossPath)
  const ids = new Set([...def.spawns.map((s) => s.id), ...def.climb.map((s) => s.spawn), ...def.air.map((s) => s.spawn)])
  def.waves.forEach((wv, i) => {
    for (const [type, , sp] of wv) { if (!ENEMIES[type]) bad.push(`wave ${i + 1}: unknown enemy ${type}`); if (!ids.has(sp)) bad.push(`wave ${i + 1}: unknown spawn ${sp}`) }
    if (!def.layouts[def.plan[i]]) bad.push(`wave ${i + 1}: no layout`)
    w.map.apply(w.map.layoutFor(i), true)
    for (const r of w.routes(i)) if (!r.ok) bad.push(`wave ${i + 1} (${def.plan[i]}): no route from ${r.id}`)
  })
  for (const k in def.layouts) for (const m in def.layouts[k].movers) if (!def.movers.find((x) => x.id === m)?.states[def.layouts[k].movers[m]]) bad.push(`layout ${k}: bad mover state ${m}`)
  for (const k in def.endless) { w.map.apply(def.layouts[k], true); for (const id of def.endless[k]) { const s = def.spawns.find((x) => x.id === id), n = s && w.nav.find(...s.pos, 2, 2); if (!n || !(w.distCore[n.id] < Infinity)) bad.push(`endless ${k}: no route from ${id}`) } }
  // Routes must survive a collapsed bridge, and every hazard must be reachable by a shot from open air.
  for (const z of w.map.hazards) {
    if (z.solids) for (const k in def.layouts) { w.map.apply(def.layouts[k], true); for (const s of z.solids) s.active = false; w.map.renav(z); for (const id of def.endless[k]) { const s = def.spawns.find((x) => x.id === id), n = w.nav.find(...s.pos, 2, 2); if (!(w.distCore[n.id] < Infinity)) bad.push(`${z.id} collapsed in ${k}: no route from ${id}`) } for (const s of z.solids) s.active = true; w.map.renav(z) }
    if (c.pointInSolid(...z.at)) { const free = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].some((d) => !c.pointInSolid(...add(z.at, norm(d), z.shoot ?? 0.5))); if (!free) bad.push(z.id + ' is buried') }
  }
  return bad
}
