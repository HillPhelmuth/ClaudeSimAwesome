import { describe, expect, it } from 'vitest'
import { DESIGNS, PAINT, SIDES, clean, covers, design, layer, pack, spotOn, unpack, viewAt } from '../src/cars/livery.js'
import { CARS, KITS, RIMS } from '../src/cars/specs.js'
import { measure } from '../src/cars/bench.js'
import { spec } from './helpers.js'

describe('garage', () => {
  it('every body kit, engine and wheel changes how the car performs', () => {
    for (const id of Object.keys(CARS)) {
      const base = measure(spec(id)); expect(base.sprint).toBeGreaterThan(2.5); expect(base.sprint).toBeLessThan(6)
      for (const engine of CARS[id].engines.slice(1)) { const m = measure(spec(id, { engine })); expect(Math.abs(m.sprint - base.sprint) + Math.abs(m.top - base.top)).toBeGreaterThan(0.1) }
      const track = measure(spec(id, { kit: 'track' })), attack = measure(spec(id, { kit: 'attack' })); expect(track.down).toBeGreaterThan(base.down * 1.2); expect(attack.down).toBeGreaterThan(track.down); expect(attack.top).toBeLessThan(base.top); expect(Object.keys(KITS).length).toBe(3); expect(Object.keys(RIMS).length).toBe(5)
      expect(measure(spec(id, { rim: 'split' })).mass).toBeLessThan(base.mass)
    }
  })
})
describe('livery', () => {
  it('survives saving and opening', () => { for (const id of Object.keys(DESIGNS)) { const l = design(id, '#112233', '#ddeeff', 27, 'Name'), q = unpack(pack('Mine', 'coupe', PAINT.coupe, l), PAINT.coupe); expect(q.layers).toEqual(l); expect(q.paint).toEqual(PAINT.coupe) } })
  it('refuses other files and drops what it does not understand', () => {
    expect(() => unpack('{"a":1}', PAINT.coupe)).toThrow(); expect(() => unpack('nonsense', PAINT.coupe)).toThrow()
    const l = clean([{ k: 'shape', s: '__proto__' }, { k: 'shape', s: 'constructor' }, { k: 'evil' }, null, 4, { k: 'text', s: 'x'.repeat(500), x: 1e9, w: 'NaN', c: 'url(http://a)', on: 'moon' }]); expect(l.length).toBe(1); expect(l[0].s.length).toBe(24); expect(l[0].x).toBeLessThan(3); expect(l[0].c).toBe('#ffffff'); expect(l[0].on).toBe('sides'); expect(clean(Array(500).fill(layer({}))).length).toBeLessThanOrEqual(80); expect(clean('no')).toEqual([])
  })
  it('finds the layer under the pointer on every side of the car', () => {
    const spots = { left: [[1, 0, 0], [0.8, 0.6, 0.5]], right: [[-1, 0, 0], [-0.8, 0.6, 0.5]], top: [[0, 1, 0], [0.3, 1, 0.5]], front: [[0, 0, 1], [0.3, 0.5, 2.1]], rear: [[0, 0, -1], [0.3, 0.5, -2.1]] }
    for (const [view, [n, p]] of Object.entries(spots)) { expect(viewAt(n)).toBe(view); const at = spotOn(view, p), l = layer({ on: view, x: at[0], y: at[1], w: 0.4, h: 0.1, r: 30 }); expect(covers(l, view, at)).toBeTruthy(); expect(covers(l, view, [at[0] + 0.5, at[1]])).toBe(false); expect(Object.keys(SIDES)).toContain(view) }
    const l = layer({ on: 'sides', x: 0.5, y: 0.6, w: 0.4, h: 0.1 }); expect(covers(l, 'left', [0.5, 0.6])).toBeTruthy(); expect(covers(l, 'right', [0.5, 0.6])).toBeTruthy(); expect(covers(l, 'top', [0.5, 0.6])).toBe(false)
  })
})
