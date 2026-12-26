// Snow, ice, cloth and metal as short loops, built once from thousands of tiny resonating grains.
// Everything is plain sample arithmetic, so it also runs where AudioWorklet is not allowed.
const TAU = Math.PI * 2, R = Math.random
export const pick = (a, b) => a + (b - a) * R()

// scatter ringing grains round a loop; indices wrap, so the seam is silent
export function grains(sr, secs, rate, { f, d, pow = 4, sweep = 0, noise = 0.5, gain = 1, gate }) {
  const n = Math.floor(sr * secs), o = new Float32Array(n), count = Math.floor(rate * secs)
  for (let g = 0; g < count; g++) { const at = Math.floor(R() * n), a = R() ** pow * gain * (gate ? gate(at / n) : 1); if (a < 0.003) continue; const fr = pick(f[0], f[1]), dec = pick(d[0], d[1]) * sr, len = Math.min(n, Math.floor(dec * 5)), w = (TAU * fr) / sr; let ph = R() * TAU, k = w; for (let i = 0; i < len; i++) { const e = Math.exp(-i / dec); o[(at + i) % n] += a * e * (Math.sin(ph) * (1 - noise) + (R() * 2 - 1) * noise); ph += k; k += (w * sweep) / dec } }
  return o
}
// filtered noise that loops without a click: the tail is folded into the head
export function noise(sr, secs, { lp = 1, hp = 0, am }) {
  const n = Math.floor(sr * secs), x = Math.floor(sr * 0.3), t = new Float32Array(n + x), kl = 1 - Math.exp((-TAU * Math.min(lp, sr * 0.45)) / sr), kh = hp ? 1 - Math.exp((-TAU * hp) / sr) : 0; let a = 0, b = 0, c = 0
  for (let i = 0; i < n + x; i++) { a += (R() * 2 - 1 - a) * kl; b += (a - b) * kl; c += (b - c) * kh; t[i] = (kh ? b - c : b) * (am ? am(i / sr) : 1) }
  const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = i < x ? t[i] * Math.sqrt(i / x) + t[n + i] * Math.sqrt(1 - i / x) : t[i]; return o
}
export const add = (...L) => { const o = new Float32Array(L[0].length); for (const l of L) for (let i = 0; i < o.length; i++) o[i] += l[i % l.length]; return o }
// even loudness, so the mix in audio.js means what it says
export function level(o, rms = 0.12) { let s = 0; for (const v of o) s += v * v; const k = rms / (Math.sqrt(s / o.length) || 1); for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i] * k * 1.1); return o }
// noise poured through a set of ringing modes: rails, boxes, wood
export function modes(sr, secs, list, drive) {
  const n = Math.floor(sr * secs), x = Math.floor(sr * 0.25), t = new Float32Array(n + x), S = list.map(([f, d, g]) => { const r = Math.exp(-1 / (d * sr)); return { a: 2 * r * Math.cos((TAU * f) / sr), b: -r * r, g: g * (1 - r) * 8, y1: 0, y2: 0 } })
  for (let i = 0; i < n + x; i++) { const e = drive(i / sr); let v = 0; for (const s of S) { const y = s.a * s.y1 + s.b * s.y2 + e * s.g; s.y2 = s.y1; s.y1 = y; v += y } t[i] = v }
  const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = i < x ? t[i] * Math.sqrt(i / x) + t[n + i] * Math.sqrt(1 - i / x) : t[i]; return o
}
// slow wandering 0..1, looping over `secs`
export function wander(secs, rate, depth = 1) { const n = Math.max(2, Math.round(secs * rate)), p = Array.from({ length: n }, R); return (t) => { const u = ((t / secs) * n) % n, i = Math.floor(u), k = u - i, s = k * k * (3 - 2 * k); return 1 - depth + depth * (p[i] * (1 - s) + p[(i + 1) % n] * s) } }

