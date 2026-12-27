import { Level } from './builder.js'

// 5. She stands asleep behind glass in the middle of everything. Three wings around her, a heart in each, a lock for each heart.
const L = new Level('engine', 'The Mother Engine', 'Three hearts in three rooms, so that nobody could ever stop her.')
L.par = 520
L.theme = { ink: '#0d0b0b', shade: '#3a3034', accent: '#b03a30', fog: '#2a2426', fogD: [55, 190], lamp: '#ffeed8', sconce: '#ffd8a8', glass: '#c8b89a', glassLight: '#ffeed8', trim: '#a89c94', trim2: '#7d716b', metal: '#6b605c', sky: ['#141012', '#3a2a2c', '#c8a080'], ambient: '#484143', mats: { brick: '#8c8079', stone: '#847973', cobble: '#716862', tile: '#93877f', plate: '#776d68', riveted: '#7e736e', grate: '#716762', trim: '#c4b7ab', vault: '#584f4d', bone: '#d3c7b2' } }
const W = '#ffeed8', A = '#ffd0a0', GL = (b) => L.fill(b, 'none', { glass: true, noWalk: true })

// --- the last door
L.room([-6, 8, 78, 6, 16, 95], 'engine', { ribs: 6, lamps: [[0, 86]], lamp: 1.1 }).start([0, 8, 92], 0).item('hp:25', [-4, 8, 93]).item('ammo:50', [4, 8, 93]).item('armor:25', [4, 8, 80])
L.gate([-3, 8, 74, 3, 13.5, 78], 'z', 'engine').door('v0', [-3, 8, 75.4, 3, 13.5, 76.6])
L.room([-19, 8, 48, 19, 22, 74], 'nave', { ribs: 9, pil: 9, lamps: [[-11, 61], [11, 61], [0, 52]], lamp: 1.05 })
L.fill([-2.6, 8, 59.4, 2.6, 8.8, 64.6], 'trim').item('weapon:organ', [0, 8.8, 62]).light([0, 13, 62], W, 1.2, 14).fill([-19, 8, 48, -13, 11.4, 56], 'plate').fill([13, 8, 48, 19, 11.4, 56], 'plate').ramp([-19, 8, 56, -14, 11.4, 64], 'z', -1, 'plate').ramp([14, 8, 56, 19, 11.4, 64], 'z', -1, 'plate')
L.item('ammo:50', [-16, 11.4, 50], [16, 11.4, 50]).item('hp:25', [-16, 8, 72], [16, 8, 72]).keg([-8, 8, 52], [8, 8, 52]).deco('statue', { pos: [-7, 8, 72], yaw: -2.6, s: 1.2 }).deco('statue', { pos: [7, 8, 72], yaw: 2.6, s: 1.2 })
L.arena('vest', [-4, 8, 58, 4, 13, 66], { locks: ['v0', 'v1'], waves: [
  [['penitent', -10, 8, 58], ['penitent', -7, 8, 55], ['penitent', -4, 8, 53], ['penitent', 0, 8, 52], ['penitent', 4, 8, 53], ['penitent', 7, 8, 55], ['penitent', 10, 8, 58], ['penitent', -11, 8, 64], ['penitent', 11, 8, 64], ['penitent', -8, 8, 69], ['penitent', 8, 8, 69], ['cantor', -16, 11.4, 53], ['cantor', 16, 11.4, 53]],
  [['bellringer', 0, 8, 52], ['deacon', -16, 11.4, 52], ['ratchet', -11, 8, 70], ['ratchet', 11, 8, 70], ['penitent', -10, 8, 58], ['penitent', 10, 8, 58], ['penitent', -4, 8, 71], ['penitent', 4, 8, 71], ['censer', 16, 11.4, 52]]] })
L.gate([-4, 8, 43, 4, 14, 48], 'z', 'engine').door('v1', [-4, 8, 44.9, 4, 14, 46.1])

