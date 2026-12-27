import { Level } from './builder.js'

// 1. The ruined west front of a cathedral, its cloister, its crypt, and at last its roof. One key.
const L = new Level('narthex', 'Ash Narthex', 'The doors were open. That should have worried you.')
L.par = 390
L.theme = { ink: '#0d0b12', shade: '#39324a', accent: '#c42a1c', fog: '#3a2c3c', fogD: [45, 170], lamp: '#ffd79a', glass: '#ff4a34', glassLight: '#ffc49a', sky: ['#1a1622', '#6a3530', '#e8894a'], ambient: '#2b2a36', mats: { brick: '#98908a', stone: '#8f8a86', cobble: '#7d7875', tile: '#948d86', trim: '#b9ad98', bone: '#cfc4ae' } }

// --- porch: open sky, a climb to the balcony over the door
L.sky([-16, 0, 46, 16, 30, 74], 11).dig([-16, 11, 46, 16, 26, 47], 'open').deco('skyline', { at: [0, -14, 58], from: 0.15, to: 3, n: 11, r0: 44, r1: 80, h: 42 })
L.fill([-16, 0, 64, -12, 2.6, 69], 'stone').fill([-16, 0, 57, -12, 5.2, 62], 'stone').fill([-16, 0, 49, -12, 8, 54], 'stone').fill([-10, 9.4, 46, 10, 10.4, 49], 'trim')
L.fill([12, 0, 52, 16, 3, 60], 'stone').fill([6, 0, 60, 8, 1.1, 66], 'stone').fill([-7, 0, 54, -4, 1.1, 56], 'stone')
L.deco('rose', { pos: [0, 16.6, 46], n: 's', r: 4.6, color: '#ff4a34' }).light([0, 16, 50], '#ffb27a', 1.5, 20).light([0, 13, 64], '#ffd2a8', 1.5, 34).light([8, 9, 54], '#ffc090', 0.7, 18)
for (const x of [-13, 13]) L.deco('buttress', { pos: [x, 0, 46], n: 's', h: 16 })
L.deco('statue', { pos: [13.6, 3, 56], yaw: 1.4, s: 1.1 }).deco('statue', { pos: [-9, 0, 71], yaw: -2.6, s: 1.3 }).deco('candles', { pos: [6, 0, 48], n: 9 }).deco('candles', { pos: [-6, 0, 48], n: 9 }).deco('banner', { pos: [7, 9.2, 46], n: 's', h: 6 }).deco('banner', { pos: [-7, 9.2, 46], n: 's', h: 6 }).deco('skulls', { pos: [10, 0, 70] })
L.start([0, 0, 69], 0).hint([-15, 0, 60, 15, 8, 73], '{jump} twice to double jump. {dash} to dash, in the air too.')
L.foe('penitent', [-5, 0, 51], Math.PI).foe('penitent', [6, 0, 50], Math.PI).foe('penitent', [1, 0, 48], Math.PI)
L.secret('balcony', [-10, 10.4, 46, 10, 14, 49.5], 'Over the door').item('armor:50', [0, 10.4, 47.6]).item('ammo:50', [6, 10.4, 47.6])

// --- vestibule: the Confessor waits on an altar
L.gate([-4, 0, 42, 4, 8.6, 46], 'z', 'nave').door('v1', [-4, 0, 43.4, 4, 8.6, 44.6])
L.room([-12, 0, 26, 12, 11, 42], 'nave', { ribs: 6, pil: 6, lamps: [[0, 34]], lamp: 1.1 }).sconce([-12, 3.4, 30, 'e'], [12, 3.4, 30, 'w'], [-12, 3.4, 38, 'e'], [12, 3.4, 38, 'w'])
L.fill([-1.6, 0, 32.4, 1.6, 0.9, 35.6], 'trim').fill([-2.4, 0, 31.6, 2.4, 0.45, 36.4], 'trim').item('weapon:confessor', [0, 0.9, 34])
L.deco('candles', { pos: [-3.6, 0, 34], n: 10 }).deco('candles', { pos: [3.6, 0, 34], n: 10 }).deco('statue', { pos: [-9.6, 0, 40], yaw: 3.6, s: 0.9 }).deco('statue', { pos: [9.6, 0, 40], yaw: 2.7, s: 0.9 })
L.arena('vest', [-3, 0, 31, 3, 5, 37], { locks: ['v1', 'v2'], waves: [[['penitent', -9, 0, 29], ['penitent', 9, 0, 29], ['penitent', -9, 0, 36], ['penitent', 9, 0, 36]], [['penitent', 0, 0, 28], ['penitent', -6, 0, 28], ['penitent', 6, 0, 28], ['penitent', -4, 0, 40], ['penitent', 4, 0, 40]]] })
L.gate([-4, 0, 22, 4, 8.6, 26], 'z', 'nave').door('v2', [-4, 0, 23.4, 4, 8.6, 24.6])

