import { Level } from './builder.js'

// 3. One shaft, climbed twice. Up the inside to 40 m for the first key, down to the vault for the second and the lift,
// then through the clock and on to the belfry, where the Bellfounder works.
const L = new Level('bellshaft', 'The Bell Shaft', 'Eighty-six metres of stairs. Something at the top is still hammering.')
L.par = 450
L.theme = { ink: '#0d0c0e', shade: '#2c3a3c', accent: '#c9742a', fog: '#2c3230', fogD: [55, 190], lamp: '#ffe2a8', glass: '#4ac0a0', glassLight: '#d8f0d0', sky: ['#14181c', '#33524e', '#e0b060'], ambient: '#4d5450', trim: '#9a937c', trim2: '#7c7662', metal: '#6a6450', mats: { brick: '#8f8d78', stone: '#858573', cobble: '#74756a', tile: '#8c8a76', plate: '#77765f', riveted: '#7d7a64', grate: '#747256', trim: '#bdb28e', vault: '#565848', bone: '#cfc4ae' } }

// --- the ringers' door
L.room([-7, 0, 32, 7, 9, 54], 'crypt', { ribs: 7, lamps: [[0, 43]], lamp: 1.1 }).start([0, 0, 51], 0)
L.fill([3.6, 0, 39, 7, 1.7, 44], 'stone').dig([7, 4, 38, 13, 8, 46], 'crypt').light([10, 6.6, 42], '#ffe2a8', 0.9, 8).secret('perch', [7.4, 4, 38, 13, 8, 46], 'Above the door-ward').item('relic:magnet', [10.5, 4, 44]).item('armor:25', [11.6, 4, 42]).item('ammo:30', [10.5, 4, 39.6])
L.foe('penitent', [-3, 0, 37], Math.PI).foe('penitent', [2, 0, 35], Math.PI).foe('ratchet', [-4, 0, 34], Math.PI).foe('martyr', [0, 0, 33.5], Math.PI).item('hp:10', [-5.6, 0, 46]).deco('statue', { pos: [-5.2, 0, 52], yaw: -2.6, s: 0.8 }).deco('candles', { pos: [-5.4, 0, 40], n: 7 })
L.gate([-4, 0, 24, 4, 6.5, 32], 'z', 'crypt').door('d1', [-4, 0, 27.4, 4, 6.5, 28.6])

