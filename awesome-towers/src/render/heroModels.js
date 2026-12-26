import { J, along, posOf } from './batch.js'
import { shape } from './geo.js'
import { TAU, arm, ease, legs, mix, sat } from './rig.js'

const P = {
  ranger: { main: '#3f8a5c', dark: '#24543f', trim: '#e7c873', skin: '#e8b48c', cape: '#2e6b4c', capeTop: '#57a874', leg: '#6b4c37', hair: '#d4713a' },
  warden: { main: '#c67a33', dark: '#6d4326', trim: '#f4d58a', skin: '#b67a55', cape: '#8c2f2a', capeTop: '#c2493b', leg: '#5a5468', hair: '#3a2a2a' },
  alchemist: { main: '#a3382f', dark: '#4b2434', trim: '#ffb454', skin: '#c98d68', cape: '#5a2238', capeTop: '#8e3440', leg: '#39313f', hair: '#2b2030' },
  storm: { main: '#3c6fc4', dark: '#27407f', trim: '#cfeaff', skin: '#f0cdb4', cape: '#4a86dd', capeTop: '#9fd4ff', leg: '#e6ecf7', hair: '#eef6ff' },
}
export function defineHeroes(B) {
  for (const c in P) {
    const p = P[c], big = c === 'warden' ? 1.25 : 1
    B.define(c + '.torso', shape((s) => {
      s.box(0.5 * big, 0.5, 0.32 * big, p.main, { at: [0, 0.28, 0], taper: 1.22, r: 0.09, top: p.main })
      s.box(0.46 * big, 0.12, 0.34 * big, p.dark, { at: [0, 0.03, 0] }).box(0.12, 0.13, 0.04, p.trim, { at: [0, 0.03, -0.17 * big - 0.01] })
      s.cyl(0.34 * big, 0.24 * big, 0.26, c === 'storm' || c === 'alchemist' ? p.main : p.dark, { at: [0, -0.1, 0], n: 9 })
      if (c === 'ranger') s.box(0.09, 0.62, 0.36, '#7a5233', { at: [0, 0.27, 0], rot: [0, 0, 0.7] }).cyl(0.1, 0.12, 0.55, '#7a5233', { at: [0.14, 0.35, 0.24], rot: [0, 0, -0.4] }).cone(0.05, 0.16, '#f2f2f2', { at: [0.25, 0.68, 0.24], n: 4 }).cone(0.05, 0.16, '#f2f2f2', { at: [0.32, 0.62, 0.24], n: 4 })
      if (c === 'warden') { s.box(0.5, 0.36, 0.1, p.trim, { at: [0, 0.32, -0.22], r: 0.04 }); for (const q of [-1, 1]) s.ball(0.23, '#d7dbe8', { at: [q * 0.42, 0.52, 0], scale: [1, 0.8, 1], d: 1 }).cone(0.07, 0.2, p.trim, { at: [q * 0.5, 0.7, 0], rot: [0, 0, -q * 0.5], n: 5 }) }
      if (c === 'alchemist') { s.box(0.08, 0.66, 0.36, '#6e4a33', { at: [0, 0.27, 0], rot: [0, 0, -0.7] }); for (const [x, y, col] of [[-0.16, 0.12, '#ff7b3a'], [0, 0.27, '#8cff7a'], [0.15, 0.42, '#b98cff']]) s.cyl(0.045, 0.03, 0.12, col, { at: [x, y, -0.21], n: 6, glow: 1.3 }) }
      if (c === 'storm') { s.ring(0.27, 0.045, p.trim, { at: [0, 0.53, 0], rot: [Math.PI / 2, 0, 0] }).ball(0.08, '#8fe0ff', { at: [0, 0.4, -0.2], glow: 2, d: 1 }); for (const q of [-1, 1]) s.box(0.13, 0.62, 0.05, p.trim, { at: [q * 0.1, -0.22, -0.23], rot: [-0.08, 0, 0] }) }
    }))
    B.define(c + '.head', shape((s) => {
      s.ball(0.235, p.skin, { at: [0, 0.2, 0], scale: [0.95, 1.05, 0.95] })
      for (const q of [-1, 1]) s.box(0.055, 0.1, 0.03, '#1d1726', { at: [q * 0.085, 0.2, -0.215], r: 0.012 })
      if (c === 'ranger') s.cone(0.31, 0.52, p.main, { at: [0, 0.38, 0.07], rot: [0.35, 0, 0], n: 9 }).ring(0.25, 0.06, p.dark, { at: [0, 0.22, 0.01], rot: [0.12, 0, 0], n: 14 }).box(0.3, 0.08, 0.08, p.hair, { at: [0, 0.34, -0.19], rot: [0.3, 0, 0.12] })
      if (c === 'warden') s.ball(0.27, '#d7dbe8', { at: [0, 0.27, 0.02], scale: [1, 0.86, 1.05], d: 1 }).box(0.06, 0.26, 0.05, p.trim, { at: [0, 0.23, -0.27] }).box(0.36, 0.2, 0.14, p.hair, { at: [0, 0.03, -0.17], taper: 1.4 }).box(0.07, 0.14, 0.5, '#c2493b', { at: [0, 0.54, 0.06] })
      if (c === 'alchemist') { s.ball(0.25, p.hair, { at: [0, 0.27, 0.05], scale: [1.05, 0.95, 1.05], d: 1 }).cone(0.09, 0.3, '#5a4a3c', { at: [0, 0.12, -0.32], rot: [-1.75, 0, 0], n: 7 }).cyl(0.36, 0.36, 0.035, p.dark, { at: [0, 0.39, 0], n: 14 }).cyl(0.21, 0.19, 0.24, p.dark, { at: [0, 0.5, 0], n: 12 }); for (const q of [-1, 1]) s.cyl(0.075, 0.075, 0.06, '#ffc45a', { at: [q * 0.095, 0.22, -0.22], rot: [Math.PI / 2, 0, 0], glow: 1.5 }) }
      if (c === 'storm') { s.ball(0.26, p.hair, { at: [0, 0.27, 0.05], scale: [1, 0.95, 1.05] }).cone(0.13, 0.62, p.hair, { at: [0, 0.12, 0.27], rot: [2.75, 0, 0], n: 7 }); for (let i = -1; i <= 1; i++) s.cone(0.04, 0.28 - Math.abs(i) * 0.08, '#8fe0ff', { at: [i * 0.13, 0.52, -0.06], rot: [0, 0, -i * 0.3], n: 4, glow: 1.6 }) }
    }))
    B.define(c + '.leg', shape((s) => s.cyl(0.1 * big, 0.085 * big, 1, p.leg, { at: [0, 0.5, 0], n: 7 })))
    B.define(c + '.foot', shape((s) => s.box(0.19 * big, 0.17, 0.34, p.dark, { at: [0, 0, -0.05] }).cyl(0.11 * big, 0.12 * big, 0.2, p.dark, { at: [0, 0.12, 0.03], n: 7 })))
    B.define(c + '.arm', shape((s) => s.cyl(0.085 * big, 0.075 * big, 1, c === 'warden' ? '#8a8fa6' : p.main, { at: [0, 0.5, 0], n: 7 })))
    B.define(c + '.hand', shape((s) => s.ball(0.095 * big, c === 'warden' ? '#5a5468' : p.dark, { d: 1 })))
    B.define(c + '.cape', shape((s) => s.box(0.56 * big, 0.36, 0.05, p.cape, { at: [0, -0.17, 0], r: 0.02, top: p.capeTop })))
  }
  const wood = '#8d5a34'
  B.define('bow', shape((s) => { for (const q of [-1, 1]) s.cyl(0.035, 0.022, 0.62, wood, { at: [0, q * 0.32, -0.08], rot: [q * 0.42, 0, 0], n: 6 }).cone(0.05, 0.14, '#ffe08a', { at: [0, q * 0.62, 0.05], rot: [q > 0 ? 0.3 : Math.PI - 0.3, 0, 0], n: 5 }); s.box(0.07, 0.2, 0.08, '#3b2a22', { at: [0, 0, -0.17] }) }))
  B.define('string', shape((s) => s.cyl(0.012, 0.012, 1, '#fff6d8', { at: [0, 0.5, 0], n: 4 })), 'glow')
  B.define('hammer', shape((s) => s.cyl(0.045, 0.045, 1.25, '#6d4a32', { at: [0, 0.2, 0], n: 7 }).box(0.62, 0.34, 0.34, '#c9cfe0', { at: [0, 0.86, 0], r: 0.07 }).box(0.16, 0.38, 0.38, '#ffcf6a', { at: [0, 0.86, 0], r: 0.03 }).box(0.05, 0.2, 0.2, '#ff9a4a', { at: [0.32, 0.86, 0], glow: 1.8 }).box(0.05, 0.2, 0.2, '#ff9a4a', { at: [-0.32, 0.86, 0], glow: 1.8 })))
  B.define('flask', shape((s) => s.ball(0.12, '#ffffff', { scale: [1, 1.05, 1], glow: 1.2 }).cyl(0.045, 0.04, 0.12, '#e8d9b8', { at: [0, 0.14, 0], n: 7 })))
  B.define('staff', shape((s) => s.cyl(0.035, 0.03, 1.5, '#dfe9ff', { n: 7 }).ring(0.17, 0.03, '#ffe08a', { at: [0, 0.9, 0], n: 16, arc: 5 })))
  B.define('orb', shape((s) => s.ball(0.11, '#8fe6ff', { glow: 2.2 })), 'glow')
  B.define('wing', shape((s) => { s.box(1.35, 0.04, 0.5, '#f6e6bd', { at: [0.72, 0, 0.1], rot: [0, 0.28, 0.1], r: 0.015, top: '#fff6dc' }).cyl(0.03, 0.02, 1.5, '#8d5a34', { at: [0.72, 0.03, -0.18], rot: [0, 0.28, Math.PI / 2 + 0.1], n: 5 }) }))
  B.define('bubble', shape((s) => s.ball(1.75, '#ffb95e', { d: 3 })), 'add')
}

