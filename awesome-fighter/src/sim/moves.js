// Turns the readable move lists in src/data into the exact integers the simulation runs on.
// Advantage is authored directly: hit: 4 means the attacker recovers four frames before the defender.
import { GUARD, KD, SUB } from './state.js'

export const RANK = { L: 1, M: 2, H: 3, cmd: 3, sp: 4, su: 5, sys: 9, th: 9 }
const LV = {
  L: { stop: 8, push: 5.2, chip: 0, j: 2 }, M: { stop: 11, push: 6.6, chip: 0, j: 3 }, H: { stop: 14, push: 8, chip: 0, j: 4 },
  cmd: { stop: 12, push: 6.6, chip: 0, j: 3 }, sp: { stop: 12, push: 7.5, chip: 12, j: 3 }, su: { stop: 18, push: 8, chip: 20, j: 2 }, sys: { stop: 12, push: 9, chip: 0, j: 0 }, th: { stop: 10, push: 0, chip: 0, j: 0 },
}
const sub = (v) => Math.round((v ?? 0) * SUB)
const GUARDS = { mid: GUARD.MID, low: GUARD.LOW, high: GUARD.HIGH, throw: GUARD.THROW, none: GUARD.NONE }

function hitOf(h, m, base) {
  const lv = LV[h.lv ?? m.kind] ?? LV.M, at = h.at ?? m.s, to = h.to ?? (h.at ? h.at + 1 : m.s + m.a - 1), left = m.total - at + 1, air = m.air
  // jumping attacks have no fixed end, so they give plain stun instead of advantage
  const hstun = Math.max(1, air && !m.total0 ? (h.stun ?? 18) : left + (h.hit ?? 2)), bstun = Math.max(1, air && !m.total0 ? (h.bstun ?? 13) : left + (h.blk ?? -4))
  return {
    at, to, dmg: h.d ?? 40, stop: h.stop ?? lv.stop, hstun, bstun, onHit: h.hit ?? 2, onBlock: h.blk ?? -4, guard: GUARDS[h.g ?? (air ? 'high' : 'mid')], push: sub(h.push ?? lv.push), chip: h.chip ?? lv.chip,
    lx: sub(h.up ? (h.up[0] ?? 2) : 0), ly: sub(h.up ? h.up[1] : 0), launch: h.up ? 1 : 0, kd: h.kd === 'hard' ? KD.HARD : h.kd || h.up ? KD.SOFT : KD.NONE, j: h.j ?? lv.j, wb: h.wb ? 1 : 0, gb: h.gb ? 1 : 0, crumple: h.crumple ?? 0,
    reel: h.reel === 'low' ? 1 : h.reel === 'body' ? 2 : 0, cine: h.cine ?? null, lv: h.lv ?? m.kind, fx: h.fx ?? base.fx ?? 'blunt', unpar: h.unpar ? 1 : 0, pull: sub(h.pull), minScale: m.kind === 'su' ? 45 : 20,
  }
}
function moveOf(name, d, base) {
  const m = { name, label: d.label ?? name, kind: d.kind ?? 'sp', s: d.s ?? 0, a: d.a ?? 0, r: d.r ?? 0, air: !!d.air, total0: d.total ?? 0, part: d.part ?? 'hn' }
  m.total = d.total ?? Math.max(1, m.s - 1 + m.a + m.r); if (m.air && !d.total) m.total = 90
  m.hits = (d.hits ?? (d.hit ? [d.hit] : [])).map((h, id) => ({ ...hitOf(h, m, base), id })); if (m.hits.length > 30) throw new Error(`${name}: too many hits`)
  m.vel = (d.vel ?? []).map(([f, x, y]) => [f, x == null ? null : sub(x), y == null ? null : sub(y)]); m.shots = (d.shot ? [].concat(d.shot) : []).map((p) => ({ at: p.at ?? d.s, kind: p.kind, x: sub(p.x), y: sub(p.y), vx: p.vx == null ? null : sub(p.vx), vy: p.vy == null ? null : sub(p.vy) }))
  m.inv = d.inv ?? null; m.tinv = d.tinv ?? null; m.armor = d.armor ?? null; m.cost = d.cost ?? 0; m.freeze = d.freeze ?? 0; m.land = d.land ?? (m.air ? 4 : 0); m.grav = d.grav == null ? null : sub(d.grav); m.jc = !!d.jc; m.stance = d.stance ?? 0
  m.cant = d.can ? new Set(d.can) : null; m.next = d.next ?? null; m.counter = d.counter ?? null; m.grab = d.grab ? { range: sub(d.grab.range), to: d.grab.to, air: !!d.grab.air } : null; m.keepAir = !!d.keepAir; m.drift = !!d.drift; m.through = !!d.through; m.crouch = !!d.crouch; m.warp = d.warp ?? null; m.shotCap = d.shotCap ?? 0; m.cancelAt = d.cancelAt ?? 0; m.note = d.note ?? ''
  if (d.script) { const S = d.script; m.total = S.dur; m.script = { dur: S.dur, tech: S.tech ?? 0, vic: S.vic.map((v) => [v[0], sub(v[1]), sub(v[2]), v[3] ?? 0, v[4] ?? 'reelB']), hits: S.hits.map((h) => ({ at: h[0], dmg: h[1], stop: h[2] ?? 8, fx: h[3] ?? base.fx ?? 'blunt' })), rel: S.rel, vx: sub(S.out[0]), vy: sub(S.out[1]), kd: S.kd === 'soft' ? KD.SOFT : KD.HARD, wb: S.wb ? 1 : 0 } }
  return m
}
const merge = (a, b) => { const o = { ...a, ...b }; if (b.hit && a.hit) o.hit = { ...a.hit, ...b.hit }; if (b.hits) delete o.hit; if (b.shot && a.shot && !Array.isArray(a.shot) && !Array.isArray(b.shot)) o.shot = { ...a.shot, ...b.shot }; delete o.ex; return o }