// --- nave: the hub. Aisles below, galleries above, a shaft into the crypt in the middle
L.room([-19, 0, -34, 19, 20, 22], 'nave', { ribs: 9, pil: 9, lamps: [[-6, 14], [6, -16]], lamp: 1.25 })
L.fill([-19, 6.4, -26, -13, 7.2, 22], 'tile').fill([13, 6.4, -26, 19, 7.2, 22], 'tile')
for (const x of [-13, 11.4]) for (const z of [-24, -12, 0, 12]) L.fill([x, 0, z - 0.8, x + 1.6, 20, z + 0.8], 'trim')
L.fill([-10, 0, -34, 10, 1.8, -24], 'tile').stairs([-6, 0, -24, 6, 1.8, -19], 'z', -1, 'tile')
L.fill([-19, 0, -34, -13, 4.4, -28], 'stone').fill([13, 0, -34, 19, 4.4, -28], 'stone').fill([-13, 0, -34, -10, 3, -30], 'stone').fill([10, 0, -34, 13, 3, -30], 'stone')
L.deco('organ', { pos: [0, 1.8, -34], n: 's', w: 13, h: 12 }).light([0, 9, -28], '#ffb27a', 1.3, 19).fill([-2.5, 1.8, -30, 2.5, 2.9, -28], 'trim').deco('candles', { pos: [-4.5, 1.8, -29], n: 9 }).deco('candles', { pos: [4.5, 1.8, -29], n: 9 })
for (const z of [-18, -6, 6, 17]) L.window([-19, 9.5, z], 'e', 3, 7.5, '#ff4a34', 0.75).window([19, 9.5, z], 'w', 3, 7.5, '#ff7a3a', 0.75)
for (const z of [-20, -6, 6, 16]) L.light([-16, 3.6, z], '#ffc58a', 0.55, 10).light([16, 3.6, z], '#ffc58a', 0.55, 10)
L.foe('penitent', [-7, 0, 6], Math.PI).foe('penitent', [8, 0, 2], Math.PI).foe('penitent', [-15, 0, 10], Math.PI).foe('penitent', [15, 0, -14], Math.PI).foe('cantor', [0, 1.8, -26], Math.PI).foe('penitent', [6, 0, -16], Math.PI)
L.item('hp:25', [16, 0, 17], [-16, 0, 17]).item('ammo:50', [8, 1.8, -31.5]).item('armor:25', [-16, 7.2, 16]).item('ammo:50', [-16, 7.2, -10]).item('hp:10', [16, 7.2, -20], [16, 7.2, -14])
L.ring(0, 13, 2).keg([9, 0, -10], [-9, 0, 14], [16, 0, 4])
L.dig([19, 7.2, 12.5, 20.6, 11, 15.5], 'crypt').crack('r1', [19, 7.2, 12.5, 20.6, 11, 15.5]).dig([20.6, 7.2, 9, 26, 12, 19], 'crypt').light([23, 10, 14], '#ffd79a', 1, 11).secret('rosary', [20.8, 7.2, 9, 26, 12, 19], 'Beads behind plaster').item('weapon:rosary', [23.4, 7.2, 14]).item('ammo:50', [24.6, 7.2, 10.4]).deco('candles', { pos: [24.6, 7.2, 17.6], n: 8 })
L.checkpoint([-6, 0, 16, 6, 6, 21], [0, 0, 19], 0)
L.trigger([-18, 0, -18, -14, 5, 18], { say: 'Green drops are health. They only fall when you kill up close.' })

