import { describe, expect, it } from 'vitest'
import { lab, loadWorld, run } from './helpers.js'
import { BOARD, curvature } from '../src/sim/board.js'

const start = (kind, grade, o = {}) => { const w = lab(kind, grade), r = w.add({ x: 0, z: 0, yaw: 0, assist: 0.7, ...o }); return [w, r] }
// radius of the arc actually ridden, from three positions half a second apart
const arc = (w, r, input) => { const P = []; for (let i = 0; i < 3; i++) { P.push([...r.p]); run(w, r, 0.35, input) } const [a, b, c] = P, A = Math.hypot(b[0] - a[0], b[2] - a[2]), B = Math.hypot(c[0] - b[0], c[2] - b[2]), C = Math.hypot(c[0] - a[0], c[2] - a[2]), area = Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])) / 2; return (A * B * C) / Math.max(1e-6, 4 * area) }

describe('carving', () => {
  it('follows the sidecut: more edge angle, tighter arc', () => {
    for (const phi of [0.3, 0.6, 0.9]) expect(1 / curvature(phi, 4, 9.5)).toBeCloseTo(BOARD.sidecut * Math.cos(phi), 1)
    const R = [0.35, 0.6, 0.95].map((edge) => { const [w, r] = start('groomed', 0.12); r.spawn(0, 0, 0, 9); run(w, r, 0.7, { edge }); return arc(w, r, { edge }) })
    expect(R[0]).toBeGreaterThan(R[1]); expect(R[1]).toBeGreaterThan(R[2]); expect(R[2]).toBeGreaterThan(3); expect(R[2]).toBeLessThan(16)
  })
  it('holds a clean line on corduroy but washes out on ice', () => {
    const slip = {}; for (const kind of ['groomed', 'ice']) { const [w, r] = start(kind, 0.3); r.spawn(0, 0, 0, 14); run(w, r, 1.1, { edge: 0.95 }); slip[kind] = r.slipAmt } expect(slip.ice).toBeGreaterThan(slip.groomed * 1.6); expect(slip.groomed).toBeLessThan(1.6)
  })
  it('turns the way you press', () => { for (const s of [-1, 1]) { const [w, r] = start('groomed', 0.2); r.spawn(0, 0, 0, 9); run(w, r, 1, { edge: 0.7 * s }); expect(Math.sign(-r.p[0])).toBe(s) } })
})
// the village squares are level apart from bumps of a fraction of a degree
describe('level ground', () => {
  const SPOTS = [[165, 2823], [185, 2820], [160, 2759], [205, 2939]], town = loadWorld(), one = town.add({ x: 165, z: 2823, yaw: 0 }), at = (x, z, yaw, speed = 1.5, assist = 0.7) => { one.assist = assist; one.spawn(x, z, yaw, speed); Object.assign(one.input, { edge: 0, point: 0, brake: 0 }); return [town, one] }
  // degrees turned to the right, added up step by step
  const turn = (w, r, secs, input) => { let sum = 0, y = r.yaw; run(w, r, secs, () => { const d = Math.atan2(Math.sin(y - r.yaw), Math.cos(y - r.yaw)); sum += d; y = r.yaw; return input }); return (sum * 180) / Math.PI }
  it('goes straight ahead when you point it, whichever way you face', () => {
    for (const [i, [x, z]] of SPOTS.entries()) for (const speed of [0, 1.5]) { const yaw = i % 2 ? Math.PI / 2 : -Math.PI / 2, [w, r] = at(x, z, yaw, speed), a = [...r.p]; expect(Math.abs(turn(w, r, 6, { point: 1 }))).toBeLessThan(6); expect(Math.hypot(r.p[0] - a[0], r.p[2] - a[2])).toBeGreaterThan(14) }
  })
  it('turns while an edge key is down and straightens out when it is let go', () => {
    for (const [x, z] of SPOTS) for (const edge of [-1, 1]) for (const assist of [0, 0.7]) { const [w, r] = at(x, z, Math.PI / 2, 1.5, assist); expect(turn(w, r, 1.6, { point: 1, edge }) * edge).toBeGreaterThan(40); turn(w, r, 0.6, { point: 1, edge: 0 }); expect(Math.abs(turn(w, r, 3, { point: 1, edge: 0 }))).toBeLessThan(20) }
  })
  it('comes to rest on the brake and stays there, even with point held too', () => {
    for (const [x, z] of SPOTS) for (const point of [0, 1]) { const [w, r] = at(x, z, Math.PI / 2, 2.5); expect(Math.abs(turn(w, r, 3, { brake: 1, point }))).toBeLessThan(110); expect(Math.abs(turn(w, r, 3, { brake: 1, point }))).toBeLessThan(3); expect(r.speed).toBeLessThan(0.2) }
  })
  it('still swings the nose downhill as soon as there is a hill', () => { for (const grade of [0.08, 0.2]) { const w = lab('groomed', grade), r = w.add({ x: 0, z: 0, yaw: 0, assist: 0.7 }); for (const yaw of [1.3, -1.3, 2.6]) { r.spawn(0, 0, yaw); run(w, r, 4, { point: 1 }); expect(Math.abs(r.yaw)).toBeLessThan(0.15); expect(r.p[2]).toBeGreaterThan(4) } } })
})
describe('snow types', () => {
  const top = (kind) => { const [w, r] = start(kind, 0.35); run(w, r, 25, { point: 1 }); return r.speed }, stop = (kind) => { const [w, r] = start(kind, 0.1); r.spawn(0, 0, 0, 14); const z = r.p[2]; let t = 0; while (r.speed > 1 && t < 14) { run(w, r, 0.1, { brake: 1 }); t += 0.1 } return Math.abs(r.p[2] - z) }
  it('glide in a believable order and range', () => { const v = Object.fromEntries(['groomed', 'ice', 'powder', 'slush'].map((k) => [k, top(k)])); expect(v.ice).toBeGreaterThan(v.groomed); expect(v.groomed).toBeGreaterThan(v.slush); expect(v.groomed).toBeGreaterThan(v.powder); expect(v.groomed).toBeGreaterThan(19); expect(v.groomed).toBeLessThan(36); expect(v.powder).toBeGreaterThan(9) })
  it('stop in believable distances', () => { const d = Object.fromEntries(['groomed', 'ice', 'powder'].map((k) => [k, stop(k)])); expect(d.groomed).toBeGreaterThan(8); expect(d.groomed).toBeLessThan(45); expect(d.ice).toBeGreaterThan(d.groomed * 1.4); expect(d.powder).toBeLessThan(d.groomed) })
  it('sinks deep when slow and planes when fast', () => { const [w, r] = start('powder', 0.35); run(w, r, 1.5, { brake: 1 }); const slow = r.sink; r.spawn(0, 0, 0, 17); run(w, r, 2, { brake: 0, point: 1 }); expect(slow).toBeGreaterThan(0.5); expect(r.sink).toBeLessThan(slow * 0.6) })
})
