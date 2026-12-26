import { center, damage, detach, launch } from './combat.js'
import { applyElement } from './elements.js'
import { dist, distXZ, norm, sub } from './vec.js'

// Timed volumes: updrafts, gravity wells, rain, steam, decoys, Thornbloom turrets.
export function addZone(w, z) { const o = { id: w.nextId(), t: 0, r: 2, h: 8, acc: 0, ...z }; w.zones.push(o); w.emit('zone', { zone: o }); return o }

const inCol = (z, p, pad = 0) => distXZ(p, z.pos) < z.r + pad && p[1] > z.pos[1] - 1.5 && p[1] < z.pos[1] + z.h

export function tickZones(w, dt) {
  for (const z of w.zones) {
    z.t += dt; z.acc += dt
    const beat = z.acc >= 0.25
    if (beat) z.acc -= 0.25
    if (z.type === 'updraft') {
      for (const h of w.heroes) if (!h.dead && inCol(z, h.pos)) { h.vel[1] = Math.max(h.vel[1], Math.min(15, h.vel[1] + 70 * dt)); if (h.vel[1] < 3) h.vel[1] = 6; h.grounded = false; h.dj = true; h.slamming = false }
      for (const e of w.enemies) if (inCol(z, e.pos) && !e.def.boss) { if (!e.air) launch(w, e, [0, 11, 0]); else if (e.vel[1] < 7) e.vel[1] += 45 * dt }
    } else if (z.type === 'gravity') {
      for (const e of w.enemies) {
        const c = center(e), d = dist(c, z.pos)
        if (d > z.r || e.def.boss) continue
        const n = norm(sub(z.pos, c)), pull = 30 * (1 - d / z.r * 0.6) / e.def.mass
        if (!e.air) { detach(e); e.air = true; e.vel = [0, 2, 0] }
        for (let a = 0; a < 3; a++) e.vel[a] = e.vel[a] * Math.exp(-3 * dt) + n[a] * pull * dt * 3
        e.vel[1] += 24 * dt
        if (beat) damage(w, e, 5, { aoe: true, tower: z.tower })
      }
    } else if (z.type === 'rain') {
      if (beat) {
        w.surfaces.paint(z.pos, z.r, 'water', 5)
        for (const e of w.enemies) if (inCol(z, e.pos)) applyElement(w, e, 'water', 1, { hero: z.hero })
        if (z.thunder && Math.floor(z.t / 1.2) !== Math.floor((z.t - 0.25) / 1.2)) {
          const c = w.enemies.filter((e) => inCol(z, e.pos))
          if (c.length) { const e = w.rng.pick(c); w.emit('bolt', { a: [e.pos[0], e.pos[1] + 14, e.pos[2]], b: center(e) }); damage(w, e, 45, { hero: z.hero, el: 'shock', aoe: true }) }
        }
      }
    } else if (z.type === 'steam') {
      if (beat) for (const e of w.enemies) if (inCol(z, e.pos)) e.st.blind = Math.max(e.st.blind, 0.6)
    } else if (z.type === 'spores') {
      z.cd = (z.cd ?? 0) - dt
      if (z.cd <= 0) { const e = w.enemiesNear(z.pos, 9)[0]; if (e) { z.cd = 0.7; w.shoot({ kind: 'thornshot', pos: [z.pos[0], z.pos[1] + 1, z.pos[2]], vel: sub(center(e), z.pos).map((v) => v * 3), dmg: 14, owner: 'tower', r: 0.15, life: 1.5 }) } }
    }
    if (z.t >= z.life) { z.dead = true; if (z.onEnd) z.onEnd(w, z) }
  }
  w.zones = w.zones.filter((z) => !z.dead)
}
