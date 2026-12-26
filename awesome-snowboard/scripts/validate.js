// The bot rides every piste, natural line, jump and rail. Fails if something can't be ridden. Usage: npm run validate [route...]
import { loadWorld } from '../tests/helpers.js'
import { Brain, parkHits } from '../src/sim/ai.js'
import { WINCHES } from '../src/world/features.js'
const only = process.argv.slice(2).filter((a) => a !== '-v'), verbose = process.argv.includes('-v'); let bad = 0
const ride = (w, r, max) => { const ev = []; let t = 0, far = 0, top = 0, sum = 0; while (!r.brain.done && t < max) { w.tick(); t += 1 / 240; sum += r.speed / 240; top = Math.max(top, r.speed); far = Math.max(far, r.brain.off ?? 0); for (const e of r.events) if (['crash', 'trick', 'rail', 'land', 'reset'].includes(e.type)) ev.push({ ...e, at: t }); r.events.length = 0; if (r.brain.stuck > 6) break } return { ev, t, far, top, avg: sum / t, done: r.brain.done } }
const heads = loadWorld().head
for (const [id, route] of Object.entries(heads.routes)) {
  if (only.length && !only.includes(id)) continue; const w = loadWorld(), L = route.line, r = w.add({ x: L[1][0], z: L[1][1], yaw: Math.atan2(L[4][0] - L[1][0], L[4][1] - L[1][1]) }); new Brain(r, { line: L, speed: route.groomed ? 15 : 12, swing: route.groomed ? 6 : 2 }, 3)
  const o = ride(w, r, Math.max(640, (L.length * 8) / 6)), cr = o.ev.filter((e) => e.type === 'crash'), ok = o.done && cr.length <= (route.groomed ? 1 : 4); if (!ok) bad++
  console.log(ok ? 'ok  ' : 'FAIL', id.padEnd(10), `${(L.length * 8 / 1000).toFixed(1)} km in ${o.t.toFixed(0)}s, avg ${o.avg.toFixed(1)} top ${o.top.toFixed(1)} m/s, crashes ${cr.length}, strayed ${o.far.toFixed(0)}m, reached ${r.brain.i}/${L.length}${o.done ? '' : ` stuck at (${r.p[0].toFixed(0)},${r.p[2].toFixed(0)}) ${r.mode} v${r.speed.toFixed(1)} sink ${r.sink.toFixed(2)}`}`, cr.map((e) => `${e.why}@${e.at.toFixed(0)}s(${e.x.toFixed(0)},${e.z.toFixed(0)})`).join('; '))
}
const P = heads.park
for (const lane of ['jumps', 'rails']) {
  if (only.length && !only.includes(lane)) continue; const w = loadWorld(), hits = parkHits(w, lane), x = hits[0].x, line = []; for (let z = -8; z < 640; z += 8) line.push([x, P.z + z]); const r = w.add({ x, z: P.z - 8, yaw: 0 }); new Brain(r, { line, speed: 12, swing: 0, hits }, 5)
  const o = ride(w, r, 160), jumps = o.ev.filter((e) => e.type === 'land' && e.air.time > 0.5), rails = o.ev.filter((e) => e.type === 'rail'), cr = o.ev.filter((e) => e.type === 'crash')
  if (lane === 'jumps') w.features.jumps.forEach((j) => { const e = jumps.find((q) => q.z > j.z + j.ramp && q.z < j.z + j.ramp + j.table + j.land + 16), need = j.z + j.ramp + j.table, ok = e && e.z > need - 1.5 && e.z < need + j.land + 4; if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', 'jump', j.name.padEnd(7), e ? `landed ${(e.z - need).toFixed(1)}m past the deck, ${e.air.time.toFixed(2)}s, ${e.air.dist.toFixed(1)}m, impact ${e.k.toFixed(1)}, clean ${e.clean.toFixed(2)}` : 'never landed near it') })
  else { const n = w.rails.list.filter((q) => q.zone === 'park').length, ok = rails.length >= n; if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', `park rails: ${rails.length} of ${n} ridden`, o.ev.filter((e) => e.rail).map((e) => `${e.name} ${e.dist.toFixed(0)}m`).join(', ')) } if (cr.length) console.log('     crashes', cr.map((e) => `${e.why} z+${(e.z - P.z).toFixed(0)}`).join('; ')); if (verbose) for (const e of o.ev) console.log('      ', e.at.toFixed(1), e.type, e.name ?? e.why ?? e.kind ?? '', 'z+' + (e.z - P.z).toFixed(0))
}
// the other ways through the park: each wooded ridge into its kicker, and the side hits on the left bank
if (!only.length || only.includes('lines')) for (const j of loadWorld().features.lines) {
  let best = null; for (const v of [7, 9, 11]) { const w = loadWorld(), back = j.kind === 'ridge' ? 60 : 18, x = j.x - j.ux * back, z = j.z - j.uz * back, r = w.add({ x, z, yaw: Math.atan2(j.ux, j.uz) }); r.spawn(x, z, Math.atan2(j.ux, j.uz), v); new Brain(r, { line: [0, 1, 2, 3, 4, 5].map((k) => [x + j.ux * k * 20, z + j.uz * k * 20]), speed: v, swing: 0 }, 2); const o = ride(w, r, 14), l = o.ev.find((e) => e.type === 'land' && e.air.from?.name === j.name && e.air.time > 0.4); if (l && !o.ev.some((e) => e.type === 'crash') && (!best || l.air.time > best.air.time)) best = { ...l, v } }
  if (!best) bad++; console.log(best ? 'ok  ' : 'FAIL', j.kind.padEnd(5), j.name.padEnd(14), best ? `${best.air.time.toFixed(2)}s, ${best.air.dist.toFixed(1)}m at ${best.v} m/s, clean ${best.clean.toFixed(2)}` : 'never got clean air from it')
}
// village: every handrail and ledge from a rolling start above it, and the terrace winch onto its rail
if (!only.length || only.includes('street')) {
  const all = loadWorld().rails.list.filter((q) => q.zone === 'village'), miss = [], go = (q, v, lead, side) => {
    const w = loadWorld(), a = q.pts[0], b = q.pts[1], l = Math.hypot(b[0] - a[0], b[2] - a[2]), ux = (b[0] - a[0]) / l, uz = (b[2] - a[2]) / l, back = 11, r = w.add({ x: a[0] - ux * back + uz * side, z: a[2] - uz * back - ux * side, yaw: Math.atan2(ux, uz), seed: 4 }); r.spawn(a[0] - ux * back + uz * side, a[2] - uz * back - ux * side, Math.atan2(ux, uz), v)
    for (let i = 0; i < 240 * 4; i++) { const d = (a[0] - r.p[0]) * ux + (a[2] - r.p[2]) * uz; r.input.point = 0.3; r.input.crouch = d > lead ? 1 : 0; w.tick(); if (r.events.some((e) => e.type === 'rail')) return true; r.events.length = 0 } return false
  }
  for (const q of all) { let ok = false; for (const v of [6, 7.5, 9]) for (const lead of [1, 1.8, 2.6]) for (const side of [0, 0.4, -0.4]) ok ||= go(q, v, lead, side); if (!ok) miss.push(`${q.kind} at ${q.pts[0].map((n) => n.toFixed(0))}`) }
  let hooked = 0; const W = WINCHES[0]; for (const lead of [0, 0.1, 0.2, 0.3]) { const w = loadWorld(), r = w.add({ x: W.from[0], z: W.from[1], yaw: Math.PI / 2, seed: 3 }); r.spawn(W.from[0], W.from[1], Math.PI / 2, 0); r.tow = { x: W.to[0], z: W.to[1], speed: W.speed, id: W.id, from: W.from }; let off = 0; for (let i = 0; i < 240 * 12; i++) { if (!r.tow) off += 1 / 240; r.input.crouch = off <= lead ? 1 : 0; w.tick(); if (r.events.some((e) => e.type === 'rail')) { hooked++; break } r.events.length = 0 } }
  if (miss.length || !hooked) bad++; console.log(miss.length || !hooked ? 'FAIL' : 'ok  ', `village: ${all.length - miss.length} of ${all.length} rails and ledges reachable, winch rail caught with ${hooked} of 4 timings`, miss.join('; '))
}
if (bad) { console.log(bad, 'problems'); process.exitCode = 1 } else console.log('everything on the mountain can be ridden')
