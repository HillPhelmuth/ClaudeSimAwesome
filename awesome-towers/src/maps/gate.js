import { B } from './builder.js'

// The Sundered Gate. Three crossings over a chasm: a high wooden bridge (west), a causeway (centre), a gatehouse (east).
const m = new B('gate', 'The Sundered Gate')
m.blurb = 'Three crossings over a chasm, one hall to hold.'
m.bounds = { min: [-29, -12, -49], max: [29, 16, 45] }
m.killY = -10
m.core = [0, 0, 34]; m.heroSpawn = [0, 0.1, 26]; m.heroYaw = 0
m.du = 38; m.duGrow = 1; m.scrap = 340
// ground
m.box([-16, -2, -48, 28, 0, -4], 'cobble').box([-28, -2, 4, 28, 0, 44], 'cobble')
m.box([17, -2, -4, 27, 0, 4], 'cobble')
// ramparts and the ramp down
m.box([-28, -2, -48, -16, 6, -4], 'brick').box([-28, 0, 4, -14, 6, 18], 'brick')
m.ramp([-16, 0, -22, -4, 6, -16], 'x', -1, 'brick')
// central arch
m.box([-9, 0, -12, -7, 7, -9], 'brick').box([7, 0, -12, 9, 7, -9], 'brick').box([-9, 7, -12.4, 9, 8.2, -8.6], 'trim')
// wall between the centre and east lanes, with one opening
m.box([13, 0, -48, 15, 7, -14], 'brick').box([13, 0, -9, 15, 7, -4], 'brick')
// gatehouse tunnel
m.box([15, 0, 4, 17, 6, 12], 'brick').box([27, 0, 4, 28, 6, 12], 'brick').box([15, 6, 4, 28, 7, 12], 'trim')
// great hall
m.box([-14, 0, 11, -6, 13, 12], 'brick').box([6, 0, 11, 15, 13, 12], 'brick').box([-6, 8, 11, 6, 13, 12], 'brick')
m.box([-15, 6, 11, -14, 13, 13.5], 'brick').box([-15, 10.5, 13.5, -14, 13, 18], 'brick').box([-15, 0, 18, -14, 13, 44], 'brick')
m.box([14, 0, 12, 15, 13, 26], 'brick').box([14, 5, 26, 15, 13, 31], 'brick').box([14, 0, 31, 15, 13, 44], 'brick')
m.box([-15, 0, 43, 15, 13, 44], 'brick')
m.box([-14, 5.4, 12, -9, 6, 22], 'trim').ramp([-14, 0, 22, -9, 6, 34], 'z', -1, 'trim')
for (const x of [-8, 8]) for (const z of [19, 28, 38]) m.box([x - 0.7, 0, z - 0.7, x + 0.7, 13, z + 0.7], 'trim')
// roof with a skylight over the core
m.box([-15, 13, 11, 15, 14, 30], 'roof').box([-15, 13, 38, 15, 14, 44], 'roof').box([-15, 13, 30, -3, 14, 38], 'roof').box([3, 13, 30, 15, 14, 38], 'roof')
// gate frame on the rampart
m.box([-28, 6, -9.6, -26.6, 11, -7.4], 'brick').box([-17.4, 6, -9.6, -16, 11, -7.4], 'brick').box([-28, 11, -9.6, -16, 12.2, -7.4], 'trim')
// outer walls
m.box([-29, -12, -49, -28, 14, 45], 'brick').box([28, -12, -49, 29, 14, 45], 'brick').box([-29, -12, -49, 29, 14, -48], 'brick').box([-29, -12, 44, 29, 14, 45], 'brick')
// low cover in the north court
m.box([-6, 0, -34, -3, 1.1, -33], 'trim').box([3, 0, -28, 6, 1.1, -27], 'trim').box([19, 0, 20, 22, 1.1, 21], 'trim')