// --- the shaft: ramps along the walls, landings in the corners, bells across the middle
L.dig([-24, 0, -24, 24, 84, 24], 'shaft')
L.ramp([17, 0, -17, 24, 10, 17], 'z', -1, 'tile').fill([17, 9.2, -24, 24, 10, -17], 'tile')
L.fill([-24, 19.2, -24, -17, 20, -17], 'tile').ramp([-24, 20, -17, -17, 30, 17], 'z', 1, 'tile').fill([-24, 29.2, 17, -17, 30, 24], 'tile')
L.fill([14.9, 39.2, 7, 24, 40, 24], 'tile').fill([17, 49.2, -24, 24, 50, -17], 'tile').ramp([-17, 50, -24, 17, 60, -17], 'x', -1, 'tile').fill([-24, 59.2, -24, -17, 60, -17], 'tile')
L.ramp([-24, 60, -17, -17, 70, 17], 'z', 1, 'tile').fill([-24, 69.2, 17, -17, 70, 24], 'tile').ramp([-17, 70, 17, 17, 80, 24], 'x', 1, 'tile').fill([17, 79.2, 17, 24, 80, 24], 'tile').ramp([17, 80, -1, 24, 86.5, 17], 'z', -1, 'tile')
L.fill([-24, 50, -1, 24, 51.2, 1], 'trim').fill([-1, 82, -24, 1, 83.2, 24], 'trim')
L.hazard('bell', { pivot: [0, 50, 0], len: 25, amp: 0.74, period: 4.6, axis: 'x', r: 2.6 }).hazard('bell', { pivot: [0, 82, 0], len: 27, amp: 0.68, period: 5, axis: 'z', r: 2.6, phase: 0.3 }).hazard('bell', { pivot: [0, 82, 0], len: 16.5, amp: 1.12, period: 4.2, axis: 'x', r: 2.6 })
for (const y of [8, 24, 40, 56, 72]) L.light([-13, y, 13], '#ffe2a8', 1.15, 30).light([13, y + 4, -13], '#ffe2a8', 1.15, 30).light([13, y - 4, 13], '#ffd090', 0.8, 22).light([-13, y + 8, -13], '#ffd090', 0.8, 22)
for (const [y, n] of [[13, 's'], [13, 'e'], [33, 'n'], [35, 's'], [38, 'e'], [55, 'w'], [57, 'e'], [66, 's'], [30, 'w'], [72, 'w']]) { const p = { s: [0, y, -24], n: [0, y, 24], e: [-24, y, 0], w: [24, y, 0] }[n]; L.window(p, n, 4, 9, '#4ac0a0', 0.9) }
L.deco('gear', { pos: [-23.6, 45, -10], r: 4, axis: 'x', speed: 0.2 }).deco('gear', { pos: [-23.6, 50.5, -4.4], r: 2.8, axis: 'x', speed: -0.29 }).deco('gear', { pos: [8, 42, -23.6], r: 5, speed: 0.16 }).deco('statue', { pos: [-13, 0, 19], yaw: -2.5, s: 1.3 }).deco('statue', { pos: [13, 0, 20], yaw: 2.5, s: 1.3 })
L.fill([-1.8, 0, -1.8, 1.8, 0.9, 1.8], 'trim').item('weapon:thurible', [0, 0.9, 0]).fill([-16, 0, -12, -11, 1.8, -7], 'stone').fill([6, 0, -15, 11, 1.8, -11], 'stone')
L.item('hp:25', [-20, 0, 20], [-20, 0, -20]).item('ammo:30', [14, 0, -20], [22, 10, -22]).item('armor:25', [-13.5, 1.8, -9.5]).keg([-9, 0, 10], [3, 0, 15], [-18, 0, -4])
L.arena('base', [-6, 0, -6, 6, 6, 6], { locks: ['d1', 'sa'], waves: [
  [['penitent', -14, 0, 4], ['penitent', 13, 0, 4], ['penitent', -6, 0, -18], ['penitent', 6, 0, -19], ['penitent', 0, 0, -14], ['penitent', 3, 0, 11], ['ratchet', -20, 0, 14], ['ratchet', -20, 0, -14]],
  [['seraph', -10, 9, -10], ['seraph', 10, 10, 10], ['censer', -19, 0, -19], ['penitent', 0, 0, 18], ['penitent', -14, 0, 14], ['cantor', 20.5, 10, -20], ['martyr', 0, 0, -20], ['ratchet', 13, 0, -4]]] })
L.checkpoint([17, 10, -24, 24, 14, -17], [20.5, 10, -20.5], 0)
L.dig([24, 26, -3, 33, 31.5, 7], 'crypt').fill([17.6, 25.2, -4, 24, 26, 8], 'grate').light([28, 29.6, 2], '#ffe2a8', 1.1, 10).deco('candles', { pos: [23, 26, -2.6], n: 6, r: 0.5 }).secret('halo', [24.4, 26, -3, 33, 31.5, 7], 'The bat gallery').item('weapon:halo', [30, 26, 2]).item('ammo:30', [31.6, 26, 5.6]).deco('candles', { pos: [31.6, 26, -1.4], n: 9 })

