// Writes public/assets/crowd.webp from the ?bake page. Needs the dev server running.
import { chromium } from 'playwright-core'
import sharp from 'sharp'
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 2320, height: 1700 } })
p.on('pageerror', (e) => console.log(e.stack)); p.on('console', (m) => m.type() === 'error' && console.log(m.text()))
await p.goto('http://localhost:5199/?bake'); await p.waitForFunction(() => window.baked, null, { timeout: 90000 })
const { url, shots } = await p.evaluate(() => window.baked), i = await sharp(Buffer.from(url.split(',')[1], 'base64')).webp({ quality: 84, alphaQuality: 90 }).toFile('public/assets/crowd.webp')
await sharp('public/assets/crowd.webp').flatten({ background: '#445' }).jpeg().toFile('.shots/crowd.jpg'); console.log(shots, 'poses', i.width, i.height, (i.size / 1e3).toFixed(0), 'KB'); await b.close()
