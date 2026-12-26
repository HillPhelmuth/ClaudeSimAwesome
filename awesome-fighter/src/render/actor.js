// Puts a living body on what the simulation says: picks the pose, blends between them, swings the scarf, draws the smear.
import * as THREE from 'three'
import { Ink, curve, inkMaterial, rgb } from './ink.js'
import { LOOKS } from './looks/index.js'
import { drawProp } from './props.js'
import { N, blend, joints, moveTracks, sample, solve } from '../anim/rig.js'
import { COMP, byId, system } from '../data/roster.js'
import { F, FB, G, PH, ST, SUB } from '../sim/state.js'

const tracks = {}, tracksFor = (id) => (tracks[id] ??= moveTracks(byId[id], system, COMP[id]))
const PART = { hn: 'haN', hf: 'haF', both: 'haN', arm: 'haN', fn: 'toN', leg: 'toN', ff: 'toF', feet: 'toN', kn: 'knN', wp: 'tip', wpt: 'tip', fans: 'tip', head: 'head', body: null }, ROOT = { haN: 'elN', haF: 'elF', toN: 'knN', toF: 'knF', knN: 'hiN', tip: 'haN', head: 'chest' }
export class Actor {
  constructor(i, id, pal = 0) {
    this.i = i; this.id = id; this.def = byId[id]; this.look = LOOKS[id]; this.pal = pal; this.T = tracksFor(id); this.J = joints(); this.J2 = joints(); this.v = new Float64Array(N); this.from = new Float64Array(N); this.tmp = new Float64Array(N); this.mixT = 0; this.mixN = 1; this.key = ''; this.clock = i * 17; this.stance = 0; this.ch = this.look.chains?.(this.def.body) ?? {}; this.flash = [1, 1, 1, 0]; this.hot = 0; this.hotP = [0, 0]; this.shake = 0; this.blinkT = 90; this.ghosts = []
    this.ink = new Ink(30000); this.mat = inkMaterial(); this.mesh = new THREE.Mesh(this.ink.geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 100
    this.shMat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { uA: { value: 0.42 }, uSkew: { value: -0.5 }, uC: { value: new THREE.Vector3(0.01, 0.01, 0.03) } }, vertexShader: 'uniform float uSkew; varying float vH; void main(){ float h = max(position.y, 0.0); vH = h; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x + h * uSkew, -1.0, -h * 0.95, 1.0); }', fragmentShader: 'uniform float uA; uniform vec3 uC; varying float vH; void main(){ gl_FragColor = vec4(uC, 1.0); if (uA < 0.01) discard; }' })
    this.shadow = new THREE.Mesh(this.ink.geo, this.shMat); this.shadow.frustumCulled = false; this.shadow.renderOrder = 90; this.shMat.blending = THREE.CustomBlending; this.shMat.blendEquation = THREE.MinEquation; this.shMat.blendSrc = THREE.OneFactor; this.shMat.blendDst = THREE.OneFactor
  }
  get p() { return this.look.palettes[this.pal % this.look.palettes.length] }
  add(scene) { scene.add(this.shadow, this.mesh) }
  remove(scene) { scene.remove(this.shadow, this.mesh); this.ink.geo.dispose(); this.mat.dispose(); this.shMat.dispose() }
  loop(name, t) { const k = this.T.states[name], n = k.at(-1)[0]; return sample(k, n ? t % n : 0, this.tmp) }
  // which pose, and a key that changes whenever the body starts doing something new
  pose(w) {
    const s = w.s, o = FB(this.i), q = FB(1 - this.i), st = s[o + F.st], t = s[o + F.t], S = this.T.states, one = (n, tt = 0) => sample(S[n], tt, this.tmp), ph = s[G.phase], pt = s[G.pt]
    if (ph === PH.INTRO && st === ST.IDLE) return s[G.round] === 0 ? ['intro', one('intro', pt)] : ['idle', this.loop('idle', this.clock)]
    if ((ph === PH.OVER || ph === PH.DONE) && st === ST.IDLE && s[G.winner] !== this.i) return ['lose', one('lose')]
    switch (st) {
      case ST.IDLE: case ST.WALKB: case ST.CROUCH: {
        const m = s[q + F.mv], near = Math.abs(s[q + F.x] - s[o + F.x]) < 260 * SUB, thr = near && s[q + F.st] === ST.MOVE && m >= 0 && w.c[1 - this.i].list[m].hits.length && s[q + F.t] <= w.c[1 - this.i].list[m].hits.at(-1).to, back = st === ST.WALKB || (st === ST.CROUCH && this.holdBack)
        if (thr && back) return st === ST.CROUCH ? ['guardc', one('guardc')] : ['guard', one('guard')]; if (st === ST.CROUCH) return ['crouch', one('crouch')]; return st === ST.WALKB ? ['walkB', this.loop('walkB', t)] : ['idle', this.loop(s[o + F.stance] && S.idleT ? 'idleT' : 'idle', this.clock)]
      }
      case ST.WALKF: return ['walkF', this.loop('walkF', t)]
      case ST.PREJ: return ['prej', one('prej')]
      case ST.AIR: { const vy = s[o + F.vy] / SUB; return ['air', vy > 5 ? one('airUp') : vy < -5 ? one('airDown') : one('air')] }
      case ST.LAND: return ['land', one('land')]
      case ST.DASH: return ['dash', one('dash')]
      case ST.BDASH: return ['bdash', one('bdash')]
      case ST.ADASH: return ['adash', one(s[o + F.a] > 0 ? 'adash' : 'air')]
      case ST.FCAN: return ['fcan', one('fcan')]
      case ST.MOVE: { const m = w.c[this.i].list[s[o + F.mv]]; return [`m${s[o + F.mv]}:${t < this.lastMT ? (this.mvN = (this.mvN ?? 0) + 1) : this.mvN}`, sample(this.T.list[m.ix], t, this.tmp)] }
      case ST.GUARD: return ['guard', this.recoil('guard', s[o + F.stun], t)]
      case ST.GUARDC: return ['guardc', one('guardc')]
      case ST.REEL: { const n = ['reelH', 'reelL', 'reelB'][s[o + F.reel]]; return [`${n}${s[o + F.hitN]}`, this.settle(n, 'idle', t, t + s[o + F.stun])] }
      case ST.REELC: return [`reelC${s[o + F.hitN]}`, this.settle('reelC', 'crouch', t, t + s[o + F.stun])]
      case ST.STAG: return s[o + F.b] ? ['crumple', one('crumple', t)] : ['stag', this.loop('stag', t)]
      case ST.JUG: { const v = one('jug'), vy = s[o + F.vy] / SUB, n = s[o + F.hitN]; v[15] = vy > 0 ? -50 - vy * 4 : -62 + Math.max(-10, vy) * 1.5; if (s[o + F.kd] === 2 && Math.abs(s[o + F.vx]) > 5 * SUB) v[15] = -t * 16; return [`jug${n}`, v] }
      case ST.DOWN: case ST.DEAD: { const v = one('down'); if (st === ST.DOWN || t < 14) v[1] += Math.max(0, Math.sin(Math.min(t, 12) / 12 * Math.PI)) * 0.1; return ['down', v] }
      case ST.RISE: return ['rise', one('rise', t)]
      case ST.TECH: return ['tech', one('tech')]
      case ST.WIN: return ['win', sample(S.win, S.win.at(-1)[0] ? (t < S.win.at(-1)[0] ? t : S.win.at(-1)[0] * 0.4 + ((t - S.win.at(-1)[0]) % (S.win.at(-1)[0] * 0.6))) : 0, this.tmp)]
      case ST.HELD: { const m = w.c[1 - this.i].list[s[q + F.mv]], tt = s[q + F.t]; let a = m?.script?.vic[0], b = a; if (!a) return ['held', one('reelB')]; for (const k of m.script.vic) { if (k[0] <= tt) a = k; b = k; if (k[0] > tt) break } const v = sample(S[a[4]] ?? S.reelB, 0, this.tmp), u = Math.min(1, (tt - a[0]) / Math.max(1, b[0] - a[0])); v[15] += -(a[3] + (b[3] - a[3]) * u); return [`held${a[0]}`, v] }
      default: return ['idle', this.loop('idle', this.clock)]
    }
  }
  settle(from, to, t, n) { const a = sample(this.T.states[from], 0, this.tmp), k = Math.max(0, (t - n * 0.4) / (n * 0.6)); return k > 0 ? blend(a.slice(), Object.assign(this.loop(to, 0), { hs: a.hs, e: a.e }), Math.min(1, k * k * 0.85), a) : a }
  recoil(n, stun) { const v = sample(this.T.states[n], 0, this.tmp); v[0] -= Math.min(0.1, stun * 0.006); return v }
  // one game tick
  tick(w, moving) {
    const s = w.s, o = FB(this.i); if (moving) this.clock++; if (this.hot > 0.02) this.hot *= 0.8; else this.hot = 0; this.flash[3] *= 0.72; if (this.flash[3] < 0.02) this.flash[3] = 0; if (this.blinkT-- < -4) this.blinkT = 80 + ((this.clock * 37) % 150)
    for (const g of this.ghosts) g.t++; this.ghosts = this.ghosts.filter((g) => g.t < 14)
    const [key, v] = this.pose(w); if (key !== this.key) { this.from.set(this.v); this.from[15] -= Math.round((this.from[15] - v[15]) / 360) * 360; this.mixN = this.mixT = this.cut ? 0 : /^(m|reel|jug|guard|held|crumple|stag)/.test(key) ? 2 : /^(walk|idle|crouch)/.test(key) ? 5 : 3; this.key = key; this.cut = false } this.lastMT = s[o + F.st] === ST.MOVE ? s[o + F.t] : 0
    if (this.mixT > 0) { blend(this.from, v, 1 - this.mixT / (this.mixN + 1), this.v); this.mixT-- } else { this.v.set(v); this.v.hs = v.hs; this.v.e = v.e } this.x = s[o + F.x] / SUB; this.y = s[o + F.y] / SUB; this.f = s[o + F.face]; this.stance = s[o + F.stance]; solve(this.v, this.def.body, this.J)
    const st = s[o + F.stop]; this.sx = st > 0 && (s[o + F.st] >= ST.GUARD && s[o + F.st] <= ST.JUG || s[o + F.st] === ST.STAG || s[o + F.st] === ST.HELD) ? (st & 1 ? 1 : -1) * Math.min(5, 1 + st * 0.35) * (this.calm ? 0.35 : 1) : 0
    if (st <= 0 || moving) { const W = (x, y) => [this.x + this.sx + x * this.f, this.y + y]; this.look.step?.(this.J, W, this.ch, this.clock, this.f, 3, this.v, this) } this.arc(w)
  }
  // the swoosh: re-pose the last few sub-frames of a swing and join the fist's path into a blade of colour
  arc(w) {
    this.sw = null; const s = w.s, o = FB(this.i); if (s[o + F.st] !== ST.MOVE) return; const m = w.c[this.i].list[s[o + F.mv]], t = s[o + F.t]; if (!m.hits.length || m.name === 'brk') return; const h = m.hits.find((q) => t >= q.at - 1 && t <= q.at + 4) ?? (m.hits.length && t > m.hits.at(-1).at && t <= m.hits.at(-1).to + 1 ? { ...m.hits.at(-1), at: t - 2 } : null); if (!h) return; const tip = PART[m.part]; if (!tip) return; const T = this.T.list[m.ix], end = Math.min(t, h.at + 2), a = [], b = [], age = t - h.at; for (let u = Math.max(0.5, h.at - 2.6); u <= end + 0.01; u += 0.3) { solve(sample(T, u, this.tmp), this.def.body, this.J2); const p = this.J2[tip], q = this.J2[ROOT[tip]]; a.push([p[0] + (p[0] - q[0]) * 0.14, p[1] + (p[1] - q[1]) * 0.14]); b.push([p[0] + (q[0] - p[0]) * 0.5, p[1] + (q[1] - p[1]) * 0.5]) } if (a.length > 2) this.sw = { a, b, k: Math.max(0, 1 - Math.max(0, age) / 5), col: this.p.aura }
  }
  draw(dark = 1) {
    const k = this.ink, u = this.mat.uniforms; k.begin(); k.at(this.x + this.sx, this.y, this.f); if (this.prop) { if (!this.prop.hide) drawProp(k, this.prop, /^(jug|held)/.test(this.key) ? this.v[15] : 0, this.clock, this.hot); k.end(); u.uFlash.value.set(...this.flash); u.uHot.value.set(this.hotP[0], this.hotP[1], this.hot, 260); u.uDark.value = dark; this.shMat.uniforms.uA.value = this.y > 260 || this.prop.y > 200 ? 0 : 1; return } if (this.big) this.J.head[1] += 8
    const c = { p: this.p, e: this.v.e, hs: this.v.hs ?? 'ff', ch: this.ch, t: this.clock, blink: this.blinkT < 0 ? 1 : 0, st: this.stance, v: this.v, r: this.def.body.head * (this.big ? 1.55 : 1), actor: this }; this.look.draw(k, this.J, c); k.end(); u.uFlash.value.set(...this.flash); u.uHot.value.set(this.hotP[0], this.hotP[1], this.hot, 260); u.uDark.value = dark; this.shMat.uniforms.uA.value = this.y > 260 ? 0 : 1
  }
  // drawn into the glow layer by the view
  swoosh(g) { const S = this.sw; if (!S || S.k <= 0) return; g.at(this.x, this.y, this.f); const n = S.a.length, P = curve(S.a.map((p, i) => { const q = S.b[i], t = i / (n - 1); return [(p[0] * (1 + t) + q[0] * (1 - t)) / 2, (p[1] * (1 + t) + q[1] * (1 - t)) / 2, Math.hypot(p[0] - q[0], p[1] - q[1]) * 0.5 * t] }), false, 2); g.tube(P, (t) => P[Math.round(t * (P.length - 1))][2] * S.k + 0.3, S.col, { mat: 4, cap: 0, alpha: 0.42 * S.k }); g.tube(P, (t) => P[Math.round(t * (P.length - 1))][2] * 0.34 * S.k + 0.2, '#ffffff', { mat: 4, cap: 0, alpha: 0.5 * S.k }); g.at(0, 0) }
  hit(x, y, k, col) { this.hot = k; this.hotP = [x, y]; if (col) { const c = rgb(col); this.flash = [c[0] / 255, c[1] / 255, c[2] / 255, 0.85] } }
}
