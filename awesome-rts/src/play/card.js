// The fifteen buttons in the corner: what the current selection can do, and what each button means.
import { ABILITIES, HERO_ABILITIES, HERO_UNLOCK } from '../content/abilities.js'
import { BUILDINGS, MODULES } from '../content/buildings.js'
import { UPGRADES } from '../content/factions.js'
import { UNITS } from '../content/units.js'
import { PARTS } from '../modes/basecode.js'
import { afford, has, priceOf } from '../sim/build.js'

export const SHAPES = ['line', 'loose', 'column', 'wedge'], SHAPE_TEXT = { line: ['Line', 'Strong ones in front, long guns behind.'], loose: ['Loose', 'Room between units: shells and avalanches hit fewer.'], column: ['Column', 'Narrow, for bridges and gates.'], wedge: ['Wedge', 'An arrowhead for breaking through.'] }
export const BUILD_MENU = {
  foundry: ['bunkhouse', 'barracks', 'depot', 'relay', 'brazier', 'motorworks', 'arsenal', 'guntower', 'howitzer', 'steelwall', 'mine', 'oilline', 'furnace'],
  drift: ['snowwall', 'snare', 'pit', 'icecharge'],
  bloom: ['node', 'pod', 'digester', 'ember', 'spire', 'pit2', 'gland', 'mouth', 'thornwall', 'sporemine', 'grasproot', 'heart'],
}
const none = () => Array(15).fill(null)
const priced = (w, T, kind, id, o) => { const cost = priceOf(w, T.id, kind, id), poor = !afford(T, cost); return { cost, poor, ...o } }
const needs = (w, T, d) => (d.req && !has(w, T.id, d.req) ? `Needs a ${BUILDINGS[d.req].name}` : '')