export function compile(def, system) {
  const src = { ...system, ...def.moves }, list = [], ix = {}
  const add = (n, d) => { const m = moveOf(n, d, def); m.ix = list.length; ix[n] = m.ix; list.push(m) }
  for (const [n, d] of Object.entries(src)) { add(n, d); if (d.ex) add(`${n}+`, merge(d, { cost: 50, label: `${d.label} EX`, ...d.ex })) }
  const st = def.stats, stats = { hp: st.hp, walkF: sub(st.walkF), walkB: sub(st.walkB), dashT: st.dash[0], dashV: sub(st.dash[1]), bdashT: st.bdash[0], bdashV: sub(st.bdash[1]), jy: sub(st.jump[0]), jx: sub(st.jump[1]), g: sub(st.jump[2]), prej: st.prej ?? 4, half: sub(st.push[0]), tall: sub(st.push[1]), airActs: st.airActs ?? 0, adashV: sub(st.airDash ?? 0), weight: st.weight ?? 100, throwRange: sub(st.throwRange ?? 74), dmg: st.dmg ?? 100, dash2: st.run ? 1 : 0 }
  const shots = {}, shotList = []; for (const [n, p] of Object.entries(def.shots ?? {})) {
    const m = { s: 1, a: 1, total: 1, kind: p.kind ?? 'sp', air: true }, h = { ...hitOf({ g: 'mid', ...p.hit, stun: p.hit.stun ?? 22, bstun: p.hit.bstun ?? 17 }, m, def), cine: -1 }
    shots[n] = shotList.length; shotList.push({ name: n, ix: shotList.length, w: sub(p.w), h: sub(p.h), vx: sub(p.vx), vy: sub(p.vy), ay: sub(p.ay), life: p.life ?? 120, hits: p.hits ?? 1, gap: p.gap ?? 8, wake: p.wake ?? 0, bounce: p.bounce ? 1 : 0, home: sub(p.home), sway: sub(p.sway), sinkT: p.sink?.[0] ?? 0, sinkV: sub(p.sink?.[1]), slow: p.slow ?? 100, hp: p.hp ?? p.hits ?? 1, boom: p.boom ?? null, solid: p.solid ?? 1, trig: sub(p.trig), hit: h, cap: p.cap ?? 0 })
  }
  for (const m of list) for (const p of m.shots) { if (shots[p.kind] == null) throw new Error(`${def.id} ${m.name}: no projectile ${p.kind}`); p.ix = shots[p.kind] }
  for (const m of list) { for (const h of m.hits) if (h.cine) { if (ix[h.cine] == null) throw new Error(`${def.id} ${m.name}: no script ${h.cine}`); h.cine = ix[h.cine] } else h.cine = -1; if (m.grab) m.grab.ix = ix[m.grab.to]; if (m.counter) m.counter = { from: m.counter[0], to: m.counter[1], ix: ix[m.counter[2]] } }
  return { id: def.id, stats, list, ix, shots: shotList, auto: (def.auto ?? ['5L', '5M', '5H', '6S']).map((n) => ix[n]), autoT: def.autoT ? def.autoT.map((n) => ix[n]) : null, stances: def.stances ?? 1 }
}
