import { DEFS } from '../sim/enemies/index.js'
import { Nav } from '../sim/nav.js'
import { World } from '../sim/world.js'
import { inBox } from './builder.js'

// Proves that a level can be finished. Walks the grid with what a player can do (double jump, long gaps, pads, lifts),
// opening doors as keys, levers and fights allow, and reports everything that is out of reach or a dead end.
const PLAYER = { up: 3.3, gap: 9, drop: 80, glide: 9 }
export function playerNav(w) {
  const nav = new Nav(w.coll, w.def.bounds, { ...PLAYER, air: w.level.lavas.map((l) => l.box) }), L = w.level
  for (const n of nav.nodes) for (const d of [...L.doors, ...L.cracks]) if (inBox(d.box, [n.x, n.y + 0.5, n.z], 0.3)) n.door = d.id
  for (const s of L.spinners) for (const n of nav.nodes) for (const q of [0, 1]) { const b = s.solids[q]; if (inBox([...b.min, ...b.max], [n.x, n.y + 0.5, n.z], 0.35)) (n.spin ??= []).push(s.id + q) }
  const near = (p, r, dy) => nav.nodes.filter((n) => Math.hypot(n.x - p[0], n.z - p[2]) < r && Math.abs(n.y - p[1]) < dy)
  for (const p of w.def.pads) { const a = near(p.pos, 1.3, 1), b = nav.find(...p.to, 3, 2); if (b) for (const n of a) nav.link(n, b, p.t * 9, 'pad') }
  // Lifts: anything next to the platform at one stop can get to anything next to it at another.
  for (const m of w.def.movers) {
    const at = m.path.map((o) => { const b = m.boxes[0], y = b[4] + o[1]; return nav.nodes.filter((n) => n.x > b[0] + o[0] - 2.4 && n.x < b[3] + o[0] + 2.4 && n.z > b[2] + o[2] - 2.4 && n.z < b[5] + o[2] + 2.4 && n.y - y < 2 && n.y - y > -1.2) })
    at.forEach((A, i) => at.forEach((B, k) => { if (i !== k) for (const a of A) for (const b of B.filter((_, q) => q % 5 === 0)) { nav.link(a, b, 20, 'lift'); nav.out ??= []; a.out.at(-1).mover = m.id; b.in.at(-1).mover = m.id } }))
  }
  return nav
}
const needsLever = (m) => m.mode === 'lever' || m.locked
const nearNode = (nav, p, set, r = 1.7) => { for (let i = -2; i <= 2; i++) for (let k = -2; k <= 2; k++) { const c = nav.col(Math.floor(p[0] - nav.x0) + i, Math.floor(p[2] - nav.z0) + k); if (c) for (const id of c) { const n = nav.nodes[id]; if (set[id] && Math.hypot(n.x - p[0], n.z - p[2]) <= r && p[1] - n.y > -1.2 && p[1] - n.y < 3.4) return n } } return null }
const inside = (nav, b, set) => nav.nodes.find((n) => set[n.id] && inBox(b, [n.x, n.y + 0.6, n.z])) ?? null

