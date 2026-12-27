import { Level } from './builder.js'

// 4. A nave of coloured glass over a cellar of bones. Three wings, three keys, in any order, and one gate with three locks.
const L = new Level('ossuary', 'The Glass Ossuary', 'The windows are awake. Mind where the light falls.')
L.par = 470
L.theme = { ink: '#0d0b14', shade: '#332f4a', accent: '#7a5cff', fog: '#2a2740', fogD: [55, 180], lamp: '#f0e8ff', sconce: '#ffe0b8', glass: '#7a5cff', glassLight: '#d8ccff', trim: '#a9a2c0', trim2: '#7f789a', metal: '#6a6484', sky: ['#121022', '#2f2a5a', '#b8a8ff'], ambient: '#454160', mats: { brick: '#8a84a2', stone: '#7f7996', cobble: '#6e6884', tile: '#928cab', plate: '#6f698a', riveted: '#777193', grate: '#6a6486', trim: '#c9c2dc', vault: '#565070', bone: '#d8cfbd' } }
const V = '#7a5cff', R = '#e8e0ff'

// --- the porter's cell
L.room([-7, 0, 62, 7, 8, 80], 'crypt', { ribs: 6, lamps: [[0, 71]], lamp: 1.1 }).start([0, 0, 77], 0)
L.foe('penitent', [-3, 0, 66], Math.PI).foe('penitent', [3, 0, 65], Math.PI).foe('martyr', [0, 0, 63.5], Math.PI).item('ammo:30', [5, 0, 78]).deco('skulls', { pos: [-5, 0, 64], n: 9, r: 1.1 }).deco('candles', { pos: [5.6, 0, 68], n: 7 })
L.gate([-3, 0, 58, 3, 5.5, 62], 'z', 'crypt')

// --- the turning room: learn the wall before it matters
L.room([-14, 0, 34, 14, 11, 58], 'bone', { pil: 7, lamps: [[-8, 46], [8, 46]], lamp: 1.15 })
L.hazard('spinner', { id: 'turn', pos: [0, 0, 46], half: 9, h: 5, thick: 1.2, every: 4.5 }).hint([-6, 0, 50, 6, 5, 58], 'The walls turn. So can you.')
L.foe('penitent', [-9, 0, 39], Math.PI).foe('penitent', [9, 0, 39], Math.PI).foe('penitent', [-4, 0, 37], Math.PI).foe('ratchet', [10, 0, 52], Math.PI).foe('ratchet', [-10, 0, 37], Math.PI).foe('cantor', [5, 0, 36], Math.PI).item('hp:25', [12, 0, 36]).item('armor:25', [-12, 0, 56]).keg([-11.5, 0, 44], [11.5, 0, 48]).deco('skulls', { pos: [12, 0, 56], n: 12, r: 1.2 }).deco('skulls', { pos: [-12, 0, 36], n: 12, r: 1.2 })
L.gate([-4, 0, 30, 4, 7, 34], 'z', 'nave').door('d1', [-4, 0, 31.4, 4, 7, 32.6]).checkpoint([-5, 0, 24, 5, 6, 30], [0, 0, 27], 0)

