// Drives the page in installed Chrome with the real GPU. Usage: node tools/shot.mjs <script.mjs> [url]
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
const script = await import(pathToFileURL(path.resolve(process.argv[2])).href), url = process.argv[3] ?? 'http://localhost:5240/'
fs.mkdirSync('.shots', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), logs = []
page.setDefaultTimeout(8000)
page.on('console', (m) => { if (m.type() === 'log' && script.logs) console.log(m.text()); if (['error', 'warning'].includes(m.type())) logs.push(`[${m.type()}] ${m.text()}`.slice(0, 1500)) })
let fail; const failed = new Promise((_, no) => { fail = no }); failed.catch(() => {})
page.on('pageerror', (e) => { logs.push(`[pageerror] ${e.name} ${e.message} ${e.stack}`.slice(0, 1500)); fail(new Error('page error')) })
page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(url)) fail(new Error(`${r.status()} for ${r.url()}`)) })
// stop at the first sign that the game did not start, instead of waiting out a timeout
const ready = async () => { await page.waitForFunction(() => window.game?.ready || document.querySelector('.load p')?.textContent.includes('could not start'), null, { timeout: 25000 }); if (!(await page.evaluate(() => !!window.game?.ready))) throw new Error('the game did not start: ' + (await page.evaluate(() => document.querySelector('.load p')?.textContent))) }
const shot = (n) => page.screenshot({ path: `.shots/${n}.png` })
try { await page.goto(url + (script.query ?? '')); await Promise.race([failed, script.default({ page, browser, shot, ready, wait: (ms) => page.waitForTimeout(ms) })]) } catch (e) { process.exitCode = 1; console.log('SCRIPT', String(e).slice(0, 1500)) }
console.log([...new Set(logs)].slice(0, 12).join('\n') || 'no console errors'); await browser.close(); process.exit(process.exitCode || (logs.some((l) => /^.(error|pageerror)/.test(l)) ? 1 : 0))
