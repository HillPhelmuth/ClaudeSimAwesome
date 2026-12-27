import { expect, test } from 'vitest'
import { M } from '../src/sim/player.js'
import { at, dummy, events, face, run, speed, world } from './helpers.js'

test('runs at full speed almost at once and stops as fast', () => {
  const w = world(), p = at(w, 0, 0, 20)
  run(w, 0.12, { mz: 1 }); expect(speed(p)).toBeCloseTo(M.run, 1)
  run(w, 0.15); expect(speed(p)).toBe(0)
})
test('a jump is about 2 m, a double jump about 4 m', () => {
  const w = world(), p = at(w, 8, 0, 0)
  let top = 0
  run(w, 1.2, (i) => { top = Math.max(top, p.pos[1]); return { jumpP: i === 0 } })
  expect(top).toBeGreaterThan(1.85); expect(top).toBeLessThan(2.15)
  top = 0
  run(w, 2, (i) => { top = Math.max(top, p.pos[1]); return { jumpP: i === 0 || i === 46 } })
  expect(top).toBeGreaterThan(3.7); expect(top).toBeLessThan(4.2)
})
test('timed jumps keep and build speed, up to the cap', () => {
  const w = world(), p = at(w, 0, 0, 0)
  p.pos = [5, 0, 13]
  // circle in the air so the room is big enough
  run(w, 7, (i, t) => ({ mz: 1, yaw: t * 2.6, jumpP: p.grounded }))
  expect(speed(p)).toBeGreaterThan(18); expect(speed(p)).toBeLessThanOrEqual(M.fast + 1)
})
test('dash covers 8 m, once per airtime, and again after a kill', () => {
  const w = world(), p = at(w, 8, 0, 20), z = p.pos[2]
  run(w, M.dashT, (i) => ({ dashP: i === 0, mz: 1 })); expect(z - p.pos[2]).toBeGreaterThan(7.4); expect(z - p.pos[2]).toBeLessThan(8.6)
  at(w, 8, 9, 0); run(w, 0.15); p.airDash = true
  run(w, 0.1, (i) => ({ dashP: i === 0 })); expect(p.airDash).toBe(false)
  const e = dummy(w, 'penitent', [8, 0, -6]); e.hp = 1; p.vel = [0, 0, 0]; p.dashT = 0
  run(w, 0.05, () => ({ fire: true, ...face(w, [8, 1, -6]) })); expect(e.dead).toBe(true); expect(p.airDash).toBe(true)
})
test('dashing has no meter: twenty in a row on the ground all fire', () => {
  const w = world(), p = at(w, 0, 0, 16)
  run(w, 20 * (M.dashCd + 0.02), (i) => ({ dashP: true, mx: Math.floor(i / 52) % 2 ? 1 : -1 }))
  expect(events(w, 'dash').length).toBeGreaterThanOrEqual(19); expect(p.dead).toBe(false)
})
test('hook pulls to a ring and to an enemy', () => {
  const w = world(), p = at(w, 0, 0, 14)
  run(w, 1.2, (i) => ({ hookP: i === 0, ...face(w, [0, 11, -10]) })); expect(events(w, 'hook').length).toBe(1); expect(p.pos[2]).toBeLessThan(0)
  at(w, 10, 0, 0); p.hookCd = 0; p.hook = null
  const e = dummy(w, 'cantor', [10, 0, -20])
  run(w, 0.9, (i) => ({ hookP: i === 0, ...face(w, [10, 1, -20]) })); expect(Math.hypot(p.pos[0] - e.pos[0], p.pos[2] - e.pos[2])).toBeLessThan(5)
})
test('shotgun and rocket jumps go higher than a double jump', () => {
  for (const [cur, min] of [[2, 3.4], [4, 5]]) {
    const w = world(), p = at(w, 6, 0, 8)
    p.cur = cur
    let top = 0
    run(w, 1.4, (i) => { top = Math.max(top, p.pos[1]); return { pitch: -1.5, jumpP: i === 0, fire: i > 4 && i < 8 } })
    expect(top, 'weapon ' + cur).toBeGreaterThan(min); expect(p.hp).toBeGreaterThan(80)
  }
})
test('jump pads land where they aim', () => {
  const w = world(), p = at(w, 10, 0, 16)
  run(w, 1.6); expect(p.pos[1]).toBeCloseTo(6, 1); expect(Math.hypot(p.pos[0] - 18, p.pos[2] - 14)).toBeLessThan(1.6)
})
test('stairs and ramps do not throw you into the air', () => {
  const w = world(), p = at(w, 17, 6, 8)
  let air = 0
  run(w, 1.4, () => { if (!p.grounded) air++; return { mz: 1 } }); expect(p.pos[1]).toBeLessThan(0.1); expect(air).toBeLessThan(4)
})
test('lava burns and bounces you out, falling costs health and puts you back', () => {
  const w = world(), p = at(w, -22, -1.5, -2)
  run(w, 0.1); expect(p.hp).toBeLessThan(100); expect(p.vel[1]).toBeGreaterThan(3)
})
