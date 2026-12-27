// A sheet of views through one level. LEVEL=<id> node tools/shot.mjs tools/tour.mjs. Views come from the level's `views`.
import { sheet, setup } from './sheet.mjs'
const id = process.env.LEVEL ?? 'narthex', pick = process.env.PICK?.split(',').map(Number), foes = process.env.FOES === '1'
export const query = `?level=${id}&still`
export default async ({ page, browser, ready }) => {
  await ready(); await setup(page)
  const views = await page.evaluate(() => game.w.def.views ?? []), out = []
  await page.evaluate((foes) => { T.hide(); game.w.player.god = true; if (!foes) game.w.enemies = [] }, foes)
  for (const [i, v] of views.entries()) {
    if (pick && !pick.includes(i)) continue
    await page.evaluate(([x, y, z, yaw, pitch]) => { game.w.level.arenas.forEach((a) => { a.state = 2 }); T.at(x, y, z, yaw, pitch); game.w.player.launched = 9; for (let k = 0; k < 40; k++) game.r.render(1 / 60, 1, game.look, 1 / 60) }, v)
    out.push([`${i}  ${v.slice(0, 3)}`, await page.screenshot()])
  }
  await sheet(browser, 'tour-' + id + (process.env.TAG ?? ''), out, { cols: pick ? 2 : 4, w: pick ? 900 : 480, h: pick ? 506 : 270 })
}
