// How long a picture takes at 1080p on every stage, how steady the game runs, and what a full rollback costs.
// npm run perf   Close other games first; anything else using the graphics chip shows up here.
import { enter, ff } from './util.mjs'
export default async ({ page, browser, wait }) => {
  // what this browser can show at all: a blank page, no game
  const blank = await browser.newPage(); await blank.goto('about:blank'); const top = await blank.evaluate(() => new Promise((ok) => { let n = 0, a; const f = (t) => { a ??= t; if (n++ === 120) ok(120000 / (t - a)); else requestAnimationFrame(f) }; requestAnimationFrame(f) })); await blank.close(); console.log(`this browser shows ${top.toFixed(1)} pictures a second at best`)
  await page.setViewportSize({ width: 1920, height: 1080 }); await wait(500); const rows = []
  for (const [stage, ids] of [['harbour', ['mako', 'bruna']], ['opera', ['bruna', 'tock']], ['marsh', ['wick', 'sable']], ['rink', ['zuzu', 'mako']], ['court', ['sable', 'zuzu']], ['clock', ['tock', 'wick']]]) {
    await enter(page, { ids, stage, seed: 5, cpu: 8 }); await ff(page, 200); await wait(200)
    const r = await page.evaluate(async () => {
      const g = window.game, gaps = [], cpu = []; g.perf.worst = 0
      // as played: the gap between pictures, and the processor's share of each
      await new Promise((ok) => { let last = 0, n = 0; const beat = g.beat.bind(g); g.beat = (t, b) => { const a = performance.now(); beat(t, b); cpu.push(performance.now() - a) }; const f = (t) => { if (last) gaps.push(t - last); last = t; if (++n < 180) requestAnimationFrame(f); else { delete g.beat; ok() } }; requestAnimationFrame(f) })
      // drawing flat out, waiting for the graphics chip each time
      const gl = g.engine.r.getContext(), px = new Uint8Array(4), full = []; for (let i = 0; i < 70; i++) { const a = performance.now(); g.frame(); g.view.draw(performance.now() / 1000); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i > 9) full.push(performance.now() - a) }
      // the worst a rollback can ask for: go back eight frames and play them again, inside one picture
      const w = g.session.w, back = w.save(), roll = []; for (let b = 0; b < 40; b++) { const a = performance.now(); for (let i = 0; i < 20; i++) { w.load(back); for (let k = 0; k < 8; k++) { w.step((i * 7 + k) & 0xff, (i * 13 + k + b) & 0xff); w.save() } } roll.push((performance.now() - a) / 20) } /* the clock is coarse, so time twenty at once */ w.load(back)
      const at = (l, p) => l.sort((x, y) => x - y)[Math.min(l.length - 1, Math.floor(l.length * p))]; return { fps: 1000 / (gaps.reduce((x, y) => x + y, 0) / gaps.length), late: gaps.filter((x) => x > 25).length, cpu: at(cpu, 0.5), cpu99: at(cpu, 0.99), full: at(full, 0.5), full95: at(full, 0.95), roll: at(roll, 0.5), roll99: at(roll, 0.99), calls: g.engine.r.info.render.calls }
    }); rows.push(r); const f = (x) => x.toFixed(1).padStart(6)
    console.log(stage.padEnd(8), `${f(r.fps)} fps, ${r.late} late of 180 |  processor ${f(r.cpu)} ms, worst ${f(r.cpu99)} |  whole picture ${f(r.full)} ms, slow ones ${f(r.full95)} |  8-frame rollback ${r.roll.toFixed(2)} ms, worst ${r.roll99.toFixed(2)}`)
  }
  const bad = rows.filter((r) => r.fps < Math.min(60, top) * 0.985 || r.late > 2 || r.full95 > 16.6 || r.roll99 > 4).length; console.log(bad ? `${bad} stage(s) miss the target` : 'every stage keeps up at 1080p, and a full rollback costs under 4 ms')
}
