import { describe, expect, it } from 'vitest'
import { ITEMS, ITEM_IDS } from '../src/content/items.js'
import { checkPlace } from '../src/sim/build.js'
import { kill } from '../src/sim/combat.js'
import { slamHit } from '../src/sim/hero.js'
import { damageTower, detonate } from '../src/sim/towers.js'
import { arena, events, foe, look, run, tower, world } from './helpers.js'

const idle = { mx: 0, mz: 0, yaw: 0, pitch: 0 }
// Each entry returns something that must differ with the item equipped. That is the rule: gear changes behaviour.
const shot = (w, from, dir, p) => w.shoot({ pos: from, vel: dir, dmg: 20, ...p })
const zones = (w, t) => w.zones.filter((z) => z.type === t).length
const CASES = {
  mirrorwall: (w) => { tower(w, 'barricade', [0, 0, 14]); shot(w, [0, 1, 10], [0, 0, 20], { owner: 'enemy' }); run(w, 0.3); return w.projectiles.some((p) => p.owner === 'tower') },
  gravitycannon: (w) => { const t = tower(w, 'cannon', [0, 0, 20]); foe(w, 'ogre', [0, 0, 6]); t.cd = 0; run(w, 1.6); return zones(w, 'gravity') },
  spidermount: () => null,
  twinsoul: (w) => { const t = tower(w, 'sunlance', [0, 0, 20], undefined, { parts: ['ballista', 'prism'] }); t.cd = 99; foe(w, 'ogre', [0, 0, 10]); run(w, 0.7); return w.projectiles.some((p) => p.kind === 'bolt') || events(w, 'ballista').length > 0 },
  fence: (w) => { for (const x of [-4, 4]) tower(w, 'tesla', [x, 0, 20]).cd = 99; const e = foe(w, 'ogre', [0, 0, 20]); run(w, 0.7); return e.hp < e.maxHp },
  nomad: (w) => { w.phase = 'build'; const t = tower(w, 'tesla', [2, 0, 6]); return w.command(0, { type: 'pack', id: t.id }) },
  coldfire: (w) => { const t = tower(w, 'brazier', [0, 0, 20]); t.cd = 0; const e = foe(w, 'ogre', [0, 0, 15]); run(w, 0.9); return e.st.burn > 0 ? 'burn' : 'cold' },
  martyr: (w) => { const t = tower(w, 'cannon', [0, 0, 20]), e = foe(w, 'ogre', [2, 0, 20]); damageTower(w, t, 1e6); return e.hp < e.maxHp },
  echototem: (w) => { const a = tower(w, 'totem', [0, 0, 20]); tower(w, 'totem', [8, 0, 22]); detonate(w, a, w.heroes[0]); run(w, 0.5); return w.stats.syn.totem },
  chromatic: (w) => { tower(w, 'prism', [0, 0, 8]); shot(w, [0, 1.7, 5], [0, 0, 40], { owner: 'hero', hero: w.heroes[0] }); run(w, 0.15); return w.projectiles.map((p) => p.el).join() },
  springnet: (w) => { const t = tower(w, 'net', [0, 13, 20], [0, -1, 0]); t.cd = 0; const a = foe(w, 'grunt', [0, 0, 20], { hold: false }), b = foe(w, 'grunt', [1, 0, 20], { hold: false }); a.st.stun = b.st.stun = 1; run(w, 0.75); return a.pos[1] > 1 },
  thornbloom: (w) => { const t = tower(w, 'thorn', [0, 0, 20]); const e = foe(w, 'grunt', [0, 0, 20]); kill(w, e, { tower: t }); return zones(w, 'spores') },
  ricochet: (w) => { const a = foe(w, 'ogre', [0, 0, 12]), b = foe(w, 'ogre', [5, 0, 14]); a.st.frozen = b.st.frozen = 3; shot(w, [0, 1.4, 8], [0, 0, 40], { owner: 'hero', hero: w.heroes[0] }); run(w, 0.5); return b.hp < b.maxHp },
  windwake: (w) => { const h = w.heroes[0], a = look(h, [0, 0, 14]); run(w, 0.8, { ...a, fireH: true }); run(w, 0.6, a); return zones(w, 'updraft') },
  decoy: (w) => { const a = look(w.heroes[0], [0, 0, 14]); run(w, 0.02, { ...a, qP: true }); run(w, 0.6, a); return zones(w, 'lure') },
  orbithammer: (w) => { const e = foe(w, 'ogre', [2.6, 0, 6]); run(w, 1.5, idle); return e.hp < e.maxHp },
  quakestep: (w) => { slamHit(w, w.heroes[0], 2); return zones(w, 'updraft') },
  aegis: (w) => { const e = foe(w, 'ogre', [0, 0, 10]); e.st.stun = 99; run(w, 0.02, { ...idle, qP: true }); shot(w, [0, 1, 1], [0, 0, 15], { owner: 'enemy' }); run(w, 0.5, idle); w.projectiles = []; e.hp = e.maxHp; run(w, 3.5, idle); return e.hp < e.maxHp },
  leakyglider: (w) => { const h = w.heroes[0]; h.pos = [0, 9, 20]; h.vel = [0, 0, 0]; run(w, 1, { ...idle, jumpH: true }); return w.surfaces.cells.size > 0 },
  volatile: (w) => { const a = look(w.heroes[0], [0, 0, 14]); run(w, 0.02, { ...a, altP: true }); run(w, 0.8, a); return w.mines.length },
  livingember: (w) => { const e = foe(w, 'grunt', [0, 0, 20]), o = foe(w, 'ogre', [2, 0, 20]); e.st.burn = 3; kill(w, e, {}); return o.hp < o.maxHp },
  hailwalker: (w) => { run(w, 0.02, { ...idle, mx: 0, mz: -1, dashP: true }); run(w, 0.3, idle); return [...w.surfaces.cells.values()].some((c) => c.t === 'ice') },
  thunderhead: (w) => { const h = w.heroes[0], e = foe(w, 'ogre', [0, 0, 16]); run(w, 0.02, { ...look(h, [0, 0, 16]), rP: true }); run(w, 3, idle); return e.hp < e.maxHp },
  shatterstep: (w) => { const h = w.heroes[0], a = look(h, [0, 0, 18]); run(w, 0.02, { ...a, qP: true }); return h.pos[2] > 9 },
}
describe('every item changes how something behaves', () => {
  it('has a case for all of them', () => { expect(ITEM_IDS).toHaveLength(24); expect(Object.keys(CASES).sort()).toEqual([...ITEM_IDS].sort()) })
  it.each(ITEM_IDS.filter((i) => i !== 'spidermount'))('%s', (id) => {
    const go = (items) => CASES[id](arena({ cls: ITEMS[id].for ?? 'ranger', items }))
    expect(go([id])).not.toEqual(go([]))
  })
  it('spidermount', () => { const c = (items) => { const w = world({ items }); w.heroes[0].pos = [0, 0, 20]; return checkPlace(w, w.heroes[0], 'totem', [13.99, 3, 21], [-1, 0, 0], 0).ok }; expect([c([]), c(['spidermount'])]).toEqual([false, true]) })
  it('no item text promises a percentage', () => { for (const i of ITEM_IDS) expect(ITEMS[i].text).not.toMatch(/\d+ ?%/) })
})
