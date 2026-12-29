// The valley's layout, shared by the bake, the simulation and the renderer. x east, z south, metres from the middle of the map.
export const MAP = { N: 2048, cell: 2, half: 2048, edge: 1930, water: 0.9 }
export const RIVER = [[2500, -980], [1980, -800], [1500, -620], [900, -250], [350, 60], [-200, 180], [-700, 90], [-1050, 150], [-1320, 245], [-1600, 360], [-2050, 480], [-2600, 560]]
export const floorAt = (x) => 672 + (x + 2048) * 0.0165 // height of the water along the valley
export const SITES = {
  mill: { name: 'Sawmill', at: [-250, -10], size: [92, 58], turn: 0.18, lift: 7.5 },
  village: { name: 'Ruined village', at: [760, -760], size: [135, 95], turn: -0.12, lift: 74 },
  battery: { name: 'Mortar battery', at: [330, 370], size: [58, 40], turn: 0.25, lift: 26 },
  forest: { name: 'Old forest', at: [850, 1500], size: [30, 26], turn: 0, lift: 500 },
  bridge: { name: 'Gorge bridge', at: [-1320, 245], size: [0, 0], turn: 0, lift: 0 },
  range: { name: 'Range', at: [1690, -120], size: [26, 14], turn: 0, lift: 9 },
  quarry: { name: 'Quarry', at: [1250, -960], size: [60, 40], turn: 0, lift: 60 },
}
export const RANGE = { from: [1690, -120], to: [690, 180], half: 26 }
export const ROADS = [
  { id: 'main', w: 3.4, kind: 'road', pts: [[2100, -960], [1700, -830], [1330, -700], [1000, -470], [690, -250], [420, -90], [120, 20], [-120, 60], [-420, 20], [-700, -30], [-960, 10], [-1180, 90], [-1320, 176], [-1320, 314], [-1400, 430], [-1620, 640], [-1850, 800], [-2100, 880]] },
  { id: 'village', w: 2.4, kind: 'track', pts: [[690, -250], [560, -390], [660, -480], [560, -590], [640, -720], [760, -760]] },
  { id: 'battery', w: 2.2, kind: 'track', pts: [[-120, 60], [-90, 190], [20, 300], [170, 400], [330, 370]] },
  { id: 'trail', w: 1.0, kind: 'path', pts: [[20, 300], [40, 560], [-80, 780], [150, 1010], [460, 1240], [850, 1500], [930, 1740], [780, 1980]] },
  { id: 'pass', w: 1.0, kind: 'path', pts: [[-420, 20], [-560, -220], [-480, -520], [-640, -820], [-520, -1180], [-640, -1560], [-560, -1960]] },
]
// Where to look for lying-up places: how far from the target, how many, and points there that must be in sight [east, south, height].
export const HIDES = {
  mill: { from: 370, to: 690, best: 490, n: 6, marks: [[0, 0, 1.3], [-40, 10, 1.3], [40, -10, 1.3], [0, 34, 1.3]] },
  village: { from: 380, to: 860, best: 560, n: 6, marks: [[0, 0, 1.4], [-60, 0, 1.4], [60, 10, 1.4], [10, 45, 1.4]] },
  battery: { from: 840, to: 1290, best: 980, n: 6, marks: [[0, 0, 1.2], [-25, 5, 1.2], [25, -5, 1.2]] },
  forest: { from: 130, to: 460, best: 260, n: 6, marks: [[0, 0, 1.6]] },
  bridge: { from: 380, to: 980, best: 640, n: 5, marks: [[0, 0, 2], [0, -34, 2], [0, 34, 2]] },
  range: { from: 0, to: 0, best: 0, n: 0, marks: [] },
}
export const EXITS = {
  north: { name: 'Pass trail', at: [-560, -1880] }, east: { name: 'Road tunnel', at: [1890, -905] }, south: { name: 'South trail', at: [860, 1880] }, west: { name: 'River raft', at: [-1900, 470] }, dome: { name: 'Helicopter meadow', at: [240, 1380] }, ridge: { name: 'East saddle', at: [1880, 900] },
}
// nearest point of a line of points: [distance, how far along, side (+ is south or left of travel), segment]
export function along(P, x, z) { let best = 1e9, s = 0, side = 0, run = 0, seg = 0; for (let i = 0; i < P.length - 1; i++) { const [ax, az] = P[i], dx = P[i + 1][0] - ax, dz = P[i + 1][1] - az, l = Math.hypot(dx, dz), t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (l * l))), d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d < best) { best = d; s = run + l * t; side = Math.sign(dx * (z - az) - dz * (x - ax)); seg = i } run += l } return [best, s, side, seg] }
// rounds the corners of a line and spaces its points evenly
export function smoothLine(P, step = 6, rounds = 3) { let q = P.map((p) => [...p]); for (let r = 0; r < rounds; r++) { const o = [q[0]]; for (let i = 0; i < q.length - 1; i++) { const [a, b] = q[i], [c, d] = q[i + 1]; o.push([a * 0.75 + c * 0.25, b * 0.75 + d * 0.25], [a * 0.25 + c * 0.75, b * 0.25 + d * 0.75]) } o.push(q.at(-1)); q = o } const out = [q[0]]; let acc = 0; for (let i = 1; i < q.length; i++) { let [ax, az] = q[i - 1]; const [bx, bz] = q[i]; let l = Math.hypot(bx - ax, bz - az); while (acc + l >= step) { const t = (step - acc) / l; ax += (bx - ax) * t; az += (bz - az) * t; out.push([ax, az]); l = Math.hypot(bx - ax, bz - az); acc = 0 } acc += l } out.push(q.at(-1)); return out }
