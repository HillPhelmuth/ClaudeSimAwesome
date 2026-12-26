import { CLASSES } from '../content/classes.js'
import { SHARED, TOWERS, recipeFor } from '../content/towers.js'
import { boxFor, makeTower, removeTower, saveTower, towerBox } from './towers.js'
import { add, dist, distXZ } from './vec.js'

export const FUSE = 3.6
export const surfaceOf = (n) => n[1] > 0.7 ? 'floor' : n[1] < -0.7 ? 'ceil' : 'wall'
const hits = (a, b, k = 0.05) => a.min[0] < b.max[0] - k && a.max[0] > b.min[0] + k && a.min[1] < b.max[1] - k && a.max[1] > b.min[1] + k && a.min[2] < b.max[2] - k && a.max[2] > b.min[2] + k

export const usedDU = (w) => w.towers.reduce((s, t) => s + (t.carried != null ? 0 : t.def.du), 0)
export const canBuildType = (w, h, type) => SHARED.includes(type) || CLASSES[h.cls].towers.includes(type)

// Would this tower fuse with a neighbour? Nearest compatible one wins.
export function fuseWith(w, type, pos, ignore) {
  if (TOWERS[type].hybrid) return null
  let best = null
  for (const t of w.towers) {
    if (t.id === ignore || t.def.hybrid || t.building > 0 || t.carried != null) continue
    const r = recipeFor(type, t.type), d = dist(pos, t.pos)
    if (r && d <= FUSE && (!best || d < best.d)) best = { r, t, d }
  }
  return best
}

// Full placement check. Returns { ok, why, fuse }.
export function checkPlace(w, h, type, pos, n, yaw, { ignore = null, keep = false, free = false, solid = null } = {}) {
  const def = TOWERS[type], bad = (why) => ({ ok: false, why, fuse: null })
  const moving = ignore != null, old = moving ? w.towers.find((t) => t.id === ignore) : null
  if (!moving && !canBuildType(w, h, type)) return bad('Another class builds this')
  if (Math.max(...n.map(Math.abs)) < 0.99) return bad('Needs a flat surface')
  const s = surfaceOf(n)
  if (!def.surf.includes(s) && !(w.has('spidermount'))) return bad(`Mounts on ${def.surf.map((x) => ({ floor: 'floors', wall: 'walls', ceil: 'ceilings' })[x]).join(' or ')}`)
  if (solid?.noBuild) return bad('This piece moves or breaks')
  if (dist(pos, h.pos) > (w.phase === 'build' ? 40 : 16)) return bad('Too far away')
  if (distXZ(pos, w.core.pos) < 3.4 && Math.abs(pos[1] - w.core.pos[1]) < 5) return bad('Too close to the core')
  for (const p of w.map.spawns) if (distXZ(pos, p.pos) < 6 && Math.abs(pos[1] - p.pos[1]) < 5) return bad('Too close to a gate')
  for (const p of w.map.pads) if (dist(pos, p.pos) < 2) return bad('Blocks a launch pad')
  const fuse = keep ? null : fuseWith(w, type, pos, ignore)
  if (!free && !moving && w.scrap < def.cost) return bad('Not enough scrap')
  const du = usedDU(w) - (old ? old.def.du : 0) + (fuse ? TOWERS[fuse.r.to].du - fuse.t.def.du : def.du)
  if (du > w.duMax) return bad('Defense limit reached')
  const box = boxFor(def, pos, n, yaw)
  const inner = { min: box.min.map((v, a) => v + 0.06 + (n[a] > 0.7 ? 0.05 : 0)), max: box.max.map((v, a) => v - 0.06 - (n[a] < -0.7 ? 0.05 : 0)) }
  if (w.coll.boxBlocked(...inner.min, ...inner.max, (x) => !x.tower)) return bad('No room here')
  if (!supported(w, box, pos, n)) return bad('Needs solid backing')
  if (!solid?.dynamic) for (const m of w.map.movers) for (const b of m.sweep) if (hits(box, b)) return bad('A moving piece passes here')
  for (const t of w.towers) if (t.id !== ignore && t !== fuse?.t && t.carried == null && hits(box, towerBox(t))) return bad('Another tower is in the way')
  if (w.phase === 'combat') for (const e of w.enemies) if (def.solid && !e.def.fly && !e.climb && e.pos[0] > box.min[0] - e.r && e.pos[0] < box.max[0] + e.r && e.pos[2] > box.min[2] - e.r && e.pos[2] < box.max[2] + e.r && Math.abs(e.pos[1] - pos[1]) < 1.5) return bad('Enemy in the way')
  return { ok: true, why: '', fuse }
}

// The surface must continue behind the footprint corners.
function supported(w, box, pos, n) {
  const a = n.findIndex((v) => Math.abs(v) > 0.7), u = (a + 1) % 3, v = (a + 2) % 3
  for (const i of [0.12, 0.88]) for (const j of [0.12, 0.88]) {
    const p = [0, 0, 0]
    p[u] = box.min[u] + (box.max[u] - box.min[u]) * i; p[v] = box.min[v] + (box.max[v] - box.min[v]) * j; p[a] = pos[a] + n[a] * 0.3
    const h = w.coll.raycast(p, n.map((x) => -x), 0.5, (x) => !x.tower)
    if (!h || Math.abs(h.t - 0.3) > 0.12) return false
  }
  return true
}

