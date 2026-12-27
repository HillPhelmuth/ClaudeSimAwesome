import { describe, expect, it } from 'vitest'
import { Level } from '../src/levels/builder.js'
import { kill } from '../src/sim/anatomy.js'
import { at, events, run, world } from './helpers.js'

const fight = () => { const L = new Level('t', 't', ''); L.dig([-20, 0, -20, 20, 8, 20], 'crypt').gate([-3, 0, -24, 3, 5, -20], 'z').dig([-10, 0, -34, 10, 8, -24], 'crypt').door('d', [-3, 0, -22.6, 3, 5, -21.4]).start([0, 0, 15], 0)
  L.arena('a', [-5, 0, -5, 5, 4, 5], { locks: ['d'], waves: [[['penitent', 10, 0, -10], ['penitent', -10, 0, -10]], [['penitent', 10, 0, 10]]], gives: [['key:cog', 0, 0, 0]] }).exit([-10, 0, -34, 10, 4, -28], { after: 'a' }).goal('a', 'exit'); return L.done() }
const clear = (w) => { for (const e of w.enemies) if (!e.dead && !e.ghost) kill(w, e, { src: 'player', kind: 'bullet' }) }

describe('fights', () => {
  it('locks the doors, sends every wave, then opens up and pays out', () => {
    const w = world({ level: fight() }), d = w.level.doors[0]; w.player.god = true
    at(w, 0, 0, 0); expect(d.locked).toBe(true)
    run(w, 1.2); expect(w.enemies.filter((e) => !e.dead).length).toBe(2)
    clear(w); run(w, 2.5); expect(w.level.arenas[0].wave).toBe(2); expect(w.enemies.filter((e) => !e.dead).length).toBe(1)
    clear(w); run(w, 2); expect(w.level.arenas[0].done).toBe(true); expect(d.locked).toBe(false); expect(d.open).toBeGreaterThan(0.9)
    expect(w.player.keys).toContain('cog')
  })
  it('starts over after a death, with the doors open and your health back', () => {
    const w = world({ level: fight() }); at(w, 0, 0, 0); run(w, 1.2); w.player.hp = 1; w.player.armor = 0; w.hurt(500, { pure: true })
    while (w.phase === 'play') w.hurt(500, { pure: true })
    expect(w.phase).toBe('dead'); w.respawn()
    expect(w.level.arenas[0].state).toBe(0); expect(w.enemies.length).toBe(0); expect(w.player.hp).toBeGreaterThanOrEqual(80); expect(w.level.doors[0].locked).toBe(false)
  })
  it('keeps the exit shut until the last fight is won', () => {
    const w = world({ level: fight() }); w.player.god = true; at(w, 0, 0, -30); run(w, 0.3); expect(w.phase).toBe('play')
    at(w, 0, 0, 0); run(w, 1.2); clear(w); run(w, 2.5); clear(w); run(w, 2); at(w, 0, 0, -30); run(w, 0.3); expect(w.phase).toBe('won'); expect(events(w, 'won').length).toBe(1)
  })
})
