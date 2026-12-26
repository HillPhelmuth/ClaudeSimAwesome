import * as THREE from 'three'
import { center } from '../sim/combat.js'
import { muzzle } from '../sim/towers.js'
import { J, along, limb } from './batch.js'
import { FLAME, GLOW, PUFF, Particles, SPARK } from './particles.js'
import { U } from './materials.js'

const c0 = new THREE.Color()
export const rgb = (hex, k = 1) => { c0.set(hex); return [c0.r * k, c0.g * k, c0.b * k] }
const EL = { fire: rgb('#ff7a2a', 3), cold: rgb('#8fe4ff', 2.2), shock: rgb('#8fb4ff', 2.8), water: rgb('#4fc3e0', 1.6), oil: rgb('#6a4a8c', 0.9), over: rgb('#ffe08a', 2.6), enemy: rgb('#d25aff', 2.4), none: rgb('#ffd9a0', 2) }
const SMOKE = rgb('#8a8298', 0.8), DUST = rgb('#b3a48f', 0.8), GOLD = rgb('#ffcf5a', 2.4), TEAL = rgb('#7fffe6', 1.9), WHITE = [2.4, 2.4, 2.4], RED = rgb('#ff4a4a', 2.4), PURP = rgb('#c06bff', 2.2)
const R = (a = 1) => (Math.random() * 2 - 1) * a
const sph = (s) => { const a = Math.random() * 6.283, y = R(), r = Math.sqrt(1 - y * y); return [Math.cos(a) * r * s, y * s, Math.sin(a) * r * s] }

function gradFlat(geo, f) { const p = geo.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const k = f(Math.hypot(p.getX(i), p.getY(i)), Math.atan2(p.getY(i), p.getX(i))); c.fill(k, i * 3, i * 3 + 3) } geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); geo.rotateX(-Math.PI / 2); return geo }
export function defineFx(B) {
  B.define('fx.ring', gradFlat(new THREE.RingGeometry(0.6, 1, 48, 5), (r) => ((r - 0.6) / 0.4) ** 3 * (r > 0.97 ? 0.3 : 0.8)), 'add')
  B.define('fx.line', gradFlat(new THREE.RingGeometry(0.965, 1, 64, 1), () => 1), 'add')
  B.define('fx.disc', gradFlat(new THREE.CircleGeometry(1, 40), () => 1), 'add')
  B.define('fx.slash', gradFlat(new THREE.RingGeometry(0.45, 1, 28, 4, 0, 2.6), (r, a) => ((r - 0.45) / 0.55) * Math.max(0, Math.sin(Math.max(0, a) / 2.6 * Math.PI)) ** 0.7), 'add')
  const seg = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true); seg.translate(0, 0.5, 0); seg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(seg.attributes.position.count * 3).fill(1), 3)); B.define('fx.seg', seg, 'add')
  const ball = new THREE.IcosahedronGeometry(1, 3); ball.setAttribute('color', new THREE.BufferAttribute(new Float32Array(ball.attributes.position.count * 3).fill(1), 3)); B.define('fx.ball', ball, 'add')
  const col = new THREE.CylinderGeometry(1, 0.75, 1, 24, 6, true); col.translate(0, 0.5, 0); const cc = new Float32Array(col.attributes.position.count * 3); for (let i = 0; i < cc.length / 3; i++) cc.fill((1 - col.attributes.position.getY(i)) ** 1.5, i * 3, i * 3 + 3); col.setAttribute('color', new THREE.BufferAttribute(cc, 3)); B.define('fx.column', col, 'add')
  const sq = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); sq.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(1), 3)); B.define('fx.square', sq, 'add')
  const arrow = new THREE.Shape(); arrow.moveTo(0, 0.5); arrow.lineTo(0.42, -0.2); arrow.lineTo(0.18, -0.2); arrow.lineTo(0, 0.1); arrow.lineTo(-0.18, -0.2); arrow.lineTo(-0.42, -0.2); B.define('fx.chev', gradFlat(new THREE.ShapeGeometry(arrow), () => 1), 'add')
}

export class Fx {
  constructor(scene, w) {
    this.w = w; this.P = new Particles(scene); this.rings = []; this.lines = []; this.tele = []; this.balls = []; this.debris = []; this.texts = []; this.flashes = []; this.beams = new Map(); this.acc = 0; this.shake = 0; this.hitstop = 0
    this.surf = new SurfaceMesh(scene, w)
  }
  burst(p, n, col, { s = 5, up = 0, life = 0.5, size = 0.25, g = 9, drag = 2, kind = SPARK, jit = 0.15, dir = null, k = 1 } = {}) {
    for (let i = 0; i < n; i++) { const v = sph(s * (0.4 + Math.random() * 0.6)); if (dir) for (let a = 0; a < 3; a++) v[a] = v[a] * 0.45 + dir[a] * s * k; v[1] += up; this.P.add([p[0] + R(jit), p[1] + R(jit), p[2] + R(jit)], v, col, life * (0.6 + Math.random() * 0.6), size * (0.6 + Math.random() * 0.8), kind, g, drag) }
  }
  ring(p, r, col, life = 0.45, o = {}) { this.rings.push({ p: [p[0], p[1] + 0.08, p[2]], r, col, life, t: 0, ...o }) }
  ball(p, r, col, life = 0.22) { this.balls.push({ p: [...p], r, col, life, t: 0 }) }
  line(a, b, col, w = 0.05, life = 0.2, jag = 0) { this.lines.push({ a: [...a], b: [...b], col, w, life, t: 0, jag, seed: Math.random() * 99 }) }
  light(p, col, k = 1, life = 0.25) { this.flashes.push({ p: [...p], col, k, life, t: 0 }) }
  // The same word again nearby within a moment becomes a count ("SHATTER x6") instead of a pile.
  text(p, s, cls = '', life = 0.9) {
    const twin = typeof s === 'string' && this.texts.find((t) => t.word === s && t.t < 0.3 && Math.hypot(t.p[0] - p[0], t.p[2] - p[2]) < 8)
    if (twin) { twin.n++; twin.s = `${s} x${twin.n}`; return }
    this.texts.push({ p: [p[0] + R(0.3), p[1] + 0.5, p[2] + R(0.3)], s, word: s, n: 1, cls, life, t: 0 })
  }
  bump(p, k) { const h = this.w.heroes[0], d = Math.hypot(h.pos[0] - p[0], h.pos[1] - p[1], h.pos[2] - p[2]); this.shake = Math.min(1, this.shake + k / (1 + d * d / 90)) }

