import { bodyMid, damage, toWorld } from '../anatomy.js'
import { norm } from '../vec.js'
import { summon } from './bellfounder.js'
import { aimPoint, begin, gap, lead, lob, lost, targetVel } from './common.js'

// The Mother Engine: rooted in the floor, armed on four sides. After each sweep of her beam she vents, and the
// shutters over her heart stand open. Every arm you take off is an attack she no longer has.
export const venting = (e) => (e.mem.open ?? 0) > 0
export const BEAM_Y = 0.85
const flat = (a) => [-Math.sin(a), 0, -Math.cos(a)]
export default (kill) => ({
  name: 'The Mother Engine', hp: 9200, r: 3.2, h: 11, big: true, heavy: true, boss: true, fixed: true, calm: true, gibAt: 1, turn: 1.7, painAt: 9, bound: 8,
  parts: {
    torso: { at: [0, 5.4, 0], r: 2.5 }, skirt: { at: [0, 2.1, 0], r: 3.3, mult: 0.7 }, head: { at: [0, 9.3, 0.5], r: 1.25, mult: 1.6 }, heart: { at: [0, 5.7, 2.1], r: 0.95, mult: 2.4, weak: true },
    armR: { at: [3.9, 7.2, 0.6], r: 1, hp: 420, armor: 10 }, armL: { at: [-3.9, 7.2, 0.6], r: 1, hp: 420, armor: 10 }, gunR: { at: [3.7, 4.1, 1.2], r: 0.95, hp: 380, armor: 10 }, gunL: { at: [-3.7, 4.1, 1.2], r: 0.95, hp: 380, armor: 10 },
  },
  guard: (w, e, d, o) => (o.part === 'heart' && !venting(e) ? d * 0.3 : d),
  acts: {
    fan: { wind: 0.75, dur: 2, shots: 4, every: 0.3, rest: [0.5, 1], fire: (w, e, i) => { const id = i % 2 ? 'gunL' : 'gunR', g = lost(e, id) ? (id === 'gunL' ? 'gunR' : 'gunL') : id, o = toWorld(e, [g === 'gunR' ? 3.7 : -3.7, 4.1, 2.6]), d = lead(w, o, e.target, 21, 0.4), n = 5 + e.phase; for (let k = 0; k < n; k++) { const a = (k - (n - 1) / 2) * 0.13, c = Math.cos(a), s = Math.sin(a); w.shoot({ kind: 'orb', owner: e, pos: o, vel: [(d[0] * c + d[2] * s) * 21, d[1] * 21, (d[2] * c - d[0] * s) * 21], dmg: 11, r: 0.32, life: 5, knock: 4 }) } } },
    mortar: { wind: 0.9, dur: 2.2, shots: 6, every: 0.2, rest: [0.6, 1.1], fire: (w, e, i) => { const id = i % 2 ? 'armL' : 'armR', g = lost(e, id) ? (id === 'armL' ? 'armR' : 'armL') : id, o = toWorld(e, [g === 'armR' ? 3.9 : -3.9, 8.6, 1.4]), t = e.target, v = targetVel(t), a = w.rng.range(0, 6.28), R = i % 3 === 0 ? 0 : w.rng.range(2, 8), to = [t.pos[0] + v[0] * 0.7 + Math.cos(a) * R, t.pos[1], t.pos[2] + v[2] * 0.7 + Math.sin(a) * R]; w.shoot({ kind: 'lob', owner: e, pos: o, vel: lob(w, o, to, 24, 5), grav: 24, dmg: 14, r: 0.42, life: 6, pool: { r: 3, t: 5.5, dmg: 8, type: 'mother', owner: e } }) } },
    // A beam just above the floor goes once round the room. Jump it. More phases, more spokes.
    sweep: {
      wind: 1.15, dur: 5.4, rest: [3.4, 3.8], start: (w, e) => { const p = e.target.pos; e.mem.beam = { a: Math.atan2(-(p[0] - e.pos[0]), -(p[2] - e.pos[2])) + 1.1 * (e.mem.dir = w.rng.next() < 0.5 ? 1 : -1), n: 1 + e.phase, hot: 0, hitT: 0 } }, fire: (w, e) => w.emit('beam', { pos: bodyMid(e) }),
      during: (w, e, dt) => {
        const b = e.mem.beam, t = e.act.t, p = w.player
        if (!b) return
        b.hot = t < 1.15 ? 0 : t > 5.1 ? 0 : 1; b.k = t / 1.15; b.hitT -= dt
        if (!b.hot) return
        const was = b.a; b.a -= e.mem.dir * dt * (1.55 + e.phase * 0.12)
        const swept = (q, r) => { const dx = q[0] - e.pos[0], dz = q[2] - e.pos[2], L = Math.hypot(dx, dz); if (L < 3) return false; for (let k = 0; k < b.n; k++) for (const a of [was, b.a]) { const f = flat(a + k / b.n * Math.PI * 2), along = dx * f[0] + dz * f[2]; if (along > 0 && Math.abs(dx * f[2] - dz * f[0]) < r + 0.25) return true } return false }
        const low = (y) => Math.abs(y - e.pos[1]) < BEAM_Y + 0.15
        if (b.hitT <= 0 && !p.dead && low(p.pos[1]) && swept(p.pos, p.r)) { b.hitT = 0.8; if (w.hurt(20, { from: bodyMid(e), src: e, kind: 'beam' })) { p.vel[1] = 9; p.grounded = false; p.launched = 0.2 } }
        for (const q of w.enemies) if (q !== e && !q.dead && !q.ghost && low(q.pos[1]) && w.time - (q.beamT ?? -9) > 1 && swept(q.pos, q.r)) { q.beamT = w.time; damage(w, q, 80, { src: null, kind: 'env', dir: [0, 1, 0], knock: 8 }) }
      },
    },
    toll: { wind: 0.8, dur: 2.6, shots: 3, every: 0.55, rest: [0.6, 1.1], fire: (w, e, i) => { if (i > e.phase) return; w.level.shock([...e.pos], { owner: e, max: 27, speed: 15, dmg: 16, r: 3 }) } },
    wall: { wind: 0.8, dur: 1.9, shots: 2, every: 0.6, rest: [0.6, 1.1], fire: (w, e, i) => { const n = 30, gapAt = w.rng.int(n), a0 = i * 0.1; for (let k = 0; k < n; k++) { if ((k - gapAt + n) % n < 4) continue; const f = flat(a0 + k / n * Math.PI * 2); w.shoot({ kind: 'orb', owner: e, pos: [e.pos[0] + f[0] * 4.4, e.pos[1] + 1.05, e.pos[2] + f[2] * 4.4], vel: f.map((v) => v * 12), dmg: 12, r: 0.34, life: 4, knock: 5 }) } } },
    // Too close for too long: she breathes out.
    push: { wind: 0.6, dur: 1, cost: 0, rest: [0.3, 0.6], fire: (w, e) => { const p = w.player, d = [p.pos[0] - e.pos[0], 0, p.pos[2] - e.pos[2]], L = Math.hypot(d[0], d[2]); w.emit('explode', { pos: [e.pos[0], e.pos[1] + 1.5, e.pos[2]], r: 7, look: 'pink' }); if (L < 8.5) { const n = norm(d); w.hurt(10, { from: bodyMid(e), src: e, kind: 'melee' }); p.vel = [n[0] * 27, 11, n[2] * 27]; p.grounded = false; p.launched = 0.3 } } },
  },
  lost(w, e, part) { w.director.release(e); e.mem.open = 3.2; e.cool = 3.2; e.mem.beam = null; w.emit('vent', { e, pos: toWorld(e, e.def.parts[part].at) }) },
  tick(w, e, dt) {
    const m = e.mem, p = e.hp < e.max * 0.33 ? 2 : e.hp < e.max * 0.67 ? 1 : 0
    if (e.act?.name !== 'sweep' && m.beam) { m.beam = null; m.open = 3.2; w.emit('vent', { e, pos: bodyMid(e) }) }
    m.open = Math.max(0, (m.open ?? 0) - dt); m.helpT = (m.helpT ?? 14) - dt
    if (p > e.phase) { e.phase = p; w.director.release(e); m.beam = null; m.open = 3.5; e.cool = 3.2; m.helpT = 20; w.emit('phase', { e, n: p, pos: bodyMid(e) }); summon(w, e, p === 1 ? ['penitent', 'penitent', 'penitent', 'cantor', 'cantor', 'martyr'] : ['ratchet', 'ratchet', 'penitent', 'penitent', 'penitent', 'martyr', 'martyr', 'seraph'], 15) }
    // Never let you run out of things to live off.
    if (m.helpT <= 0) { m.helpT = 17; if (w.enemies.filter((q) => q.minion && !q.dead).length < 4) summon(w, e, ['penitent', 'penitent', 'penitent', e.phase ? 'ratchet' : 'penitent'], 15) }
  },
  died: (w) => { for (const q of w.enemies) if (q.minion && !q.dead) kill(w, q, { src: null, kind: 'env', dir: [0, 1, 0] }) },
  think(w, e) {
    const a = aimPoint(e.target, w); e.face = Math.atan2(-(a[0] - e.pos[0]), -(a[2] - e.pos[2]))
    if (e.cool > 0 || venting(e)) return
    if (gap(e) < 6.5) { e.mem.near = (e.mem.near ?? 0) + w.edt; if (e.mem.near > 1.6) { e.mem.near = 0; if (begin(w, e, 'push')) return } } else e.mem.near = 0
    const list = [], n = (e.mem.n = (e.mem.n ?? 0) + 1)
    if (!(lost(e, 'gunL') && lost(e, 'gunR'))) list.push('fan', 'fan')
    if (!(lost(e, 'armL') && lost(e, 'armR'))) list.push('mortar')
    list.push('toll', 'wall')
    if (e.mem.since >= 3) { if (begin(w, e, 'sweep')) e.mem.since = 0; return }
    let pick = list[w.rng.int(list.length)]; if (pick === e.mem.last) pick = list[(n + 1) % list.length]
    if (begin(w, e, pick)) { e.mem.last = pick; e.mem.since = (e.mem.since ?? 0) + 1 }
  },
})
