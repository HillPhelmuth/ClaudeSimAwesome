// Captured motion: world-space rotation deltas for 24 bones at 60 fps, decoded once and sampled between frames.
const dec = (s, k) => { const b = Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), i = new Int16Array(b.buffer), o = new Float32Array(i.length); for (let n = 0; n < i.length; n++) o[n] = (i[n] / 32767) * k; return o }
export async function loadMotion() {
  const m = await (await fetch('/assets/motion.json')).json(), clips = {}
  for (const [n, c] of Object.entries(m.clips)) {
    const root = dec(c.root, 4), mean = [0, 0, 0]; for (let i = 0; i < root.length; i++) mean[i % 3] += root[i] / c.n
    const cq = dec(c.q, 1), N = cq.length / c.n, rest = new Float32Array(N) // the average pose: what a boxer looks like holding still
    for (let i = 0; i < c.n; i++) for (let k = 0; k < N; k += 4) { let d = 0; for (let j = 0; j < 4; j++) d += cq[i * N + k + j] * cq[k + j]; for (let j = 0; j < 4; j++) rest[k + j] += d < 0 ? -cq[i * N + k + j] : cq[i * N + k + j] }
    for (let k = 0; k < N; k += 4) { const l = Math.hypot(rest[k], rest[k + 1], rest[k + 2], rest[k + 3]); for (let j = 0; j < 4; j++) rest[k + j] /= l }
    clips[n] = { n: c.n, q: cq, rest, root, mean, hit: c.hit, loop: c.loop }
  }
  return { bones: m.bones, fps: m.fps, clips }
}
// Writes bone quaternions (x, y, z, w) and the hip position at fractional frame f.
export function sample(clip, f, q, root) {
  if (clip.loop) f = ((f % clip.n) + clip.n) % clip.n; else f = Math.min(clip.n - 1, Math.max(0, f))
  const i = Math.floor(f), j = clip.loop ? (i + 1) % clip.n : Math.min(clip.n - 1, i + 1), t = f - i, Q = clip.q, N = q.length, a = i * N, b = j * N
  for (let k = 0; k < N; k += 4) {
    const s = Q[a + k] * Q[b + k] + Q[a + k + 1] * Q[b + k + 1] + Q[a + k + 2] * Q[b + k + 2] + Q[a + k + 3] * Q[b + k + 3] < 0 ? -t : t; let l = 0
    for (let c = 0; c < 4; c++) { q[k + c] = Q[a + k + c] * (1 - t) + Q[b + k + c] * s; l += q[k + c] ** 2 } l = 1 / Math.sqrt(l); for (let c = 0; c < 4; c++) q[k + c] *= l
  }
  for (let c = 0; c < 3; c++) root[c] = clip.root[i * 3 + c] * (1 - t) + clip.root[j * 3 + c] * t
}
