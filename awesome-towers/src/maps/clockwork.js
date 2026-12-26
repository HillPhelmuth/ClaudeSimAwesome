import { B } from './builder.js'

// The Clockwork Spire. Three stacked tiers in the open sky; bridges and gates slide between waves and re-thread the route.
const m = new B('clockwork', 'The Clockwork Spire')
m.blurb = 'Three tiers, sliding bridges, and something climbing outside.'
m.bounds = { min: [-26, -14, -26], max: [26, 24, 26] }
m.killY = -14
m.core = [-2, 16, 16]; m.heroSpawn = [-2, 16.1, 21.5]; m.heroYaw = 0
m.du = 48; m.duGrow = 2; m.scrap = 480
// tier 1
m.box([-24, -2, -24, 24, 0, 24], 'cobble')
m.ramp([-24, 0, 4, -18, 8, 20], 'z', -1, 'brass')
// tier 2
m.box([-24, 7.4, -24, -8, 8, 4], 'trim').box([-18, 7.4, 4, -8, 8, 24], 'trim').box([8, 7.4, -24, 24, 8, 24], 'trim')
m.ramp([18, 8, -20, 24, 16, -4], 'z', 1, 'brass').ramp([-18, 8, -20, -12, 16, -4], 'z', 1, 'brass')
// tier 3
m.box([12, 15.4, -4, 24, 16, 24], 'trim').box([-24, 15.4, -4, -10, 16, 24], 'trim').box([-10, 15.4, 8, 6, 16, 24], 'trim')
// pillars between the tiers
for (const [x, z] of [[-9, -14], [9, -14], [-9, 14], [9, 14], [14, 0], [-14, -22]]) m.box([x - 1, 0, z - 1, x + 1, 7.4, z + 1], 'brick')
for (const [x, z] of [[13.5, 4], [13.5, 20], [-11.5, 4], [-11.5, 20]]) m.box([x - 1, 8, z - 1, x + 1, 15.4, z + 1], 'brick')
// west wall: the climbers' way up
m.box([-25, -2, -24, -24, 20, 24], 'brick')
// gate frame at the top of the west ramp
m.box([-19.2, 16, -4, -18, 20.4, -3], 'brick').box([-12, 16, -4, -10.8, 20.4, -3], 'brick').box([-19.2, 20.4, -4, -10.8, 21.2, -3], 'trim')
m.box([-24, 16, -4, -19.2, 17.4, -3.4], 'brick')

m.mover('span', [[-8, 7.4, -3, 8, 8, 3]], { north: [0, 0, -17], mid: [0, 0, 0], south: [0, 0, 17] }, 'mid')
m.mover('crown', [[6, 15.4, 8.5, 12, 16, 13]], { near: [0, 0, 0], far: [0, 0, 10.5] }, 'near')
m.mover('westgate', [[-18, 16, -3.8, -12, 20.4, -3.2]], { shut: [0, 0, 0], open: [0, 5, 0] }, 'shut', 'portcullis')
m.layouts = {
  long: { name: 'The long way', desc: 'North bridge, east ramp, near crown bridge.', movers: { span: 'north', crown: 'near', westgate: 'shut' } },
  short: { name: 'West gate open', desc: 'The west ramp leads straight to the core.', movers: { span: 'mid', crown: 'far', westgate: 'open' } },
  south: { name: 'South bridge', desc: 'They cross in the south and come over the far crown bridge.', movers: { span: 'south', crown: 'far', westgate: 'shut' } },
  mid: { name: 'Centre bridge', desc: 'They cross under the pendulum.', movers: { span: 'mid', crown: 'near', westgate: 'shut' } },
}
m.plan = ['mid', 'long', 'south', 'short', 'mid', 'south', 'short', 'long', 'mid', 'short', 'south', 'mid']
m.endless = { long: ['L', 'M'], short: ['L', 'R'], south: ['L', 'M', 'R'], mid: ['L', 'M', 'R'] }

m.hazard('pendulum', 'pendulum', { name: 'The Pendulum', at: [0, 22.5, 0], len: 13, swing: 8, axis: 0, shoot: 1.7, target: [0, 13, 0], follow: 'span', cool: 26, look: 'pendulum', tip: 'Sweeps the moving bridge for ten seconds.' })
m.hazard('weightW', 'drop', { name: 'Counterweight', at: [-21, 13, 18], floor: 0.8, r: 4.4, dmg: 380, shoot: 1.5, look: 'weight', chain: 15.4, tip: 'Crushes the foot of the west ramp.' })
m.hazard('weightE', 'drop', { name: 'Counterweight', at: [21, 21, -18.5], floor: 8.6, r: 4.4, dmg: 380, shoot: 1.5, look: 'weight', chain: 30, tip: 'Crushes the foot of the east ramp.' })

