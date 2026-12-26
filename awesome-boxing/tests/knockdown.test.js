// Drops a boxer with 20 different punches through the real physics and checks where he ends up.
import fs from 'node:fs'
import * as THREE from 'three'
import { expect, test } from 'vitest'
import { Rig } from '../src/anim/rig.js'
import { loadMotion } from '../src/anim/clips.js'
import { Ragdoll, ready } from '../src/physics/ragdoll.js'
import { Fight } from '../src/sim/fight.js'

test('20 knockdowns land in 20 different ways, on the canvas, without exploding', async () => {
  await ready; globalThis.fetch = async () => ({ json: async () => JSON.parse(fs.readFileSync('public/assets/motion.json', 'utf8')) })
  const motion = await loadMotion(), meta = JSON.parse(fs.readFileSync('public/assets/drazen.json', 'utf8')), zones = [[0, 0], [0.05, -0.06], [-0.05, -0.06], [0.08, 0], [-0.08, 0]], poses = []
  for (let i = 0; i < 20; i++) {
    const bones = Object.fromEntries(Object.keys(meta.joints).map((n) => [n, new THREE.Bone()])), rig = new Rig({ meta, bones }, motion, 0), f = new Fight({ seed: i }), [b, o] = f.f; b.x = [0, 2.3, -1, 0.5][i % 4]; o.x = b.x + 0.9; let prev
    for (let k = 0; k < 20; k++) { prev = { P: rig.P.map((p) => p.clone()), W: rig.W.map((q) => q.clone()) }; rig.update(1 / 60, b, o) }
    const hd = rig.P[rig.ix.head], z = zones[i % 5], body = i % 7 === 6, kind = i % 4 === 3 ? 'upper' : 'x', dir = new THREE.Vector3(-1, kind === 'upper' ? 1.4 : -0.1, Math.sin(i * 0.7) * 0.9).normalize()
    const e = { force: 2600 + ((i * 137) % 2200), dir: dir.toArray(), point: body ? [b.x + 0.15, 1.15, 0.05] : [hd.x + 0.09, hd.y + 0.05 + z[1], hd.z + z[0]], target: body ? 'body' : 'head', kind }
    const r = new Ragdoll(rig, prev, 1 / 60, e, body ? 'body' : i % 3 ? 'hurt' : 'out', ((i * 7919) % 100) / 100); let peak = 0
    for (let k = 0; k < 300; k++) { rig.update(1 / 60, b, o); r.apply(rig, 1 / 60); for (const x of Object.values(r.b)) { const v = x.linvel(); peak = Math.max(peak, Math.hypot(v.x, v.y, v.z)) } }
    expect(peak, `knockdown ${i} speed`).toBeLessThan(12); expect(r.pos.y, `knockdown ${i} pelvis height`).toBeLessThan(0.45)
    for (const [n, x] of Object.entries(r.b)) expect(x.translation().y, `knockdown ${i} ${n} below canvas`).toBeGreaterThan(-0.02)
    poses.push(['head', 'pelvis', 'uarmL', 'farmR', 'thighL', 'shinR'].map((n) => { const q = r.b[n].rotation(); return new THREE.Quaternion(q.x, q.y, q.z, q.w) }))
  }
  let min = 9; for (let i = 0; i < 20; i++) for (let j = 0; j < i; j++) min = Math.min(min, poses[i].reduce((s, q, k) => s + q.angleTo(poses[j][k]), 0) / 6)
  expect(THREE.MathUtils.radToDeg(min)).toBeGreaterThan(8)
}, 60000)
