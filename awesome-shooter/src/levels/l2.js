import { Level } from './builder.js'

// 2. A foundry on both banks of a molten river. Two keys: one in the casting house, one behind the furnaces.
const L = new Level('slagworks', 'The Slagworks', 'They melt the bells down here. Then they melt the ringers.')
L.par = 430
L.theme = { ink: '#0b0c12', shade: '#2c3246', accent: '#b8452a', fog: '#2a2a38', fogD: [50, 170], lamp: '#dfe6ff', sconce: '#ffd2a0', flame: '#ffb35a', glass: '#ff8a3a', glassLight: '#ffc090', trim: '#7f8696', trim2: '#5f6678', metal: '#565d70', sky: ['#10121c', '#3a2a34', '#c8602a'], ambient: '#454b62', mats: { brick: '#7f8492', stone: '#7b8090', cobble: '#666b7a', tile: '#828898', plate: '#6d7485', riveted: '#727a8c', grate: '#666d7e', trim: '#a3a9b8', vault: '#4d5262' } }

// --- the dock
L.room([-13, 0, 52, 13, 10, 76], 'foundry', { ribs: 8, pil: 8, lamps: [[0, 64]], lamp: 1.2 })
L.fill([-13, 0, 66, -7, 2.4, 73], 'riveted').fill([8, 0, 56, 13, 3, 62], 'riveted').fill([5, 0, 57.5, 8, 1.4, 60.5], 'riveted')
L.start([0, 0, 73], 0).foe('penitent', [-6, 0, 58], Math.PI).foe('penitent', [4, 0, 55], Math.PI).foe('penitent', [0, 0, 57], Math.PI).foe('ratchet', [-9, 0, 55], Math.PI)
L.item('ammo:30', [-10, 2.4, 70]).item('hp:10', [10.5, 3, 59]).keg([6, 0, 54]).deco('chain', { pos: [-8, 10, 60], len: 5 }).deco('pipe', { a: [-12.4, 7, 52], b: [-12.4, 7, 76], r: 0.4 }).deco('pipe', { a: [12.4, 8, 52], b: [12.4, 8, 76], r: 0.5 })

// --- the belts: one carries you in, one carries you out, and hammers fall on the quick one
L.gate([-4, 0, 48, 4, 6, 52], 'z', 'foundry').door('d1', [-4, 0, 49.4, 4, 6, 50.6])
L.room([-10, 0, 22, 10, 9, 48], 'foundry', { ribs: 7, lamps: [[-5, 35]], lamp: 1.1 })
L.fill([-7, 0, 23.5, -2, 0.5, 47], 'plate', { belt: [0, 6.5] }).fill([2, 0, 23.5, 7, 0.5, 47], 'plate', { belt: [0, -6.5] })
L.hazard('crusher', { box: [2, 4.2, 40, 7, 8.6, 43], drop: 3.7 }).hazard('crusher', { box: [2, 4.2, 33.5, 7, 8.6, 36.5], drop: 3.7, phase: 1.1 }).hazard('crusher', { box: [2, 4.2, 27, 7, 8.6, 30], drop: 3.7, phase: 2.2 })
L.light([4.5, 2.6, 38], '#ff9a50', 0.8, 9).light([4.5, 2.6, 25], '#ff9a50', 0.8, 9).hint([-6, 0, 43, 6, 5, 48], 'A Martyr bursts on whatever it reaches. {kick} it back where it came from.')
L.foe('penitent', [-4.5, 0.5, 28], Math.PI).foe('penitent', [-4.5, 0.5, 32], Math.PI).foe('penitent', [0, 0, 26], Math.PI).foe('martyr', [0, 0, 24], Math.PI).foe('martyr', [4.5, 0.5, 25], Math.PI)
L.dig([10, 0, 33.6, 11.4, 3.4, 36.4], 'foundry').door('s1', [10, 0, 33.6, 11.4, 3.4, 36.4], { secret: true, mat: 'riveted' }).dig([11.4, 0, 30, 20, 5, 40], 'crypt').light([16, 3, 35], '#ffd2a0', 1.1, 10).secret('brand', [11.6, 0, 30, 20, 5, 40], 'Behind the hammers').item('relic:brand', [17.5, 0, 35]).item('ammo:30', [18, 0, 31.4]).deco('candles', { pos: [18.4, 0, 38.4], n: 8 }).deco('candles', { pos: [9.4, 0, 32.4], n: 3, r: 0.3 })

