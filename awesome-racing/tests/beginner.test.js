// Someone on the arrow keys for the first time: sees things a fifth of a second late, presses keys all or nothing, never lifts off the throttle.
import { describe, expect, it, vi } from 'vitest'
import { load, onFlat, spec } from './helpers.js'
import { Race } from '../src/sim/race.js'
import { Solids } from '../src/world/solids.js'
import { CarSim } from '../src/sim/car.js'

const on = {}; vi.stubGlobal('window', { addEventListener: (k, f) => { (on[k] ??= []).push(f) }, removeEventListener() {} }); vi.stubGlobal('navigator', { getGamepads: () => [] })
const { lane, levelOf, pace, warn } = await import('../src/input/help.js'), { Input } = await import('../src/input/input.js'), { BASE_OPTIONS } = await import('../src/options.js'), fresh = () => { for (const k in on) on[k].length = 0; return new Input(structuredClone(BASE_OPTIONS)) }, held = {}
const press = (code, down) => { if (!!held[code] === !!down) return; held[code] = down; on[down ? 'keydown' : 'keyup'].forEach((f) => f({ code, repeat: false, preventDefault() {} })) }, PLACES = {}

function lap(id, car, { wet = false, secs = 130, rivals = 0, help = BASE_OPTIONS.assist.help, slow = true, pedals = () => [1, 0] } = {}) {
  const { T, S } = (PLACES[id] ??= (() => { const T = load(id); return { T, S: new Solids(T) } })()), entries = Array.from({ length: rivals + 1 }, (_, i) => ({ spec: spec(i === rivals ? car : 'supercar', { tyre: wet ? 'wet' : 'sport' }), name: `${i}`, pace: 0.915, player: i === rivals })), R = new Race({ track: T, solids: S, entries, laps: 1, weather: { kind: wet ? 'rain' : 'clear', hour: 16, clock: 1 }, seed: 3 }), c = R.player, I = fresh(); for (const k in held) held[k] = false
  Object.assign(c.assist, BASE_OPTIONS.assist); Object.assign(I.o.assist, { help, slow }); I.others = R.cars; const seen = [], out = { off: 0, worst: 0, crash: 0, first: 0, braked: 0, gas: 0, signs: 0, at: [] }; let key = 0, since = 0
  while (R.time < secs && !c.finish) {
    const v = c.speed, look = 9 + v * 0.85, q = T.loop ? T.wrap(c.s + look) : Math.min(T.n - 2, c.s + look), p = T.point(q, T.raceOffset(q) * 0.75), dx = p[0] - c.p[0], dz = p[2] - c.p[2], turn = ((Math.atan2(dx * c.L[0] + dz * c.L[2], dx * c.F[0] + dz * c.F[2]) - Math.atan2(c.vx, Math.max(2, c.vz))) * v) / (look * 0.5) - c.w[1]
    seen.push(turn); const aim = seen.length > 13 ? seen.shift() : 0; since++; if (since > 4) { const k = aim > 0.16 ? 1 : aim < -0.16 ? -1 : 0; if (k !== key) { key = k; since = 0 } } const [t, b] = pedals(R.time, c); if (c.brakeWarn && !out.sign) out.signs++; out.sign = c.brakeWarn; press('ArrowLeft', key === 1); press('ArrowRight', key === -1); press('ArrowUp', t); press('ArrowDown', b)
    const u = I.sample(1 / 60, c); for (let j = 0; j < 4; j++) { R.step(u); for (const o of R.cars) { if (o === c && R.time > 0) out.crash += o.events.filter((e) => e.k === 'crash' && e.a > 0.35).length; o.events.length = 0 } } if (R.time < 0) continue
    if (c.helpBrake > 0) { out.first ||= c.run; out.braked += 1 / 60 } if (u.throttle < I.thr - 0.05) out.gas += 1 / 60
    if (Math.abs(c.d) > T.half(c.s, Math.sign(c.d)) + 0.6) out.off += 1 / 60; if (v > 4 && c.vz > 0) out.worst = Math.max(out.worst, Math.abs(Math.atan2(c.vx, c.vz)) * 57.3); out.at.push([R.time, c.run, v * 3.6])
  }
  return { ...out, time: R.time, done: !!c.finish, car: c }
}

