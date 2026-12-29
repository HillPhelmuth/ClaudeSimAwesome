import { B } from './builder.js'

// The Drowned Cistern. The core stands on a pillar in a deep shaft. Dry floor: enemies come from below. Flooded: along the ring.
const m = new B('cistern', 'The Drowned Cistern')
m.blurb = 'The water decides which way they come.'
m.bounds = { min: [-33, -12, -33], max: [33, 22, 33] }
m.killY = -10
m.core = [0, 7, 0]; m.heroSpawn = [0, 7.1, 5]; m.heroYaw = 0
m.du = 92; m.duGrow = 5; m.scrap = 720; m.water = -1.2
// lower floor with two drains
m.box([-20, -2, -20, 13, 0, -10], 'tile').box([13, -2, -20, 20, 0, -17], 'tile').box([19, -2, -17, 20, 0, -10], 'tile')
m.box([-20, -2, -10, 20, 0, 11], 'tile')
m.box([-13, -2, 11, 20, 0, 26], 'tile').box([-20, -2, 18, -13, 0, 26], 'tile').box([-20, -2, 11, -19, 0, 18], 'tile')
// ring gallery, with two tunnels at floor level
m.box([-32, -2, -32, -4, 7, -20], 'brick').box([4, -2, -32, 32, 7, -20], 'brick').box([-4, -2, -32, 4, 0, -20], 'tile').box([-4, 5, -32, 4, 7, -20], 'trim')
m.box([-32, -2, -20, -20, 7, -4], 'brick').box([-32, -2, 4, -20, 7, 26], 'brick').box([-32, -2, -4, -20, 0, 4], 'tile').box([-32, 5, -4, -20, 7, 4], 'trim')
m.box([20, -2, -20, 32, 7, 26], 'brick').box([-32, -2, 26, 32, 7, 32], 'brick')
// the pillar and its ramp
m.box([-8, -2, -8, 8, 7, 8], 'trim').ramp([-3, 0, 8, 3, 7, 20], 'z', -1, 'trim')
// high ledges
m.box([-32, 12.4, -20, -28.5, 13, 20], 'trim').box([28.5, 12.4, -20, 32, 13, 20], 'trim')
// columns on the ring
for (const x of [-21.5, 21.5]) for (const z of [-21.5, 24.5]) m.box([x - 1, 7, z - 1, x + 1, 20, z + 1], 'trim')
for (const [x, z] of [[-14, -6], [14, 6]]) m.box([x - 1, 0, z - 1, x + 1, 20, z + 1], 'brick')
// shell
m.box([-33, -12, -33, -32, 20, 33], 'brick').box([32, -12, -33, 33, 20, 33], 'brick').box([-33, -12, -33, 33, 20, -32], 'brick').box([-33, -12, 32, 33, 20, 33], 'brick').box([-33, 20, -33, 33, 21, 33], 'roof')

m.mover('eastspan', [[8, 6.4, -3, 20, 7, 3]], { out: [0, 0, 0], in: [12.3, -0.7, 0] }, 'out')
m.mover('westspan', [[-20, 6.4, -3, -8, 7, 3]], { out: [0, 0, 0], in: [-12.3, -0.7, 0] }, 'out')
m.mover('northspan', [[-3, 6.4, -20, 3, 7, -8]], { out: [0, 0, 0], in: [0, -0.7, -12.3] }, 'in')
m.layouts = {
  dry: { name: 'Drained', desc: 'The floor is open. They climb the south ramp.', movers: {}, water: -1.2 },
  flood: { name: 'Flooded', desc: 'The lower lanes are under water. They use the ring and its bridges.', movers: {}, water: 4.2 },
  east: { name: 'East bridge out', desc: 'Drained, and the east bridge is pulled in.', movers: { eastspan: 'in' }, water: -1.2 },
  north: { name: 'North bridge', desc: 'Flooded. A new bridge opens to the north, the east one is gone.', movers: { eastspan: 'in', northspan: 'out' }, water: 4.2 },
}
m.plan = ['dry', 'dry', 'flood', 'east', 'north', 'dry', 'flood', 'east', 'north', 'dry']
m.endless = { dry: ['L', 'P', 'NE', 'NW'], flood: ['NE', 'NW'], east: ['L', 'P', 'NW'], north: ['NE', 'NW'] }

