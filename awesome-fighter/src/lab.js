// Development only: contact sheets of poses and moves. Opened by tools/sheet.mjs through /?lab
import * as THREE from 'three'
import { Ink, inkMaterial } from './render/ink.js'
import { LOOKS } from './render/looks/index.js'
import { joints, sample, solve, moveTracks, N, blend } from './anim/rig.js'
import { COMP, byId, system, BOXES } from './data/roster.js'
import { SUB } from './sim/state.js'

export function sheet({ id, cells, cols = 8, w = 200, h = 190, k = 0.62, pal = 0, boxes = false, bg = '#6d7f8f' }) {
  const rows = Math.ceil(cells.length / cols), W = cols * w, H = rows * h, c = document.createElement('canvas'), r = new THREE.WebGLRenderer({ canvas: c, antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(W, H, false); r.setClearColor(bg); r.outputColorSpace = THREE.SRGBColorSpace
  const cam = new THREE.OrthographicCamera(0, W, H, 0, -10, 10), scene = new THREE.Scene(), k1 = new Ink(400000), m = new THREE.Mesh(k1.geo, inkMaterial()); m.material.fragmentShader = m.material.fragmentShader.replace('gl_FragColor = vec4(col, vC.a);', 'gl_FragColor = vec4(pow(col, vec3(1.0/2.2)), vC.a);'); m.frustumCulled = false; scene.add(m)
  const def = byId[id], look = LOOKS[id], T = moveTracks(def, system, COMP[id]), J = joints(), v = new Float64Array(N), box = BOXES()[id]; const labels = []
  cells.forEach((q, i) => {
    const X = (i % cols) * w + w * (q.ox ?? 0.42), Y = H - (Math.floor(i / cols) * h + h - 14), mv = COMP[id].ix[q.m]; k1.at(X, Y, q.face ?? 1, k); if (mv != null) sample(T.list[mv], q.t, v); else sample(T.states[q.m], q.t ?? 0, v); if (q.mix) blend(v.slice(), v, 1, v)
    solve(v, def.body, J); const ch = look.chains?.(def.body) ?? {}, Wd = (x, y) => [X + x * k * k1.f, Y + y * k], chs = Object.values(ch); for (const q of chs) { q.len *= k; q.o.grav *= k } for (let n = 0; n < 60; n++) look.step?.(J, Wd, ch, n, k1.f, Y + 2, v); k1.tube([[-150, -1], [150, -1]], () => 1, '#4b5a68', { mat: 3, cap: 0 }); look.draw(k1, J, { p: look.palettes[q.pal ?? pal], e: q.e ?? v.e, hs: v.hs, ch, t: 0, blink: 0, st: q.m[0] === 't' && /^t(\d|su)/.test(q.m) ? 1 : 0, v, r: def.body.head })
    if (boxes && mv != null) { const F = box.moves[mv], dr = (b, col) => { const [a, y0, d, y1] = b.map((n) => n / SUB); k1.tube([[a, y0], [d, y0], [d, y1], [a, y1], [a, y0]], () => 1.4, col, { mat: 3, cap: 0 }) }; for (const b of F.hurt[Math.min(F.hurt.length, q.t) - 1] ?? []) dr(b, '#30ff60'); for (const h of F.hit) for (const b of h[q.t - 1] ?? []) dr(b, '#ff3030') } labels.push(`${q.m}${q.t != null ? ` ${q.t}` : ''}`)
  })
  k1.end(); r.render(scene, cam); const o = document.createElement('canvas'); o.width = W; o.height = H; const g = o.getContext('2d'); g.drawImage(c, 0, 0); g.font = '12px sans-serif'; g.fillStyle = '#fff'; labels.forEach((t, i) => g.fillText(t, (i % cols) * w + 5, Math.floor(i / cols) * h + 13)); r.dispose(); return o.toDataURL('image/png')
}
// the telling frames of every move: wind-up, contact, follow-through
export function moveCells(id, names) { const L = COMP[id].list.filter((m) => (names ? names.includes(m.name) : !m.name.endsWith('+'))); return L.flatMap((m) => { const h = m.hits, s = h.length ? h[0].at : m.shots[0]?.at ?? m.s ?? 6, e = h.length ? h.at(-1).at : s; return m.script ? [2, Math.floor(m.script.rel / 2), m.script.rel, m.script.rel + 6].map((t) => ({ m: m.name, t })) : [Math.max(1, s - 2), s, ...(e !== s ? [e] : []), Math.min(m.total, e + 7)].map((t) => ({ m: m.name, t })) }) }
export const stateCells = () => [['idle', 0], ['idle', 34], ['walkF', 0], ['walkF', 8], ['walkF', 16], ['walkB', 9], ['crouch'], ['prej'], ['air'], ['airUp'], ['airDown'], ['land'], ['dash'], ['bdash'], ['adash'], ['guard'], ['guardc'], ['reelH'], ['reelL'], ['reelB'], ['reelC'], ['stag', 0], ['crumple', 30], ['crumple', 60], ['jug'], ['down'], ['rise', 7], ['tech'], ['fcan'], ['win', 30], ['intro', 10], ['lose']].map(([m, t]) => ({ m, t }))