describe('a beginner who only holds the throttle', () => {
  for (const car of ['supercar', 'coupe']) for (const wet of [false, true]) it(`gets round Laguna Seca in the ${car}, ${wet ? 'wet' : 'dry'}`, () => { const r = lap('laguna', car, { wet, help: 'full' }); expect(r.done).toBe(true); expect(r.off).toBeLessThan(2); expect(r.worst).toBeLessThan(30); expect(r.crash).toBe(0) }, 30000)
  it('gets down the first half of Big Sur', () => { const r = lap('bigsur', 'coupe', { secs: 110, help: 'full' }); expect(r.off).toBeLessThan(2); expect(r.crash).toBe(0); expect(r.car.run).toBeGreaterThan(3500) }, 30000)
  it('survives a race with four rivals', () => { const r = lap('laguna', 'coupe', { rivals: 4, help: 'full' }); expect(r.done).toBe(true); expect(r.off).toBeLessThan(3); expect(r.crash).toBe(0) }, 30000)
})
it('makes the hairpin with the late braking of a real first attempt', () => { // key times copied from a recording that ended in the run-off
  const at = (l, t) => l.reduce((v, [a, b]) => (t >= a ? b : v), 0), T = [[-9, 1], [7.15, 0], [7.36, 1], [10.55, 0], [10.69, 1], [10.98, 0], [11.18, 1], [14.74, 0]], B = [[-9, 0], [14.81, 1], [16.22, 0], [16.83, 1], [17.74, 0]]; const r = lap('laguna', 'coupe', { rivals: 4, secs: 19, pedals: (t) => [at(T, t), at(B, t)] }); expect(r.off).toBe(0); expect(r.crash).toBe(0); expect(Math.max(...r.at.map((x) => x[2]))).toBeGreaterThan(160)
})
// Lifts and brakes where the braking line turns red, a sixth of a second late
const reader = () => { const q = []; let on = false; return (t, c) => { const v = c.vz, P = pace(c); q.push(Math.max(v - P(c.s + v * 0.12), v - P(c.s + 4 + v * 0.3))); const n = q.length > 11 ? q.shift() : -9; on = n > (on ? -0.6 : 0.8); return [n <= -1, on] } }
describe('the light help', () => {
  it('is what a new player gets', () => expect(BASE_OPTIONS.assist).toMatchObject({ lane: true, slow: true, help: 'light' }))
  for (const car of ['supercar', 'coupe']) it(`still gets the ${car} round in one piece when the throttle is never lifted`, () => { const r = lap('laguna', car, { secs: 150 }); expect(r.done).toBe(true); expect(r.car.damage.dead).toBeFalsy(); expect(r.worst).toBeLessThan(55) }, 30000)
  it('brakes later than the full help', () => { const [a, b] = ['full', 'light'].map((help) => lap('laguna', 'coupe', { secs: 20, help }).first); expect(a).toBeGreaterThan(0); expect(b - a).toBeGreaterThan(4) }, 30000)
  it('leaves alone a driver who brakes for corners', () => { const r = lap('laguna', 'coupe', { pedals: reader() }); expect(r.done).toBe(true); expect(r.off).toBeLessThan(4); expect(r.crash).toBe(0); expect(r.braked / r.time).toBeLessThan(0.03); expect(r.gas / r.time).toBeLessThan(0.03) }, 30000)
  it('does not steer through a bend by itself on a track with run-off', () => { const T = load('laguna'), c = new CarSim(spec('coupe'), T, {}); let most = 0; for (let s = 0; s < T.n; s += 10) { const b = T.raceBend(s); if (Math.abs(b) < 0.01) continue; c.place(s, 0, 0, 15); most = Math.max(most, Math.abs(lane(c, 0, levelOf('light', T)))) } expect(most).toBeLessThan(0.02) })
})
describe('the brake sign', () => {
  // knows nothing of the corners: brakes a quarter of a second after the sign lights, lifts where the line is amber
  const obeys = () => { const q = [], line = reader(); return (t, c) => { q.push(!!c.brakeWarn); const n = q.length > 15 ? q.shift() : false; return [!n && line(t, c)[0], n] } }
  for (const car of ['supercar', 'coupe']) it(`is enough to get the ${car} round without brake help`, () => { const r = lap('laguna', car, { slow: false, secs: 140, pedals: obeys() }); expect(r.braked).toBe(0); expect(r.gas).toBe(0); expect(r.done).toBe(true); expect(r.crash).toBe(0); expect(r.off).toBeLessThan(5); expect(r.signs).toBeGreaterThan(8); expect(r.signs).toBeLessThan(50) }, 30000)
  it('stays dark while brake help is on', () => expect(lap('laguna', 'coupe', { secs: 20 }).signs).toBe(0), 30000)
  it('lights before the first hairpin with room to stop, and goes out once slow enough', () => { const T = load('laguna'), c = new CarSim(spec('coupe'), T, {}), at = (s, v) => { c.place(s, 0, 0, v); c.brakeWarn = false; return warn(c, { brake: 0 }) }; let first = 0; for (let s = T.start + 150; s < T.start + 500 && !first; s++) if (at(s, 51)) first = s - T.start; expect(first).toBeGreaterThan(300); expect(first).toBeLessThan(375); expect(at(T.start + first + 40, 15)).toBe(false) })
  it('also warns of a slower car in the same lane, not of one beside it', () => { const T = load('laguna'), c = new CarSim(spec('coupe'), T, {}), o = new CarSim(spec('coupe'), T, {}); c.place(T.start + 100, 0, 0, 40); o.place(T.start + 135, 0, 0, 15); expect(warn(c, { brake: 0 }, [c, o])).toBe(true); o.place(T.start + 135, 4, 0, 15); expect(warn(c, { brake: 0 }, [c, o])).toBe(false) })
})
describe('arrow keys', () => {
  const tap = (ms, v) => { const c = onFlat({}, {}, 'coupe'); Object.assign(c.assist, BASE_OPTIONS.assist); c.place(0, 0, 0, v); const I = fresh(); for (const k in held) held[k] = false; let top = 0; for (let i = 0; i < 60; i++) { press('ArrowLeft', i * (1000 / 60) < ms); const u = I.sample(1 / 60, c); u.throttle = 0.3; for (let j = 0; j < 4; j++) c.step(u); c.events.length = 0; top = Math.max(top, Math.abs(c.g[0])) } return top }
  it('a tap nudges, a held key corners hard', () => { for (const v of [17, 40]) { expect(tap(100, v), `tap at ${v}`).toBeLessThan(0.3); expect(tap(100, v)).toBeGreaterThan(0.02); expect(tap(900, v), `hold at ${v}`).toBeGreaterThan(1) } })
  it('a held key beats the steering help', () => { const T = load('laguna'), I = fresh(); for (const k in held) held[k] = false; const c = new CarSim(spec('coupe'), T, {}); c.place(3200, 0, 0, 25); press('ArrowRight', true); let u; for (let i = 0; i < 50; i++) { u = I.sample(1 / 60, c); for (let j = 0; j < 4; j++) c.step(u) } expect(c.w[1]).toBeLessThan(-0.1) })
})
it('a short lift in a bend does not change up', () => { const c = onFlat({}, {}, 'coupe'); c.place(0, 0, 0, 41); c.gear = 4; for (let i = 0; i < 240; i++) c.step({ steer: 0.12, throttle: 0, brake: 0, hand: 0 }); expect(c.gear).toBeLessThanOrEqual(4) })