// --- the glass nave
L.room([-24, 0, -30, 24, 24, 30], 'nave', { ribs: 12, pil: 12, lamps: [[-10, 18], [10, 18], [-10, -18], [10, -18]], lamp: 0.9, drop: 9 })
L.fill([-24, 5.2, -30, -18, 6, 24], 'tile').fill([18, 5.2, -30, 24, 6, 24], 'tile').ramp([-18, 0, -30, -8, 6, -25], 'x', -1, 'tile').ramp([8, 0, -30, 18, 6, -25], 'x', 1, 'tile')
for (const z of [-18, -6, 6, 18]) for (const x of [-15, 15]) L.fill([x - 1.1, 0, z - 1.1, x + 1.1, 24, z + 1.1], 'trim')
for (const z of [-12, 0, 12]) { L.window([-24, 10, z], 'e', 4.5, 11, V, 1).window([24, 10, z], 'w', 4.5, 11, z ? '#d8b0ff' : V, 1) }
L.hazard('beam', { from: [23, 15, 12], to: [-13, 0.2, 12], period: 4.4, duty: 0.5 }).hazard('beam', { from: [-23, 15, 0], to: [13, 0.2, 0], period: 4.4, duty: 0.5, phase: 2.2 }).hazard('beam', { from: [23, 15, -12], to: [-13, 0.2, -12], period: 4.4, duty: 0.5 })
L.light([0, 7, 24], R, 1, 18).light([0, 7, 0], R, 1.1, 22).light([-21, 3, 10], '#ffe0b8', 0.8, 12).light([21, 3, 10], '#ffe0b8', 0.8, 12).light([-21, 3, -10], '#ffe0b8', 0.8, 12).light([21, 3, -10], '#ffe0b8', 0.8, 12).light([0, 7, -24], R, 1, 18)
L.deco('rose', { pos: [0, 17, 30], n: 'n', r: 4.5, color: V }).deco('organ', { pos: [0, 9, -30], n: 's', w: 12, h: 10 }).deco('statue', { pos: [-15, 0, 26], yaw: -2.6, s: 1.2 }).deco('statue', { pos: [15, 0, 26], yaw: 2.6, s: 1.2 })
L.fill([-3, 0, -13, 3, 0.6, -7], 'trim').fill([-1.5, 0.6, -11.3, 1.5, 1.5, -8.7], 'trim').item('weapon:halo', [0, 1.5, -10])
L.item('hp:25', [-21, 0, 22], [21, 0, 22]).item('ammo:30', [-21, 6, 18], [21, 6, 18]).item('armor:25', [-21, 6, -10]).item('ammo:50', [21, 6, -10]).ring(-8, 15, 6).ring(8, 15, -6).pad([-11, 0, 24], [-20, 6, 20], 3).pad([11, 0, 24], [20, 6, 20], 3)
L.arena('altar', [-4, 0, -14, 4, 6, -5], { locks: ['d1', 'w1', 'e1', 'well'], waves: [
  [['deacon', 0, 0, -22], ['penitent', -4, 0, -20], ['penitent', 4, 0, -20], ['penitent', -10, 0, -20], ['penitent', 10, 0, -20], ['penitent', -10, 0, 3], ['penitent', 10, 0, 3], ['cantor', -21, 6, -6], ['cantor', 21, 6, -6]],
  [['deacon', -21, 6, 6], ['lector', 21, 6, 12], ['ratchet', -11, 0, 20], ['ratchet', 11, 0, 20], ['martyr', 0, 0, 27], ['penitent', 6, 0, 24], ['penitent', -6, 0, 24], ['seraph', 0, 13, 6], ['cantor', 21, 6, -2]]] })
L.hint([-10, 0, -20, 10, 6, 6], 'The Deacon lends the others its shell. Kill it first.')