  on(e) { E[e.type_]?.(this, e) }

  update(dt) {
    const w = this.w, live = (a) => { for (const x of a) x.t += dt; let j = 0; for (const x of a) if (x.t < x.life) a[j++] = x; a.length = j }
    for (const a of [this.rings, this.lines, this.balls, this.texts, this.flashes, this.tele]) live(a)
    for (const [k, b] of this.beams) { b.t += dt; if (b.t > 0.32) this.beams.delete(k) }
    for (const d of this.debris) { d.t += dt; d.v[1] -= 22 * dt; for (let a = 0; a < 3; a++) d.p[a] += d.v[a] * dt; d.r += dt * d.w }
    this.debris = this.debris.filter((d) => d.t < 2.4)
    this.shake = Math.max(0, this.shake - dt * 2.2)
    this.acc += dt
    const beat = this.acc > 0.033
    if (!beat) return
    this.acc = Math.min(0.03, this.acc - 0.033)
    // things that keep giving off particles
    for (const e of w.enemies) {
      const st = e.st, c = center(e), r = e.r, any = Math.random()
      if (st.burn > 0 && any < 0.75) this.P.add([c[0] + R(r), c[1] + R(e.h * 0.35), c[2] + R(r)], [R(0.4), 1.8, R(0.4)], EL.fire, 0.5, 0.45 + r * 0.3, FLAME, -2, 1)
      if (st.oil > 0 && any < 0.2) this.P.add([c[0] + R(r), c[1], c[2] + R(r)], [0, 0, 0], EL.oil, 0.6, 0.16, PUFF, 8, 0.5)
      if (st.wet > 0 && any < 0.22) this.P.add([c[0] + R(r), c[1], c[2] + R(r)], [0, 0, 0], EL.water, 0.5, 0.12, SPARK, 9, 0.5)
      if (st.crack > 0 && any < 0.2) this.P.add([c[0] + R(r), c[1] + R(0.4), c[2] + R(r)], [0, 0.6, 0], EL.fire, 0.4, 0.14, SPARK, 0, 1)
      if (st.stun > 0.2 && st.frozen <= 0 && any < 0.5) { const a = w.time * 7 + e.id; this.P.add([c[0] + Math.cos(a) * (r + 0.2), e.pos[1] + e.h + 0.25, c[2] + Math.sin(a) * (r + 0.2)], [0, 0, 0], GOLD, 0.25, 0.2, SPARK, 0, 1) }
      if (e.type === 'sapper' && any < 0.6) this.P.add([e.pos[0] + Math.sin(e.yaw) * 0.55, e.pos[1] + 1.35, e.pos[2] + Math.cos(e.yaw) * 0.55], [R(0.8), 1.4, R(0.8)], GOLD, 0.35, 0.13, SPARK, 5, 1)
    }
    for (const t of w.towers) {
      if (t.disabled > 0 && Math.random() < 0.4) { this.P.add([t.pos[0] + t.n[0] + R(0.4), t.pos[1] + t.n[1] + R(0.4), t.pos[2] + t.n[2] + R(0.4)], [R(0.5), 1.2, R(0.5)], SMOKE, 1, 0.6, PUFF, -0.5, 1) }
      if (t.hp < t.maxHp * 0.4 && Math.random() < 0.2) this.P.add([t.pos[0] + R(0.5), t.pos[1] + 1.2, t.pos[2] + R(0.5)], [0, 1.4, 0], SMOKE, 1.2, 0.5, PUFF, 0, 1)
      if (t.disabled > 0 || t.building > 0 || t.carried != null) { if (t.building > 0 && Math.random() < 0.5) this.P.add([t.pos[0] + R(0.8), t.pos[1] + Math.random() * 1.5, t.pos[2] + R(0.8)], [0, 0.6, 0], TEAL, 0.5, 0.18, SPARK, 0, 1); continue }
      const m = muzzle(t)
      if (t.type === 'brazier' || t.type === 'cinderhedge') { const cold = w.has('coldfire') && t.type === 'brazier', wide = t.type === 'cinderhedge' ? 1.5 : 0.25, turned = Math.abs(Math.sin(t.yaw)) > 0.7; for (let i = 0; i < 2; i++) this.P.add([m[0] + R(turned ? 0.5 : wide), m[1] - 0.1, m[2] + R(turned ? wide : 0.25)], [R(0.3), 1.7, R(0.3)], cold ? EL.cold : EL.fire, 0.55, 0.62, FLAME, -1.5, 1) }
      if (t.over > 0 && Math.random() < 0.6) this.P.add([t.pos[0] + R(0.7), t.pos[1] + Math.random() * 1.8, t.pos[2] + R(0.7)], [0, 1.5, 0], GOLD, 0.6, 0.22, SPARK, 0, 1)
      if ((t.stream > 0 || t.breath > 0 || t.streamOn) && t.aim) { const hot = t.type === 'dragonmaw' || t.flame > 0 || t.streamEl === 'fire', d = t.breath > 0 && t.breathDir ? t.breathDir : t.aim, sp = t.type === 'dragonmaw' ? 17 : 14; for (let i = 0; i < (hot ? 5 : 3); i++) this.P.add([m[0] + d[0] * 0.5 + R(0.08), m[1] + d[1] * 0.5 + R(0.08), m[2] + d[2] * 0.5 + R(0.08)], [d[0] * sp + R(1.6), d[1] * sp + R(1.6) + 0.8, d[2] * sp + R(1.6)], hot ? EL.fire : EL.oil, hot ? 0.6 : 0.75, hot ? 0.95 : 0.4, hot ? FLAME : PUFF, hot ? -2 : 8, 1.4) }
      if ((t.type === 'hailstorm' || t.type === 'stormspire' || t.type === 'tesla') && Math.random() < 0.13) { const v = sph(0.8); this.line(m, [m[0] + v[0], m[1] + v[1], m[2] + v[2]], EL.shock, 0.018, 0.1, 0.2) }
    }
    for (const z of w.zones) this.zone(z)
    for (const p of w.projectiles) { const c = TRAIL[p.kind]; if (p.el && !['ember', 'fireball', 'oilflask', 'fireburst'].includes(p.kind)) this.P.add(p.pos, [R(0.4), R(0.4), R(0.4)], EL[p.el] ?? WHITE, 0.35, 0.28, p.el === 'fire' ? FLAME : GLOW, 0, 1); if (c) this.P.add(p.pos, [R(0.5), R(0.5), R(0.5)], c[0], c[1], c[2], c[3] ?? GLOW, c[4] ?? 0, 1) }
    let n = 0
    for (const c of w.surfaces.cells.values()) { if (c.t !== 'fire' || Math.random() > 0.28 || n++ > 26) continue; this.P.add([c.n.x + R(0.5), c.n.y + 0.1, c.n.z + R(0.5)], [R(0.3), 1.6 + Math.random(), R(0.3)], EL.fire, 0.6, 0.8, FLAME, -1.2, 1) }
    for (const h of w.heroes) if (!h.dead) { if (h.gliding) this.P.add([h.pos[0] + R(0.9), h.pos[1] + 1.9, h.pos[2] + R(0.9)], [-h.vel[0] * 0.1, 0.4, -h.vel[2] * 0.1], [0.5, 0.6, 0.7], 0.5, 0.18, GLOW, 0, 1); if (h.slamming) this.P.add([h.pos[0] + R(0.3), h.pos[1] + 1, h.pos[2] + R(0.3)], [0, 4, 0], WHITE, 0.25, 0.3, GLOW, 0, 1); if (h.dashT > 0) this.P.add([h.pos[0] + R(0.2), h.pos[1] + 0.5 + Math.random(), h.pos[2] + R(0.2)], [0, 0, 0], TEAL, 0.3, 0.5, GLOW, 0, 1) }
    for (const p of w.pickups) if (p.rest && Math.random() < 0.05) this.P.add([p.pos[0], p.pos[1] + 0.2, p.pos[2]], [0, 0.9, 0], GOLD, 0.6, 0.14, SPARK, 0, 1)
  }
  zone(z) {
    const P = this.P, [x, y, zz] = z.pos
    if (z.type === 'updraft') for (let i = 0; i < 3; i++) { const a = Math.random() * 6.283, r = z.r * (0.4 + Math.random() * 0.6); P.add([x + Math.cos(a) * r, y + 0.1, zz + Math.sin(a) * r], [-Math.sin(a) * 3, 10, Math.cos(a) * 3], [0.55, 0.95, 0.75], 0.8, 0.22, GLOW, 0, 0.4) } else if (z.type === 'gravity') for (let i = 0; i < 4; i++) { const v = sph(z.r * 0.9); P.add([x + v[0], y + v[1], zz + v[2]], v.map((q) => -q * 2.6), PURP, 0.38, 0.28, GLOW, 0, 0.1) } else if (z.type === 'rain') for (let i = 0; i < 6; i++) { const a = Math.random() * 6.283, r = z.r * Math.sqrt(Math.random()); P.add([x + Math.cos(a) * r, y + 7.5, zz + Math.sin(a) * r], [0, -16, 0], [0.35, 0.75, 1.1], 0.46, 0.14, SPARK, 0, 0.01) } else if (z.type === 'steam') { if (Math.random() < 0.6) P.add([x + R(z.r), y + 0.4 + Math.random(), zz + R(z.r)], [R(0.5), 0.7, R(0.5)], [0.75, 0.8, 0.85], 1.3, 1.9, PUFF, 0, 1) } else if (z.type === 'lure' && Math.random() < 0.3) P.add([x + R(0.6), y + 1.2, zz + R(0.6)], [0, 1.2, 0], GOLD, 0.7, 0.18, SPARK, 0, 1)
  }

