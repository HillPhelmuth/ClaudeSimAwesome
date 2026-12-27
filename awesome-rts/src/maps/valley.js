import { Builder, any, band, box, circle, not } from './builder.js'

// Survival. One home in the middle of a valley, four ways in, better pickings the further out you go.
export default function valley() {
  const b = new Builder({ id: 'valley', name: 'The Hollow', W: 144, seed: 71, sym: 'none', players: 4, climate: 'cold', desc: 'One settlement, four ways in, and twenty nights.' })
  b.pasture(not(circle(-50, -50, 1)), 45)
  b.raise(1, circle(72, 74, 25, 1.5, 4)).raise(1, circle(24, 30, 12, 2, 5)).raise(1, circle(120, 118, 12, 2, 6)).raise(2, circle(118, 26, 9, 1.5, 7)).raise(1, circle(118, 26, 15, 2, 8)).raise(2, circle(118, 26, 8, 1, 7)).raise(1, any(box(20, 104, 40, 122, 2, 9)))
  b.ramp([72, 38], [72, 52], 10, 0, 1).ramp([108, 76], [95, 75], 10, 0, 1).ramp([72, 108], [72, 96], 10, 0, 1).ramp([36, 72], [49, 73], 10, 0, 1).ramp([40, 38], [32, 34], 7, 0, 1).ramp([104, 106], [111, 111], 7, 0, 1).ramp([104, 40], [109, 35], 7, 0, 1).ramp([113, 31], [115, 29], 5, 1, 2).ramp([46, 102], [38, 107], 7, 0, 1)
  b.water(band([[-6, 58], [20, 56], [38, 48], [50, 34], [52, -6]], 9, 1.2, 3)).ford(circle(20, 56, 4)).ford(circle(51, 22, 4)).water(band([[150, 92], [124, 94], [108, 98], [98, 116], [96, 150]], 9, 1.2, 4)).ford(circle(124, 94, 4))
  b.bridge([37, 62], [31, 42], 5).bridge([92, 104], [112, 104], 5)
  b.pasture(circle(84, 88, 9, 2, 2)).pasture(circle(60, 60, 8, 2, 3)).pasture(circle(30, 88, 11, 2, 4)).pasture(circle(94, 28, 10, 2, 8)).pasture(circle(62, 124, 10, 2, 9))
  b.forest(circle(46, 114, 8, 3, 12)).forest(circle(98, 54, 7, 3, 13)).forest(circle(14, 74, 7, 3, 14)).forest(circle(72, 20, 8, 3, 15)).forest(circle(128, 62, 8, 3, 16)).forest(circle(74, 130, 7, 3, 17)).forest(circle(16, 14, 6, 2, 18)).forest(circle(132, 134, 6, 2, 19)).forest(circle(46, 92, 5, 2, 20))
  b.start(72, 74, { r: 17 }); for (const [x, z] of [[62, 82], [82, 82], [62, 66]]) b.starts.push({ x: x * 2, z: z * 2, side: 0, hd: 0 })
  b.node('iron', 57, 74, 4200).node('coal', 87, 66, 4200).node('iron', 74, 91, 3000).node('coal', 60, 88, 3000).node('iron', 22, 26, 5000).node('coal', 122, 122, 5000).node('iron', 121, 23, 6000).node('coal', 28, 114, 5000).node('iron', 86, 126, 4000).node('coal', 36, 16, 4000)
  b.vent(26, 38).vent(114, 116).vent(109, 33).vent(34, 110).town(12, 40).town(132, 104).town(92, 12).town(66, 136)
  b.slab(66, 50, -0.3, -1, 11, 11).slab(98, 82, 1, 0.3, 10, 11).slab(112, 40, -0.6, 1, 11, 10)
  return b.done()
}