// --- the river: the hub, with a gallery at each end
L.gate([-4, 0, 18, 4, 6, 22], 'z', 'foundry')
L.room([-42, -7, -18, 42, 22, 18], 'foundry', { ribs: 12, lamps: [[-22, 11], [22, 11], [-22, -11], [22, -11]], lamp: 0.95, drop: 8 }).light([0, 9, 13], '#dfe6ff', 1.3, 20).light([0, 9, -13], '#dfe6ff', 1.3, 20).light([-37, 12, 0], '#dfe6ff', 1.2, 18).light([37, 12, 0], '#dfe6ff', 1.2, 18).light([-38, 4, 12], '#ffc090', 0.9, 13).light([38, 4, -12], '#ffc090', 0.9, 13).light([38, 4, 12], '#ffc090', 0.9, 13)
L.fill([-42, -7, 6, 42, 0, 18], 'plate').fill([-42, -7, -18, 42, 0, -6], 'plate').lava([-42, -7, -6, 42, -2.6, 6]).fill([-3, -1.2, -6, 3, 0, 6], 'grate')
L.fill([-42, 6.2, -18, -34, 7, 18], 'grate').fill([34, 6.2, -18, 42, 7, 18], 'grate')
for (const x of [-24, -10, 10, 24]) L.fill([x - 1.2, 0, 14.6, x + 1.2, 22, 18], 'riveted').fill([x - 1.2, 0, -18, x + 1.2, 22, -14.6], 'riveted')
L.fill([-19, -7, -2, -15, -0.6, 2], 'riveted').fill([15, -7, -2, 19, -0.6, 2], 'riveted').fill([-30, 0, 8, -27, 1.6, 12], 'riveted').fill([27, 0, -12, 30, 1.6, -8], 'riveted')
L.deco('cauldron', { pos: [-30, 0, -14], s: 1.2 }).deco('cauldron', { pos: [30, 0, 14.5], s: 1.2 }).deco('gear', { pos: [0, 13, -17.6], r: 4.4, speed: 0.22 }).deco('gear', { pos: [6.8, 10, -17.7], r: 2.6, speed: -0.37 }).deco('gear', { pos: [-7.4, 16, -17.7], r: 3.1, speed: -0.31 })
for (const x of [-32, 32]) L.deco('chain', { pos: [x, 22, 0], len: 13 })
L.ring(-20, 13, 0).ring(20, 13, 0).ring(0, 12, 3).keg([-14, 0, 12], [13, 0, -10], [33, 0, 9])
L.foe('penitent', [-8, 0, 10], 0).foe('penitent', [9, 0, 9], 0).foe('penitent', [-20, 0, -10], 0).foe('cantor', [0, 0, -12], Math.PI).foe('cantor', [22, 0, -12], Math.PI).foe('penitent', [16, 0, -9], Math.PI).foe('ratchet', [-30, 0, -9], Math.PI).foe('censer', [-26, 0, 10], -Math.PI / 2)
L.item('hp:25', [38, 0, -14], [-38, 0, -14]).item('ammo:30', [0, 0, -16]).item('armor:25', [17, -0.6, 0]).item('hp:10', [-17, -0.6, 0])
L.checkpoint([-6, 0, 12, 6, 6, 17.6], [0, 0, 15], 0).hint([-10, 0, 7, 10, 6, 16], 'Shoot the tank on a Censer\'s back.')
L.fill([19, 9.2, -18, 29, 10, -14.6], 'grate').dig([20, 10, -22.6, 32, 14.5, -18], 'crypt').light([26, 12.6, -20.6], '#ffd2a0', 1.1, 10).secret('thurible', [20, 10, -22.6, 32, 14.5, -18.6], 'The founder\'s loft').item('weapon:thurible', [29.5, 10, -20.4]).item('ammo:30', [22, 10, -21.4]).deco('candles', { pos: [31, 10, -21.6], n: 8, r: 0.6 })

