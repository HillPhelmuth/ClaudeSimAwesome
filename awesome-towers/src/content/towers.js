// Towers and hybrids. No levels: a tower gets stronger by fusing, by what you do to it, or by the gear you wear.
// surf: where it can be mounted (floor, wall, ceil). size: [across, along, height off the surface].
// touch: reacts when a hero hits it. mz: muzzle distance from the surface.
// dmg: per hit. every: seconds between hits. range: from the muzzle, in meters. sim/towers.js fires with these same numbers.
// The rest is what the cards say about it: blast radius, chain (how many more, for arc damage each), pierce, el (sets alight).
import { PLAIN } from './reactions.js'

const BEAT = 0.25 // rays, streams and thorns hit four times a second
const F = ['floor'], FW = ['floor', 'wall'], ALL = ['floor', 'wall', 'ceil']
export const TOWERS = {
  barricade: { name: 'Barricade', cost: 30, du: 2, hp: 700, surf: F, size: [3.2, 0.7, 1.7], wall: true, solid: true, mz: 1, threat: 14, color: '#b98a55', tip: 'Holds a lane. Enemies stop to break it.', act: 'Repair it mid-fight with E.' },
  prism: { name: 'Prism', cost: 60, du: 3, hp: 220, surf: ALL, size: [1, 1, 2.4], range: 9, touch: true, mz: 1.7, threat: 5, color: '#c79bff', dmg: 4, every: BEAT, hits: 'One target', tip: 'Bends weak light rays at one target.', act: 'Shoot through it: your shot splits in three.', lens: { n: 3 } },
  totem: { name: 'Shock Totem', cost: 70, du: 3, hp: 380, surf: F, size: [1.2, 1.2, 2.3], range: 3.6, solid: true, touch: true, mz: 1.2, threat: 6, color: '#ffd166', dmg: 16, every: 4, boom: [40, 170], hits: 'Everything in range', tip: 'Pulses now and then while it builds charge.', act: 'Slam or hammer it to detonate the charge.' },
  spire: { name: 'Grapple Spire', cost: 80, du: 4, hp: 420, surf: ['floor', 'ceil'], size: [1.3, 1.3, 7], range: 18, solid: true, perch: true, mz: 6, threat: 6, color: '#7fe0d0', dmg: 20, every: 0.7, hits: 'Flyers only', tip: 'Shoots flyers.', act: 'Grapple it to perch: hits harder, sees everything.' },
  ballista: { name: 'Ballista', cost: 75, du: 3, hp: 260, surf: FW, size: [1.5, 1.5, 1.6], range: 21, cls: 'ranger', solid: true, mz: 1.2, threat: 5, color: '#6fd08c', dmg: 44, marked: 62, every: 1.5, pierce: 2, hits: 'One target', tip: 'Long-range bolts that pierce.', act: 'Hit an enemy and every ballista targets it.' },
  net: { name: 'Drop Net', cost: 60, du: 3, hp: 200, surf: ['ceil'], size: [1.8, 1.8, 0.8], range: 2.8, cls: 'ranger', mz: 0.8, threat: 3, color: '#9fd8a4', dmg: 22, every: 7, hits: 'Ground group below, held 3 s', tip: 'Hangs overhead and nets groups below.', act: 'Slam netted enemies: they cannot dodge it.' },
  cannon: { name: 'Cannon', cost: 100, du: 4, hp: 380, surf: F, size: [1.6, 1.6, 1.6], range: 20, min: 4, cls: 'warden', solid: true, touch: true, mz: 1.2, threat: 6, color: '#f0a24b', dmg: 62, every: 2.7, blast: 3, hits: 'Ground only', tip: 'Heavy arcing shells. Ground targets only.', act: 'Slam beside it: it fires where you aim.' },
  thorn: { name: 'Thorn Gate', cost: 45, du: 2, hp: 420, surf: F, size: [3.4, 1.8, 0.5], range: 2, cls: 'warden', thorn: true, mz: 0.4, threat: 0, color: '#8fbf5a', dmg: 7, every: BEAT, contact: true, hits: 'Everything on it, slowed', tip: 'Slows and cuts whatever walks over it.', act: 'Launch or pull enemies back across it.' },
  oil: { name: 'Oil Sprayer', cost: 65, du: 3, hp: 240, surf: ALL, size: [1.1, 1.1, 1.3], range: 9, cls: 'alchemist', touch: true, mz: 1.1, threat: 4, color: '#8c7a9c', dmg: 1, lit: 9, every: BEAT, hits: 'Everything in the stream', tip: 'Coats enemies and floor in oil.', act: 'Set it alight: flamethrower for a few seconds.' },
  brazier: { name: 'Brazier', cost: 70, du: 3, hp: 260, surf: FW, size: [1.1, 1.1, 1.6], range: 8.5, cls: 'alchemist', solid: true, mz: 1.5, threat: 5, color: '#ff6b4a', dmg: 22, every: 1.25, blast: 1.9, el: 'fire', hits: 'Air and ground', tip: 'Throws fireballs that light oil.', act: 'Lure oiled enemies into its reach.' },
  frost: { name: 'Frost Lantern', cost: 80, du: 4, hp: 220, surf: ALL, size: [0.9, 0.9, 1.6], range: 6, cls: 'storm', mz: 1.3, threat: 4, color: '#8fd6ff', dmg: 1.5, every: BEAT, hits: 'Everything in range, chilled then frozen', tip: 'Chills everything near it, then freezes it.', act: 'Slam frozen enemies to shatter them.' },
  tesla: { name: 'Tesla Coil', cost: 90, du: 4, hp: 260, surf: ALL, size: [1.1, 1.1, 2.2], range: 10, cls: 'storm', touch: true, coil: true, mz: 2, threat: 5, color: '#62b6ff', dmg: 24, every: 1.2, chain: 3, arc: 16.8, hits: 'One target', tip: 'Lightning that jumps between enemies.', act: 'Hit it with lightning: the next arc goes twice as far.' },

  sunlance: { name: 'Sunlance', hybrid: true, hp: 420, size: [1.7, 1.7, 2.4], range: 30, touch: true, solid: true, mz: 1.7, threat: 7, color: '#ffe08a', dmg: 72, every: 2.2, el: 'fire', hits: 'Everything in a line', tip: 'A beam that burns through a whole line.', act: 'Shoot through it: your shot splits and it fires three beams.', lens: { n: 3 } },
  quake: { name: 'Quake Mortar', hybrid: true, hp: 620, size: [2, 2, 2], range: 24, min: 5, solid: true, touch: true, mz: 1.8, threat: 7, color: '#e8b04a', dmg: 78, every: 2.9, blast: 3.8, hits: 'Ground only', tip: 'Shells that throw enemies around.', act: 'Slam or hammer it: five-shell barrage at your aim point.' },
  dragonmaw: { name: "Dragon's Maw", hybrid: true, hp: 460, size: [1.5, 1.5, 1.8], range: 10.5, touch: true, mz: 1.5, threat: 7, color: '#ff5a2a', dmg: 12, every: BEAT, el: 'fire', hits: 'Everything in the flames', tip: 'Breathes burning oil without pause.', act: 'Slam it: one long breath in the direction you face.' },
  hailstorm: { name: 'Hailstorm Crown', hybrid: true, hp: 420, size: [1.5, 1.5, 2.4], range: 15, touch: true, coil: true, mz: 2.2, threat: 7, color: '#a8e4ff', dmg: 34, bolt: 40, every: 5.2, blast: 4, chain: 5, arc: 26, hits: 'Freezes the area', tip: 'Drenches, freezes and shocks an area.', act: 'Hit it with lightning: it storms again at once.' },
  repulsor: { name: 'Repulsor Wall', hybrid: true, hp: 1100, size: [3.4, 0.9, 1.9], range: 4.5, wall: true, solid: true, touch: true, mz: 1, threat: 14, color: '#ffc14d', dmg: 77, when: 'On full charge', front: 9, hits: 'Everything in range', tip: 'Stores the blows it takes and throws them back.', act: 'Hammer it: blasts everything in front of you.' },
  cinderhedge: { name: 'Cinder Hedge', hybrid: true, hp: 700, size: [3.6, 2.2, 0.7], range: 2.4, thorn: true, mz: 0.5, threat: 0, color: '#ff8a3d', dmg: 9, every: BEAT, el: 'fire', contact: true, hits: 'Everything on it, slowed', tip: 'Burning thorns: slows, cuts and ignites.', act: 'Knock oiled enemies into it.' },
  stormspire: { name: 'Storm Spire', hybrid: true, hp: 640, size: [1.5, 1.5, 7.6], range: 17, solid: true, perch: true, touch: true, coil: true, mz: 7, threat: 7, color: '#7ab8ff', dmg: 28, every: 1.1, chain: 5, arc: 19.6, hits: 'One target', tip: 'Long chain lightning from up high.', act: 'Perch on it: your shots carry lightning.' },
  glacialsnare: { name: 'Glacial Snare', hybrid: true, hp: 360, size: [2, 2, 1], range: 3.8, mz: 0.9, threat: 4, color: '#bfeaff', dmg: 22, every: 8.5, freeze: 3.6, hits: 'Ground group below, frozen', tip: 'Nets that freeze the whole catch solid.', act: 'Slam the frozen pile.' },
  auroralens: { name: 'Aurora Lens', hybrid: true, hp: 360, size: [1.3, 1.3, 2.7], range: 13, touch: true, mz: 1.8, threat: 6, color: '#8af0ff', dmg: 9, every: BEAT, hits: 'One target, chilled then frozen', tip: 'A freezing ray on one target.', act: 'Shoot through it: five freezing shots.', lens: { n: 5, el: 'cold' } },
  tarmortar: { name: 'Tar Mortar', hybrid: true, hp: 520, size: [1.8, 1.8, 1.8], range: 23, min: 5, solid: true, touch: true, mz: 1.5, threat: 7, color: '#7d6a8f', dmg: 44, every: 2.8, blast: 3.4, hits: 'Ground only', tip: 'Tar shells. Every third one burns.', act: 'Slam beside it: a burning shell where you aim.' },
}
export const SHARED = ['barricade', 'prism', 'totem', 'spire']
export const towersFor = (cls, classes) => [...SHARED, ...classes[cls].towers]

