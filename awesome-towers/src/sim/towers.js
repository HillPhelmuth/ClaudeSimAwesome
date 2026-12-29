import { TOWERS } from '../content/towers.js'
import { chain } from './classes.js'
import { center, damage, explode, launch } from './combat.js'
import { applyElement, freeze } from './elements.js'
import { makeSolid } from './collision.js'
import { aim } from './hero.js'
import { add, clamp, dist, distXZ, dot, len, mul, norm, sub } from './vec.js'

export const muzzle = (t) => add(t.pos, t.n, t.def.mz)
export const towerTop = (t) => t.n[1] > 0 ? add(t.pos, t.n, t.def.size[2] + 0.05) : add(t.pos, t.n, t.def.size[2] + 1.9)
export const lensOf = (t) => t.def.lens ? { pos: add(t.pos, t.n, 1.7), r: 1.15, n: t.def.lens.n, el: t.def.lens.el ?? null } : null

// World box of a tower. Wide pieces turn with their yaw; wall and ceiling mounts extend along the surface normal.
export function boxFor(def, pos, n, yaw, pad = 0) {
  const [w, d, h] = def.size, turned = Math.abs(Math.sin(yaw)) > 0.7
  const min = [0, 0, 0], max = [0, 0, 0]
  for (let a = 0; a < 3; a++) {
    if (Math.abs(n[a]) > 0.7) { const p = pos[a], q = pos[a] + n[a] * h; min[a] = Math.min(p, q) - pad; max[a] = Math.max(p, q) + pad } else { const half = (a === 1 ? w : (a === 0) !== turned ? w : d) / 2; min[a] = pos[a] - half - pad; max[a] = pos[a] + half + pad }
  }
  return { min, max }
}
export const towerBox = (t, pad = 0) => boxFor(t.def, t.pos, t.n, t.yaw, pad)

export function makeTower(w, s) {
  const def = TOWERS[s.type]
  const t = { id: s.id ?? w.nextId(), type: s.type, def, pos: [...s.pos], n: [...s.n], yaw: s.yaw ?? 0, hp: s.hp ?? def.hp, maxHp: def.hp, parts: s.parts ?? null, spent: s.spent ?? def.cost, mount: s.mount ?? null, building: s.building ?? 0,
    cd: 0.3, disabled: 0, over: 0, lit: 0, charge: s.charge ?? 0, flame: 0, emp: 0, beat: 0, aim: null, kick: 0, dealt: 0, sub: [{ cd: 0.5, beat: 0 }, { cd: 0.9, beat: 0 }], carried: s.carried ?? null, solid: null }
  if (def.solid && t.n[1] > 0.7 && t.carried == null) { const b = towerBox(t); t.solid = makeSolid(b.min, b.max, { dynamic: true, tower: t }); w.coll.add(t.solid) }
  w.towers.push(t)
  w.navCostDirty = true
  return t
}
export function removeTower(w, t) {
  if (t.solid) w.coll.remove(t.solid)
  w.towers = w.towers.filter((x) => x !== t)
  for (const h of w.heroes) if (h.perch === t.id) h.perch = null
  w.navCostDirty = true
}
export const saveTower = (t) => ({ id: t.id, type: t.type, pos: [...t.pos], n: [...t.n], yaw: t.yaw, hp: t.hp, parts: t.parts, spent: t.spent, mount: t.mount, charge: t.charge, carried: t.carried })

export function damageTower(w, t, amt) {
  if (t.hp <= 0 || t.carried != null) return
  t.hp -= amt * w.diff.dmg
  t.hitT = 0.2
  if (t.type === 'repulsor' && t.disabled <= 0) { t.charge = Math.min(1, t.charge + amt / 90); if (t.charge >= 1) repulse(w, t, null) }
  w.emit('towerHit', { id: t.id, pos: add(t.pos, t.n, 0.8) })
  if (t.hp > 0) return
  removeTower(w, t)
  w.stats.lost++
  w.emit('towerDown', { id: t.id, type: t.type, pos: add(t.pos, t.n, 0.8) })
  if (w.has('martyr')) { explode(w, add(t.pos, t.n, 0.8), 6, 160, { tower: t, knock: 12, heavy: true }); for (let i = 0; i < 6; i++) w.dropScrap(add(t.pos, t.n, 1), t.spent / 6) }
}

