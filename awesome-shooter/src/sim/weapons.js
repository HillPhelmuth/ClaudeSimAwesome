import { add, clamp, cross, dist, norm, sub } from './vec.js'
import { bodyMid, damage, explode, rayEnemies } from './anatomy.js'

// Every weapon keeps its own cooldown, and swapping takes an eighth of a second. Nothing reloads.
export const WEAPONS = [null,
  { id: 'rivet', name: 'Rivet Gun', cd: 0.125, cost: 0, alt: 'Hold: pinning rivet' },
  { id: 'confessor', name: 'The Confessor', cd: 0.78, cost: 1, alt: 'Chain hook' },
  { id: 'rosary', name: 'Rosary', cd: 0.105, cost: 1, alt: 'Ricochet spikes' },
  { id: 'thurible', name: 'Thurible', cd: 0.62, cost: 1, alt: 'Detonate in flight' },
  { id: 'halo', name: 'Halo', cd: 0.9, cost: 1, alt: 'Lightning coil' },
  { id: 'organ', name: 'The Organ', cd: 1.4, cost: 1, alt: 'Gravity well' },
]
export const AMMO_MAX = [0, Infinity, 24, 220, 24, 16, 4]
export const START_AMMO = [0, 0, 12, 110, 10, 8, 2]
const SWAP = 0.12

const jitter = (w, d, k) => { const u = norm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), v = cross(u, d), a = w.rng.range(0, 6.283), r = Math.sqrt(w.rng.next()) * k; return norm([0, 1, 2].map((i) => d[i] + (u[i] * Math.cos(a) + v[i] * Math.sin(a)) * r)) }
export function muzzle(p) { const d = p.dir(), r = [Math.cos(p.yaw), 0, -Math.sin(p.yaw)], e = p.eye(); return [0, 1, 2].map((a) => e[a] + d[a] * 0.75 + r[a] * 0.24 - (a === 1 ? 0.2 : 0)) }

// One straight shot. Returns what it struck.
export function shotRay(w, o, d, max, dmg, opt = {}) {
  const wall = w.coll.raycast(o, d, max, (s) => !s.glass), T = wall ? wall.t : max, hits = opt.pierce ? rayEnemies(w, o, d, T, { all: true, pad: opt.pad ?? 0 }) : [rayEnemies(w, o, d, T, { pad: opt.pad ?? 0 })].filter(Boolean)
  for (const h of hits) { const k = opt.fall ? clamp(1 - (h.t - opt.fall) / (opt.fall * 2.2), 0.18, 1) : 1; if (opt.into) { const l = opt.into.get(h.e) ?? []; l.push({ part: h.part, dmg: dmg * k, pos: add(o, d, h.t), t: h.t }); opt.into.set(h.e, l) } else damage(w, h.e, dmg * k, { src: 'player', part: h.part, dir: d, pos: add(o, d, h.t), kind: opt.kind ?? 'bullet', knock: (opt.knock ?? 1) * k, dist: h.t }) }
  const end = hits.length && !opt.pierce ? hits[0].t : T
  for (const g of w.kegs) if (!g.dead && rayPoint(o, d, end, add(g.pos, [0, 0.5, 0]), 0.6)) { g.hp -= dmg; if (g.hp <= 0) g.fuse = Math.min(g.fuse ?? 9, 0.05) }
  w.level.shot(o, d, end, dmg)
  if (wall && (!hits.length || opt.pierce)) { const at = add(o, d, wall.t); wall.solid.onShot?.(dmg, at); if (!opt.quiet) w.emit('impact', { pos: at, n: wall.normal, big: dmg > 40 }) }
  return { pos: add(o, d, end), wall: hits.length && !opt.pierce ? null : wall, hit: hits[0] ?? null }
}
// Pellets of one blast count together: enough of them at once is what tears a body apart.
function blast(w, struck, dir) {
  for (const [e, list] of struck) {
    const by = {}; let sum = 0
    for (const h of list) { const q = (by[h.part] ??= { part: h.part, dmg: 0, pos: h.pos, n: 0 }); q.dmg += h.dmg; q.n++; sum += h.dmg * (e.def.parts[h.part].mult ?? 1) * (e.def.parts[h.part].plate ? 0.3 : 1) }
    const parts = Object.values(by).sort((a, b) => b.dmg - a.dmg), o = { src: 'player', dir, kind: 'pellet', knock: Math.min(16, list.length * 1.2), dist: list[0].t }
    if (sum >= e.hp && !e.ward) { damage(w, e, sum, { ...o, pos: parts[0].pos }); continue }
    for (const q of parts) if (!e.dead) damage(w, e, q.dmg, { ...o, part: q.part, pos: q.pos, knock: o.knock * q.n / list.length })
  }
}
export const rayPoint = (o, d, max, c, r) => { const m = sub(c, o), t = clamp(m[0] * d[0] + m[1] * d[1] + m[2] * d[2], 0, max); return dist(c, add(o, d, t)) < r }