  draw(B, time) {
    for (const r of this.rings) { const k = r.t / r.life, s = r.r * (r.in ? 1 - k : 1 - (1 - k) ** 3), f = (1 - k) ** 1.3; B.put(r.part ?? 'fx.ring', J(null, r.p[0], r.p[1] + (r.rise ?? 0) * k, r.p[2], 0, r.yaw ?? 0, 0, Math.max(0.01, s), 1, Math.max(0.01, s)), [r.col[0] * f, r.col[1] * f, r.col[2] * f]) }
    for (const b of this.balls) { const k = b.t / b.life, f = (1 - k) ** 2 * 0.55; B.put('fx.ball', J(null, ...b.p, 0, 0, 0, b.r * (0.45 + 0.55 * Math.sqrt(k))), [b.col[0] * f, b.col[1] * f, b.col[2] * f]) }
    for (const l of this.lines) { const f = 1 - l.t / l.life; this.stroke(B, l.a, l.b, [l.col[0] * f, l.col[1] * f, l.col[2] * f], l.w * (0.5 + f * 0.5), l.jag, l.seed + Math.floor(time * 30)) }
    for (const b of this.beams.values()) { const f = 0.7 + Math.sin(time * 40) * 0.2; B.put('fx.seg', limb(b.a, b.b, b.w), b.col.map((v) => v * f)); B.put('fx.seg', limb(b.a, b.b, b.w * 2.6), b.col.map((v) => v * 0.18)) }
    for (const t of this.tele) { const k = t.t / t.life, p = 0.5 + 0.5 * Math.sin(time * 16), y = t.p[1] + 0.12; B.put('fx.line', J(null, t.p[0], y, t.p[2], 0, 0, 0, t.r, 1, t.r), [2.2, 0.35, 0.2]); B.put('fx.disc', J(null, t.p[0], y, t.p[2], 0, 0, 0, t.r * k, 1, t.r * k), [0.5 + p * 0.25, 0.08, 0.04]); B.put('fx.disc', J(null, t.p[0], y, t.p[2], 0, 0, 0, t.r, 1, t.r), [0.16, 0.02, 0.01]) }
    for (const d of this.debris) B.put(d.part, J(null, ...d.p, d.r, d.r * 0.7, 0, ...d.s), d.tint)
    for (const z of this.w.zones) {
      if (z.type === 'updraft') { const f = Math.min(1, z.t * 4, (z.life - z.t) * 2); B.put('fx.column', J(null, z.pos[0], z.pos[1], z.pos[2], 0, time * 3, 0, z.r, z.h * 0.8, z.r), [0.1 * f, 0.26 * f, 0.2 * f]); B.put('fx.line', J(null, z.pos[0], z.pos[1] + 0.1 + (time * 4 % 5), z.pos[2], 0, 0, 0, z.r), [0.3, 0.7, 0.5]) } else if (z.type === 'gravity') { B.put('well', J(null, ...z.pos, 0, 0, 0, 1 + Math.sin(time * 12) * 0.08)); for (let i = 0; i < 3; i++) B.put('fx.line', J(null, ...z.pos, time * (2 + i), time * 3 + i, 0, 1.1 + i * 0.45), [1.1, 0.35, 2]) } else if (z.type === 'rain') { B.put('fx.disc', J(null, z.pos[0], z.pos[1] + 0.09, z.pos[2], 0, 0, 0, z.r), [0.01, 0.05, 0.08]); B.put('fx.line', J(null, z.pos[0], z.pos[1] + 0.1, z.pos[2], 0, 0, 0, z.r), [0.15, 0.45, 0.7]) } else if (z.type === 'spores') B.put('flower', J(null, ...z.pos, 0, time, 0, Math.min(1, z.t * 3))); else if (z.type === 'lure') { B.put('lure', J(null, ...z.pos, 0, time * 2, 0)); B.put('fx.line', J(null, z.pos[0], z.pos[1] + 0.1, z.pos[2], 0, 0, 0, 1.2 + (time * 2 % 1) * 3), [0.9, 0.7, 0.2]) }
    }
    for (const [a, b] of this.w.fences) { const p = muzzle(a), q = muzzle(b); this.stroke(B, p, q, [0.6, 0.9, 2.2], 0.035, 0.16, Math.floor(time * 18) + a.id) }
    this.surf.update(time)
    this.P.flush()
  }
  stroke(B, a, b, col, w, jag, seed) {
    if (!jag) { B.put('fx.seg', limb(a, b, w), col); return }
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(2, Math.min(9, Math.round(L / 1.1))); let p = a
    for (let i = 1; i <= n; i++) { const k = i / n, h = (q) => { const s = Math.sin((seed + i * 7.13 + q * 3.7) * 127.1) * 43758.5; return (s - Math.floor(s) - 0.5) * 2 * jag * Math.min(3, L) * (i === n ? 0 : 1) }, q = [a[0] + (b[0] - a[0]) * k + h(1), a[1] + (b[1] - a[1]) * k + h(2), a[2] + (b[2] - a[2]) * k + h(3)]; B.put('fx.seg', limb(p, q, w), col); B.put('fx.seg', limb(p, q, w * 3.2), [col[0] * 0.16, col[1] * 0.16, col[2] * 0.22]); p = q }
  }
  dispose() { this.P.dispose(); this.surf.dispose() }
}

