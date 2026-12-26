// The menu's pictures must be clean, and nobody may start a ride inside a tree.
import { describe, expect, it } from 'vitest'
import { loadWorld } from './helpers.js'
import { clearance, findShot, overSnow, scenes, sunlit } from '../src/world/shots.js'
import { SPOTS, lineFacts, spotAt } from '../src/world/spots.js'
import { sunAt } from '../src/world/sun.js'

const world = loadWorld(), list = scenes(world)
describe('menu pictures', () => {
  it.each(Object.keys(list))('%s: rider in the open, nothing between them and the lens as it drifts', (id) => {
    const s = findShot(world, list[id]); expect(s, 'a spot was found without lowering the bar').toBeTruthy(); const d = Math.hypot(s.cam[0] - s.p[0], s.cam[2] - s.p[2]); expect(clearance(world, s.p[0], s.p[2], s.p[0], s.p[2])).toBeGreaterThan(1.1)
    for (const swing of [-0.05, 0, 0.05]) { const x = s.p[0] - Math.sin(s.a + swing) * d, z = s.p[2] - Math.cos(s.a + swing) * d, y = Math.max(s.cam[1] - 0.05, world.terrain.height(x, z) + 0.5); expect(clearance(world, x, z, s.p[0], s.p[2])).toBeGreaterThan(0.05); expect(overSnow(world, [x, y, z], s.p)).toBeGreaterThan(0.05) }
  })
  it('the title picture has the sun on the rider and off to one side', () => { const s = findShot(world, list.home), sun = sunAt(17.15); expect(sunlit(world, s.p, sun)).toBe(true); const g = Math.abs(Math.atan2(Math.sin(Math.atan2(sun[0], sun[2]) - s.mid), Math.cos(Math.atan2(sun[0], sun[2]) - s.mid))); expect(g).toBeGreaterThan(0.5); expect(g).toBeLessThan(2.2) })
})
describe('places to drop in', () => {
  it.each(SPOTS.map((s) => s.id))('%s starts on open snow with room to stand', (id) => { const s = spotAt(world, id); expect(clearance(world, s.x, s.z, s.x, s.z)).toBeGreaterThan(0.6); expect(world.terrain.mats(s.x, s.z).rock).toBeLessThan(0.5); expect(clearance(world, s.x, s.z, s.x + Math.sin(s.yaw) * 9, s.z + Math.cos(s.yaw) * 9)).toBeGreaterThan(0) })
  it('says how big each line really is', () => { for (const s of SPOTS) if (s.line) { const f = lineFacts(world, s.line); expect(f.drop).toBeGreaterThan(120); expect(f.length).toBeGreaterThan(f.drop); expect(f.steep).toBeGreaterThan(8); expect(f.steep).toBeLessThan(65) } expect(lineFacts(world, 'corvane').steep).toBeGreaterThan(lineFacts(world, 'lantern').steep) })
})