// --- west: the bone maze. Cells of 12 m, two walls that turn at the crossings.
L.gate([-28, 0, 5, -24, 5.2, 11], 'x', 'bone').door('w1', [-26.6, 0, 5, -25.4, 5.2, 11], { after: 'altar' })
L.dig([-76, 0, -22, -28, 7, 26], 'bone')
const v = (x, a, b) => L.fill([x - 1, 0, a, x + 1, 7, b], 'bone'), h = (z, a, b) => L.fill([a, 0, z - 1, b, 7, z + 1], 'bone'), vd = (x, a) => v(x, a, a + 3.5).fill([x - 1, 4.4, a + 3.5, x + 1, 7, a + 8.5], 'bone') && v(x, a + 8.5, a + 12), hd = (z, a) => h(z, a, a + 3.5).fill([a + 3.5, 4.4, z - 1, a + 8.5, 7, z + 1], 'bone') && h(z, a + 8.5, a + 12)
v(-40, 14, 26); vd(-40, 2); vd(-40, -10); vd(-40, -22); vd(-52, 14); v(-52, 8.2, 14); v(-52, -10, -4.2); v(-52, -22, -10); v(-64, 14, 26); vd(-64, 2); v(-64, -3.8, 2); v(-64, -22, -16.2)
hd(14, -76); h(14, -64, -52); hd(14, -52); h(14, -40, -37); h(14, -33, -28); L.fill([-37, 4, 13, -33, 7, 15], 'bone'); h(2, -76, -64); h(2, -64, -58.2); h(2, -45.8, -40); h(2, -40, -28); h(-10, -76, -70.2); h(-10, -57.8, -52); h(-10, -52, -40); hd(-10, -40)
L.hazard('spinner', { id: 'mz1', pos: [-52, 0, 2], half: 6, h: 7, thick: 1.4, every: 5 }).hazard('spinner', { id: 'mz2', pos: [-64, 0, -10], half: 6, h: 7, thick: 1.4, every: 5, phase: 2.5 })
for (const [x, z] of [[-34, 8], [-34, -4], [-46, 20], [-58, 8], [-70, 20], [-46, -4], [-58, -16], [-34, -16], [-46, -16], [-58, 20], [-70, 8], [-70, -4], [-70, -16]]) L.light([x, 4.6, z], z > 10 ? '#ffe0b8' : R, 1.25, 15).deco('candles', { pos: [x + 3.6, 0, z + 3.6], n: 5, r: 0.5 })
for (const [x, z] of [[-31, 0], [-49, 17], [-73, 23], [-55, -20], [-73, -7], [-43, -19]]) L.deco('skulls', { pos: [x, 0, z], n: 10, r: 1 })
L.foe('penitent', [-46, 0, 8], Math.PI / 2).foe('penitent', [-46, 0, 20], 0).foe('ratchet', [-58, 0, 20], 0).foe('martyr', [-58, 0, 8], -Math.PI / 2).foe('deacon', [-70, 0, 8], -Math.PI / 2).foe('penitent', [-68, 0, 10], -Math.PI / 2).foe('penitent', [-68, 0, 5], -Math.PI / 2).foe('ratchet', [-34, 0, -4], 0).foe('martyr', [-46, 0, -4], Math.PI / 2).foe('penitent', [-46, 0, -16], 0).foe('cantor', [-34, 0, -16], Math.PI).foe('censer', [-70, 0, -4], Math.PI).foe('penitent', [-58, 0, -4], 0)
L.item('hp:25', [-70, 0, 22], [-34, 0, -19]).item('ammo:30', [-58, 0, 22], [-46, 0, -18]).item('armor:25', [-46, 0, 23]).keg([-60, 0, -13], [-49, 0, 10])
L.door('s1', [-37, 0, 13, -33, 4, 15], { secret: true, mat: 'bone' }).deco('candles', { pos: [-37.8, 0, 11.6], n: 3, r: 0.3 }).secret('organ', [-39, 0, 15.2, -28, 7, 26], 'The choirmaster\'s cell').item('weapon:organ', [-34, 0, 21]).item('ammo:50', [-30, 0, 24]).light([-34, 4.6, 21], '#ffe0b8', 1.1, 11)

// --- the charnel house: the cog key
L.gate([-73, 0, -26, -67, 5, -22], 'z', 'bone').door('ch', [-73, 0, -24.6, -67, 5, -23.4])
L.room([-80, 0, -58, -46, 14, -26], 'bone', { ribs: 8, pil: 8, lamps: [[-70, -36], [-56, -46], [-58, -33], [-72, -50]], lamp: 1.15 }).light([-49, 10, -42], '#ffe0b8', 1, 16)
L.fill([-54, 0, -58, -46, 6, -26], 'stone').ramp([-54, 0, -58, -68, 6, -52], 'x', 1, 'stone').fill([-80, 0, -58, -74, 3.4, -44], 'stone').ramp([-80, 0, -44, -75, 3.4, -36], 'z', -1, 'stone').fill([-66, 0, -44, -62, 1.8, -40], 'bone')
L.hazard('beam', { from: [-79, 11, -40], to: [-55, 0.2, -40], period: 3.8, duty: 0.45 }).window([-80, 6, -40], 'e', 4, 7, V, 1).deco('skulls', { pos: [-62, 0, -29], n: 16, r: 2 }).deco('cage', { pos: [-64, 14, -36], len: 4 }).deco('cage', { pos: [-72, 14, -50], len: 5 })
L.item('hp:25', [-77, 3.4, -55]).item('ammo:30', [-77, 0, -29], [-50, 6, -55]).item('armor:25', [-64, 1.8, -42]).keg([-57, 0, -34], [-71, 0, -54]).pad([-57, 0, -30], [-51, 6, -33], 3)
L.arena('charnel', [-74, 0, -52, -55, 5, -29], { locks: ['ch', 'cx'], gives: [['key:cog', -50, 6, -42]], waves: [
  [['deacon', -50, 6, -44], ['penitent', -60, 0, -48], ['penitent', -66, 0, -50], ['penitent', -58, 0, -38], ['penitent', -76, 0, -32], ['ratchet', -58, 0, -50], ['cantor', -77, 3.4, -50], ['cantor', -50, 6, -30]],
  [['censer', -60, 0, -49], ['censer', -77, 3.4, -48], ['deacon', -70, 0, -49], ['ratchet', -57, 0, -28], ['ratchet', -76, 0, -30], ['martyr', -50, 6, -52], ['martyr', -58, 0, -50], ['penitent', -70, 0, -30], ['penitent', -58, 0, -42]]] })
