// The whole match. No drawing, no clock, no browser: the same map, seed and commands always give the same result.
// Everything that matters lives in `s`, which is plain data: entities name each other by id, never by reference. That
// is what makes saving, rejoining an online match and replays possible.
import { BUILDINGS } from '../content/buildings.js'
import { FACTIONS } from '../content/factions.js'
import { UNITS } from '../content/units.js'
import { mapById } from '../maps/index.js'
import { tickAI } from '../ai/ai.js'
import { MODE } from '../modes/index.js'
import { tickAvalanches, tickShots, tickZones } from './abilities.js'
import { recount, setupBuilding, tickBuildings } from './build.js'
import { startWeather, sight, tickCells, tickHeat } from './cells.js'
import { run, tickWishes } from './commands.js'
import { tickEconomy } from './econ.js'
import { CS, Grid } from './grid.js'
import { newHero, tickHeroes } from './heroes.js'
import { dirOf, headingOf, rand } from './num.js'
import { makeUnit, tickUnits } from './units.js'

export const HZ = 20, DT = 1 / HZ
export const VERSION = 1 // raise when rules change, so old replays and codes are refused instead of going wrong
const HC = 4 // metres per bucket of the spatial index

export class World {
  constructor(o) {
    if (o?.g && o.teams) return this.adopt(o)
    const { map, seed = 1, teams, mode = { k: 'skirmish' } } = o, m = mapById(map), N = m.W * m.H, u8 = (a) => Uint8Array.from(a ?? new Uint8Array(N))
    const s = {
      v: VERSION, map, seed, rng: (Math.imul(seed, 2654435761) >>> 0) || 1, tick: 0, ids: 1, over: 0, winner: -1,
      teams: [], units: [], blds: [], shots: [], zones: [], slides: [], wrecks: [], remains: [],
      nodes: m.nodes.map((n, i) => ({ id: i, k: n.k, x: n.x, z: n.z, amt: n.amt, max: n.amt })),
      vents: m.vents.map((v, i) => ({ id: i, x: v.x, z: v.z, own: -1, by: -1, p: 0 })),
      towns: m.towns.map((t, i) => ({ id: i, x: t.x, z: t.z })),
      bridges: m.bridges.map((b, i) => ({ id: i, x: b.x, z: b.z, hp: 1500, mhp: 1500 })),
      slabs: m.slabs.map((b, i) => ({ id: i, ready: 1 })),
      g: { tree: u8(m.tree), grass: u8(m.grass), fire: u8(), burnt: u8(), ice: new Float32Array(N), snow: u8(new Uint8Array(N).fill(50)), grow: u8(), gteam: u8(), fed: u8(), smoke: u8(), rubble: u8(), heat: u8(), pow: u8(), vis: u8(), seen: u8() },
      wx: null, mode: { ...mode },
    }
    this.adopt(s, true)
    startWeather(this)
    teams.forEach((t, i) => this.addTeam(t, i))
    MODE[s.mode.k].start?.(this, o)
    recount(this); tickHeat(this)
    sight(this, 0); sight(this, 1)
  }
  adopt(s, fresh) {
    this.s = s; this.m = mapById(s.map); this.g = new Grid(this.m, s); this.g.w = this
    this.byId = new Map(); this.ev = []; this.buf = [[], [], []]
    this.hs = new Int32Array(Math.ceil((this.m.W * CS) / HC) * Math.ceil((this.m.H * CS) / HC) + 1); this.hw = Math.ceil((this.m.W * CS) / HC); this.hh = Math.ceil((this.m.H * CS) / HC)
    this.m.bridges.forEach((b, i) => { for (const c of b.cells) this.g.bridge[c] = i + 1 })
    for (const u of s.units) this.byId.set(u.id, u)
    for (const b of s.blds) { this.byId.set(b.id, b); if (!b.trap) for (const c of b.cells) { this.g.occ[c] = b.id; this.g.gate[c] = b.mod === 'gate' && b.done ? 1 : 0 } }
    if (s.nav && !fresh) { this.g.ver = s.nav.ver; this.g.dirty = s.nav.dirty; for (const [k, ver, used, dir] of s.nav.fields) this.g.fields.set(k, { ver, used, dir }); for (const [k, ver, a] of s.nav.costs) this.g.costs.set(k, { ver, a }); delete s.nav }
    this.index()
  }
  addTeam(t, i) {
    const F = FACTIONS[t.f], s = this.s, at = this.m.starts[t.start ?? i], T = {
      id: i, ally: t.ally ?? i, f: t.f, name: t.name ?? F.name, color: t.color ?? i, bot: t.ai ?? 0, out: 0,
      res: [...F.start], got: [0, 0], spent: 0, pop: 0, cap: 0, held: 0, want: { foundry: 16, drift: 8, bloom: 3 }[t.f] ?? 0, ratio: 0.42, cover: 0, cold: 0,
      auto: { work: 1, queue: 1, repair: 1, shelter: 1, salvage: 1 }, mod: {}, up: [], doc: [0, 0, 0], pts: 0, pivot: 0, wish: null, hero: t.hero === null ? null : newHero(t.hero ?? F.heroes[0]),
      stat: { made: 0, lost: 0, killed: 0, value: 0, razed: 0, supply: 0 }, ai: null, x: at?.x ?? this.m.W, z: at?.z ?? this.m.H,
    }
    s.teams.push(T)
    if (t.empty || !F.hq) return T
    const d = BUILDINGS[F.hq], cx = Math.floor(T.x / CS - d.w / 2), cz = Math.floor(T.z / CS - d.h / 2)
    setupBuilding(this, F.hq, i, cx, cz, 0, true)
    if (t.f === 'bloom') { const g = s.g, R = 8; for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) if (x * x + z * z <= R * R) { const c = this.g.cell(T.x + x * CS, T.z + z * CS); if (this.m.kind[c] === 0) { g.grow[c] = 100; g.gteam[c] = i + 1; g.fed[c] = 1; g.tree[c] = 0 } } }
    let n = 0; const out = headingOf(this.m.W - T.x, this.m.H - T.z)
    for (const k in F.begin) for (let j = 0; j < F.begin[k]; j++, n++) { const a = out + (n - 3) * 0.42; makeUnit(this, k, i, T.x + 8 * this.dir(a)[0], T.z + 8 * this.dir(a)[1], { hd: a }) }
    if (T.hero) { const u = makeUnit(this, T.hero.t, i, T.x + 11 * this.dir(out)[0], T.z + 11 * this.dir(out)[1], { hd: out }); T.hero.id = u.id }
    return T
  }
  dir(a) { return dirOf(a) }

  // ---------------------------------------------------------------- finding things
  ent(id) { return id ? this.byId.get(id) : undefined }
  def(e) { return e.b ? BUILDINGS[e.t] : UNITS[e.t] }
  team(e) { return this.s.teams[e.team] }
  mod(team, k) { return this.s.teams[team]?.mod[k] ?? 0 }
  nextId() { return this.s.ids++ }
  add(e) { (e.b ? this.s.blds : this.s.units).push(e); this.byId.set(e.id, e); return e }
  emit(k, o = {}) { o.k = k; this.ev.push(o) }
  // Units sorted into buckets once a tick, for every "who is near" question.
  index() {
    const U = this.s.units, { hs, hw, hh } = this, n = U.length
    if (!this.hi || this.hi.length < n) this.hi = new Int32Array(n * 2 + 64)
    if (!this.hc || this.hc.length < n) this.hc = new Int32Array(n * 2 + 64)
    hs.fill(0)
    for (let i = 0; i < n; i++) { const u = U[i], x = Math.floor(u.x / HC), z = Math.floor(u.z / HC), c = (z < 0 ? 0 : z >= hh ? hh - 1 : z) * hw + (x < 0 ? 0 : x >= hw ? hw - 1 : x); this.hc[i] = c; hs[c + 1]++ }
    for (let c = 1; c < hs.length; c++) hs[c] += hs[c - 1]
    this.hf ??= new Int32Array(hs.length); this.hf.set(hs)
    for (let i = 0; i < n; i++) this.hi[this.hf[this.hc[i]]++] = i
    this.hn = n
  }
  // Every living unit whose centre is within r. `slot` picks one of three reused lists, for nested questions.
  near(x, z, r, slot = 0) {
    const out = this.buf[slot]; out.length = 0
    const { hs, hw, hh, hi } = this, U = this.s.units, x0 = Math.max(0, Math.floor((x - r) / HC)), x1 = Math.min(hw - 1, Math.floor((x + r) / HC)), z0 = Math.max(0, Math.floor((z - r) / HC)), z1 = Math.min(hh - 1, Math.floor((z + r) / HC)), rr = r * r
    for (let k = z0; k <= z1; k++) for (let i = hs[k * hw + x0], e = hs[k * hw + x1 + 1]; i < e; i++) {
      const u = U[hi[i]]; if (!u || u.dead || u.under) continue
      const dx = u.x - x, dz = u.z - z; if (dx * dx + dz * dz <= rr) out.push(u)
    }
    return out
  }
  // Can this side see that thing right now?
  sees(ally, e) {
    if (e.ally === ally) return true
    const bit = 1 << ally, vis = this.s.g.vis
    if (e.b) { if ((e.trap || e.hid) && !(e.rev & bit)) return false; for (const c of e.cells) if (vis[c] & bit) return true; return false }
    if (!e.under && e.lit & bit) return true
    return !e.under && (vis[this.g.cell(e.x, e.z)] & bit) > 0 && (!e.hid || (e.rev & bit) > 0)
  }
  foes(a, b) { return a !== b }
  chance(p) { return rand(this.s) < p }

  // ---------------------------------------------------------------- time
  get time() { return this.s.tick * DT }
  step(cmds) {
    const s = this.s
    s.tick++
    if (cmds) for (const c of cmds) run(this, c)
    if (s.over) { if (s.tick % 5 === 0) sight(this, (s.tick / 5) % 2) }
    this.g.budget = 3
    this.index()
    tickCells(this)
    if (!s.over) { tickAI(this); tickWishes(this); tickEconomy(this); tickHeroes(this) }
    tickBuildings(this)
    tickUnits(this)
    tickShots(this); tickZones(this); tickAvalanches(this)
    if (!s.over) MODE[s.mode.k].tick?.(this)
    this.bury()
  }
  bury() {
    const s = this.s; let u = 0, b = 0
    for (const e of s.units) if (e.dead) { u = 1; this.byId.delete(e.id) }
    for (const e of s.blds) if (e.dead) { b = 1; this.byId.delete(e.id) }
    if (u) s.units = s.units.filter((e) => !e.dead)
    if (b) s.blds = s.blds.filter((e) => !e.dead)
    if (u || b) recount(this)
  }

  // ---------------------------------------------------------------- keeping
  // A full copy, including the routes worked out so far, because those depend on when they were asked for.
  save() {
    const n = this.g, s = structuredClone(this.s)
    s.nav = structuredClone({ ver: n.ver, dirty: n.dirty, fields: [...n.fields].map(([k, f]) => [k, f.ver, f.used, f.dir]), costs: [...n.costs].map(([k, c]) => [k, c.ver, c.a]) })
    return s
  }
  // Two machines that agree on this number agree on the match.
  hash() {
    let h = 2166136261
    const s = this.s, f = (v) => { h = Math.imul(h ^ (Math.round(v * 512) | 0), 16777619) >>> 0 }
    f(s.tick); f(s.rng % 1048576); f(s.ids); f(s.wx.temp)
    for (const t of s.teams) { f(t.res[0]); f(t.res[1]); f(t.pop); f(t.cap); f(t.cover) }
    for (const u of s.units) { f(u.id); f(u.x); f(u.z); f(u.hd); f(u.hp); f(u.warm) }
    for (const b of s.blds) { f(b.id); f(b.hp); f(b.prog) }
    for (const p of s.shots) { f(p.x); f(p.z) }
    const { ice, tree, grow } = s.g; let q = 0
    for (let i = 0; i < ice.length; i += 7) q += ice[i] + tree[i] * 3 + grow[i] * 5
    f(q)
    return h
  }
}