// --- the ring: a walk around her, with a window on each side
L.dig([-43, 8, 34, 43, 17, 43], 'engine').dig([-43, 8, -43, 43, 17, -34], 'engine').dig([-43, 8, -34, -34, 17, 34], 'engine').dig([34, 8, -34, 43, 17, 34], 'engine')
for (const b of [[-43, 8, 34, 43, 17, 43], [-43, 8, -43, 43, 17, -34], [-43, 8, -34, -34, 17, 34], [34, 8, -34, 43, 17, 34]]) L.deco('ribs', { box: b, step: 9 })
for (const [x, z] of [[-38.5, 38.5], [-16, 38.5], [16, 38.5], [38.5, 38.5], [38.5, 14], [38.5, -14], [38.5, -38.5], [15, -38.5], [-15, -38.5], [-38.5, -38.5], [-38.5, -14], [-38.5, 14]]) L.lamp([x, 17, z], { len: 3.4, k: 1.05, r: 19 })
L.dig([-6, 9, -34, 6, 15.5, -24], 'engine').dig([-34, 9, -6, -24, 15.5, 6], 'engine').dig([24, 9, -6, 34, 15.5, 6], 'engine').dig([14, 9, 24, 22, 15.5, 34], 'engine')
GL([-6, 9, -24.4, 6, 15.5, -24]); GL([-24.4, 9, -6, -24, 15.5, 6]); GL([24, 9, -6, 24.4, 15.5, 6]); GL([14, 9, 24, 22, 15.5, 24.4])
L.item('hp:25', [-28, 9, 0], [0, 9, -28]).item('armor:25', [28, 9, 0]).item('ammo:50', [18, 9, 27]).item('ammo:30', [-40, 8, 40], [40, 8, -40]).keg([-41, 8, 20], [41, 8, 26], [-24, 8, -41], [26, 8, -36])
for (const [x, z] of [[0, -29], [-29, 0], [29, 0], [18, 29]]) L.light([x, 13, z], W, 0.95, 12)
// Each heart you take wakes something on the way to the next.
L.trigger([-77, 0, -56, -71, 6, -30], { key: 'cog', say: 'One heart less. The pipes are shaking.', foes: [['ratchet', -62, 0, -59], ['ratchet', -56, 0, -58], ['martyr', -66, 0, -60], ['penitent', -58, 0, -60], ['penitent', -48, 0, -58], ['cantor', -40, 0, -59]] })
L.trigger([28, 0, -82, 60, 6, -76], { key: 'moon', say: 'Two. Somewhere above, a bell answers.', foes: [['bellringer', 71, 0, -70], ['penitent', 64, 0, -79], ['penitent', 60, 0, -78], ['martyr', 66, 0, -80], ['ratchet', 71, 0, -62]] })
L.trigger([34, 8, -14, 43, 17, 34], { key: 'eye', say: 'Three. She is awake now, and she has called everyone.', foes: [['deacon', 30, 8, 40], ['penitent', 38, 8, 30], ['penitent', 36, 8, 34], ['penitent', 41, 8, 36], ['ratchet', 28, 8, 37], ['cantor', 24, 8, 39], ['penitent', 14, 8, 38], ['penitent', 10, 8, 40], ['penitent', 6, 8, 37], ['bellringer', 0, 8, 38.5], ['deacon', -6, 8, 38], ['censer', -12, 8, 40], ['penitent', -10, 8, 36], ['penitent', -16, 8, 38], ['ratchet', -28, 8, 39], ['lector', -38, 8, 38]] })
L.hint([13, 8, 30, 23, 15, 37], 'She sleeps. Her three hearts open the way down to her.')
L.foe('penitent', [-20, 8, 38], -Math.PI / 2).foe('penitent', [-26, 8, 40], -Math.PI / 2).foe('cantor', [-32, 8, 37], -Math.PI / 2).foe('penitent', [22, 8, 38], Math.PI / 2).foe('ratchet', [28, 8, 40], Math.PI / 2).foe('deacon', [34, 8, 38], Math.PI / 2).foe('martyr', [-38, 8, 24], Math.PI).foe('ratchet', [-38, 8, 0], Math.PI).foe('penitent', [-36, 8, -20], Math.PI).foe('penitent', [-41, 8, -24], Math.PI).foe('bellringer', [-22, 8, -38.5], -Math.PI / 2).foe('cantor', [20, 8, -38], -Math.PI / 2).foe('penitent', [14, 8, -37], -Math.PI / 2).foe('censer', [38, 8, -24], 0).foe('martyr', [38, 8, 4], 0).foe('penitent', [36, 8, 12], 0).foe('penitent', [41, 8, 8], 0)
L.crack('k1', [43, 8, 28, 45, 11.6, 32]).dig([43, 8, 28, 45, 11.6, 32], 'crypt').dig([45, 8, 25, 55, 13, 36], 'crypt').light([50, 11.6, 30.5], A, 1.1, 11).secret('litany', [45.4, 8, 25, 55, 13, 36], 'The winder\'s closet').item('relic:litany', [52, 8, 30.5]).item('ammo:50', [53, 8, 27]).deco('candles', { pos: [53, 8, 34.4], n: 8 })

