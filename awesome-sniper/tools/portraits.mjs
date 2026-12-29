// Takes the dossier photographs inside the game: node tools/shot.mjs tools/portraits.mjs (dev server running)
import sharp from 'sharp'
export default async ({ page, ready }) => {
  await ready(); await page.evaluate(() => { game.frozen = true; document.getElementById('root').style.opacity = 0 })
  const jobs = [['cold', 'vip'], ['thunder', 'b'], ['guns', 'tube'], ['glass', 'foe'], ['light', 'vip']].filter(([id]) => !process.env.IDS || process.env.IDS.split(',').includes(id))
  for (const [id, who] of jobs) {
    await page.evaluate(async ([id, who]) => {
      await game.start(id, { seed: 5, fast: true }); game.fade = 0; const w = game.w, M = game.mission; game.skip(0.5)
      const m = who === 'vip' ? M.vip : who === 'b' ? M.vips.b : who === 'foe' ? (w.foe ?? M.foe ?? M.vip) : null, e = game.engine; Object.assign(w.env, { hour: 10.2, cover: 0.55, storm: 0, rain: 0, fog: 0, wet: 0, flash: 0, haze: 1 }); e.sky.jump(); if (m && id !== 'glass') { m.ride = null; m.hidden = false }
      const [px, pz] = [1420, -45], py = w.nav.ground(px, pz); window.pose = () => { let at, from; if (m) { if (id !== 'glass') { m.p = [px, py, pz]; m.halt?.(); m.act = 'idle'; m.stance = 'stand'; m.yaw = m.want = 2.3; m.hold = 'none'; m.look = [0, 0]; m.gaze = null; game.actors.update?.(1 / 60, e) } const X = m.solve().X, h = m.w.bodies[m.body].id.head * 3; at = [X[h], X[h + 1] + (id === 'glass' ? 0.02 : 0.03), X[h + 2]]; const y = m.yaw + (id === 'glass' ? 0.42 : id === 'thunder' ? -0.1 : -0.62), d = id === 'glass' ? 3.4 : 2.15; from = [at[0] + Math.sin(y) * d, at[1] + (id === 'glass' ? 0.06 : -0.22), at[2] - Math.cos(y) * d] } else { const c = w.marks[1].p; at = [c[0], c[1] + 0.35, c[2]]; from = [c[0] + 4.6, c[1] + 2.4, c[2] + 5] }
        const c = e.cam, d = at.map((v, i) => v - from[i]); c.position.set(...from); c.rotation.set(Math.atan2(d[1], Math.hypot(d[0], d[2])), Math.atan2(-d[0], -d[2]), 0, 'YXZ'); c.fov = m ? 19 : 40; e.scoped = false; e.aim = 3; e.post.view.fade = 0; game.sites.lamps(c.position, 0) }
      game.look = window.pose; for (let i = 0; i < 100; i++) game.draw(1 / 60)
    }, [id, who])
    const png = await page.screenshot({ clip: { x: 354, y: 0, width: 572, height: 720 } }); await sharp(png).resize(348, 438).webp({ quality: 82 }).toFile(`public/assets/faces/${id}.webp`); await sharp(png).resize(348, 438).toFile(`.shots/face_${id}.png`); console.log(id); await page.evaluate(() => { delete game.look })
  }
}
export const logs = true