m.hazard('sluiceN', 'flood', { name: 'North sluice', at: [-19.6, 3.4, -14], shoot: 1, axis: 0, dir: 1, box: { min: [-20, 0, -20], max: [20, 3.5, -8.5] }, time: 3.4, cool: 30, look: 'sluice', tip: 'A wave runs east into the drain.' })
m.hazard('sluiceS', 'flood', { name: 'South sluice', at: [19.6, 3.4, 15], shoot: 1, axis: 0, dir: -1, box: { min: [-20, 0, 9], max: [20, 3.5, 25.5] }, time: 3.4, cool: 30, look: 'sluice', tip: 'A wave runs west into the drain.' })
m.hazard('bellE', 'drop', { name: 'Drowned bell', at: [14, 15, 0], floor: 7, r: 4.2, dmg: 340, shoot: 1.5, look: 'bell', chain: 20, tip: 'Drops on the east bridge.' })
m.hazard('bellW', 'drop', { name: 'Drowned bell', at: [-14, 15, 0], floor: 7, r: 4.2, dmg: 340, shoot: 1.5, look: 'bell', chain: 20, tip: 'Drops on the west bridge.' })

m.pad([6.6, 7, 6.6], [30, 13, 12]).pad([-6.6, 7, 6.6], [-30, 13, 12]).pad([11, 0, 23], [24, 7, 22]).pad([-9, 0, 23], [-24, 7, 23]).pad([0, 7, 29.5], [0, 7, 6.3], 4)
m.anchor(0, 16, 0).anchor(14, 14.5, -8).anchor(-14, 14.5, 8).anchor(0, 14, 15).anchor(0, 14, -15)
m.spawn('L', [0, 0, -29], Math.PI).spawn('P', [-29, 0, 0], -Math.PI / 2).spawn('NE', [27, 7, -28], Math.PI).spawn('NW', [-27, 7, -28], Math.PI)
m.climber('C1', [[12, 17, -31.95, 's'], [12, 19.5, -31.95, 's'], [12, 19.95, -31.4, 'd'], [3, 19.95, -4.5, 'd']])
m.climber('C2', [[-31.95, 15, 23, 'e'], [-31.95, 7.5, 23, 'e'], [-31.4, 7.05, 23, 'u'], [-20.4, 7.05, 23, 'u'], [-19.95, 6.6, 23, 'e'], [-19.95, 0.5, 23, 'e'], [-19.4, 0.05, 23, 'u'], [-6, 0.05, 22, 'u'], [-6, 0.05, 8.5, 'u'], [-6, 0.5, 8.05, 's'], [-6, 6.6, 8.05, 's'], [-6, 7.05, 7.5, 'u'], [-5, 7.05, 5.5, 'u']])
m.flight('F1', [0, 16, -31], [6, 15, -20], [4, 13, -8]).flight('F2', [-30, 15, 28], [-16, 14, 18], [-5, 13, 6])
m.bossPath = m.route([[24, 16, -31.95, 's'], [24, 7.6, -31.95, 's'], [24, 7.05, -31.2, 'u'], [24, 7.05, -10, 'u'], [20.6, 7.05, -8, 'u'], [19.95, 6.4, -8, 'w'], [19.95, 3, 4.6, 'w'], [19.95, 0.6, 5, 'w'], [19.2, 0.05, 5, 'u'], [16, 0.05, 3, 'u'], [8.7, 0.05, 4, 'u'], [8.05, 0.7, 4, 'e'], [8.05, 6.4, 4, 'e'], [7.4, 7.05, 4, 'u'], [4.6, 7.05, 3, 'u']])
m.waves = [
  [['grunt', 10, 'L', 0, 1.2], ['runner', 4, 'P', 8, 0.8]],
  [['grunt', 10, 'L', 0, 1], ['shield', 4, 'P', 4, 1.8], ['creeper', 4, 'C1', 10, 1.5]],
  [['grunt', 10, 'NE', 0, 1], ['runner', 10, 'NW', 5, 0.7], ['flyer', 6, 'F1', 12, 1]],
  [['grunt', 12, 'L', 0, 0.8], ['sapper', 4, 'P', 6, 2.5], ['shield', 5, 'NW', 6, 1.5], ['creeper', 6, 'C2', 14, 1]],
  [['shield', 6, 'NE', 0, 1.4], ['grunt', 12, 'NW', 2, 0.8], ['hexer', 2, 'NE', 6, 3], ['ogre', 1, 'NW', 10, 1], ['flyer', 6, 'F2', 18, 0.9]],
  [['grunt', 16, 'L', 0, 0.6], ['runner', 12, 'P', 6, 0.5], ['ogre', 2, 'L', 10, 6], ['creeper', 8, 'C1', 14, 0.9], ['sapper', 3, 'NE', 16, 2]],
  [['ogre', 2, 'NE', 0, 8], ['shield', 7, 'NW', 2, 1.2], ['hexer', 3, 'NW', 6, 3], ['flyer', 10, 'F1', 12, 0.7], ['sapper', 4, 'NE', 10, 2.5]],
  [['grunt', 18, 'L', 0, 0.5], ['ogre', 3, 'P', 6, 6], ['creeper', 8, 'C2', 8, 0.8], ['hexer', 3, 'L', 10, 3], ['sapper', 5, 'NW', 14, 2]],
  [['runner', 16, 'NE', 0, 0.45], ['shield', 8, 'NW', 2, 1], ['ogre', 2, 'NW', 8, 8], ['flyer', 8, 'F2', 12, 0.8], ['creeper', 6, 'C1', 18, 0.9], ['hexer', 3, 'NE', 14, 3]],
  [['crab', 1, 'NE', 3, 1], ['grunt', 14, 'L', 0, 2], ['shield', 5, 'P', 12, 3], ['sapper', 3, 'NW', 20, 6], ['ogre', 2, 'L', 28, 10], ['flyer', 8, 'F1', 34, 1.4]],
]
m.boss = 'crab'; m.bossSpawn = 'NE'
m.loot = [2, 5, 7]
for (const z of [-14, 0, 14]) { m.deco('torch', [31.95, 10, z], 'w'); m.deco('torch', [-31.95, 10, z], 'e') }
for (const x of [-16, 0, 16]) m.deco('torch', [x, 11, 31.95], 'n')
for (const [x, z] of [[-7.6, -7.6], [7.6, -7.6]]) m.deco('lamp', [x, 7, z])
m.deco('pipe', [-19.95, 4.2, -15], 'e', 1.4).deco('pipe', [19.95, 4.2, 15], 'w', 1.4).deco('pipe', [31.95, 15.5, -8], 'w', 1.8).deco('pipe', [-31.95, 15.5, 8], 'e', 1.8)
m.deco('gate', [0, 0, -31.9], 's', 6, 4.6).deco('gate', [-31.9, 0, 0], 'e', 6, 4.6).deco('gate', [27, 7, -31.9], 's', 5, 5).deco('gate', [-27, 7, -31.9], 's', 5, 5)
m.deco('mush', [-17, 0, 22]).deco('mush', [17, 0, 20]).deco('mush', [-18, 0, -17]).deco('mush', [24, 7, 29]).deco('mush', [-25, 7, 28]).deco('mush', [30, 7, -12])
m.theme = { sky: ['#04161c', '#0a3038', '#13505a'], fog: '#0d3a44', fogD: [30, 110], sun: '#a8f0e0', sunI: 1.9, sunDir: [0.35, 0.85, 0.3], amb: '#58b0b8', ambG: '#1d4048', ambI: 1.75, stone: '#5d8488', brick: '#527a80', cobble: '#4b6e74', tile: '#5b8a86', trim: '#8fae98', roof: '#2d4a50', metal: '#7a8f80', wood: '#6a5a3c', indoor: true, music: { root: 36, scale: 'dorian', bpm: 104, seed: 11 } }
export default m