// --- west: the furnace heart
L.gate([-47, 8, 5, -43, 14, 11], 'x', 'foundry').door('w0', [-45.6, 8, 5, -44.4, 14, 11])
L.room([-88, 0, -22, -47, 18, 22], 'foundry', { ribs: 10, pil: 11, lamps: [[-58, -14], [-58, 15], [-82, -2]], lamp: 1.05, drop: 6 }).light([-84, 9, 17], A, 1, 15).light([-84, 9, -17], A, 1, 15).light([-50, 12, 8], A, 0.8, 12)
L.fill([-54, 0, -2, -47, 8, 15], 'plate').ramp([-53, 0, -17, -47, 8, -2], 'z', 1, 'plate').fill([-88, 0, -22, -78, 5, -13], 'plate').ramp([-78, 0, -22, -67, 5, -17], 'x', -1, 'plate').fill([-88, 0, 13, -78, 5, 22], 'plate').ramp([-88, 0, 3, -83, 5, 13], 'z', 1, 'plate')
L.dig([-78, -6, -9, -60, 0, 11], 'foundry').lava([-78, -6, -9, -60, -1.6, 11]).fill([-72.5, -6, -2.5, -65.5, 0.8, 4.5], 'trim').fill([-65.5, -0.8, -0.8, -60, 0, 2.8], 'grate').fill([-78, -0.8, -0.8, -72.5, 0, 2.8], 'grate')
L.hazard('crusher', { box: [-64.6, 6, -1.2, -61, 13, 3.2], drop: 5.9 }).hazard('crusher', { box: [-77, 6, -1.2, -73.4, 13, 3.2], drop: 5.9, phase: 1.5 }).deco('furnace', { pos: [-69, 0, 22], n: 'n', w: 7, h: 6 }).light([-69, 4, 18.5], '#ff9048', 1.3, 15).deco('furnace', { pos: [-62, 0, -22], n: 's', w: 5, h: 5 }).light([-62, 4, -19], '#ff9048', 1.1, 13)
L.item('hp:25', [-85, 5, -20], [-50, 0, 20]).item('ammo:50', [-85, 5, 20]).item('armor:25', [-57, 0, 19]).keg([-57, 0, -7], [-80, 0, -9], [-81, 0, 9]).ring(-69, 13, 1).pad([-74, 0, 17], [-81, 5, 17.5], 3)
L.arena('wh', [-86, 0, -20, -55, 5, 20], { locks: ['w0', 'wx'], gives: [['key:cog', -69, 0.8, 1]], waves: [
  [['censer', -83, 5, -18], ['penitent', -58, 0, 16], ['penitent', -63, 0, 15], ['penitent', -58, 0, -14], ['penitent', -65, 0, -14], ['penitent', -80, 0, 0], ['ratchet', -80, 0, 10], ['martyr', -72, 0, 16], ['cantor', -82, 5, 17]],
  [['bellringer', -58, 0, 15], ['deacon', -83, 5, -18], ['censer', -82, 5, 17], ['ratchet', -58, 0, -15], ['ratchet', -72, 0, -14], ['martyr', -80, 0, 5], ['martyr', -80, 0, -5], ['seraph', -69, 11, -4], ['penitent', -69, 0.8, 3], ['penitent', -64, 0, 17]]] })