// a + b fuse into `to`. base: whose position and mounting the result keeps.
export const RECIPES = [
  { a: 'ballista', b: 'prism', to: 'sunlance', base: 'ballista' },
  { a: 'cannon', b: 'totem', to: 'quake', base: 'cannon' },
  { a: 'oil', b: 'brazier', to: 'dragonmaw', base: 'oil' },
  { a: 'frost', b: 'tesla', to: 'hailstorm', base: 'tesla' },
  { a: 'barricade', b: 'totem', to: 'repulsor', base: 'barricade' },
  { a: 'thorn', b: 'brazier', to: 'cinderhedge', base: 'thorn' },
  { a: 'spire', b: 'tesla', to: 'stormspire', base: 'spire' },
  { a: 'net', b: 'frost', to: 'glacialsnare', base: 'net' },
  { a: 'prism', b: 'frost', to: 'auroralens', base: 'prism' },
  { a: 'cannon', b: 'oil', to: 'tarmortar', base: 'cannon' },
]
for (const r of RECIPES) { const t = TOWERS[r.to], a = TOWERS[r.a], b = TOWERS[r.b]; t.cost = a.cost + b.cost; t.du = a.du + b.du - 2; t.surf = TOWERS[r.base].surf; t.parts = [r.a, r.b] }
export const recipeFor = (x, y) => RECIPES.find((r) => (r.a === x && r.b === y) || (r.a === y && r.b === x)) ?? null

