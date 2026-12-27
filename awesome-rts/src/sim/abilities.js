// The effect behind every ability, plus things that stay on the field for a while: shells, clouds, avalanches.
import { ABILITIES, HERO_ABILITIES, HERO_UNLOCK } from '../content/abilities.js'
import { UNITS } from '../content/units.js'
import { crack, disc, ignite, igniteAt } from './cells.js'
import { damage, explode, fire, from, gap, hurtBridge, kill, lob, push, release } from './combat.js'
import { canPlace, setupBuilding } from './build.js'
import { CS, DEEP, LAND, MOVES } from './grid.js'
import { clamp, cos, headingOf, len, rand, sin, TAU } from './num.js'
import { goTo, makeUnit, next } from './units.js'

const friends = (w, u, r) => w.near(u.x, u.z, r, 2).filter((e) => e.ally === u.ally)
const enemies = (w, x, z, r, ally) => w.near(x, z, r + 2, 2).filter((e) => e.ally !== ally && gap(e, x, z) < r)
const zone = (w, u, k, x, z, r, secs, v = 0) => w.s.zones.push({ id: w.nextId(), k, x, z, r, t: w.s.tick + Math.round(secs * 20), team: u.team, ally: u.ally, v, src: u.id })
const smoke = (w, x, z, r, v) => { const g = w.g, cx = Math.floor(x / CS), cz = Math.floor(z / CS); for (const [dx, dz] of disc(r / CS)) { const i = (cz + dz) * g.W + cx + dx; if (i >= 0 && i < g.N) w.s.g.smoke[i] = Math.max(w.s.g.smoke[i], v) } }
const boost = (e, f, v, secs) => { e[f + 'T'] = Math.round(secs * 20); e[f + 'V'] = v }
const hop = (w, u, x, z) => { const n = w.g.nearest(w.g.cell(x, z), MOVES[UNITS[u.t].mv], u.ally); if (n < 0) return false; u.x = u.px = u.ax = w.g.cx(n); u.z = u.pz = u.az = w.g.cz(n); u.vx = u.vz = 0; u.sn = 0; return true }

