// Plays levels without a screen. node scripts/autoplay.js [level|all] [--seeds=3] [--skill=normal] [--diff=normal] [-v]
import { fork } from 'node:child_process'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { Bot } from '../src/sim/bot.js'
import { World } from '../src/sim/world.js'
import { LEVELS } from '../src/levels/index.js'

const arg = (k, d) => process.argv.find((a) => a.startsWith('--' + k + '='))?.split('=')[1] ?? d, verbose = process.argv.includes('-v')
// What a player who found the main weapons, but no secrets, brings along.
export const gearFor = (n) => { const own = [1, ...[2, 3, 4, 5, 6].slice(0, n)], max = [0, Infinity, 24, 220, 24, 16, 4]; return n ? { owned: own, ammo: max.map((m, i) => (i === 1 ? Infinity : own.includes(i) ? Math.round(m * 0.6) : 0)), hp: 100, armor: 25, cur: 2, last: 1 } : null }
function play({ level, seed, skill, diff, limit = 1100 }) {
  const n = LEVELS.findIndex((l) => l.id === level), w = new World({ level: LEVELS[n], seed, difficulty: diff, gear: gearFor(n) }), b = new Bot(w, { skill, seed }), t0 = performance.now(), dead = {}, by = {}, jams = []; let mark = '', markT = 0
  while (w.phase !== 'won' && w.time < limit && b.stuck.length < 4) {
    w.step(b.step())
    // A minute without a kill, a goal or a wound given: it is not going anywhere, so stop early.
    if (w.tick % 240 === 0) { const m = [w.stats.kills, b.goals.length, w.stats.deaths, w.enemies.reduce((s, e) => s + (e.def.boss ? Math.round(e.hp) : 0), 0)].join(); if (m !== mark) { mark = m; markT = w.time } else if (w.time - markT > 60) break }
    // Monsters that walk on the spot for three seconds.
    if (w.tick % 12 === 0) for (const e of w.enemies) { if (e.dead || !e.awake || e.def.fly || e.def.fixed) continue; const q = e.wasAt, go = Math.hypot(...(e.want ?? [0, 0])) > 2; if (q && go && Math.hypot(e.pos[0] - q[0], e.pos[2] - q[2]) < 0.4) { e.still = (e.still ?? 0) + 0.1; if (e.still > 3 && !e.told) { e.told = true; jams.push(`${e.type} at ${e.pos.map((v) => v.toFixed(1))}`) } } else { e.wasAt = [...e.pos]; e.still = 0 } }
    for (const e of w.events) { if (e.type_ === 'die') dead[e.by] = (dead[e.by] ?? 0) + 1; if (e.type_ === 'hurt') by[e.kind] = Math.round((by[e.kind] ?? 0) + e.amount) }
    w.events.length = 0
    if (w.phase === 'dead' && w.deadT > 1.5) w.respawn()
  }
  return { level, seed, won: w.phase === 'won', time: Math.round(w.time), deaths: w.stats.deaths, dead, by, kills: w.stats.kills, infight: w.stats.infight, execs: w.stats.execs, secrets: w.stats.secrets, taken: Math.round(w.stats.taken), dry: Math.round(b.dry), jams, stuck: b.stuck, log: b.log, goal: b.goals[0], pos: w.player.pos.map((v) => +v.toFixed(1)), ms: Math.round(performance.now() - t0) }
}
if (process.send) process.on('message', (m) => { try { process.send(play(m)) } catch (e) { process.send({ ...m, error: e.stack }) } })
else {
  const only = process.argv[2] && !process.argv[2].startsWith('-') && process.argv[2] !== 'all' ? process.argv[2].split(',') : LEVELS.map((l) => l.id), seeds = +arg('seeds', 3), jobs = only.flatMap((level) => Array.from({ length: seeds }, (_, i) => ({ level, seed: i + 1, skill: arg('skill', 'normal'), diff: arg('diff', 'normal'), limit: +arg('limit', 1100) }))), out = []
  // Leave some of the machine free.
  const n = Math.min(jobs.length, Math.max(1, Math.floor(os.cpus().length * 0.6)))
  await Promise.all(Array.from({ length: n }, () => new Promise((ok) => { const c = fork(fileURLToPath(import.meta.url)), next = () => { const j = jobs.shift(); if (j) c.send(j); else { c.kill(); ok() } }; c.on('message', (r) => { out.push(r); next() }); next() })))
  let bad = 0
  for (const id of only) {
    const l = LEVELS.find((x) => x.id === id), R = out.filter((r) => r.level === id).sort((a, b) => a.seed - b.seed), avg = (k) => R.reduce((s, r) => s + (r[k] ?? 0), 0) / R.length
    const ok = R.every((r) => r.won); bad += ok ? 0 : 1
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${l.name}: ${R.map((r) => (r.error ? 'error' : `${Math.floor(r.time / 60)}:${String(r.time % 60).padStart(2, '0')}${r.won ? '' : ' unfinished'}`)).join(', ')} | deaths ${R.map((r) => r.deaths).join('/')} | kills ${Math.round(avg('kills'))} (infighting ${Math.round(avg('infight'))}, finishers ${Math.round(avg('execs'))}) | damage taken ${Math.round(avg('taken'))} | s without ammo ${Math.round(avg('dry'))}`)
    for (const r of R) { if (r.error) console.log(r.error); if (r.jams?.length) console.log(`     seed ${r.seed}: walking on the spot: ${r.jams.join('; ')}`); if (!r.won && !r.error) console.log(`     seed ${r.seed} stopped at goal ${r.goal}, position ${r.pos}, stuck ${JSON.stringify(r.stuck)}`); if (verbose) console.log(`     seed ${r.seed}: ${r.log.map(([g, t]) => g + ' ' + t).join(', ')}\n       killed by ${JSON.stringify(r.dead)}, hurt by ${JSON.stringify(r.by)}, ${r.ms} ms${r.stuck.length ? ', stuck ' + JSON.stringify(r.stuck) : ''}`) }
  }
  process.exit(bad ? 1 : 0)
}
