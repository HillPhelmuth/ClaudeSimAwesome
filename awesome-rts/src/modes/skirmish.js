// Win by destroying every main building, or by holding more heat vents until the other side's resolve runs out.
import { recount } from '../sim/build.js'

export const RESOLVE = 500, NIGHT = 15 * 60, DRAIN = 0.18
export const skirmish = {
  start(w) { Object.assign(w.s.mode, { resolve: [RESOLVE, RESOLVE], night: 0 }) },
  tick(w) {
    const s = w.s, M = s.mode; if (s.tick % 20 !== 13) return
    if (!M.night && w.time >= NIGHT) { M.night = 1; w.emit('night', {}) }
    const held = [0, 0]; for (const v of s.vents) if (v.own >= 0) held[v.own]++
    const lead = held[0] - held[1]; if (lead) { const side = lead > 0 ? 1 : 0, was = M.resolve[side]; M.resolve[side] = Math.max(0, was - Math.abs(lead) * DRAIN * (M.night ? 2.5 : 1)); if (was > 100 && M.resolve[side] <= 100) w.emit('wavering', { ally: side }) }
    recount(w)
    for (const T of s.teams) if (!T.out && ((T.alive <= 0 && !s.blds.some((b) => b.team === T.id && !b.dead && !b.trap && !w.def(b).wall && w.def(b).hq)) || T.quit)) fall(w, T)
    const up = [0, 1].map((a) => s.teams.some((T) => T.ally === a && !T.out) && M.resolve[a] > 0)
    if (up[0] && up[1]) return
    s.over = 1; s.winner = up[0] ? 0 : up[1] ? 1 : -1; w.emit('over', { winner: s.winner, why: M.resolve.some((r) => r <= 0) ? 'resolve' : s.teams.some((T) => T.quit && T.ally !== s.winner) ? 'quit' : 'razed' })
  },
}
export function fall(w, T) { T.out = 1; w.emit('fallen', { team: T.id }); for (const u of w.s.units) if (u.team === T.id) { u.o = null; u.q.length = 0 } }