// (w, unit, x, z, ability) → false when it could not be done
export const CAST = {
  charge(w, u, x, z) { w.s.zones.push({ id: w.nextId(), k: 'fuse', x, z, r: 4.5, t: w.s.tick + 80, team: u.team, ally: u.ally, v: 260 * (1 + w.mod(u.team, 'sabotage')), src: u.id }) },
  brace(w, u) { u.braceT = 120; u.vx = u.vz = 0; boost(u, 'dmg', 1.25, 6) },
  shieldwall(w, u) { u.wallT = 120; u.braceT = 120 },
  firewall(w, u, x, z) { const a = headingOf(x - u.x, z - u.z), dx = cos(a), dz = -sin(a); for (let i = -3; i <= 3; i++) igniteAt(w, x + dx * i * 1.9, z + dz * i * 1.9, 1.6, 1); zone(w, u, 'flames', x, z, 5, 6, 9) },
  smoke(w, u, x, z) { smoke(w, x, z, 7, 255); zone(w, u, 'smoke', x, z, 7, 8) },
  barrage(w, u, x, z) { for (let i = 0; i < 5; i++) { const a = rand(w.s) * TAU, r = rand(w.s) * 5.5; lob(w, from(u), x + sin(a) * r, z + cos(a) * r, 2 + i * 0.4, { dmg: 80, kind: 'blast', aoe: 3.6, bld: 1.3 }) } w.emit('fire', { id: u.id, t: u.t, x: u.x, z: u.z, tx: x, tz: z, kind: 'blast', arc: 2, team: u.team }) },
  ram(w, u) { boost(u, 'fast', 1.9, 4); u.ram = 80 },
  flare(w, u, x, z) { zone(w, u, 'flare', x, z, 12, 10) },
  frenzy(w, u) { boost(u, 'rate', 0.62, 6); boost(u, 'arm', 1.25, 6) },
  lance(w, u) { u.lanceT = 60 },
  firearrows(w, u) { u.fireT = 160 },
  snaretoss(w, u, x, z) { for (const e of enemies(w, x, z, 3, u.ally)) if (!UNITS[e.t].heavy) e.root = Math.max(e.root, 60); w.emit('net', { x, z, r: 3 }) },
  whiteout(w, u, x, z) { zone(w, u, 'whiteout', x, z, 9, 10) },
  stampede(w, u) { boost(u, 'fast', 2, 4); u.ram = 80 },
  seed(w, u) { const cx = Math.floor(u.x / CS), cz = Math.floor(u.z / CS), ok = canPlace(w, u.team, 'node', cx, cz); if (ok !== true) { w.emit('deny', { team: u.team, why: ok }); return false } const b = setupBuilding(w, 'node', u.team, cx, cz); b.prog = 0.5; b.hp = b.mhp * 0.5; u.dead = 1 },
  leap(w, u, x, z) { hop(w, u, x, z); for (const e of enemies(w, u.x, u.z, 2.4, u.ally)) damage(w, e, 22, 'blade', from(u)); w.emit('leap', { x: u.x, z: u.z }) },
  acidpool(w, u, x, z) { zone(w, u, 'acid', x, z, 4, 7, 12) },
  rootdown(w, u) { u.rooted = u.rooted ? 0 : 1; u.o = null; u.q.length = 0 },
  burrow(w, u) { if (u.buried) { u.buried = 0; return } u.buried = 1; u.o = null; u.q.length = 0; u.vx = u.vz = 0; u.hid = 1; u.loud = 0; w.emit('dig', { x: u.x, z: u.z }) },
  gorge(w, u) { for (const e of friends(w, u, 9)) e.hp = Math.min(e.mhp, e.hp + e.mhp * 0.2); w.emit('heal', { x: u.x, z: u.z, r: 9 }) },
  sporecloud(w, u, x, z) { zone(w, u, 'spore', x, z, 7, 9, 7 * (1 + w.mod(u.team, 'trap'))) },
  plant(w, u) { burst(w, u, u.x, u.z, 10, 45) },
  quake(w, u) { explode(w, u.x, u.z, 8, 70, 'crush', from(u), { stun: 26, breaks: 80, flat: 1 }); for (const q of w.s.slabs) if (q.ready === 1 && len(w.m.slabs[q.id].x - u.x, w.m.slabs[q.id].z - u.z) < 30) release(w, q, from(u)) },
  bosswave(w, u) { for (const e of enemies(w, u.x, u.z, 14, u.ally)) { e.warm = Math.max(0, e.warm - 55); e.slowT = 80; e.slowV = 0.55; damage(w, e, 35, 'frost', from(u), { flat: 1 }) } w.emit('nova', { x: u.x, z: u.z, r: 14 }) },
  bossbrood(w, u) { for (let i = 0; i < 4; i++) makeUnit(w, 'shard', u.team, u.x + sin(i * 1.6) * 5, u.z + cos(i * 1.6) * 5, { hd: u.hd }) },

  creeping(w, u, x, z) { const L = len(x - u.x, z - u.z) || 1, dx = (x - u.x) / L, dz = (z - u.z) / L; for (let i = 0; i < 7; i++) lob(w, from(u), x + dx * (i - 2) * 4.2, z + dz * (i - 2) * 4.2, 1.6 + i * 0.42, { dmg: 105, kind: 'blast', aoe: 4, bld: 1.3 }) },
  holdline(w, u) { for (const e of friends(w, u, 14)) { boost(e, 'arm', 0.6, 8); e.stun = 0; e.root = 0; e.braceT = Math.max(e.braceT, 1) } w.emit('aura', { x: u.x, z: u.z, r: 14, a: 'hold' }) },
  spotter(w, u, x, z) { zone(w, u, 'flare', x, z, 14, 12); for (const e of friends(w, u, 16)) if (UNITS[e.t].atk && !UNITS[e.t].atk.melee) e.focusT = 240; w.emit('aura', { x: u.x, z: u.z, r: 16, a: 'eye' }) },
  bertha(w, u, x, z) { lob(w, from(u), x, z, 4, { dmg: 620, kind: 'blast', aoe: 11, bld: 1.4, big: 1 }); w.emit('bertha', { x, z }) },
  deploysentry(w, u, x, z) { const e = makeUnit(w, 'sentry', u.team, x, z, { life: 800, hd: u.hd }); e.hold = 1 },
  disrupt(w, u, x, z) { for (const e of enemies(w, x, z, 5, u.ally)) if (UNITS[e.t].arm === 'machine') e.stun = Math.max(e.stun, 120); else e.slowT = 60, e.slowV = 0.6; for (const b of w.s.blds) if (b.ally !== u.ally && !b.dead && gap(b, x, z) < 5) { b.cd = Math.max(b.cd, 120); b.rateT = 120; for (const q of b.q) q.left += 6; if (b.mod === 'gate') { b.mod = ''; for (const c of b.cells) w.g.gate[c] = 0; w.g.dirty = true } } w.emit('zap', { x, z, r: 5 }) },
  overheat(w, u) { for (const e of friends(w, u, 13)) { e.warm = 100; if (UNITS[e.t].arm === 'machine') { boost(e, 'fast', 1.4, 9); boost(e, 'rate', 0.7, 9); if (e.fuel >= 0) e.fuel = 100 } } w.emit('aura', { x: u.x, z: u.z, r: 13, a: 'heat' }) },
  minefield(w, u, x, z) { for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, r = i % 2 ? 8.5 : 4.5, cx = Math.floor((x + sin(a) * r) / CS), cz = Math.floor((z + cos(a) * r) / CS), c = cz * w.g.W + cx; if (w.m.kind[c] === LAND && !w.g.occ[c]) setupBuilding(w, 'mine', u.team, cx, cz, 0, true) } },
  warhorn(w, u) { for (const e of friends(w, u, 15)) { boost(e, 'fast', 1.25, 9); boost(e, 'dmg', 1.25, 9) } w.emit('aura', { x: u.x, z: u.z, r: 15, a: 'horn' }) },
  spear(w, u, x, z) { const L = len(x - u.x, z - u.z) || 1, dx = (x - u.x) / L, dz = (z - u.z) / L; let first = null, fd = 1e9; for (const e of w.near(u.x + dx * 11, u.z + dz * 11, 14, 2)) { if (e.ally === u.ally) continue; const f = (e.x - u.x) * dx + (e.z - u.z) * dz, c = Math.abs((e.x - u.x) * dz - (e.z - u.z) * dx); if (f > 0 && f < 23 && c < 1.6 + UNITS[e.t].r) { damage(w, e, 110, 'pierce', from(u)); if (f < fd) { fd = f; first = e } } } if (first && !first.dead) { first.stun = Math.max(first.stun, 50); push(w, first, u, 3) } w.emit('spear', { x: u.x, z: u.z, tx: u.x + dx * 22, tz: u.z + dz * 22 }) },
  scatter(w, u) { for (const e of friends(w, u, 14)) { boost(e, 'fast', 1.5, 5); boost(e, 'arm', 0.5, 5); e.root = 0; e.slowT = 0 } w.emit('aura', { x: u.x, z: u.z, r: 14, a: 'wind' }) },
  greathunt(w, u, x, z) { const a = headingOf(x - u.x, z - u.z), dx = cos(a), dz = -sin(a); for (let i = 0; i < 10; i++) { const e = makeUnit(w, 'spirit', u.team, u.x + dx * (i - 4.5) * 2.4, u.z + dz * (i - 4.5) * 2.4, { hd: a, life: 280 }); e.lanceT = 100; e.o = { k: 'amove', x: x + dx * (i - 4.5) * 2, z: z + dz * (i - 4.5) * 2 } } },
  veil(w, u) { for (const e of friends(w, u, 11)) { e.veil = 280; e.loud = 0 } w.emit('aura', { x: u.x, z: u.z, r: 11, a: 'veil' }) },
  icepath(w, u, x, z) { const g = w.g, cx = Math.floor(x / CS), cz = Math.floor(z / CS); for (const [dx, dz] of disc(9 / CS)) { const i = (cz + dz) * g.W + cx + dx; if (w.m.kind[i] === DEEP) { w.s.g.ice[i] = 100; g.dirty = true } } for (const e of enemies(w, x, z, 9, u.ally)) { e.slowT = 100; e.slowV = 0.5; e.warm = Math.max(0, e.warm - 40) } w.emit('nova', { x, z, r: 9 }) },
  snowstep(w, u, x, z) { w.emit('puff', { x: u.x, z: u.z }); hop(w, u, x, z); u.veil = 60; w.emit('puff', { x: u.x, z: u.z }) },
  callstorm(w, u, x, z) { zone(w, u, 'storm', x, z, 20, 20) },
  bloomburst(w, u, x, z) { burst(w, u, x, z, 10, 60) },
  brood(w, u) { for (let i = 0; i < 4; i++) makeUnit(w, 'nibblers', u.team, u.x + sin(i * 1.6) * 2.5, u.z + cos(i * 1.6) * 2.5, { life: 800, hd: u.hd }) },
  mend(w, u) { zone(w, u, 'mend', u.x, u.z, 14, 6, 0.055) },
  overgrow(w, u, x, z) { zone(w, u, 'roots', x, z, 13, 5, 24) },
  echoes(w, u) { for (let i = 0; i < 5; i++) { const a = u.hd + (i - 2) * 0.35, e = makeUnit(w, 'decoy', u.team, u.x + sin(a) * 2.5, u.z + cos(a) * 2.5, { hd: a, life: 360 }); e.o = { k: 'amove', x: clamp(u.x + sin(a) * 40, 8, w.g.W * CS - 8), z: clamp(u.z + cos(a) * 40, 8, w.g.H * CS - 8) } } },
  slip(w, u, x, z) { w.emit('dig', { x: u.x, z: u.z }); u.under = 16; u.exit = [x, z]; u.o = null; u.q.length = 0 },
  murk(w, u, x, z) { smoke(w, x, z, 9, 255); zone(w, u, 'murk', x, z, 9, 10) },
  puppet(w, u, x, z) { let n = 0; for (const e of enemies(w, x, z, 7, u.ally)) { const d = UNITS[e.t]; if (d.hero || d.boss || e.life > 0 || e.pack || n >= 5) continue; e.was = e.team; e.wasT = w.s.tick + 360; e.team = u.team; e.ally = u.ally; e.o = null; e.q.length = 0; e.tgt = 0; e.ax = e.x; e.az = e.z; if (e.perch) { const b = w.ent(e.perch); if (b) b.on = 0; e.perch = 0 } n++ } w.emit('puppet', { x, z, r: 7, n }); return n > 0 },
}
// Growth that lives without a Heart for a while.
function burst(w, u, x, z, r, secs) {
  const g = w.g, G = w.s.g, cx = Math.floor(x / CS), cz = Math.floor(z / CS); for (const [dx, dz] of disc(r / CS)) { const i = (cz + dz) * g.W + cx + dx; if (w.m.kind[i] === LAND && !G.fire[i]) { G.grow[i] = 100; G.gteam[i] = u.team + 1 } }
  zone(w, u, 'spring', x, z, r, secs); w.emit('bloomburst', { x, z, r })
}