// --- cloister: a garden under the sky with a walk around it
L.gate([-27, 0, -9, -19, 6.2, -3], 'x', 'nave').door('cl', [-23.6, 0, -9, -22.4, 6.2, -3])
L.sky([-61, 0, -26, -27, 24, 14], 11).dig([-28, 11, -26, -27, 20, 14], 'open').deco('skyline', { at: [-44, -8, -6], from: 2.1, to: 4.3, n: 9, r0: 50, r1: 80, h: 36 })
L.fill([-61, 4.7, -26, -27, 5.5, -20], 'tile').fill([-61, 4.7, 8, -27, 5.5, 14], 'tile').fill([-61, 4.7, -20, -55, 5.5, 8], 'tile')
for (const x of [-52, -44, -36]) for (const z of [-20.6, 7.4]) L.fill([x - 0.6, 0, z, x + 0.6, 4.7, z + 1.2], 'trim')
L.ramp([-55, 0, -8, -51, 5.5, 5], 'z', -1, 'stone').fill([-55, 0, -13, -51, 5.5, -8], 'stone')
L.dig([-46, -9, -9, -42, 0, -5], 'crypt').fill([-46.8, 0, -9.8, -41.2, 0.9, -9], 'trim').fill([-46.8, 0, -5, -41.2, 0.9, -4.2], 'trim').fill([-46.8, 0, -9, -46, 0.9, -5], 'trim').fill([-42, 0, -9, -41.2, 0.9, -5], 'trim')
L.dig([-46, -9, -13, -32, -4.6, -5], 'crypt').light([-44, -6, -7], '#8fd8ff', 0.9, 9).light([-35, -6.4, -9], '#ffd79a', 1, 10).secret('well', [-46, -9, -13, -32, -5, -5], 'Down the well').item('relic:sabaton', [-34.5, -9, -9]).item('hp:25', [-36, -9, -11.6]).pad([-42.9, -9, -7], [-49, 0, -7], 3).deco('skulls', { pos: [-33.4, -9, -6.4] })
L.light([-44, 12, -6], '#ffcfa4', 1.6, 32).light([-32, 3.4, -23], '#ffc58a', 0.7, 11).light([-56, 3.4, -23], '#ffc58a', 0.7, 11).light([-58, 3.4, 11], '#ffc58a', 0.7, 11).light([-33, 3.4, 11], '#ffc58a', 0.7, 11)
L.deco('statue', { pos: [-36, 0, -8], yaw: -1.2, s: 1.2 }).deco('candles', { pos: [-39.5, 0, -11.5], n: 8 }).deco('banner', { pos: [-27, 14, -14], n: 'w', h: 6 }).deco('banner', { pos: [-27, 14, 2], n: 'w', h: 6 })
L.pad([-31.5, 0, 3], [-38, 5.5, 11], 2.5).keg([-48, 0, 5], [-34, 0, -17]).ring(-44, 10, -6)
L.item('hp:25', [-58, 0, -23]).item('ammo:50', [-30, 5.5, -23], [-58, 5.5, 11]).item('armor:25', [-58, 5.5, -23])
L.hint([-32, 0, -10, -27, 5, -2], 'A flashing enemy is finished: {kick} it for ammunition. Swapping weapons never waits.')
L.arena('garth', [-58, 0, -18, -31, 9, 6], { locks: ['cl', 'cr'], waves: [
  [['penitent', -56, 0, -23], ['penitent', -32, 0, -23], ['penitent', -56, 0, 11], ['penitent', -32, 0, 11], ['cantor', -44, 5.5, -23]],
  [['cantor', -58, 5.5, -6], ['cantor', -40, 5.5, 11], ['penitent', -38, 0, -15], ['penitent', -48, 0, -15], ['penitent', -40, 0, 4]],
  [['ratchet', -57, 0, -4], ['ratchet', -30, 0, -16], ['cantor', -44, 5.5, -23], ['penitent', -36, 0, 4], ['penitent', -49, 0, 3], ['penitent', -38, 0, -15]]] })