L.gate([-46, 6, -32, -24, 11, -26], 'x', 'nave').door('cx', [-44.6, 6, -32, -43.4, 11, -26], { after: 'charnel' }).light([-35, 9.4, -29], R, 0.9, 13).foe('penitent', [-36, 6, -29], Math.PI / 2).foe('martyr', [-30, 6, -29], Math.PI / 2).item('hp:10', [-40, 6, -31], [-33, 6, -27])

// --- east: the gallery of lights
L.gate([24, 0, 5, 28, 5.2, 11], 'x', 'nave').door('e1', [25.4, 0, 5, 26.6, 5.2, 11], { after: 'altar' })
L.room([28, 0, -4, 74, 14, 16], 'nave', { ribs: 9, lamps: [[40, 0], [62, 0]], lamp: 0.9 })
for (let i = 0; i < 6; i++) { const x = 34 + i * 6.4; L.window([x, 5, 16], 'n', 3, 7, i % 2 ? '#d8b0ff' : V, 0.9).hazard('beam', { from: [x, 9, 15.5], to: [x, 0.3, -3.6], period: 3.6, duty: 0.45, phase: i * 0.6 }) }
for (const x of [37.2, 50, 62.8]) L.fill([x - 0.9, 0, 5, x + 0.9, 3.2, 8], 'trim')
L.fill([68, 0, -4, 74, 4, 2], 'trim').item('hp:25', [71, 4, -2]).item('ammo:30', [50, 0, -3]).item('hp:10', [37, 0, 14], [63, 0, 14]).light([51, 4, 13], R, 0.9, 16).light([33, 4, 8], '#ffe0b8', 0.8, 12).light([71, 7, 8], '#ffe0b8', 0.9, 13)
L.foe('lector', [71, 4, -1], Math.PI / 2).foe('penitent', [44, 0, 2], Math.PI / 2).foe('penitent', [47, 0, 12], Math.PI / 2).foe('penitent', [56, 0, 0], Math.PI / 2).foe('cantor', [60, 0, 12], Math.PI / 2).foe('deacon', [66, 0, 9], Math.PI / 2).foe('ratchet', [54, 0, 10], Math.PI / 2).foe('seraph', [58, 7, 5], Math.PI / 2)