// ---------------------------------------------------------------- giving the order
// Which ability a slot means for this unit, and whether it is ready.
export function abilityOf(w, u, slot) { const d = UNITS[u.t]; if (d.hero) { const k = HERO_ABILITIES[u.t][slot], T = w.s.teams[u.team]; return k && T.hero?.lv >= HERO_UNLOCK[slot] ? k : null } return slot === 0 ? d.ab ?? null : null }
export const waiting = (u, slot) => (u.abs ? u.abs[slot] : u.ab)
export function castOrder(w, u, o) {
  const k = abilityOf(w, u, o.slot), A = ABILITIES[k]; if (!A || waiting(u, o.slot) > 0) { next(w, u, o); return }
  if (A.aim !== 'none' && A.rng && len(o.x - u.x, o.z - u.z) > A.rng) { if (u.perch) { next(w, u, o); return } goTo(w, u, o.x, o.z, A.rng * 0.95); if (u.lost > 6) next(w, u, o); return }
  if (A.aim !== 'none') { u.hd = headingOf(o.x - u.x, o.z - u.z); u.aim = u.hd }
  const keep = u.o; next(w, u, null)
  if (CAST[k](w, u, o.x, o.z, A) === false) return
  if (keep && u.o === keep) u.o = null
  if (u.abs) u.abs[o.slot] = Math.round(A.cd * 20); else u.ab = Math.round(A.cd * 20)
  if (!['veil', 'burrow', 'snowstep', 'echoes', 'slip'].includes(k)) u.loud = Math.max(u.loud, 30)
  w.emit('cast', { id: u.id, ab: k, x: u.x, z: u.z, tx: o.x, tz: o.z, team: u.team, r: A.r ?? 0 })
}