// --- the scriptorium: readers on the high shelves
L.gate([18, 10, -28, 23, 16, -24], 'z', 'nave').door('sa', [18, 10, -26.6, 23, 16, -25.4])
L.room([-22, 10, -62, 38, 31, -28], 'nave', { ribs: 10, pil: 10, lamps: [[26, -46], [6, -38], [-16, -46], [8, -56]], lamp: 1.2 })
L.fill([-22, 10, -62, -12, 20, -28], 'tile').fill([-12, 10, -62, 0, 15, -50], 'tile').fill([-12, 10, -50, -6, 15, -36], 'tile').fill([-12, 10, -36, -6, 20, -28], 'tile').ramp([0, 10, -62, 12, 15, -56], 'x', -1, 'tile').ramp([-12, 15, -50, -6, 20, -36], 'z', 1, 'tile')
L.fill([32, 10, -62, 38, 17, -54], 'trim').fill([32, 10, -36, 38, 16, -28], 'trim').fill([16, 10, -62, 24, 15.5, -59.6], 'trim')
for (const [x, z] of [[6, -48], [15, -44], [24, -52], [24, -38], [8, -34]]) L.fill([x - 0.8, 10, z - 3, x + 0.8, 13.2, z + 3], 'trim')
for (const x of [-4, 12, 28]) L.window([x, 17, -62], 's', 3.4, 8, '#4ac0a0', 0.9)
L.item('hp:25', [35, 10, -46], [-9, 15, -59]).item('ammo:30', [2, 10, -30], [-19, 20, -59]).item('armor:25', [35, 17, -58]).keg([12, 10, -30], [30, 10, -45], [2, 10, -53]).pad([29, 10, -33], [35, 16, -32], 2.5).pad([29.5, 10, -52], [35, 17, -58], 2.5).ring(14, 23, -46)
L.dig([24, 10, -63.4, 28, 13.4, -62], 'crypt').door('s1', [24, 10, -63.4, 28, 13.4, -62], { secret: true, mat: 'brick' }).dig([20, 10, -72, 32, 15, -63.4], 'crypt').light([26, 13.4, -68], '#ffe2a8', 1.1, 10).secret('spring', [20, 10, -72, 32, 15, -63.6], 'Forbidden shelves').item('relic:spring', [26, 10, -69.5]).item('hp:25', [22, 10, -65]).deco('candles', { pos: [23, 10, -61], n: 3, r: 0.3 }).deco('candles', { pos: [29, 10, -61], n: 3, r: 0.3 })
L.arena('scrip', [4, 10, -56, 28, 14, -33], { locks: ['sa', 'sb'], waves: [
  [['lector', 35, 17, -57.5], ['penitent', 2, 10, -32], ['penitent', 2, 10, -46], ['penitent', 20, 10, -56], ['penitent', 28, 10, -58], ['cantor', -9, 15, -56], ['ratchet', 30, 10, -40]],
  [['lector', -16, 20, -40], ['lector', 35, 16, -31], ['censer', 3, 10, -40], ['ratchet', 28, 10, -56], ['ratchet', 12, 10, -52], ['penitent', 20, 10, -33], ['penitent', 30, 10, -48], ['penitent', 11, 10, -40]],
  [['lector', 20, 15.5, -60.8], ['seraph', 8, 20, -46], ['seraph', 24, 21, -46], ['cantor', -16, 20, -34], ['cantor', -4, 15, -52], ['ratchet', 2, 10, -32], ['penitent', 2, 10, -46], ['penitent', 28, 10, -58]]] })
L.hint([4, 10, -40, 23, 14, -29], 'A thin pink line is a Lector taking aim. Break its lens, or haul yourself up to it.')
L.gate([-22, 20, -28, -18, 26, -24], 'z', 'nave').door('sb', [-22, 20, -26.6, -18, 26, -25.4], { after: 'scrip' })
L.foe('penitent', [-20.5, 24.3, -4], 0).foe('penitent', [-20.5, 26.6, 4], 0).foe('ratchet', [-20.5, 30, 20], 0).foe('seraph', [4, 32, 6], 1).item('hp:10', [-22.6, 25, -2], [-22.6, 27.9, 8])