// --- casting house: a new gun on a stand, and the crew that wants it back
L.gate([-46, 0, 8, -42, 6, 14], 'x', 'foundry').door('ca', [-44.6, 0, 8, -43.4, 6, 14])
L.room([-84, 0, -6, -46, 15, 36], 'foundry', { ribs: 9, pil: 9, lamps: [[-74, 24], [-54, 4], [-55, 26], [-77, 3]], lamp: 1.05 })
L.dig([-68, -4, -6, -64, 0, 36], 'foundry').dig([-84, -4, 13, -68, 0, 17], 'foundry').lava([-68, -4, -6, -64, -1.1, 36]).lava([-84, -4, 13, -68, -1.1, 17])
for (const b of [[-68, -0.7, 0, -64, 0, 5], [-68, -0.7, 24, -64, 0, 29], [-79, -0.7, 13, -74, 0, 17]]) L.fill(b, 'grate')
L.fill([-84, 0, -6, -76, 4, 4], 'plate').ramp([-76, 0, -6, -69, 4, -1.5], 'x', -1, 'plate').fill([-56, 0, 28, -46, 3.6, 36], 'plate').ramp([-52, 0, 20, -46, 3.6, 28], 'z', 1, 'plate')
L.fill([-60, 0, 16, -56, 2, 21], 'riveted').fill([-79, 0, 24, -74, 2, 28], 'riveted').fill([-58, 0, -3, -55, 1.6, 1], 'riveted')
L.fill([-54.5, 0, 9.5, -51.5, 0.9, 12.5], 'trim').item('weapon:rosary', [-53, 0.9, 11]).light([-53, 5, 11], '#ffe0b0', 1.1, 11)
L.deco('cauldron', { pos: [-81, 4, 0], s: 1 }).deco('furnace', { pos: [-84, 0, 26], n: 'e', w: 5, h: 5 }).light([-81, 3, 26], '#ff8a3a', 1.4, 15).deco('furnace', { pos: [-60, 0, 36], n: 'n', w: 4, h: 4 }).light([-60, 3, 33], '#ff8a3a', 1.1, 12).deco('chain', { pos: [-72, 15, 8], len: 7 }).deco('cauldron', { pos: [-49, 0, 1], s: 0.9 })
L.hazard('faller', { pos: [-74, 9, 9], floor: 0, top: 15, r: 6.5, dmg: 180 }).hazard('faller', { pos: [-59, 9, 9], floor: 0, top: 15, r: 6.5, dmg: 180 })
L.item('hp:25', [-81, 0, 33], [-49, 3.6, 34]).item('ammo:30', [-82, 4, 2], [-71, 0, 34]).item('armor:25', [-72, 0, 20]).keg([-62, 0, 30], [-70.5, 0, -1], [-80, 0, 20]).ring(-66, 11, 14).pad([-71, 0, 21], [-80, 4, -2], 3)
L.arena('cast', [-57, 0, 7, -49, 5, 15], { locks: ['ca', 'cb'], waves: [
  [['penitent', -60, 0, 5], ['penitent', -60, 0, 13], ['penitent', -50, 0, 18], ['penitent', -58, 0, 25], ['penitent', -50, 0, 4], ['ratchet', -72, 0, 8], ['ratchet', -72, 0, 22]],
  [['censer', -78, 0, 8], ['martyr', -58, 0, 32], ['martyr', -72, 0, 32], ['cantor', -80, 4, 0], ['cantor', -50, 3.6, 32], ['penitent', -60, 0, 13], ['penitent', -62, 0, -3]],
  [['censer', -72, 0, 20], ['censer', -60, 0, -3], ['ratchet', -50, 0, 18], ['ratchet', -80, 0, 20], ['penitent', -58, 0, 25], ['penitent', -72, 0, 8], ['martyr', -80, 0, 30], ['cantor', -80, 4, 0]]] })