L.door('s1', [-90, 0, -1.5, -88, 3.4, 1.5], { secret: true, mat: 'riveted' }).dig([-90, 0, -1.5, -88, 3.4, 1.5], 'crypt').dig([-99, 0, -6, -90, 5, 6], 'crypt').light([-94.5, 3.6, 0], A, 1.1, 11).secret('plate', [-99, 0, -6, -90.2, 5, 6], 'The founder\'s cot').item('relic:plate', [-96.5, 0, 0]).item('hp:25', [-96, 0, 4.4]).deco('candles', { pos: [-87.4, 0, 2.4], n: 3, r: 0.3 }).deco('candles', { pos: [-87.4, 0, -2.4], n: 3, r: 0.3 })
// The long way round, west to north
L.gate([-77, 0, -26, -71, 5.6, -22], 'z', 'crypt').door('wx', [-77, 0, -24.6, -71, 5.6, -23.4]).dig([-77, 0, -62, -71, 6.5, -26], 'crypt').dig([-71, 0, -62, -24, 6.5, -56], 'crypt').light([-74, 4.6, -36], W, 0.9, 13).light([-74, 4.6, -56], W, 0.9, 13).light([-56, 4.6, -59], W, 0.9, 13).light([-36, 4.6, -59], W, 0.9, 13)
L.foe('ratchet', [-74, 0, -48], 0).foe('penitent', [-60, 0, -59], Math.PI / 2).foe('penitent', [-50, 0, -58], Math.PI / 2).foe('deacon', [-36, 0, -59], Math.PI / 2).item('hp:10', [-74, 0, -40], [-44, 0, -60.5]).item('ammo:30', [-76, 0, -61])
L.crack('k2', [-58, 0, -64, -54, 3.6, -62]).dig([-58, 0, -64, -54, 3.6, -62], 'bone').dig([-62, 0, -73, -50, 5, -64], 'bone').light([-56, 3.6, -68.5], A, 1.1, 11).secret('stores', [-62, 0, -73, -50, 5, -64.4], 'The wet nurse\'s cell').item('hp:50', [-56, 0, -71]).item('armor:50', [-60, 0, -70]).item('ammo:50', [-52, 0, -70])

