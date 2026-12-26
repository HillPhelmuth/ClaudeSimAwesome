import { mapById } from '../src/maps/index.js'
import { World } from '../src/sim/world.js'
import { spawnEnemy } from '../src/sim/enemies.js'
import { makeTower } from '../src/sim/towers.js'
import { TOWERS } from '../src/content/towers.js'

export const world = (o = {}) => { const w = new World({ map: mapById(o.map ?? 'gate'), seed: o.seed ?? 1, heroes: [{ cls: o.cls ?? 'ranger', items: o.items ?? [] }] }); w.scrap = 5000; return w }
// Combat with an empty queue and one far enemy, so the wave never ends on its own.
export const arena = (o = {}) => { const w = world(o); w.command(0, { type: 'ready' }); w.queue.length = 0; w.queue.push({ t: 1e9, type: 'grunt', spawn: 'N' }); w.heroes[0].pos = [0, 0, 6]; w.god = true; return w }
export const foe = (w, type, pos, o = {}) => { const e = spawnEnemy(w, type, 'N', { pos }); e.spawnT = 0; if (o.hold !== false) e.st.root = 99; return e }
export const tower = (w, type, pos, n = [0, 1, 0], extra = {}) => makeTower(w, { type, pos, n, parts: TOWERS[type].parts ?? null, ...extra })
export const run = (w, s, input) => { for (let i = 0; i < Math.round(s * 60); i++) w.step([typeof input === 'function' ? input(i) : input]) }
export const events = (w, type) => w.events.filter((e) => e.type_ === type)
export const look = (h, p) => { const d = [p[0] - h.pos[0], p[1] - h.pos[1] - 1.5, p[2] - h.pos[2]], l = Math.hypot(...d); return { mx: 0, mz: 0, yaw: Math.atan2(-d[0], -d[2]), pitch: Math.asin(d[1] / l) } }