// --- up the pattern loft, and out over the river with the first key
L.gate([-60, 0, -12, -54, 6, -6], 'z', 'foundry').door('cb', [-60, 0, -9.6, -54, 6, -8.4])
L.dig([-66, 0, -36, -46, 17, -12], 'foundry').ramp([-66, 0, -31, -60, 7, -14], 'z', -1, 'plate').fill([-66, 0, -36, -46, 7, -31], 'plate').fill([-52, 0, -31, -46, 7, -12], 'plate')
L.light([-56, 14, -22], '#dfe6ff', 1.3, 20).light([-56, 3, -20], '#ff9a50', 0.8, 12).deco('chain', { pos: [-56, 17, -20], len: 9 }).deco('gear', { pos: [-65.7, 9, -24], r: 3, axis: 'x', speed: 0.4 }).deco('gear', { pos: [-46.3, 12.5, -26], r: 2.6, axis: 'x', speed: -0.4 })
L.fill([-57.2, 7, -34.6, -54.8, 7.9, -32.4], 'trim').item('key:cog', [-56, 7.9, -33.5]).light([-56, 11, -33], '#ff8a80', 1, 9)
L.foe('penitent', [-55, 0, -26], 0).foe('penitent', [-57, 0, -29], 0).foe('ratchet', [-54, 0, -15], 0).foe('cantor', [-49, 7, -33], 0.8).foe('cantor', [-62, 7, -34], 0).foe('penitent', [-49, 7, -20], 1.2)
L.trigger([-60, 7, -36, -52, 11, -31], { key: 'cog', foes: [['martyr', -49, 7, -15], ['martyr', -49, 7, -22], ['ratchet', -56, 0, -18], ['penitent', -63, 7, -33], ['penitent', -49, 7, -28]] })
L.dig([-58, 0, -35, -53, 3.6, -31], 'crypt').door('s2', [-58, 0, -32.2, -53, 3.6, -31], { secret: true, mat: 'riveted' }).light([-55.5, 2.6, -34], '#ffd2a0', 0.8, 7).secret('stores', [-58, 0, -35, -53, 3.6, -32.4], 'Under the loft').item('armor:50', [-57, 0, -34]).item('ammo:50', [-54, 0, -34]).item('hp:50', [-55.5, 0, -34.2]).deco('skulls', { pos: [-55.5, 0, -29.6], n: 5, r: 0.7 })
L.gate([-46, 7, -17, -42, 12.4, -12], 'x', 'foundry').checkpoint([-51, 7, -17.5, -46, 12, -12.5], [-48, 7, -14.5], -Math.PI / 2)
L.foe('seraph', [-20, 11, 6], -1).foe('seraph', [6, 13, -4], -1).foe('cantor', [38, 7, 4], Math.PI / 2)

