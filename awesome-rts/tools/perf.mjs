// Frame rate and cost of the rules in the worst case that was promised: 400 units fighting in a blizzard, 1280 x 720, Medium.
// Run it alone: anything else on the computer spoils the numbers. npm run perf
export const logs = 1
export default async ({ page, ready, shot, wait }) => {
  await page.evaluate(() => localStorage.setItem('coldfront:settings', JSON.stringify({ quality: 'medium', master: 0 }))); await page.reload(); await ready()
  const run = async (name, n, sky, dist, fixed) => {
    await page.evaluate(async ([n, sky, dist, fixed]) => {
      const g = window.game, { makeUnit } = await import('/src/sim/units.js'), { plan } = await import('/src/sim/cells.js'); if (g.match) g.leave(); g.stop(); const { Match } = await import('/src/play/match.js')
      g.start(new Match({ map: 'hearths', seed: 3, mode: { k: 'yard', calm: 1 }, teams: [{ f: 'foundry', ally: 0 }, { f: 'bloom', ally: 1 }, { f: 'drift', ally: 0 }, { f: 'drift', ally: 1 }] })); const w = g.w, K = [['rifles', 'shield', 'halftrack', 'mortar', 'flamer'], ['nibblers', 'spitter', 'thornback', 'elder', 'sporecaster'], ['skier', 'axe', 'lancer', 'bowsled', 'mammoth'], ['axe', 'lancer', 'skier', 'bowsled', 'shaman']]
      for (let i = 0; i < n; i++) { const t = i % 4, k = i >> 2, side = t % 2 ? 1 : -1, u = makeUnit(w, K[t][k % 5], t, 160 + side * (24 + (k % 9) * 4), 218 + (Math.floor(k / 9) - 5) * 4.4 + (t > 1 ? 2 : 0), {}); u.hp = u.mhp *= 6 }
      if (sky) { plan(w, sky, 0, 900) } for (const t of [0, 1, 2, 3]) g.match.queue.push({ p: t, k: 'amove', ids: w.s.units.filter((u) => u.team === t && w.def(u).atk && w.def(u).role !== 'worker').map((u) => u.id), x: 160, z: 218 }); g.scene.fixedScale = fixed; g.scene.scaleNow = 1; g.scene.look(160, 222, dist, true)
    }, [n, sky, dist, fixed]); await wait(5000)
    const r = await page.evaluate(() => new Promise((ok) => {
      const g = window.game, m = g.match, F = [], S = [], step = m.step.bind(m); m.step = (q) => { const t = performance.now(); step(q); S.push(performance.now() - t) }; let last = performance.now(); const t0 = last
      const tick = (t) => { F.push(t - last); last = t; if (t - t0 < 7000) requestAnimationFrame(tick); else { F.shift(); const q = (l, k) => [...l].sort((a, b) => a - b)[Math.floor((l.length - 1) * k)], av = (l) => l.reduce((a, b) => a + b, 0) / l.length, I = g.scene.r.info.render; ok({ fps: 1000 / av(F), p95: q(F, 0.95), worst: Math.max(...F), sim: av(S), sim99: q(S, 0.99), units: g.w.s.units.length, scale: g.scene.scaleNow, sky: g.w.s.wx.k, size: `${g.scene.cw}x${g.scene.ch}`, tris: I.triangles, calls: I.calls }) } }; requestAnimationFrame(tick)
    })); console.log(`${name.padEnd(34)} ${r.fps.toFixed(1)} frames/s, 95 % under ${r.p95.toFixed(1)} ms, worst ${r.worst.toFixed(0)} ms | rules ${r.sim.toFixed(2)} ms a step, 99 % under ${r.sim99.toFixed(1)} | ${r.units} units, ${r.sky}, ${r.size}, picture scale ${r.scale.toFixed(2)}`); return r
  }
  const a = await run('400 fighting, blizzard, close', 400, 'blizzard', 52, true); await shot('perf1'); const b = await run('400 fighting, blizzard, far', 400, 'blizzard', 92, true); await shot('perf2'); await run('150 fighting, clear', 150, '', 52, true)
  const ok = [a, b].every((r) => r.fps > 58.5 && r.sim < 6); console.log(ok ? 'Within the targets (60 frames/s, rules under 6 ms a step)' : 'NOT within the targets (60 frames/s, rules under 6 ms a step)')
}
