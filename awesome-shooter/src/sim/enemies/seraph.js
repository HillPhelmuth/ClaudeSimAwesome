import { bodyMid, damage, toWorld } from '../anatomy.js'
import { clamp, dist, norm, rotY, sub } from '../vec.js'
import { aimPoint, begin, chase, gap, lead, look, lost, lostWing, strike } from './common.js'

// Seraph: circles above you and throws fans of fire, then stoops. Take a wing and it is just another thing on the floor.
export default (kill) => ({
  name: 'Seraph', hp: 130, r: 0.6, h: 1.7, fly: true, gibAt: 45, turn: 7, bound: 1.9,
  parts: { torso: { at: [0, 0.9, 0], r: 0.42 }, head: { at: [0, 1.45, 0.14], r: 0.24, hp: 40, mult: 2, armor: 2 }, wingL: { at: [-0.95, 1.1, -0.15], r: 0.46, hp: 34, armor: 2 }, wingR: { at: [0.95, 1.1, -0.15], r: 0.46, hp: 34, armor: 2 } },
  acts: {
    fan: { wind: 0.55, dur: 1, rest: [1.3, 2.4], fire: (w, e) => { const o = toWorld(e, [0, 0.9, 0.7]), d = lead(w, o, e.target, 21, 0.5), n = lostWing(e) ? 3 : 5; for (let i = 0; i < n; i++) w.shoot({ kind: 'orb', owner: e, pos: [...o], vel: rotY(d, (i - (n - 1) / 2) * 0.17).map((v) => v * 21), dmg: 9, r: 0.22, life: 5, knock: 3 }) } },
    stoop: {
      wind: 0.6, dur: 1.75, cost: 2, lock: 0.95, rest: [1.6, 2.8], fire: (w, e) => { const q = norm(sub(aimPoint(e.target, w), bodyMid(e))); e.mem.dive = q; e.mem.hit = false },
      during: (w, e) => {
        const q = e.mem.dive, c = e.act
        if (!q || !c.fired) { e.want = [0, 0]; e.wantY = 1.5; return }
        const k = c.t < 1.25; e.want = [q[0] * (k ? 21 : 6), q[2] * (k ? 21 : 6)]; e.wantY = k ? q[1] * 21 : 7; if (k) { e.vel[0] += (e.want[0] - e.vel[0]) * 0.2; e.vel[1] += (e.wantY - e.vel[1]) * 0.2; e.vel[2] += (e.want[1] - e.vel[2]) * 0.2 }
        const t = e.target, p = aimPoint(t, w)
        if (!e.mem.hit && dist(p, bodyMid(e)) < e.r + 0.9) { e.mem.hit = true; if (t === w.player) { if (w.hurt(15, { from: bodyMid(e), src: e, kind: 'melee' })) { t.vel[0] += q[0] * 12; t.vel[2] += q[2] * 12 } } else damage(w, t, 40, { src: e, dir: q, pos: p, kind: 'melee', knock: 10 }); w.emit('strike', { pos: p }) }
      },
    },
    peck: { wind: 0.4, dur: 0.85, fire: (w, e) => strike(w, e, 2, 9) },
  },
  lost(w, e, part, o) { if (part === 'head') { if (!e.dead) { e.hp = 0; kill(w, e, { ...o, knock: 4 }) } } else { w.director.release(e); e.stun = Math.max(e.stun, 0.9); e.mem.fell = true } },
  landed(w, e, fall) { if (e.mem.fell && fall < -7) { e.mem.fell = false; damage(w, e, 30, { src: 'player', kind: 'fall', dist: dist(e.pos, w.player.pos) }) } },
  think(w, e) {
    const t = e.target, g = gap(e), p = aimPoint(t, w)
    if (lostWing(e)) { if (g < 2 && e.see) { look(w, e); if (e.cool <= 0) begin(w, e, 'peck') } else if (e.see && e.cool <= 0 && g < 25 && !lost(e, 'head') && begin(w, e, 'fan')) return; else chase(w, e, 4.2); return }
    e.mem.dive = null
    if (e.see && e.cool <= 0 && g < 38 && begin(w, e, g < 20 && w.rng.next() < 0.35 ? 'stoop' : 'fan')) return
    look(w, e)
    if (e.see) {
      e.sideT -= w.edt; if (e.sideT <= 0) { e.sideT = w.rng.range(1.5, 3.5); e.side *= w.rng.next() < 0.5 ? -1 : 1 }
      const q = sub(e.pos, p), L = Math.hypot(q[0], q[2]) || 1, k = clamp((13 - L) / 6, -1, 1), x = -q[2] / L * e.side + q[0] / L * k, z = q[0] / L * e.side + q[2] / L * k, l = Math.hypot(x, z) || 1
      e.want = [x / l * 7.5, z / l * 7.5]; e.wantY = clamp((p[1] + 5 + Math.sin(w.time * 1.3 + e.id) * 1.4 - e.pos[1]) * 1.6, -6, 6)
    } else {
      // No sight of you: follow the walkers' way, a few metres up.
      e.pathT -= w.edt; if (e.pathT <= 0) { e.pathT = 0.2; const D = w.field(t), n = w.nav.find(e.pos[0], e.pos[1], e.pos[2], 14, 4); e.path = D && n ? w.nav.steer(D, n, [e.pos[0], n.y, e.pos[2]]) : null }
      const s = e.path?.node; if (s) { const q = [s.x - e.pos[0], s.z - e.pos[2]], L = Math.hypot(...q) || 1; e.want = [q[0] / L * 8, q[1] / L * 8]; e.wantY = clamp((s.y + 2.4 - e.pos[1]) * 2, -7, 7) } else { e.want = [0, 0]; e.wantY = 0 }
    }
  },
})
