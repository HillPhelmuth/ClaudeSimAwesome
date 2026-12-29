import { describe, expect, it } from 'vitest'
import { MIL, MOA } from '../src/sim/arms.js'
import { Dog, footprints } from '../src/sim/dog.js'
import { Rifle } from '../src/sim/rifle.js'
import { Shooter } from '../src/sim/shooter.js'
import { clean, FRESH, record, zeroOf } from '../src/save.js'

const rms = (S, secs, I = {}) => { let s = 0, n = Math.round(secs * 60); for (let i = 0; i < n; i++) { S.update(1 / 60, { ...I }); s += S.sway[0] ** 2 + S.sway[1] ** 2 } return Math.sqrt(s / n) }
const lying = (rest = 'bipod') => { const S = new Shooter({}); S.to('prone'); S.rest = rest; for (let i = 0; i < 400; i++) S.update(1 / 60, {}); return S }
describe('knobs', () => {
  for (const [unit, angle] of [['mil', MIL / 10], ['moa', MOA / 4]]) it(`every ${unit} click turns the barrel by the same exact amount, at every power`, () => {
    const G = new Rifle('kestrel', { scope: unit }), b0 = G.bore(); for (const power of [5, 8, 12, 18, 25]) { G.power = power; for (let n = 1; n <= 60; n++) { G.click(1, n % 2 ? 1 : 0); expect(G.bore()[1] - b0[1]).toBeCloseTo(G.up * angle, 10); expect(G.bore()[0] - b0[0]).toBeCloseTo(G.side * angle, 10) } G.click(-60, -30) } expect(G.up).toBe(0)
  })
  it('slipping the knobs to zero leaves the barrel where it was', () => { const G = new Rifle('kestrel', { scope: 'mil' }); G.click(7, -3); const b = G.bore(); G.slip(); expect(G.up).toBe(0); expect(G.bore()[0]).toBeCloseTo(b[0], 10); expect(G.bore()[1]).toBeCloseTo(b[1], 10) })
})
describe('the body behind the rifle', () => {
  it('steadies from standing to lying on the bipod', () => { const at = (s) => { const S = new Shooter({}); S.to(s); return rms(S, 20) }, bi = rms(lying(), 20); expect(at('stand')).toBeGreaterThan(at('kneel')); expect(at('kneel')).toBeGreaterThan(at('sit')); expect(at('prone')).toBeGreaterThan(bi * 2) })
  it('settles with a held breath, then gets worse than before', () => { const free = rms(lying(), 6), S = lying(), held = rms(S, 4, { wantHold: true }); expect(held).toBeLessThan(free * 0.9); for (let i = 0; i < 60 * 12; i++) S.update(1 / 60, { wantHold: true }); expect(S.o2).toBeLessThan(0.2); expect(rms(S, 2)).toBeGreaterThan(held) })
  it('a run and a heavy pack cost steadiness', () => { const run = (load) => { const S = new Shooter({ load }); for (let i = 0; i < 60 * 25; i++) S.update(1 / 60, { move: 3.8, sprint: true }); S.to('prone'); S.rest = 'bipod'; for (let i = 0; i < 90; i++) S.update(1 / 60, {}); return { hr: S.hr, w: rms(S, 5) } }, a = run(10), b = run(24); expect(a.hr).toBeGreaterThan(110); expect(b.hr).toBeGreaterThan(a.hr); expect(a.w).toBeGreaterThan(rms(lying(), 5) * 1.3) })
})
describe('saved games', () => {
  it('survive a round trip', () => { const s = clean({}); record(s, 'cold', { time: 300, shots: 2, ghost: false, far: 410, help: 'spotter' }); record(s, 'cold', { time: 420, shots: 1, ghost: true, far: 355, help: 'raw' }); s.zeros['kestrel/mil'] = [0.1, -0.2]; s.opt.sens = 1.7; const b = clean(JSON.parse(JSON.stringify(s))); expect(b).toEqual(s); expect(b.best.cold).toMatchObject({ time: 300, shots: 1, ghost: true, far: 410 }); expect(zeroOf(b, 'kestrel', 'mil')).toEqual([0.1, -0.2]) })
  it('repair nonsense instead of failing', () => { for (const bad of [null, 7, 'x', [], { opt: 3 }, { opt: { fov: 'wide', sens: -4, binds: { fire: 9 }, quality: 'ultra' }, reached: 99, zeros: { a: ['x'] }, best: { cold: 1 }, packs: { cold: { rifle: 'bazooka' } } }]) { const s = clean(bad); expect(s.opt.fov).toBe(FRESH.opt.fov); expect(s.opt.quality).toBe('medium'); expect(s.opt.binds.fire).toEqual(FRESH.opt.binds.fire); expect(s.reached).toBe(0); expect(s.best).toEqual({}) } })
})
describe('the dog', () => {
  // a flat field with a stream along x = 0, wind blowing east
  const field = () => { const w = { t: 0, tick: 0, R: () => 0.5, trail: [], dogs: [], said: [], env: { rain: 0 }, wind: { at: () => [4, 0, 0] }, T: { water: (x) => (Math.abs(x) < 4 ? 0.3 : null) }, nav: { open: () => true, ground: () => 0 }, player: { p: [-60, 0, 0] }, emit(e) { this.said.push(e.k) } }; const S = { hot: true, say: (t) => w.said.push(t), bel: { point() {} }, alert() {}, lastNews: 0 }, h = { p: [-60, 0, 0], yaw: 1.57, id: 1, up: true, speed: 0, squad: S, team: {} }; const d = new Dog(w, h); d.unseen = false; return { w, h, d, S } }
  const walk = (w, to) => { while (Math.abs(w.player.p[0] - to) > 0.5) { w.player.p[0] += Math.sign(to - w.player.p[0]) * 0.5; w.t += 0.1; footprints(w) } }, go = (o, secs) => { for (let i = 0; i < secs * 60; i++) { o.w.t += 1 / 60; o.w.tick++; const k = 1 - Math.exp(-1 / 60), far = Math.hypot(o.d.p[0] - o.h.p[0], o.d.p[2] - o.h.p[2]); if (far > 8) { o.h.p[0] += (o.d.p[0] - o.h.p[0]) * k; o.h.p[2] += (o.d.p[2] - o.h.p[2]) * k } o.d.update(1 / 60) } }
  it('follows footsteps up to the water and loses them there', () => { const o = field(); walk(o.w, 90); o.w.wind.at = () => [0, 0, 5]; go(o, 40); expect(o.d.p[0]).toBeGreaterThan(-14); expect(o.d.p[0]).toBeLessThan(12); expect(o.w.said.some((s) => /lost it/.test(s))).toBe(true); expect(o.d.mode).not.toBe('hot') })
  it('smells you down the wind, not up it', () => { const o = field(); o.w.player.p = [20, 0, 0]; o.d.p = [70, 0, 0]; expect(o.d.reach()).toBeGreaterThan(50); o.d.p = [-30, 0, 0]; expect(o.d.reach()).toBe(0) })
  it('runs back when a round lands beside it', () => { const o = field(); o.d.p = [-20, 0, 0]; o.d.mode = 'track'; o.d.scare(); expect(o.d.mode).toBe('heel'); go(o, 12); expect(Math.hypot(o.d.p[0] - o.h.p[0], o.d.p[2] - o.h.p[2])).toBeLessThan(4); expect(o.w.said).toContain('yelp') })
})