function repulse(w, t, h) {
  const k = 0.4 + t.charge
  const f = h ? [-Math.sin(h.yaw), 0, -Math.cos(h.yaw)] : null, at = add(t.pos, [0, 0.8, 0])
  w.emit('repulse', { pos: at, dir: f, k })
  for (const e of w.enemiesNear(at, h ? TOWERS.repulsor.front : TOWERS.repulsor.range)) {
    const d = norm(sub(center(e), at))
    if (f && dot(d, f) < 0.2) continue
    launch(w, e, [d[0] * 13 * k, 6 * k + 2, d[2] * 13 * k], { hero: h })
    damage(w, e, TOWERS.repulsor.dmg * k / 1.4, { hero: h, tower: t, heavy: true, aoe: true })
  }
  t.charge = 0; t.kick = 1
}

export function detonate(w, t, h, seen = new Set()) {
  if (seen.has(t.id) || t.boom > 0) return
  seen.add(t.id)
  const c = t.charge, r = 3.8 + 3 * c, [lo, hi] = TOWERS.totem.boom
  t.charge = 0; t.kick = 1; t.boom = 0.35
  w.stats.syn.totem = (w.stats.syn.totem ?? 0) + 1
  w.emit('totem', { pos: add(t.pos, t.n, 1), r, c })
  for (const e of w.enemiesNear(add(t.pos, t.n, 0.8), r)) { const d = norm(sub(center(e), t.pos)); launch(w, e, [d[0] * (6 + 8 * c), 6 + 4 * c, d[2] * (6 + 8 * c)], { hero: h }); damage(w, e, lo + (hi - lo) * c, { hero: h, tower: t, heavy: true, aoe: true }) }
  if (w.has('echototem')) for (const o of w.towers) if (o.type === 'totem' && !seen.has(o.id) && dist(o.pos, t.pos) < 16) w.after(0.22, () => { o.charge = Math.max(o.charge, 0.6); detonate(w, o, h, seen) })
}

const shell = (w, t, to, p = {}) => {
  const from = muzzle(t), d = sub(to, from), L = Math.hypot(d[0], d[2]), g = 22, T = clamp(L / 16, 0.45, 1.5)
  t.aim = norm(d); t.kick = 1
  w.shoot({ pos: from, vel: [d[0] / T, d[1] / T + g * T / 2, d[2] / T], g, owner: 'tower', tower: t, r: 0.25, life: 5, kind: 'ball', dmg: TOWERS.cannon.dmg, aoe: TOWERS.cannon.blast, knock: 5, gravity: w.has('gravitycannon') && t.type !== 'tarmortar', ...p })
  w.emit('cannon', { pos: from, id: t.id })
}

// A hero struck, shot or doused a tower. This is where most hero-tower synergies live.
export function towerHitByHero(w, t, { hero, el, heavy, over, k = 0.4 }) {
  if (t.building > 0) { if (heavy) t.building = Math.max(0, t.building - 1); return }
  const syn = (id) => { w.stats.syn[id] = (w.stats.syn[id] ?? 0) + 1 }
  if (over) { t.over = 8; t.disabled = 0; t.hp = Math.min(t.maxHp, t.hp + t.maxHp * 0.3); syn('overclock'); w.emit('overclock', { id: t.id, pos: add(t.pos, t.n, 1) }); return }
  if (t.disabled > 0) return
  if (heavy) {
    if (t.type === 'totem') detonate(w, t, hero)
    else if (t.type === 'repulsor') { t.charge = Math.max(t.charge, 0.5); repulse(w, t, hero); syn('repulsor') } else if ((t.type === 'cannon' || t.type === 'tarmortar') && !(t.cmdCd > 0)) { t.cmdCd = 1; shell(w, t, aim(w, hero, 45).pos, t.type === 'cannon' ? { dmg: 100, aoe: 3.6 } : { dmg: 70, aoe: 4, el: 'fire', paint: true }); syn('cannon') } else if (t.type === 'quake' && !(t.cmdCd > 0)) {
      t.cmdCd = 2.5; syn('quake')
      const at = aim(w, hero, 45).pos
      for (let i = 0; i < 5; i++) w.after(i * 0.13, () => { const a = i * 2.4; shell(w, t, add(at, [Math.cos(a) * i * 0.7, 0, Math.sin(a) * i * 0.7]), { dmg: 60, aoe: 3.4, knock: 9, heavy: true }) })
    } else if (t.type === 'dragonmaw') { t.breath = 1.6; t.breathDir = [-Math.sin(hero.yaw), 0, -Math.cos(hero.yaw)]; syn('dragonmaw') }
    void k
  }
  if (el === 'fire' && t.type === 'oil') { if (t.flame <= 0) syn('oil'); t.flame = 6; w.emit('streamLit', { pos: muzzle(t), id: t.id }) }
  if (el === 'shock' && t.def.coil) { t.emp = 1; t.cd = Math.min(t.cd, 0.1); syn('tesla'); w.emit('coilCharged', { pos: muzzle(t), id: t.id }) }
}

