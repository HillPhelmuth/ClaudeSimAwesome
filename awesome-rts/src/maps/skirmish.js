import { Builder, band, both, box, circle, not } from './builder.js'

// 1v1. One mountain in the middle. Whoever stands on it sees and shoots further; three ramps lead up, slopes hang loaded above two of them.
export function kettle() {
  const b = new Builder({ id: 'kettle', name: 'Kettle Pass', W: 128, seed: 23, climate: 'cold', desc: 'A steaming plateau in the middle that everybody wants, and snow slopes hanging over the ways up.' })
  b.pasture(not(circle(-50, -50, 1)), 40)
  b.raise(1, circle(64, 64, 24, 2.5, 4)).raise(2, circle(64, 64, 9, 1, 6)).raise(1, circle(18, 64, 10, 2, 9)).raise(1, circle(64, 112, 9, 1.5, 7))
  b.ramp([38, 78], [47, 72], 10, 0, 1).ramp([64, 94], [64, 84], 8, 0, 1).ramp([60, 77], [62, 70], 6, 1, 2).ramp([32, 70], [24, 67], 7, 0, 1).ramp([51, 112], [58, 112], 6, 0, 1)
  b.water(circle(94, 100, 9, 2.5, 3)).water(band([[94, 100], [110, 112], [132, 118]], 7, 1, 5))
  b.pasture(circle(34, 118, 9, 2, 2)).pasture(circle(78, 104, 9, 2, 3)).pasture(circle(26, 48, 9, 2, 4)).pasture(circle(112, 92, 10, 2, 8))
  b.forest(circle(44, 94, 7, 3, 12)).forest(circle(10, 78, 6, 2, 13)).forest(circle(76, 94, 5, 2, 14)).forest(both(circle(108, 78, 9, 3, 15), not(circle(114, 88, 5)))).forest(circle(48, 58, 4, 1.5, 16)).forest(circle(44, 116, 4, 2, 17)).forest(circle(100, 118, 5, 2, 18))
  b.start(22, 100, { side: 0 }).node('iron', 12, 108, 9000).node('coal', 31, 109, 5400).node('iron', 14, 62, 5000).node('coal', 64, 115, 3000).node('iron', 86, 113, 5000).node('coal', 112, 100, 2600)
  b.vent(64, 64, 1).vent(29, 82).vent(88, 88)
  b.town(118, 66).slab(56, 86, -0.35, 1, 10, 11).slab(43, 60, -1, 0.1, 10, 11)
  return b.done()
}
// 1v1. A gorge from top to bottom with one long bridge. Break it and the war goes round, or waits for the ice.
export function bridge() {
  const b = new Builder({ id: 'bridge', name: 'The Long Bridge', W: 144, seed: 37, desc: 'A wide river and one long bridge. Blow it up, and the war goes the long way round until the river freezes.' })
  b.pasture(not(circle(-50, -50, 1)), 40)
  b.raise(1, box(40, 58, 54, 86, 1.5, 4)).raise(1, circle(26, 26, 10, 2, 5)).raise(1, circle(46, 118, 9, 2, 6))
  b.ramp([32, 72], [41, 72], 12, 0, 1).ramp([61, 72], [53, 72], 9, 0, 1).ramp([46, 94], [46, 85], 7, 0, 1).ramp([26, 42], [26, 34], 7, 0, 1).ramp([34, 112], [39, 115], 6, 0, 1)
  b.water(band([[72, -6], [70, 30], [74, 54], [72, 72], [70, 90], [74, 114], [72, 150]], 17, 1.6, 3)).ford(circle(71, 14, 7)).ford(circle(73, 130, 7))
  b.bridge([61, 72], [83, 72], 5.4, 1).pasture(circle(22, 100, 11, 2, 2)).pasture(circle(50, 34, 9, 2, 3)).pasture(circle(50, 134, 8, 2, 8))
  b.forest(circle(36, 46, 7, 3, 12)).forest(circle(56, 100, 5, 2, 13)).forest(circle(14, 118, 8, 3, 14)).forest(circle(10, 42, 6, 2, 15)).forest(circle(56, 14, 5, 2, 16)).forest(circle(56, 50, 4, 1.5, 17)).forest(circle(30, 134, 6, 2, 18))
  b.start(20, 72, { side: 0 }).node('iron', 11, 63, 9000).node('coal', 13, 84, 5400).node('iron', 48, 62, 5000).node('coal', 24, 24, 3000).node('iron', 46, 121, 5000).node('coal', 52, 88, 2600)
  b.vent(72, 72.5, 1).vent(50, 22).vent(26, 114)
  b.town(12, 16).slab(40, 52, 0.1, -1, 12, 11)
  const m = b.done(); m.vents[0].x = m.bridges[0].x; return m
}
// 2v2. Four homes in the corners, partners side by side, a frozen lake in the middle.
export function hearths() {
  const b = new Builder({ id: 'hearths', name: 'Four Hearths', W: 160, seed: 53, players: 4, desc: 'Two against two around a lake. Partners share a flank, and the ice decides how big the middle is.' })
  b.pasture(not(circle(-50, -50, 1)), 40)
  b.raise(1, circle(80, 122, 11, 2, 4)).raise(1, circle(22, 80, 10, 2, 5)).raise(1, box(44, 92, 58, 104, 1.5, 6))
  b.ramp([80, 104], [80, 112], 8, 0, 1).ramp([97, 126], [89, 124], 6, 0, 1).ramp([38, 80], [30, 80], 7, 0, 1).ramp([66, 100], [57, 99], 7, 0, 1).ramp([36, 97], [45, 98], 7, 0, 1)
  b.water(circle(80, 80, 15, 3, 3)).water(band([[94, 72], [118, 66], [138, 74], [166, 70]], 7, 1, 7)).ford(circle(118, 66, 5)).ford(circle(148, 72, 4))
  b.pasture(circle(56, 136, 9, 2, 2)).pasture(circle(104, 134, 9, 2, 3)).pasture(circle(20, 104, 8, 2, 8)).pasture(circle(142, 100, 8, 2, 9)).pasture(circle(80, 100, 6, 1, 10))
  b.forest(circle(62, 118, 5, 2, 12)).forest(circle(98, 114, 6, 2, 13)).forest(circle(36, 108, 5, 2, 14)).forest(circle(124, 106, 6, 2, 15)).forest(circle(12, 92, 5, 2, 16)).forest(circle(80, 142, 6, 2, 17)).forest(circle(148, 88, 5, 2, 18)).forest(circle(46, 80, 5, 2, 19))
  // two starts per side: 0 and 1 are mirror images, so are 2 and 3
  b.start(28, 132, { side: 0 }).node('iron', 16, 124, 9000).node('coal', 36, 145, 5200).start(132, 132, { side: 0 }).node('iron', 144, 124, 9000).node('coal', 124, 145, 5200)
  b.node('iron', 80, 126, 9000).node('coal', 51, 98, 3000).node('coal', 108, 98, 3000).node('iron', 20, 74, 5000)
  b.vent(80, 106).vent(23, 84).vent(112, 86).town(80, 150).slab(74, 110, -0.4, -1, 9, 10)
  return b.done()
}
