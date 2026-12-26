// Combines screenshots into one contact sheet. Usage: node tools/sheet.mjs out cols name...
import sharp from 'sharp'
const [out, cols, ...f] = process.argv.slice(2), c = +cols, w = Math.floor(1920 / c), h = Math.round(w * 9 / 16)
const t = await Promise.all(f.map((x) => sharp(`.shots/${x}.png`).resize(w, h).toBuffer()))
await sharp({ create: { width: w * c, height: h * Math.ceil(f.length / c), channels: 3, background: '#888' } }).composite(t.map((b, i) => ({ input: b, left: (i % c) * w, top: Math.floor(i / c) * h }))).jpeg({ quality: 92 }).toFile(`.shots/${out}.jpg`)
