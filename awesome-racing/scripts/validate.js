// A robot laps a track. Usage: node scripts/validate.js [track] [car] [wet]. With no arguments it runs every combination at once, one process each.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'

const [, , id, carId, wet] = process.argv
if (!id) {
  const jobs = []; for (const t of ['laguna', 'bigsur']) if (fs.existsSync(`public/assets/${t}.bin`)) for (const c of ['supercar', 'coupe']) if (fs.existsSync(`public/assets/cars/${c}.json`)) for (const w of ['dry', 'wet']) jobs.push([t, c, w])
  let bad = 0; const run = async () => { while (jobs.length) { const j = jobs.shift(); await new Promise((r) => { const p = spawn(process.execPath, [import.meta.filename, ...j], { stdio: 'inherit' }); p.on('exit', (c) => { bad += c ? 1 : 0; r() }) }) } }
  await Promise.all(Array.from({ length: Math.min(6, os.cpus().length - 2) }, run)); process.exit(bad ? 1 : 0)
}
const { load, spec } = await import('../tests/helpers.js'), { CarSim, STEP } = await import('../src/sim/car.js'), { Driver } = await import('../src/sim/driver.js'), { Solids } = await import('../src/world/solids.js'), { hitWalls } = await import('../src/sim/collide.js')
const T = load(id), solids = new Solids(T), rain = wet === 'wet', env = { damage: 1, rain: rain ? 0.6 : 0, wetness: () => (rain ? 0.85 : 0), depth: () => (rain ? 0.25 : 0) }, c = new CarSim(spec(carId, { tyre: rain ? 'wet' : 'sport' }), T, env), D = new Driver(c), from = T.loop ? T.start : 8, goal = T.loop ? T.n * 2 : T.n - 40
c.place(from, T.loop ? 0 : -1.8); let run = 0, last = c.s, t = 0, lap0 = 0, top = 0, off = 0, hits = 0, low = 0; const trace = []; const t0 = performance.now()
while (run < goal && t < 600) { c.step(D.step(STEP)); hitWalls(c, solids); t += STEP; let ds = c.s - last; if (T.loop) { if (ds > T.n / 2) ds -= T.n; if (ds < -T.n / 2) ds += T.n } last = c.s; run += ds; top = Math.max(top, c.speed); if (Math.abs(c.d) > T.half(c.s, c.d > 0 ? 1 : -1) + 0.6) off += STEP; low = Math.max(low, c.track.height(c.p[0], c.p[2], c.s) - c.p[1]); for (const e of c.events) if (e.k === 'crash') { hits++; if (process.env.TRACE) console.log('hit', c.s.toFixed(0), c.d.toFixed(1), e.v.toFixed(1)) } c.events.length = 0; if (T.loop && run >= T.n && !lap0) lap0 = t; if (process.env.TRACE && Math.floor(t * 2) !== Math.floor((t - STEP) * 2)) trace.push([c.s | 0, +(c.speed * 3.6).toFixed(0), +c.d.toFixed(1), +T.raceOffset(c.s).toFixed(1), c.gear, +(Math.atan2(c.vx, Math.max(c.vz, 4)) * 57.3).toFixed(0), +c.wheels[0].slip.toFixed(1), +c.wheels[2].slip.toFixed(1)].join(' ')) }
const lap = T.loop ? t - lap0 : t, done = run >= goal, ok = done && low < 0.25 && off < (rain ? 14 : 8) && hits < 3
if (process.env.TRACE) console.log(trace.join('\n'))
console.log(`${ok ? 'ok  ' : 'FAIL'} ${id.padEnd(7)} ${carId.padEnd(8)} ${wet ?? 'dry'}  ${done ? `${Math.floor(lap / 60)}:${(lap % 60).toFixed(2).padStart(5, '0')}` : `stopped after ${run.toFixed(0)} m`}  top ${(top * 3.6).toFixed(0)} km/h  off road ${off.toFixed(1)} s  hits ${hits}  tyre ${c.wheels.map((w) => w.temp.toFixed(0)).join('/')}°C  disc ${c.wheels[0].disc.toFixed(0)}°C  wear ${(c.wheels[2].wear * 100).toFixed(1)}%  ${((t * 1000) / (performance.now() - t0)).toFixed(0)}x real time`)
process.exit(ok ? 0 : 1)
