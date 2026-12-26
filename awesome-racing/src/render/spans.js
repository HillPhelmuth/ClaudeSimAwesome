// Concrete bridges, built from where the survey says the deck and the ground are. Shapes follow the 1930s open-spandrel arches of the coast road.
import { clamp, lerp } from '../sim/noise.js'

export function buildBridge(T, b, B, TONE) {
  const f = {}, C = TONE.concrete, deck = (s) => T.roadHeight(T.wrap(s), 0), at = (s, d, y) => { const w = T.wrap(s), L = T.a.line, i = Math.floor(w) * 4; T.frame(w, f); return [L[i] + f.tx * (w % 1) + f.nx * d, y, L[i + 1] + f.tz * (w % 1) + f.nz * d] }
  const half = (s) => Math.max(T.half(s, 1), T.half(s, -1)) + 0.85, ground = (s, d) => { const p = at(s, d, 0); return T.landHeight(p[0], p[2]) }
  // a straight member between two stations, w wide across the road and t deep
  const beam = (s0, y0, s1, y1, d, w, t0, t1, trace = true) => { const k = (s, y, u, v) => at(s, d + u * w, y + v), a = [k(s0, y0, 1, t0), k(s0, y0, -1, t0), k(s0, y0, -1, -t0), k(s0, y0, 1, -t0)], c = [k(s1, y1, 1, t1), k(s1, y1, -1, t1), k(s1, y1, -1, -t1), k(s1, y1, 1, -t1)]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; B.quad(a[i], c[i], c[j], a[j], C, [s0, y0 * (i % 2), s1, y0 * (i % 2) + 2], trace) } }
  const column = (s, d, y0, y1, a, c, tone = C, trace = true) => { if (y1 - y0 < 0.3) return; const p = at(s, d, (y0 + y1) / 2), x = [f.nx * a, 0, f.nz * a], z = [f.tx * c, 0, f.tz * c]; B.box(p, x, [0, (y1 - y0) / 2, 0], z, tone, trace) }
  // deck: a slab with an overhang, and the kerb the parapet stands on
  for (let s = b.s0; s < b.s1; s += 4) {
    const e = Math.min(b.s1, s + 4), h0 = half(s), h1 = half(e), y0 = deck(s), y1 = deck(e), P = (q, h, d, y) => at(q, d * h, (q === s ? y0 : y1) + y), n = T.half(s, 1) + 0.3, m = T.half(s, -1) + 0.3
    for (const k of [1, -1]) { const c = (a, z) => (k > 0 ? a : z), lo = -0.55; B.quad(P(c(e, s), c(h1, h0), k, lo), P(c(s, e), c(h0, h1), k, lo), P(c(s, e), c(h0, h1), k, 0.12), P(c(e, s), c(h1, h0), k, 0.12), C, [s, 0, e, 0.7]); const i = k > 0 ? n : m; const q = [at(s, k * i, y0 + 0.12), at(e, k * i, y1 + 0.12), P(e, h1, k, 0.12), P(s, h0, k, 0.12)]; if (k > 0) q.reverse(); B.quad(...q, C, [s, 0, e, 0.5], false); const r = [at(s, k * i, y0 - 0.05), at(e, k * i, y1 - 0.05), at(e, k * i, y1 + 0.12), at(s, k * i, y0 + 0.12)]; if (k < 0) r.reverse(); B.quad(...r, C, [s, 0, e, 0.2], false) }
    B.quad(P(s, h0, 1, -0.55), P(e, h1, 1, -0.55), P(e, h1, -1, -0.55), P(s, h0, -1, -0.55), C, [s, 0, e, 8])
  }
  let low = 1e9, mid = (b.s0 + b.s1) / 2; for (let s = b.s0 + 5; s < b.s1 - 5; s++) { const g = ground(s, 0); if (g < low) { low = g; mid = s } }
  const ribs = [1, -1].map((k) => k * (half(mid) - 1.55)), bent = (s, top) => { for (const d of ribs) column(s, d, ground(s, d) - 1.5, top, 0.5, 0.42); const g = Math.max(...ribs.map((d) => ground(s, d))); column(s, 0, top - 0.7, top, half(s) - 1.6, 0.3); for (let y = top - 14; y > g + 6; y -= 13) column(s, 0, y - 0.45, y + 0.45, half(s) - 1.6, 0.26) }
  if (b.kind === 'arch') {
    // the arch stands over the creek, with a heavy pier at each foot
    const span = Math.min(b.span, b.s1 - b.s0 - 24), c = clamp(mid, b.s0 + span / 2 + 10, b.s1 - span / 2 - 10), a0 = c - span / 2, a1 = c + span / 2, crown = Math.min(deck(a0), deck(a1), deck(c)) - 1.9, rise = Math.min(b.rise, crown - Math.max(low + 4, Math.min(ground(a0, 0), ground(a1, 0)) - 2)), rib = (s) => crown - rise * ((2 * (s - c)) / span) ** 2, thick = (s) => lerp(0.75, 1.4, Math.abs((2 * (s - c)) / span))
    const N = 28; for (let i = 0; i < N; i++) { const s = lerp(a0, a1, i / N), e = lerp(a0, a1, (i + 1) / N); for (const d of ribs) beam(s, rib(s), e, rib(e), d, 0.72, thick(s), thick(e)) }
    const cols = Math.round(span / 7.5); for (let i = 1; i < cols; i++) { const s = lerp(a0, a1, i / cols), top = deck(s) - 0.55, y = rib(s) + thick(s) * 0.7; if (top - y > 0.8) { for (const d of ribs) column(s, d, y, top, 0.42, 0.34); column(s, 0, top - 0.65, top, half(s) - 1.5, 0.26) } column(s, 0, rib(s) - 0.5, rib(s) + 0.5, half(s) - 1.6, 0.3) }
    for (const s of [a0 - 1.6, a1 + 1.6]) { const g = Math.min(ground(s, ribs[0]), ground(s, ribs[1]), ground(s, 0)) - 2, t = deck(s) - 0.55; for (const d of ribs) column(s, d, g, t, 1.15, 2.1); column(s, 0, g, t, half(s) - 1.9, 1.35); for (const k of [1, -1]) column(s, k * (half(s) - 0.15), t - 1.5, deck(s) + 1.3, 0.42, 1.5) }
    for (let s = a0 - 13; s > b.s0 + 5; s -= 11.5) bent(s, deck(s) - 0.55); for (let s = a1 + 13; s < b.s1 - 5; s += 11.5) bent(s, deck(s) - 0.55)
  } else {
    for (const d of [-1, 0, 1].map((k) => k * (half(mid) - 1.6))) for (let s = b.s0; s < b.s1; s += 4) { const e = Math.min(b.s1, s + 4); beam(s, deck(s) - 1.05, e, deck(e) - 1.05, d, 0.26, 0.55, 0.55) }
    const n = Math.max(1, Math.round((b.s1 - b.s0) / b.span)); for (let i = 1; i < n; i++) { const s = lerp(b.s0, b.s1, i / n), g = Math.min(ground(s, 0), ground(s, ribs[0]), ground(s, ribs[1])) - 1.5; column(s, 0, g, deck(s) - 1.5, half(s) - 0.9, 0.4) }
  }
  for (const s of [b.s0 + 0.6, b.s1 - 0.6]) { const g = Math.min(ground(s, 0), ground(s, half(s) - 0.6), ground(s, 0.6 - half(s))) - 1.5; column(s, 0, g, deck(s) - 0.5, half(s) - 0.1, 0.6) } // abutments
}