m.mover('eastgate', [[17, 0, 2.6, 27, 5.8, 3.2]], { open: [0, 6.1, 0], shut: [0, 0, 0] }, 'open', 'portcullis')
m.mover('westgate', [[-26.6, 6, -8.8, -17.4, 11, -8.2]], { open: [0, 5.4, 0], shut: [0, 0, 0] }, 'open', 'portcullis')
m.mover('causeway', [B.b([-5, -1.4, -4, 5, 0, 4], 'cobble')], { up: [0, 0, 0], down: [0, -9, 0] }, 'up')
m.layouts = {
  open: { name: 'Gates open', desc: 'All three crossings are open.', movers: {} },
  east: { name: 'East gate shut', desc: 'East lane turns into the centre.', movers: { eastgate: 'shut' } },
  west: { name: 'Rampart shut', desc: 'High lane comes down the ramp.', movers: { westgate: 'shut' } },
  sunk: { name: 'Causeway sunk', desc: 'The centre lane has to go around.', movers: { causeway: 'down' } },
}
m.plan = ['east', 'open', 'west', 'sunk', 'east', 'open', 'sunk', 'west']
m.endless = { open: ['N', 'W', 'E'], east: ['N', 'W', 'E'], west: ['N', 'W', 'E'], sunk: ['N', 'W', 'E'] }

m.bridge('highbridge', [[-26, 5.4, -4, -22.1, 6, 4], [-21.9, 5.4, -4, -18, 6, 4]], { name: 'High bridge', at: [-17, 7.5, 5.6], shoot: 0.8, lever: [-17, 6, 5.6], tip: 'Drops the bridge. The high lane reroutes.' })
m.hazard('lamp1', 'drop', { name: 'Chandelier', at: [0, 9.5, 18], floor: 0, r: 4.4, dmg: 300, el: 'fire', shoot: 1.5, look: 'chandelier', chain: 13, tip: 'Shoot it down. Leaves a fire.' })
m.hazard('lamp2', 'drop', { name: 'Chandelier', at: [0, 9.5, 27], floor: 0, r: 4.4, dmg: 300, el: 'fire', shoot: 1.5, look: 'chandelier', chain: 13, tip: 'Shoot it down. Leaves a fire.' })

m.pad([-11, 0, 7.5], [-20, 6, 10]).pad([10, 0, 7.5], [5, 8.2, -10.5]).pad([22, 0, 24], [21, 7, 8]).pad([5, 0, 22], [-11.5, 6, 16], 2.5)
// The ramp is a detour: the high lane only takes it when the bridge or its gate is closed.
m.costs = [{ min: [-16, 0, -22], max: [-4, 6, -16], cost: 2.5 }]
m.anchor(0, 11.8, 22).anchor(-22, 12.5, 1).anchor(22, 11, -1).anchor(0, 12.5, -10.5).anchor(0, 15.5, 11.5)
m.spawn('N', [0, 0, -44], Math.PI).spawn('W', [-22, 6, -44], Math.PI).spawn('E', [21.5, 0, -44], Math.PI)
m.climber('C1', [[27.95, 4, -46, 'w'], [27.95, 9, -4, 'w'], [27.95, 9, 13, 'w'], [27.95, 1, 21, 'w'], [27.4, 0.05, 22, 'u'], [15.5, 0.05, 23, 'u'], [15.05, 0.6, 23, 'e'], [15.05, 13.4, 23, 'e'], [14.6, 14.05, 23, 'u'], [3.4, 14.05, 33, 'u'], [2.95, 13.5, 33, 'w'], [3.4, 12.95, 33, 'd'], [13.4, 12.95, 34, 'd'], [13.95, 12.4, 34, 'w'], [13.95, 0.5, 34, 'w']])
m.climber('C2', [[-27.95, 9, -46, 'e'], [-27.95, 12.6, -8, 'e'], [-27.95, 9, 6, 'e'], [-27.95, 9, 19.5, 'e'], [-27.95, 1, 25, 'e'], [-27.4, 0.05, 26, 'u'], [-15.5, 0.05, 26, 'u'], [-15.05, 0.6, 26, 'w'], [-15.05, 13.4, 26, 'w'], [-14.6, 14.05, 26, 'u'], [-3.4, 14.05, 35, 'u'], [-2.95, 13.5, 35, 'e'], [-3.4, 12.95, 35, 'd'], [-13.4, 12.95, 37, 'd'], [-13.95, 12.4, 37, 'e'], [-13.95, 0.5, 37, 'e']])
m.flight('F1', [0, 13, -48], [0, 11, -20], [2, 10, 2], [0, 5.5, 10], [0, 5.5, 15])