export function explore(w, nav, { without = null } = {}) {
  const def = w.def, L = w.level, open = new Set(def.doors.filter((d) => d.startOpen).map((d) => d.id)), keys = new Set(), done = new Set(), got = new Set(), secrets = new Set(), levers = new Set(), steps = [], traps = []
  // Moving parts (drums, lifts on levers) count as usable once their lever can be reached.
  const shut = (n) => (n.y < def.killY || n.spin?.length > 1 || (n.door !== null && !open.has(n.door))), usable = (l) => !l.mover || !needsLever(def.movers.find((m) => m.id === l.mover)) || open.has(l.mover)
  const reach = () => { const R = new Uint8Array(nav.nodes.length), q = [nav.find(...def.spawn.pos, 3, 2)].filter(Boolean); for (const n of q) R[n.id] = 1; while (q.length) { const n = q.pop(), go = (id) => { const m = nav.nodes[id]; if (!R[id] && !shut(m)) { R[id] = 1; q.push(m) } }; for (let j = 0; j < n.edges.length; j += 2) go(n.edges[j]); for (const l of n.out) if (usable(l)) go(l.to) } return R }
  const back = (src, R) => { const B = new Uint8Array(nav.nodes.length), q = [...src]; for (const n of q) B[n.id] = 1; while (q.length) { const n = q.pop(), go = (id) => { if (!B[id] && R[id]) { B[id] = 1; q.push(nav.nodes[id]) } }; for (let j = 0; j < n.edges.length; j += 2) go(n.edges[j]); for (const l of n.in) if (usable(l)) go(l.from) } return B }
  const act = (ids, why) => { for (const id of [ids ?? []].flat()) if (!open.has(id)) { open.add(id); why.push('opens ' + id) } }
  let R, exit = null
  for (let round = 0; round < 60; round++) {
    R = reach(); const why = [], src = []
    const hit = (n, s) => { if (n) { src.push(n); if (s) why.push(s) } return n }
    for (const i of [...def.items, ...def.arenas.filter((a) => done.has(a.id)).flatMap((a) => (a.gives ?? []).map((g) => ({ kind: g[0], pos: g.slice(1) })))]) { const id = i.kind + '@' + i.pos; if (got.has(id)) continue; const n = nearNode(nav, i.pos, R); if (n) { got.add(id); const [k, v] = i.kind.split(':'); if (k === 'key' && v !== without) { keys.add(v); hit(n, 'key ' + v) } } }
    for (const l of def.levers) if (!levers.has(l.id)) { const n = nearNode(nav, l.pos, R, 2.6); if (n) { levers.add(l.id); act(l.opens, why); hit(n, 'lever ' + l.id) } }
    for (const t of def.triggers) if (t.open && !done.has(t) && (!t.key || keys.has(t.key))) { const n = inside(nav, t.box, R); if (n) { done.add(t); act(t.open, why); hit(n) } }
    for (const a of def.arenas) if (!done.has(a.id) && (!a.key || keys.has(a.key))) { const n = inside(nav, a.box, R); if (n) { done.add(a.id); act(a.locks, why); act(a.open, why); hit(n, 'fight ' + a.id) } }
    for (const d of [...L.doors, ...L.cracks]) {
      if (open.has(d.id)) continue
      const b = d.box, c = [(b[0] + b[3]) / 2, 0, (b[2] + b[5]) / 2], beside = nav.nodes.find((n) => R[n.id] && n.door !== d.id && inBox([b[0] - 1.6, b[1] - 1.2, b[2] - 1.6, b[3] + 1.6, b[4], b[5] + 1.6], [n.x, n.y + 0.3, n.z]) && (!d.side || ((d.side[0] ? n.z : n.x) - c[d.side[0]]) * d.side[1] > 0))
      if (!beside || (d.key && !keys.has(d.key)) || d.lever || (d.after && !done.has(d.after))) continue
      open.add(d.id); hit(beside, 'door ' + d.id)
    }
    for (const s of def.secrets) if (!secrets.has(s.id) && inside(nav, s.box, R)) secrets.add(s.id)
    if (!exit && def.exitBox && (!def.exitOpts.after || done.has(def.exitOpts.after))) { const n = inside(nav, def.exitBox, R); if (n) { exit = n; hit(n, 'exit') } }
    if (!src.length) break
    // Wherever you can stand now, something that moves the level on must be within reach.
    const B = back(src, R); for (const n of nav.nodes) if (R[n.id] && !B[n.id]) { traps.push(n); n.trap ??= round }
    if (why.length) steps.push(why.join(', '))
  }
  if (exit) { const B = back([exit], R); for (const n of nav.nodes) if (R[n.id] && !B[n.id]) traps.push(n) }
  return { R, open, keys, done, got, secrets, levers, exit, steps, traps }
}

