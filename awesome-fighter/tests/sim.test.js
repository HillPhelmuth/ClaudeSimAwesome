// The promises rollback rests on: same inputs, same match, from any restore point, on any machine.
import fs from 'node:fs'
import { expect, test } from 'vitest'
import { hash } from '../src/sim/state.js'
import { I, ST, free, get, make, mash, pairs, put, ready } from './helpers.js'
import { BOXES, COMP, ROSTER, system } from '../src/data/roster.js'
import { bake } from '../src/anim/boxes.js'

test.each(pairs())('%s v %s: rolling back every frame changes nothing', (a, b) => {
  const A = make(a, b, { seed: 7 }), B = make(a, b, { seed: 7 }), m0 = mash(11), m1 = mash(29), in0 = [], in1 = [], saves = []
  for (let f = 0; f < 5200; f++) {
    in0.push(m0()); in1.push(m1()); A.step(in0[f], in1[f]);
    // B guesses wrong first, then goes back 1 to 8 frames and plays it properly
    saves[f] = B.save(saves[f - 20]); B.step(in0[f], in1[f] ^ (f % 3 ? 0 : I.LT)); const back = Math.min(f, f % 8); B.load(saves[f - back]); for (let k = f - back; k <= f; k++) { if (k > f - back) saves[k] = B.save(saves[k]); B.step(in0[k], in1[k]) }
    if (f % 40 === 0 || f === 5199) expect(hash(B.s), `frame ${f}`).toBe(hash(A.s))
  }
})
test('state stays inside whole numbers and the simulation never reads a clock or random source', () => {
  for (const f of fs.readdirSync('src/sim')) { const t = fs.readFileSync(`src/sim/${f}`, 'utf8').replace(/\/\/.*$/gm, ''); expect(t, f).not.toMatch(/Math\.(random|sin|cos|tan|atan|atan2|hypot|sqrt|pow|exp)|Date|performance|window|document/) }
})
test('the boxes on disk match the poses', () => { const disk = JSON.parse(fs.readFileSync('src/data/boxes.gen.json', 'utf8')); for (const d of ROSTER) expect(JSON.stringify(bake(d, system, COMP[d.id])) === JSON.stringify(disk[d.id]), `${d.id}: run npm run bake`).toBe(true) })

// ---------------------------------------------------------------- frame data
const ground = ROSTER.flatMap((d) => COMP[d.id].list.filter((m) => !m.air && m.hits.length === 1 && !m.shots.length && !m.script && !['sys', 'th', 'su'].includes(m.kind)).map((m) => [d.id, m.name, m]))
function trial(id, name, block, low) {
  const w = make(id, 'mako', { rules: 1 }), m = COMP[id].list[COMP[id].ix[name]], h = m.hits[0]; for (let gap = 60; gap < 420; gap += 12) {
    w.load(make(id, 'mako', { rules: 1 }).s); ready(w, gap); put(w, 0, 'stance', name[0] === 't' ? 1 : 0); put(w, 0, 'meter', 300); w.begin(0, name); const hold = block ? I.R | (low ? I.D : 0) : 0; let at = -1, a = -1, b = -1
    for (let f = 1; f < 160; f++) { if (at < 0) { w.step(0, 0) } else w.step(0, hold && f < at + 3 ? hold : 0); const e = w.ev.find((q) => q.type === (block ? 'block' : 'hit')); if (e && at < 0) at = f; if (at < 0 && f === 1 && block) put(w, 1, 'st', low ? ST.CROUCH : ST.IDLE); if (at > 0) { if (a < 0 && free(w, 0)) a = f; if (b < 0 && free(w, 1)) b = f } if (a > 0 && b > 0) return { at: at + 1, adv: b - a, first: at + 1 === h.at, dmg: 1000 - get(w, 1, 'hp') }; if (at < 0 && f > m.total + 4) break }
  } return null
}
test('measured startup, damage and advantage equal the numbers shown to players', () => {
  const bad = []; for (const [id, name, m] of ground) { const h = m.hits[0], r = trial(id, name, false); if (!r) { bad.push(`${id} ${name} never connects`); continue } if (!r.first) bad.push(`${id} ${name}: startup ${r.at}, shown ${h.at}`); if (r.dmg !== Math.trunc((h.dmg * COMP[id].stats.dmg) / 100)) bad.push(`${id} ${name}: damage ${r.dmg}, shown ${h.dmg}`); if (!h.launch && !h.kd && !h.crumple && r.adv !== h.onHit) bad.push(`${id} ${name}: on hit ${r.adv}, shown ${h.onHit}`) }
  expect(bad).toEqual([])
})
test('boxes exist for every active frame', () => { for (const d of ROSTER) COMP[d.id].list.forEach((m, i) => m.hits.forEach((h) => { for (let t = h.at; t <= Math.min(h.to, 60); t++) expect(BOXES()[d.id].moves[i].hit[h.id][t - 1], `${d.id} ${m.name} frame ${t}`).toBeTruthy() })) })