// --- crypt: down the stairs, over the pits, into the bones
L.gate([-50, 0, -32, -44, 6.2, -26], 'z', 'crypt').door('cr', [-50, 0, -29.6, -44, 6.2, -28.4])
L.dig([-50, -10, -54, -44, 6.2, -32], 'crypt').stairs([-50, -10, -52, -44, 0, -32], 'z', 1, 'stone').light([-47, 3, -36], '#ffc58a', 0.9, 13).light([-47, -3.4, -46], '#ffc58a', 0.9, 13).deco('chain', { pos: [-47, 6.2, -42], len: 5 })
L.room([-53, -10, -68, -36, -3, -54], 'crypt', { lamps: [[-45, -61]], lamp: 0.95, drop: 1.6 }).sconce([-53, -7, -58, 'e'], [-53, -7, -64, 'e'])
L.foe('penitent', [-48, -10, -64], 0).foe('penitent', [-42, -10, -65], 0).foe('penitent', [-39, -10, -58], Math.PI / 2).item('hp:10', [-51, -10, -66], [-49.6, -10, -66]).deco('skulls', { pos: [-51, -10, -56] })
L.fill([-50, -10, -61.5, -46.5, -8.9, -59.5], 'trim').fill([-43, -10, -63, -39.5, -8.9, -61], 'trim').checkpoint([-52, -10, -60, -44, -5, -54.2], [-47, -10, -56], 0)
L.dig([-36, -10, -65, -4, -2, -55], 'crypt').dig([-32.5, -40, -65, -26.5, -10, -57], 'crypt').dig([-18.5, -40, -65, -12.5, -10, -55], 'crypt')
L.light([-34, -5, -60], '#ffc58a', 0.8, 11).light([-22.5, -4.6, -60], '#ffc58a', 1.1, 13).light([-8, -5, -60], '#ffc58a', 1, 12).light([-29.5, -16, -61], '#ff4a34', 0.8, 10).light([-15.5, -16, -60], '#ff4a34', 0.8, 10)
for (const x of [-34.5, -24.5, -20.5, -10]) L.fill([x - 0.6, -10, -65, x + 0.6, -2, -64.2], 'trim').fill([x - 0.6, -10, -55.8, x + 0.6, -2, -55], 'trim')
L.ring(-15.5, -4, -60).foe('cantor', [-8, -10, -60], -Math.PI / 2).foe('penitent', [-22.5, -10, -58], -Math.PI / 2).foe('penitent', [-22, -10, -62], -Math.PI / 2).hint([-36, -10, -65, -33, -4, -55], '{hook} hauls you to a monster or a cyan ring.')
L.door('s2', [-23.7, -10, -66.2, -21.3, -6.8, -65], { secret: true, mat: 'stone' }).dig([-23.7, -10, -66.2, -21.3, -6.8, -65], 'crypt').dig([-27, -10, -74, -18, -5, -66.2], 'crypt').deco('candles', { pos: [-24.5, -10, -63.6], n: 4, r: 0.3 }).deco('candles', { pos: [-20.5, -10, -63.6], n: 4, r: 0.3 }).light([-22.5, -7, -70], '#ffd79a', 1.1, 11)
L.secret('heart', [-27, -10, -74, -18, -5, -66.4], 'The sealed cell').item('relic:heart', [-22.5, -10, -71.5]).deco('statue', { pos: [-22.5, -10, -73], yaw: Math.PI, s: 0.75 }).item('ammo:50', [-25.6, -10, -72.6])
L.dig([-4, -10, -72, 18, -1.5, -50], 'bone').light([2, -5, -66], '#ffc58a', 1, 13).light([13, -5, -56], '#ffc58a', 1, 13).light([13, -4, -67], '#ffb088', 0.8, 12)
for (const [x, z] of [[2, -57], [11, -57], [2, -65], [11, -65]]) L.fill([x - 0.9, -10, z - 0.9, x + 0.9, -1.5, z + 0.9], 'bone')
L.foe('ratchet', [15, -10, -69], -2.4).foe('ratchet', [15.5, -10, -53], -1.8).foe('penitent', [6.5, -10, -61], -Math.PI / 2).foe('penitent', [6, -10, -69], -Math.PI / 2).foe('penitent', [0, -10, -53], -Math.PI / 2).item('hp:25', [16, -10, -61]).item('ammo:50', [-2, -10, -70]).deco('skulls', { pos: [16, -10, -71], n: 14, r: 1.6 }).deco('skulls', { pos: [-2.4, -10, -52], n: 12, r: 1.4 }).deco('cage', { pos: [6.5, -1.5, -61], len: 3.4 })
L.checkpoint([0, -10, -56, 12, -4, -50.2], [6, -10, -53.5], Math.PI)

