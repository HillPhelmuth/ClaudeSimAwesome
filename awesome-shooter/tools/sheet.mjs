// Puts several screenshots on one sheet, so a whole set can be judged at a glance.
import path from 'node:path'
export async function sheet(browser, name, shots, { cols = 3, w = 640, h = 360 } = {}) {
  const pg = await browser.newPage({ viewport: { width: cols * w, height: Math.ceil(shots.length / cols) * h } })
  await pg.setContent(`<body style="margin:0;background:#222;display:grid;grid-template-columns:repeat(${cols},${w}px);font:600 16px Segoe UI;color:#fff">${shots.map(([t, b]) => `<div style="position:relative;height:${h}px"><img src="data:image/png;base64,${b.toString('base64')}" style="width:${w}px;height:${h}px;object-fit:cover;display:block"><span style="position:absolute;left:6px;top:4px;background:#000a;padding:1px 6px">${t}</span></div>`).join('')}</body>`)
  await pg.waitForTimeout(120); await pg.screenshot({ path: path.join('.shots', name + '.png') }); await pg.close()
}
// Runs in the page: freeze the clock and let the script drive the rules by hand.
export const setup = (page) => page.evaluate(() => {
  game.frozen = true; const w = game.w
  window.T = {
    w, run(s, cmd = {}, each) { const n = Math.round(s * 60); for (let i = 0; i < n; i++) { const c = { mx: 0, mz: 0, yaw: game.look.yaw, pitch: game.look.pitch, ...cmd }; each?.(i); for (let k = 0; k < 2; k++) { game.w.step(k ? { ...c, jumpP: false, dashP: false, hookP: false, kickP: false, fireP: false, altP: false } : c) } game.drain(); game.r.render(1 / 60, 1, game.look, 1 / 60); if (!cmd.hold) { cmd = { ...cmd, fire: cmd.auto, jumpP: false, dashP: false, hookP: false, kickP: false, fireP: false, altP: false } } } game.refresh() },
    at(x, y, z, yaw = 0, pitch = 0) { const p = game.w.player; p.pos = [x, y, z]; p.prev = [x, y, z]; p.vel = [0, 0, 0]; game.look.yaw = yaw; game.look.pitch = pitch; game.r.eyeY = y + 1.58 },
    arm(i, ammo = 99) { const p = game.w.player; p.owned = [1, 2, 3, 4, 5, 6]; p.cur = i; p.ammo = [0, Infinity, ammo, ammo, ammo, ammo, ammo]; p.cd.fill(0); p.swapT = 0; game.r.hands.drop = 0 },
    clear() { game.w.enemies = []; game.w.shots = []; game.w.drops = []; const f = game.r.fx; f.parts = []; f.gibs = []; f.bodies = []; f.lines = []; f.flashes = []; f.rings = []; f.shake = 0 },
    dummy(t, x, y, z, o = {}) { const e = game.w.add(t, [x, y, z], { yaw: Math.PI, awake: true, ...o }); e.stun = 99; return e }, hide(v = true) { game.r.noHands = v; document.querySelector('.hud').style.display = v ? 'none' : '' },
  }
})
