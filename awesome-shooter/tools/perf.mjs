// Time per frame on the real GPU, with every picture forced to finish. Run with `npm run perf` while the dev server is up.
// A bot plays each level from start to finish at default quality, 1280 x 720. Every 24th frame is drawn and timed, so the fights it
// really meets are what is measured. Each is drawn three times and the quickest counts, so other programs on the machine do not.
// LEVEL=<id> picks one level.
import { setup } from './sheet.mjs'
export const query = '?level=yard&still'
export const logs = true
const ids = process.env.LEVEL?.split(',') ?? ['narthex', 'slagworks', 'bellshaft', 'ossuary', 'engine']
export default async ({ page, ready }) => {
  await ready(); let worst = 0
  for (const id of ids) {
    const load = await page.evaluate(async (id) => { game.frozen = false; const t = performance.now(); await game.start(id); return performance.now() - t }, id)
    await setup(page)
    const r = await page.evaluate(async () => {
      const { Bot } = await import('/src/sim/bot.js'), gl = game.r.r.getContext(), px = new Uint8Array(4), w = game.w, p = w.player, b = new Bot(w, { skill: 'normal', seed: 2 }), F = []
      if (w.def.id !== 'narthex') { p.owned = [1, 2, 3, 4]; p.cur = 2; p.ammo = [0, Infinity, 24, 200, 24, 0, 0] }
      const t0 = performance.now(); game.audio.suspend()
      for (let f = 0; w.phase !== 'won' && w.time < 480 && performance.now() - t0 < 26000; f++) {
        const a = performance.now(); w.step(b.step()); w.step(b.step()); game.look.yaw = p.yaw; game.look.pitch = p.pitch
        if (w.phase === 'dead' && w.deadT > 1) w.respawn()
        const l = w.events; w.events = []; for (const e of l) game.r.event(e)
        const s = performance.now() - a
        if (f % 24) { if (f % 4 === 0) game.r.fx.update(1 / 15); continue }
        let full = 1e9, cpu = 1e9
        for (let k = 0; k < 3; k++) { const q = performance.now(), d = k ? 0 : 1 / 60; game.r.render(d, 1, game.look, d); const c = performance.now() - q; gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const e = performance.now() - q; if (e < full) { full = e; cpu = c } }
        F.push({ t: full + s, s, cpu, n: w.enemies.filter((e) => !e.dead).length, at: Math.round(w.time), calls: game.r.r.info.render.calls })
      }
      const by = [...F].sort((x, y) => x.t - y.t), at = (k) => by[Math.min(by.length - 1, Math.floor(by.length * k))], top = by.at(-1)
      return { time: Math.round(w.time), n: F.length, med: at(0.5).t, p95: at(0.95).t, p99: at(0.99).t, max: top.t, top, sim: [...F].sort((x, y) => x.s - y.s)[Math.floor(F.length * 0.99)].s, size: [gl.drawingBufferWidth, gl.drawingBufferHeight].join('x') }
    })
    worst = Math.max(worst, r.p99)
    console.log(`${r.p99 <= 16.7 ? 'ok  ' : 'SLOW'} ${id.padEnd(10)} median ${r.med.toFixed(1)}  95% ${r.p95.toFixed(1)}  99% ${r.p99.toFixed(1)}  worst ${r.max.toFixed(1)} ms (at ${r.top.at} s: rules ${r.top.s.toFixed(1)}, drawing calls ${r.top.cpu.toFixed(1)}, ${r.top.calls} calls, ${r.top.n} monsters) | rules 99% ${r.sim.toFixed(1)} ms | ${r.n} frames over ${r.time} s of play | ${r.size} | loads in ${(load / 1000).toFixed(1)} s`)
  }
  if (worst > 16.7) process.exitCode = 1
}