// ---------------------------------------------------------------- units with something running
function trample(w, u, d) { // Ram and Stampede
  if (!u.ram) return; u.ram--; u.want = 0
  if (!u.o) { u.dx = sin(u.hd); u.dz = cos(u.hd); u.want = 1 }
  const x = u.x + sin(u.hd) * (d.r + 0.8), z = u.z + cos(u.hd) * (d.r + 0.8), c = w.g.cell(x, z), o = w.g.occ[c]
  if (w.s.g.tree[c]) { w.s.g.tree[c] = 0; w.g.dirty = true; w.g.ver++ }
  if (o) { const b = w.ent(o); if (b && b.ally !== u.ally) { damage(w, b, UNITS[u.t].f === 'drift' ? 55 : 48, 'crush', from(u)); u.vx *= 0.4; u.vz *= 0.4 } }
  if (u.ram % 6 === 0) for (const e of enemies(w, x, z, d.r + 0.6, u.ally)) { damage(w, e, 26, 'crush', from(u), { flat: 1 }); if (!UNITS[e.t].heavy) { push(w, e, u, 2.4); e.stun = Math.max(e.stun, 10) } }
}
function wallTick(w, u) { if (u.wallT > 0 && u.wallT % 10 === 0) for (const e of friends(w, u, 7)) { const f = (e.x - u.x) * sin(u.hd) + (e.z - u.z) * cos(u.hd); if (f < -0.3) e.behind = 12 } }
function boss(w, u) { if ((w.s.tick + u.id) % 20 === 0 && u.ab <= 0 && enemies(w, u.x, u.z, 14, u.ally).length > 2) { CAST[UNITS[u.t].ab](w, u); u.ab = ABILITIES[UNITS[u.t].ab].cd * 20; w.emit('cast', { id: u.id, ab: UNITS[u.t].ab, x: u.x, z: u.z, tx: u.x, tz: u.z, team: u.team }) } cold(w, u) }
function cold(w, u) { if ((w.s.tick + u.id) % 20 === 0) for (const e of enemies(w, u.x, u.z, 9, u.ally)) if (UNITS[e.t].chill > 0) { e.cold = 4; if (!w.s.g.heat[w.g.cell(e.x, e.z)]) e.warm = Math.max(0, e.warm - 5) } }
export const TICKERS = {
  crawler: trample, mammoth: trample, shield: wallTick, warden: cold, glacier: boss, widow: boss,
}