// --- north: the glass heart
L.gate([-4, 8, -47, 4, 14, -43], 'z', 'nave').door('n0', [-4, 8, -45.6, 4, 14, -44.4])
L.room([-22, 0, -94, 22, 20, -47], 'nave', { ribs: 11, pil: 11, lamps: [[-10, -60], [10, -60], [-10, -84], [10, -84]], lamp: 0.95, drop: 7 })
L.fill([-22, 0, -53, 22, 8, -47], 'tile').ramp([16, 0, -68, 22, 8, -53], 'z', 1, 'tile').fill([-22, 0, -94, -13, 5, -84], 'tile').ramp([-22, 0, -84, -17, 5, -75], 'z', -1, 'tile').fill([13, 0, -94, 22, 5, -84], 'tile')
for (const [x, z] of [[-10, -64], [10, -64], [-10, -84], [10, -84]]) L.fill([x - 1.2, 0, z - 1.2, x + 1.2, 20, z + 1.2], 'trim')
L.hazard('spinner', { id: 'nsp', pos: [0, 0, -74], half: 8.5, h: 3, thick: 1.4, every: 5.5 })
for (const [z, p] of [[-60, 0], [-70, 1.5], [-80, 3]]) L.window([-22, 9, z], 'e', 4, 8, '#e8d8b8', 0.8).window([22, 9, z], 'w', 4, 8, '#e8d8b8', 0.8).hazard('beam', { from: [p === 1.5 ? 21 : -21, 13, z], to: [p === 1.5 ? -14 : 14, 0.2, z], period: 4.5, duty: 0.45, phase: p })
L.fill([-2, 0, -92, 2, 0.8, -88], 'trim').light([0, 8, -90], W, 1, 16).light([-17, 9, -89], A, 0.9, 13).light([17, 9, -89], A, 0.9, 13).light([19, 5, -58], A, 0.8, 12)
L.item('hp:25', [-19, 5, -91], [-19, 0, -56]).item('ammo:50', [19, 5, -91]).item('armor:25', [-6, 8, -50]).keg([-18, 0, -62], [13, 0, -72], [-6, 0, -90]).pad([17, 0, -78], [17, 5, -87], 3)
L.arena('nh', [-20, 0, -92, 14, 5, -55], { locks: ['n0', 'nw', 'nx'], gives: [['key:moon', 0, 0.8, -90]], waves: [
  [['deacon', 0, 0, -86], ['penitent', -6, 0, -84], ['penitent', 6, 0, -84], ['penitent', -14, 0, -76], ['penitent', 13, 0, -76], ['penitent', 0, 0, -80], ['lector', -18, 5, -90], ['cantor', 17, 5, -88], ['ratchet', -16, 0, -58]],
  [['bellringer', 0, 0, -82], ['deacon', 18, 5, -90], ['lector', -18, 5, -90], ['seraph', -6, 11, -80], ['seraph', 6, 11, -80], ['ratchet', 14, 0, -82], ['ratchet', -14, 0, -58], ['martyr', -4, 0, -58], ['penitent', 6, 0, -57], ['penitent', -14, 0, -72]],
  [['bellringer', -6, 0, -84], ['censer', 18, 5, -90], ['deacon', -18, 5, -90], ['ratchet', 13, 0, -76], ['penitent', -6, 0, -58], ['penitent', 6, 0, -58], ['penitent', -16, 0, -70]]] })
L.dig([-4, 12, -102, 4, 17.5, -94], 'nave').light([0, 15.5, -98], A, 1.1, 10).ring(0, 16, -84).secret('high', [-4, 12, -102, 4, 17.5, -94.4], 'Over the glass').item('hp:50', [0, 12, -99.5]).item('armor:50', [2.4, 12, -99]).item('ammo:50', [-2.4, 12, -99]).fill([-4, 11.2, -94, 4, 12, -91.6], 'trim').pad([0, 0, -66], [0, 12, -97], 5)
L.gate([-24, 0, -62, -22, 5.6, -56], 'x', 'crypt').door('nw', [-23.8, 0, -62, -22.6, 5.6, -56])
// ...and north to east
L.gate([22, 0, -82, 26, 5.6, -76], 'x', 'crypt').door('nx', [23.4, 0, -82, 24.6, 5.6, -76]).dig([26, 0, -82, 74, 6.5, -76], 'crypt').dig([68, 0, -76, 74, 6.5, -26], 'crypt').light([34, 4.6, -79], W, 0.9, 13).light([52, 4.6, -79], W, 0.9, 13).light([71, 4.6, -74], W, 0.9, 13).light([71, 4.6, -54], W, 0.9, 13).light([71, 4.6, -36], W, 0.9, 13)
L.foe('penitent', [46, 0, -79], Math.PI / 2).foe('penitent', [54, 0, -78], Math.PI / 2).foe('censer', [70, 0, -79], Math.PI / 2).foe('ratchet', [71, 0, -60], Math.PI).foe('ratchet', [71, 0, -44], Math.PI).item('hp:10', [40, 0, -77], [71, 0, -66]).item('ammo:30', [73, 0, -81])