// --- the kiln: the big one, and the moon key
L.gate([74, 0, 5, 78, 6, 11], 'x', 'foundry').door('kn', [75.4, 0, 5, 76.6, 6, 11]).checkpoint([68, 0, 4, 74, 5, 12], [70, 0, 8], -Math.PI / 2)
L.room([78, 0, -24, 112, 17, 28], 'foundry', { ribs: 10, pil: 10, lamps: [[88, 14], [102, -8], [102, 16], [88, -8]], lamp: 1.1 }).light([82, 11, -17], '#ffe0b8', 1, 15).light([107, 8, 20], '#ffe0b8', 1, 15)
L.fill([78, 0, -24, 86, 6, -10], 'plate').ramp([86, 0, -24, 98, 6, -18], 'x', -1, 'plate').fill([104, 0, 12, 112, 4, 28], 'plate').ramp([106, 0, 2, 112, 4, 12], 'z', 1, 'plate').fill([92, 0, 0, 96, 2, 5], 'riveted').fill([84, 0, 20, 88, 2, 24], 'riveted')
L.dig([98, -6, -14, 106, 0, -4], 'foundry').lava([98, -6, -14, 106, -1.4, -4]).deco('furnace', { pos: [112, 0, -14], n: 'w', w: 6, h: 6 }).light([108, 4, -15], '#ff9048', 1.2, 14).deco('furnace', { pos: [95, 0, 28], n: 'n', w: 5, h: 5 }).light([95, 4, 25], '#ff9048', 1.1, 13).deco('cauldron', { pos: [82, 0, 16], s: 1 })
L.item('hp:25', [109, 4, 25], [81, 6, -21]).item('ammo:50', [109, 0, -22]).item('armor:25', [94, 2, 2.5]).keg([90, 0, -8], [103, 0, 6], [80, 0, 26]).ring(95, 11, 8).pad([101, 0, 24], [108, 4, 20], 3)
L.arena('kiln', [84, 0, -8, 104, 6, 18], { locks: ['kn', 'kx'], gives: [['key:moon', 82, 6, -17]], waves: [
  [['bellringer', 98, 0, 14], ['penitent', 88, 0, -4], ['penitent', 96, 0, -8], ['penitent', 90, 0, 24], ['penitent', 101, 0, 20]],
  [['censer', 108, 4, 22], ['cantor', 82, 6, -13], ['ratchet', 90, 0, 24], ['ratchet', 109, 0, -8], ['lector', 81, 6, -20], ['martyr', 98, 0, 24], ['martyr', 88, 0, -6]],
  [['bellringer', 90, 0, 22], ['bellringer', 94, 0, -12], ['deacon', 108, 4, 18], ['seraph', 100, 9, 8], ['penitent', 80, 0, 0], ['penitent', 98, 0, 20], ['ratchet', 109, 0, -2]]] })
L.hint([84, 0, -8, 104, 6, 18], 'Jump the ring when the Bellringer strikes the ground.')
L.dig([24, 6, -22, 78, 11, -16], 'nave').door('kx', [75.4, 6, -22, 76.6, 11, -16], { after: 'kiln' }).light([66, 9.4, -19], R, 0.8, 13).light([50, 9.4, -19], R, 0.8, 13).light([34, 9.4, -19], R, 0.8, 13).foe('ratchet', [60, 6, -19], -Math.PI / 2).foe('penitent', [48, 6, -19], -Math.PI / 2).foe('penitent', [45, 6, -18], -Math.PI / 2).foe('cantor', [32, 6, -19], -Math.PI / 2).item('hp:10', [56, 6, -21], [40, 6, -17])
L.crack('k1', [53, 6, -24, 57, 9.4, -22]).dig([53, 6, -24, 57, 9.4, -22], 'bone').dig([49, 6, -34, 61, 11, -24], 'bone').light([55, 9.4, -29], '#ffe0b8', 1.1, 11).secret('relic1', [49, 6, -34, 61, 11, -24.4], 'The glazier\'s store').item('relic:third', [55, 6, -31]).item('ammo:50', [51, 6, -32]).deco('skulls', { pos: [59, 6, -32], n: 9, r: 1 })