// Best target: whatever the hero marked, then whoever is closest to the core. Needs line of sight.
export function pickTarget(w, from, range, o = {}) {
  const c = w.enemiesNear(from, range).filter((e) => !(o.ground && (e.def.fly || e.climb) && !e.air) && !(o.air && !e.def.fly) && !(o.min && distXZ(e.pos, from) < o.min) && !(e.def.untargetable))
  c.sort((a, b) => (o.focus ? (b.focus > 0) - (a.focus > 0) : 0) || a.prog - b.prog || a.id - b.id)
  for (const e of c) { const p = center(e), d = sub(p, from), L = len(d); if (o.arc || !w.coll.raycast(from, mul(d, 1 / (L || 1)), L, (s) => !s.tower && s !== o.skip)) return e }
  return null
}
const lead = (e, T) => { const c = center(e); return e.air ? c : [c[0] + e.vel[0] * T, e.pos[1] + 0.2, c[2] + e.vel[2] * T] }

// d is the kind's own entry in content/towers.js, also when a hybrid fires as one of its parts (Twin Soul).
const KIND = {
  prism(w, t, s, d) { if (s.beat) { const e = pickTarget(w, muzzle(t), d.range); s.ray = e?.id ?? 0; if (e) { t.aim = norm(sub(center(e), muzzle(t))); damage(w, e, d.dmg, { tower: t, aoe: true, dot: true }); w.emit('ray', { a: muzzle(t), b: center(e), c: 'prism', id: t.id }) } } },
  totem(w, t, s, d) { t.charge = Math.min(1, t.charge + s.dt / 7); if (s.ready && w.enemiesNear(t.pos, d.range).length) { s.cd(d.every); w.emit('totem', { pos: add(t.pos, t.n, 0.6), r: 3.4, c: -1 }); for (const e of w.enemiesNear(add(t.pos, [0, 0.8, 0]), d.range)) { const v = norm(sub(center(e), t.pos)); launch(w, e, [v[0] * 4, 3, v[2] * 4]); damage(w, e, d.dmg, { tower: t, aoe: true }) } } },
  spire(w, t, s, d) { if (!s.ready) return; const m = muzzle(t), e = pickTarget(w, m, d.range, { air: true }); if (e) { s.cd(d.every); t.aim = norm(sub(center(e), m)); w.shoot({ kind: 'spark', pos: m, vel: mul(t.aim, 34), dmg: d.dmg, owner: 'tower', tower: t, home: e.id, life: 1.4 }) } },
  ballista(w, t, s, d) { if (!s.ready) return; const m = muzzle(t), e = pickTarget(w, m, d.range, { focus: true }); if (!e) return; s.cd(d.every); const T = dist(center(e), m) / 48; t.aim = norm(sub(add(center(e), e.air ? [0, 0, 0] : e.vel, T), m)); t.kick = 1; w.shoot({ kind: 'bolt', pos: m, vel: mul(t.aim, 48), dmg: e.focus > 0 ? d.marked : d.dmg, pierce: d.pierce, owner: 'tower', tower: t, canSplit: true, r: 0.18, life: 1.2 }); w.emit('ballista', { pos: m }) },
  net(w, t, s, d) {
    if (!s.ready || !s.beat) return
    const r = d.range
    const under = w.enemies.filter((e) => !e.dead && !e.def.fly && !e.climb && distXZ(e.pos, t.pos) < r && (t.n[1] < 0 ? e.pos[1] < t.pos[1] && t.pos[1] - e.pos[1] < 15 : Math.abs(e.pos[1] - t.pos[1]) < 2))
    if (!under.length || (under.length < 2 && !under[0].def.big && !(s.wait > 6))) { s.wait = under.length ? (s.wait ?? 0) + 1 : 0; return }
    s.wait = 0; s.cd(d.every)
    w.emit('net', { pos: [...t.pos], to: [t.pos[0], under[0].pos[1], t.pos[2]], r, ice: !!d.freeze })
    w.after(0.3, () => { for (const e of under) { if (e.dead) continue; if (w.has('springnet')) { launch(w, e, [0, 15, 0]); damage(w, e, 25, { tower: t, aoe: true }) } else { e.st.root = e.def.boss ? 0.6 : 3; damage(w, e, d.dmg, { tower: t, aoe: true }); e.st.mark = 3 } if (d.freeze) freeze(w, e, d.freeze) } })
  },
  cannon(w, t, s, d) { if (!s.ready) return; const e = pickTarget(w, muzzle(t), d.range, { ground: true, min: d.min }); if (!e) return; s.cd(d.every); shell(w, t, lead(e, 0.8)) },
  thorn(w, t, s, d) {
    if (!s.beat) return
    const b = towerBox(t, 0.2)
    for (const e of w.enemies) {
      if (e.dead || e.air || e.climb || e.def.fly || e.pos[0] < b.min[0] - e.r || e.pos[0] > b.max[0] + e.r || e.pos[2] < b.min[2] - e.r || e.pos[2] > b.max[2] + e.r || Math.abs(e.pos[1] - t.pos[1]) > 1) continue
      e.st.slow = Math.max(e.st.slow, 0.5)
      damage(w, e, d.dmg, { tower: t, aoe: true, dot: true, el: d.el })
      if (!w.god) t.hp -= 0.8
    }
    if (t.hp <= 0) { t.hp = 0.1; damageTower(w, t, 10) }
  },
  oil(w, t, s, d) {
    if (t.flame > 0) t.flame -= s.dt
    if (!s.beat) return
    const m = muzzle(t), e = pickTarget(w, m, d.range)
    t.stream = 0
    if (!e) return
    spray(w, t, m, norm(sub(center(e), m)), Math.min(d.range, dist(center(e), m) + 1), t.flame > 0 ? 'fire' : 'oil', t.flame > 0 ? d.lit : d.dmg)
  },
  brazier(w, t, s, d) { if (!s.ready) return; const m = muzzle(t), e = pickTarget(w, m, d.range); if (!e) return; s.cd(d.every); const cold = w.has('coldfire'), v = sub(center(e), m), T = clamp(len(v) / 17, 0.2, 0.7); t.aim = norm(v); w.shoot({ kind: cold ? 'coldball' : 'fireball', pos: m, vel: [v[0] / T, v[1] / T + 6 * T, v[2] / T], g: 12, dmg: d.dmg, aoe: d.blast, el: cold ? 'cold' : d.el, elAmt: 0.5, owner: 'tower', tower: t }); w.emit('brazier', { pos: m }) },
  frost(w, t, s, d) { if (!s.beat) return; const m = muzzle(t); w.surfaces.paint(add(t.pos, [0, t.n[1] < 0.5 ? -3 : 0, 0]), 4, 'cold', 0, false); for (const e of w.enemiesNear(m, d.range)) { applyElement(w, e, 'cold', 0.12, { tower: t }); damage(w, e, d.dmg, { tower: t, aoe: true, dot: true }) } },
  tesla(w, t, s, d) {
    if (!s.ready) return
    const boost = t.emp > 0 ? 2 : 1, m = muzzle(t), e = pickTarget(w, m, d.range * (boost > 1 ? 1.4 : 1))
    if (!e) return
    s.cd(d.every); t.emp = 0; t.aim = norm(sub(center(e), m)); t.kick = 1
    w.emit('bolt', { a: m, b: center(e), big: boost > 1 })
    damage(w, e, d.dmg * boost, { tower: t, el: 'shock', aoe: true })
    chain(w, null, e, d.chain * boost, d.arc * boost, 5.5 * boost, { tower: t })
  },
  barricade() {},
  sunlance(w, t, s, D) {
    if (!s.ready) return
    const m = muzzle(t), e = pickTarget(w, m, D.range, { focus: true })
    if (!e) return
    s.cd(D.every); t.aim = norm(sub(center(e), m)); t.kick = 1
    const yaw = Math.atan2(t.aim[0], t.aim[2])
    for (const a of t.over > 0 ? [-0.14, 0, 0.14] : [0]) {
      const h = Math.hypot(t.aim[0], t.aim[2]), d = [Math.sin(yaw + a) * h, t.aim[1], Math.cos(yaw + a) * h]
      const hit = w.coll.raycast(m, d, D.range, (x) => !x.tower), L = hit ? hit.t : D.range
      w.emit('beam', { a: m, b: add(m, d, L) })
      for (const o of w.enemies) { if (o.dead) continue; const c = sub(center(o), m), q = dot(c, d); if (q < 0 || q > L) continue; if (len(sub(c, mul(d, q))) < o.r + 0.6) damage(w, o, D.dmg, { tower: t, aoe: true, el: D.el }) }
    }
  },
  quake(w, t, s, d) { if (!s.ready) return; const e = pickTarget(w, muzzle(t), d.range, { ground: true, min: d.min, arc: true }); if (!e) return; s.cd(d.every); shell(w, t, lead(e, 0.9), { dmg: d.dmg, aoe: d.blast, knock: 9 }) },
  dragonmaw(w, t, s, d) {
    if (t.breath > 0) t.breath -= s.dt
    if (!s.beat) return
    const m = muzzle(t)
    t.stream = 0
    if (t.breath > 0) { spray(w, t, m, t.breathDir, 16, 'fire', 20); return }
    const e = pickTarget(w, m, d.range)
    if (e) spray(w, t, m, norm(sub(center(e), m)), d.range, d.el, d.dmg)
  },
  hailstorm(w, t, s, d) {
    if (!s.ready) return
    const m = muzzle(t), e = pickTarget(w, m, d.range, { arc: true })
    if (!e) return
    const at = [...e.pos]
    s.cd(t.emp > 0 ? 1.5 : d.every); t.emp = 0; t.kick = 1
    w.emit('hail', { pos: at, r: d.blast })
    w.surfaces.paint(at, 3.5, 'water', 6)
    for (const o of w.enemiesNear(at, d.blast)) applyElement(w, o, 'water', 1, { tower: t })
    w.after(0.6, () => { w.surfaces.paint(at, 3.5, 'cold'); for (const o of w.enemiesNear(at, d.blast)) { damage(w, o, d.dmg, { tower: t, aoe: true }); applyElement(w, o, 'cold', 1, { tower: t }) } })
    w.after(1.1, () => { const o = w.enemiesNear(at, 6)[0]; if (o) { w.emit('bolt', { a: m, b: center(o), big: true }); damage(w, o, d.bolt, { tower: t, el: 'shock', aoe: true }); chain(w, null, o, d.chain, d.arc, 6, { tower: t }) } })
  },
  repulsor(w, t, s) { t.charge = Math.min(0.7, t.charge + s.dt / 20) },
  cinderhedge(w, t, s, d) { KIND.thorn(w, t, s, d) },
  stormspire(w, t, s, d) { KIND.tesla(w, t, s, d) },
  glacialsnare(w, t, s, d) { KIND.net(w, t, s, d) },
  auroralens(w, t, s, d) { if (!s.beat) return; const m = muzzle(t), e = pickTarget(w, m, d.range, { focus: true }); if (e) { t.aim = norm(sub(center(e), m)); damage(w, e, d.dmg, { tower: t, aoe: true, dot: true, el: 'cold', elAmt: 0.2 }); w.emit('ray', { a: m, b: center(e), c: 'aurora', id: t.id }) } },
  tarmortar(w, t, s, d) { if (!s.ready) return; const e = pickTarget(w, muzzle(t), d.range, { ground: true, min: d.min, arc: true }); if (!e) return; s.cd(d.every); t.shot = ((t.shot ?? 0) + 1) % 3; shell(w, t, lead(e, 0.9), { kind: t.shot ? 'tarball' : 'fireball', dmg: d.dmg, aoe: d.blast, knock: 3, el: t.shot ? 'oil' : 'fire', paint: true }) },
}