m.pad([0, 0, 9], [11, 8, 9]).pad([0, 0, -10], [-10.5, 8, -15.5]).pad([12, 8, -9], [14.5, 16, 0]).pad([-9, 8, 2], [-5, 16, 10.5]).pad([22, 16, 22], [0, 16, 21], 4)
m.anchor(0, 14, -14).anchor(0, 14, 14).anchor(0, 20, 0).anchor(9, 21, 10).anchor(-21, 21.5, 0)
m.spawn('L', [0, 0, -21], Math.PI, 2.4).spawn('R', [20, 0, -20], Math.PI / 2).spawn('M', [16, 8, 21], 0)
m.climber('C1', [[-25.05, 0.5, -20, 'w'], [-25.05, 12, -4, 'w'], [-25.05, 19.6, 12, 'w'], [-24.5, 20.05, 12.5, 'u'], [-23.95, 19.6, 13, 'e'], [-23.95, 16.5, 13, 'e'], [-23.4, 16.05, 13, 'u']])
m.climber('C2', [[-25.05, 0.5, 22, 'w'], [-25.05, 14, 6, 'w'], [-25.05, 19.6, 18, 'w'], [-24.5, 20.05, 18.5, 'u'], [-23.95, 19.6, 19, 'e'], [-23.95, 16.5, 19, 'e'], [-23.4, 16.05, 19, 'u']])
m.flight('F1', [0, 10, -52], [0, 20, -22], [2, 21, 4]).flight('F2', [50, 12, 10], [28, 20, 14], [10, 20, 16])
m.bossSpots = [{ pos: [34, -7, -12], yaw: Math.PI / 2 }, { pos: [34, 1, 0], yaw: Math.PI / 2 }, { pos: [34, 9, 10], yaw: Math.PI / 2 }]
m.waves = [
  [['grunt', 12, 'L', 0, 1], ['runner', 5, 'M', 8, 0.8]],
  [['grunt', 12, 'L', 0, 0.9], ['shield', 5, 'M', 4, 1.6], ['flyer', 5, 'F1', 12, 1]],
  [['runner', 12, 'L', 0, 0.6], ['creeper', 6, 'C1', 5, 1.2], ['shield', 5, 'R', 8, 1.4], ['sapper', 3, 'M', 12, 2]],
  [['grunt', 14, 'L', 0, 0.7], ['ogre', 2, 'R', 4, 6], ['hexer', 2, 'L', 8, 3], ['flyer', 8, 'F2', 14, 0.8]],
  [['shield', 8, 'L', 0, 1], ['grunt', 14, 'M', 2, 0.7], ['sapper', 4, 'R', 8, 2], ['creeper', 8, 'C2', 12, 0.8]],
  [['ogre', 3, 'L', 0, 6], ['runner', 14, 'M', 4, 0.5], ['hexer', 3, 'R', 8, 3], ['flyer', 10, 'F1', 14, 0.7]],
  [['grunt', 20, 'L', 0, 0.5], ['shield', 8, 'R', 4, 1], ['sapper', 5, 'L', 10, 2], ['creeper', 10, 'C1', 12, 0.7]],
  [['ogre', 4, 'L', 0, 5], ['hexer', 4, 'M', 6, 2.5], ['runner', 18, 'M', 8, 0.4], ['flyer', 12, 'F2', 16, 0.6]],
  [['grunt', 22, 'L', 0, 0.45], ['shield', 10, 'M', 4, 0.9], ['sapper', 6, 'R', 8, 1.8], ['ogre', 3, 'R', 12, 5], ['creeper', 10, 'C2', 14, 0.7]],
  [['runner', 24, 'L', 0, 0.35], ['ogre', 4, 'R', 6, 4], ['hexer', 4, 'L', 8, 2.5], ['flyer', 14, 'F1', 14, 0.5], ['sapper', 5, 'L', 18, 2]],
  [['ogre', 6, 'L', 0, 4], ['shield', 12, 'M', 2, 0.8], ['grunt', 20, 'R', 8, 0.5], ['creeper', 12, 'C1', 12, 0.6], ['creeper', 8, 'C2', 16, 0.7], ['hexer', 4, 'M', 14, 2.5]],
  [['colossus', 1, 'R', 2, 1], ['grunt', 20, 'L', 0, 1.8], ['runner', 14, 'M', 14, 1], ['shield', 8, 'R', 24, 2.5], ['sapper', 4, 'L', 34, 5], ['ogre', 3, 'L', 44, 10], ['flyer', 10, 'F1', 50, 1.5]],
]
m.boss = 'colossus'; m.bossSpawn = 'R'
m.loot = [2, 5, 8, 10]
for (const [x, y, z, r, a, s] of [[0, 4, 27, 9, 'z', 0.12], [-30, 10, -14, 10, 'x', -0.1], [14, -6, -28, 8, 'z', 0.16], [-12, 19, 29, 6, 'z', -0.2], [0, -16, 0, 20, 'y', 0.05], [-31, 0, 12, 7, 'x', 0.15]]) m.deco('gear', [x, y, z], r, a, s)
for (const [x, z] of [[-23, -23], [23, -23], [23, 23], [9, 23]]) m.deco('lamp', [x, 8, z])
for (const [x, z] of [[-9.4, 23.4], [5.4, 23.4], [23.4, 23.4], [12.6, -3.4], [-23.2, 23.4]]) m.deco('lamp', [x, 16, z])
for (const [x, z] of [[-23, 23], [23, 23], [23, -23]]) m.deco('lamp', [x, 0, z])
m.deco('gate', [0, 0, -23.9], 's', 6, 5).deco('gate', [23.9, 0, -20], 'w', 5, 5).deco('gate', [16, 8, 23.9], 'n', 5, 5)
m.deco('rail', [-10, 16, 24, 6, 16, 24]).deco('rail', [12, 16, 24, 24, 16, 24]).deco('rail', [24, 16, -4, 24, 16, 24]).deco('rail', [8, 8, 24, 13, 8, 24])
m.theme = { sky: ['#1c4f9c', '#5aa5dc', '#d8ebf2'], fog: '#a9cbe0', fogD: [70, 260], sun: '#ffeccb', sunI: 2.9, sunDir: [0.5, 0.75, -0.35], amb: '#a9c8ee', ambG: '#8a6a4a', ambI: 1.3, stone: '#a39a98', brick: '#8f6f66', cobble: '#7c8294', trim: '#a8a09c', brass: '#c98f45', roof: '#6b5140', metal: '#b98d4a', wood: '#8a5f3c', clouds: true, music: { root: 41, scale: 'dorian', bpm: 126, seed: 23 } }
export default m
