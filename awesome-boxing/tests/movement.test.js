import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, test } from 'vitest'
import * as THREE from 'three'
import { loadMotion } from '../src/anim/clips.js'
import { Rig, boxing, standing } from '../src/anim/rig.js'
import { Fight, TICK } from '../src/sim/fight.js'
import { Cpu, LEVELS } from '../src/sim/ai.js'

const asset = (p) => JSON.parse(readFileSync(`public${p}`, 'utf8'))
let motion, meta
beforeAll(async () => { const was = globalThis.fetch; globalThis.fetch = async (p) => ({ json: async () => asset(p) }); motion = await loadMotion(); globalThis.fetch = was; meta = asset('/assets/drazen.json') })
const person = (seed, pose) => { const bones = Object.fromEntries(Object.keys(meta.joints).map((n) => [n, new THREE.Object3D()])), r = new Rig({ meta, bones, meshes: {} }, motion, 0, seed); r.pose = pose; return r }
const body = (o = {}) => ({ x: 0, z: 0, vx: 0, vz: 0, yaw: 0, fatigue: 0, stamina: 1, stun: 0, daze: 0, slip: 0, duck: 0, guard: 0, clinch: 0, wind: 1, ...o })
// runs a rig and records where joints go, in metres
const film = (rig, f, seconds, joints, each) => { const out = joints.map(() => []); for (let i = 0; i < seconds * 60; i++) { each?.(f, i); rig.update(1 / 60, f, null); if (i > 90) joints.forEach((n, k) => out[k].push(rig.P[rig.ix[n]].clone())) } return out }
const travel = (l) => l.slice(1).reduce((s, p, i) => s + p.distanceTo(l[i]), 0) / (l.length / 60)

describe('people who are not fighting', () => {
  test('arms hang with the elbows by the ribs', () => { const [sh, el, wr, hip] = film(person(3, standing()), body(), 6, ['upperarm01.L', 'lowerarm01.L', 'wrist.L', 'upperleg01.L']).map((l) => l.at(-1)); expect(Math.abs(el.x) - Math.abs(sh.x)).toBeLessThan(0.1); expect(el.y).toBeLessThan(sh.y - 0.2); expect(wr.y).toBeLessThan(hip.y + 0.08) })
  test('they stand still: no arm pumping or rocking', () => { const [w, h] = film(person(4, standing()), body(), 20, ['wrist.R', 'head']); expect(travel(w)).toBeLessThan(0.05); expect(travel(h)).toBeLessThan(0.05) })
  test('no two of them move in time', () => {
    const v = [2, 3, 4, 5].map((s) => film(person(s, standing()), body(), 30, ['head'])[0]).map((l) => l.slice(6).map((p, i) => p.x - l[i].x))
    for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) { let ab = 0, aa = 0, bb = 0; v[a].forEach((x, i) => { ab += x * v[b][i]; aa += x * x; bb += v[b][i] ** 2 }); expect(Math.abs(ab / Math.sqrt(aa * bb))).toBeLessThan(0.6) }
  })
  test('arms swing opposite the legs when walking', () => { const f = body({ vz: 1.15 }), l = film(person(3, standing()), f, 6, ['wrist.L', 'foot.L', 'root'], (b) => { b.z += b.vz / 60 }), rel = (k) => l[k].map((p, i) => p.z - l[2][i].z), [w, t] = [rel(0), rel(1)], m = (a) => a.reduce((s, x) => s + x, 0) / a.length, mw = m(w), mt = m(t); expect(w.reduce((s, x, i) => s + (x - mw) * (t[i] - mt), 0)).toBeLessThan(0); expect(Math.max(...w) - Math.min(...w)).toBeGreaterThan(0.12) })
})

describe('boxing stance', () => {
  const stance = (id) => { const F = new Fight({ seed: 2 }); F.startRound(); const f = F.f[id], r = person(id, boxing()); for (let i = 0; i < 200; i++) { F.step(); r.update(TICK * 2, f, F.f[1 - id]) } return { r, f, at: (n) => new THREE.Vector3(...f.local(r.P[r.ix[n]].toArray())) } }
  test.each([0, 1])('boxer %i: rear hand at the jaw, elbows in, feet apart, knees bent', (id) => {
    const { r, f, at } = stance(id), head = at('head'), g = f.gloveLocal('R'); expect(Math.abs(g[1] - head.y)).toBeLessThan(0.16)
    for (const s of ['L', 'R']) expect(Math.abs(at(`lowerarm01.${s}`).x)).toBeLessThan(0.34)
    expect(r.feet.L.p.distanceTo(r.feet.R.p)).toBeGreaterThan(0.45); const knee = new THREE.Vector3().copy(at('upperleg01.L')).sub(at('lowerleg01.L')).angleTo(at('lowerleg01.L').sub(at('foot.L'))); expect(knee).toBeGreaterThan(0.3)
  })
  test('the two boxers do not share a guard', () => expect(stance(0).f.gloveLocal('L')[1] - stance(1).f.gloveLocal('L')[1]).toBeGreaterThan(0.06))
  test('the stance is quiet when nothing is happening', () => { const F = new Fight({ seed: 2 }); F.startRound(); const [w] = film(person(0, boxing()), F.f[0], 10, ['head']); expect(travel(w)).toBeLessThan(0.08) })
  // the opponent as the player sees him while nothing is being thrown
  const watch = (stamina) => { const F = new Fight({ seed: 4, roundTime: 999 }), cpu = new Cpu(LEVELS.contender, 3), r = person(1, boxing()), [a, b] = F.f, out = []; F.startRound(); for (let i = 0; i < 1800; i++) { for (let k = 0; k < 2; k++) F.step([{}, { ...cpu.think(F, 1, TICK), punch: null, mx: 0, mz: 0 }]); cpu.combo.length = 0; a.x = -0.6; b.x = 0.6; a.z = b.z = 0; b.act = null; b.stamina = stamina; r.update(1 / 60, b, a); if (i > 120) out.push(new THREE.Vector3(...b.local(r.P[r.ix['upperarm01.L']].toArray()))) } return out }
  test('a waiting opponent pauses, and does not repeat a cycle', () => {
    const l = watch(1), y = l.map((p) => p.y), m = y.reduce((a, b) => a + b) / y.length, v = y.reduce((s, x) => s + (x - m) ** 2, 0); let still = 0, peak = 0, dip = false
    for (let i = 30; i < l.length; i++) if (l[i].distanceTo(l[i - 30]) < 0.012) still++; expect(still / l.length).toBeGreaterThan(0.4)
    for (let L = 20; L < 360; L++) { let s = 0; for (let i = 0; i + L < y.length; i++) s += (y[i] - m) * (y[i + L] - m); s /= v; if (s < 0.2) dip = true; if (dip) peak = Math.max(peak, s) } expect(peak).toBeLessThan(0.5)
  })
  test('he moves differently when he is spent', () => expect(travel(watch(0.1))).toBeGreaterThan(travel(watch(1)) * 1.3))
})