// --- coal bunkers, behind the cog door
L.gate([42, 0, 8, 46, 6, 14], 'x', 'foundry').door('ce', [43.4, 0, 8, 44.6, 6, 14], { key: 'cog' })
L.room([46, 0, -4, 82, 10, 32], 'foundry', { ribs: 9, lamps: [[56, 24], [74, 6], [74, 24]], lamp: 1.25 }).light([50, 5, 10], '#dfe6ff', 1.1, 13).light([51, 9, 1], '#dfe6ff', 0.9, 12)
L.fill([46, 0, -4, 54, 7, 6], 'plate').ramp([54, 0, -4, 66, 7, 0.5], 'x', -1, 'plate').gate([42, 7, 0, 46, 9.8, 5], 'x', 'foundry')
L.fill([54, 0, 14, 58, 3.4, 26], 'stone').fill([64, 0, 6, 68, 3.4, 18], 'stone').fill([64, 0, 24, 76, 2.4, 28], 'stone').fill([73, 0, 10, 77, 3.4, 18], 'stone')
L.hazard('crusher', { box: [68.2, 5, 8, 72.8, 9.6, 12], drop: 4.9 }).hazard('crusher', { box: [58.4, 5, 16, 63.6, 9.6, 20], drop: 4.9, phase: 1.6 }).light([70.5, 3, 14], '#ff9a50', 0.8, 9).light([50, 4, 28], '#ff9a50', 0.8, 10)
L.item('hp:25', [48, 0, 30], [50, 7, 3]).item('ammo:30', [80, 0, 30], [56, 3.4, 24]).item('armor:25', [75, 3.4, 16]).keg([62, 0, 28], [70, 0, 3], [80, 0, 14]).deco('cage', { pos: [60, 10, 10], len: 3.6 })
L.crack('k1', [82, 0, 20, 83.6, 3.6, 24]).dig([82, 0, 20, 83.6, 3.6, 24], 'crypt')
L.dig([83.6, 0, 16, 91, 5, 28], 'crypt').light([87, 3.4, 22], '#ffd2a0', 1.1, 11).secret('bandolier', [83.8, 0, 16, 91, 5, 28], 'Behind the coal').item('relic:bandolier', [88.6, 0, 22]).item('hp:25', [88, 0, 17.6]).deco('statue', { pos: [89.8, 0, 26], yaw: 1.5, s: 0.7 })
L.arena('coal', [56, 0, 6, 82, 5, 14], { locks: ['ce', 'cd'], waves: [
  [['martyr', 80, 0, 28], ['martyr', 72, 0, 21], ['martyr', 60, 0, 30], ['ratchet', 62, 0, 23], ['ratchet', 80, 0, 6], ['penitent', 78, 0, 2], ['penitent', 70, 0, 21], ['penitent', 60, 0, 10]],
  [['censer', 79, 0, 22], ['cantor', 50, 7, 2], ['cantor', 66, 3.4, 12], ['penitent', 60, 0, 30], ['penitent', 52, 0, 12], ['penitent', 78, 0, 2], ['martyr', 50, 0, 20], ['ratchet', 62, 0, 23]],
  [['censer', 79, 0, 6], ['censer', 60, 0, 29], ['ratchet', 80, 0, 28], ['ratchet', 52, 0, 28], ['martyr', 70, 0, 21], ['cantor', 50, 7, 2], ['penitent', 78, 0, 2], ['penitent', 60, 0, 10]]] })

// --- the sluice: pillars over the melt
L.gate([70, 0, -10, 76, 6, -4], 'z', 'foundry').door('cd', [70, 0, -7.6, 76, 6, -6.4])
L.dig([62, -8, -34, 84, 10, -10], 'foundry').fill([62, -8, -13, 84, 0, -10], 'plate').fill([62, -8, -34, 84, 0, -31], 'plate').lava([62, -8, -31, 84, -3, -13])
L.fill([70, -8, -19, 74, 0, -16], 'riveted').fill([76, -8, -24, 80, 0.8, -21], 'riveted').fill([68, -8, -28, 72, 0, -25], 'riveted').fill([63, -8, -21, 66, 1.6, -18], 'riveted')
L.light([73, 7, -22], '#dfe6ff', 1, 18).ring(73, 7, -22).foe('cantor', [66, 0, -32.4], Math.PI).foe('cantor', [80, 0, -32.4], Math.PI).foe('seraph', [72, 5, -26], Math.PI).item('armor:25', [64.5, 1.6, -19.5]).deco('pipe', { a: [62.5, 5, -10], b: [62.5, 5, -34], r: 0.6 }).deco('pipe', { a: [83.5, 7, -10], b: [83.5, 7, -34], r: 0.6 })