const TRAIL = { arrow: [[0.7, 1.1, 0.7], 0.22, 0.16], pin: [GOLD, 0.35, 0.3], ember: [EL.fire, 0.3, 0.42, FLAME, -1], fireball: [EL.fire, 0.45, 0.75, FLAME, -1], coldball: [EL.cold, 0.4, 0.5], fireburst: [EL.fire, 0.4, 0.7, FLAME], shard: [EL.cold, 0.25, 0.2], bolt: [[0.5, 1, 0.6], 0.2, 0.2], spark: [EL.shock, 0.25, 0.3], ball: [SMOKE, 0.5, 0.35, PUFF], tarball: [EL.oil, 0.5, 0.4, PUFF], gloom: [PURP, 0.35, 0.4], hexbolt: [PURP, 0.4, 0.5], overflask: [GOLD, 0.4, 0.4, SPARK], hammer: [[1.1, 0.9, 0.5], 0.2, 0.3], sapbomb: [RED, 0.3, 0.25, SPARK] }

const E = {
  hit(f, e) {
    if (e.dot) { if (Math.random() < 0.15) f.burst(e.pos, 1, EL[e.el] ?? EL.none, { s: 2, size: 0.15 }); return }
    f.burst(e.pos, e.weak ? 12 : e.heavy ? 9 : 4, e.blocked ? GOLD : EL[e.el] ?? EL.none, { s: e.heavy ? 9 : 6, up: 2, size: e.weak ? 0.3 : 0.2, life: 0.35 })
    if (e.weak) { f.ring(e.pos, 0.9, GOLD, 0.25); if (e.hero) f.hitstop = Math.max(f.hitstop, 0.035) }
    if (e.hero && (e.amt >= 1 || e.blocked)) f.text(e.pos, e.blocked ? 'BLOCK' : Math.round(e.amt), e.blocked ? 'block' : e.weak ? 'weak' : e.heavy ? 'heavy' : '')
  },
  kill(f, e) { if (e.pit) { f.text(f.w.heroes[0].pos, 'PIT', 'react'); return } const c = e.frozen ? EL.cold : e.burn ? EL.fire : rgb('#8a6ab8', 1.2); f.burst(e.pos, 10, c, { s: 6, up: 3, life: 0.6, size: 0.3 }); f.burst(e.pos, 5, rgb('#5b4b78', 0.9), { s: 2.4, up: 1.4, life: 0.8, size: 1 + e.r, kind: PUFF, g: -1 }) },
  shatter(f, e) { f.burst(e.pos, 30, EL.cold, { s: 12, up: 4, life: 0.8, size: 0.3, g: 16 }); f.ball(e.pos, 2.4, EL.cold); f.ring(e.pos, 3.4, EL.cold, 0.4); f.text(e.pos, e.text, 'react cold', 1.1); f.light(e.pos, EL.cold, 2); f.bump(e.pos, 0.35); f.hitstop = Math.max(f.hitstop, 0.05); for (let i = 0; i < 7; i++) f.debris.push({ part: 'shardshot', p: [...e.pos], v: [R(7), 4 + Math.random() * 5, R(7)], r: R(3), w: R(12), t: 0, s: [1.6, 1.6, 1.6], tint: [1, 1, 1] }) },
  reaction(f, e) { if (e.text) f.text(e.pos, e.text, 'react ' + ({ ignite: 'fire', flare: 'fire', flashfire: 'fire', flashfreeze: 'cold', conduct: 'shock', crack: 'fire' }[e.id] ?? ''), 1.1); const c = { flashfreeze: EL.cold, conduct: EL.shock }[e.id] ?? EL.fire; f.ring(e.pos, 1.6, c, 0.35); if (e.id === 'crack') f.burst(e.pos, 14, EL.fire, { s: 8 }) },
  freeze(f, e) { f.burst(e.pos, 12, EL.cold, { s: 3, life: 0.6, g: 2 }); f.ring(e.pos, 1.4, EL.cold, 0.3) },
  explode(f, e) {
    const c = EL[e.el ?? 'none'] ?? EL.none, big = e.r
    f.ball(e.pos, big * 0.9, c, 0.25); f.ring(e.pos, big * 1.1, c, 0.4); f.light(e.pos, c, 1.2 + big * 0.35)
    f.burst(e.pos, Math.min(26, 6 + big * 4), c, { s: 5 + big * 1.8, up: 2, life: 0.55, size: 0.35, kind: e.el === 'fire' ? FLAME : SPARK, g: 6 }); f.burst(e.pos, Math.min(12, 2 + big * 2), SMOKE, { s: 1.5 + big * 0.7, up: 1.5, life: 1, size: big * 0.55, kind: PUFF, g: -0.6, jit: big * 0.3 })
    f.bump(e.pos, 0.08 * big)
  },
  arc(f, e) { f.line(e.a, e.b, EL.shock, 0.04, 0.22, 0.13); f.burst(e.b, 3, EL.shock, { s: 4, life: 0.2, size: 0.15 }) },
  bolt(f, e) { f.line(e.a, e.b, EL.shock, 0.055, 0.26, 0.12); f.burst(e.b, 6, EL.shock, { s: 6, life: 0.3, size: 0.2 }); f.light(e.b, EL.shock, 1) },
  chain(f, e) { f.line(e.a, e.b, GOLD, 0.05, 0.28); f.burst(e.b, 6, GOLD, { s: 4 }) },
  zone(f, e) { const z = e.zone; f.ring(z.pos, z.r * 1.2, z.type === 'updraft' ? TEAL : z.type === 'gravity' ? PURP : EL.water, 0.5) },
  surfaceIgnite(f, e) { f.burst(e.pos, 3, EL.fire, { s: 2, up: 3, kind: FLAME, size: 0.8, g: -2 }) },
  electrify(f, e) { for (const c of e.cells) { if (Math.random() < 0.6) f.line([c[0] + R(0.5), c[1] + 0.12, c[2] + R(0.5)], [c[0] + R(1.2), c[1] + 0.15 + Math.random() * 0.4, c[2] + R(1.2)], EL.shock, 0.025, 0.4, 0.25); f.burst([c[0], c[1] + 0.1, c[2]], 1, EL.shock, { s: 2, up: 2 }) } if (e.cells[0]) f.light(e.cells[0], EL.shock, 2, 0.4) },
  ward(f, e) { f.line(e.a, e.b, PURP, 0.035, 0.6) },
  wardBreak(f, e) { f.burst(e.pos, 14, PURP, { s: 7 }); f.ring(e.pos, 1.5, PURP) },
  heroHurt(f, e) { const p = f.w.heroes[e.hero].pos; f.burst([p[0], p[1] + 1, p[2]], 6, RED, { s: 5 }); f.shake = Math.min(1, f.shake + 0.22 + e.amt * 0.006) },
  heroDown(f, e) { f.burst([e.pos[0], e.pos[1] + 1, e.pos[2]], 30, TEAL, { s: 5, up: 4, g: -1, life: 1.3 }); f.ring(e.pos, 3, RED, 0.8) },
  heroUp(f, e) { f.burst([e.pos[0], e.pos[1] + 1, e.pos[2]], 24, TEAL, { s: 4, up: 3, g: -2, life: 1 }); f.ring(e.pos, 2.4, TEAL, 0.6) },
  coreHit(f, e) { const p = f.w.core.pos; f.ring(p, 6, RED, 0.6); f.burst([p[0], p[1] + 2, p[2]], 12, RED, { s: 8 }); f.bump(e.pos, 0.3) },
  prism(f, e) { f.burst(e.pos, 5, [2.2, 0.9, 2.4], { s: 5, size: 0.2, life: 0.35 }); f.burst(e.pos, 5, [0.9, 2.2, 2.4], { s: 5, size: 0.2, life: 0.35 }); f.ball(e.pos, 1.1, [1.4, 1.2, 2], 0.18) },
  impact(f, e) { f.burst(e.pos, 4, EL[e.el] ?? DUST, { s: 3, size: 0.14, life: 0.3, dir: e.n, k: 0.6 }); if (!e.el) f.burst(e.pos, 1, DUST, { s: 0.7, size: 0.4, kind: PUFF, g: 0 }) },
  reflect(f, e) { f.burst(e.pos, 10, GOLD, { s: 7 }); f.ring(e.pos, 1, GOLD, 0.2) },
  ricochet(f, e) { f.burst(e.pos, 7, EL.cold, { s: 6 }) },
  swing(f, e) { const h = f.w.heroes[e.hero], L = h.anim === 'swingL'; if (!e.heavy) f.rings.push({ part: 'fx.slash', p: [h.pos[0], h.pos[1] + 1.05, h.pos[2]], r: 2.7, col: [1.6, 1.1, 0.5], life: 0.18, t: 0, yaw: h.yaw + (L ? 0.45 : 0.1), rise: L ? 0.3 : -0.3 }); else { f.ring([e.pos[0], h.pos[1], e.pos[2]], 2.4, GOLD, 0.3); f.burst([e.pos[0], h.pos[1] + 0.2, e.pos[2]], 8, DUST, { s: 4, up: 2, kind: PUFF, size: 0.7, g: 2 }); f.shake = Math.min(1, f.shake + 0.2) } if (e.hits) f.hitstop = Math.max(f.hitstop, e.heavy ? 0.06 : 0.025) },
  bubble(f, e) { f.ring(e.pos, 2.4, GOLD, 0.4) },
  nova(f, e) { f.ring(e.pos, e.r, EL.cold, 0.5); f.ring(e.pos, e.r * 0.7, WHITE, 0.35); f.ball([e.pos[0], e.pos[1] + 0.8, e.pos[2]], e.r * 0.8, EL.cold, 0.3); f.burst([e.pos[0], e.pos[1] + 0.6, e.pos[2]], 40, EL.cold, { s: 11, life: 0.7, g: 3 }); f.light(e.pos, EL.cold, 3, 0.4); f.bump(e.pos, 0.3) },
  blink(f, e) { f.line([e.a[0], e.a[1] + 1, e.a[2]], [e.b[0], e.b[1] + 1, e.b[2]], EL.cold, 0.2, 0.3); f.burst(e.a, 12, EL.cold) },
  jump(f, e) { f.burst(e.pos, 3, DUST, { s: 1.5, kind: PUFF, size: 0.5, g: 0 }) },
  djump(f, e) { f.ring(e.pos, 1, TEAL, 0.3); f.burst(e.pos, 6, TEAL, { s: 3, size: 0.18 }) },
  dash(f, e) { f.burst(e.pos, 4, DUST, { s: 2, kind: PUFF, size: 0.6, g: 0 }) },
  land(f, e) { f.burst(e.pos, e.hard ? 10 : 3, DUST, { s: e.hard ? 4 : 2, kind: PUFF, size: 0.6, g: 0 }) },
  slam(f, e) { f.ring(e.pos, e.r * 1.15, WHITE, 0.32); f.ring(e.pos, e.r, GOLD, 0.5); f.burst([e.pos[0], e.pos[1] + 0.2, e.pos[2]], 14, DUST, { s: 5 + e.k * 4, up: 2, kind: PUFF, size: 0.9, g: 1.5 }); f.burst([e.pos[0], e.pos[1] + 0.2, e.pos[2]], 12, GOLD, { s: 9, up: 4, g: 14 }); f.shake = Math.min(1, f.shake + 0.35 + e.k * 0.4); f.hitstop = Math.max(f.hitstop, 0.04) },
  perch(f, e) { f.ring(e.pos, 1.6, TEAL, 0.4) },
  pad(f, e) { f.ring(e.pos, 2, TEAL, 0.4); f.burst(e.pos, 14, TEAL, { s: 4, up: 9, g: 4 }) },
  fellOut(f, e) { f.burst([e.pos[0], e.pos[1] + 1, e.pos[2]], 16, TEAL, { s: 4 }) },
  repairPerfect(f, e) { f.burst(e.pos, 22, GOLD, { s: 7, up: 3 }); f.ring(e.pos, 2, GOLD); f.text(e.pos, 'PERFECT', 'gold') },
  repaired(f, e) { f.burst(e.pos, 10, TEAL, { s: 4 }) },
  towerHit(f, e) { f.burst(e.pos, 3, DUST, { s: 4, size: 0.2 }) },
  towerDown(f, e) { f.burst(e.pos, 14, SMOKE, { s: 4, up: 2, kind: PUFF, size: 1.4, g: 0, life: 1.2 }); f.burst(e.pos, 16, EL.fire, { s: 8, up: 4 }); f.bump(e.pos, 0.3) },
  totem(f, e) { if (e.c < 0) { f.ring(e.pos, e.r, GOLD, 0.35); return } f.ring(e.pos, e.r * 1.1, GOLD, 0.5); f.ring(e.pos, e.r * 0.75, WHITE, 0.35); f.ball(e.pos, e.r * 0.6, GOLD, 0.25); f.burst(e.pos, 24, GOLD, { s: 12, up: 3 }); f.light(e.pos, GOLD, 3, 0.35); f.bump(e.pos, 0.45) },
  repulse(f, e) { f.ring(e.pos, 7, GOLD, 0.45); f.burst(e.pos, 22, GOLD, { s: 12, dir: e.dir, k: 1 }); f.bump(e.pos, 0.35) },
  cannon(f, e) { f.burst(e.pos, 6, SMOKE, { s: 3, kind: PUFF, size: 0.9, g: -0.5, life: 0.8 }); f.ball(e.pos, 0.7, EL.fire, 0.12); f.light(e.pos, EL.fire, 1, 0.12); f.bump(e.pos, 0.07) },
  net(f, e) { for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; f.line(e.pos, [e.to[0] + Math.cos(a) * e.r, e.to[1] + 0.2, e.to[2] + Math.sin(a) * e.r], e.ice ? EL.cold : [0.9, 0.8, 0.5], 0.03, 0.5) } f.ring(e.to, e.r, e.ice ? EL.cold : GOLD, 0.5) },
  ray(f, e) { f.beams.set(e.id, { a: e.a, b: e.b, w: 0.035, col: e.c === 'aurora' ? [0.4, 1.4, 1.8] : [1.2, 0.8, 1.8], t: 0 }) },
  beam(f, e) { f.line(e.a, e.b, [3, 2, 0.7], 0.12, 0.32); f.line(e.a, e.b, [0.6, 0.35, 0.1], 0.4, 0.4); f.light(e.a, GOLD, 1.5) },
  hail(f, e) { for (let i = 0; i < 26; i++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * e.r; f.P.add([e.pos[0] + Math.cos(a) * r, e.pos[1] + 7, e.pos[2] + Math.sin(a) * r], [0, -15, 0], EL.cold, 0.48, 0.28, SPARK, 0, 0.01) } f.ring(e.pos, e.r, EL.cold, 0.6) },
  streamLit(f, e) { f.burst(e.pos, 16, EL.fire, { s: 6, kind: FLAME, size: 0.8 }); f.text(e.pos, 'FLAMETHROWER', 'react fire') },
  coilCharged(f, e) { f.burst(e.pos, 14, EL.shock, { s: 7 }); f.text(e.pos, 'SUPERCHARGED', 'react shock'); f.light(e.pos, EL.shock, 1.5) },
  overclock(f, e) { f.burst(e.pos, 20, GOLD, { s: 5, up: 4, g: 0 }); f.ring(e.pos, 2, GOLD); f.text(e.pos, 'OVERCLOCK', 'gold') },
  built(f, e) { f.ring(e.pos, 1.8, TEAL, 0.4); f.burst(e.pos, 10, TEAL, { s: 4, up: 3 }) },
  place(f, e) { f.ring(e.pos, 1.7, TEAL, 0.35); f.burst(e.pos, 8, DUST, { s: 3, kind: PUFF, size: 0.7, g: 0 }) },
  fuse(f, e) { f.ring(e.pos, 3.4, GOLD, 0.7); f.ring(e.pos, 2.2, [2, 1, 2.4], 0.5); f.ball(e.pos, 2, [1.8, 1.3, 2.2], 0.4); f.burst(e.pos, 40, GOLD, { s: 8, up: 5, life: 0.9, g: 5 }); for (const p of e.from ?? []) f.line([p[0], p[1] + 1, p[2]], e.pos, [2, 1.4, 2.4], 0.09, 0.5, 0.1); f.light(e.pos, GOLD, 3, 0.6) },
  sell(f, e) { f.burst(e.pos, 14, GOLD, { s: 4, up: 4 }) },
  swap(f, e) { f.burst([e.pos[0], e.pos[1] + 1, e.pos[2]], 24, TEAL, { s: 4, up: 3, g: 0 }); f.ring(e.pos, 2, TEAL) },
  spawn(f, e) { f.burst([e.pos[0], e.pos[1] + 0.8, e.pos[2]], 6, PURP, { s: 3, g: 0, life: 0.5 }) },
  thud(f, e) { f.burst(e.pos, 7, DUST, { s: 3, kind: PUFF, size: 0.7, g: 0 }); f.burst(e.pos, 6, WHITE, { s: 6, size: 0.15 }) },
  poof(f, e) { f.burst([e.pos[0], e.pos[1] + 0.7, e.pos[2]], 8, PURP, { s: 3, kind: PUFF, size: 0.9, g: 0 }) },
  sapped(f, e) { f.burst(e.pos, 16, RED, { s: 6 }); f.burst(e.pos, 8, SMOKE, { s: 3, kind: PUFF, size: 1.2, g: -1 }); f.text(e.pos, 'DISABLED', 'bad') },
  telegraph(f, e) { f.tele.push({ p: e.pos, r: e.r, life: e.t, t: 0 }) },
  mortar(f, e) { f.burst(e.pos, 14, SMOKE, { s: 4, kind: PUFF, size: 1.2, g: -1 }); f.lob = f.lob ?? []; f.lob.push({ a: e.pos, b: e.to, t: 0, T: e.t }); f.light(e.pos, EL.fire, 2) },
  stomp(f, e) { f.ring(e.pos, 4, DUST, 0.5); f.burst(e.pos, 10, DUST, { s: 5, up: 1, kind: PUFF, size: 1, g: 0 }); f.bump(e.pos, 0.35) },
  ram(f, e) { f.bump(e.pos, 0.2) },
  partBreak(f, e) { f.burst(e.pos, 40, EL.fire, { s: 13, up: 4, kind: FLAME, size: 0.8 }); f.ball(e.pos, 3, EL.fire, 0.35); f.ring(e.pos, 5, GOLD, 0.6); f.light(e.pos, EL.fire, 4, 0.6); f.text(e.pos, e.name ? `${String(e.name).toUpperCase()} BROKEN` : 'BROKEN', 'gold', 1.6); f.shake = Math.min(1, f.shake + 0.6); f.hitstop = 0.09 },
  crabSpit(f, e) { f.burst(e.pos, 24, EL.water, { s: 10, up: 6 }) },
  colossusSwing(f, e) { f.bump(e.pos, 0.4) }, colossusClimb(f, e) { f.shake = Math.min(1, f.shake + 0.6); f.burst(e.pos, 20, DUST, { s: 8, kind: PUFF, size: 2, g: 0, life: 1.4 }) },
  collapse(f, e) { f.shake = Math.min(1, f.shake + 0.5); for (const b of e.boxes) for (let i = 0; i < 12; i++) { const p = [0, 1, 2].map((a) => b.min[a] + Math.random() * (b.max[a] - b.min[a])); f.debris.push({ part: 'fx.plank', p, v: [R(2), R(2), R(2)], r: R(3), w: R(6), t: 0, s: [1, 1, 1], tint: [1, 1, 1] }); f.P.add(p, [R(2), 1, R(2)], DUST, 1.3, 1.6, PUFF, 0, 1) } },
  crash(f, e) { f.shake = Math.min(1, f.shake + 0.6); f.ring(e.pos, 6, DUST, 0.6); f.burst(e.pos, 22, DUST, { s: 8, up: 3, kind: PUFF, size: 1.5, g: 0, life: 1.2 }) },
  scrap(f, e) { f.burst(e.pos, 4, GOLD, { s: 2.5, size: 0.14, life: 0.3 }) },
  shift(f) { f.shake = Math.min(1, f.shake + 0.3) },
  brazier(f, e) { f.burst(e.pos, 5, EL.fire, { s: 3, kind: FLAME, size: 0.6 }) },
  deny(f, e) { if (e.why) f.text([f.w.heroes[0].pos[0], f.w.heroes[0].pos[1] + 1.6, f.w.heroes[0].pos[2]], e.why, 'bad', 1.3) },
}

