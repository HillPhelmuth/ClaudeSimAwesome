// Boils the match down to what the panels show, about eight times a second.
import { BUILDINGS } from '../content/buildings.js'
import { FACTIONS } from '../content/factions.js'
import { UNITS } from '../content/units.js'
import { WEATHER } from '../content/weather.js'
import { NIGHT, RESOLVE } from '../modes/skirmish.js'
import { reach } from '../sim/combat.js'
import { needXp } from '../sim/heroes.js'
import { cardFor } from './card.js'

const r1 = (v) => Math.round(v * 10) / 10
export function hudOf(g) {
  const w = g.match.w, s = w.s, T = s.teams[g.view.team], F = FACTIONS[T.f], X = s.wx, M = s.mode, pick = g.picked()
  const work = { iron: 0, coal: 0, idle: 0, all: 0, builds: 0 }, W = { foundry: 'stoker', drift: 'herder', bloom: 'creeper' }[T.f]
  for (const u of s.units) if (u.team === T.id && u.t === W) { work.all++; const o = u.o; if (!o) work.idle++; else if (o.k === 'gather') work[s.nodes[o.id]?.k ?? 'iron']++; else if (o.k === 'build') work.builds++ }
  if (g.rateT === undefined || s.tick - g.rateT.t >= 200 || s.tick < g.rateT.t) { const p = g.rateT; g.rate = p && s.tick > p.t ? [((T.got[0] - p.a) / (s.tick - p.t)) * 1200, ((T.got[1] - p.b) / (s.tick - p.t)) * 1200] : [0, 0]; g.rateT = { t: s.tick, a: T.got[0], b: T.got[1] } }
  const stock = s.blds.reduce((n, b) => (b.team === T.id && b.store ? n + b.store[0] + b.store[1] : n), 0), H = T.hero, hu = H ? w.ent(H.id) : null
  return {
    faction: T.f, team: T.id, tint: T.color, time: w.time, res: T.res.map(Math.floor), names: F.res, rate: g.rate.map(Math.round), pop: T.pop, cap: T.cap, full: T.cap >= (M.maxPop ?? 110), cold: T.cold, out: T.out, wish: T.wish ? BUILDINGS[T.wish.c.t].name : '', stock: Math.floor(stock), cover: T.cover,
    work, want: T.want, ratio: T.ratio, auto: { ...T.auto },
    wx: { k: X.k, name: WEATHER[X.k].name, desc: WEATHER[X.k].desc, temp: Math.round(X.temp), left: X.list[0] && X.list[0].k === X.k ? Math.max(0, X.list[0].at + X.list[0].dur - w.time) : 0, next: X.list.filter((e) => e.at > w.time && e.at - w.time < 90).map((e) => ({ k: e.k, in: e.at - w.time, name: WEATHER[e.k].name, desc: WEATHER[e.k].desc })) },
    vents: s.vents.map((v) => (v.own < 0 ? -1 : v.own === T.ally ? 1 : 0)), resolve: M.resolve ? [M.resolve[T.ally] / RESOLVE, M.resolve[1 - T.ally] / RESOLVE] : null, night: M.k === 'skirmish' ? { on: M.night, in: NIGHT - w.time } : null, mode: M.k, squads: M.k === 'raid' ? s.units.filter((u) => u.team === T.id).length : 0, extra: M.hud ? { ...M.hud } : null, plan: M.k === 'plan' ? { left: T.res[0], lost: M.lost ?? 0, men: s.units.length, blds: s.blds.length } : null,
    sides: s.teams.filter((t) => t.f !== 'rime').map((t) => ({ id: t.id, name: t.name, color: t.color, ally: t.ally === T.ally, out: t.out, bot: t.bot, f: t.f })),
    hero: H ? { t: H.t, name: UNITS[H.t].name, lv: H.lv, xp: H.xp / needXp(H.lv), pts: T.pts ?? 0, hp: hu ? hu.hp / hu.mhp : 0, back: hu ? 0 : Math.max(0, Math.ceil((H.back - s.tick) / 20)), sel: hu ? g.sel.has(hu.id) : false } : null,
    doc: [...T.doc], pivot: Math.ceil(T.pivot / 20), sel: about(w, T, pick, g), card: cardFor(w, T, pick, g.ui), menu: g.ui.menu, shape: g.ui.shape,
  }
}
function about(w, T, p, g) {
  const list = p.units.length ? p.units : p.blds; if (!list.length) { const f = g.foreign; const e = f ? w.ent(f) : null; return e && !e.dead ? { kind: 'one', ...one(w, T, e), foe: 1 } : null }
  if (list.length === 1) return { kind: 'one', ...one(w, T, list[0]) }
  const by = new Map(); for (const e of list) { const q = by.get(e.t) ?? { t: e.t, b: e.b, n: 0, hp: 0, mhp: 0, name: (e.b ? BUILDINGS : UNITS)[e.t].name }; q.n++; q.hp += e.hp; q.mhp += e.mhp; by.set(e.t, q) }
  return { kind: 'many', n: list.length, sub: p.sub, groups: [...by.values()].map((q) => ({ ...q, hp: q.hp / q.mhp })), ...(list[0].b && list.every((e) => e.t === list[0].t) ? { queue: queueOf(w, list[0]) } : {}) }
}
const queueOf = (w, b) => b.q.map((q, i) => ({ t: q.t, pic: q.up ? null : (q.sled ? 'b:' : 'u:') + q.t, k: i ? 0 : 1 - q.left / q.time }))
function one(w, T, e) {
  const d = w.def(e), a = d.atk, mine = e.team === T.id, o = { id: e.id, t: e.t, b: e.b, name: e.pack ? `${BUILDINGS[e.pack.t].name} on its sled` : d.name, desc: d.desc, hp: Math.ceil(e.hp), mhp: Math.ceil(e.mhp), mine, owner: w.s.teams[e.team].name, tint: w.s.teams[e.team].color, stats: [] }
  if (a) o.stats.push(['Damage', `${Math.round(a.dmg)} every ${r1(a.cd)} s`], ['Range', `${Math.round(e.b || !a.melee ? (mine ? reach(w, e, e) : a.rng) : 1)} m`])
  if (e.b) { if (mine) { o.queue = queueOf(w, e); if (e.strain) o.hatch = { t: e.strain, k: e.hatch > 0 ? 1 - e.hatch / UNITS[e.strain].time : 0 } ; if (e.store) o.stats.push(['Waiting', `${Math.floor(e.store[0])} iron, ${Math.floor(e.store[1])} coal`]); if (d.heat) o.stats.push(['Heat', `${Math.round(d.heat * (1 + w.mod(e.team, 'heat')))} m`]); if (d.pop) o.stats.push(['Room', `+${d.pop}`]) } o.prog = e.done ? null : e.prog; o.weak = e.weak ? (T.f === 'foundry' ? 'No heat: works at a crawl' : 'Cut off from the Heart: withering') : ''; return o }
  o.stats.push(['Speed', `${r1(d.sp)} m/s`]); if (d.chill > 0 && mine) o.warm = e.warm / 100; if (e.fuel >= 0 && mine) o.fuel = e.fuel / 100; o.rank = d.hero ? 0 : e.lv; const st = []
  if (e.hid) st.push(e.buried ? 'Buried' : 'Hidden'); if (e.warm < 35) st.push('Freezing: slow and clumsy'); if (e.fuel === 0) st.push('Out of fuel'); if (e.braceT > 1) st.push('Braced'); if (e.rooted) st.push('Rooted'); if (e.perch) st.push('On the wall'); if (e.stun > 0) st.push('Stunned'); if (e.hold) st.push('Holding'); if (e.load > 0) st.push(`Carrying ${Math.round(e.load)}`)
  o.status = st.join(' · '); return o
}
