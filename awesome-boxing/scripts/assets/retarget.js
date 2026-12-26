// Cuts punches and guard loops out of the CMU boxing captures and retargets them to the game skeleton.
// Every stored rotation is a world-space delta from the resting pose; the runtime converts to local space.
import fs from 'node:fs'
import path from 'node:path'
import { between, qmul, qrot, qnorm, readBvh } from './bvh.js'
const ROOT = path.resolve(import.meta.dirname, '../..'), meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/drazen.json'), 'utf8')), J = meta.joints
export const BONES = ['root', 'spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'neck01', 'neck02', 'neck03', 'head', 'clavicle.L', 'upperarm01.L', 'lowerarm01.L', 'wrist.L', 'clavicle.R', 'upperarm01.R', 'lowerarm01.R', 'wrist.R', 'upperleg01.L', 'lowerleg01.L', 'foot.L', 'upperleg01.R', 'lowerleg01.R', 'foot.R']
const D = (a, b) => [J[b][0] - J[a][0], J[b][1] - J[a][1], J[b][2] - J[a][2]]
const arm = (s, S) => ({ [`upperarm01.${s}`]: [`${S}Arm`, D(`upperarm01.${s}`, `lowerarm01.${s}`), `${S}ForeArm`], [`lowerarm01.${s}`]: [`${S}ForeArm`, D(`lowerarm01.${s}`, `wrist.${s}`), `${S}Hand`], [`wrist.${s}`]: [`${S}Hand`, D(`lowerarm01.${s}`, `wrist.${s}`), `${S}Hand`] })
const leg = (s, S) => ({ [`upperleg01.${s}`]: [`${S}UpLeg`, D(`upperleg01.${s}`, `lowerleg01.${s}`), `${S}Leg`], [`lowerleg01.${s}`]: [`${S}Leg`, D(`lowerleg01.${s}`, `foot.${s}`), `${S}Foot`], [`foot.${s}`]: [`${S}Foot`] })
const MAP = { root: ['Hips'], spine05: ['Hips', null, null, 'LowerBack'], spine04: ['LowerBack'], spine03: ['Spine'], spine02: ['Spine1'], spine01: ['Spine1'], neck01: ['Spine1', null, null, 'Neck'], neck02: ['Neck'], neck03: ['Neck1'], head: ['Head'], 'clavicle.L': ['LeftShoulder'], 'clavicle.R': ['RightShoulder'], ...arm('L', 'Left'), ...arm('R', 'Right'), ...leg('L', 'Left'), ...leg('R', 'Right') }

// name: [file, frame of peak hand speed, hand in the capture, mirror?]. Picked by scanning every fast hand
// movement for its direction, extension and stance; mirrored takes were thrown from the opposite stance.
const PUNCHES = {
  jab: ['14_01', 5332, 'L'], jab2: ['14_01', 988, 'L'], cross: ['13_17', 2613, 'R'], cross2: ['14_01', 2603, 'R'],
  leadHook: ['14_01', 2911, 'L'], leadHook2: ['17_10', 847, 'L'], rearHook: ['13_17', 4642, 'R'],
  leadUpper: ['14_02', 4458, 'R', true], rearUpper: ['14_03', 2481, 'R'],
  jabBody: ['14_03', 3514, 'L'], crossBody: ['14_03', 3241, 'R'], leadHookBody: ['13_18', 1748, 'L'], rearHookBody: ['13_17', 2215, 'R'],
}
const mirrorQ = (q) => { const o = []; BONES.forEach((n, i) => { const m = n.endsWith('.L') ? n.replace('.L', '.R') : n.endsWith('.R') ? n.replace('.R', '.L') : n, k = BONES.indexOf(m) * 4; o[i * 4] = q[k]; o[i * 4 + 1] = -q[k + 1]; o[i * 4 + 2] = -q[k + 2]; o[i * 4 + 3] = q[k + 3] }); return o }
const flip = (v) => [-v[0], v[1], v[2]]
const mirrorF = (f) => ({ q: mirrorQ(f.q), root: flip(f.root), footL: flip(f.footR), footR: flip(f.footL), handL: flip(f.handR), handR: flip(f.handL), shL: flip(f.shR), shR: flip(f.shL) })
// Guard loops: stretches where both hands stay up, nothing is thrown and the feet hold a proper stance.
function findLoops(count) {
  const found = []
  for (const file of ['14_01', '14_02', '14_03', '13_17', '13_18']) {
    const b = get(file), I = b.idx, F = b.frames, d = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]), len = 190
    for (let a = 60; a < F.length - len - 60; a += 20) {
      let hs = 0, hand = 0, lz = 0, turn = 0
      for (let f = a; f < a + len + 40; f += 5) {
        const p = F[f].p, q = F[f - 5].p, y = facing(b, f), Q = qy(-y)
        hs = Math.max(hs, d(p[I.LeftHand], q[I.LeftHand]), d(p[I.RightHand], q[I.RightHand])); hand += Math.max(0, p[I.Head][1] - Math.min(p[I.LeftHand][1], p[I.RightHand][1]) - 3) / 46
        lz += qrot(Q, [p[I.LeftFoot][0] - p[I.RightFoot][0], 0, p[I.LeftFoot][2] - p[I.RightFoot][2]])[2] / 46; let t = y - facing(b, f - 5); t = Math.atan2(Math.sin(t), Math.cos(t)); turn += Math.abs(t)
      }
      if (Math.abs(lz) < 2.2) continue
      found.push([hs * 1.2 + hand * 2 + turn * 1.5, file, a, a + len, lz < 0])
    }
  }
  found.sort((x, y) => x[0] - y[0]); const out = []
  for (const f of found) if (!out.some((o) => o[1] === f[1] && Math.abs(o[2] - f[2]) < 260)) { out.push(f); if (out.length === count) break }
  return out
}
const files = {}
const get = (f) => (files[f] ??= readBvh(path.join(ROOT, `assets-src/mocap/${f}.bvh`)))
const yawOf = (v) => Math.atan2(v[0], v[2]), qy = (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)]
function facing(b, f) {
  const p = b.frames[f].p, I = b.idx, h = [p[I.LeftUpLeg][0] - p[I.RightUpLeg][0], 0, p[I.LeftUpLeg][2] - p[I.RightUpLeg][2]], c = [p[I.LeftArm][0] - p[I.RightArm][0], 0, p[I.LeftArm][2] - p[I.RightArm][2]]
  void c; return yawOf([-h[2], 0, h[0]])
}
function convert(b, f, yaw, origin, scale) {
  const F = b.frames[f], I = b.idx, Y = qy(-yaw), q = []
  for (const n of BONES) {
    const [src, dir, next, mix] = MAP[n]
    let r = F.q[I[src]]
    if (mix) { const m = F.q[I[mix]], s = r[0] * m[0] + r[1] * m[1] + r[2] * m[2] + r[3] * m[3] < 0 ? -1 : 1; r = qnorm(r.map((v, i) => v + m[i] * s)) }
    if (dir) r = qmul(r, between(dir, b.joints[I[next]].off))
    q.push(...qnorm(qmul(Y, r)))
  }
  const P = (n) => { const p = F.p[I[n]]; return qrot(Y, [(p[0] - origin[0]) * scale, p[1] * scale, (p[2] - origin[2]) * scale]) }
  return { q, root: P('Hips'), footL: P('LeftFoot'), footR: P('RightFoot'), handL: P('LeftHand'), handR: P('RightHand'), shL: P('LeftArm'), shR: P('RightArm') }
}
const enc = (arr, k) => Buffer.from(Int16Array.from(arr, (v) => Math.round(Math.max(-1, Math.min(1, v / k)) * 32767)).buffer).toString('base64')
const out = { bones: BONES, fps: 60, clips: {} }
function pack(name, frames, extra) {
  for (let i = 1; i < frames.length; i++) for (let b = 0; b < BONES.length; b++) { let d = 0; for (let k = 0; k < 4; k++) d += frames[i].q[b * 4 + k] * frames[i - 1].q[b * 4 + k]; if (d < 0) for (let k = 0; k < 4; k++) frames[i].q[b * 4 + k] *= -1 }
  out.clips[name] = { n: frames.length, q: enc(frames.flatMap((f) => f.q), 1), root: enc(frames.flatMap((f) => f.root), 4), feet: enc(frames.flatMap((f) => [...f.footL, ...f.footR]), 4), ...extra }
}
const legLen = (b) => Math.hypot(...b.joints[b.idx.LeftLeg].off) + Math.hypot(...b.joints[b.idx.LeftFoot].off)
const tLeg = Math.hypot(...D('upperleg01.L', 'lowerleg01.L')) + Math.hypot(...D('lowerleg01.L', 'foot.L'))
const paths = {}
for (const [name, [file, peak, hand0, mir]] of Object.entries(PUNCHES)) {
  let hand = hand0
  const b = get(file), I = b.idx, S = hand === 'L' ? 'Left' : 'Right', scale = tLeg / legLen(b)
  const ext = (f) => { const p = b.frames[f].p; return Math.hypot(...[0, 1, 2].map((k) => p[I[`${S}Hand`]][k] - p[I[`${S}Arm`]][k])) }
  let hit = peak; for (let f = peak; f < peak + 16; f++) if (ext(f) > ext(hit)) hit = f
  // look back to where the hand starts its move, and on until it is home again
  const hs = (f) => { const p = b.frames[f].p, q = b.frames[f - 2].p; return Math.hypot(...[0, 1, 2].map((k) => p[I[`${S}Hand`]][k] - q[I[`${S}Hand`]][k])) / (2 * b.dt) * scale }
  let a = hit - 10; while (a > hit - 46 && hs(a) > 0.9) a--
  const z = Math.min(b.frames.length - 1, hit + 52)
  // straighten the clip so the blow travels towards +z: chest at launch to fist at impact
  const A = b.frames[a].p, H = b.frames[hit].p, mid = [0, 2].map((k) => (A[I.LeftArm][k] + A[I.RightArm][k]) / 2), yaw = Math.atan2(H[I[`${S}Hand`]][0] - mid[0], H[I[`${S}Hand`]][2] - mid[1])
  const o = [0, 1, 2].map((k) => (A[I.LeftFoot][k] + A[I.RightFoot][k]) / 2), fr = []
  for (let f = a; f <= z; f += 2) { const c = convert(b, f, yaw, o, scale); fr.push(mir ? mirrorF(c) : c) }
  if (mir) hand = hand === 'L' ? 'R' : 'L'
  const hf = Math.round((hit - a) / 2), h = fr[hf]
  pack(name, fr, { hit: hf, hand })
  // what the simulation needs: the fist's path, and how much the hips and body weight contributed
  const hy = (f) => { const [x, y, z2, w] = f.q; return Math.atan2(2 * (w * y + x * z2), 1 - 2 * (y * y + x * x)) }
  let spin = 0; for (let i = 1; i <= hf; i++) spin = Math.max(spin, Math.abs(hy(fr[i]) - hy(fr[i - 1])) * 60)
  paths[name] = { hand, hit: hf, fps: 60, spin: +Math.min(12, spin).toFixed(2), shift: +(h.root[2] - fr[0].root[2]).toFixed(3), fist: fr.map((f) => f[`hand${hand}`].map((v) => +v.toFixed(3))) }
  const lead = fr[0].footL[2] > fr[0].footR[2] ? 'L' : 'R'
  console.log(name.padEnd(13), `hit ${((hit - a) * b.dt).toFixed(2)}s`, 'lead foot', lead, 'fist', h[`hand${hand}`].map((v) => v.toFixed(2)).join(','), 'feet', fr[0].footL.map((v) => v.toFixed(2)).join(','), '|', fr[0].footR.map((v) => v.toFixed(2)).join(','), 'root y', fr[0].root[1].toFixed(2), '>', h.root[1].toFixed(2), `spin ${paths[name].spin} shift ${paths[name].shift} top ${Math.max(...Array.from({ length: hit - a }, (_, i) => hs(a + i))).toFixed(1)}m/s`)
}
for (const [i0, [, file, a, z, mir]] of findLoops(3).entries()) {
  const name = `guard${i0 || ''}`
  const b = get(file), scale = tLeg / legLen(b), fr = [], n = Math.floor((z - a) / 2), X = 20
  // follow the slow heading and drift so the loop stays on the spot
  const I = b.idx, avg = (f, fn) => { let s = null, c = 0; for (let k = -40; k <= 40; k += 8) { const v = fn(Math.max(0, Math.min(b.frames.length - 1, f + k))); s = s ? s.map((q, i) => q + v[i]) : [...v]; c++ } return s.map((v) => v / c) }
  for (let i = 0; i < n + X; i++) {
    const f = a + i * 2, y = avg(f, (k) => { const t = facing(b, k); return [Math.sin(t), Math.cos(t)] }), o = avg(f, (k) => [0, 1, 2].map((d) => (b.frames[k].p[I.LeftFoot][d] + b.frames[k].p[I.RightFoot][d]) / 2))
    const c = convert(b, f, Math.atan2(y[0], y[1]), o, scale); fr.push(mir ? mirrorF(c) : c)
  }
  for (let i = 0; i < X; i++) { const t = i / X, A = fr[n + i], B = fr[i]; for (const k of ['q', 'root', 'footL', 'footR']) B[k] = B[k].map((v, j) => { const s = k === 'q' && [0, 1, 2, 3].reduce((q, c) => q + A.q[(j & ~3) + c] * fr[i].q[(j & ~3) + c], 0) < 0 ? -1 : 1; return A[k][j] * s * (1 - t) + v * t }) }
  fr.length = n
  pack(name, fr, { loop: true })
  const m = fr[0]; console.log(name, file, a, mir ? 'mirrored' : '', n, 'feet', m.footL.map((v) => v.toFixed(2)).join(','), '|', m.footR.map((v) => v.toFixed(2)).join(','), 'hands', m.handL.map((v) => v.toFixed(2)).join(','), '|', m.handR.map((v) => v.toFixed(2)).join(','), 'root', m.root.map((v) => v.toFixed(2)).join(','))
}
fs.writeFileSync(path.join(ROOT, 'src/sim/paths.json'), JSON.stringify(paths))
fs.writeFileSync(path.join(ROOT, 'public/assets/motion.json'), JSON.stringify(out)); console.log((fs.statSync(path.join(ROOT, 'public/assets/motion.json')).size / 1e3).toFixed(0), 'KB')
