// Where you can drop in, and what each line down is really like, measured from the mountain itself.
export const SPOTS = [
  { id: 'corvane', name: 'Corvane Summit', kind: 'heli', line: 'corvane', note: 'Steep bowl, natural booters' }, { id: 'westface', name: 'West Face', kind: 'heli', line: 'westface', note: 'Long, rocky, avalanche ground' }, { id: 'eastspine', name: 'East Spine', kind: 'heli', line: 'eastspine', note: 'Spines and pillows' },
  { id: 'top', name: 'Top station', kind: 'lift', route: 'backbone', line: 'backbone', note: 'Fresh corduroy down the Backbone' }, { id: 'longway', name: 'The Long Way', kind: 'lift', route: 'longway', line: 'longway', at: 5, quiet: true, note: 'Wide benches and banked bends' }, { id: 'hush', name: 'The Hush', kind: 'trees', route: 'hush', line: 'hush', note: 'Tight trees, deep snow' }, { id: 'mid', name: 'Mid station', kind: 'lift', route: 'lantern', line: 'lantern', note: 'Lantern Run and the park road' },
  { id: 'park', name: 'Terrain park', kind: 'park', note: 'Four jumps, seven rails, a pipe' }, { id: 'village', name: 'Village streets', kind: 'street', x: 150, z: 2752, note: 'Stairs, ledges and two winches' }, { id: 'base', name: 'Base station', kind: 'lift', x: 160, z: 2676, note: 'Lantern Chair and the lodge' },
]
const facing = (L, i, k = 3) => Math.atan2(L[i + k][0] - L[i][0], L[i + k][1] - L[i][1])
export function spotAt(world, id) {
  const s = SPOTS.find((q) => q.id === id) ?? SPOTS[0], H = world.head; if (id === 'park') return { ...s, x: H.park.x - 4, z: H.park.z - 26, yaw: 0 }
  if (s.kind === 'heli') { const L = H.routes[id].line; return { ...s, x: L[0][0], z: L[0][1], note: `${Math.round(L[0][2]).toLocaleString('en')} m. ${s.note}`, yaw: facing(L, 1) } } if (s.route) { const L = H.routes[s.route].line, i = s.at ?? 2; return { ...s, x: L[i][0], z: L[i][1], yaw: facing(L, i) } } return { ...s, yaw: 0 }
}
// drop, length and steepest pitch of a line, with its profile as points from 0 to 1 for drawing
export function lineFacts(world, route, N = 48) {
  const L = world.head.routes[route].line, T = world.terrain, d = [0]; for (let i = 1; i < L.length; i++) d.push(d[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1])); const len = d.at(-1), at = (s) => { let i = 1; while (i < L.length - 1 && d[i] < s) i++; const k = (s - d[i - 1]) / (d[i] - d[i - 1] || 1); return T.height(L[i - 1][0] + (L[i][0] - L[i - 1][0]) * k, L[i - 1][1] + (L[i][1] - L[i - 1][1]) * k) }
  const h = Array.from({ length: N + 1 }, (_, i) => at((i / N) * len)), top = Math.max(...h), low = Math.min(...h); let steep = 0; for (let s = 0; s + 45 < len; s += 15) steep = Math.max(steep, Math.atan((at(s) - at(s + 45)) / 45)); return { top: Math.round(h[0]), drop: Math.round(top - low), length: len, steep: Math.round((steep * 180) / Math.PI), profile: h.map((y, i) => [i / N, (y - low) / Math.max(1, top - low)]) }
}
