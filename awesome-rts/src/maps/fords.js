import { Builder, band, both, circle, not } from './builder.js'

// 1v1. A river between two homes, two bridges and a ford in the middle. When it freezes, all of it is a road.
export default function fords() {
  const b = new Builder({ id: 'fords', name: 'Twin Fords', W: 128, seed: 11, desc: 'A river between two homes. Two bridges, one ford, and in a deep freeze no river at all.' })
  const river = [[-4, 82], [22, 78], [44, 71], [64, 64], [84, 57], [106, 50], [132, 46]]
  b.pasture(not(circle(-50, -50, 1)), 45)
  b.raise(1, circle(23, 105, 18, 1.5, 4)).raise(1, circle(60, 100, 11, 2, 5)).raise(1, circle(98, 86, 9, 2, 8)).raise(2, circle(60, 101, 5, 0.6, 6))
  b.ramp([28, 83], [27, 91], 8, 0, 1).ramp([46, 101], [38, 102], 9, 0, 1).ramp([48, 92], [54, 95], 7, 0, 1).ramp([75, 104], [68, 103], 7, 0, 1).ramp([54, 104], [57, 102], 4, 1, 2).ramp([98, 73], [98, 80], 6, 0, 1)
  b.water(band(river, 11, 1.4, 3)).ford(circle(64, 64, 7))
  b.bridge([30, 67], [32, 83], 4.6).pasture(circle(82, 104, 13, 3, 2)).pasture(circle(44, 86, 8, 2, 3)).pasture(circle(110, 72, 10, 2, 4))
  b.forest(both(circle(94, 106, 11, 4, 12), not(circle(84, 102, 7)))).forest(circle(10, 74, 5, 2, 13)).forest(circle(76, 80, 7, 3, 14)).forest(circle(114, 94, 9, 3, 15)).forest(circle(52, 82, 4, 2, 16)).forest(circle(60, 117, 7, 2, 17)).forest(circle(46, 116, 5, 2, 18))
  b.start(23, 104, { side: 0 }).node('iron', 13, 96, 9000).node('coal', 32, 114, 5400).node('iron', 66, 111, 5000).node('coal', 58, 80, 3000).node('iron', 104, 107, 5000).node('coal', 114, 82, 2600)
  b.vent(64, 64, 1).vent(98, 87).vent(16, 63)
  b.town(119, 62).slab(60, 95, -0.2, -1, 12, 11)
  return b.done()
}
