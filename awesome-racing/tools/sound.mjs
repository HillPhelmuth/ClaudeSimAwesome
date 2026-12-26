// Renders each engine offline and measures it: loudness, clipping, and whether the note sits on the firing frequency.
export default async ({ page, ready }) => {
  await ready(); const out = await page.evaluate(async () => {
    const { ENGINES } = await import('/src/cars/specs.js'), res = {}
    await Promise.all(Object.entries(ENGINES).map(async ([k, e]) => { const line = []; for (const [rpm, load] of [[e.idle, 0], [e.red * 0.5, 1], [e.red, 1], [e.red * 0.7, 0]]) {
      const sr = 48000, X = new OfflineAudioContext(1, sr * 1.5, sr); await X.audioWorklet.addModule('/src/audio/engine.worklet.js'); const n = new AudioWorkletNode(X, 'own', { numberOfInputs: 0, outputChannelCount: [1], processorOptions: { engine: e, set: { rpm, load, thr: load, boost: load, pop: 0 } } }); n.connect(X.destination); const d = (await X.startRendering()).getChannelData(0).subarray(sr * 0.9); let s = 0, pk = 0; for (const v of d) { s += v * v; pk = Math.max(pk, Math.abs(v)) }
      const f0 = (rpm / 120) * e.cyl, pw = (f) => { let a = 0, b = 0; for (let i = 0; i < d.length; i++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / d.length); a += d[i] * w * Math.cos((2 * Math.PI * f * i) / sr); b += d[i] * w * Math.sin((2 * Math.PI * f * i) / sr) } return Math.hypot(a, b) }, near = Math.max(...[-6, -3, 0, 3, 6].map((q) => pw(f0 + q))), off = (pw(f0 * 1.27) + pw(f0 * 0.83)) / 2; line.push(`${Math.round(rpm)}rpm rms ${Math.sqrt(s / d.length).toFixed(3)} peak ${pk.toFixed(2)} fire/off ${(near / off).toFixed(0)}`) } res[k] = line })); return res })
  for (const k in out) console.log(k.padEnd(7), out[k].join(' | '))
}