export function drawHero(B, h, time, o = {}) {
  const c = h.cls, sp = Math.hypot(h.vel[0], h.vel[2]), run = sat(sp / 7), air = h.grounded ? 0 : 1, ph = h.stride / 2.7 * TAU, t = h.animT, tint = o.tint ?? [1, 1, 1]
  const fx = -Math.sin(h.face), fz = -Math.cos(h.face), fwd = (h.vel[0] * fx + h.vel[2] * fz) / 8, side = (h.vel[0] * fz - h.vel[2] * fx) / 8
  const bob = h.grounded ? Math.abs(Math.sin(ph)) * 0.06 * run : 0, idle = Math.sin(time * 2.2) * 0.012 * (1 - run)
  let flip = 0
  if (h.anim === 'flip' && t < 0.42 && air) flip = -ease(t / 0.42) * TAU
  const slam = h.slamming || (h.anim === 'slam' && t < 0.3)
  const root = J(null, h.pos[0], h.pos[1], h.pos[2], 0, h.face)
  const lean = h.gliding ? -0.75 : slam ? -0.35 : -fwd * 0.2
  const body = J(J(root, 0, 0.78 + bob + idle, 0, flip), 0, 0, 0, lean, 0, side * 0.12)
  legs(B, h.gliding || flip ? J(body, 0, -0.78, 0, h.gliding ? -0.35 : 0) : root, { leg: c + '.leg', foot: c + '.foot', tint, hip: 0.78 + (air ? 0 : bob), w: c === 'warden' ? 0.17 : 0.13, len: 0.4, phase: ph, k: run, reach: 0.46, lift: 0.34, air })
  B.put(c + '.torso', body, tint)
  const look = J(body, 0, 0.56, 0, sat(1) * (h.pitch * 0.5) - lean * 0.8, 0, 0)
  B.put(c + '.head', look, tint)
  const swing = Math.sin(ph) * 0.34 * run
  let R = [0.34, 0.12, -0.1 + swing], L = [-0.34, 0.12, -0.1 - swing], wrot = [0, 0, 0]
  const aimP = h.pitch
  if (h.gliding) { R = [0.42, 0.95, -0.05]; L = [-0.42, 0.95, -0.05] } else if (h.grapple) { R = [0.12, 0.95, -0.35] } else if (c === 'ranger' && (h.charge > 0 || h.attackT > 0 || h.scoped)) { const q = h.charge; L = [-0.12, 0.42 + Math.sin(aimP) * 0.4, -0.6 * Math.cos(aimP)]; R = [0.18, 0.44 + Math.sin(aimP) * (-0.1), -0.32 + q * 0.42] } else if (c === 'warden') {
    if (slam) { R = [0.16, 1.05 - ease(t * 3) * 0.3, -0.1]; L = [-0.12, 1.0, -0.05]; wrot = [0.9, 0, 0] } else if (h.attackT > 0 || t < 0.45) {
      if (h.anim === 'swingR' || h.anim === 'swingL') { const d = h.anim === 'swingR' ? 1 : -1, a = mix(1.5, -1.5, ease(t / 0.24)) * d; R = [Math.sin(a) * 0.62, 0.32, -Math.cos(a) * 0.62]; L = [R[0] - 0.12, 0.25, R[2] + 0.12]; wrot = [-1.45, -a, 0] } else if (h.anim === 'heavy') { const a = ease(t / 0.24); R = [0.14, mix(1.15, 0.1, a), mix(0.1, -0.6, a)]; L = [-0.08, R[1] - 0.1, R[2] + 0.1]; wrot = [mix(0.8, -1.9, a), 0, 0] } else if (h.anim === 'throw') R = [0.25, 0.7, mix(0.3, -0.7, ease(t / 0.2))]
    }
    if (!h.attackT && !slam) wrot = [-0.5 + swing, 0, -0.25]
  } else if (h.attackT > 0 || h.anim === 'cast' && t < 0.3) { const k = ease(1 - t * 3); R = [0.2, 0.5 + Math.sin(aimP) * 0.45, -0.62 * Math.cos(aimP) - k * 0.08] }
  const sw = c === 'warden' ? 0.34 : 0.27, hold = J(body, ...R)
  arm(B, body, c + '.arm', c + '.hand', [sw, 0.46, 0], R, 0.3, tint, 1); arm(B, body, c + '.arm', c + '.hand', [-sw, 0.46, 0], L, 0.3, tint, -1)
  if (c === 'ranger') { const bow = J(body, ...L, h.charge > 0 || h.attackT > 0 ? aimP - lean : 0.2, 0, h.charge > 0 || h.attackT > 0 ? 0.12 : 1.0); B.put('bow', bow, tint); if (h.charge > 0) { const s = posOf(body, ...R); for (const q of [-1, 1]) { const e = posOf(bow, 0, q * 0.6, 0.03); B.put('string', along(e, [s[0] - e[0], s[1] - e[1], s[2] - e[2]], 1, Math.hypot(s[0] - e[0], s[1] - e[1], s[2] - e[2]))) } const e = posOf(bow, 0, 0, -0.25); B.put('arrow', along(s, [e[0] - s[0], e[1] - s[1], e[2] - s[2]], 1), [1 + h.charge, 1 + h.charge * 0.8, 1]) } }
  if (c === 'warden' && !h.hammerOut) B.put('hammer', J(hold, 0, 0, 0, ...wrot), tint)
  if (c === 'alchemist') B.put('flask', J(hold, 0, -0.02, -0.1), h.cdB <= 0 ? [1.5, 0.75, 0.3] : [0.5, 0.45, 0.6])
  if (c === 'storm') { const st = J(hold, 0, 0.1, 0, h.attackT > 0 ? -1.1 : -0.12, 0, 0); B.put('staff', st, tint); B.put('orb', J(st, 0, 0.9, 0, 0, 0, 0, 1 + Math.sin(time * 6) * 0.12 + h.attackT)) }
  if (h.gliding) for (const q of [-1, 1]) B.put('wing', J(body, q * 0.05, 0.98, 0, 0.75, 0, Math.sin(time * 9) * 0.03 * q, q, 1, 1.3), tint)
  let cp = J(body, 0, 0.52, 0.19, 0.12 + Math.max(0, fwd) * 0.7 + (air ? 0.4 : 0) + Math.sin(time * 5) * 0.05 * (0.3 + run))
  for (let i = 0; i < 3; i++) { B.put(c + '.cape', cp, tint); cp = J(cp, 0, -0.33, 0, (i ? -0.1 : 0.05) + Math.max(0, fwd) * 0.16 + Math.sin(time * 6 - i) * 0.1 * (0.25 + run + air), 0, 0, 1.06, 1, 1) }
  if (h.bubble > 0) B.put('bubble', J(null, h.pos[0], h.pos[1] + 0.95, h.pos[2], 0, time, 0, 1 + Math.sin(time * 8) * 0.02), [0.1, 0.07, 0.03])
  if (h.has('orbithammer') && c === 'warden' && !h.dead) B.put('hammer', J(null, h.pos[0] + Math.cos(h.orbit) * 2.6, h.pos[1] + 1, h.pos[2] + Math.sin(h.orbit) * 2.6, 1.57, -h.orbit * 3, 0, 0.8), [1.3, 1.2, 1])
}