// Oil, fire, water and ice on the floor: soft blobs that merge into puddles.
const KINDS = { oil: 0, fire: 1, water: 2, ice: 3 }
class SurfaceMesh {
  constructor(scene, w) {
    this.w = w; this.max = 1400
    const g = new THREE.PlaneGeometry(1.9, 1.9).rotateX(-Math.PI / 2), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -30, uniforms: { t: U.time },
      vertexShader: 'attribute vec2 i; varying vec2 u; varying vec2 vI; varying vec3 vW; void main(){ u = uv * 2.0 - 1.0; vI = i; vec4 p = instanceMatrix * vec4(position, 1.0); vW = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `varying vec2 u; varying vec2 vI; varying vec3 vW; uniform float t; float h(vec2 p){ return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+1.), f.x), f.y); }
        void main(){ float k = 1.0 - length(u) + (n(vW.xz * 2.2) - 0.5) * 0.55; float a = smoothstep(0.1, 0.22, k) * vI.y; if (a < 0.02) discard; float e = 1.0 - smoothstep(0.16, 0.34, k); vec3 c;
          if (vI.x < 0.5) { float s = smoothstep(0.55, 0.75, n(vW.xz * 1.4 + t * 0.1)); c = mix(vec3(0.012, 0.008, 0.02), vec3(0.16, 0.07, 0.24), s) ; a *= 0.8; }
          else if (vI.x < 1.5) { float s = n(vW.xz * 2.5 + vec2(t * 0.8, -t * 1.3)); c = mix(vec3(0.7, 0.07, 0.01), vec3(3.0, 1.2, 0.25), s * s); a *= 0.6; }
          else if (vI.x < 2.5) { float s = smoothstep(0.62, 0.7, n(vW.xz * 1.8 + vec2(t * 0.3, t * 0.2))); c = vec3(0.03, 0.2, 0.32) + vec3(0.35, 0.6, 0.65) * s; a *= 0.5; }
          else { float s = smoothstep(0.44, 0.5, abs(n(vW.xz * 1.3) - 0.5) * 2.0); c = mix(vec3(0.75, 0.95, 1.1), vec3(0.32, 0.62, 0.85), s); a *= 0.72; }
          c = mix(c, c * 1.5 + 0.02, e); gl_FragColor = vec4(c, a); }` })
    this.i = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 2), 2); this.i.setUsage(THREE.DynamicDrawUsage); g.setAttribute('i', this.i)
    this.mesh = new THREE.InstancedMesh(g, m, this.max); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.count = 0; scene.add(this.mesh); this.tilt = new Map()
  }
  slope(n) {
    let q = this.tilt.get(n)
    if (q) return q
    const nav = this.w.nav, g = (x, z) => nav.near(n.x + x, n.y + 0.4, n.z + z, 0.9, 0.9)?.y ?? n.y, gx = (g(1, 0) - g(-1, 0)) / 2, gz = (g(0, 1) - g(0, -1)) / 2, big = Math.abs(gx) > 0.9 || Math.abs(gz) > 0.9, l = Math.hypot(gx, 1, gz)
    q = big ? [0, 1, 0] : [-gx / l, 1 / l, -gz / l]
    this.tilt.set(n, q)
    return q
  }
  update() {
    let k = 0
    for (const c of this.w.surfaces.cells.values()) { if (k >= this.max) break; const n = c.n; along([n.x, n.y + 0.06, n.z], this.slope(n)).toArray(this.mesh.instanceMatrix.array, k * 16); this.i.array[k * 2] = KINDS[c.t]; this.i.array[k * 2 + 1] = Math.min(1, c.life * 0.8); k++ }
    this.mesh.count = k; this.mesh.visible = k > 0
    if (k) { this.mesh.instanceMatrix.needsUpdate = true; this.i.needsUpdate = true }
    if (this.tilt.size > 6000) this.tilt.clear()
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); this.mesh.removeFromParent() }
}