// --- the ringers' loft: the first key
L.gate([-22, 30, 24, -18, 36, 28], 'z', 'nave').door('lo', [-22, 30, 25.4, -18, 36, 26.6]).checkpoint([-23, 30, 18, -17, 34, 24], [-20, 30, 21], Math.PI)
L.room([-34, 30, 28, 34, 48, 62], 'foundry', { ribs: 11, pil: 11, lamps: [[-22, 46], [2, 40], [24, 54], [24, 34]], lamp: 1.2 })
L.fill([-6, 30, 50, 14, 35, 62], 'plate').ramp([-18, 30, 55, -6, 35, 62], 'x', 1, 'plate').fill([14, 30, 50, 34, 35, 62], 'plate').fill([14, 30, 28, 34, 40, 44], 'plate').ramp([26, 35, 44, 34, 40, 58], 'z', -1, 'plate').fill([26, 30, 44, 34, 35, 50], 'plate')
L.fill([-28, 30, 40, -24, 31.8, 46], 'riveted').fill([-10, 30, 34, -6, 31.8, 40], 'riveted').fill([4, 30, 40, 8, 32.2, 44], 'riveted').deco('cauldron', { pos: [-30, 30, 58], s: 1 }).deco('gear', { pos: [-10, 40, 61.6], r: 4.4, speed: 0.3 }).deco('gear', { pos: [-3, 43.6, 61.6], r: 3, speed: -0.44 }).deco('chain', { pos: [-14, 48, 42], len: 9 })
L.hazard('bell', { pivot: [-2, 47, 44], len: 13, amp: 0.8, period: 3.8, axis: 'x', r: 2.2 }).hazard('faller', { pos: [-22, 42, 40], floor: 30, top: 48, r: 6.5, dmg: 190 })
L.item('hp:25', [-31, 30, 31], [10, 35, 60]).item('ammo:30', [10, 30, 30], [31, 35, 60]).item('armor:25', [-26, 31.8, 43]).keg([-16, 30, 50], [0, 30, 32], [10, 30, 47]).pad([10, 30, 34], [18, 40, 36], 3)
L.arena('loft', [-24, 30, 31, 10, 34, 50], { locks: ['lo', 'lx'], gives: [['key:cog', 24, 40, 36]], waves: [
  [['penitent', -30, 30, 50], ['penitent', -14, 30, 32], ['penitent', 0, 30, 47], ['penitent', 10, 30, 38], ['ratchet', -30, 30, 36], ['cantor', 4, 35, 54], ['cantor', 18, 40, 40], ['martyr', -20, 30, 58]],
  [['censer', -28, 30, 52], ['lector', 30, 40, 32], ['seraph', -10, 40, 46], ['ratchet', 10, 30, 47], ['ratchet', -4, 30, 31], ['penitent', -30, 30, 31], ['penitent', -14, 30, 48], ['martyr', 11, 30, 30]],
  [['censer', 8, 30, 36], ['censer', -8, 30, 46], ['lector', 16, 40, 30], ['lector', 10, 35, 60], ['seraph', 0, 41, 40], ['cantor', 18, 40, 42], ['ratchet', -30, 30, 36], ['ratchet', -20, 30, 58], ['penitent', -14, 30, 32]]] })
L.gate([18, 40, 24, 22, 46, 28], 'z', 'nave').door('lx', [18, 40, 25.4, 22, 46, 26.6], { after: 'loft' })
L.trigger([15, 40, 15, 24, 44, 24], { key: 'cog', say: 'A long way down. Falling does not hurt you.' })