// --- the furnace room: the second key
L.gate([70, 0, -40, 76, 6, -34], 'z', 'foundry').door('ff', [70, 0, -37.6, 76, 6, -36.4])
L.room([48, 0, -72, 92, 16, -40], 'foundry', { ribs: 9, pil: 11, lamps: [[60, -50], [80, -50], [70, -64]], lamp: 1.15 })
for (const x of [58, 70, 82]) L.deco('furnace', { pos: [x, 0, -72], n: 's', w: 5, h: 5.5 }).light([x, 3, -68.5], '#ff8a3a', 1.4, 15)
L.fill([48, 0, -72, 54, 4.5, -60], 'plate').ramp([48, 0, -60, 53, 4.5, -51], 'z', -1, 'plate').fill([86, 0, -72, 92, 4.5, -60], 'plate').ramp([87, 0, -60, 92, 4.5, -51], 'z', -1, 'plate').fill([54, 3.8, -63, 86, 4.5, -60], 'grate')
L.fill([60, 0, -56, 64, 2, -52], 'riveted').fill([76, 0, -54, 80, 2, -50], 'riveted').fill([68.5, 0, -49, 71.5, 1.2, -46], 'trim').hazard('crusher', { box: [66, 5, -58, 74, 12, -53], drop: 4.9 })
L.item('hp:25', [50, 4.5, -70], [90, 0, -42]).item('ammo:30', [90, 4.5, -70], [50, 0, -43]).item('armor:25', [70, 4.5, -61.5]).keg([57, 0, -46], [84, 0, -46], [70, 0, -66]).pad([84, 0, -57], [83, 4.5, -61.5], 3)
L.arena('furn', [52, 0, -62, 88, 6, -44], { locks: ['ff', 'fs'], gives: [['key:moon', 70, 1.2, -47.5]], waves: [
  [['censer', 58, 0, -66], ['censer', 82, 0, -66], ['penitent', 64, 0, -68], ['penitent', 76, 0, -68], ['penitent', 56, 0, -48], ['penitent', 86, 0, -50], ['ratchet', 70, 0, -68]],
  [['cantor', 51, 4.5, -66], ['cantor', 89, 4.5, -66], ['cantor', 64, 4.5, -61.5], ['martyr', 56, 0, -64], ['martyr', 84, 0, -64], ['martyr', 70, 0, -68], ['ratchet', 82, 0, -42], ['ratchet', 57, 0, -42]],
  [['censer', 70, 0, -65], ['seraph', 62, 9, -56], ['seraph', 78, 9, -56], ['cantor', 78, 4.5, -61.5], ['penitent', 60, 0, -48], ['penitent', 80, 0, -46], ['penitent', 56, 0, -64], ['penitent', 84, 0, -64], ['ratchet', 70, 0, -42]]] })
L.dig([42, 0, -50, 48, 6, -44], 'foundry').door('fs', [45, 0, -50, 46.2, 6, -44], { after: 'furn' }).dig([36, 0, -50, 42, 6, -18], 'foundry').light([39, 4.4, -34], '#dfe6ff', 0.9, 13).light([39, 4.4, -46], '#ff9a50', 0.8, 10).item('hp:25', [38, 0, -47]).foe('penitent', [39, 0, -30], Math.PI).foe('penitent', [40, 0, -24], Math.PI)

// --- the bank again, with both keys
L.arena('bank', [-14, 0, -17, 30, 6, -6.5], { key: 'moon', locks: ['mb'], waves: [
  [['ratchet', -30, 0, -9], ['ratchet', -20, 0, -8], ['penitent', -12, 0, -9], ['penitent', -8, 0, -12], ['penitent', -14, 0, 9], ['penitent', 8, 0, 9], ['cantor', -38, 7, -8], ['cantor', 38, 7, 8]],
  [['censer', -26, 0, -9], ['censer', 26, 0, 10], ['martyr', -34, 0, -12], ['martyr', -6, 0, 9], ['martyr', 12, 0, 9], ['seraph', 0, 12, 4], ['penitent', -20, 0, -10], ['penitent', 22, 0, -9], ['cantor', -38, 7, 8]]] })

