import yard from '../src/levels/yard.js'
import { DT, World } from '../src/sim/world.js'

export const world = (o = {}) => { const w = new World({ level: o.level ?? yard, seed: o.seed ?? 1, difficulty: o.difficulty ?? 'normal' }); w.player.owned = [1, 2, 3, 4, 5, 6]; w.player.ammo = [0, Infinity, 24, 220, 24, 16, 4]; return w }
export const cmd = (o = {}) => ({ mx: 0, mz: 0, yaw: 0, pitch: 0, ...o })
export const run = (w, s, c) => { for (let i = 0; i < Math.round(s / DT); i++) w.step(typeof c === 'function' ? cmd(c(i, i * DT)) : cmd(c)) }
export const at = (w, x, y, z) => { const p = w.player; p.pos = [x, y, z]; p.prev = [x, y, z]; p.vel = [0, 0, 0]; run(w, 0.05); return p }
export const speed = (p) => Math.hypot(p.vel[0], p.vel[2])
export const events = (w, t) => w.events.filter((e) => e.type_ === t)
export const face = (w, to) => { const e = w.player.eye(), d = to.map((v, a) => v - e[a]), l = Math.hypot(...d); return { yaw: Math.atan2(-d[0], -d[2]), pitch: Math.asin(d[1] / l) } }
// A monster that stands still and does nothing.
export const dummy = (w, type, pos, o = {}) => { const e = w.add(type, pos, { awake: true, ...o }); e.stun = 1e9; return e }