// --- the counterweight vault: the second key, and the lift
L.gate([-4, 0, -30, 4, 7, -24], 'z', 'crypt').door('vd', [-4, 0, -27.6, 4, 7, -26.4], { key: 'cog' }).dig([-4, -12, -54, 4, 7, -30], 'crypt').stairs([-4, -12, -52, 4, 0, -30], 'z', 1, 'stone').light([0, 4, -36], '#ffe2a8', 1, 14).light([0, -4, -48], '#ffe2a8', 0.9, 13)
L.room([-24, -12, -94, 24, 5, -54], 'crypt', { ribs: 10, pil: 10, lamps: [[-13, -64], [13, -64], [0, -84]], lamp: 1.15 })
for (const [x, z] of [[-13, -74], [13, -74]]) L.fill([x - 2, -12, z - 2, x + 2, 5, z + 2], 'riveted')
L.mover('w1', [[-4, -12, -78, 4, -8, -70]], { path: [[0, 0, 0], [0, 9, 0]], speed: 4, wait: 1.6, mat: 'riveted' })
L.fill([-24, -12, -94, -17, -7, -84], 'stone').ramp([-24, -12, -84, -19, -7, -73], 'z', -1, 'stone').fill([17, -12, -94, 24, -7, -84], 'stone').ramp([19, -12, -84, 24, -7, -73], 'z', -1, 'stone').deco('chain', { pos: [0, 5, -74], len: 5 }).deco('skulls', { pos: [10, -12, -58], n: 10, r: 1.4 })
L.lever('lift', [0, -10.6, -93.5], 's', { opens: ['up'] }).light([0, -8, -91], '#5ad8ff', 0.9, 9).item('hp:25', [-21, -7, -91], [21, -12, -57]).item('ammo:30', [21, -7, -91], [-21, -12, -57]).item('armor:25', [0, -12, -64]).keg([-8, -12, -88], [8, -12, -88], [-20, -12, -66])
L.crack('k1', [-25.5, -12, -70, -24, -8.6, -66]).dig([-25.5, -12, -70, -24, -8.6, -66], 'crypt').dig([-36, -12, -74, -25.5, -7, -62], 'crypt').light([-31, -8.6, -68], '#ffe2a8', 1.1, 10).secret('mantle', [-36, -12, -74, -25.7, -7, -62], 'The ash cellar').item('relic:censer', [-33.5, -12, -68]).item('ammo:50', [-34, -12, -72.4]).deco('skulls', { pos: [-34, -12, -64], n: 12, r: 1.2 })
L.arena('vault', [-18, -12, -88, 18, -6, -60], { locks: ['vd'], gives: [['key:moon', 0, -12, -87]], waves: [
  [['penitent', -12, -12, -86], ['penitent', 12, -12, -86], ['penitent', -18, -12, -60], ['penitent', 18, -12, -60], ['censer', 0, -12, -90], ['cantor', -20, -7, -88], ['cantor', 20, -7, -88], ['ratchet', 7, -12, -80]],
  [['censer', -12, -12, -90], ['censer', 12, -12, -90], ['martyr', -20, -12, -68], ['martyr', 20, -12, -68], ['martyr', 0, -12, -82], ['ratchet', -7, -12, -58], ['ratchet', 7, -12, -58], ['lector', 20, -7, -90], ['penitent', -8, -12, -66], ['penitent', 8, -12, -66]]] })
L.mover('up', [[7, 0, 7, 14.5, 0.4, 14.5]], { path: [[0, 0, 0], [0, 39.6, 0]], speed: 10, mode: 'ride', locked: true, mat: 'grate' }).hint([-6, 0, -23, 6, 6, -14], 'The lift is running.')
L.foes.push(...[['seraph', [10, 20, 0]], ['seraph', [-8, 44, 4]]].map(([type, pos]) => ({ type, pos, yaw: 0 })))