// --- chapel under the nave: the key, and the way back up
L.gate([3, -10, -50, 9, -4.4, -44], 'z', 'crypt').door('c4', [3, -10, -47.6, 9, -4.4, -46.4])
L.room([-15, -13, -44, 19, -2, -14], 'crypt', { ribs: 8, lamps: [[-7, -22], [12, -36]], lamp: 1.1, drop: 3 })
L.fill([-15, -13, -44, 19, -10, -39], 'cobble').stairs([-1, -13, -39, 11, -10, -34], 'z', -1, 'stone').fill([-15, -13, -39, -9, -8, -30], 'stone').fill([13, -13, -26, 19, -9.4, -14], 'stone').ramp([13, -13, -34, 19, -9.4, -26], 'z', 1, 'stone')
for (const [x, z] of [[-6, -31], [-6, -19], [9, -31], [9, -19]]) L.fill([x - 0.9, -13, z - 0.9, x + 0.9, -2, z + 0.9], 'trim')
L.fill([-0.5, -13, -27, 4.5, -12.4, -22], 'trim').fill([0.8, -12.4, -25.7, 3.2, -11.5, -23.3], 'trim').item('key:cog', [2, -11.5, -24.5]).light([2, -8, -24.5], '#ff9a80', 1.1, 12).deco('candles', { pos: [-2, -13, -22], n: 9 }).deco('candles', { pos: [6, -13, -27], n: 9 }).light([-12, -5, -34], '#ffc58a', 0.8, 11).light([16, -6, -19], '#ffc58a', 0.8, 11).deco('rose', { pos: [19, -5.6, -38], n: 'w', r: 2.4, color: '#ff4a34' }).light([17, -5.6, -38], '#ff9a7a', 0.8, 10)
L.item('armor:25', [-13, -8, -32]).item('ammo:50', [17, -9.4, -16]).item('hp:25', [-13, -13, -16], [17, -10, -42]).keg([-12, -13, -24], [6, -13, -16], [16, -13, -37])
L.arena('chapel', [-3, -13, -30, 7, -8, -19], { locks: ['c4', 'c5'], waves: [
  [['penitent', -12, -13, -27], ['penitent', 15, -13, -35], ['penitent', -4, -13, -16], ['penitent', 11, -13, -16], ['ratchet', 16, -13, -36], ['ratchet', -12, -13, -16]],
  [['cantor', -12, -8, -36], ['cantor', 16, -9.4, -18], ['cantor', 5, -10, -42], ['ratchet', -12, -13, -18]],
  [['ratchet', 15, -13, -36.5], ['ratchet', -12, -13, -28], ['penitent', -4, -13, -16], ['penitent', 5, -13, -16], ['penitent', 1, -13, -31], ['cantor', 16, -9.4, -18], ['cantor', -10, -10, -42]]] })
L.gate([-3, -13, -14, 3, -7, -6], 'z', 'crypt').door('c5', [-3, -13, -10.6, 3, -7, -9.4], { after: 'chapel' }).dig([-4, -13, -6, 4, 0, 4], 'crypt').light([0, -6, -1], '#25d8ff', 0.6, 9).pad([0, -13, -3.6], [0, 0, 8], 3)
for (const [a, b] of [[[-4.6, 0, -6.6], [4.6, 0.5, -6]], [[-4.6, 0, 4], [4.6, 0.5, 4.6]], [[-4.6, 0, -6], [-4, 0.5, 4]], [[4, 0, -6], [4.6, 0.5, 4]]]) L.fill([...a, ...b], 'trim')