const spend = (p, i, n = 1) => { if (p.god) return true; if (p.ammo[i] < n) return false; p.ammo[i] -= n; return true }
const shot = (w, p, kind, o) => w.shoot({ kind, pos: p.eye(), from: muzzle(p), owner: 'player', ...o })

export function stepWeapons(w, p, cmd, dt) {
  for (let i = 1; i < 7; i++) p.cd[i] = Math.max(0, p.cd[i] - dt)
  p.swapT = Math.max(0, p.swapT - dt); p.altCd = Math.max(0, (p.altCd ?? 0) - dt)
  let to = cmd.sel || 0
  if (cmd.lastP) to = p.last
  if (cmd.wheel) { const own = [1, 2, 3, 4, 5, 6].filter((i) => p.owned.includes(i)); to = own[(own.indexOf(p.cur) + (cmd.wheel > 0 ? 1 : -1) + own.length) % own.length] }
  if (to && to !== p.cur && p.owned.includes(to)) swap(w, p, to)
  if (p.cur !== 3 || !cmd.fire) p.spin = Math.max(0, p.spin - dt * 1.6)
  if (p.swapT > 0 || p.kickT < 0.16) { p.charge = 0; return }
  const i = p.cur, d = p.dir()
  if (i === 1) {
    if (cmd.alt) { if (p.charge === 0) w.emit('charge', {}); p.charge = Math.min(1, p.charge + dt / 0.55) } else if (p.charge > 0) {
      const full = p.charge >= 1
      p.charge = 0
      if (full) { const s = shotRay(w, p.eye(), d, 120, 75, { kind: 'pin', knock: 4 }); pin(w, s.hit, d); w.emit('fire', { weapon: 1, alt: true, from: muzzle(p), to: s.pos }); p.cd[1] = 0.22 }
    }
    if (cmd.fire && !cmd.alt && p.cd[1] <= 0) { p.cd[1] = WEAPONS[1].cd / rate(p); const s = shotRay(w, p.eye(), jitter(w, d, 0.006), 120, 12, { kind: 'rivet', knock: 0.6 }); w.emit('fire', { weapon: 1, from: muzzle(p), to: s.pos }) }
    return
  }
  if (cmd.fire && p.cd[i] <= 0) {
    if (!spend(p, i)) { dry(w, p, cmd); return }
    FIRE[i](w, p, d)
  } else if (cmd.altP || (i === 3 && cmd.alt)) if ((p.altCd ?? 0) <= 0) ALT[i]?.(w, p, d)
}
const rate = (p) => (p.has('litany') ? 1.25 : 1)
export function swap(w, p, to) { p.last = p.cur; p.cur = to; p.swapT = SWAP; p.charge = 0; w.emit('swap', { to }) }
function dry(w, p, cmd) { if (cmd.fireP) w.emit('dry', {}); const best = [2, 3, 4, 5, 1].find((i) => i !== p.cur && p.owned.includes(i) && p.ammo[i] > 0); if (best) swap(w, p, best) }
function pin(w, h, d) {
  if (!h || h.e.dead || h.e.def.heavy || h.e.def.boss) return
  const c = bodyMid(h.e), wall = w.coll.raycast(c, d, 14)
  h.e.pin = { t: 2.6, to: wall ? add(add(c, d, Math.max(0, wall.t - h.e.r - 0.05)), [0, -h.e.h * 0.55, 0]) : null }; h.e.stun = 2.6; w.director.release(h.e); w.emit('pinned', { e: h.e, pos: c })
}

