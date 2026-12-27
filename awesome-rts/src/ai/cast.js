// When a computer player uses which ability. Each entry looks at one unit and answers with nothing, true, or a place.
import { ABILITIES, HERO_ABILITIES, HERO_UNLOCK } from '../content/abilities.js'
import { BUILDINGS } from '../content/buildings.js'
import { UNITS } from '../content/units.js'
import { run } from '../sim/commands.js'
import { len } from '../sim/num.js'

const TRY = {
  brace: (q) => q.close(16).some((u) => UNITS[u.t].cav) || (q.close(14).length > 2 && !q.u.want), shieldwall: (q) => q.close(9).length > 1, firewall: (q) => q.crowd(3), barrage: (q) => q.crowd(3) ?? q.building(38), smoke: (q) => q.u.hp < q.u.mhp * 0.45 && q.here(),
  ram: (q) => q.close(9).length > 2 || q.building(6), frenzy: (q) => q.close(6).length > 1, lance: (q) => { const f = q.close(17); return f.length > 0 && !f.some((u) => u.braceT > 0) && q.close(5).length === 0 }, firearrows: (q) => q.close(18).length > 1 || q.building(18), snaretoss: (q) => q.crowd(2), whiteout: (q) => q.close(18).length > 3 && q.crowd(2), stampede: (q) => q.close(9).length > 2 || q.building(7),
  leap: (q) => q.far(4.5, 10.5), acidpool: (q) => q.crowd(2), gorge: (q) => q.hurt(9) > 2, sporecloud: (q) => q.crowd(3), quake: (q) => q.close(7).length > 2, plant: (q) => q.friends(9) > 4 && q.C.w.s.g.gteam[q.C.w.g.cell(q.u.x, q.u.z)] !== q.C.T.id + 1 && q.close(24).length > 1, flare: (q) => q.u.foeT > 40 && !q.close(20).length && q.here(),
  creeping: (q) => q.crowd(3), holdline: (q) => q.friends(14) > 3 && q.close(20).length > 2, spotter: (q) => q.friends(14) > 3 && q.close(26).length > 2 && q.crowd(2), bertha: (q) => q.crowd(6) ?? (q.C.army.length > 7 && q.building(70)),
  deploysentry: (q) => q.close(17).length > 1 && q.ahead(4), disrupt: (q) => q.crowd(2, (u) => UNITS[u.t].arm === 'machine') ?? q.gun(14), overheat: (q) => q.friends(13, (u) => UNITS[u.t].arm === 'machine') > 1 && q.close(20).length > 2, minefield: (q) => q.close(22).length > 4 && q.crowd(3),
  warhorn: (q) => q.friends(15) > 3 && q.close(16).length > 2, spear: (q) => q.far(3, 20), scatter: (q) => q.C.A.st === 'back' && q.friends(14) > 2 && q.close(16).length > 2, greathunt: (q) => q.crowd(5), veil: (q) => q.friends(11) > 5 && q.C.A.st === 'attack' && q.close(30).length > 2, icepath: (q) => q.crowd(4), snowstep: (q) => q.flee(18), callstorm: (q) => q.crowd(5),
  bloomburst: (q) => q.friends(12) > 3 && q.close(18).length > 2 && q.C.w.s.g.gteam[q.C.w.g.cell(q.u.x, q.u.z)] !== q.C.T.id + 1 && q.here(), brood: (q) => q.close(14).length > 1, mend: (q) => q.hurt(14) > 3, overgrow: (q) => q.crowd(5), echoes: (q) => q.close(20).length > 2, slip: (q) => q.flee(24), murk: (q) => q.close(18).length > 3 && q.friends(9) > 2 && q.here(), puppet: (q) => q.crowd(4),
}
function eye(C, u, A) {
  const { w, T } = C, foes = C.foes.filter((e) => e.t !== 'decoy' && Math.abs(e.x - u.x) < 72 && Math.abs(e.z - u.z) < 72), at = (r) => foes.filter((e) => len(e.x - u.x, e.z - u.z) - UNITS[e.t].r < r), reach = A.rng ?? 12
  return {
    C, u, close: at, here: () => ({ x: u.x, z: u.z }),
    friends: (r, f) => C.army.filter((e) => len(e.x - u.x, e.z - u.z) < r && (!f || f(e))).length, hurt: (r) => C.army.filter((e) => e.hp < e.mhp * 0.72 && len(e.x - u.x, e.z - u.z) < r).length,
    crowd(n, f) { let best = null, bn = n - 0.5; const l = f ? foes.filter(f) : foes; for (const e of l) { if (len(e.x - u.x, e.z - u.z) > reach) continue; let k = 0; for (const o of l) if (len(o.x - e.x, o.z - e.z) < (A.r ?? 4)) k += Math.max(1, UNITS[o.t].pop * 0.6); if (k > bn) { bn = k; best = e } } return best ? { x: best.x, z: best.z } : null },
    far: (a, b) => { const e = foes.find((o) => { const d = len(o.x - u.x, o.z - u.z); return d > a && d < b }); return e ? { x: e.x, z: e.z } : null },
    building: (r) => { const b = C.known.find((e) => len(e.x - u.x, e.z - u.z) < Math.min(r, reach + 2) && !BUILDINGS[e.t].trap); return b ? { x: b.x, z: b.z } : null }, gun: (r) => { const b = C.known.find((e) => BUILDINGS[e.t].atk && len(e.x - u.x, e.z - u.z) < r); return b ? { x: b.x, z: b.z } : null },
    ahead: (d) => { const e = foes[0]; if (!e) return null; const L = len(e.x - u.x, e.z - u.z) || 1; return { x: u.x + ((e.x - u.x) / L) * d, z: u.z + ((e.z - u.z) / L) * d } },
    flee: (d) => { if (u.hp > u.mhp * 0.33 || u.foeT < 20) return null; const L = len(C.home.x - u.x, C.home.z - u.z) || 1, k = Math.min(1, d / L), c = w.g.nearest(w.g.cell(u.x + (C.home.x - u.x) * k, u.z + (C.home.z - u.z) * k), 0, T.ally, 6); return c < 0 ? null : { x: w.g.cx(c), z: w.g.cz(c) } },
  }
}
export function tryAbilities(C, most) {
  const { w, T } = C; let n = most; if (!C.foes.length && !C.known.length) return
  const cast = (u, k, slot) => { const A = ABILITIES[k], f = TRY[k]; if (!f) return false; const r = f(eye(C, u, A)); if (!r) return false; const at = A.aim === 'none' ? { x: u.x, z: u.z } : r === true ? null : r; if (!at) return false; run(w, { p: T.id, k: 'cast', ids: [u.id], slot, x: at.x, z: at.z }); n--; return true }
  const H = T.hero && w.ent(T.hero.id); if (H && !H.dead && !H.under && H.o?.k !== 'cast') for (let i = 3; i >= 0 && n > 0; i--) if (H.abs[i] <= 0 && T.hero.lv >= HERO_UNLOCK[i] && cast(H, HERO_ABILITIES[H.t][i], i)) break
  const start = C.army.length ? w.s.tick % C.army.length : 0
  for (let i = 0; i < C.army.length && n > 0; i++) { const u = C.army[(start + i) % C.army.length], k = UNITS[u.t].ab; if (!k || u.ab > 0 || u.o?.k === 'cast' || u.stun > 0 || (u.foeT <= 0 && !u.tgt)) continue; cast(u, k, 0) }
}
