import { Builder, band, circle, not } from './builder.js'

// Three small plots to build a raid base on. Attackers come from the south edge.
const plot = (id, name, desc, seed, f) => () => { const b = new Builder({ id, name, W: 72, H: 84, seed, sym: 'none', climate: 'cold', desc }); b.pasture(not(circle(-50, -50, 1)), 40); f(b); b.starts.push({ x: 72, z: 60, side: 1, hd: 0 }, { x: 72, z: 146, side: 0, hd: 3.14 }); return b.done() }
export const plotHill = plot('plotHill', 'Hilltop', 'High ground with two ways up.', 81, (b) => {
  b.raise(1, circle(36, 28, 19, 1.5, 4)).raise(2, circle(36, 20, 7, 0.8, 5)).ramp([24, 56], [27, 44], 7, 0, 1).ramp([60, 40], [52, 35], 6, 0, 1).ramp([36, 32], [36, 26], 5, 1, 2)
  b.forest(circle(12, 52, 7, 2, 12)).forest(circle(58, 56, 6, 2, 13)).forest(circle(10, 14, 4, 1, 14)).clearing(36, 28, 16).slab(44, 44, 0.2, 1, 9, 10)
})
export const plotBend = plot('plotBend', 'River Bend', 'Water on three sides, as long as it stays water.', 82, (b) => {
  b.water(band([[-6, 20], [12, 24], [14, 42], [30, 52], [48, 50], [60, 40], [62, 22], [78, 16]], 7, 0.8, 3)).ford(circle(62, 30, 3.5)).bridge([35, 44], [35, 60], 5)
  b.forest(circle(60, 60, 7, 2, 12)).forest(circle(10, 62, 7, 2, 13)).forest(circle(38, 6, 5, 1, 14)).clearing(36, 28, 15)
})
export const plotMarsh = plot('plotMarsh', 'Birch Hollow', 'Flat, wooded, and full of places to hide things.', 83, (b) => {
  b.water(circle(14, 40, 5, 1, 3)).water(circle(58, 46, 5, 1, 4)).raise(1, circle(14, 16, 6, 1, 5)).ramp([24, 18], [18, 17], 5, 0, 1).raise(1, circle(60, 18, 6, 1, 6)).ramp([50, 20], [56, 19], 5, 0, 1)
  b.forest(circle(36, 50, 8, 3, 12)).forest(circle(16, 56, 7, 2, 13)).forest(circle(58, 60, 7, 2, 14)).forest(circle(24, 32, 4, 1, 15)).forest(circle(50, 32, 4, 1, 16)).clearing(36, 28, 9)
})
