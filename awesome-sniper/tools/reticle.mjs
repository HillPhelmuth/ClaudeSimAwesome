// Is a mil in the glass a mil in the world? Hangs a white disc at an exact angle off the line of sight and finds the reticle's own tick on it, at every power: `npm run reticle`.
import fs from 'node:fs'
import sharp from 'sharp'
export const logs = true
export default async ({ page, ready }) => {
  await ready(); await page.evaluate(async () => {
    game.frozen = true; await game.start('guns', { seed: 5, fast: true, hide: 0 }); game.fade = 0; const e = game.engine, P = game.w.player; game.w.env.haze = 0; game.w.env.tempC = -5; /* no heat shimmer */ P.stanceTo('prone'); game.skip(3)
    const M = e.sky.mesh.constructor, SM = e.sky.mat.constructor; window.mark = new M(e.sky.mesh.geometry, new SM({ depthTest: false, uniforms: { up: { value: 1 } }, vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform float up; void main(){ gl_FragColor = vec4(vec3(up), 1.0); }' })); mark.frustumCulled = false; mark.renderOrder = 1000; mark.matrixAutoUpdate = false
    // fixed to whichever camera draws it, `turn` to the right of its middle
    mark.onBeforeRender = (r, s, cam) => { const D = 300; mark.matrixWorld.makeScale(mark.size, mark.size, mark.size).setPosition(Math.sin(mark.turn) * D, 0, -Math.cos(mark.turn) * D).premultiply(cam.matrixWorld) }
    e.scene.add(mark)
  })
  fs.mkdirSync('.shots', { recursive: true }); let bad = 0
  for (const unit of ['mil', 'moa']) for (const power of [5, 8, 12, 18, 25]) {
    const N = unit === 'mil' ? (power > 20 ? 2 : 5) : 10, u = unit === 'mil' ? 0.001 : Math.PI / 10800
    const o = await page.evaluate(([power, unit, a]) => {
      const P = game.w.player, e = game.engine; game.pack.scope = unit; P.scoped = true; P.G.power = power; P.G.focus = 5000; mark.turn = a; mark.size = 300 * 0.0009; const bare = () => { for (const c of e.scene.children) c.visible = c === mark || c.isLight }; let L
      for (let i = 0; i < 60; i++) { bare(); mark.material.uniforms.up.value = 2.5 / e.post.exposure; game.draw(); L = e.lens.s } return { fov: L.fov, radius: L.radius, shift: [...L.shift] }
    }, [power, unit, N * u])
    const png = await page.screenshot(), { data, info } = await sharp(png).greyscale().raw().toBuffer({ resolveWithObject: true }), W = info.width, H = info.height, perRad = (o.radius * H) / (o.fov / 2), px = N * u * perRad, cx = W / 2 + o.shift[0] * H, cy = H / 2 - o.shift[1] * H, at = cx + px, r = 0.0009 * perRad, v = (x, y) => data[y * W + x]
    // the disc: its left and right edges, taken well above and below the horizontal line so that no tick is in the way
    const edges = []; for (const f of [-0.75, -0.65, 0.65, 0.75]) { const y = Math.round(cy + f * r), row = []; for (let x = Math.round(at - r * 1.6); x <= at + r * 1.6; x++) row.push([x, v(x, y)]); const lim = (Math.max(...row.map((c) => c[1])) + Math.min(...row.map((c) => c[1]))) / 2, on = row.filter((c) => c[1] > lim); if (on.length) edges.push((on[0][0] + on.at(-1)[0]) / 2) }
    // the tick: only the long ones reach this far from the line
    const cols = [], [ka, kb] = (unit === 'mil' ? [0.17, 0.22] : [0.5, 0.8]).map((f) => f * u * perRad), y0 = Math.max(2, Math.floor(kb)), ya = Math.min(y0, Math.max(2, Math.ceil(ka))); for (let x = Math.round(at - r * 0.45); x <= at + r * 0.45; x++) { let s = 0, m = 0; for (const g of [-1, 1]) for (let k = ya; k <= y0; k++) { s += 255 - v(x, Math.round(cy + g * k)); m++ } cols.push([x, s / m]) }
    const lo = Math.min(...cols.map((c) => c[1])), hi = Math.max(...cols.map((c) => c[1])), T = cols.filter((c) => c[1] > lo + (hi - lo) * 0.5), best = T.sort((a, b) => Math.abs(a[0] - at) - Math.abs(b[0] - at)).slice(0, 5), tick = best.reduce((s, c) => s + c[0] * (c[1] - lo), 0) / best.reduce((s, c) => s + c[1] - lo, 0), mid = edges.reduce((s, x) => s + x, 0) / edges.length
    const off = (mid - tick) / (u * perRad), one = 1 / (u * perRad), ok = edges.length > 2 && Math.abs(off) <= one * 1.05; if (!ok) bad++
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${power}x, disc at ${N} ${unit}: its tick is ${Math.abs(off).toFixed(3)} ${unit} beside it (one pixel is ${one.toFixed(3)} ${unit})${process.env.TALK ? ` expected ${at.toFixed(1)}, disc ${mid.toFixed(1)}, tick ${tick.toFixed(1)}, r ${r.toFixed(1)}` : ''}`)
    await sharp(png).extract({ left: Math.round(at) - 60, top: Math.round(cy) - 45, width: 120, height: 90 }).toFile(`.shots/reticle_${unit}${power}.png`)
  }
  if (bad) throw new Error(`${bad} readings are off`)
}
