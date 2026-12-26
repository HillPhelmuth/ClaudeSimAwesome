// Minimal BVH reader that returns world rotations and positions per joint per frame.
import fs from 'node:fs'
export const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
export const qrot = (q, v) => { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx] }
export const qinv = (q) => [-q[0], -q[1], -q[2], q[3]]
export const qnorm = (q) => { const l = Math.hypot(...q) || 1; return q.map((v) => v / l) }
export const axis = (a, deg) => { const r = (deg * Math.PI) / 360, s = Math.sin(r); return [a === 0 ? s : 0, a === 1 ? s : 0, a === 2 ? s : 0, Math.cos(r)] }
export const between = (a, b) => { const la = Math.hypot(...a), lb = Math.hypot(...b), d = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (la * lb), c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]].map((v) => v / (la * lb)); return qnorm([...c, 1 + d]) }
export function readBvh(file) {
  const L = fs.readFileSync(file, 'utf8').split(/\r?\n/), joints = [], stack = []
  let i = 0, cur = null, end = false
  for (; !L[i].startsWith('MOTION'); i++) {
    const t = L[i].trim().split(/\s+/)
    if (t[0] === 'ROOT' || t[0] === 'JOINT') { cur = { name: t[1], parent: stack.length ? stack.at(-1) : -1, off: null, ch: [] }; joints.push(cur) }
    else if (t[0] === 'End') end = true
    else if (t[0] === '{') stack.push(end ? -9 : joints.length - 1)
    else if (t[0] === '}') { if (stack.pop() === -9) end = false }
    else if (t[0] === 'OFFSET' && !end) cur.off = t.slice(1, 4).map(Number)
    else if (t[0] === 'CHANNELS') cur.ch = t.slice(2)
  }
  const n = +L[i + 1].split(':')[1], dt = +L[i + 2].split(':')[1], frames = []
  for (let f = 0; f < n; f++) {
    const v = L[i + 3 + f].trim().split(/\s+/).map(Number), q = [], p = []
    let k = 0
    joints.forEach((j, a) => {
      let pos = [0, 0, 0], r = [0, 0, 0, 1]
      for (const c of j.ch) { const x = v[k++]; const ax = 'XYZ'.indexOf(c[0]); if (c.endsWith('position')) pos[ax] = x; else r = qmul(r, axis(ax, x)) }
      if (j.parent < 0) { q[a] = r; p[a] = pos } else { q[a] = qmul(q[j.parent], r); const o = qrot(q[j.parent], j.off); p[a] = [0, 1, 2].map((d) => p[j.parent][d] + o[d]) }
    })
    frames.push({ q, p })
  }
  return { joints, idx: Object.fromEntries(joints.map((j, a) => [j.name, a])), frames, dt }
}
