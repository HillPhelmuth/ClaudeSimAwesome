import { Level } from './builder.js'

// The picture behind the title: a roof under a white moon, with the congregation waiting.
const L = new Level('stage', 'Stage', '')
L.theme = { ink: '#0e0b10', shade: '#38304a', accent: '#c8321e', fog: '#3a2630', fogD: [40, 150], lamp: '#ffe2b8', sky: ['#17121c', '#5a2a2c', '#e8894a'], ambient: '#4a4250', mats: { brick: '#9a8d88', cobble: '#7f757c', trim: '#c9bba8', stone: '#8d828a' } }
L.sky([-34, 0, -44, 34, 46, 22], 1.6).fill([-34, 0, -44, 34, 0.9, -26], 'stone').fill([6, 0, -16, 9, 9, -13], 'trim').fill([19, 0, -18, 22, 12, -15], 'trim').fill([6, 9, -16, 22, 10.4, -13], 'trim')
L.start([0, 0, 12], 0).exit([-34, 0, 20, -33, 1, 21])
L.light([6, 9, 9], '#ffe2b8', 1.7, 34).light([-6, 5, 4], '#ff9a5a', 0.9, 20).light([14, 12, -14], '#ffd0a0', 1.3, 30).light([4, 20, -30], '#ffc890', 1.2, 34)
L.deco('skyline', { at: [0, -14, 0], r0: 60, r1: 120, n: 26, h: 52 }).deco('candles', { pos: [1.4, 0, 6.4], n: 9 }).deco('candles', { pos: [8.4, 0, 5.4], n: 7 }).deco('skulls', { pos: [9.8, 0, 3], n: 14, r: 1.4 }).deco('chain', { pos: [14, 9, -14.5], len: 3 })
for (const [t, x, y, z, yaw] of [['penitent', 2.2, 0, 4.6, 3.3], ['penitent', 0.4, 0, 1.6, 3.5], ['penitent', 7.9, 0, 3, 2.9], ['ratchet', 4.5, 0, 5.4, 3.2], ['cantor', 5.6, 0, 0.6, 3.1], ['bellringer', 10.4, 0, -4, 2.8], ['deacon', 2.4, 0, -5, 3.3], ['censer', 13.4, 0, 0.6, 2.7], ['lector', 7.5, 9, -14.5, 3], ['seraph', 0, 7.2, -9, 3.3], ['mother', 10, 0.9, -34, 2.95]]) L.foe(t, [x, y, z], yaw)
export default L.done()