// --- below: the undercroft, reached by the well in the nave
L.dig([-5, -14, 12.5, 5, 0, 21.5], 'shaft').door('well', [-5, -0.5, 12.5, 5, 0, 21.5], { after: 'altar', mat: 'grate' }).hint([-8, 0, 9, 8, 4, 24], 'The grate over the well has slid away. It is a soft landing.')
L.room([-26, -14, -28, 26, -4, 28], 'crypt', { ribs: 13, lamps: [[-13, 0], [13, 0], [0, -16]], lamp: 1.15 })
for (const x of [-18, -8, 8, 18]) for (const z of [-20, -7, 7]) L.fill([x - 1.3, -14, z - 1.3, x + 1.3, -4, z + 1.3], 'bone')
for (const x of [-18, 18]) L.fill([x - 1.3, -14, 18.7, x + 1.3, -4, 21.3], 'bone')
L.fill([-26, -14, -28, -20, -10.6, -14], 'stone').ramp([-26, -14, -14, -21, -10.6, -6], 'z', -1, 'stone').fill([20, -14, -28, 26, -10.6, -14], 'stone').ramp([21, -14, -14, 26, -10.6, -6], 'z', -1, 'stone').fill([-2.5, -14, -25, 2.5, -13, -21], 'trim')
L.light([-22, -7, -22], '#ffe0b8', 0.9, 13).light([22, -7, -22], '#ffe0b8', 0.9, 13).light([-20, -9, 14], '#ffe0b8', 0.9, 14).light([20, -9, 14], '#ffe0b8', 0.9, 14).light([0, -8, 17], R, 1, 14)
for (const [x, z] of [[-23, 24], [23, 24], [-12, -26], [12, -26], [-23, 2], [23, 2]]) L.deco('skulls', { pos: [x, -14, z], n: 14, r: 1.6 })
L.item('hp:25', [-23, -10.6, -25], [23, -14, 12]).item('ammo:30', [23, -10.6, -25], [-23, -14, 12]).item('armor:25', [0, -14, -12]).keg([-12, -14, 10], [12, -14, 10], [-4, -14, -18])
L.arena('under', [-16, -14, -14, 16, -8, 11], { locks: [], gives: [['key:eye', 0, -13, -23]], waves: [
  [['deacon', 0, -14, -18], ['penitent', -12, -14, -16], ['penitent', 12, -14, -16], ['penitent', -22, -14, 0], ['penitent', 22, -14, 0], ['penitent', 0, -14, -5], ['martyr', -13, -14, 24], ['martyr', 13, -14, 24]],
  [['censer', -23, -10.6, -20], ['censer', 23, -10.6, -20], ['deacon', -13, -14, 22], ['ratchet', 13, -14, 24], ['ratchet', 0, -14, -27], ['ratchet', -23, -14, 6], ['cantor', 23, -14, 6], ['penitent', -4, -14, 24], ['penitent', 4, -14, 25], ['bellringer', 0, -14, -17]]] })
L.pad([-2.5, -14, 17], [8.5, 0, 17], 3).crack('k2', [-28, -14, 14, -26, -10.6, 18]).dig([-28, -14, 14, -26, -10.6, 18], 'crypt').dig([-38, -14, 10, -28, -9, 22], 'crypt').light([-33, -10.4, 16], '#ffe0b8', 1.1, 11).secret('relic2', [-38, -14, 10, -28.4, -9, 22], 'The sealed crypt').item('relic:scorch', [-35.5, -14, 16]).item('hp:50', [-33, -14, 20.4]).deco('statue', { pos: [-37, -14, 11.4], yaw: -2.2, s: 0.8 })

// --- the high ledge: only the hook gets you there
L.fill([-4, 14.2, 25, 4, 15, 30], 'trim').ring(0, 20, 20).secret('perch', [-4, 15, 25, 4, 20, 30], 'Under the rose').item('relic:incense', [0, 15, 28]).item('armor:50', [2.6, 15, 28]).item('ammo:50', [-2.6, 15, 28]).pad([0, 0, -20], [0, 15, 27.4], 5)

// --- three locks
L.gate([-4, 0, -52, 4, 7, -30], 'z', 'nave').door('k_cog', [-4, 0, -33.6, 4, 7, -32.4], { key: 'cog' }).door('k_moon', [-4, 0, -38.6, 4, 7, -37.4], { key: 'moon' }).door('k_eye', [-4, 0, -43.6, 4, 7, -42.4], { key: 'eye' }).light([0, 5, -36], R, 0.8, 9).light([0, 5, -41], R, 0.8, 9).light([0, 5, -48], R, 0.9, 11).checkpoint([-4, 0, -51, 4, 6, -45], [0, 0, -46.5], 0).item('hp:50', [-2.6, 0, -49]).item('ammo:50', [2.6, 0, -49]).door('gate', [-4, 0, -51.6, 4, 7, -50.4])

