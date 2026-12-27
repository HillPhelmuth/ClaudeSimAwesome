import { expect, test } from 'vitest'
import { bodyMid } from '../src/sim/anatomy.js'
import { at, dummy, events, face, run, world } from './helpers.js'

const shoot = (w, e, y, s = 0.05, extra = {}) => run(w, s, () => ({ fire: true, ...face(w, [e.pos[0], y, e.pos[2]]), ...extra }))
test('the Confessor turns anything small into gibs up close', () => {
  for (const type of ['penitent', 'cantor']) { const w = world(), p = at(w, 8, 0, 0); p.cur = 2; const e = dummy(w, type, [8, 0, -3]); shoot(w, e, 1.1); expect(e.dead, type).toBe(true); expect(events(w, 'gib').length, type).toBe(1) }
})
test('and is weak far away', () => { const w = world(), p = at(w, 8, 0, 22); p.cur = 2; const e = dummy(w, 'cantor', [8, 0, -20]); shoot(w, e, 1.1); expect(e.dead).toBe(false) })
test('close kills drop health, far kills do not', () => {
  const near = world(); at(near, 8, 0, 0); dummy(near, 'penitent', [8, 0, -3]).hp = 1; shoot(near, near.enemies[0], 1); expect(near.drops.filter((d) => d.kind === 'hp').length).toBeGreaterThan(0)
  const far = world(); at(far, 8, 0, 22); dummy(far, 'penitent', [8, 0, -12]).hp = 1; shoot(far, far.enemies[0], 1.1); expect(far.enemies.length).toBe(0); expect(far.drops.filter((d) => d.kind === 'hp').length).toBe(0)
})
test('drops fly to you, heal you, and vanish when ignored', () => {
  const w = world(), p = at(w, 8, 0, 0); p.hp = 40; dummy(w, 'penitent', [8, 0, -3]).hp = 1; shoot(w, w.enemies[0], 1); run(w, 2, { mz: 0 }); expect(p.hp).toBeGreaterThan(40)
  p.hp = 40; dummy(w, 'penitent', [8, 0, -3]).hp = 1; w.drops = []; shoot(w, w.enemies[0], 1); at(w, 8, 0, 22); p.hp = 40; run(w, 9); expect(w.drops.length).toBe(0); expect(p.hp).toBe(40)
})
test('shooting off an arm drops armour and changes the hand it throws with; a lost leg means crawling', () => {
  const w = world(); at(w, 8, 0, 0); const e = dummy(w, 'cantor', [8, 0, -6], { yaw: Math.PI }); e.hp = e.max = 1e4
  run(w, 1.2, () => ({ fire: true, ...face(w, [8 - 0.5, 1.14, -6]) }))
  expect(e.parts.armR.state).toBe(2); expect(w.stats.severed).toBeGreaterThan(0); expect(events(w, 'torn').length).toBeGreaterThan(0); expect(w.drops.some((d) => d.kind === 'armor') || w.player.armor > 0).toBe(true)
  run(w, 1.5, () => ({ fire: true, ...face(w, [8 - 0.2, 0.46, -6]) })); expect(e.crawl).toBe(true)
})
test('kicking a staggered enemy kills it and gives ammo', () => {
  const w = world(), p = at(w, 8, 0, 0), e = dummy(w, 'cantor', [8, 0, -4]); p.ammo = [0, Infinity, 0, 0, 0, 0, 0]; e.hp = 30; shoot(w, e, 1.3, 0.02); expect(e.stagger).toBeGreaterThan(0)
  run(w, 1.5, (i) => ({ kickP: i === 0, ...face(w, bodyMid(e)) })); expect(e.dead).toBe(true); expect(w.stats.execs).toBe(1); expect(p.ammo[2]).toBeGreaterThan(0); expect(p.ammo[4]).toBeGreaterThan(0)
})
test('swapping beats waiting: shotgun into rockets fires sooner than two shotgun blasts', () => {
  const w = world(), p = at(w, 8, 0, 20); p.cur = 2
  run(w, 0.4, (i) => ({ fire: true, sel: i === 2 ? 4 : 0 })); const f = events(w, 'fire'); expect(f.map((x) => x.weapon)).toEqual([2, 4]); expect(f[1].time - f[0].time).toBeLessThan(0.2)
})
test('nothing reloads: holding the trigger empties every gun without a pause', () => {
  const w = world(), p = at(w, 8, 0, 20); p.cur = 2; p.owned = [1, 2]; run(w, 24 * 0.79 + 0.2, { fire: true }); expect(events(w, 'fire').filter((f) => f.weapon === 2).length).toBe(24); expect(p.cur).toBe(1)
})
test('monsters hit by another kind fight back, but not over their own kind', () => {
  const w = world(); at(w, 8, 0, 22); w.player.god = true
  const a = w.add('cantor', [-8, 0, -10], { awake: true }), b = w.add('penitent', [-8, 0, -4], { awake: true }), c = w.add('cantor', [-8, 0, -2], { awake: true })
  w.shoot({ kind: 'orb', owner: a, pos: [-8, 1, -8], vel: [0, 0, 25], dmg: 12, r: 0.24, life: 3 }); run(w, 0.3); expect(b.target).toBe(a)
  c.hp = c.max; w.shoot({ kind: 'orb', owner: a, pos: [-8, 1, -3.4], vel: [0, 0, 25], dmg: 12, r: 0.24, life: 3 }); run(w, 0.2); expect(c.hp).toBe(c.max)
})
test('only a few attack at once', () => {
  const w = world(); at(w, 0, 1.2, 0); w.player.god = true; for (let i = 0; i < 12; i++) w.add('penitent', [Math.cos(i) * 6, 0, Math.sin(i) * 6], { awake: true })
  let most = 0; run(w, 6, () => { most = Math.max(most, w.enemies.filter((e) => e.act).length); return {} }); expect(most).toBeGreaterThan(0); expect(most).toBeLessThanOrEqual(w.diff.turns)
})
test('kegs, cracked walls and doors with keys', () => {
  const w = world(), p = at(w, 8, 0, 2), e = dummy(w, 'cantor', [8, 0, -11]); shoot(w, { pos: [8, 0, -10] }, 0.5, 0.3); run(w, 0.2); expect(e.dead).toBe(true)
  at(w, 0, 0, 22); run(w, 0.5); expect(events(w, 'locked').length).toBe(1); expect(w.level.doors[0].open).toBe(0); p.keys = ['cog']; run(w, 0.6); expect(w.level.doors[0].open).toBe(1)
})
test('the same seed plays out the same', () => {
  const go = () => { const w = world({ seed: 7 }); at(w, 0, 0, 10); for (let i = 0; i < 5; i++) w.add(i % 2 ? 'cantor' : 'penitent', [i * 3 - 6, 0, -12], { awake: true }); run(w, 6, (i) => ({ fire: true, yaw: Math.sin(i / 90) * 0.5, mx: Math.sin(i / 50) > 0 ? 1 : -1 })); return [w.player.hp, w.player.pos, w.enemies.map((e) => [e.hp, e.pos])] }
  expect(go()).toEqual(go())
})
