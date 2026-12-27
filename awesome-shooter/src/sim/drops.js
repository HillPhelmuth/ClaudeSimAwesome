import { AMMO_MAX, WEAPONS } from './weapons.js'

// Loose drops fly to you when you are near and fade after a few seconds, so the reward is where the fight is.
const LIFE = 8, NEAR = 7.5
export const HP = 5, AP = 5
function drop(w, kind, pos, n) {
  for (let i = 0; i < n && w.drops.length < 90; i++) { const a = w.rng.range(0, 6.28), s = w.rng.range(2, 6); w.drops.push({ kind, pos: [...pos], prev: [...pos], vel: [Math.cos(a) * s, w.rng.range(4, 8), Math.sin(a) * s], t: 0, id: w.id++ }) }
}
export const dropHealth = (w, pos, n) => { const low = w.player.hp < 35 ? 1.6 : 1; drop(w, 'hp', pos, Math.round(n * low * w.diff.drops)) }
export const dropArmor = (w, pos, n) => drop(w, 'armor', pos, Math.max(1, Math.round(n * w.diff.drops)))
export const dropAmmo = (w, pos, n) => drop(w, 'ammo', pos, Math.round(n * w.diff.drops))

// One pack holds a slice of ammo for every weapon you carry.
export function giveAmmo(p, share) { let any = false; for (let i = 2; i < WEAPONS.length; i++) { if (!p.owned.includes(i) || (i === 6 && share < 0.4)) continue; const m = p.ammoMax(i); if (p.ammo[i] < m) { p.ammo[i] = Math.min(m, p.ammo[i] + Math.max(1, Math.round(AMMO_MAX[i] * share))); any = true } } return any }
export function giveHealth(p, n, over = false) { const m = over ? 200 : p.maxHp; if (p.hp >= m) return false; p.hp = Math.min(m, p.hp + n); return true }
export function giveArmor(p, n) { if (p.armor >= p.maxArmor) return false; p.armor = Math.min(p.maxArmor, p.armor + n); return true }

export function stepDrops(w, dt) {
  const p = w.player, c = [p.pos[0], p.pos[1] + 0.9, p.pos[2]]
  for (const d of w.drops) {
    d.t += dt; d.prev = [...d.pos]
    const q = [c[0] - d.pos[0], c[1] - d.pos[1], c[2] - d.pos[2]], L = Math.hypot(...q), near = NEAR * (p.has('magnet') ? 1.8 : 1)
    const want = d.kind === 'hp' ? p.hp < p.maxHp : d.kind === 'armor' ? p.armor < p.maxArmor : true
    if (d.t > 0.35 && L < near && !p.dead && want) {
      const s = 13 + 26 * (1 - L / near) + Math.hypot(...p.vel) * 0.6
      d.vel = q.map((v) => v / (L || 1) * s); for (let a = 0; a < 3; a++) d.pos[a] += d.vel[a] * dt
      if (L < 1.1) { d.gone = true; if (d.kind === 'hp') giveHealth(p, HP); else if (d.kind === 'armor') giveArmor(p, AP); else giveAmmo(p, 0.07); w.emit('grab', { kind: d.kind }) }
      continue
    }
    if (d.rest) { if (d.t > LIFE) d.gone = true; continue }
    d.vel[1] -= 26 * dt
    const v = Math.hypot(...d.vel) * dt
    if (v > 1e-5) {
      const n = d.vel.map((x) => x * dt / v), h = w.coll.raycast(d.pos, n, v + 0.15)
      if (h) { const k = d.vel[0] * h.normal[0] + d.vel[1] * h.normal[1] + d.vel[2] * h.normal[2]; for (let a = 0; a < 3; a++) d.vel[a] = (d.vel[a] - 1.4 * k * h.normal[a]) * 0.6; if (h.normal[1] > 0.6 && Math.abs(d.vel[1]) < 1.5) d.rest = true } else for (let a = 0; a < 3; a++) d.pos[a] += d.vel[a] * dt
    }
    if (d.t > LIFE || d.pos[1] < w.level.killY) d.gone = true
  }
  w.drops = w.drops.filter((d) => !d.gone)
}