// --- the reliquary
L.room([-30, 0, -96, 30, 26, -52], 'nave', { ribs: 11, pil: 11, lamps: [[-16, -64], [16, -64], [-16, -84], [16, -84]], lamp: 0.95, drop: 11 })
L.fill([-30, 0, -96, -22, 5, -62], 'tile').ramp([-28, 0, -62, -22, 5, -53], 'z', -1, 'tile').fill([22, 0, -96, 30, 5, -62], 'tile').ramp([22, 0, -62, 28, 5, -53], 'z', -1, 'tile').fill([-22, 4.2, -96, 22, 5, -90], 'tile')
for (const [x, z] of [[-11, -68], [11, -68], [-11, -82], [11, -82]]) L.fill([x - 1.3, 0, z - 1.3, x + 1.3, 26, z + 1.3], 'trim')
L.hazard('spinner', { id: 'big', pos: [0, 0, -75], half: 9, h: 3, thick: 1.4, every: 6 })
for (const [z, p] of [[-68, 0], [-82, 2.3]]) L.window([-30, 11, z], 'e', 5, 12, V, 1).window([30, 11, z], 'w', 5, 12, '#d8b0ff', 1).hazard('beam', { from: [p ? 29 : -29, 16, z + 4], to: [p ? -16 : 16, 0.2, z + 4], period: 4.6, duty: 0.45, phase: p })
L.deco('rose', { pos: [0, 17, -96], n: 's', r: 6, color: V }).light([0, 16, -91], '#d8ccff', 1.6, 26).light([0, 7, -75], R, 1.1, 20).light([0, 7, -58], R, 1, 15).light([-26, 9, -78], '#ffe0b8', 0.9, 14).light([26, 9, -78], '#ffe0b8', 0.9, 14)
L.pad([-14, 0, -86], [-12, 5, -92.5], 3).pad([14, 0, -86], [12, 5, -92.5], 3).ring(0, 14, -75).ring(-16, 14, -60).ring(16, 14, -60)
L.item('hp:25', [-26, 5, -64], [26, 5, -64], [0, 0, -87]).item('ammo:50', [-26, 5, -93], [26, 5, -93]).item('armor:50', [0, 5, -93]).keg([-18, 0, -58], [18, 0, -58], [-18, 0, -88], [18, 0, -88])
L.arena('choir', [-20, 0, -90, 20, 9, -57], { locks: ['gate', 'ex'], waves: [
  [['deacon', 0, 0, -87], ['penitent', -8, 0, -86], ['penitent', 8, 0, -86], ['penitent', -16, 0, -80], ['penitent', 16, 0, -80], ['penitent', -4, 0, -84], ['penitent', 4, 0, -84], ['cantor', -26, 5, -70], ['cantor', 26, 5, -70], ['lector', 0, 5, -93]],
  [['bellringer', -14, 0, -78], ['censer', 26, 5, -80], ['deacon', -26, 5, -80], ['ratchet', 16, 0, -86], ['ratchet', 16, 0, -72], ['martyr', -6, 0, -88], ['martyr', 6, 0, -88], ['seraph', -8, 12, -84], ['seraph', 8, 12, -84]],
  [['bellringer', 14, 0, -86], ['bellringer', -14, 0, -86], ['deacon', 0, 5, -93], ['lector', -26, 5, -88], ['lector', 26, 5, -88], ['censer', 0, 0, -86], ['ratchet', -16, 0, -62], ['ratchet', 16, 0, -62], ['penitent', -8, 0, -60], ['penitent', 8, 0, -60], ['penitent', 0, 0, -58]]] })
L.gate([-3, 5, -102, 3, 11, -96], 'z', 'nave').door('ex', [-3, 5, -99.6, 3, 11, -98.4], { after: 'choir' }).exit([-3, 5, -104, 3, 10, -99.8], { after: 'choir' }).dig([-3, 5, -104, 3, 11, -102], 'nave').light([0, 9, -102], '#ffe0b8', 1.5, 10)
L.goal('altar', 'charnel', 'key:cog', 'kiln', 'key:moon', 'under', 'key:eye', 'choir', 'exit')
L.views = [[0, 0, 79, 0, 0], [0, 0, 57, 0, 0], [0, 0, 29, 0, 0.1], [21, 6, 20, 0.7, -0.15], [-14, 0, -24, -2.5, 0.15], [-30, 0, 8, 1.57, 0], [-46, 0, 8, 1.1, 0], [-70, 0, -27, 0.1, 0.05], [-50, 6, -30, 1, -0.2], [30, 0, 8, -1.57, 0.05], [79, 0, 8, -1.57, 0.05], [109, 4, 26, 0.7, -0.15], [0, -14, 26, 0, 0.05], [0, 0, -53, 0, 0.12], [-26, 5, -94, -2.5, -0.1], [2, 15, 28.6, 0, -0.35]]
export default L.done()
