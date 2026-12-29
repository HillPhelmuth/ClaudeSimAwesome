// written by scripts/entries.mjs. Where the walk to each firing position starts, [x, z]
export const ENTRIES = {
  mill0: [-62.9, -465.2],
  mill1: [-924.9, -102.5],
  mill2: [-305.7, 737.4],
  mill3: [-45.5, 340.5],
  mill4: [-596.9, 404.6],
  mill5: [-490.0, -588.9],
  village0: [528.1, -1405.3],
  village1: [22.1, -1184.1],
  village2: [1123.2, -1603.5],
  village3: [900.8, -1200.5],
  village4: [74.1, -688.9],
  village5: [1100.0, -10.7],
  battery0: [1306.6, 595.8],
  battery1: [-490.2, 1135.2],
  battery2: [181.5, 1381.3],
  battery3: [855.8, 1235.5],
  battery4: [-176.9, 1507.7],
  battery5: [33.6, -648.8],
  forest0: [882.0, 1175.8],
  forest1: [1185.0, 1648.2],
  forest2: [667.1, 1621.6],
  forest3: [507.2, 1399.1],
  forest4: [1326.8, 1462.2],
  forest5: [1374.4, 1497.6],
  bridge0: [-1002.7, 1146.4],
  bridge1: [-1428.7, 1115.8],
  bridge2: [-1758.4, 593.4],
  bridge3: [-741.9, 998.6],
  bridge4: [-1196.1, 702.4],
}
// ways out of each site
export const EXITS = {
  mill: [[-286.7, -738.9], [-604.3, 896.1], [-1109.4, 315.0]],
  village: [[480.4, -1550.0], [-84.0, -941.5], [1197.2, -1245.7]],
  battery: [[429.5, 1536.5], [1286.3, 823.8], [-275.6, 1118.6], [-40.3, -1045.3]],
  forest: [[1138.8, 1805.1], [688.6, 1031.1], [427.8, 1515.4]],
  bridge: [[-1166.5, 873.6], [-1542.0, 679.9], [-499.4, 884.3]],
}
// the way out that suits each position best
export const OUT = { mill0: 0, mill2: 1, mill4: 2, mill5: 0, village0: 0, village1: 1, village2: 2, village3: 2, village4: 1, battery0: 1, battery1: 2, battery2: 0, battery3: 0, battery4: 0, battery5: 3, forest0: 1, forest1: 0, forest2: 2, forest3: 2, forest4: 0, forest5: 0, bridge0: 0, bridge1: 0, bridge2: 1, bridge3: 2, bridge4: 0 }
