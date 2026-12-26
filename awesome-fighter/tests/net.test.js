// Two copies of the game, each only seeing the other through a bad network.
import { expect, test } from 'vitest'
import { hash } from '../src/sim/state.js'
import { AHEAD, Rollback, autoDelay } from '../src/net/rollback.js'
import { clean, packInputs, readInputs } from '../src/net/protocol.js'
import { make, mash } from './helpers.js'

const FT = 1000 / 60
function play({ a = 'mako', b = 'wick', lag = 80, jitter = 0, loss = 0, frames = 3600, late = 0, drift = 1, blackout = null, seed = 1 }) {
  let t = 1000, s = seed; const r = () => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return s / 0x7fffffff }, wire = [], now = () => t, ends = [], tapes = [[], []], played = [[], []], bad = []
  for (const i of [0, 1]) ends[i] = new Rollback(make(a, b, { seed: 5 }), i, { delay: autoDelay(lag), id: 3, now, send: (d) => { if (r() < loss || (blackout && t > blackout[0] && t < blackout[1])) return; wire.push([t + lag / 2 + r() * jitter, 1 - i, d]) }, onSure: (k, ev, x, y) => tapes[i].push([x, y]), onDesync: (f) => bad.push(f) })
  const keys = [mash(5 + seed), mash(77 + seed)], due = [1000, 1000 + late]; let guard = 0
  while ((ends[0].cf < frames || ends[1].cf < frames) && guard++ < 4e6) { for (let k = wire.length - 1; k >= 0; k--) if (wire[k][0] <= t) { const [, to, d] = wire.splice(k, 1)[0]; ends[to].receive(d) } for (const i of [0, 1]) if (t >= due[i]) { due[i] += i ? FT * drift : FT; const q = ends[i].advance(keys[i]()); for (const e of q.ev) played[i].push(e) } t += 1 }
  return { ends, tapes, played, bad, time: t - 1000 }
}
const same = (R, frames, a = 'mako', b = 'wick') => {
  expect(R.bad, 'desync').toEqual([]); expect(R.tapes[0].slice(0, frames)).toEqual(R.tapes[1].slice(0, frames)); const w = make(a, b, { seed: 5 }); for (const [x, y] of R.tapes[0].slice(0, frames)) w.step(x, y); for (const e of R.ends) { const h = e.hashes, ref = make(a, b, { seed: 5 }); let k = 0; for (const [f, v] of h) { if (f > R.tapes[0].length) continue; while (k < f) { ref.step(...R.tapes[0][k]); k++ } expect(hash(ref.s), `frame ${f}`).toBe(v) } }
}
test.each([[40, 0, 0], [80, 10, 0.02], [120, 25, 0.05], [200, 40, 0.1], [160, 90, 0.1]])('%i ms round trip, %i ms jitter, %f loss: both sides agree on every frame', (lag, jitter, loss) => {
  const R = play({ lag, jitter, loss, frames: 3600 }); same(R, 3600); for (const e of R.ends) expect(e.stats.deepest).toBeLessThanOrEqual(AHEAD); expect(R.time / 3600 / FT).toBeLessThan(lag + jitter > 220 ? 1.15 : 1.04)
})
test('every pairing of different fighters stays in step', () => { for (const [a, b] of [['bruna', 'zuzu'], ['sable', 'tock'], ['tock', 'wick'], ['zuzu', 'sable']]) same(play({ a, b, lag: 130, jitter: 30, loss: 0.08, frames: 2400, seed: 9 }), 2400, a, b) })
test('a late start and a fast clock are evened out', () => { const R = play({ late: 900, drift: 0.985, lag: 70, jitter: 8, frames: 5400 }); same(R, 5400); expect(Math.abs(R.ends[0].adv - R.ends[1].adv) / 2).toBeLessThan(2.5) })
test('a two second blackout stalls, then carries on', () => { const R = play({ lag: 60, blackout: [20000, 22000], frames: 3000 }); same(R, 3000); expect(R.ends[0].stats.stalls).toBeGreaterThan(60) })
test('nothing is announced twice, and what is announced really happened', () => {
  const R = play({ lag: 150, jitter: 30, loss: 0.05, frames: 5400 }), w = make('mako', 'wick', { seed: 5 }), truth = {}; for (const [x, y] of R.tapes[0].slice(0, 5400)) { w.step(x, y); for (const e of w.ev) truth[e.type] = (truth[e.type] ?? 0) + 1 }
  for (const side of R.played) { const got = {}; for (const e of side) got[e.type] = (got[e.type] ?? 0) + 1; for (const k of ['ko', 'win', 'ready', 'fight']) expect(got[k] ?? 0, k).toBe(truth[k] ?? 0); let n = 0; for (const k of ['hit', 'block', 'shot', 'jump', 'parry', 'down']) if (truth[k] > 12) { n++; expect(got[k], k).toBeGreaterThanOrEqual(Math.floor(truth[k] * 0.9)); expect(got[k], k).toBeLessThanOrEqual(Math.ceil(truth[k] * 1.3)) } expect(n).toBeGreaterThan(1) }
})
test('a tampered game is noticed', () => { let t = 0; const A = [], bad = [], mk = (i) => new Rollback(make(), i, { now: () => t, send: (d) => A.push([1 - i, d]), onDesync: (f) => bad.push(f) }), E = [mk(0), mk(1)]; for (let f = 0; f < 200; f++) { t += FT; if (f === 60) E[1].w.s[60] += 1; for (const i of [0, 1]) E[i].advance(0); for (const [to, d] of A.splice(0)) E[to].receive(d) } expect(bad.length).toBeGreaterThan(0) })
test('packets and messages that do not fit the description are refused', () => {
  const good = packInputs({ id: 1, f: 10, ack: 8, first: 6, inputs: [1, 2, 3], adv: 1.5, hf: 0, hash: 0, ts: 5, echo: 6 }), p = readInputs(good); expect(p.inputs).toEqual([1, 2, 3]); expect(p.adv).toBe(1.5); expect(readInputs(good.slice(0, 20))).toBe(null); const x = new Uint8Array(good.slice(0)); x[2] = 200; expect(readInputs(x)).toBe(null); x[2] = 3; x[29] = 255; expect(readInputs(x)).toBe(null); let s = 5; for (let i = 0; i < 4000; i++) { const b = new Uint8Array((s = (s * 16807) % 2147483647) % 90); for (let k = 0; k < b.length; k++) b[k] = (s = (s * 16807) % 2147483647) & 255; expect(() => readInputs(b)).not.toThrow() }
  for (const m of [null, 5, [], {}, { t: 'x' }, { t: 'host' }, { t: 'say', d: { k: 'pick', id: '<b>', pal: 0 } }, { t: 'say', d: { k: 'start', ids: ['mako'], pals: [0, 1] } }, { t: 'sig', d: { type: 'offer', sdp: 'x'.repeat(9000) } }, { t: 'hello', v: 'a b' }]) expect(clean(m)).toBe(null); expect(clean({ t: 'hello', v: 'a1', name: '<img src=x>\u202e Bob', extra: 1 })).toEqual({ t: 'hello', v: 'a1', name: 'img srcx Bob', relay: false }); expect(clean({ t: 'join', code: 'bc-dfg' }).code).toBe('BCDFG')
})