export function checkLevel(def) {
  const bad = [], w = new World({ level: def, seed: 1 }), c = w.coll, nav = playerNav(w), x = explore(w, nav), at = (p) => p.map((v) => Math.round(v * 10) / 10).join(', ')
  const clear = (p, r, h) => !c.boxBlocked(p[0] - r, p[1] + 0.12, p[2] - r, p[0] + r, p[1] + h, p[2] + r, (s) => !s.noRay), floor = (p, d = 1.2) => c.groundBelow(p[0], p[1] + 0.3, p[2], 0.3, d) > -Infinity
  const stand = (what, p, r = 0.42, h = 1.8, d) => { if (!clear(p, r, h)) bad.push(`${what} is inside a wall (${at(p)})`); else if (!floor(p, d)) bad.push(`${what} has no floor (${at(p)})`) }
  stand('start', def.spawn.pos)
  const foes = [...def.foes.map((f) => [f.type, ...f.pos]), ...def.arenas.flatMap((a) => a.waves.flatMap((v) => v.foes ?? v)), ...def.triggers.flatMap((t) => t.foes ?? [])]
  for (const [type, ...p] of foes) { const d = DEFS[type]; if (!d) { bad.push('unknown monster ' + type); continue } if (d.fly || d.fixed) { if (!clear(p.slice(0, 3), d.r, d.h)) bad.push(`${type} is inside a wall (${at(p.slice(0, 3))})`) } else { stand(type, p.slice(0, 3), d.r, d.h); if (!w.nav.find(p[0], p[1], p[2], 2, 1)) bad.push(`${type} stands where nothing can walk (${at(p.slice(0, 3))})`) } }
  for (const i of def.items) { stand(i.kind, i.pos, 0.3, 1.2, 1.6); if (!x.got.has(i.kind + '@' + i.pos)) bad.push(`${i.kind} cannot be reached (${at(i.pos)})`) }
  for (const k of def.kegs) stand('keg', k.pos, 0.4, 1)
  for (const k of def.checkpoints) { stand('checkpoint', k.pos); if (!inside(nav, k.box, x.R)) bad.push(`checkpoint is never crossed (${at(k.pos)})`) }
  for (const p of def.pads) { stand(p.id, p.pos, 0.5); stand(p.id + ' landing', p.to); if (!flight(w, p)) bad.push(`${p.id} hits something on the way (${at(p.pos)})`) }
  for (const r of def.rings) if (c.pointInSolid?.(...r.pos)) bad.push(`ring inside a wall (${at(r.pos)})`)
  for (const s of def.secrets) if (!x.secrets.has(s.id)) bad.push(`secret "${s.name}" cannot be reached`)
  for (const l of def.levers) if (!x.levers.has(l.id)) bad.push(`lever ${l.id} cannot be reached`)
  for (const a of def.arenas) { if (!x.done.has(a.id)) bad.push(`fight ${a.id} never starts`); for (const id of a.locks) if (!w.level.byId[id]) bad.push(`fight ${a.id} locks unknown door ${id}`) }
  for (const d of [...w.level.doors, ...w.level.cracks]) if (!x.open.has(d.id)) bad.push(`door ${d.id} never opens`)
  if (!x.exit) bad.push('the exit cannot be reached; got as far as: ' + x.steps.join(' > '))
  for (const k of new Set(def.items.concat(def.arenas.flatMap((a) => (a.gives ?? []).map((g) => ({ kind: g[0] })))).filter((i) => i.kind.startsWith('key:')).map((i) => i.kind.slice(4)))) if (explore(w, nav, { without: k }).exit) bad.push(`the exit can be reached without the ${k} key`)
  const seen = new Set(); for (const n of x.traps) { const k = [n.x >> 2, n.y >> 1, n.z >> 2].join(); if (!seen.has(k) && seen.size < 6) { seen.add(k); bad.push(`no way out from (${at([n.x, n.y, n.z])})`) } }
  if (def.secrets.length < 3) bad.push('fewer than three secrets')
  return { bad, steps: x.steps, nodes: nav.nodes.length, reached: x.R.reduce((a, b) => a + b, 0), foes: foes.length }
}
// Follow a pad's arc with the player's own body.
function flight(w, p) { const b = { pos: [p.pos[0], p.pos[1] + 0.05, p.pos[2]], r: 0.4, h: 1.75 }, v = [...p.vel], dt = 1 / 120; for (let i = 0; i < 600; i++) { v[1] -= (v[1] > 0 ? 25 : 32) * dt; const r = w.coll.move(b, v[0] * dt, v[1] * dt, v[2] * dt, { filter: (s) => !(s.door && s.max[1] - s.min[1] < 1) }); if (r.hitX || r.hitZ || r.ceiling) return false; if (r.landed) return Math.hypot(b.pos[0] - p.to[0], b.pos[2] - p.to[2]) < 2.2 && Math.abs(b.pos[1] - p.to[1]) < 1 } return false }
