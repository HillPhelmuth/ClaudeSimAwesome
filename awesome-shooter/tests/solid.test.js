import { expect, test } from 'vitest'
import { LEVELS } from '../src/levels/index.js'
import { Rng } from '../src/sim/vec.js'
import { DT, World } from '../src/sim/world.js'
import { cmd } from './helpers.js'

// Run, jump and dash about at random in every level. The body must never end up inside anything solid.
test.each(LEVELS.map((l) => [l.name, l]))('nobody sinks into the walls: %s', (_, level) => {
  const w = new World({ level, seed: 1 }), p = w.player, rng = new Rng(7), nodes = w.nav.nodes, bad = []
  w.enemies.length = 0; for (const a of w.level.arenas) a.state = 2
  for (const m of w.level.movers) m.on = true
  for (let run = 0; run < 90 && bad.length < 5; run++) {
    const n = nodes[Math.floor(rng.next() * nodes.length)]; p.pos = [n.x, n.y + 0.02, n.z]; p.prev = [...p.pos]; p.vel = [0, 0, 0]; let yaw = rng.range(0, 6.28), mx = 0
    if (w.coll.boxBlocked(p.pos[0] - 0.4, p.pos[1] + 0.05, p.pos[2] - 0.4, p.pos[0] + 0.4, p.pos[1] + 1.7, p.pos[2] + 0.4)) continue
    for (let i = 0; i < 4 / DT; i++) {
      if (rng.next() < 0.02) { yaw = rng.range(0, 6.28); mx = Math.round(rng.range(-1, 1)) }
      p.hp = 100; w.step(cmd({ mz: 1, mx, yaw, jumpP: rng.next() < 0.012, dashP: rng.next() < 0.006 })); w.events.length = 0; w.enemies.length = 0
      const [x, y, z] = p.pos, q = 0.36
      if (!p.dead && w.coll.boxBlocked(x - q, y + 0.12, z - q, x + q, y + 1.6, z + q, (s) => !s.dynamic || (s.mover && s.mover !== 'crusher'))) { bad.push([run, i, x.toFixed(2), y.toFixed(2), z.toFixed(2)].join(' ')); break }
    }
  }
  expect(bad).toEqual([])
}, 60000)

// Falling while pressing against a wall once left you hanging at the seam between two of its blocks.
test.each(LEVELS.map((l) => [l.name, l]))('nobody hangs in the air on a wall: %s', (_, level) => {
  const w = new World({ level, seed: 1 }), p = w.player, rng = new Rng(3), nodes = w.nav.nodes, bad = []
  w.enemies.length = 0; for (const a of w.level.arenas) a.state = 2
  for (let run = 0; run < 160 && bad.length < 5; run++) {
    // Start high above some floor and hold one direction all the way down.
    const n = nodes[Math.floor(rng.next() * nodes.length)], y = n.y + rng.range(3, 14), yaw = Math.floor(rng.next() * 4) * Math.PI / 2 + rng.range(-0.3, 0.3)
    if (w.coll.boxBlocked(n.x - 0.4, n.y + 0.1, n.z - 0.4, n.x + 0.4, y + 1.8, n.z + 0.4)) continue
    Object.assign(p, { pos: [n.x, y, n.z], prev: [n.x, y, n.z], vel: [0, 0, 0], grounded: false, hook: null }); let hung = 0
    for (let i = 0; i < 2.5 / DT; i++) { const was = p.pos[1]; p.hp = 100; w.step(cmd({ mz: 1, yaw })); w.events.length = 0; w.enemies.length = 0; hung = !p.grounded && p.vel[1] < -4 && Math.abs(p.pos[1] - was) < 0.005 ? hung + 1 : 0; if (hung > 24) { bad.push(p.pos.map((v) => v.toFixed(2)).join()); break } }
  }
  expect(bad).toEqual([])
})
test('the seam that caught the bot in the Bell Shaft lets go', () => {
  const w = new World({ level: LEVELS[2], seed: 1 }), p = w.player
  w.enemies.length = 0; Object.assign(p, { pos: [23.6, 27.5, -19.2], prev: [23.6, 27.5, -19.2], vel: [13, -46, 0], grounded: false })
  for (let i = 0; i < 3 / DT; i++) w.step(cmd({ mz: 1, yaw: -Math.PI / 2 }))
  expect(p.pos[1]).toBeLessThan(12)
})