const FIRE = {
  2(w, p, d) {
    p.cd[2] = WEAPONS[2].cd / rate(p)
    const o = p.eye(), ends = [], n = p.has('third') ? 30 : 22, struck = new Map()
    for (let k = 0; k < n; k++) { const s = shotRay(w, o, jitter(w, d, 0.105), 60, 9.5, { kind: 'pellet', fall: 9, quiet: k % 3 > 0, into: struck }); ends.push(s.pos) }
    blast(w, struck, d)
    w.emit('fire', { weapon: 2, from: muzzle(p), ends })
    // The blast shoves you away from what you aim at: down for height, back for distance.
    if (!p.grounded || d[1] < -0.6) { const k = 10.5; if (d[1] < -0.2 && p.vel[1] < 0) p.vel[1] = 0; p.vel[0] -= d[0] * k; p.vel[1] -= d[1] * k * 1.05; p.vel[2] -= d[2] * k; p.grounded = false; p.launched = 0.15 }
  },
  3(w, p, d) { p.spin = Math.min(1, p.spin + 0.11); p.cd[3] = WEAPONS[3].cd / (0.75 + p.spin * 0.95) / rate(p); const s = shotRay(w, p.eye(), jitter(w, d, 0.02 + p.spin * 0.02), 110, 14, { kind: 'bullet', knock: 1.1 }); w.emit('fire', { weapon: 3, from: muzzle(p), to: s.pos }) },
  4(w, p, d) { p.cd[4] = WEAPONS[4].cd / rate(p); shot(w, p, 'rocket', { vel: d.map((v) => v * 42), dmg: 95, splash: 100, blast: p.has('incense') ? 6 : 4.8, r: 0.22, life: 5 }); w.emit('fire', { weapon: 4, from: muzzle(p) }) },
  5(w, p, d) { p.cd[5] = WEAPONS[5].cd / rate(p); const s = shotRay(w, p.eye(), d, 160, 190, { kind: 'rail', knock: 6, pierce: true, pad: 0.12 }); w.emit('fire', { weapon: 5, from: muzzle(p), to: s.pos }) },
  6(w, p, d) { p.cd[6] = WEAPONS[6].cd; shot(w, p, 'choir', { vel: d.map((v) => v * 17), dmg: 0, r: 0.6, life: 4 }); w.emit('fire', { weapon: 6, from: muzzle(p) }) },
}
const ALT = {
  3(w, p, d) { if (p.ammo[3] < 10 && !p.god) return; spend(p, 3, 10); p.altCd = 0.8; for (let k = 0; k < 11; k++) shot(w, p, 'spike', { vel: jitter(w, d, 0.13).map((v) => v * 58), dmg: 17, bounce: 3, r: 0.1, life: 1.6 }); w.emit('fire', { weapon: 3, alt: true, from: muzzle(p) }) },
  4(w, p) { const mine = w.shots.filter((s) => s.kind === 'rocket' && s.owner === 'player' && !s.gone); if (!mine.length) return; p.altCd = 0.12; for (const s of mine) { s.gone = true; explode(w, s.pos, s.blast * 1.3, 125, { src: 'player', look: 'big' }) } },
  5(w, p, d) { if (p.ammo[5] < 2 && !p.god) return; spend(p, 5, 2); p.altCd = 0.7; shot(w, p, 'coil', { vel: d.map((v) => v * 44), dmg: 10, grav: 9, r: 0.16, life: 7 }); w.emit('fire', { weapon: 5, alt: true, from: muzzle(p) }) },
  6(w, p, d) { if (p.ammo[6] < 1 && !p.god) return; spend(p, 6); p.altCd = 1.4; shot(w, p, 'well', { vel: d.map((v) => v * 24), dmg: 0, r: 0.4, life: 5 }); w.emit('fire', { weapon: 6, alt: true, from: muzzle(p) }) },
}
