import { expect, test } from 'vitest'
import l1 from '../src/levels/l1.js'
import l3 from '../src/levels/l3.js'
import { IDLE, World } from '../src/sim/world.js'

// Both of these once left a monster walking or jumping on the spot for good, inside a locked fight.
const chase = (level, type, from, to, s) => {
  const w = new World({ level, seed: 1 }), n = w.nav.find(...to, 8, 3), at = [n.x, n.y, n.z]
  w.enemies = []; for (const a of w.level.arenas) a.state = 2
  const e = w.add(type, from, { awake: true }); let near = Infinity
  for (let i = 0; i < s * 120; i++) { Object.assign(w.player, { pos: [...at], vel: [0, 0, 0], hp: 100 }); w.step(IDLE); w.events.length = 0; near = Math.min(near, Math.hypot(e.pos[0] - at[0], e.pos[1] - at[1], e.pos[2] - at[2])) }
  return near
}
test('a monster gets past the side of a staircase that is a hair too high', () => { expect(chase(l1, 'penitent', [-1.451, -13, -34.5], [10.1, -10, -43.6], 9)).toBeLessThan(3) })
test('monsters can leap onto a ledge while touching its wall', () => { for (const t of ['ratchet', 'penitent', 'martyr']) expect(chase(l3, t, [51.5, 40, 1.5], [56.5, 44.4, -5.5], 7)).toBeLessThan(5) })