// The numbers a card shows. rate 2: overclocked. lit: an oil stream that is on fire. dps is against one enemy that takes every hit.
export function towerStats(id, { rate = 1, lit = false } = {}) {
  const t = TOWERS[id]
  if (!t.dmg) return { none: `No attack. Takes ${t.hp} damage before it falls.` }
  const dmg = (lit && t.lit) || t.dmg + (t.bolt ?? 0), perSec = t.every ? rate / t.every : null, more = [t.hits]
  if (t.pierce) more.push(`pierces ${t.pierce} more`)
  if (t.chain) more.push(`jumps to ${t.chain} more for ${Math.round(t.arc)}`)
  if (t.blast) more.push(`${t.blast} m blast`)
  if (t.min) more.push(`not closer than ${t.min} m`)
  if (t.el === 'fire') more.push(`burns for ${PLAIN.fire.burnDps} a second`)
  if (t.marked) more.push(`${t.marked} to your mark`)
  if (t.boom) more.push(`${t.boom[0]} to ${t.boom[1]} when slammed`)
  if (t.lit && !lit) more.push(`${t.lit} while alight`)
  if (t.front) more.push(`${t.front} m ahead when hammered`)
  return { dmg, perSec, when: t.when ?? null, range: t.contact ? null : t.range, dps: perSec && dmg * perSec, hits: more.join(', ') }
}