m.waves = [
  [['grunt', 8, 'N', 0, 1.6]],
  [['grunt', 8, 'N', 0, 1.3], ['runner', 6, 'E', 6, 0.9]],
  [['grunt', 10, 'W', 0, 1.2], ['shield', 3, 'N', 5, 2.5], ['runner', 6, 'E', 14, 0.7]],
  [['grunt', 10, 'N', 0, 1], ['creeper', 5, 'C1', 4, 1.6], ['flyer', 5, 'F1', 14, 1.2], ['shield', 3, 'E', 16, 2]],
  [['grunt', 12, 'W', 0, 0.9], ['sapper', 3, 'N', 6, 3], ['runner', 10, 'E', 12, 0.6], ['creeper', 4, 'C2', 16, 1.4]],
  [['ogre', 1, 'N', 2, 1], ['grunt', 14, 'N', 0, 0.8], ['hexer', 2, 'W', 6, 4], ['shield', 5, 'W', 8, 1.4], ['flyer', 6, 'F1', 20, 1]],
  [['grunt', 14, 'N', 0, 0.7], ['sapper', 4, 'E', 4, 3], ['creeper', 6, 'C1', 8, 1], ['creeper', 6, 'C2', 14, 1], ['ogre', 2, 'W', 12, 8], ['hexer', 2, 'N', 18, 3]],
  [['battery', 1, 'N', 4, 1], ['grunt', 16, 'W', 0, 1.6], ['runner', 10, 'E', 12, 1], ['sapper', 3, 'E', 25, 5], ['shield', 5, 'N', 30, 2], ['flyer', 6, 'F1', 36, 1.2]],
]
m.boss = 'battery'; m.bossSpawn = 'N'
m.loot = [2, 5]
for (const [x, z, n] of [[-6.05, 10.95, 'n'], [6.05, 10.95, 'n']]) m.deco('torch', [x * 1.25, 4.4, z], n)
for (const z of [16, 24, 33, 41]) { m.deco('torch', [13.95, 4.6, z === 24 ? 23.5 : z], 'w'); if (z > 20) m.deco('torch', [-13.95, 4.6 + (z < 34 ? 4 : 0), z], 'e') }
for (const z of [-40, -28]) { m.deco('torch', [12.95, 3.6, z], 'w'); m.deco('torch', [15.05, 3.6, z], 'e') }
m.deco('torch', [-26.6, 9, -7.35], 's').deco('torch', [-17.4, 9, -7.35], 's')
for (const x of [-10, 10]) m.deco('banner', [x, 11.5, 10.94], 'n', '#8c2f3b')
for (const z of [21.5, 35.5]) { m.deco('banner', [13.94, 11.5, z], 'w', '#2f5d8c'); m.deco('banner', [-13.94, 11.5, z], 'e', '#2f5d8c') }
m.deco('banner', [0, 11.5, 42.94], 'n', '#8c2f3b')
m.deco('gate', [0, 0, -47.9], 's', 6, 7).deco('gate', [-22, 6, -47.9], 's', 6, 6).deco('gate', [21.5, 0, -47.9], 's', 6, 7)
m.deco('crenel', [-16.4, 6, -48, -16, 6, -23], 1).deco('crenel', [-16.4, 6, -15, -16, 6, -10], 1).deco('crenel', [-28, 6, 17.6, -15, 6, 18], 1)
m.deco('crenel', [-9, 8.2, -12.4, 9, 8.2, -12], 1).deco('crenel', [15, 7, 4, 28, 7, 4.4], 1)
m.deco('rocks', [-28, -10, -4, 28, 0, 4])
m.theme = { sky: ['#1a2147', '#5a4a86', '#f0a070'], fog: '#5f5688', fogD: [55, 170], sun: '#ffc78a', sunI: 3.0, sunDir: [-0.55, 0.62, 0.42], amb: '#9a95c0', ambG: '#6a4a40', ambI: 1.45, stone: '#8d86a0', brick: '#9a8a92', cobble: '#7d7a90', trim: '#b9a58c', roof: '#5c4b66', metal: '#6d7488', wood: '#8a5f3c', music: { root: 38, scale: 'minor', bpm: 116, seed: 4 } }
export default m
