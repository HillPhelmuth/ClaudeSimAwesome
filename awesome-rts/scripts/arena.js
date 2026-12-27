// Plays matches between computer players on several cores at once and hands back what happened.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import os from 'node:os'
import { World } from '../src/sim/world.js'

export function play(o) {
  const w = new World({ map: o.map, seed: o.seed, mode: { k: 'skirmish' }, teams: o.teams }), most = 60 * 20 * (o.limit ?? 40), out = []
  while (!w.s.over && w.s.tick < most) { w.step(); w.ev.length = 0; if (o.trace && w.s.tick % (20 * o.trace) === 0) out.push(w.s.teams.map((T) => ({ t: Math.round(w.time), res: T.res.map(Math.round), got: T.got.map(Math.round), pop: T.pop, cap: T.cap, lv: T.hero?.lv, army: w.s.units.filter((u) => u.team === T.id && ['army', 'siege', 'support', 'hero'].includes(w.def(u).role)).length, held: T.held, st: T.ai?.st, lost: T.stat.lost, val: Math.round(T.stat.value), blds: w.s.blds.filter((b) => b.team === T.id).length, r: Math.round(w.s.mode.resolve?.[T.ally] ?? 0) }))) }
  return { o, winner: w.s.over ? w.s.winner : -1, time: w.time, why: (w.s.mode.resolve ?? []).some((r) => r <= 0) ? 'resolve' : w.s.over ? 'razed' : 'time', resolve: w.s.mode.resolve?.map(Math.round), stat: w.s.teams.map((T) => ({ f: T.f, ...T.stat, got: Math.round(T.got[0] + T.got[1]), doc: T.doc, lv: T.hero?.lv, up: T.up.length })), hash: w.hash(), trace: out }
}
if (!isMainThread && workerData?.arena) parentPort.on('message', (o) => { try { parentPort.postMessage(play(o)) } catch (e) { parentPort.postMessage({ o, error: String(e.stack) }) } })
// leave a few cores alone, so the computer stays usable
export const HANDS = Math.max(1, Math.min(9, os.availableParallelism() - 3))
export function arena(list, each) {
  return new Promise((done) => { const out = []; let next = 0, live = 0; const n = Math.min(HANDS, list.length); for (let i = 0; i < n; i++) { const k = new Worker(new URL(import.meta.url), { workerData: { arena: 1 } }); live++; const give = () => { if (next < list.length) k.postMessage(list[next++]); else { k.terminate(); if (--live === 0) done(out) } }; k.on('message', (r) => { out.push(r); each?.(r, out.length); give() }); give() } })
}
