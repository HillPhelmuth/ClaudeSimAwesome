// Somebody who has played the lessons once: one decision every few seconds, late reactions, one order in six goes wrong,
// no unit control at all. The switches in the Economy panel stay on. Must beat Easy and lose to Brutal.
// node scripts/beginner.js [matches per faction and level]
import os from 'node:os'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { BUILDINGS } from '../src/content/buildings.js'
import { PLAYABLE } from '../src/content/factions.js'
import { UNITS } from '../src/content/units.js'
import { canPlace } from '../src/sim/build.js'
import { World } from '../src/sim/world.js'

export class Beginner {
  constructor(team, seed) { this.team = team; this.q = seed * 7919 + 13; this.next = 60; this.late = []; this.out = 0 }
  r() { this.q = (this.q * 48271) % 2147483647; return this.q / 2147483647 }
  // orders for this tick; everything arrives about a second and a half after it was thought of
  act(w) {
    const t = w.s.tick, out = this.late.filter((l) => l[0] <= t).map((l) => l[1]); this.late = this.late.filter((l) => l[0] > t); if (t < this.next) return out; this.next = t + 70 + Math.floor(this.r() * 60)
    const c = this.think(w); if (c) for (const e of [c].flat()) if (this.r() > 0.16) this.late.push([t + 22 + Math.floor(this.r() * 25), { ...e, p: this.team }]); return out
  }
  place(w, t, x, z, unit = 0) { // clicks somewhere around a spot until the ghost turns green, or gives up
    const d = BUILDINGS[t]; for (let i = 0; i < 26; i++) { const R = 3 + i * 0.6, cx = Math.round(x / 2 - d.w / 2 + (this.r() * 2 - 1) * R), cz = Math.round(z / 2 - d.h / 2 + (this.r() * 2 - 1) * R); if (canPlace(w, this.team, t, cx, cz, 0, unit) === true) return { cx, cz } } return null
  }
  think(w) {
    const s = w.s, T = s.teams[this.team], mine = s.units.filter((u) => u.team === T.id && !u.dead), B = s.blds.filter((b) => b.team === T.id && !b.dead), n = (t) => B.filter((b) => b.t === t).length + mine.filter((u) => u.pack?.t === t).length, home = B.find((b) => BUILDINGS[b.t].hq) ?? B[0]; if (!home) return null
    const army = mine.filter((u) => ['army', 'siege', 'support', 'hero'].includes(UNITS[u.t].role) && UNITS[u.t].atk && u.t !== 'engineer'), ids = army.map((u) => u.id)
    if (T.pts > 0) return { k: 'learn', i: T.doc[0] < 4 ? 0 : 2 }
    // somebody is in the base: everybody home
    if (T.alarm && s.tick - T.alarm.t < 100 && ids.length) { this.out = 0; return { k: 'amove', ids, x: T.alarm.x, z: T.alarm.z } }
    const sled = mine.find((u) => u.pack && !u.o); if (sled) { const at = this.place(w, sled.pack.t, home.x, home.z, sled.id); if (at) return { k: 'deploy', id: sled.id, ...at } }
    const want = { foundry: [['barracks', 1], ['bunkhouse', T.cap - T.pop < 5 ? 9 : 0], ['barracks', 2], ['motorworks', 1], ['guntower', 1], ['barracks', 3]], drift: [['lodge', 1], ['yurt', T.cap - T.pop < 5 ? 9 : 0], ['tradesled', 1], ['lodge', 2], ['fold', 1], ['watchsled', 1], ['pen', 1]], bloom: [['pod', 1], ['node', Math.min(14, 3 + Math.floor(w.time / 50))], ['digester', 1], ['pod', 2], ['spire', 1], ['pit2', 1], ['pod', 3]] }[T.f].find(([t, k]) => n(t) < k)
    if (want && !T.wish) { const t = want[0]; if (T.f === 'drift') { const h = B.find((b) => b.t === 'hearth' && b.done); if (h && h.q.length < 2) return { k: 'train', id: h.id, t, n: 1 } } else { const from = t === 'node' ? B.filter((b) => BUILDINGS[b.t].grows)[Math.floor(this.r() * B.filter((b) => BUILDINGS[b.t].grows).length)] : home, at = this.place(w, t, from.x, from.z); if (at) return { k: 'place', t, ...at } } }
    // switch every training building to Repeat, or a Pod to a strain, once
    const kind = { foundry: { barracks: ['rifles', 'shield', 'rifles', 'mortar'], motorworks: ['halftrack', 'crawler'] }, drift: { lodge: ['axe', 'skier', 'axe'], pen: ['mammoth', 'lancer'], tradesled: ['caravan'] }, bloom: { pod: ['nibblers', 'spitter', 'thornback'], pit2: ['elder'] } }[T.f]
    for (const b of B) { const l = kind[b.t]; if (!l || !b.done) continue; const fresh = !b.last && !b.strain, t = fresh || this.r() < 0.12 ? l[Math.floor(this.r() * l.length)] : b.strain || b.last; if (T.f === 'bloom') { if (b.strain !== t) return { k: 'strain', id: b.id, t, n: 0 } } else if (b.t === 'tradesled') { if (mine.filter((u) => u.t === 'caravan').length < 3 && !b.q.length) return { k: 'train', id: b.id, t, n: 1 } } else if (!b.rep || b.last !== t) return [{ k: 'train', id: b.id, t, n: 1 }, { k: 'repeat', id: b.id, on: true }] }
    if (!ids.length) return null; const foe = s.teams.find((e) => e.ally !== T.ally), known = s.blds.filter((b) => b.ally !== T.ally && !b.dead && b.known & (1 << T.ally)).sort((a, b) => (a.x - home.x) ** 2 + (a.z - home.z) ** 2 - (b.x - home.x) ** 2 - (b.z - home.z) ** 2)[0]
    // the first thing anybody understands: take the vents nearby, and go over there once there are many of us
    if (army.length >= 16 || (this.out && army.length >= 7)) { this.out = 1; const to = known ?? foe; if (s.tick - (this.sent ?? -999) > 300) { this.sent = s.tick; return { k: 'amove', ids, x: to.x, z: to.z } } return null }
    this.out = 0; const v = [...s.vents].sort((a, b) => (a.x - home.x) ** 2 + (a.z - home.z) ** 2 - (b.x - home.x) ** 2 - (b.z - home.z) ** 2).slice(0, 2).find((e) => e.own !== T.ally); if (v && army.length >= 5 && s.tick - (this.sent ?? -999) > 400) { this.sent = s.tick; return { k: 'amove', ids, x: v.x, z: v.z } } return null
  }
}
if (!isMainThread) parentPort.on('message', (o) => {
  const w = new World({ map: o.map, seed: o.seed, mode: { k: 'skirmish' }, teams: o.flip ? [{ f: o.foe, ai: o.lv }, { f: o.f }] : [{ f: o.f }, { f: o.foe, ai: o.lv }] }), me = o.flip ? 1 : 0, b = new Beginner(me, o.seed); while (!w.s.over && w.s.tick < 20 * 60 * 40) { w.step(b.act(w)); w.ev.length = 0 }
  parentPort.postMessage({ ...o, win: w.s.winner === me ? 1 : 0, over: w.s.over, time: w.time, acts: w.s.teams[me].acts })
})
else if (process.argv[1]?.endsWith('beginner.js') && !workerData) {
  const N = +(process.argv[2] ?? 6), jobs = [], R = [], t0 = Date.now(); for (const lv of [1, 2, 4]) for (const f of PLAYABLE) for (let i = 0; i < N; i++) jobs.push({ f, lv, foe: PLAYABLE[i % 3], map: ['fords', 'kettle', 'bridge'][(i + (i / 3 | 0)) % 3], seed: 40 + i, flip: i % 2 })
  const n = Math.min(jobs.length, Math.max(1, Math.min(9, os.availableParallelism() - 3))); let live = n
  const end = () => { const S = {}; for (const lv of [1, 2, 4]) { const row = PLAYABLE.map((f) => { const l = R.filter((r) => r.lv === lv && r.f === f); return `${f} ${l.reduce((q, r) => q + r.win, 0)} of ${l.length}` }), l = R.filter((r) => r.lv === lv); S[lv] = l.reduce((q, r) => q + r.win, 0) / l.length; console.log(`against ${{ 1: 'Easy  ', 2: 'Normal', 4: 'Brutal' }[lv]}: wins ${Math.round(S[lv] * 100)} %   (${row.join(', ')})   ${(l.reduce((q, r) => q + r.time, 0) / l.length / 60).toFixed(1)} min on average, ${(l.reduce((q, r) => q + (r.acts / r.time) * 60, 0) / l.length).toFixed(0)} orders a minute`) } const ok = S[1] >= 0.75 && S[4] <= 0.25; console.log(`${ok ? 'As it should be' : 'NOT as it should be'} (at least 75 % against Easy, at most 25 % against Brutal), ${Math.round((Date.now() - t0) / 1000)} s`); process.exit(ok ? 0 : 1) }
  for (let i = 0; i < n; i++) { const k = new Worker(new URL(import.meta.url), { workerData: { b: 1 } }), give = () => { const j = jobs.shift(); if (j) k.postMessage(j); else { k.terminate(); if (--live === 0) end() } }; k.on('message', (r) => { R.push(r); give() }); k.on('error', (e) => { console.log(e.stack); process.exit(1) }); give() }
}
