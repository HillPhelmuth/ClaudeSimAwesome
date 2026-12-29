// Rifles, cartridges and scopes. Makers and model names are invented; calibres, weights and speeds are typical of real match loads.
// bc: G7 lb/in^2. sd: shot-to-shot muzzle speed spread, m/s. heat: m/s gained per degree C. moa: group size (extreme spread, 5 shots) of the load itself.
// pierce: millimetres of armour steel at the muzzle. quiet: true when below the speed of sound.
const load = (o) => ({ kind: 'match', sd: 2.4, heat: 0.35, pierce: 6, frag: 0.5, quiet: false, ...o })
export const RIFLES = {
  kestrel: {
    id: 'kestrel', name: 'Halvard K6', cal: '6.5 Creedmoor', blurb: 'Light bolt-action. Flat, soft, easy to spot your own hits with.', mass: 6.4, barrel: 0.66, twist: 0.2032, action: 'bolt', mag: 10, cycle: 1.15, reload: 3.4, recoil: 0.72, suppressor: true, rise: 0.9, sight: 0.056, zero: 100,
    loads: { match: load({ id: 'match', name: '140 gr match', mass: 0.009072, d: 0.00671, len: 0.0353, bc: 0.315, v0: 826, moa: 0.45, sd: 2.1, round: 0.0225 }), ap: load({ id: 'ap', name: '122 gr tungsten core', kind: 'ap', mass: 0.0079, d: 0.00671, len: 0.0338, bc: 0.262, v0: 868, moa: 0.95, sd: 4, pierce: 15, frag: 0.1, round: 0.0215 }) },
  },
  warden: {
    id: 'warden', name: 'Tarn Warden 338', cal: '.338 Lapua Magnum', blurb: 'Heavy bolt-action for distance, wind and steel. Loud, and it kicks.', mass: 9.8, barrel: 0.69, twist: 0.2388, action: 'bolt', mag: 5, cycle: 1.5, reload: 4.2, recoil: 1.45, suppressor: true, rise: 1.5, sight: 0.062, zero: 100,
    loads: { match: load({ id: 'match', name: '300 gr match', mass: 0.01944, d: 0.00859, len: 0.0438, bc: 0.377, v0: 825, moa: 0.5, sd: 2.3, pierce: 9, round: 0.0475 }), ap: load({ id: 'ap', name: '253 gr tungsten core', kind: 'ap', mass: 0.0164, d: 0.00859, len: 0.0402, bc: 0.316, v0: 895, moa: 0.9, sd: 4.2, pierce: 25, frag: 0.1, round: 0.045 }) },
  },
  drover: {
    id: 'drover', name: 'Drover SR-7', cal: '7.62 x 51', blurb: 'Semi-automatic. Quick second shot, wider groups, more wind drift.', mass: 6.1, barrel: 0.51, twist: 0.2794, action: 'semi', mag: 20, cycle: 0.32, reload: 2.8, recoil: 0.9, suppressor: true, rise: 1.15, sight: 0.066, zero: 100,
    loads: { match: load({ id: 'match', name: '175 gr match', mass: 0.01134, d: 0.00782, len: 0.0315, bc: 0.243, v0: 780, moa: 0.85, sd: 3.6, round: 0.0252 }), ap: load({ id: 'ap', name: '127 gr tungsten core', kind: 'ap', mass: 0.0082, d: 0.00782, len: 0.0305, bc: 0.19, v0: 905, moa: 1.5, sd: 5, pierce: 17, frag: 0.1, round: 0.0235 }), sub: load({ id: 'sub', name: '190 gr subsonic', kind: 'sub', mass: 0.01231, d: 0.00782, len: 0.0338, bc: 0.27, v0: 315, moa: 1.3, sd: 3, heat: 0.12, pierce: 1.6, frag: 0.15, quiet: true, round: 0.0225 }) },
  },
  hush: {
    id: 'hush', name: 'Mire Hush 300', cal: '.300 Blackout', blurb: 'Short, integrally suppressed bolt-action. Nearly silent with subsonic loads, inside 250 m.', mass: 4.3, barrel: 0.41, twist: 0.2032, action: 'bolt', mag: 10, cycle: 0.95, reload: 2.9, recoil: 0.34, suppressor: 'built in', rise: 0.45, sight: 0.056, zero: 50,
    loads: { sub: load({ id: 'sub', name: '220 gr subsonic', kind: 'sub', mass: 0.014256, d: 0.00782, len: 0.0377, bc: 0.31, v0: 310, moa: 0.9, sd: 1.9, heat: 0.1, pierce: 1.8, frag: 0.15, quiet: true, round: 0.0195 }), match: load({ id: 'match', name: '125 gr supersonic', mass: 0.0081, d: 0.00782, len: 0.0285, bc: 0.18, v0: 668, moa: 0.9, sd: 3.5, pierce: 4, round: 0.0135 }) },
  },
}
for (const r of Object.values(RIFLES)) for (const l of Object.values(r.loads)) { l.twist = r.twist; l.rifle = r.id }

export const MIL = 0.001, MOA = Math.PI / 180 / 60
// First focal plane scopes: the reticle grows with the picture, so its marks are true at every power.
export const SCOPES = {
  mil: { id: 'mil', name: 'Orrery 5-25 x 56 MIL', unit: 'mil', click: 0.1 * MIL, perTurn: 100, max: 290, wmax: 60, min: 5, maxPower: 25, objective: 0.056, relief: 0.09, mass: 1.05, fov1: 0.38 }, // fov1: field of view times power, radians, so 25x shows 0.87 degrees
  moa: { id: 'moa', name: 'Orrery 5-25 x 56 MOA', unit: 'moa', click: 0.25 * MOA, perTurn: 100, max: 400, wmax: 120, min: 5, maxPower: 25, objective: 0.056, relief: 0.09, mass: 1.05, fov1: 0.38 },
  light: { id: 'light', name: 'Orrery 3-15 x 44 MIL', unit: 'mil', click: 0.1 * MIL, perTurn: 100, max: 290, wmax: 60, min: 3, maxPower: 15, objective: 0.044, relief: 0.095, mass: 0.72, fov1: 0.4 },
}
