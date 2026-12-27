import { Level } from './builder.js'

// The proving yard: one arena with a bit of everything. Used by the tests and for trying things out.
const L = new Level('yard', 'Proving Yard', 'A room to try everything.')
L.theme = { paper: '#e9e0d2', ink: '#0e0b14', shade: '#3c3350', accent: '#c8321e', fog: '#2a2236', lamp: '#ffdca0', glass: '#ff5a3c', sky: ['#120e1c', '#4a2c3a', '#d8643a'] }
L.room([-24, 0, -24, 24, 14, 24], 'nave', { ribs: 8, pil: 8, lamps: [[-12, -12], [12, -12], [-12, 12], [12, 12]] })
L.fill([-24, 0, -24, -14, 4, -8], 'tile').stairs([-14, 0, -20, -6, 4, -14], 'x', -1, 'tile')
L.fill([14, 0, 4, 24, 6, 24], 'tile').ramp([14, 0, -8, 20, 6, 4], 'z', 1, 'tile')
L.fill([-3, 0, -3, 3, 1.2, 3], 'trim').fill([-18, 0, 14, -12, 2, 20], 'trim')
L.gate([-4, 0, 24, 4, 7, 27], 'z', 'nave').room([-8, 0, 27, 8, 8, 44], 'crypt', { lamps: [[0, 36]] }).door('d1', [-4, 0, 25, 4, 7, 26], { key: 'cog' })
L.dig([-24, -3, -24, -20, 0, 0], 'crypt').lava([-24, -3, -4, -20, -0.8, 0])
L.start([0, 0, 16], 0).ring(0, 11, -10).pad([10, 0, 16], [18, 6, 14])
L.window([-10, 4, -24], 's').window([10, 4, -24], 's')
L.keg([8, 0, -10], [-8, 0, 8]).item('hp:25', [6, 0, 20]).item('ammo:30', [-6, 0, 20]).item('key:cog', [-20, 4, -20])
L.exit([-8, 0, 40, 8, 4, 44])
export default L.done()
