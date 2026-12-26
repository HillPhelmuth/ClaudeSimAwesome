// A beginner on the arrow keys in real Chrome: late, clumsy presses. First with pedals copied from a real first attempt, then with the throttle simply held. `npm run keys`, with the dev server running.
export const logs = true
const PEDALS = { t: [[-9, 1], [7.15, 0], [7.36, 1], [10.55, 0], [10.69, 1], [10.98, 0], [11.18, 1], [14.74, 0], [17.74, 1]], b: [[-9, 0], [14.81, 1], [16.22, 0], [16.83, 1], [17.74, 0]] }
export default async ({ page, ready, shot, wait }) => {
  await ready(); await wait(300); let bad = 0; const G = (f, a) => page.evaluate(f, a), check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) { bad++; process.exitCode = 1 } }
  const drive = async (name, pedals, until, shots) => {
    await G((pedals) => {
      game.go({ mode: 'race', car: 'coupe', rivals: 4, grid: 4, laps: 1, weather: 'clear', hour: 16.5, clock: 1, seed: 3, level: 0.915, rivalCars: 'both' }); clearInterval(window.__t); const held = {}, press = (k, on) => { if (!!held[k] === !!on) return; held[k] = on; window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: k, bubbles: true })) }, at = (l, t) => l.reduce((v, [a, b]) => (t >= a ? b : v), 0), q = [], S = (window.__s = { off: 0, worst: 0, log: [], esc: 0, fps: 0, n: 0 }); let key = 0, last = 0, seen = -9
      window.__t = setInterval(() => {
        const R = game.race, c = game.me, T = game.track, t = R.time, v = c.speed, look = 9 + v * 0.85, p = T.point(T.wrap(c.s + look), T.raceOffset(T.wrap(c.s + look)) * 0.75), dx = p[0] - c.p[0], dz = p[2] - c.p[2], err = Math.atan2(dx * c.L[0] + dz * c.L[2], dx * c.F[0] + dz * c.F[2]) - Math.atan2(c.vx, Math.max(2, c.vz)), now = performance.now(); q.push([now, (err * v) / (look * 0.5) - c.w[1]]); let aim = 0; while (q.length && now - q[0][0] > 215) aim = q.shift()[1]
        if (now - last > 70 && q.length) { const k = aim > 0.16 ? 1 : aim < -0.16 ? -1 : 0; if (k !== key) { key = k; last = now } } press('ArrowLeft', key === 1); press('ArrowRight', key === -1); press('ArrowUp', pedals ? at(pedals.t, t) : 1); press('ArrowDown', pedals ? at(pedals.b, t) : 0)
        if (t > 0) { S.n++; const e = T.half(c.s, Math.sign(c.d)); if (Math.abs(c.d) > e + 0.6) S.off += 0.016; if (v > 4 && c.vz > 0) S.worst = Math.max(S.worst, Math.abs(Math.atan2(c.vx, c.vz)) * 57.3); if (c.escOn) S.esc += 0.016; if (t - seen > 0.5) { seen = t; S.log.push(`${t.toFixed(1)}s ${(v * 3.6) | 0} km/h d ${c.d.toFixed(1)}/${e.toFixed(1)} ${'R-L'[key + 1]} yaw ${c.w[1].toFixed(2)} help ${(c.helpBrake ?? 0).toFixed(1)}`) } }
      }, 16)
    }, pedals)
    for (const [t, f] of shots) { await page.waitForFunction((t) => game.race.time >= t, t, { timeout: 60000, polling: 30 }); await shot(f) } await page.waitForFunction((t) => game.race.time >= t || game.state.mode !== 'race', until, { timeout: 100000 })
    const r = await G(() => { const c = game.me; return { off: window.__s.off, worst: window.__s.worst, esc: window.__s.esc, run: c.run | 0, dents: c.damage.dents.length, lost: Object.values(c.damage.off ?? {}).filter(Boolean).length, dead: c.damage.dead, log: window.__s.log } }); if (process.env.LOG) console.log(r.log.join('\n'))
    check(r.off < 1.5 && !r.dead, `${name}: off the road ${r.off.toFixed(1)} s`); check(r.worst < 30, `${name}: worst slide ${r.worst.toFixed(0)} degrees, stability control on ${r.esc.toFixed(1)} s, ${r.run} m driven, ${r.dents} dents`)
  }
  await drive('copied pedals', PEDALS, 24, [[9.7, 'keys_1'], [14.3, 'keys_2'], [15.5, 'keys_3'], [16.6, 'keys_4'], [18, 'keys_5']]); await drive('throttle held', null, 60, [[12, 'keys_6'], [30, 'keys_7'], [45, 'keys_8']])
  await G(() => clearInterval(window.__t)); if (bad) throw new Error(`${bad} checks failed`)
}
