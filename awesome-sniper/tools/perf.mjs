// Time per frame on the real GPU with every picture forced to finish: `npm run perf`, alone, with the dev server running.
// Medium quality, 1280 x 720, no resolution scaling. In each contract: walking and looking round, looking through the scope at the site, and the minutes after a shot.
// Each picture is drawn twice and the quicker one counts, so other programs do not. IDS=cold,light picks contracts, QUALITY=high another quality.
const IDS = process.env.IDS?.split(',') ?? ['range', 'cold', 'thunder', 'guns', 'glass', 'light'], Q = process.env.QUALITY ?? 'medium'
export const logs = true
export default async ({ page, ready }) => {
  await ready(); await page.evaluate(async (q) => { localStorage.clear(); game.save.opt.quality = q; game.save.opt.adaptive = false; game.save.opt.bulletCam = 'off'; window.gl = game.engine.r.getContext(); game.engine.fixed = true }, Q); let worst = 0
  for (const id of IDS) for (const scene of ['walking', 'scope', 'alarm']) {
    const r = await page.evaluate(async ([id, scene]) => {
      if (scene === 'walking') { game.frozen = false; await game.start(id, { seed: 3, fast: false }); game.frozen = true; game.fade = 0 } const w = game.w, P = w.player, e = game.engine, px = new Uint8Array(4), F = [], site = game.plan(id).at ?? w.plots.plates.plates.at(-1).c.filter((_, i) => i !== 1), face = (p, y) => { const E = P.eye(); P.S.yaw = Math.atan2(p[0] - E[0], -(p[1] - E[2])); P.S.pitch = Math.atan2(y - E[1], Math.hypot(p[0] - E[0], p[1] - E[2])) }, top = w.T.height(...site) + 2
      if (scene === 'scope') { if (game.hide && id !== 'range') { P.S.p[0] = game.hide.at[0]; P.S.p[2] = game.hide.at[1]; P.S.p[1] = w.nav.ground(...game.hide.at) } P.stanceTo('prone'); game.auto = () => ({}); game.skip(3); face(site, top); P.scoped = true; P.G.power = 12 } if (scene === 'alarm') { face(site, top); w.fire(); game.skip(8); P.scoped = false }
      const yaw = P.S.yaw; e.r.setAnimationLoop?.(null); for (let i = 0; i < 260; i++) {
        if (scene === 'walking') { game.auto = () => ({ mz: 1, run: false }); P.S.yaw = yaw + Math.sin(i / 60) * 1.5 } else { P.S.yaw = yaw + Math.sin(i / 50) * (scene === 'scope' ? 0.06 : 0.9); if (scene === 'scope') P.G.power = 12 + 9 * Math.sin(i / 40) }
        const t0 = performance.now(); game.draw(1 / 60); const c = performance.now() - t0; gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); let t = performance.now() - t0; if (i < 20) continue; const t1 = performance.now(); e.render(0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const again = performance.now() - t1; F.push({ t: Math.min(t, again + Math.max(0, c - (e.cpu ?? 0))), raw: t, c }) }
      const by = (k) => F.map((f) => f[k]).sort((a, b) => a - b), at = (L, q) => L[Math.min(L.length - 1, Math.floor(L.length * q))], T = by('t'), R = by('raw'), C = by('c'); return { med: at(T, 0.5), p95: at(T, 0.95), p99: at(T, 0.99), raw99: at(R, 0.99), cpu: at(C, 0.99), size: `${gl.drawingBufferWidth} x ${gl.drawingBufferHeight}`, people: w.people.length, tris: Math.round(e.r.info.render.triangles / 1e3), calls: e.r.info.render.calls, scoped: e.scoped }
    }, [id, scene]); worst = Math.max(worst, r.p99); console.log(`${r.p99 <= 16.7 ? 'ok  ' : 'SLOW'} ${id.padEnd(8)}${scene.padEnd(8)} median ${r.med.toFixed(1)}  95% ${r.p95.toFixed(1)}  99% ${r.p99.toFixed(1)} ms (single pass ${r.raw99.toFixed(1)}, rules and drawing calls ${r.cpu.toFixed(1)}) | ${r.calls} calls, ${r.tris}k triangles, ${r.people} people${r.scoped ? ', scoped' : ''} | ${r.size}`)
  }
  if (worst > 16.7) { process.exitCode = 1; console.log(`the slowest 1 % takes ${worst.toFixed(1)} ms`) }
}
