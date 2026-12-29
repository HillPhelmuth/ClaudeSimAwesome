// Records what the game plays and measures it. node tools/shot.mjs tools/sound.mjs (dev server running). PART=range|places
// range: does the ring of a steel plate arrive when distance and the speed of sound say? places: how loud is each contract, and does anything clip?
export default async ({ page, ready }) => {
  await ready(); const part = process.env.PART ?? 'all'
  await page.evaluate(async () => {
    game.audio.resume(); game.setOpt({ master: 0.8, sfx: 1, ambient: 0.9 }); const { ctx, master } = game.audio.parts(); await new Promise((r) => setTimeout(r, 2600))
    const src = `registerProcessor('tap', class extends AudioWorkletProcessor { process(i) { const a = i[0]; if (a.length) this.port.postMessage({ t: currentTime, l: a[0].slice(), r: (a[1] ?? a[0]).slice() }); return true } })`; await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))); const tap = new AudioWorkletNode(ctx, 'tap', { channelCount: 2, channelCountMode: 'explicit' }); master.connect(tap); const rec = (window.rec = { on: false, l: [] }); tap.port.onmessage = (e) => rec.on && rec.l.push(e.data)
    window.record = async (secs) => { rec.l = []; rec.on = true; await new Promise((r) => setTimeout(r, secs * 1000)); rec.on = false; return rec.l }
    // loudness in steps of 10 ms, whole band or above a corner
    window.levels = (l, corner = 0) => { const k = 1 - Math.exp((-2 * Math.PI * corner) / ctx.sampleRate), out = []; let y = 0, s = 0, n = 0, pk = 0, t0 = l[0]?.t ?? 0; for (const b of l) for (let i = 0; i < b.l.length; i++) { let v = (b.l[i] + b.r[i]) / 2; if (corner) { y += (v - y) * k; v -= y } pk = Math.max(pk, Math.abs(b.l[i]), Math.abs(b.r[i])); s += v * v; if (++n === Math.round(ctx.sampleRate / 100)) { out.push(s / n); s = n = 0 } } return { t0, out, pk } }
    window.dB = (v) => 10 * Math.log10(v + 1e-12)
  }); let bad = 0; const say = (ok, t) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${t}`) }
  if (part !== 'places') {
    const R = await page.evaluate(async () => {
      await game.start('range', { seed: 5, fast: true }); game.fade = 0; const w = game.w, P = w.player, G = P.G, plates = w.plots.plates.plates, out = []; P.stanceTo('prone'); game.skip(3); w.maskers.length = 0; w.script = null; const heard = game.audio.parts().heard; game.setOpt({ ambient: 0 })
      const at = (c) => { const e = P.eye(); P.S.yaw = Math.atan2(c[0] - e[0], -(c[2] - e[2])); P.S.pitch = Math.atan2(c[1] - e[1], Math.hypot(c[0] - e[0], c[2] - e[2])); return Math.hypot(c[0] - e[0], c[1] - e[1], c[2] - e[2]) }
      for (const want of [400, 600]) {
        const T = plates.find((p) => p.d === want), ctx = game.audio.parts().ctx; let hit = null, d = 0; G.err = [0, 0]; for (let tries = 0; tries < 5 && !hit; tries++) { await new Promise((r) => setTimeout(r, 1700)); d = at(T.c); const rows = G.card(w.env, P.p[1], 1000), b = rows.find((q) => q.range >= d - 1), look = w.meanWind(P.eye(), T.c, P.frame().r); G.up = Math.round((b.up * 0.001) / G.scope.click); G.side = -Math.round(((b.wind * look + b.drift) * 0.001) / G.scope.click); G.focus = d; P.S.sway = [0, 0]; heard.length = 0; heard.on = true; const p = window.record(3.4 + d / 340), t = ctx.currentTime, t0 = w.t; P.S.kick = [0, 0]; w.fire(); const s = w.shots.at(-1); const l = await p; hit = s.hits.find((q) => q.part); if (!hit) continue; const L = levels(l, 1400), i0 = Math.round((t - L.t0) * 100), ev = heard.filter((q) => /steel/.test(q[0]))[0], tof = hit.tof ?? s.path.at(-1).t, ex = tof + d / w.air.c, seg = L.out.slice(i0 + Math.round((ex - 0.25) * 100), i0 + Math.round((ex + 0.3) * 100)); let k = 1, r = 0; for (let i = 3; i < seg.length; i++) { const q = seg[i] / ((seg[i - 1] + seg[i - 2] + seg[i - 3]) / 3 + 1e-9); if (q > r) { r = q; if (r > 6) { k = i; break } } } out.push({ want, d, tof, expect: ex, heard: ex - 0.25 + k / 100, jump: dB(r), db: ev?.[2], echoes: heard.filter((q) => q[0] === 'echo').map((q) => +q[1].toFixed(2)).slice(0, 6), pk: L.pk }) } if (!hit) out.push({ want, missed: true })
      } return out
    })
    for (const r of R) r.missed ? say(false, `${r.want} m plate: five misses, nothing to measure`) : say(Math.abs(r.heard - r.expect) < 0.06, `${r.want} m plate: flight ${r.tof.toFixed(2)} s, ring due at ${r.expect.toFixed(2)} s, heard at ${r.heard.toFixed(2)} s (+${r.jump.toFixed(0)} dB); echoes of the shot ${r.echoes.join(', ')} s; peak ${r.pk.toFixed(2)}`)
  }
  if (part !== 'range') {
    const rows = []; for (const id of (process.env.IDS ?? 'cold,thunder,guns,glass,light').split(',')) rows.push(await page.evaluate(async (id) => {
      await game.start(id, { seed: 5, fast: true }); game.fade = 0; game.setOpt({ ambient: 0.9 }); const w = game.w, P = w.player; P.stanceTo('prone'); game.skip(3); const mean = (l) => { const L = levels(l); return { db: dB(L.out.reduce((a, v) => a + v, 0) / L.out.length), pk: L.pk } }; await new Promise((r) => setTimeout(r, 900)); const calm = mean(await window.record(2.5)), p = window.record(1.6); w.fire(); const shot = levels(await p); const loud = Math.max(...shot.out); return { id, calm: calm.db, shot: dB(loud), pk: shot.pk, loops: [...new Set(w.maskers.map((m) => m.kind ?? m.id))] }
    }, id)); for (const r of rows) say(r.pk <= 4 && r.calm > -62 && r.calm < -24 && r.shot > r.calm + 12, `${r.id.padEnd(8)} at rest ${r.calm.toFixed(0)} dB, own shot ${r.shot.toFixed(0)} dB, peak before the limiter ${r.pk.toFixed(2)}${r.loops.length ? `, with ${r.loops.join(', ')}` : ''}`)
  } if (bad) throw new Error(`${bad} sound checks failed`)
}
export const logs = true
