// Measures the sounds by rendering them offline: loudness (what a meter would show), peak, and where the pitch sits.
// Usage: node tools/shot.mjs tools/sound.mjs. Checks that warnings are heard over the music and that no two monsters sound alike.
export default async ({ page, ready }) => {
  await ready()
  const R = await page.evaluate(async () => {
    const A = game.audio, M = game.music, SR = 44100
    // Loudness in dB over the loudest 0.2 s, weighted roughly the way ears are (little below 150 Hz, more around 3 kHz).
    const measure = (buf) => {
      const d = buf.getChannelData(0), n = d.length, w = new Float32Array(n); let hp = 0, prev = 0, lp = 0, peak = 0
      for (let i = 0; i < n; i++) { hp = 0.979 * (hp + d[i] - prev); prev = d[i]; lp += (hp - lp) * 0.22; w[i] = hp + (hp - lp) * 0.58; peak = Math.max(peak, Math.abs(d[i])) }
      const W = Math.floor(SR * 0.2); let s = 0, best = 0, at = 0; for (let i = 0; i < n; i++) { s += w[i] ** 2; if (i >= W) s -= w[i - W] ** 2; if (s > best) { best = s; at = i } }
      // Spectrum around the loudest moment, in third octaves.
      const N = 8192, o = Math.max(0, Math.min(n - N, at - W / 2 - N / 2 | 0)), re = new Float64Array(N), im = new Float64Array(N), bands = []
      for (let i = 0; i < N; i++) { let r = 0; for (let b = 0; b < 13; b++) r |= ((i >> b) & 1) << (12 - b); re[r] = w[o + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)) }
      for (let s = 2; s <= N; s *= 2) for (let k = 0; k < s / 2; k++) { const c = Math.cos(2 * Math.PI * k / s), q = -Math.sin(2 * Math.PI * k / s); for (let i = k; i < N; i += s) { const j = i + s / 2, a = re[j] * c - im[j] * q, b = re[j] * q + im[j] * c; re[j] = re[i] - a; im[j] = im[i] - b; re[i] += a; im[i] += b } }
      for (let f = 50; f < 12000; f *= 2 ** (1 / 3)) { let p = 0; for (let i = Math.max(1, Math.round(f * 2 ** (-1 / 6) * N / SR)); i < f * 2 ** (1 / 6) * N / SR; i++) p += re[i] ** 2 + im[i] ** 2; bands.push([f, p]) }
      const tot = bands.reduce((a, b) => a + b[1], 0) || 1, mid = Math.exp(bands.reduce((a, [f, p]) => a + Math.log(f) * p, 0) / tot)
      return { db: 10 * Math.log10(best / W + 1e-12), peak, mid: Math.round(mid), bands: bands.map((b) => b[1] / tot) }
    }
    const render = async (s, f) => { const c = new OfflineAudioContext(1, SR * s, SR); A.build(c); f(A.buses(), c); return measure(await c.startRendering()) }
    const out = { cues: {}, guns: {}, music: {} }
    for (const k of Object.keys(A.VOICES)) for (const q of ['tell', 'wake']) out.cues[k + ' ' + q] = await render(1.4, (b) => A.shout(k, q, q === 'tell' ? b.tells : b.sfx, 0.02))
    for (const k of [1, 2, 3, 4, 5, 6]) out.guns[k] = await render(1.4, (b) => A.GUNS[k](b.sfx, 0.02, { weapon: k }))
    for (const h of [0, 0.5, 1]) for (const s of ['narthex', 'slagworks', 'bellshaft', 'ossuary', 'engine']) out.music[`${s} ${h}`] = await render(7.5, () => M.score(s, h, 7.5))
    out.crowd = await render(2, (b) => { M.score('engine', 1, 2, true); for (let i = 0; i < 8; i++) { A.GUNS[2](b.sfx, 0.1 + i * 0.2, { weapon: 2 }); A.SOUNDS.explode(b.sfx, 0.15 + i * 0.22, { r: 5 }) } })
    return out
  })
  const row = (o) => Object.entries(o).map(([k, v]) => `  ${k.padEnd(18)} ${v.db.toFixed(1).padStart(6)} dB   peak ${v.peak.toFixed(2)}   centre ${v.mid} Hz`).join('\n')
  console.log('cues, right next to you\n' + row(R.cues) + '\nweapons\n' + row(R.guns) + '\nmusic\n' + row(R.music))
  const hot = Math.max(...Object.entries(R.music).filter(([k]) => k.endsWith(' 1')).map(([, v]) => v.db)), quiet = Object.entries(R.cues).filter(([k, v]) => k.endsWith('tell') && v.db < hot + 3).map(([k, v]) => `${k} ${(v.db - hot).toFixed(1)}`)
  const T = Object.entries(R.cues).filter(([k]) => k.endsWith('tell')), same = []
  for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { const a = T[i][1].bands, b = T[j][1].bands, s = a.reduce((q, v, n) => q + Math.sqrt(v * b[n]), 0); if (s > 0.9) same.push(`${T[i][0]} / ${T[j][0]} ${s.toFixed(2)}`) }
  console.log(`warnings less than 3 dB over the loudest music: ${quiet.join(', ') || 'none'}\npairs of warnings with nearly the same spectrum: ${same.join(', ') || 'none'}\neverything at once peaks at ${R.crowd.peak.toFixed(2)}`)
}