// --- east: the bell heart, up in the air
L.gate([43, 8, -11, 47, 14, -5], 'x', 'shaft').door('e0', [44.4, 8, -11, 45.6, 14, -5])
L.room([47, 0, -22, 90, 32, 22], 'shaft', { pil: 11, lamps: [[60, -10], [76, 4]], lamp: 0.65, drop: 13 }).light([60, 4, -14], A, 1, 16).light([76, 4, 2], A, 0.9, 14)
L.fill([47, 0, -15, 54, 8, 0], 'plate').ramp([47, 0, 0, 53, 8, 15], 'z', -1, 'plate').ramp([66, 0, -22, 79, 6, -17], 'x', 1, 'plate').fill([79, 0, -22, 90, 6, -8], 'plate').fill([84, 0, -8, 90, 6, 8], 'plate').ramp([84, 6, -8, 90, 12, 8], 'z', 1, 'plate').fill([79, 0, 8, 90, 12, 22], 'plate').fill([64, 11.2, 13, 79, 12, 19], 'grate').fill([56, 0, 11, 64, 12, 21], 'plate')
L.fill([47, 28, 15, 90, 29.2, 17], 'trim').hazard('bell', { pivot: [71.5, 28, 16], len: 14, amp: 0.95, period: 3.8, axis: 'z', r: 2.3 }).fill([47, 28, -3, 90, 29.2, -1], 'trim').hazard('bell', { pivot: [68, 28, -2], len: 25.4, amp: 0.6, period: 4.8, axis: 'x', r: 2.6 })
L.mover('elift', [[66, 0, 5, 72, 0.5, 11]], { path: [[0, 0, 0], [0, 11.5, 0]], speed: 6, wait: 1.6, mat: 'grate' }).light([56, 14, 16], W, 1, 16).light([84, 12, -15], W, 1, 16).light([84, 18, 14], W, 1, 16).light([68, 5, 0], A, 1, 18).light([50, 13, -8], A, 0.9, 13).light([68, 22, 0], W, 1.1, 26)
L.item('hp:25', [87, 6, -20], [50, 0, 19]).item('ammo:50', [87, 12, 20]).item('armor:25', [76, 0, 12]).keg([58, 0, -14], [74, 0, -4], [76, 0, 18]).ring(68, 18, -8).pad([80, 0, 0], [81.5, 6, -10.5], 3).window([90, 14, -14], 'w', 4, 9, '#e8d8b8', 0.9).window([68, 12, -22], 's', 4, 9, '#e8d8b8', 0.9)
L.arena('eh', [55, 0, -21, 78, 5, 10], { locks: ['e0', 'en'], gives: [['key:eye', 60, 12, 16]], waves: [
  [['seraph', 62, 12, 0], ['seraph', 76, 14, 0], ['penitent', 60, 0, -8], ['penitent', 64, 0, -14], ['penitent', 74, 0, 2], ['penitent', 58, 0, 6], ['cantor', 84, 6, -14], ['lector', 60, 12, 18], ['ratchet', 74, 0, -12]],
  [['bellringer', 76, 0, -10], ['bellringer', 60, 0, 6], ['deacon', 84, 12, 14], ['lector', 86, 12, 18], ['seraph', 68, 16, -8], ['ratchet', 58, 0, -18], ['ratchet', 76, 0, 10], ['censer', 84, 6, -14], ['penitent', 62, 0, -4], ['penitent', 72, 0, -14], ['martyr', 58, 0, -8]],
  [['deacon', 74, 0, 4], ['seraph', 62, 13, -6], ['seraph', 74, 13, -6], ['ratchet', 60, 0, -16], ['ratchet', 76, 0, -8], ['penitent', 58, 0, 6], ['penitent', 74, 0, -14], ['cantor', 84, 6, -14]]] })
L.gate([68, 0, -26, 74, 5.6, -22], 'z', 'crypt').door('en', [68, 0, -24.6, 74, 5.6, -23.4])

// --- the way down: three locks
L.gate([-24, 8, 32, -18, 14, 34], 'z', 'engine').door('k_cog', [-24, 8, 32.4, -18, 14, 33.6], { key: 'cog' })
L.dig([-25, 0, 27, 12, 14, 32], 'engine').fill([-25, 0, 27, -13, 8, 32], 'plate').stairs([-13, 0, 27, 2.4, 8, 32], 'x', -1, 'plate').fill([3.4, 5.6, 27, 6.6, 14, 32], 'riveted').door('k_moon', [-15.2, 8, 27, -14, 14, 32], { key: 'moon' }).door('k_eye', [4.4, 0, 27, 5.6, 5.6, 32], { key: 'eye' })
L.light([-20, 12, 29.5], W, 0.9, 11).light([-6, 9, 29.5], W, 0.9, 12).light([9, 4.6, 29.5], A, 1, 9).item('hp:50', [11, 0, 31]).item('armor:50', [11, 0, 28]).item('ammo:50', [7.4, 0, 31]).checkpoint([6.8, 0, 27, 12, 5, 32], [9, 0, 30], 0)
L.gate([7, 0, 24, 11, 5.6, 27], 'z', 'engine').door('core', [7, 0, 25, 11, 5.6, 26])

