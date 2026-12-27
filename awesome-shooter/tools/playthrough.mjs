// A short session with real clicks and keys: menus, a fight, a death, the map, settings that survive a reload, an exit, and a pretend gamepad.
// Usage: npm run playthrough (the dev server has to be running). The script reads the game's state, but only acts through input,
// apart from three shortcuts that are marked below.
import { sheet } from './sheet.mjs'

const say = [], ok = (n, v, more = '') => { say.push(!!v); console.log(`${v ? 'ok  ' : 'FAIL'} ${n}${more !== '' ? ' (' + more + ')' : ''}`) }
export default async ({ page, browser, ready, wait }) => {
  const S = (f, a) => page.evaluate(f, a), shots = [], snap = async (n) => shots.push([n, await page.screenshot()]), until = (f, ms = 8000, a) => page.waitForFunction(f, a, { timeout: ms }).then(() => true, () => false)
  await ready(); await S(() => localStorage.clear()); await page.reload(); await ready()
  // --- menus, by keyboard
  ok('title is up, New game has the focus', await S(() => document.activeElement.textContent === 'New game'))
  await page.keyboard.press('ArrowDown'); ok('arrow down moves to Levels', await S(() => document.activeElement.textContent === 'Levels'))
  await page.keyboard.press('Enter'); await wait(150); ok('only the first level is open', await S(() => document.querySelectorAll('.level:not(:disabled)').length === 1))
  await page.keyboard.press('Escape'); await wait(100); ok('Escape goes back', await S(() => !!document.querySelector('.title')))
  await page.click('text=New game'); await page.click('.diffs button:has-text("Normal")')
  ok('level 1 starts', await until(() => game.state.mode === 'play' && game.w.def.id === 'narthex', 20000))
  await wait(300); const locked = await S(() => document.pointerLockElement === game.canvas); ok('the mouse is captured, or steers without it', locked || await S(() => game.input.noLock), locked ? 'captured' : 'without')
  // --- moving
  const pos = () => S(() => [...game.w.player.pos]), far = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2])
  let a = await pos(); await page.keyboard.down('w'); await wait(500); let b = await pos(); await page.keyboard.up('w'); ok('W runs', far(a, b) > 3.5, far(a, b).toFixed(1) + ' m in half a second')
  await page.keyboard.press('Space'); await wait(120); await page.keyboard.press('Space'); await wait(120); ok('Space twice leaves the ground', (await pos())[1] > a[1] + 0.8)
  await wait(800); a = await pos(); await page.keyboard.down('s'); await page.keyboard.press('Shift'); await wait(260); b = await pos(); await page.keyboard.up('s'); ok('Shift dashes', far(a, b) > 5, far(a, b).toFixed(1) + ' m')
  // --- fighting: turn with real mouse moves until the nearest monster is in the middle, hold the button
  let mx = 640, my = 360; await page.mouse.move(mx, my)
  const aim = async () => {
    const t = await S(() => { const w = game.w, e = w.player.eye(), q = w.enemies.filter((x) => !x.dead && !x.ghost && x.spawnT <= 0 && w.coll.lineClear(e, [x.pos[0], x.pos[1] + x.h * 0.7, x.pos[2]])).sort((m, n) => Math.hypot(m.pos[0] - e[0], m.pos[2] - e[2]) - Math.hypot(n.pos[0] - e[0], n.pos[2] - e[2]))[0]; if (!q) return null; const d = [q.pos[0] - e[0], q.pos[1] + q.h * 0.7 - e[1], q.pos[2] - e[2]], y = Math.atan2(-d[0], -d[2]) - game.look.yaw; return [Math.atan2(Math.sin(y), Math.cos(y)), Math.atan2(d[1], Math.hypot(d[0], d[2])) - game.look.pitch] })
    if (!t) return false
    const k = 0.0021; let dx = -t[0] / k, dy = -t[1] / k
    // Without capture the pointer has to stay inside the window.
    if (Math.abs(dx) > 300) dx = Math.sign(dx) * 300
    if (mx + dx < 20 || mx + dx > 1260 || my + dy < 20 || my + dy > 700) { await S(() => { game.input.enabled = false }); mx = 640; my = 360; await page.mouse.move(mx, my); await S(() => { game.input.enabled = true }) }
    mx += Math.round(dx); my += Math.round(dy); await page.mouse.move(mx, my); return true
  }
  await S(() => { game.w.player.pos = [0, 0.1, 66]; for (const e of game.w.enemies) if (Math.hypot(e.pos[0], e.pos[2] - 66) < 20) game.w.wake(e) }) // shortcut 1: skip the walk to the first monsters
  await page.mouse.down(); const t0 = Date.now(); let kills = 0
  while (Date.now() - t0 < 14000 && kills < 2) { await aim(); await wait(30); kills = await S(() => game.w.stats.kills) } await snap('a fight')
  await page.mouse.up(); ok('real aim and fire kill monsters', kills >= 2, `${kills} in ${((Date.now() - t0) / 1000).toFixed(1)} s, health ${await S(() => Math.round(game.w.player.hp) + ' ' + game.w.phase)}`)
  ok('the music follows the fight', await S(() => { const m = game.music.state(); return m.id === 'narthex' && m.step > 0 && m.heat > 0.05 }), await S(() => 'heat ' + game.music.state().heat.toFixed(2)))
  // --- map and pause
  await page.keyboard.press('Tab'); await wait(250); const tick = await S(() => game.w.tick); await wait(250); ok('Tab opens the map and the world waits', await S((t) => !!document.querySelector('.map') && game.w.tick === t, tick)); await snap('map')
  await page.keyboard.press('Tab'); await wait(200); ok('Tab closes it again', await S(() => !document.querySelector('.map') && game.state.mode === 'play'))
  await page.keyboard.press('Escape'); if (!(await until(() => game.state.mode === 'pause', 1500))) await S(() => document.exitPointerLock()); ok('Escape pauses', await until(() => game.state.mode === 'pause', 1500))
  await page.click('text=Settings'); await page.click('[role=tab]:has-text("Controls")'); await page.click('[aria-label="Kick, first key"]'); await page.keyboard.press('g'); await wait(80); ok('a new key can be set', await S(() => game.save.opt.binds.kick[0] === 'KeyG'))
  await page.click('[role=tab]:has-text("Picture")'); await page.focus('input[type=range]'); for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight'); ok('arrow keys move a slider', await S(() => game.save.opt.fov === 105), await S(() => game.save.opt.fov))
  await page.click('text=Back'); await wait(1300); await page.click('nav >> text=Continue'); ok('Continue goes on', await until(() => game.state.mode === 'play', 2000))
  await S(() => { game.w.events = []; window.kicks = 0; const f = game.event.bind(game); game.event = (e) => { if (e.type_ === 'kick') window.kicks++; f(e) } }); await page.keyboard.press('g'); await wait(250); ok('the new key kicks', await S(() => window.kicks > 0))
  // --- dying
  await S(() => { game.w.player.hp = 1; game.w.player.armor = 0; game.w.player.iframes = 0; game.w.hurt(5, {}) }) // shortcut 2: no waiting for a monster to finish the job
  ok('death is shown', await until(() => !!document.querySelector('.fallen'), 4000)); await snap('death'); await page.mouse.click(640, 360)
  ok('a click brings you back at the checkpoint', await until(() => game.w.phase === 'play' && game.w.player.hp >= 75, 2000), await S(() => `${game.w.stats.deaths} death, ${game.w.phase}, health ${Math.round(game.w.player.hp)}`))
  // --- leaving the level
  await S(() => { const w = game.w; w.level.arenas.forEach((q) => { q.done = true; q.state = 2 }); w.enemies = []; for (const d of w.level.doors) if (d.id === 'ex') w.level.openDoor(d); w.player.pos = [0, 31.1, -36]; game.look.yaw = 0; game.look.pitch = 0 }) // shortcut 3: from the roof
  await wait(900); await page.keyboard.down('w'); ok('walking through the exit ends the level', await until(() => game.state.mode === 'won', 4000), await S(() => game.w.player.pos.map((v) => +v.toFixed(1)).join())); await page.keyboard.up('w'); await wait(300); await snap('results')
  await page.click('text=Next level'); ok('level 2 starts', await until(() => game.state.mode === 'play' && game.w.def.id === 'slagworks', 20000)); await wait(500); await snap('level 2')
  // --- coming back tomorrow
  await page.reload(); await ready(); ok('a reload keeps the run', await S(() => document.activeElement.textContent.includes('The Slagworks'))); ok('and the settings', await S(() => game.save.opt.fov === 105 && game.save.opt.binds.kick[0] === 'KeyG')); await wait(400); await snap('title')
  // --- a pretend gamepad
  await S(() => { window.pad = { connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [window.pad] })
  const tap = async (i, ms = 90) => { await S((n) => { window.pad.buttons[n] = { pressed: true, value: 1 } }, i); await wait(ms); await S((n) => { window.pad.buttons[n] = { pressed: false, value: 0 } }, i); await wait(90) }
  await tap(13); ok('the cross moves the focus', await S(() => document.activeElement.textContent === 'New game')); await tap(12); await tap(0); ok('A starts the level', await until(() => game.state.mode === 'play', 20000)); await wait(300)
  a = await pos(); await S(() => { window.pad.axes[1] = -1 }); await wait(450); await S(() => { window.pad.axes[1] = 0 }); b = await pos(); ok('the left stick runs', far(a, b) > 2.5, far(a, b).toFixed(1) + ' m')
  const y0 = await S(() => game.look.yaw); await S(() => { window.pad.axes[2] = 1 }); await wait(400); await S(() => { window.pad.axes[2] = 0 }); ok('the right stick turns', Math.abs(await S(() => game.look.yaw) - y0) > 0.5)
  await tap(9); ok('Menu pauses', await S(() => game.state.mode === 'pause')); await tap(1); ok('B goes back to the game', await S(() => game.state.mode === 'play'))
  await sheet(browser, 'playthrough', shots, { cols: 3, w: 640, h: 360 })
  console.log(`${say.filter(Boolean).length} of ${say.length} steps passed`); if (say.includes(false)) process.exitCode = 1
}
