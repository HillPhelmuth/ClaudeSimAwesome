import { TOWERS, SHARED } from '../src/content/towers.js'
import { CLASSES, CLASS_IDS } from '../src/content/classes.js'
import { checkPlace } from '../src/sim/build.js'
import { center } from '../src/sim/combat.js'
import { cameraPose } from '../src/sim/hero.js'
import { World } from '../src/sim/world.js'
import { Rng, add, dist, mul, norm, sub } from '../src/sim/vec.js'

const ORDER = ['cannon', 'tesla', 'barricade', 'frost', 'ballista', 'oil', 'brazier', 'totem', 'cannon', 'thorn', 'tesla', 'prism', 'ballista', 'net', 'frost', 'totem', 'barricade', 'brazier', 'spire', 'cannon']

// Places towers along the coming routes, on whatever surface each type allows.
export function autoBuild(w, r, { max = 99, only = null } = {}) {
  const h = w.heroes[0], home = h.cls, pos = [...h.pos], routes = w.routes().filter((x) => x.ok)
  if (!routes.length) return 0
  let made = 0, miss = 0
  for (let k = w.towers.length; made < max && miss < 14; k++) {
    const type = (only ?? ORDER)[k % (only ?? ORDER).length]
    if (w.scrap < TOWERS[type].cost) { miss++; continue }
    if (!SHARED.includes(type)) w.command(0, { type: 'swap', cls: CLASS_IDS.find((c) => CLASSES[c].towers.includes(type)) })
    let ok = false
    for (let t = 0; t < 60 && !ok; t++) {
      const pts = r.pick(routes).pts, i = Math.max(0, pts.length - 1 - Math.floor(r.range(5, Math.min(30, pts.length)))), p = pts[i]
      if (!p) continue
      const o = add(p, [0, 1.2, 0]), surf = r.pick(TOWERS[type].surf), wide = TOWERS[type].wall || TOWERS[type].thorn
      const q = pts[Math.min(pts.length - 1, i + 1)]
      let d = surf === 'ceil' ? [0, 1, 0] : surf === 'wall' ? r.pick([[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) : [0, -1, 0]
      const from = surf === 'floor' && !wide ? add(o, [r.range(-6, 6), 0, r.range(-6, 6)]) : o
      if (w.coll.pointInSolid(...from)) continue
      const hit = w.coll.raycast(from, d, surf === 'floor' ? 3 : 12, (s) => !s.tower)
      if (!hit) continue
      h.pos = [...p]
      const at = add(from, d, hit.t), yaw = wide && Math.abs(q[0] - p[0]) > Math.abs(q[2] - p[2]) ? Math.PI / 2 : 0
      if (!checkPlace(w, h, type, at, hit.normal, yaw, { solid: hit.solid }).ok) continue
      ok = w.command(0, { type: 'place', tower: type, pos: at, n: hit.normal, yaw, solid: hit.solid })
    }
    if (ok) { made++; miss = 0 } else miss++
  }
  h.pos = pos
  w.command(0, { type: 'swap', cls: home })
  return made
}

export function aimAt(w, h, p) {
  let yaw = h.yaw, pitch = h.pitch
  const sy = h.yaw, sp = h.pitch
  for (let i = 0; i < 4; i++) { h.yaw = yaw; h.pitch = pitch; const c = cameraPose(w, h), d = norm(sub(p, c.pos)); yaw = Math.atan2(-d[0], -d[2]); pitch = Math.asin(d[1]) }
  h.yaw = sy; h.pitch = sp
  return { yaw, pitch }
}

export class Bot {
  constructor(w, seed = 5) { this.w = w; this.r = new Rng(seed); this.t = 0; this.D = null; this.memo = {} }
  input() {
    const w = this.w, h = w.heroes[0], c = { mx: 0, mz: 0, yaw: h.yaw, pitch: h.pitch }
    this.t++
    if (h.dead || w.phase !== 'combat') return c
    // Fell in the water or off the routes: grapple back up like a player would.
    if (w.map.water - h.pos[1] > 0.9 && !h.grapple) { const a = w.map.anchors.reduce((b, x) => (dist(x, h.pos) < dist(b, h.pos) ? x : b)); const v = aimAt(w, h, a); if (this.t % 30 === 0) c.grappleP = true; if (this.t % 240 === 239) h.pos = [...w.map.heroSpawn]; return { ...c, ...v } }
    const go = (to) => {
      if (this.t % 40 === 1 || !this.D) { const n = w.nav.find(...to, 6, 4); this.D = n ? w.nav.flood([n], w.passable) : null }
      const n = w.nav.near(h.pos[0], h.pos[1] + 0.2, h.pos[2], 3), m = n && this.D && w.nav.descend(this.D, n, 3, h.pos), g = m && m !== n ? [m.x, m.y, m.z] : to
      const d = [g[0] - h.pos[0], g[2] - h.pos[2]], l = Math.hypot(...d) || 1
      return [d[0] / l, d[1] / l]
    }
    const steer = ([x, z]) => { const s = Math.sin(c.yaw), k = Math.cos(c.yaw); c.mx = x * k - z * s; c.mz = -x * s - z * k }
    const broken = w.towers.filter((t) => (t.disabled > 0 || t.hp < t.maxHp * 0.45) && t.n[1] > 0.5 && dist(t.pos, h.pos) < 16).sort((a, b) => dist(a.pos, h.pos) - dist(b.pos, h.pos))[0]
    const live = w.enemies.filter((e) => !e.dead && dist(e.pos, h.pos) < 60).sort((a, b) => a.prog - b.prog)
    const danger = live.length && live[0].prog < 12
    if (broken && !danger) {
      if (dist(broken.pos, h.pos) < 3) { c.useH = true; if (h.repair && h.repair.t > 0.75 && h.repair.t < 0.9) c.fireP = true; return c }
      steer(go(broken.pos)); if (this.t % 90 === 0) c.dashP = true
      return c
    }
    const boss = live.find((e) => e.def.boss)
    let e = live.slice(0, 8).sort((a, b) => dist(a.pos, h.pos) - dist(b.pos, h.pos) + (a.prog - b.prog) * 0.4)[0]
    if (boss && (!e || boss.prog < 30 || boss.type === 'colossus')) e = boss
    if (!e) { const s = w.pickups[0]; if (s) steer(go(s.pos)); return c }
    const open = e.weak.find((k) => !k.dead && k.open !== false && (k.any || h.cls === 'ranger'))
    const target = open ? (open.at ? open.at() : (() => { const s = Math.sin(e.yaw), k = Math.cos(e.yaw), o = open.off; return [e.pos[0] + o[0] * k + o[2] * s, e.pos[1] + o[1], e.pos[2] - o[0] * s + o[2] * k] })()) : center(e)
    const far = dist(target, h.pos), T = far / 55, L = add(target, mul(e.vel, T))
    if (h.cls === 'ranger') L[1] += far * far * 0.0007
    const a = aimAt(w, h, L)
    c.yaw = a.yaw + this.r.range(-0.012, 0.012); c.pitch = a.pitch + this.r.range(-0.012, 0.012)
    const see = w.coll.lineClear(h.eye(), target, (s) => !s.tower), melee = h.cls === 'warden', want = melee ? 2 : 10
    const back = e.type === 'battery' ? add(e.pos, [Math.sin(e.yaw) * 7, 0, Math.cos(e.yaw) * 7]) : null
    if (back && !melee) { if (dist(back, h.pos) > 3) steer(go(back)) } else if (far > want || !see) steer(go(boss?.type === 'colossus' ? [20, e.stage * 8, e.spots[e.stage].pos[2]] : !see && dist(e.pos, w.core.pos) < 10 ? w.core.pos : e.pos)); else if (far < 5 && !melee) { c.mz = -1; c.mx = 0.4 } else c.mx = Math.sin(this.t / 50) * 0.8
    if (h.latch) { c.mx = c.mz = 0 }
    if (boss?.type === 'colossus' && see && far < 26 && far > 5 && this.t % 60 === 0 && !h.latch) c.grappleP = true
    if (see && far < (melee ? 4 : 45)) { if (h.cls === 'ranger') { c.fireH = this.t % 48 < 42 } else c.fireH = true }
    const near = w.enemiesNear(h.pos, 7).length
    if (see && near >= 2) { if (h.cdQ <= 0) c.qP = true; else if (h.cdR <= 0) c.rP = true }
    if (see && (h.cls === 'alchemist' || h.cls === 'storm' || (melee && far > 6)) && far < 24 && h.cdB <= 0) { c.altP = c.altH = true }
    if (near >= 3 && this.t % 140 === 0) c.slamP = true
    if (this.t % 200 === 0) c.dashP = true
    for (const z of w.map.hazards) if (z.state === 'ready' && z.type === 'drop' && w.enemiesNear([z.at[0], z.floor + 1, z.at[2]], 4).length >= 4) w.triggerHazard(z.id)
    return c
  }
}

// Plays a map to the end. active=false leaves the hero standing at the core.
export function play({ map, cls = 'ranger', seed = 1, active = true, difficulty = 'normal', items = [], maxWaves = 99, endless = false, build = {}, log = null }) {
  const w = new World({ map, seed, heroes: [{ cls, items }], difficulty, endless })
  const r = new Rng(seed * 31 + 7), bot = new Bot(w, seed)
  let waveStart = 0, worst = 0
  while (w.phase !== 'won' && w.phase !== 'lost' && w.wave < maxWaves && w.time < 5400) {
    if (w.phase === 'loot') w.command(0, { type: 'loot', i: 0 })
    if (w.phase === 'build' && !w.map.shifting) { autoBuild(w, r, build); w.heroes[0].pos = [...map.heroSpawn]; w.command(0, { type: 'ready' }); waveStart = w.time }
    const n = w.wave, t = performance.now()
    w.step([active ? bot.input() : undefined])
    worst = Math.max(worst, performance.now() - t)
    w.events.length = 0
    if (w.wave !== n && log) log(`  wave ${w.wave} in ${Math.round(w.time - waveStart)}s  core ${Math.round(w.core.hp)}  scrap ${Math.round(w.scrap)}  towers ${w.towers.length}  lost ${w.stats.lost}  deaths ${w.stats.deaths}`)
    if (w.phase === 'combat' && w.time - waveStart > 420) { w.stalled = w.enemies.map((e) => `${e.type}@${e.pos.map((v) => v.toFixed(1))} hp${Math.round(e.hp)} air${e.air} prog${e.prog.toFixed(1)}`); break }
  }
  return { w, worst }
}