// ---------------------------------------------------------------- shells and bolts
export function tickShots(w) {
  const s = w.s; if (!s.shots.length) return; let done = 0
  for (const p of s.shots) {
    p.n++
    if (p.to) { const t = w.ent(p.to); if (t && !t.dead && !t.under) { p.tx = t.x; p.tz = t.z } else p.to = 0 }
    const k = p.n / p.N; p.x = p.ax + (p.tx - p.ax) * k; p.z = p.az + (p.tz - p.az) * k
    if (p.n < p.N) continue
    done = 1; p.dead = 1
    const src = { id: p.src, team: p.team, x: p.ax, z: p.az }, t = p.to ? w.ent(p.to) : null
    if (p.aoe) explode(w, p.tx, p.tz, p.aoe, p.dmg, p.kind, src, { bld: p.bld, slow: p.slow, flat: p.k === 'arc' })
    else if (t) { damage(w, t, p.dmg, p.kind, src, { bld: p.bld }); if (p.slow && !t.b) { t.slowT = 50; t.slowV = 1 - p.slow } w.emit('hit', { x: t.x, z: t.z, kind: p.kind }) }
  }
  if (done) s.shots = s.shots.filter((p) => !p.dead)
}

// ---------------------------------------------------------------- clouds and other areas, four times a second
export function tickZones(w) {
  const s = w.s, t = s.tick
  if (t % 5 === 0) for (const u of s.units) if (u.wasT && u.wasT <= t) { u.team = u.was; u.ally = s.teams[u.was].ally; u.wasT = 0; u.o = null; u.q.length = 0; u.tgt = 0 }
  if (!s.zones.length || t % 5 !== 0) return
  for (const z of s.zones) {
    const src = { id: z.src ?? 0, team: z.team, x: z.x, z: z.z }, foes = () => enemies(w, z.x, z.z, z.r, z.ally), mates = () => w.near(z.x, z.z, z.r, 2).filter((e) => e.ally === z.ally)
    if (z.k === 'fuse') { if (z.t <= t) { explode(w, z.x, z.z, 5.5, z.v, 'blast', src, { bld: 2.2, breaks: 100, bridge: 7, flat: 1 }) } continue }
    if (z.k === 'acid') for (const e of foes()) damage(w, e, z.v * 0.25, 'acid', src, { flat: 1 })
    else if (z.k === 'flames') for (const e of foes()) damage(w, e, z.v * 0.25, 'fire', src, { flat: 1 })
    else if (z.k === 'spore') { smoke(w, z.x, z.z, z.r * 0.8, 120); for (const e of foes()) { damage(w, e, z.v * 0.25, 'acid', src, { flat: 1 }); e.slowT = 10; e.slowV = 0.7 } }
    else if (z.k === 'smoke') smoke(w, z.x, z.z, z.r, 230)
    else if (z.k === 'murk') { smoke(w, z.x, z.z, z.r, 230); for (const e of mates()) e.veil = 12 }
    else if (z.k === 'whiteout') { for (const e of mates()) e.veil = 12; for (const e of foes()) { e.warm = Math.max(0, e.warm - 3 * UNITS[e.t].chill); e.slowT = 10; e.slowV = 0.75 } }
    else if (z.k === 'storm') { for (const e of foes()) { e.warm = Math.max(0, e.warm - 3.2); e.slowT = 10; e.slowV = 0.62; if (e.warm <= 0) damage(w, e, 6, 'frost', src, { flat: 1 }) } for (const e of mates()) e.veil = Math.max(e.veil, 8) }
    else if (z.k === 'mend') { for (const e of mates()) { const k = w.s.g.gteam[w.g.cell(e.x, e.z)] === z.team + 1 ? 2 : 1; e.hp = Math.min(e.mhp, e.hp + e.mhp * z.v * 0.25 * k) } }
    else if (z.k === 'roots') for (const e of foes()) { e.root = Math.max(e.root, 8); damage(w, e, z.v * 0.25, 'crush', src, { flat: 1 }) }
    else if (z.k === 'spring') { const g = w.g, cx = Math.floor(z.x / CS), cz = Math.floor(z.z / CS); if (t % 20 === 0 || t % 20 === 10) for (const [dx, dz] of disc(z.r / CS)) { const i = (cz + dz) * g.W + cx + dx; if (w.s.g.gteam[i] === z.team + 1 && w.s.g.grow[i] > 0) { w.s.g.fed[i] = 1; w.s.g.grow[i] = Math.min(100, w.s.g.grow[i] + 4) } } }
  }
  s.zones = s.zones.filter((z) => z.t > t)
}

