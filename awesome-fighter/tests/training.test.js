// Training must tell the truth, and every lesson must be possible.
import { expect, test } from 'vitest'
import { LESSONS } from '../src/data/lessons.js'
import { build } from '../src/data/version.js'
import { Meter, PHASE } from '../src/modes/frames.js'
import { Replay, Session } from '../src/modes/session.js'
import { check, expand, pack, squash, unpack } from '../src/modes/tape.js'
import { Lesson, Training } from '../src/modes/training.js'
import { hash } from '../src/sim/state.js'
import { F, FB, I, IDS, SUB, get, make, mash, put, ready } from './helpers.js'

globalThis.localStorage ??= (() => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), clear: () => m.clear() } })()
const fake = () => { const g = { v: 0, ui: { s: {}, set(p) { Object.assign(this.s, p) }, get() { return this.s } }, view: {}, sound: { ui() {} }, toast() {}, jumped() {}, input: { read: () => g.v, padList: () => [] } }; return g }
const open = (C, cfg) => { const g = fake(), S = new C(g, { ids: ['mako', 'mako'], pals: [0, 1], ...cfg }); g.session = S; S.ready(); return [g, S] }

test.each(LESSONS.flatMap((L) => L.steps.map((s, k) => [`${L.id} ${k + 1}`, L, k])))('lesson %s can be done, and its demonstration does it', (_, L, k) => {
  const [g, S] = open(Lesson, { ids: ['mako', L.foe ?? 'mako'], lesson: L }); S.load(k); S.demo = true; let n = 0; for (; n < 2400 && !S.shown; n++) S.tick(); expect(S.shown, `demonstration, note: ${g.ui.s.les.note}`).toBe(1)
  // then the same presses as a player would make them
  const step = S.step; S.load(k); for (n = 0; n < 9000 && S.k === k && !S.end; n++) { g.v = S.wait > 0 ? 0 : step.show(S.w, S); S.tick() } expect(S.k > k || S.end, `finished ${S.n} of ${step.need}, note: ${g.ui.s.les.note}`).toBe(true)
})
test('the frame meter measures exactly what the move list promises', () => {
  for (const id of IDS) for (const n of ['5L', '5M', '2L', '2M']) for (const guard of [false, true]) { const w = ready(make(id, 'mako', { rules: 1 }), 84), m = w.c[0].list[w.c[0].ix[n]]; if (m.hits.length !== 1 || m.hits[0].kd) continue; w.guardAll = [false, guard]; put(w, 1, 'x', get(w, 0, 'x') + w.c[0].stats.half + w.c[1].stats.half + 2 * SUB); const M = new Meter(); w.begin(0, n); for (let f = 0; f < 90; f++) { w.step(0, 0); M.push(w, w.ev) } expect(M.adv, `${id} ${n}`).not.toBe(null); expect([M.adv.who, M.adv.n], `${id} ${n} ${guard ? 'blocked' : 'hit'}`).toEqual([0, guard ? m.hits[0].onBlock : m.hits[0].onHit]); const c = M.cols.map((x) => x[0]); expect(c.filter((x) => x === PHASE.start).length, `${id} ${n} startup`).toBeGreaterThanOrEqual(m.s - 2) }
})
test('recording the dummy and playing it back does the same thing, on either side', () => { const [g, S] = open(Training); S.key('Digit7'); const keys = [0, 0, I.L, I.L, I.L | I.LT, I.L, 0, 0, I.D, I.D | I.MD, 0, 0]; for (const k of keys) { g.v = k; for (let i = 0; i < 4; i++) S.tick() } S.key('Digit7'); g.v = 0; expect(S.slots[0].length).toBe(8 * 4); const run = () => { S.key('Digit8'); const seen = []; for (let i = 0; i < 40; i++) { S.tick(); for (const e of S.w.ev) if (e.type === 'move' && e.who === 1) seen.push(S.w.c[1].list[e.a].name) } S.key('Digit8'); return seen }; S.back(); expect(run()).toEqual(['5L', '2M']); S.back(); const s = S.w.s, x = s[FB(0) + F.x]; s[FB(0) + F.x] = s[FB(1) + F.x]; s[FB(1) + F.x] = x; S.home = S.w.save(); S.back(); expect(run()).toEqual(['5L', '2M']) })
test('stopping, stepping and rewinding the clock', () => { const [g, S] = open(Training); for (let i = 0; i < 50; i++) { g.v = i & 8 ? I.R : 0; S.tick() } const h = hash(S.w.s); S.key('Digit2'); expect(S.tick()).toBe(null); S.key('Digit3'); expect(S.tick()).not.toBe(null); expect(hash(S.w.s)).not.toBe(h); S.key('Digit4'); expect(hash(S.w.s)).toBe(h); for (let i = 0; i < 30; i++) S.key('Digit4'); expect(S.hist.length).toBe(20) })
test('dummy options do what they say', () => {
  const go = (d, f, n = 240) => { const [g, S] = open(Training, { dummy: d }), seen = {}; for (let i = 0; i < n; i++) { g.v = f(S, i); S.tick(); for (const e of S.w.ev) seen[`${e.type}${e.who}`] = (seen[`${e.type}${e.who}`] ?? 0) + 1 } return [seen, S] }, poke = (S, i) => (i % 40 < 22 ? I.R : i % 40 === 24 ? I.MD : 0)
  expect(go({ guard: 'all' }, poke)[0].block1).toBeGreaterThan(2); expect(go({ guard: 'none' }, poke)[0].hit0).toBeGreaterThan(2); expect(go({ parry: true }, poke)[0].parry1).toBeGreaterThan(1); expect(go({ guard: 'all', after: 'reversal' }, poke)[0].move1).toBeGreaterThan(1); const thr = (S, i) => (i % 60 < 40 ? I.R : i % 60 === 45 ? I.TH : 0); expect(go({ tech: true }, thr)[0].tech1).toBeGreaterThan(0); expect(go({ tech: false }, thr)[0].tech1).toBe(undefined)
})
test('a replay survives being saved, checked, opened and searched', () => {
  const g = fake(), k = [mash(3), mash(9)], S = new Session(g, { ids: ['zuzu', 'tock'], pals: [0, 2], stage: 'harbour', seed: 77, rounds: 1, time: 20, ctl: k, names: ['A', 'B'] }); let n = 0; while (!S.done && n++ < 6000) S.tick(); expect(S.done).toBe(true); const o = JSON.parse(JSON.stringify(pack(S))); expect(JSON.stringify(o).length).toBeLessThan(40000); const t = unpack(o); expect([...t.a.slice(0, t.n)]).toEqual([...S.tape.a.slice(0, S.tape.n)])
  const R = new Replay(g, t); g.session = R; while (R.f < R.src.n) R.tick(true); expect(hash(R.w.s)).toBe(hash(S.w.s)); R.seek(333); const h = hash(R.w.s); R.seek(700); R.seek(333); expect(hash(R.w.s)).toBe(h); R.takeover(0); for (let i = 0; i < 90; i++) R.tick(); R.again(); expect(hash(R.w.s)).toBe(h)
  for (const bad of [null, {}, { ...o, a: 'x' }, { ...o, cfg: { ...o.cfg, ids: ['constructor', 'mako'] } }, { ...o, n: 5 }, { ...o, cfg: { ...o.cfg, seed: 1.5 } }]) expect(() => unpack(bad)).toThrow(); expect(() => unpack({ ...o, v: 'v0-old' })).toThrow('version'); expect(check({ ...o, cfg: { ...o.cfg, names: ['<b>x', 'y'] } }).cfg.names[0]).toBe('bx'); expect([...expand(squash(Uint16Array.of(5, 5, 5, 9), 4))]).toEqual([5, 5, 5, 9]); expect(build()).toMatch(/^v1-/)
})
test('every combo trial works, and "watch it" is recognised by the trial itself', async () => {
  const { TRIALS } = await import('../src/data/trials.js'), { Trial } = await import('../src/modes/training.js'); expect(Object.keys(TRIALS)).toEqual(IDS)
  for (const id of IDS) for (let k = 0; k < TRIALS[id].length; k++) { const [g, S] = open(Trial, { ids: [id, 'mako'], trials: TRIALS[id], k }); S.watch(); for (let i = 0; i < 700 && !S.won; i++) S.tick(); expect(S.won, `${id} ${TRIALS[id][k].name}: got to ${S.p} of ${S.steps_.length} (${S.steps_[S.p]})`).toBe(true); expect(S.m.combo.n, `${id} ${TRIALS[id][k].name}`).toBeGreaterThanOrEqual(3); g.v = 0 }
})