export function cardFor(w, T, pick, ui) {
  const out = none(); if (!T || T.out) return out
  const { units, blds, sub } = pick
  if (w.s.mode.k === 'plan') return planCard(w, T, pick, out, ui)
  if (ui.menu === 'build') return buildMenu(w, T, out)
  if (units.length) return unitCard(w, T, units.filter((u) => u.t === sub), units, out, ui)
  if (blds.length) return buildingCard(w, T, blds.filter((b) => b.t === sub), out)
  return w.s.mode.k === 'raid' ? out : buildMenu(w, T, out, 1)
}
// The base workshop: everything stands at once, everything costs points, and people are placed like buildings.
function planCard(w, T, { units, blds, sub }, out, ui) {
  const gone = { id: 'sell', icon: 'cancel', name: 'Take away', desc: 'You get all the points back.' }
  if (units.length) { out[13] = { ...gone, act: { do: 'order', k: 'sell' } }; return out }
  if (blds.length) { const mine = blds.filter((b) => b.t === sub), d = BUILDINGS[sub]; (d.mods ?? []).forEach((m, i) => { out[i] = priced(w, T, 'mod', m, { id: m, icon: 'm-' + m, name: MODULES[m].name, desc: MODULES[m].desc, on: mine.every((e) => e.mod === m), act: { do: 'module', m } }) }); if (!d.hq) out[13] = { ...gone, act: { do: 'sell' } }; else out[0] = { id: 'move', pic: 'b:' + sub, name: `Move the ${d.name}`, desc: 'Choose a new spot. Whatever then stands outside its ring will not work.', act: { do: 'place', t: sub } }; return out }
  const list = PARTS[T.f], men = ui.menu === 'men'
  list.filter((t) => (men ? UNITS[t] : BUILDINGS[t] && !BUILDINGS[t].hq)).forEach((t, i) => { const d = UNITS[t] ?? BUILDINGS[t]; out[i] = priced(w, T, men ? 'unit' : 'bld', t, { id: t, pic: (men ? 'u:' : 'b:') + t, name: d.name, desc: d.desc, note: men ? 'Click where they should stand guard. Squads on foot can go on a Firing Step' : d.on === 'heat' ? 'Inside the heat ring' : d.on === 'growth' && !d.near ? 'On living growth' : d.wall ? 'Drag out a line' : '', act: men ? { do: 'aim', k: 'station', t } : { do: 'place', t } }) })
  out[14] = men ? { id: 'back', icon: 'back', name: 'Buildings', act: { do: 'menu', to: '' } } : { id: 'men', icon: 'people', name: 'Garrison', desc: 'Squads that guard the base.', act: { do: 'menu', to: 'men' } }
  return out
}
function buildMenu(w, T, out, open) {
  const list = BUILD_MENU[T.f] ?? []
  list.forEach((t, i) => { const d = BUILDINGS[t]; out[i] = priced(w, T, 'bld', t, { id: t, pic: 'b:' + t, name: d.name, desc: d.desc, note: d.on === 'heat' ? 'Inside the heat ring' : d.on === 'growth' && !d.near ? 'On living growth' : d.wall ? 'Drag out a line' : '', why: needs(w, T, d), act: { do: 'place', t } }) })
  if (!open) out[14] = { id: 'back', icon: 'back', name: 'Back', act: { do: 'menu', to: '' } }
  return out
}
function unitCard(w, T, mine, all, out, ui) {
  const u = mine[0]; if (!u) return out
  const d = UNITS[u.t], army = all.some((e) => UNITS[e.t].atk && !['worker', 'herd'].includes(UNITS[e.t].role))
  const cast = (k, i, slot, lock) => { const A = ABILITIES[k], left = Math.min(...mine.map((e) => (e.abs ? e.abs[slot] : e.ab))); out[i] = { id: k, icon: k, name: A.name, desc: A.desc, cool: left > 0 ? left / (A.cd * 20) : 0, secs: Math.ceil(left / 20), why: lock ? `Commander level ${lock}` : '', on: k === 'rootdown' ? !!u.rooted : k === 'burrow' ? !!u.buried : false, big: A.ult, act: { do: 'cast', k, slot } } }
  if (u.pack) { const b = BUILDINGS[u.pack.t]; out[0] = { id: 'deploy', icon: 'deploy', pic: 'b:' + u.pack.t, name: `Set up the ${b.name}`, desc: b.desc, act: { do: 'deploy', t: u.pack.t, unit: u.id } } }
  else if (d.hero) HERO_ABILITIES[u.t].forEach((k, i) => cast(k, i, i, (T.hero?.lv ?? 1) < HERO_UNLOCK[i] ? HERO_UNLOCK[i] : 0))
  else if (d.ab) cast(d.ab, 0, 0, 0)
  const one = (i, id, name, desc, act, more) => { out[i] = { id, icon: id, name, desc, act, ...more } }
  if (all.length > 1) { const s = SHAPE_TEXT[ui.shape]; one(4, 'shape-' + ui.shape, `Formation: ${s[0]}`, `${s[1]} Press again for the next one. Hold and drag the right button to set the front yourself.`, { do: 'shape' }) }
  if (army) { one(5, 'attack', 'Attack-move', 'Go there and fight whatever turns up. Click an enemy to attack only that.', { do: 'aim', k: 'amove' }); one(8, 'patrol', 'Patrol', 'Walk back and forth between here and there.', { do: 'aim', k: 'patrol' }) }
  one(6, 'stop', 'Stop', 'Forget all orders.', { do: 'order', k: 'stop' })
  if (army) one(7, 'hold', 'Hold ground', 'Stand here and shoot, but never chase.', { do: 'order', k: all.every((e) => e.hold) ? 'unhold' : 'hold' }, { on: all.every((e) => e.hold) })
  if (all.some((e) => UNITS[e.t].atk?.aoe && !UNITS[e.t].atk.melee && !UNITS[e.t].atk.stream)) one(9, 'ground', 'Shell the ground', 'Keep firing at one spot: bridges, river ice, loaded snow slopes, or a wood somebody is hiding in.', { do: 'aim', k: 'ground' })
  if (all.length > 1) one(10, 'pace', 'March together', 'Everybody walks as fast as the slowest.', { do: 'pace' }, { on: ui.pace })
  if (d.role === 'worker') one(11, 'work', 'Go to work', 'Hand these people back to the automatic work share.', { do: 'order', k: 'stop' })
  if (d.role === 'herd') one(11, 'work', 'Graze', 'Look for grass near the closest Fold or Hearth.', { do: 'order', k: 'graze' })
  if (all.some((e) => UNITS[e.t].builds) && T.f !== 'bloom') one(14, 'build', 'Build', 'Open the building list.', { do: 'menu', to: 'build' })
  return out
}
function buildingCard(w, T, mine, out) {
  const b = mine[0]; if (!b) return out
  const d = BUILDINGS[b.t]
  if (!b.done) { out[13] = { id: 'sell', icon: 'cancel', name: 'Give up building', desc: 'Pays back most of the price.', act: { do: 'sell' } }; return out }
  let i = 0; const add = (o) => { out[i++] = o }
  for (const t of d.train ?? []) { const u = UNITS[t]; add(priced(w, T, 'unit', t, { id: t, pic: 'u:' + t, name: u.name, desc: u.desc, pop: u.pop, secs2: u.time, on: b.rep && b.last === t, act: { do: 'train', t } })) }
  for (const t of d.sleds ?? []) { const e = BUILDINGS[t]; add(priced(w, T, 'bld', t, { id: t, pic: 'b:' + t, name: `${e.name} sled`, desc: e.desc, secs2: e.time, why: needs(w, T, e), act: { do: 'train', t } })) }
  for (const t of d.hatch ?? []) { const u = UNITS[t]; add(priced(w, T, 'unit', t, { id: t, pic: 'u:' + t, name: `Hatch ${u.name}`, desc: `${u.desc} Hatches without stopping while there is food and room.`, pop: u.pop, secs2: u.time, on: b.strain === t, act: { do: 'strain', t: b.strain === t ? '' : t } })) }
  for (const t of d.research ?? []) { const u = UPGRADES[t]; add(priced(w, T, 'up', t, { id: t, icon: 'up', name: u.name, desc: u.desc, secs2: u.time, done: T.up.includes(t), why: T.up.includes(t) ? 'Already done' : '', act: { do: 'train', t } })) }
  for (const m of d.mods ?? []) add(priced(w, T, 'mod', m, { id: m, icon: 'm-' + m, name: MODULES[m].name, desc: MODULES[m].desc, on: mine.every((e) => e.mod === m), act: { do: 'module', m } }))
  if (d.train) out[11] = { id: 'repeat', icon: 'repeat', name: 'Repeat', desc: 'Keep training the last thing you ordered here.', on: b.rep, act: { do: 'repeat' } }
  if (d.mobile) out[12] = { id: 'pack', icon: 'pack', name: 'Pack up', desc: 'Load the building onto its sled. Anything still in the queue is paid back.', act: { do: 'pack' } }
  if (!(d.hq && T.alive < 2)) out[13] = { id: 'sell', icon: 'cancel', name: 'Tear down', desc: 'Pays back up to half the price.', act: { do: 'sell' } }
  return out
}