// --- the clock: behind the moon door
L.gate([24, 40, 17, 28, 46, 23], 'x', 'shaft').door('mo', [25.4, 40, 17, 26.6, 46, 23], { key: 'moon' }).checkpoint([16, 40, 16, 24, 45, 24], [20, 40, 20], -Math.PI / 2)
L.room([28, 40, -24, 60, 64, 26], 'shaft', { ribs: 10, lamps: [[38, 14], [50, -4]], lamp: 1.1, drop: 10 }).light([32, 55, -18], '#ffe2a8', 1, 16).light([54, 50, 14], '#ffd090', 1, 20).light([34, 46, 18], '#ffd090', 0.8, 15)
L.fill([48, 40, -24, 60, 45, -8], 'plate').ramp([52, 40, -8, 60, 45, 8], 'z', -1, 'plate').fill([34, 40, -24, 48, 45, -17], 'plate').ramp([35, 45, -24, 48, 50, -17], 'x', -1, 'plate').fill([28, 40, -24, 35, 50, -13], 'plate')
L.fill([36, 40, 2, 40, 41.8, 7], 'riveted').fill([46, 40, 14, 50, 42.4, 18], 'riveted').light([44, 60, 0], '#ffe2a8', 1.2, 22)
L.deco('gear', { pos: [59.6, 52, 12], r: 6.5, axis: 'x', speed: 0.14 }).deco('gear', { pos: [59.6, 56, 0.6], r: 4, axis: 'x', speed: -0.23 }).deco('gear', { pos: [44, 53, 25.6], r: 6, speed: 0.18 }).deco('gear', { pos: [34, 56, 25.7], r: 3.4, speed: -0.32 }).deco('gear', { pos: [28.4, 54, -2], r: 4.5, axis: 'x', speed: 0.25 })
L.hazard('bell', { pivot: [43, 63, 0], len: 21, amp: 0.62, period: 4.4, axis: 'z', r: 2.5 }).item('hp:25', [57, 40, 23], [57, 45, -21]).item('ammo:30', [31, 40, -10], [30.5, 50, -22]).item('armor:25', [48, 42.4, 16]).keg([32, 40, 4], [56, 40, 14], [46, 40, -13]).ring(44, 54, -2)
L.arena('clock', [32, 40, -6, 56, 45, 22], { locks: ['mo', 'ck'], waves: [
  [['penitent', 32, 40, -4], ['penitent', 44, 40, -14], ['penitent', 56, 40, 20], ['penitent', 34, 40, 22], ['lector', 31.5, 50, -17], ['cantor', 54, 45, -14], ['ratchet', 46, 40, -4], ['ratchet', 42, 40, 22]],
  [['censer', 34, 40, 10], ['seraph', 36, 52, 8], ['seraph', 52, 52, 8], ['lector', 57, 45, -21], ['cantor', 50, 45, -20], ['ratchet', 32, 40, -4], ['martyr', 56, 40, 12], ['martyr', 44, 40, -14], ['penitent', 42, 40, 22]],
  [['censer', 46, 40, 21], ['censer', 34, 40, -6], ['lector', 31.5, 50, -17], ['seraph', 44, 54, 4], ['ratchet', 56, 40, 20], ['ratchet', 44, 40, -14], ['cantor', 54, 45, -14], ['penitent', 34, 40, 22], ['penitent', 50, 40, 10]]] })
L.gate([24, 50, -23, 28, 56, -17], 'x', 'shaft').door('ck', [25.4, 50, -23, 26.6, 56, -17], { after: 'clock' })

// --- the last stairs
L.foe('penitent', [6, 53.8, -20.5], -Math.PI / 2).foe('penitent', [-4, 56.8, -20.5], -Math.PI / 2).foe('lector', [-20.5, 60, -20.5], -Math.PI / 2).foe('seraph', [6, 66, 0], 1).foe('ratchet', [-20.5, 64.4, -4], 0).foe('penitent', [-20.5, 66.5, 3], 0).foe('cantor', [-20.5, 70, 20.5], 0).foe('martyr', [-6, 73.9, 20.5], Math.PI / 2).foe('penitent', [2, 76.2, 20.5], Math.PI / 2).foe('ratchet', [20.5, 80, 20.5], Math.PI / 2)
L.item('hp:25', [-22, 60, -22], [22.6, 80, 22.6]).item('ammo:50', [-22, 70, 22]).item('armor:25', [0, 51.2, 0]).checkpoint([17, 80, 17, 24, 84, 24], [20.5, 80, 20.5], 0).ring(0, 60, 12).ring(0, 74, -10)