// --- the nave again, now that you carry the key
for (const [x, z] of [[-6, -13], [7, 9], [-7, 14]]) L.hazard('faller', { pos: [x, 11, z], floor: 0, top: 20, r: 6.5, dmg: 180 })
L.arena('nave', [-12, 0, 5, 12, 9, 21], { key: 'cog', locks: ['v2', 'cl', 'kd'], waves: [
  [['penitent', -7, 0, -14], ['penitent', 7, 0, -14], ['penitent', -16, 0, 6], ['penitent', 16, 0, 6], ['penitent', 0, 1.8, -26], ['cantor', -16, 7.2, -6], ['cantor', 16, 7.2, -6]],
  [['ratchet', -16, 0, -16], ['ratchet', 16, 0, -16], ['ratchet', 0, 0, -12], ['cantor', -16, 7.2, 12], ['cantor', 16, 7.2, 8], ['penitent', -8, 0, 18], ['penitent', 8, 0, 18]],
  [['cantor', 0, 1.8, -26], ['cantor', -16, 7.2, -14], ['cantor', 16, 7.2, -14], ['ratchet', -8, 0, -14], ['ratchet', 8, 0, 17], ['penitent', -16, 0, 14], ['penitent', 16, 0, 14], ['penitent', -7, 0, -9], ['penitent', 8, 0, -8]]] })

// --- tower: straight up
L.gate([19, 0, -11, 27, 6.2, -5], 'x', 'nave').door('kd', [22.4, 0, -11, 23.6, 6.2, -5], { key: 'cog' })
L.dig([27, 0, -19, 48, 34, 4], 'shaft')
L.fill([39, 8.2, -19, 48, 9, -9], 'plate').ramp([33, 9, -19, 39, 13, -15], 'x', -1, 'plate').fill([33, 8.2, -19, 39, 9, -15], 'plate').fill([27, 12.2, -19, 33, 13, -9], 'plate')
L.fill([39, 20.2, -7, 48, 21, 4], 'plate').stairs([32, 21, 0, 39, 26, 4], 'x', -1, 'plate').fill([32, 20.2, 0, 39, 21, 4], 'plate').fill([27, 25.2, -6, 32, 26, 4], 'plate')
L.pad([44, 0, -1], [44, 9, -12], 3).pad([30, 13, -11], [43, 21, -2], 3.5).ring(37, 17, -8)
L.sconce([48, 3.6, -8, 'w'], [48, 12.6, -14, 'w'], [27, 16.6, -14, 'e'], [48, 24.6, -2, 'w'], [27, 3.6, 0, 'e']).light([37, 28, -8], '#ffcfa0', 1.6, 22).light([37, 6, -7], '#ffc58a', 1, 16).light([37, 16, -7], '#ffc58a', 0.9, 16).deco('chain', { pos: [37, 34, -8], len: 15 }).deco('gear', { pos: [48, 16.5, -2], r: 3.4, axis: 'x', speed: 0.3 }).deco('gear', { pos: [27.2, 7, -15], r: 2.8, axis: 'x', speed: -0.36 })
L.foe('penitent', [40, 0, -15], 2).foe('penitent', [33, 0, 1], 1.6).foe('penitent', [44, 0, -6], 1.6).foe('ratchet', [45, 9, -16], 2.4).foe('cantor', [29, 13, -16], -0.8).foe('cantor', [45, 21, 1], 2.2).foe('penitent', [41, 21, -4], 2.2)
L.item('hp:25', [46, 9, -17], [46, 21, 2]).item('ammo:50', [29, 0, -17], [29, 13, -17]).item('armor:25', [29, 26, 2]).checkpoint([27.5, 26, -5, 33, 31, 4], [29.5, 26, -1], Math.PI / 2)

