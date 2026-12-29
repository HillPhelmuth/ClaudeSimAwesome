// Shifts every baked lying-up place a few metres to where a man lying down really sees what matters there.
import { Solids } from '../sim/solids.js'

const up = (s, h) => [s.p[0], s.p[1] + h, s.p[2]]
// the points worth seeing at each site
export function keys(T, plots, site) {
  const P = plots[site]; if (site === 'mill') return [up(P.spots.balcony[0], 1.4), up(P.spots.balcony[1], 1.4), up(P.spots.back[0], 1.4), up(P.spots.porch[0], 1.3), up(P.spots.yard[1], 1.2), up(P.spots.yard[3], 1.2), up(P.spots.truck[0], 1.2)]
  if (site === 'village') return [P.at(-13, 1.3, -2.4), P.at(4.2, 1.3, 3.8), up(P.spots.radio[0], 1.2), up(P.spots.yard[6], 1.3), up(P.spots.yard[3], 1.3), up(P.spots.yard[1], 1.3), up(P.spots.gun[0], 1.3)]
  if (site === 'battery') return [...P.spots.muzzle.map((s) => up(s, -0.45)), up(P.spots.ammo[0], 0.8)]; if (site === 'bridge') return [-34, -17, 0, 17, 34].map((u) => [T.bridge.at[0] + u * T.bridge.dir[0], T.bridge.deck + 1.4, T.bridge.at[1] + u * T.bridge.dir[1]]).concat([up(P.spots.post[1], 1.3)])
  const c = T.head.sites[site].at; return Array.from({ length: 9 }, (_, i) => { const a = i * 2.4, r = i * 9, x = c[0] + Math.cos(a) * r, z = c[1] + Math.sin(a) * r; return [x, T.height(x, z) + 0.8, z] })
}
export function settle(T, plots) {
  if (plots.range) { const s = plots.range.spots.shoot[0].p; T.mown = plots.plates.plates.map((q) => ({ a: [s[0], s[1] + 0.35, s[2]], b: q.c })) } // the range keeps its lanes cut
  const S = new Solids(); for (const p of Object.values(plots)) for (const s of p.list) S.add(s); const K = {}
  for (const h of T.head.hides) {
    const k = (K[h.see] ??= keys(T, plots, h.see)), n0 = h.from ?? (h.from = [...h.at]); let best = null
    for (let i = 0; i < 170; i++) { const a = i * 2.39996, r = 1.7 * Math.sqrt(i), x = n0[0] + Math.cos(a) * r, z = n0[1] + Math.sin(a) * r, y = T.height(x, z), e = [x, y + 0.3, z], n = T.normal(x, z), lean = Math.hypot(n[0], n[2]); if (lean > 0.5 || !T.inside(x, z, 20)) continue; let s = 0; for (const p of k) if (T.sees(e, p, 0.05)) s += S.clear(e, p) ? 1 : 0.6; const sc = s / k.length - r * 0.006 - Math.max(0, lean - 0.22) * 0.8; if (!best || sc > best.sc) best = { sc, at: [x, z], y, clear: s / k.length }; if (i === 0 && s === k.length && lean < 0.25) break }
    if (best) { h.at = best.at; h.y = best.y; h.clear = best.clear }
  } return T.head.hides
}
