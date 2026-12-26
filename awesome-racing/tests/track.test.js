import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Track, SURFACE } from '../src/world/track.js'

const load = (id) => { const b = fs.readFileSync(`public/assets/${id}.bin`); return new Track(JSON.parse(fs.readFileSync(`public/assets/${id}.json`)), b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) }
describe('Laguna Seca', () => {
  const T = load('laguna')
  it('turns road coordinates into world points and back', () => {
    for (let s = 5; s < T.n; s += 37) for (const d of [-9, -3, 0, 4, 11]) {
      const p = T.point(s, d), q = T.locate(p[0], p[2], s + 20), a = Math.abs(q.s - s), hint = q.s
      expect(Math.min(a, T.n - a)).toBeLessThan(0.05); expect(Math.abs(q.d - d)).toBeLessThan(0.02)
      const r = T.locate(p[0], p[2]); expect(Math.abs(r.s - hint) % (T.n - 1)).toBeLessThan(0.05)
    }
  })
  it('matches the raw scan to 5 cm or better', () => { expect(T.fit.rms).toBeLessThan(0.05); expect(T.fit.points).toBeGreaterThan(1e5) })
  it('has the climb and the drop of the real Corkscrew', () => {
    const y = (s) => T.point(s, 0)[1], all = Array.from({ length: T.n }, (_, s) => y(s))
    expect(Math.max(...all) - Math.min(...all)).toBeGreaterThan(45) // published figure: 180 ft, 55 m
    expect(y(1870) - y(2005)).toBeGreaterThan(12)
  })
  it('meets the terrain at its edges without a step', () => {
    let worst = 0
    for (let s = 0; s < T.n; s++) for (const d of [-13.98, 13.98]) { const p = T.point(s, d); worst = Math.max(worst, Math.abs(p[1] - T.landHeight(p[0], p[2]))) }
    expect(worst).toBeLessThan(0.02)
  })
  it('reports asphalt on the line and a level-ish normal', () => {
    const o = {}
    for (let s = 0; s < T.n; s += 11) { const p = T.point(s, T.raceOffset(s) * 0.9); T.contact(p[0], p[2], s, o); expect(o.surface).toBe(SURFACE.asphalt); expect(o.ny).toBeGreaterThan(0.95); expect(Math.abs(o.y - p[1])).toBeLessThan(0.02) }
  })
})
