// Opens the built portal in a real browser, uses the library, then plays into the first scene of every game.
// Set BROWSER_PATH to choose a browser and SHOTS=1 to save pictures in .shots/.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from '../awesome-boxing/node_modules/playwright-core/index.mjs'
import { server } from './preview.js'

const executablePath =
  process.env.BROWSER_PATH ??
  [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].find((path) => existsSync(path))
assert(executablePath, 'No Chromium browser found. Set BROWSER_PATH.')

const button = (frame, name) => frame.getByRole('button', { name }).first()
// Each entry goes from the game's title to where it can be played, using its own buttons and keys.
const enter = {
  async racing(frame) {
    await button(frame, /^Race$/).click()
    await button(frame, /^Start$/).click()
    await frame.waitForFunction(() => window.game.state.mode === 'race')
    await frame.page().keyboard.down('ArrowUp')
    await frame.waitForFunction(() => window.game.me.speed > 5)
    await frame.page().keyboard.up('ArrowUp')
  },
  async boxing(frame) {
    await button(frame, 'Go straight to round one').click()
    await frame.waitForFunction(() => window.game.snapshot().scene === 'fight')
    await frame.page().keyboard.press('KeyV')
    await frame.waitForFunction(() => window.game.snapshot().settings.camera === 'fp')
  },
  async rts(frame) {
    await frame.waitForFunction(() => window.game?.ready)
    await frame.getByRole('navigation').getByRole('button', { name: /^Skirmish/ }).click()
    await button(frame, 'Start the match').click()
    await frame.waitForFunction(() => window.game.match?.kind !== 'demo' && window.game.w?.s.tick > 20)
    await frame.page().keyboard.press('F1')
    await frame.waitForFunction(() => window.game.sel.size > 0)
  },
  async shooter(frame) {
    await frame.waitForFunction(() => window.game?.ready)
    await button(frame, /^New game/).click()
    await button(frame, /Normal/).click()
    await frame.waitForFunction(() => window.game.state.mode === 'play' && !!document.pointerLockElement)
    const depth = () => frame.evaluate(() => window.game.w.player.pos[2])
    const from = await depth()
    await frame.page().keyboard.down('KeyW')
    await frame.waitForFunction((z) => Math.abs(window.game.w.player.pos[2] - z) > 2, from)
    await frame.page().keyboard.up('KeyW')
  },
  async sniper(frame) {
    await frame.waitForFunction(() => window.game?.ready)
    await button(frame, /The Range/).click()
    await frame.locator('.go').click()
    await frame.waitForFunction(() => window.game.state.mode === 'play' && !!document.pointerLockElement)
    await frame.page().keyboard.press('KeyZ')
    await frame.waitForFunction(() => window.game.w.player.stance === 'prone')
  },
  async snowboard(frame) {
    await button(frame, /^Drop in/).click()
    await frame.waitForFunction(() => window.game.ui.get().screen !== 'menu')
    await frame.waitForFunction(() => !!document.pointerLockElement)
  },
  async fighter(frame) {
    const { keyboard } = frame.page()
    await frame.getByText(/press any/i).first().waitFor()
    await keyboard.press('Enter')
    await button(frame, /^Training/).click()
    await frame.locator('.tile').first().waitFor()
    await keyboard.press('Enter')
    await frame.waitForTimeout(400)
    await keyboard.press('Enter')
    await button(frame, /^Fight/).click()
    await button(frame, /^Fight/).waitFor({ state: 'detached' })
  },
  async towers(frame) {
    // Hollowspire drops a frame with an error if a map starts in its first moments, also outside the portal.
    await frame.waitForTimeout(1500)
    await button(frame, /^Defend/).click()
    await button(frame, /^Defend/).waitFor({ state: 'detached' })
    await frame.locator('canvas.view').click()
    await frame.waitForFunction(() => !!document.pointerLockElement)
  },
}