export function buildLoops(sr) {
  const L = {}, flap = wander(4, 19), gust = wander(6, 1.3), chat = wander(3, 46)
  L.crunch = level(add(grains(sr, 4, 2600, { f: [1500, 5600], d: [0.0008, 0.0035], pow: 5, noise: 0.75 }), noise(sr, 4, { lp: 1500, hp: 260, am: wander(4, 30, 0.5) }).map((v) => v * 0.35)))
  L.fine = level(grains(sr, 3, 5200, { f: [4200, 9800], d: [0.0004, 0.0013], pow: 4, noise: 0.85 }))
  L.shush = level(noise(sr, 4, { lp: 6800, hp: 700, am: wander(4, 24, 0.35) }))
  L.powder = level(add(noise(sr, 5, { lp: 620, hp: 60, am: wander(5, 5, 0.65) }), grains(sr, 5, 900, { f: [2500, 6500], d: [0.0005, 0.002], pow: 7, noise: 0.9 }).map((v) => v * 0.12)))
  L.ice = level(add(grains(sr, 3, 1000, { f: [2400, 7400], d: [0.002, 0.008], pow: 5, noise: 0.35, gate: (u) => 0.25 + chat(u * 3) }), noise(sr, 3, { lp: 3600, hp: 900, am: (t) => 0.3 + chat(t) ** 2 }).map((v) => v * 0.5)))
  L.slush = level(add(grains(sr, 4, 420, { f: [260, 1300], d: [0.006, 0.02], pow: 3, sweep: 0.5, noise: 0.25 }), noise(sr, 4, { lp: 3000, hp: 350, am: wander(4, 14, 0.7) }).map((v) => v * 0.6)))
  L.rock = level(add(grains(sr, 3, 620, { f: [380, 3200], d: [0.003, 0.013], pow: 4, noise: 0.45 }), noise(sr, 3, { lp: 1200, hp: 120, am: wander(3, 40, 0.8) }).map((v) => v * 0.7)))
  const grit = (k) => () => (R() < k ? (R() * 2 - 1) * 3 : (R() * 2 - 1) * 0.35)
  L.steel = level(modes(sr, 3, [[318, 0.05, 0.7], [742, 0.09, 1], [1287, 0.07, 0.9], [2114, 0.05, 0.7], [3390, 0.03, 0.55], [5120, 0.02, 0.4]], grit(0.02)))
  L.box = level(modes(sr, 3, [[128, 0.03, 1], [236, 0.025, 0.8], [517, 0.012, 0.5], [1240, 0.004, 0.5], [2900, 0.002, 0.5]], grit(0.03)))
  L.stone = level(add(modes(sr, 3, [[410, 0.006, 0.8], [1370, 0.004, 0.8], [2650, 0.003, 0.8]], grit(0.04)), noise(sr, 3, { lp: 4200, hp: 500 }).map((v) => v * 0.6)))
  L.wind = level(noise(sr, 7, { lp: 900, hp: 30, am: (t) => 0.55 + 0.45 * gust(t) }))
  L.cloth = level(noise(sr, 4, { lp: 1500, hp: 140, am: (t) => flap(t) ** 4 * 3 }))
  L.needles = level(add(noise(sr, 6, { lp: 5200, hp: 1100, am: wander(6, 0.8, 0.7) }), noise(sr, 6, { lp: 900, hp: 180, am: wander(6, 0.6, 0.7) }).map((v) => v * 0.5)))
  L.rumble = level(add(noise(sr, 6, { lp: 95, am: wander(6, 7, 0.6) }).map((v) => v * 2.4), grains(sr, 6, 26, { f: [38, 90], d: [0.05, 0.16], pow: 2, noise: 0.1 }).map((v) => v * 0.12), noise(sr, 6, { lp: 700, hp: 120, am: wander(6, 11, 0.7) }).map((v) => v * 0.6)), 0.2)
  // two blades a revolution slap the air; the turbine sings above them
  const rot = 13.2, secs = 26 / rot, m = Math.floor(sr * secs), r = new Float32Array(m), air = noise(sr, secs, { lp: 1400, hp: 90 }); for (let i = 0; i < m; i++) { const t = i / sr, p = (t * rot) % 1, slap = Math.exp(-p * 9) * (1 - Math.exp(-p * 90)); r[i] = Math.sin(TAU * 62 * p * 0.12) * slap * 0.9 + air[i] * (0.5 + slap * 5) + Math.sin(TAU * Math.round(2380 * secs) * (t / secs)) * 0.004 } L.rotor = level(r, 0.16)
  const h = Math.floor(sr * 2), hum = new Float32Array(h); for (let i = 0; i < h; i++) { const t = i / sr; for (const [f, g] of [[49, 1], [98, 0.6], [147, 0.35], [294, 0.18], [441, 0.08]]) hum[i] += Math.sin(TAU * f * t) * g; hum[i] += (R() * 2 - 1) * 0.25 } L.motor = level(hum)
  return L
}
// rooms: a dead snowy hollow, a stand of trees, and rock walls far off that answer back
export function space(c, secs, decay, tone, taps = []) { const n = Math.floor(c.sampleRate * secs), b = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let l = 0; for (let i = 0; i < n; i++) { const t = i / c.sampleRate; l += (R() * 2 - 1 - l) * (tone * Math.exp(-t * 1.6) + 0.02); d[i] = l * Math.exp(-t * decay) * (t < 0.008 ? 0 : 1) } for (const [t, g, w] of taps) { const at = Math.floor((t + ch * 0.021) * c.sampleRate), m = Math.floor(w * c.sampleRate); let q = 0; for (let i = 0; i < m && at + i < n; i++) { q += (R() * 2 - 1 - q) * 0.12; d[at + i] += q * g * Math.sin((Math.PI * i) / m) } } } return b }