const snap = (w) => ({ scrap: w.scrap, towers: w.towers.map(saveTower) })
function restore(w, s) { for (const t of [...w.towers]) removeTower(w, t); w.scrap = s.scrap; for (const t of s.towers) { const o = makeTower(w, t); if (o.mount) o.off = [0, 0, 0] } }
const push = (w) => { if (w.phase === 'build') { w.undo.push(snap(w)); w.redo.length = 0 } }

function put(w, h, s, fuse) {
  let made
  if (fuse) {
    const base = fuse.r.base === s.type ? s : fuse.t
    const keepHp = (s.hp ?? TOWERS[s.type].hp) / TOWERS[s.type].hp
    removeTower(w, fuse.t)
    made = makeTower(w, { type: fuse.r.to, pos: base.pos, n: base.n, yaw: base.yaw, mount: base.mount, parts: [fuse.r.a, fuse.r.b], spent: s.spent + fuse.t.spent, building: s.building, hp: TOWERS[fuse.r.to].hp * Math.min(keepHp, fuse.t.hp / fuse.t.maxHp) })
    w.stats.merges++
    w.emit('fuse', { id: made.id, type: made.type, pos: add(made.pos, made.n, 1), from: [[...s.pos], [...fuse.t.pos]] })
  } else { made = makeTower(w, s); w.emit('place', { id: made.id, type: made.type, pos: add(made.pos, made.n, 0.5) }) }
  return made
}

export const COMMANDS = {
  place(w, h, c) {
    const chk = checkPlace(w, h, c.tower, c.pos, c.n, c.yaw ?? 0, { keep: c.keep, solid: c.solid })
    if (!chk.ok) { w.emit('deny', { why: chk.why, pos: h.pos }); return false }
    push(w)
    w.scrap -= TOWERS[c.tower].cost
    put(w, h, { type: c.tower, pos: c.pos, n: c.n, yaw: c.yaw ?? 0, spent: TOWERS[c.tower].cost, mount: c.solid?.dynamic ? c.solid.mover : null, building: w.phase === 'combat' ? 3 : 0 }, chk.fuse)
    w.stats.built++
    return true
  },
  move(w, h, c) {
    const t = w.towers.find((x) => x.id === c.id)
    if (!t || (w.phase === 'combat' && t.carried == null)) { w.emit('deny', { why: 'Towers move between waves', pos: h.pos }); return false }
    const chk = checkPlace(w, h, t.type, c.pos, c.n, c.yaw ?? t.yaw, { ignore: t.id, keep: c.keep, solid: c.solid })
    if (!chk.ok) { w.emit('deny', { why: chk.why, pos: h.pos }); return false }
    push(w)
    const s = { ...saveTower(t), pos: c.pos, n: c.n, yaw: c.yaw ?? t.yaw, carried: null, mount: c.solid?.dynamic ? c.solid.mover : null }
    removeTower(w, t)
    put(w, h, s, chk.fuse)
    return true
  },
  sell(w, h, c) {
    const t = w.towers.find((x) => x.id === c.id)
    if (!t || dist(t.pos, h.pos) > 40) return false
    push(w)
    const back = Math.round(t.spent * (w.phase === 'build' ? 1 : 0.5 * t.hp / t.maxHp))
    w.scrap += back
    removeTower(w, t)
    w.emit('sell', { pos: add(t.pos, t.n, 0.8), back })
    return true
  },
  pack(w, h, c) {
    const t = w.towers.find((x) => x.id === c.id)
    if (!t || !h.has('nomad') || t.def.wall || t.def.perch || t.def.thorn || t.def.surf.length === 1 && t.def.surf[0] === 'ceil' || w.towers.some((x) => x.carried === h.i)) { w.emit('deny', { why: 'Cannot carry that', pos: h.pos }); return false }
    push(w)
    const s = { ...saveTower(t), n: [0, 1, 0], carried: h.i, mount: null }
    removeTower(w, t); makeTower(w, s)
    w.emit('place', { id: t.id, type: t.type, pos: h.pos })
    return true
  },
  undo(w, h) { if (w.phase !== 'build' || !w.undo.length) { w.emit('deny', { pos: h.pos }); return false } w.redo.push(snap(w)); restore(w, w.undo.pop()); w.emit('undo', {}); return true },
  redo(w, h) { if (w.phase !== 'build' || !w.redo.length) { w.emit('deny', { pos: h.pos }); return false } w.undo.push(snap(w)); restore(w, w.redo.pop()); w.emit('undo', {}); return true },
  ready(w) { if (w.phase !== 'build' || w.map.shifting) return false; w.startWave(); return true },
  swap(w, h, c) {
    if (!CLASSES[c.cls] || h.cls === c.cls || h.dead) return false
    if (w.phase === 'combat' && (dist(h.pos, w.core.pos) > 7 || h.swapCd > 0)) { w.emit('deny', { why: h.swapCd > 0 ? `Swap ready in ${Math.ceil(h.swapCd)}s` : 'Swap at the core during a wave', pos: h.pos }); return false }
    h.setClass(c.cls); h.swapCd = w.phase === 'combat' ? 20 : 0
    w.emit('swap', { hero: h.i, cls: c.cls, pos: h.pos })
    return true
  },
  equip(w, h, c) { if (w.phase === 'combat') return false; h.items = c.items.slice(0, 4); w.navCostDirty = true; return true },
  loot(w, h, c) { return w.pickLoot(c.i) },
  trigger(w, h, c) { return w.triggerHazard(c.id) },
}