// --- the Great Furnace
L.gate([-4, 0, -24, 4, 7, -18], 'z', 'foundry').door('mn', [-4, 0, -22.6, 4, 7, -21.6], { key: 'moon' }).door('mb', [-4, 0, -19.8, 4, 7, -18.8], { after: 'bank' }).checkpoint([-6, 0, -18, 6, 6, -13], [0, 0, -15], 0)
L.room([-27, 0, -72, 27, 26, -24], 'foundry', { ribs: 12, pil: 12, lamps: [[-14, -34], [14, -34], [-14, -60], [14, -60]], lamp: 0.9, drop: 12 }).light([-23, 9, -54], '#ffc090', 1, 15).light([23, 9, -54], '#ffc090', 1, 15).light([0, 6, -30], '#dfe6ff', 1.2, 17)
L.dig([-9, -6, -58, 9, 0, -40], 'foundry').lava([-9, -6, -58, 9, -1.6, -40]).fill([-2.5, -6, -58, 2.5, 0, -40], 'grate').hazard('crusher', { box: [-2.5, 6, -51, 2.5, 13, -47], drop: 5.9 })
L.fill([-27, 0, -72, -19, 5, -36], 'plate').ramp([-27, 0, -36, -21, 5, -26], 'z', -1, 'plate').fill([19, 0, -72, 27, 5, -36], 'plate').ramp([21, 0, -36, 27, 5, -26], 'z', -1, 'plate').fill([-19, 4.2, -72, 19, 5, -66], 'grate')
L.deco('furnace', { pos: [0, 5, -72], n: 's', w: 12, h: 13 }).light([0, 11, -67], '#ff8a3a', 2.2, 30).deco('cauldron', { pos: [-14, 0, -29], s: 1.1 }).deco('cauldron', { pos: [14, 0, -29], s: 1.1 }).deco('chain', { pos: [-14, 26, -50], len: 12 }).deco('chain', { pos: [14, 26, -50], len: 12 })
for (const x of [-14, 14]) L.fill([x - 1.5, 0, -47, x + 1.5, 2.2, -43], 'riveted').hazard('faller', { pos: [x, 13, -53], floor: 0, top: 26, r: 6.5, dmg: 190 })
L.pad([-12, 0, -62], [-10, 5, -68.6], 3).pad([12, 0, -62], [10, 5, -68.6], 3).ring(0, 15, -56).ring(-15, 13, -36).ring(15, 13, -36)
L.item('hp:25', [-24, 5, -40], [24, 5, -40]).item('ammo:50', [-24, 5, -70], [24, 5, -70]).item('armor:50', [0, 5, -69]).item('hp:50', [0, 0, -61]).keg([-7, 0, -36], [7, 0, -36], [-16, 0, -64], [16, 0, -64])
L.arena('great', [-18, 0, -62, 18, 9, -30], { locks: ['mn', 'ex'], waves: [
  [['penitent', -14, 0, -60], ['penitent', 14, 0, -60], ['penitent', -6, 0, -62], ['penitent', 6, 0, -62], ['penitent', 0, 0, -63], ['censer', -23, 5, -56], ['cantor', 23, 5, -56], ['ratchet', -14, 0, -38], ['ratchet', 14, 0, -38]],
  [['martyr', -10, 5, -69], ['martyr', 10, 5, -69], ['martyr', 0, 0, -63], ['censer', 23, 5, -60], ['cantor', -23, 5, -46], ['cantor', 23, 5, -46], ['seraph', 0, 13, -58], ['penitent', -14, 0, -58], ['penitent', 14, 0, -58]],
  [['censer', -14, 0, -62], ['censer', 14, 0, -62], ['seraph', -14, 12, -44], ['seraph', 14, 12, -44], ['ratchet', -12, 5, -69], ['ratchet', 12, 5, -69], ['ratchet', 0, 0, -29], ['cantor', 0, 5, -69], ['penitent', -8, 0, -34], ['penitent', 8, 0, -34], ['penitent', -23, 5, -60], ['penitent', 23, 5, -60]]] })
L.gate([-3, 5, -78, 3, 11, -72], 'z', 'foundry').door('ex', [-3, 5, -75.6, 3, 11, -74.4], { after: 'great' }).exit([-3, 5, -80, 3, 10, -75.8], { after: 'great' }).dig([-3, 5, -80, 3, 11, -78], 'foundry').light([0, 9, -78], '#ffb070', 1.5, 10)
L.goal('cast', 'key:cog', 'coal', 'furn', 'key:moon', 'bank', 'great', 'exit')
L.views = [[0, 0, 75, 0, 0], [0, 0, 47, 0, 0], [0, 0, 20, 0, 0.1], [-38, 7, 16, -0.9, -0.2], [40, 7, -4, 1.2, -0.1], [-48, 0, 11, 1.57, 0.05], [-82, 4, -4, -2.4, -0.15], [-48, 7, -14, 1.1, -0.1], [47, 0, 11, -1.57, 0], [48, 7, 5, -2.2, -0.15], [73, 0, -11, 0, -0.1], [73, 0, -41, 0, 0.1], [90, 4.5, -70, 2.2, -0.1], [0, 0, -25, 0, 0.12], [-24, 5, -70, -2.5, -0.1], [23, 10, -24, 3.1, 0]]
export default L.done()