// --- roof: the last fight, under a burning sky
L.gate([22, 26, -4, 27, 32, 2], 'x', 'nave').door('rf', [24, 26, -4, 25.2, 32, 2])
L.sky([-24, 26, -38, 22, 56, 26], 28.4).dig([21, 28.4, -38, 22, 40, 26], 'open').dig([-24, 28.4, -38, 22, 39.5, -37], 'open').deco('skyline', { at: [0, 0, -6], from: 0.75, to: 4.0, n: 16, r0: 60, r1: 100, h: 46 })
L.fill([-5, 26, -18, 5, 28.6, 12], 'trim').stairs([-3, 26, 12, 3, 28.6, 18], 'z', -1, 'tile').fill([-11, 26, -38, 11, 31, -28], 'tile').fill([-24, 26, 14, -14, 29.5, 26], 'tile').ramp([-24, 26, 5, -19, 29.5, 14], 'z', 1, 'tile').fill([14, 26, 14, 22, 28, 26], 'tile')
for (const [x, z] of [[-13, -12], [13, -14], [-13, 4], [13, 6]]) L.fill([x - 1, 26, z - 1, x + 1, 35, z + 1], 'stone')
L.pad([-15, 26, -21], [-7, 31, -33], 3).pad([15, 26, -21], [7, 31, -33], 3).ring(0, 37, -8).ring(-12, 36, 18)
L.light([0, 42, -6], '#ffd4a8', 2.1, 48).light([-14, 34, 16], '#ffb888', 0.9, 20).light([12, 34, -26], '#ffb888', 1, 22).light([0, 36, -32], '#ffcfa8', 1, 14)
L.deco('statue', { pos: [-9, 31, -36], yaw: Math.PI, s: 1.3 }).deco('statue', { pos: [9, 31, -36], yaw: Math.PI, s: 1.3 }).deco('candles', { pos: [-5, 31, -36.6], n: 8 }).deco('candles', { pos: [5, 31, -36.6], n: 8 })
L.item('hp:25', [19, 26, 10], [-22, 26, -34]).item('ammo:50', [-19, 29.5, 22], [19, 26, -34]).item('armor:25', [18, 28, 22]).item('hp:50', [0, 28.6, -2]).keg([10, 26, -4], [-10, 26, -4], [-9, 26, 20], [9, 26, -24])
L.arena('roof', [-12, 26, -26, 14, 36, 14], { locks: ['rf', 'ex'], waves: [
  [['penitent', -18, 26, -10], ['penitent', -18, 26, 0], ['penitent', 0, 26, -24], ['penitent', 10, 26, 20], ['penitent', 0, 26, 22], ['cantor', -6, 31, -31], ['cantor', 6, 31, -31]],
  [['ratchet', -18, 26, -24], ['ratchet', 18, 26, -24], ['ratchet', -10, 26, 22], ['cantor', -19, 29.5, 20], ['cantor', 18, 28, 20], ['penitent', -8, 26, -22], ['penitent', 8, 26, -22]],
  [['cantor', 0, 31, -31], ['cantor', -19, 29.5, 20], ['cantor', 18, 28, 20], ['ratchet', 18, 26, -10], ['ratchet', -18, 26, -10], ['ratchet', 0, 26, 22], ['penitent', -8, 26, -22], ['penitent', 8, 26, -22], ['penitent', -18, 26, 2], ['penitent', 18, 26, 2]]] })
L.gate([-3, 31, -44, 3, 37, -38], 'z', 'nave').door('ex', [-3, 31, -40.6, 3, 37, -39.4], { after: 'roof' }).exit([-3, 31, -44, 3, 36, -40.8], { after: 'roof' }).light([0, 34.6, -42.6], '#ff5a3a', 1.6, 10)
L.goal('weapon:confessor', 'vest', 'garth', 'chapel', 'key:cog', 'nave', 'roof', 'exit')
L.views = [[0, 0, 72, 0, 0.25], [12, 3, 58, 0.7, 0.15], [0, 0, 41, 0, 0.05], [0, 0, 21, 0, 0.15], [-16, 7.2, 20, -0.4, -0.05], [8, 1.8, -31, 2.9, 0.15], [-28, 0, 12, 0.9, 0.12], [-58, 5.5, -23, -2.3, -0.1], [-47, 0, -31, 0, -0.35], [-38, -10, -67, 2.2, 0.05], [-34, -10, -60, -1.57, 0], [-2, -10, -52, -2.4, 0.02], [6, -10, -43, 3.14, -0.05], [-12, -8, -32, -2.4, -0.1], [2, -13, -16, 0, 0.05], [28, 0, 3, -0.8, 0.35], [46, 21, 2, 0.9, -0.2], [0, 28.6, 8, 0, 0], [18, 28, 24, 0.7, 0], [0, 31, -30, 3.14, -0.05]]
export default L.done()