// ---------------------------------------------------------------- avalanches
export function tickAvalanches(w) {
  const s = w.s
  if (s.tick % 20 === 0) for (const q of s.slabs) if (q.ready < 0) { q.ready += s.wx.k === 'blizzard' || s.wx.k === 'snow' ? 40 : 20; if (q.ready >= 0) q.ready = 1 }
  if (!s.slides.length) return
  const g = w.g
  for (const a of s.slides) {
    const m = w.m.slabs[a.n]; a.d += 0.85; const x = m.x + m.dx * a.d, z = m.z + m.dz * a.d, src = a.team >= 0 ? { id: 0, team: a.team, x, z } : null
    for (let k = -m.wid / 2; k <= m.wid / 2; k += CS * 0.8) { const i = g.cell(x - m.dz * k, z + m.dx * k); if (w.m.kind[i] === 1 || w.m.kind[i] === 4) continue; s.g.rubble[i] = 70; s.g.snow[i] = 100; s.g.fire[i] = 0; if (s.g.tree[i]) s.g.tree[i] = 0 }
    if (s.tick % 2 === 0) for (const u of [...w.near(x, z, m.wid / 2 + 2, 2)]) { const f = (u.x - x) * m.dx + (u.z - z) * m.dz, c = Math.abs((u.x - x) * m.dz - (u.z - z) * m.dx); if (Math.abs(f) < 3 && c < m.wid / 2 && !a.hit.includes(u.id)) { a.hit.push(u.id); damage(w, u, 260, 'crush', src?.team === u.team ? null : src, { flat: 1 }); if (!u.dead) { u.stun = Math.max(u.stun, 60); u.warm = Math.max(0, u.warm - 50); u.kx = m.dx * 5; u.kz = m.dz * 5 } } }
    for (const b of s.blds) if (!b.dead && gap(b, x, z) < m.wid / 2 && !a.hit.includes(b.id)) { const f = (b.x - x) * m.dx + (b.z - z) * m.dz; if (Math.abs(f) < 3) { a.hit.push(b.id); damage(w, b, 420, 'crush', src?.team === b.team ? null : src) } }
    for (const b of s.bridges) if (b.hp > 0 && len(b.x - x, b.z - z) < m.wid / 2) hurtBridge(w, b, 60)
    if (a.d >= m.len) { a.dead = 1; g.dirty = true }
  }
  if (s.tick % 10 === 0) g.dirty = true
  s.slides = s.slides.filter((a) => !a.dead)
}
export { crack, ignite, kill, fire }
