// Contact sheets for checking poses by eye: SHEET=mako:moves node tools/shot.mjs tools/sheet.mjs
import fs from 'node:fs'
export const query = '?lab'
export default async ({ page }) => {
  await page.waitForFunction(() => window.lab, null, { timeout: 30000 })
  for (const job of (process.env.SHEET ?? 'mako:states').split(',')) { const [id, what, names, box, cols, k] = job.split(':'); const url = await page.evaluate(({ id, what, names, box, cols, k }) => { const cells = what === 'states' ? lab.stateCells() : what === 'pals' ? [0, 1, 2, 3].map((pal) => ({ m: 'idle', t: 0, pal })) : lab.moveCells(id, names ? names.split('+').map((n) => n.replace('*', '+')) : null); const z = Number(k || 0.62); return lab.sheet({ id, cells, cols: Number(cols || 8), k: z, w: 200 * (z / 0.62), h: 190 * (z / 0.62), boxes: !!box }) }, { id, what, names, box, cols, k }); const f = `.shots/${id}_${what}.png`; fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); console.log(f) }
}