// --- her room
L.room([-24, 0, -24, 24, 34, 24], 'engine', { pil: 12 })
L.fill([-24, 6.2, -24, -19, 7, 24], 'grate').fill([19, 6.2, -24, 24, 7, 24], 'grate').fill([-19, 6.2, -24, 19, 7, -19], 'grate').fill([-19, 6.2, 19, 19, 7, 24], 'grate').ramp([-19, 0, -7, -14.5, 7, 7], 'z', -1, 'grate').ramp([14.5, 0, -7, 19, 7, 7], 'z', 1, 'grate').fill([-2.6, 0, -2.6, 2.6, 8, 2.6], 'none', { glass: true, noRay: true, noWalk: true })
for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) L.light([x * 14, 12, z * 14], W, 1.15, 24).light([x * 21, 3.4, z * 21], A, 0.8, 11).ring(x * 13, 15, z * 13).deco('chain', { pos: [x * 7, 34, z * 7], len: 17 })
L.light([0, 24, 0], '#ffd8b0', 1.5, 30).deco('gear', { pos: [0, 25, -23.6], r: 7, speed: 0.14 }).deco('gear', { pos: [10.4, 21, -23.6], r: 4.4, speed: -0.22 }).deco('gear', { pos: [-23.6, 25, 0], r: 7, axis: 'x', speed: 0.14 }).deco('gear', { pos: [23.6, 25, 0], r: 7, axis: 'x', speed: -0.14 })
L.pad([-13, 0, -13], [-21, 7, -15], 3).pad([13, 0, 13], [21, 7, 15], 3).pad([13, 0, -13], [15, 7, -21], 3).pad([-13, 0, 13], [-15, 7, 21], 3)
L.item('hp:25', [-22, 7, 22], [22, 7, -22]).item('ammo:50', [22, 7, 22], [-22, 7, -22], [-21.5, 0, 0], [21.5, 0, 0]).item('armor:50', [0, 7, -22]).item('ammo:30', [-22, 0, -22], [22, 0, -22], [-22, 0, 22])
L.arena('mother', [-18, 0, -18, 18, 12, 18], { locks: ['core', 'ex'], sleeper: ['mother', 0, 0, 0], waves: [[['mother', 0, 0, 0]]] })
L.dig([-4, 0, -33, 4, 5.8, -24], 'nave').door('ex', [-4, 0, -26.6, 4, 5.8, -25.4], { after: 'mother' }).exit([-4, 0, -33, 4, 5.5, -27.6], { after: 'mother' }).light([0, 4, -31], '#fff4e0', 1.8, 10)
L.goal('weapon:organ', 'vest', 'wh', 'key:cog', 'nh', 'key:moon', 'eh', 'key:eye', 'at:9,0,29.5', 'mother', 'exit')
L.views = [[0, 8, 94, 0, 0], [0, 8, 73, 0, 0], [18, 9, 33, 0, -0.1], [-33, 9, 0, -1.57, -0.05], [-40, 8, 41, -1.4, 0], [-50, 8, 13, 1.1, -0.2], [-86, 5, 20, -0.8, -0.1], [-74, 0, -28, 0, 0], [0, 8, -49, 0, -0.15], [19, 5, -92, 2.7, 0], [50, 8, -8, -1.57, 0], [58, 12, 19, -0.9, -0.1], [-20, 8, 29.5, -1.57, -0.15], [9, 0, 23, 0.3, 0.25], [-22, 7, 22, -0.8, 0.05], [0, 7, -22, 3.14, 0.1]]
export default L.done()