const shots = join(import.meta.dirname, '.shots')
if (process.env.SHOTS) mkdirSync(shots, { recursive: true })
const browser = await chromium.launch({
  executablePath,
  args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--mute-audio'],
})
try {
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  const home = `http://127.0.0.1:${server.address().port}/`
  const page = await browser.newPage({ viewport: { width: 1366, height: 860 } })
  page.setDefaultTimeout(60_000)
  const shot = (name) => process.env.SHOTS && page.screenshot({ path: join(shots, `${name}.png`) })
  const errors = []
  // Snowboard looks for other riders at /net and rides on alone. The static site has no such service.
  const expected = (text) => /^WebSocket connection to '[^']+\/net' failed/.test(text)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && !expected(m.text()) && errors.push(m.text()))
  page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`))
  page.on('requestfailed', (r) => r.failure()?.errorText !== 'net::ERR_ABORTED' && errors.push(`failed ${r.url()}`))
  page.on('request', (r) => {
    if (/^http/.test(r.url()) && !r.url().startsWith(home)) errors.push(`outside request ${r.url()}`)
  })

  await page.goto(home)
  const ids = await page.locator('article').evaluateAll((cards) => cards.map((c) => c.dataset.id))
  assert.deepEqual([...ids].sort(), Object.keys(enter).sort())
  for (const image of await page.locator('article img').all()) {
    await image.scrollIntoViewIfNeeded()
    await image.evaluate((img) => img.decode())
  }
  for (const link of await page.locator('footer a').all()) {
    const { status, type } = await link.evaluate(async (a) => {
      const r = await fetch(a.href)
      return { status: r.status, type: r.headers.get('content-type') }
    })
    assert.equal(status, 200)
    assert.match(type, /^text\/plain/)
  }

  const first = await page.textContent('#title')
  await page.click('#next')
  assert.notEqual(await page.textContent('#title'), first)
  await page.click('#prev')
  await page.click('#prev')
  assert.equal(await page.getAttribute('#dots button:last-child', 'aria-pressed'), 'true')
  await page.locator('#dots button').first().click()
  assert.equal(await page.textContent('#title'), first)

  await page.getByRole('button', { name: 'Favorite Hollowspire' }).click()
  await page.click('#like')
  await page.reload()
  assert.equal(await page.getAttribute('#like', 'aria-pressed'), 'true')
  await page.click('#nav-saved')
  await page.waitForSelector('#hero', { state: 'hidden' })
  assert.equal(await page.locator('article').count(), 2)
  await page.getByRole('button', { name: 'Fighting', exact: true }).click()
  assert.equal(await page.locator('article').count(), 0)
  assert.match(await page.textContent('#empty'), /Fighting/)
  await page.getByRole('button', { name: 'All genres' }).click()
  await page.locator('article .heart').first().click()
  assert.equal(await page.locator('article').count(), 1)
  await page.click('#nav-all')
  await page.waitForSelector('#hero')
  await page.getByRole('button', { name: 'Sports', exact: true }).click()
  assert.equal(await page.locator('article').count(), 2)
  await page.getByRole('button', { name: 'All genres' }).click()

  await page.click('#random')
  await page.waitForSelector('iframe')
  await page.goBack()
  await page.waitForSelector('#library')
  assert.equal(await page.locator('iframe').count(), 0)
  // Leaving at once cancels whatever that game was loading, so only errors from here on count.
  errors.length = 0

  for (const [i, id] of ids.entries()) {
    // Alternate between following the card and arriving on the direct link.
    if (i % 2) {
      await page.goto('about:blank')
      await page.goto(`${home}#play/${id}`)
    } else await page.click(`article[data-id="${id}"] a`)
    const element = await page.waitForSelector('iframe')
    const frame = await element.contentFrame()
    await frame.locator('button, canvas').first().waitFor()
    await page.waitForFunction(() => document.activeElement?.tagName === 'IFRAME')
    assert.equal(await element.getAttribute('title'), await page.textContent('#playing'))
    await enter[id](frame)
    await page.waitForTimeout(1500)
    await shot(id)
    await frame.evaluate(() => document.exitPointerLock())

    await page.click('#full')
    await page.waitForFunction(() => document.fullscreenElement?.tagName === 'IFRAME')
    await page.evaluate(() => document.exitFullscreen())
    await page.waitForFunction(() => !document.fullscreenElement)
    await page.click('#exit')
    await page.waitForSelector('#library')
    assert.equal(await page.locator('iframe').count(), 0)
    assert.equal(await page.evaluate(() => document.activeElement.closest('article')?.dataset.id), id)
    assert.deepEqual(errors, [], id)
    console.log(`ok  ${id}`)
  }

  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
  assert(await fits(), 'library fits a phone')
  const middle = (selector) => page.locator(selector).evaluate((el) => el.getBoundingClientRect().top + el.offsetHeight / 2)
  assert(Math.abs((await middle('.github')) - (await middle('nav'))) < 4, 'GitHub icon shares a row with the tabs')
  await shot('phone')
  await page.locator('article a').first().click()
  await page.waitForSelector('#exit')
  assert(await fits(), 'player fits a phone')
  assert.deepEqual(errors, [])
  console.log('ok  library')
} finally {
  await browser.close()
  server.close()
  server.closeAllConnections()
}