function spray(w, t, m, d, L, el, dmg) {
  t.aim = d; t.stream = L; t.streamEl = el
  const hit = w.coll.raycast(m, d, L, (x) => !x.tower), R = hit ? hit.t : L
  for (const e of w.enemies) {
    if (e.dead) continue
    const c = sub(center(e), m), q = dot(c, d)
    if (q < 0 || q > R + e.r + 0.5 || len(sub(c, mul(d, q))) > e.r + 0.4 + q * 0.22) continue
    damage(w, e, dmg, { tower: t, aoe: true, dot: true, el })
  }
  for (const k of [0.6, 1]) { const p = add(m, d, R * k), g = w.coll.groundBelow(p[0], p[1] + 0.3, p[2], 0.2, 6); if (g > -Infinity) w.surfaces.paint([p[0], g, p[2]], 1.4, el) }
}

export function tickTowers(w, dt) {
  const fence = w.has('fence')
  for (const t of [...w.towers]) {
    if (t.carried != null) { const h = w.heroes[t.carried]; t.pos = [h.pos[0] + Math.sin(h.face) * 0.35, h.pos[1] + 0.9, h.pos[2] + Math.cos(h.face) * 0.35] }
    for (const k of ['disabled', 'over', 'lit', 'hitT', 'boom', 'cmdCd']) if (t[k] > 0) t[k] -= dt
    t.kick = Math.max(0, t.kick - dt * 4)
    if (t.building > 0) { t.building -= dt; if (t.building <= 0) { t.building = 0; w.emit('built', { id: t.id, pos: t.pos }) } continue }
    if (t.disabled > 0) { t.stream = 0; continue }
    const D = dt * (t.over > 0 ? 2 : 1)
    run(w, t, t.type, t, D)
    // Twin Soul: hybrids also keep firing as both of the towers they were made from.
    if (t.parts && w.has('twinsoul')) t.parts.forEach((p, i) => { if (KIND[p] && w.towers.includes(t)) run(w, t, p, t.sub[i], D) })
  }
  if (fence) fences(w, dt)
}
function run(w, t, kind, s, dt) {
  s.cd -= dt; s.beat += dt
  const beat = s.beat >= 0.25
  if (beat) s.beat -= 0.25
  const view = { dt, beat, ready: s.cd <= 0, cd: (v) => { s.cd = v }, get wait() { return s.wait }, set wait(v) { s.wait = v } }
  KIND[kind](w, t, view, TOWERS[kind])
}

export const fencePairs = (w) => {
  const c = w.towers.filter((t) => t.def.coil && t.building <= 0 && t.disabled <= 0), out = []
  for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) { const a = muzzle(c[i]), b = muzzle(c[j]), d = dist(a, b); if (d < 13 && !w.coll.raycast(a, mul(sub(b, a), 1 / d), d, (s) => !s.tower)) out.push([a, b]) }
  return out
}
function fences(w, dt) {
  w.fenceT = (w.fenceT ?? 0) + dt
  if (w.fenceT < 0.3) return
  w.fenceT = 0
  w.fences = fencePairs(w)
  for (const [a, b] of w.fences) for (const e of w.enemies) {
    if (e.dead) continue
    const ab = sub(b, a), ap = sub(center(e), a), k = clamp((ab[0] * ap[0] + ab[2] * ap[2]) / (ab[0] ** 2 + ab[2] ** 2 || 1), 0, 1), q = add(a, ab, k)
    if (distXZ(q, e.pos) < e.r + 0.5 && e.pos[1] < q[1] + 1 && e.pos[1] > q[1] - 6) damage(w, e, 14, { el: 'shock', aoe: true, tower: w.towers.find((t) => t.def.coil) })
  }
}