// --- the belfry
L.dig([17, 84, -1, 24, 86.5, 17], 'open').sky([-32, 86.5, -32, 32, 122, 32], 88.7).dig([-10, 88.7, -32, 10, 97, -31], 'open').door('hatch', [17, 86, -1, 24, 86.5, 17], { startOpen: true, mat: 'plate' })
for (const [x, z] of [[-24, -24], [24, -24], [-24, 24], [24, 24]]) L.fill([x - 1.6, 86.5, z - 1.6, x + 1.6, 101, z + 1.6], 'brick')
for (const z of [-24, 24]) L.fill([-24, 99, z - 0.7, 24, 101, z + 0.7], 'trim')
for (const x of [-24, 24]) L.fill([x - 0.7, 99, -24, x + 0.7, 101, 24], 'trim')
L.fill([-14, 86.5, -14, -9, 88.1, -9], 'stone').fill([-14, 86.5, 9, -9, 88.1, 14], 'stone').fill([9, 86.5, -14, 14, 88.1, -9], 'stone')
L.light([0, 106, 0], '#ffe6b8', 2, 46).light([-22, 94, 0], '#ffd090', 1, 20).light([22, 94, -10], '#ffd090', 1, 20).light([0, 94, -26], '#ffd090', 1, 18).deco('skyline', { at: [0, 40, 0], r0: 80, r1: 130, n: 22, h: 60 }).light([0, 90, -27], '#ff9048', 1.2, 14).deco('cauldron', { pos: [-26, 86.5, -14], s: 1.2 }).deco('cauldron', { pos: [-26, 86.5, 14], s: 1.2 })
L.hazard('bell', { pivot: [0, 100, 24], len: 11, amp: 0.7, period: 3.6, axis: 'x', r: 2 }).hazard('bell', { pivot: [-24, 100, 0], len: 11, amp: 0.7, period: 3.9, axis: 'z', r: 2 })
L.item('hp:50', [28, 86.5, -28], [-28, 86.5, 28]).item('ammo:50', [28, 86.5, 28], [-28, 86.5, -28], [-11.5, 88.1, -11.5]).item('armor:50', [11.5, 88.1, -11.5]).item('hp:25', [-11.5, 88.1, 11.5]).ring(0, 101, 0).pad([28, 86.5, 0], [11.5, 88.1, -11.5], 4).pad([0, 86.5, 28], [-11.5, 88.1, 11.5], 4)
L.arena('founder', [-22, 86.5, -22, 15, 92, 22], { locks: ['hatch', 'ex'], waves: [[['bellfounder', 0, 86.5, -20]]] })
L.dig([-3, 86.5, -40, 3, 93, -31], 'nave').door('ex', [-3, 86.5, -35.6, 3, 93, -34.4], { after: 'founder' }).exit([-3, 86.5, -40, 3, 92, -36], { after: 'founder' }).light([0, 90, -38], '#ffb070', 1.4, 9)
L.goal('weapon:thurible', 'base', 'scrip', 'loft', 'key:cog', 'vault', 'key:moon', 'lift', 'clock', 'founder', 'exit')
L.views = [[0, 0, 52, 0, 0.05], [0, 0, 22, 0, 0.5], [0, 0, 20, 0, 0.05], [20.5, 10, -20, 2.2, 0.35], [20, 10, -30, 0.8, 0.1], [-16, 20, -58, -2.2, -0.1], [-20, 20, -20, 3.14, 0.1], [-20, 30, 30, -2.6, 0.05], [18, 40, 42, 1, -0.2], [20, 40, 20, 0.8, -0.6], [0, -12, -56, 0, 0.05], [30, 40, 20, -0.9, 0.15], [31, 50, -20, -2.4, -0.2], [20, 50, -20, 1.3, 0.25], [-20, 70, 20, -0.7, -0.3], [20, 86.5, -6, 0.9, 0.1], [0, 86.5, 26, 0, 0.12], [31, 26, 2, 1.57, 0]]
export default L.done()
