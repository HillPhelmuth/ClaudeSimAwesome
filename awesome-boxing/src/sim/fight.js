// The bout: movement, punches, contact, damage, fatigue, knockdowns, rounds and scoring.
// Pure and seeded: no rendering, no Math.random, so a fight can be replayed or tested exactly.
import { BODY_OF, PUNCHES, STYLES, fistAt } from './punches.js'

export const TICK = 1 / 120
export const RING = 2.92 // half-width to the ropes, metres
export const GLOVE = 0.082, HEAD = 0.112
const RECOVER = { straight: 0.08, hook: 0.15, upper: 0.17 }, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t) }
// Balance, tuned against several hundred simulated bouts between different styles and levels.
export const TUNE = { cost: 1.85, swell: 0.013, trauma: 0.0048, limit: 5.8, glance: 0.67, caught: 1.25, counter: 1.08, open: 0.36, rest: 1.12, drain: 0.6, reply: 0.05, press: 0.08, sharp: 1.35, jolt: 0.14, spoil: 0.7, regen: 0.046, curve: 2.4, aim: 0.03, wild: 0.075, hands: 0.078, step: 0.3, straight: 2.1, arms: 0.115, fore: 0.05, back: 0.2 }
// Around the face, from the centre outwards: brow, either cheek, chin.
const SPOTS = [[0, 0], [0, 0.04], [0.045, 0.015], [-0.045, 0.015], [0.03, 0.045], [-0.03, 0.045], [0, -0.05], [0.04, -0.035], [-0.04, -0.035], [0.065, 0.02], [-0.065, 0.02]]
// Furthest distance between the two boxers at which this punch, thrown flat-footed, still touches the head.
export const reachOf = (f, p) => (p.kind === 'straight' ? 0.91 : p.kind === 'hook' ? 0.73 : 0.69) * f.attr.reach + 0.14 * f.plant + 0.15 + GLOVE + HEAD * 0.6 + (p.body ? -0.06 : 0)
const EMPTY = { mx: 0, mz: 0, punch: null, body: false, guard: false, slip: 0, duck: false, clinch: false }
export const ZONES = ['eyeL', 'eyeR', 'nose', 'mouth', 'cheekL', 'cheekR', 'jaw', 'bodyL', 'bodyR', 'gut']

export function makeRng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

export class Boxer {
  constructor(id, attr = {}) {
    this.id = id; this.attr = { power: 1, speed: 1, chin: 1, engine: 1, reach: 1, aim: 1, cuts: 1, swell: 1, style: id ? 'slick' : 'high', ...attr }; this.style = STYLES[this.attr.style]; this.open = 0; this.jolt = 0
    this.x = id ? 0.62 : -0.62; this.z = 0; this.vx = 0; this.vz = 0; this.yaw = id ? -Math.PI / 2 : Math.PI / 2
    this.stamina = 1; this.wind = 1; this.trauma = 0; this.daze = 0; this.stun = 0; this.recoil = 0
    this.act = null; this.queue = null; this.guard = 0; this.slip = 0; this.duck = 0; this.lean = 0; this.plant = 1; this.clinch = 0
    this.state = 'stand'; this.stateT = 0; this.combo = 0; this.lastPunch = 9; this.shift = { x: 0, z: 0 }
    this.dmg = Object.fromEntries(ZONES.map((z) => [z, 0])); this.swell = { L: 0, R: 0 }; this.cut = { L: 0, R: 0, nose: 0, lip: 0 }; this.sealed = { L: 0, R: 0 }
    this.stats = { thrown: 0, landed: 0, blocked: 0, glanced: 0, counters: 0, power: 0, body: 0, best: 0, force: 0, downs: 0 }; this.round = this.blank(); this.fistPrev = null
  }
  blank() { return { landed: 0, force: 0, thrown: 0, downs: 0, press: 0, blocked: 0 } }
  get fatigue() { return 1 - this.stamina }
  // local -> world
  world(p) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return [this.x + p[0] * c + p[2] * s, p[1], this.z - p[0] * s + p[2] * c] }
  local(p) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), x = p[0] - this.x, z = p[2] - this.z; return [x * c - z * s, p[1], x * s + z * c] }
  headLocal() { return [this.slip * 0.3, 1.625 - this.duck * 0.33 - Math.abs(this.slip) * 0.07 - this.fatigue * 0.035, 0.15 + this.lean * 0.12 + this.duck * 0.09 - this.recoil * 0.1] }
  gloveLocal(hand) {
    const a = this.act; if (!a || a.hand !== hand) return this.restGlove(hand)
    return a.stop ? this.recoilGlove(hand, a) : fistAt(a.take, hand, a.t, a.aim, this.style, a.tight)
  }
  // After contact the glove obeys what it hit: it stops dead on a clean punch or a block, and skids past on a glancing one.
  recoilGlove(hand, a) {
    const { p, dir, slide, dwell, t } = a.stop, u = a.t - t, k = slide * ease(u / 0.07), at = p.map((v, i) => v + dir[i] * k), back = ease((u - dwell) / 0.25), home = this.restGlove(hand)
    return at.map((v, i) => lerp(v, home[i], back))
  }
  restGlove(hand) {
    const g = this.style[hand], h = this.headLocal(), up = this.guard, drop = (1 - up) * (this.fatigue ** 1.6 * 0.24 + this.stun * 0.3 + (this.daze > 0.5 ? 0.1 : 0))
    const block = [h[0] + (hand === 'L' ? 0.085 : -0.085), h[1] - 0.045, h[2] + 0.165]
    const idle = [g[0] + h[0] * 0.7, g[1] - drop - this.duck * 0.27, g[2] + this.lean * 0.05 - drop * 0.25]
    return idle.map((v, k) => lerp(v, block[k], up))
  }
}

// Closest approach of a moving sphere (a -> b) to a point or segment; returns fraction and distance.
function sweep(a, b, p, q = p) {
  let best = [1, 1e9, p]
  for (let i = 0; i <= 4; i++) {
    const t = i / 4, s = [0, 1, 2].map((k) => lerp(a[k], b[k], t)), d = [0, 1, 2].map((k) => q[k] - p[k]), l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2
    const u = l ? clamp(((s[0] - p[0]) * d[0] + (s[1] - p[1]) * d[1] + (s[2] - p[2]) * d[2]) / l) : 0, c = p.map((v, k) => v + d[k] * u), r = Math.hypot(s[0] - c[0], s[1] - c[1], s[2] - c[2])
    if (r < best[1]) best = [t, r, c, s]
  }
  return best
}

export class Fight {
  constructor({ seed = 1, rounds = 6, roundTime = 90, attrs = [{}, {}], downsLimit = 3 } = {}) {
    this.rng = makeRng(seed); this.f = [new Boxer(0, attrs[0]), new Boxer(1, attrs[1])]
    this.rounds = rounds; this.roundTime = roundTime; this.round = 1; this.clock = roundTime; this.phase = 'ready'; this.t = 0; this.events = []
    this.cards = [[], [], []]; this.count = 0; this.countT = 0; this.result = null; this.hype = 0.25; this.downsLimit = downsLimit; this.momentum = 0; this.warned = false
    // punishment is spread over the scheduled distance, so a twelve-rounder is not decided by the fourth
    this.pace = Math.sqrt(90 / roundTime) * (6 / rounds) ** 0.3
  }
  emit(type, data = {}) { this.events.push({ type, t: this.t, ...data }) }
  drain() { const e = this.events; this.events = []; return e }
  startRound() {
    for (const f of this.f) { f.x = f.id ? 0.85 : -0.85; f.z = 0; f.vx = f.vz = 0; f.act = f.queue = null; f.clinch = 0; f.stun = 0; f.daze *= 0.25; f.round = f.blank(); f.state = 'stand'; f.slip = f.duck = 0 }
    this.clock = this.roundTime; this.phase = 'fight'; this.warned = false; this.emit('bell', { round: this.round, start: true })
  }
  dist() { return Math.hypot(this.f[1].x - this.f[0].x, this.f[1].z - this.f[0].z) }

  step(inputs = [EMPTY, EMPTY]) {
    const dt = TICK; this.t += dt
    if (this.phase === 'fight') {
      this.clock -= dt
      if (this.clock < 10 && !this.warned) { this.warned = true; this.emit('clapper') }
      for (let i = 0; i < 2; i++) this.control(this.f[i], this.f[1 - i], { ...EMPTY, ...inputs[i] }, dt)
      this.separate(dt)
      for (let i = 0; i < 2; i++) this.punching(this.f[i], this.f[1 - i], dt)
      if (this.clock <= 0 && this.phase === 'fight') this.endRound()
    } else if (this.phase === 'down') this.counting(dt)
    for (const f of this.f) this.recover(f, dt)
    this.hype += ((0.22 + 0.3 * Math.max(...this.f.map((f) => f.daze))) - this.hype) * dt * 0.22; this.momentum *= 1 - dt * 0.12
  }

  control(f, o, u, dt) {
    f.stateT += dt; f.lastPunch += dt; f.open = Math.max(0, f.open - dt); f.jolt = Math.max(0, f.jolt - dt)
    const dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz) || 1, want = Math.atan2(dx, dz)
    let turn = want - f.yaw; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); f.yaw += turn * Math.min(1, dt * (f.act ? 4 : 11))
    const hurt = clamp(f.stun * 1.4 + f.daze * 0.45), legs = (0.62 + 0.38 * f.stamina) * (1 - 0.55 * hurt) * f.attr.speed
    if (f.clinch > 0) { f.clinch -= dt; f.vx *= 0.9; f.vz *= 0.9; f.guard += (0.4 - f.guard) * dt * 8; if (f.clinch <= 0) { this.emit('break'); f.vx = -Math.sin(f.yaw) * 1.5; f.vz = -Math.cos(f.yaw) * 1.5 } return }
    // move: mz towards the opponent, mx to the boxer's own left
    const m = Math.hypot(u.mx, u.mz), k = m > 1 ? 1 / m : 1, sp = (u.mz >= 0 ? 1.65 : 1.35) * legs * (f.act ? 0.42 : 1) * (u.guard ? 0.75 : 1) * (1 - f.duck * 0.5)
    const s = Math.sin(f.yaw), c = Math.cos(f.yaw), tx = (u.mx * c * 0.82 + u.mz * s) * k * sp, tz = (-u.mx * s * 0.82 + u.mz * c) * k * sp, acc = f.stun > 0.1 ? 3 : 9
    f.vx += (tx - f.vx) * Math.min(1, dt * acc); f.vz += (tz - f.vz) * Math.min(1, dt * acc); f.x += f.vx * dt; f.z += f.vz * dt
    if (f.stun > 0.25) { f.x += Math.sin(this.t * 5 + f.id) * 0.12 * f.stun * dt * c; f.z += Math.cos(this.t * 4) * 0.12 * f.stun * dt }
    // how well set the feet are: backing up or drifting sideways takes the legs out of a punch
    const fw = f.vx * s + f.vz * c, side = Math.abs(f.vx * c - f.vz * s); f.plant += (clamp(1 + Math.max(0, fw) * TUNE.fore - side * 0.22 - Math.max(0, -fw) * TUNE.back, 0.42, 1.18) - f.plant) * Math.min(1, dt * 9)
    const g = u.guard && !f.act && !f.open && f.stun < 0.45 ? 1 : 0, q = 13 - 6 * f.fatigue; f.guard += (g - f.guard) * Math.min(1, dt * q)
    f.slip += (clamp(u.slip, -1, 1) * (f.stun > 0.4 ? 0.3 : 1) - f.slip) * Math.min(1, dt * (11 - 5 * f.fatigue) * (1 + (f.style.elusive ?? 0))); f.duck += ((u.duck ? 1 : f.act?.p.body ? 0.42 : 0) - f.duck) * Math.min(1, dt * 11)
    f.lean += ((f.act ? 1 : u.mz * 0.35) - f.lean) * Math.min(1, dt * 8)
    f.round.press += Math.max(0, fw) * dt
    if (u.clinch && d < 1.02 && f.stun < 0.7 && !f.act && !(o.act && !o.act.done) && f.clinch <= 0) { const T = 1.5 + this.rng() * 1.2; f.clinch = o.clinch = T; o.act = f.queue = o.queue = null; this.emit('clinch', { by: f.id }); return }
    if (u.punch) f.queue = { name: u.body ? BODY_OF[u.punch] ?? u.punch : u.punch, ttl: 0.22 }
    if (f.queue) { f.queue.ttl -= dt; if (f.queue.ttl <= 0) f.queue = null; else if (this.canThrow(f)) { this.throw(f, o, f.queue.name); f.queue = null } }
  }
  canThrow(f) { return f.state === 'stand' && f.stun < 0.42 && f.clinch <= 0 && f.jolt <= 0 && (!f.act || (f.act.done || f.act.t > f.act.take.hitTime) && f.act.t > f.act.take.hitTime + RECOVER[f.act.p.kind] + 0.14 * f.fatigue + 0.6 * Math.max(0, f.fatigue - 0.65) + (f.act.missed ? (f.act.p.name.startsWith('jab') ? 0.04 : 0.16) : 0)) }
  throw(f, o, name) {
    const p = PUNCHES[name], take = p.takes[Math.floor(this.rng() * p.takes.length)], same = f.act?.hand === p.hand
    if (same && f.act.t < f.act.take.hitTime + 0.2) return
    const tired = f.fatigue, speed = f.attr.speed * (1.12 - 0.42 * tired ** TUNE.curve - 0.2 * f.daze) * (f.combo > 3 ? 0.92 : 1)
    // Aim at the clearest line to the head or body as it stands now. Fresh hands go where they are sent; tired, hurt or
    // half-blind ones wander. What makes a good punch miss is range, footwork and a head that has moved by the time it arrives.
    const h = p.body ? o.world([p.hand === 'L' ? -0.07 : 0.07, (p.kind === 'hook' ? 1.09 : 1.17) - o.duck * 0.24, 0.12]) : this.opening(f, o, p), a = f.local(h), d = this.dist(), scatter = (TUNE.aim + TUNE.wild * tired ** 1.5) * f.attr.aim * (o.open > 0 ? 0.6 : 1) + 0.05 * f.daze + 0.03 * Math.max(f.swell.L, f.swell.R)
    const reach = (p.kind === 'straight' ? 0.91 : p.kind === 'hook' ? 0.73 : 0.69) * f.attr.reach + 0.14 * f.plant, far = d - reachOf(f, p), aim = [a[0] + (this.rng() - 0.5) * scatter * 2, a[1] + (this.rng() - 0.5) * scatter * 1.4, Math.min(a[2], reach)]
    if (p.kind === 'hook') aim[0] += p.hand === 'L' ? 0.045 : -0.045
    if (p.kind === 'upper') aim[1] -= 0.06
    f.act = { p, name, hand: p.hand, take, t: 0, speed, aim, reach, far, step: clamp(far + 0.06, 0, TUNE.step * (1 - 0.5 * tired)), done: false, hit: false, tight: p.kind === 'straight' ? (p.body ? 0 : TUNE.straight) : clamp((1 - d) / 0.25) }; f.fistPrev = null; f.combo = f.lastPunch < 0.75 ? Math.min(8, f.combo + 1) : 1; f.lastPunch = 0
    f.stamina = clamp(f.stamina - (p.cost * TUNE.cost * (0.5 + 0.24 * f.combo)) / f.attr.engine, 0.04); f.wind = clamp(f.wind - 0.0008 * Math.min(1.3, this.pace) * (p.cost / 0.03) ** 0.5, 0.35); f.stats.thrown++; f.round.thrown++
    this.emit('throw', { by: f.id, name, hand: p.hand, clip: take.clip, speed })
  }
  // Where on the head to aim: the spot with the most daylight between the puncher's shoulder and the other man's gloves.
  opening(f, o, p) {
    const h = o.headLocal(), from = f.world(f.restGlove(p.hand)), hands = ['L', 'R'].filter((s) => o.act?.hand !== s).map((s) => o.world(o.gloveLocal(s))); let best = null, top = -9
    for (const [x, y] of SPOTS) { const t = o.world([h[0] + x, h[1] + y, h[2]]); let gap = 0.2; for (const g of hands) gap = Math.min(gap, sweep(from, t, g)[1]); const v = Math.min(gap, 0.17) - Math.hypot(x, y) * 0.25; if (v > top) { top = v; best = t } }
    return best
  }
  punching(f, o, dt) {
    const a = f.act; if (!a) return
    const before = a.t; a.t += dt * a.speed
    // weight goes forward with the punch
    if (a.t < a.take.hitTime) { const k = ((a.take.shift * 0.55 + (this.dist() > 0.95 ? a.step : 0)) * dt * a.speed) / a.take.hitTime; f.x += Math.sin(f.yaw) * k; f.z += Math.cos(f.yaw) * k }
    // the puncher adjusts for footwork in flight, but cannot react to a head already slipping away
    if (a.t < a.take.hitTime * 0.7) { const rx = o.vx - f.vx, rz = o.vz - f.vz, s = Math.sin(f.yaw), c = Math.cos(f.yaw); a.aim[0] += (rx * c - rz * s) * dt * 0.85; a.aim[2] = Math.min(a.reach, a.aim[2] + (rx * s + rz * c) * dt * 0.85) }
    const now = f.world(f.gloveLocal(a.hand)), prev = f.fistPrev; f.fistPrev = now
    if (before < a.take.hitTime && a.t >= a.take.hitTime && !a.hit) a.peak = true
    if (prev && !a.hit && a.t > a.take.hitTime * 0.45 && a.t < a.take.hitTime + 0.07) this.contact(f, o, a, prev, now, dt)
    if (a.t > a.take.hitTime + 0.07 && !a.done) { a.done = true; if (!a.hit) { a.missed = true; const big = !a.name.startsWith('jab'); if (big) f.open = TUNE.open; f.stamina = clamp(f.stamina - a.p.cost * 0.9, 0.04); this.emit('miss', { by: f.id, name: a.name, big, speed: a.speed, slip: Math.abs(o.slip) > 0.5 || o.duck > 0.5, why: this.whyMissed(f, o, a) }); if (Math.abs(o.slip) > 0.5) this.hype = clamp(this.hype + 0.02) } }
    if (a.t >= a.take.end) { f.act = null; f.fistPrev = null }
  }
  whyMissed(f, o, a) { return this.dist() > reachOf(f, a.p) + 0.02 ? 'short' : !a.p.body && o.duck > 0.4 ? 'ducked' : !a.p.body && Math.abs(o.slip) > 0.35 ? 'slipped' : 'wide' }
  contact(f, o, a, prev, now, dt) {
    if (o.state !== 'stand') return
    const v = [0, 1, 2].map((k) => (now[k] - prev[k]) / dt - (k === 0 ? o.vx : k === 2 ? o.vz : 0)), speed = Math.hypot(...v); if (speed < 1.2) return
    const dir = v.map((x) => x / speed), hits = []
    const add = (kind, r, p, q) => { const [t, d, c, s] = sweep(prev, now, p, q); if (d < r) hits.push({ kind, t: t - (r - d) * 0.5, c, s }) }
    for (const h of ['L', 'R']) if (!(o.act && o.act.hand === h)) { const g = o.gloveLocal(h), w = o.world(g), e = o.world([g[0] * 1.35 + (h === 'L' ? 0.07 : -0.07), 1.13 - o.duck * 0.24, 0.12]); add('guard', lerp(TUNE.hands, GLOVE * 1.52 + 0.03, o.guard), w, w); add('arm', 0.052 + TUNE.arms * o.guard, w, e) }
    const h = o.world(o.headLocal()); add('head', GLOVE + HEAD, h, h); add('body', GLOVE + 0.15, o.world([0, 0.98 - o.duck * 0.22, 0]), o.world([0, 1.36 - o.duck * 0.27, 0.03]))
    if (!hits.length) return
    hits.sort((p, q) => p.t - q.t); const m = hits[0]; a.hit = true
    const n = [0, 1, 2].map((k) => m.s[k] - m.c[k]), nl = Math.hypot(...n) || 1, goal = f.world(a.aim).map((v, k) => v - m.s[k]), gl = Math.hypot(...goal) || 1, line = dir.map((v, k) => v * 0.4 + (goal[k] / gl) * 0.6), ll = Math.hypot(...line) || 1,
      // square on when the punch is still headed for the middle of what it met; a target that has moved off its line gets a graze
      face = clamp(-(line[0] * n[0] + line[1] * n[1] + line[2] * n[2]) / nl / ll), square = 0.25 + 0.75 * face
    // effective mass: the arm alone is light; hips and planted feet put the body behind it
    const drive = clamp(a.take.spin / 9, 0, 1) * 0.6 + clamp(a.take.shift / 0.2, 0, 1) * 0.4, mass = a.p.mass * (0.62 + 0.62 * drive * f.plant) * (0.72 + 0.28 * f.plant), tired = 1 - 0.56 * f.fatigue ** TUNE.curve, room = a.p.kind === 'straight' ? clamp((this.dist() - 0.52) / 0.4, 0.3, 1) : clamp((this.dist() - 0.4) / 0.35, 0.55, 1)
    const force = ((mass * speed) / 0.0082) * square * f.attr.power * tired * room * (f.jolt > 0 ? TUNE.spoil : 1), point = m.s.map((s, k) => s - (n[k] / nl) * GLOVE), lp = o.local(point), hl = o.headLocal()
    const e = { by: f.id, to: o.id, name: a.name, kind: a.p.kind, hand: a.hand, target: m.kind, point, dir, speed, square, mass, force, smothered: room < 0.75, counter: o.open > 0 || (!!o.act && !o.act.done && o.act.t > 0.1), caught: o.open > 0, plant: f.plant, off: [lp[0] - hl[0], lp[1] - hl[1], lp[2] - hl[2]], lp }
    this.resolve(f, o, e)
    const L = f.local([f.x + dir[0], 0, f.z + dir[2]]), graze = e.quality === 'glancing' && !e.smothered; a.stop = { p: f.local(m.s), dir: [L[0], dir[1], L[2]], slide: graze ? 0.1 : e.blocked ? 0.012 : 0.03, dwell: graze ? 0.05 : e.blocked ? 0.03 : 0.045, t: a.t }
  }

  resolve(f, o, e) {
    const k = e.force / 1000, side = e.off[0] > 0 ? 'L' : 'R'
    const push = k * 0.13 * (e.target === 'body' ? 0.7 : 1); o.vx += e.dir[0] * push * 2; o.vz += e.dir[2] * push * 2
    if (e.target === 'guard' || e.target === 'arm') {
      const leak = lerp(0.3, 0.1, o.guard); e.quality = o.guard > 0.5 ? 'blocked' : 'partial'; f.stats.blocked++; o.stamina = clamp(o.stamina - k * 0.011, 0.04); o.round.blocked++; o.trauma = clamp(o.trauma + k * 0.0022 * leak); o.recoil = clamp(o.recoil + k * 0.09); o.jolt = Math.max(o.jolt, Math.min(1, k) * TUNE.jolt * 0.55); e.blocked = true
      this.emit('hit', e); return
    }
    // contact that slides off the side of the head or ribs is not a landed punch
    e.quality = e.square < TUNE.glance || e.smothered ? 'glancing' : 'clean'
    if (e.quality === 'glancing') { f.stats.glanced++; e.force *= 0.55; e.counter = false; return this.glance(o, e) }
    o.jolt = Math.max(o.jolt, Math.min(1.5, k) * TUNE.jolt) // a clean punch breaks the rhythm of the one who took it
    if (e.counter) f.stats.counters++
    f.stats.landed++; f.round.landed++; f.stats.force += e.force; f.stats.best = Math.max(f.stats.best, e.force); if (e.kind !== 'straight' || e.hand === 'R') f.stats.power++
    f.round.force += e.force * (e.counter ? TUNE.sharp : 1)
    if (e.target === 'body') {
      const z = Math.abs(e.lp[0]) < 0.05 ? 'gut' : e.lp[0] > 0 ? 'bodyL' : 'bodyR'; e.zone = z; o.dmg[z] = clamp(o.dmg[z] + k * 0.03); f.stats.body++
      const liver = z === 'bodyR' && e.kind === 'hook' ? 1.5 : 1; o.stamina = clamp(o.stamina - k * 0.018 * TUNE.drain * liver, 0.04); o.wind = clamp(o.wind - k * 0.0055 * liver, 0.35); o.stun = clamp(o.stun + k * 0.045 * liver); o.recoil = clamp(o.recoil + k * 0.1)
      const fold = k * 0.16 * liver + (1 - o.wind) * 0.55 + o.fatigue * 0.25; this.hype = clamp(this.hype + k * 0.016)
      this.emit('hit', e); if (k > 2.6 && fold > 1.12 / 1 && this.rng() < 0.55) this.knockdown(f, o, e, true)
      return
    }
    // where on the face?
    const y = e.off[1], ax = Math.abs(e.off[0]); let z = 'nose'
    if (e.kind === 'upper' || y < -0.055) z = ax > 0.055 ? 'jaw' : y < -0.075 || e.kind === 'upper' ? 'jaw' : 'mouth'; else if (y > 0.012 && ax > 0.018) z = `eye${side}`; else if (ax > 0.042) z = `cheek${side}`; else if (y < -0.03) z = 'mouth'
    e.zone = z; e.side = side; o.dmg[z] = clamp(o.dmg[z] + k * 0.02)
    const near = z === `eye${side}` ? 1 : z === `cheek${side}` ? 0.5 : 0.12; const puff = k * TUNE.swell * Math.min(1, this.pace) * near * (0.55 + 1.6 * o.dmg[z]) * o.attr.swell * (1.1 - 0.6 * o.swell[side]); e.swell = puff; o.swell[side] = clamp(o.swell[side] + puff)
    // glancing blows tear skin; square ones bruise it
    const tear = k * (1.25 - e.square) * (z.startsWith('eye') ? 0.11 : 0.03) * o.attr.cuts * (0.5 + 1.2 * o.dmg[z]) * (1 - 0.7 * o.sealed[side]); if (this.rng() < tear) { o.cut[side] = clamp(o.cut[side] + 0.16 + this.rng() * 0.22); e.cut = side; this.emit('cut', { on: o.id, side }) }
    if (z === 'nose' && this.rng() < k * 0.055) { o.cut.nose = clamp(o.cut.nose + 0.25); e.nose = true } if (z === 'mouth' && this.rng() < k * 0.05) { o.cut.lip = clamp(o.cut.lip + 0.25); e.lip = true }
    // rotation is what switches the lights off: hooks and uppercuts on the jaw spin the head
    const spin = (e.kind === 'straight' ? 0.86 : 1.16) * (z === 'jaw' ? 1.32 : z === 'mouth' ? 1.12 : z.startsWith('cheek') ? 1 : 0.86), blind = 1 + 0.25 * o.swell[side], shock = k * spin * (e.caught ? TUNE.caught : e.counter ? TUNE.counter : 1) * blind * (0.86 + 0.28 * this.rng()) / o.attr.chin
    e.shock = shock; o.trauma = clamp(o.trauma + shock * TUNE.trauma * Math.min(1.15, this.pace)); o.daze = clamp(o.daze + Math.max(0, shock - 1.7) * 0.115); o.stun = clamp(o.stun + shock * 0.045); o.recoil = clamp(o.recoil + k * 0.2); o.stamina = clamp(o.stamina - shock * 0.0035 * TUNE.drain, 0.04)
    this.hype = clamp(this.hype + shock * 0.022); this.momentum = clamp(this.momentum + (f.id ? 1 : -1) * shock * 0.03, -1, 1); this.emit('hit', e)
    const limit = TUNE.limit + Math.max(0, 1 - this.pace) * 3 - o.trauma * 2.5 - o.daze * 1.7 - o.fatigue * 0.7; if (shock > limit) this.knockdown(f, o, e, false); else if (shock > limit * 0.74) { o.stun = clamp(o.stun + 0.35); o.daze = clamp(o.daze + 0.18); this.emit('stagger', { who: o.id }); this.hype = clamp(this.hype + 0.12) }
  }
  // a scuff: it stings, turns the head a little, and can still open the skin at the brow
  glance(o, e) { const k = e.force / 1000; o.recoil = clamp(o.recoil + k * 0.08); if (e.target === 'head') { e.side = e.off[0] > 0 ? 'L' : 'R'; e.zone = `cheek${e.side}`; o.trauma = clamp(o.trauma + k * 0.0012); if (e.off[1] > 0 && !e.smothered && this.rng() < k * 0.09 * o.attr.cuts * (0.5 + o.dmg[`eye${e.side}`]) * (1 - 0.7 * o.sealed[e.side])) { o.cut[e.side] = clamp(o.cut[e.side] + 0.1 + this.rng() * 0.14); e.cut = e.side; this.emit('cut', { on: o.id, side: e.side }) } } else o.stamina = clamp(o.stamina - k * 0.004, 0.04); this.emit('hit', e) }
  knockdown(f, o, e, body) {
    o.state = 'down'; o.stateT = 0; o.act = o.queue = null; o.stats.downs++; o.round.downs++; o.clinch = f.clinch = 0; this.phase = 'down'; this.count = 0; this.countT = -1.3; this.downed = o.id; f.queue = null
    const excess = (e.shock ?? 3) - 3.2, hurt = body ? 0.35 + (1 - o.wind) * 0.8 : o.trauma * 0.66 + Math.max(0, excess) * 0.17 + (o.stats.downs - 1) * 0.12 + o.fatigue * 0.15
    // decided now by condition, revealed by the count
    this.rise = hurt + this.rng() * 0.42 > 1.02 ? 99 : 3 + clamp(hurt) * 4.4 + this.rng() * 1.4
    this.hype = 1; this.emit('knockdown', { who: o.id, by: f.id, hit: e, out: this.rise > 10 && excess > 0.9, body })
  }
  counting(dt) {
    const o = this.f[this.downed], f = this.f[1 - this.downed]; o.stateT += dt; this.countT += dt
    // the other man goes to the neutral corner
    const cx = 2.35 * (o.x > 0 ? -1 : 1), cz = 2.35 * (o.z > 0 ? -1 : 1), d = Math.hypot(cx - f.x, cz - f.z); f.act = null; if (d > 0.1) { f.vx = ((cx - f.x) / d) * 1.15; f.vz = ((cz - f.z) / d) * 1.15; f.x += f.vx * dt; f.z += f.vz * dt } else f.vx = f.vz = 0
    f.yaw += Math.atan2(Math.sin(Math.atan2(o.x - f.x, o.z - f.z) - f.yaw), Math.cos(Math.atan2(o.x - f.x, o.z - f.z) - f.yaw)) * dt * 4; f.guard *= 0.97
    const n = Math.floor(this.countT); if (n > this.count && this.count < 10) { this.count = n; if (o.state === 'down' || n <= 8) this.emit('count', { n }) }
    if (o.state === 'down' && this.countT > this.rise) { o.state = 'rising'; o.stateT = 0; this.emit('rising', { who: o.id }) }
    if (o.state === 'rising' && o.stateT > 2.4 && this.countT > 8.2) {
      if (o.round.downs >= this.downsLimit) return this.finish(f.id, 'TKO', `${this.downsLimit} knockdowns`)
      if (o.trauma > 0.93) return this.finish(f.id, 'TKO', 'Referee stoppage')
      o.state = 'stand'; o.daze = clamp(0.25 + o.trauma * 0.35); o.stun = 0.15; o.stamina = clamp(o.stamina + 0.12); this.phase = 'fight'; this.emit('resume')
    } else if (this.countT >= 10 && o.state === 'down') this.finish(f.id, 'KO', `Round ${this.round}`)
  }
  separate(dt) {
    const [a, b] = this.f, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.01, min = a.clinch > 0 ? 0.58 : 0.78
    if (d < min || a.clinch > 0) { const k = (min - d) * 0.5 * (a.clinch > 0 ? Math.min(1, dt * 6) : 1), x = (dx / d) * k, z = (dz / d) * k; a.x -= x; a.z -= z; b.x += x; b.z += z }
    // ropes give, then push back
    for (const f of this.f) for (const [p, v] of [['x', 'vx'], ['z', 'vz']]) { const over = Math.abs(f[p]) - (RING - 0.34); if (over > 0) { const s = Math.sign(f[p]); f[v] -= s * over * 34 * dt; f[p] -= s * Math.max(0, over - 0.24); f.rope = clamp(over / 0.24) } else if (p === 'x') f.rope = 0 }
  }
  recover(f, dt) {
    const rest = this.phase === 'fight' ? (f.act ? 0 : f.clinch > 0 ? 0.075 : f.guard > 0.5 ? TUNE.regen * 0.7 : TUNE.regen) : 0.02, cap = 0.3 + 0.7 * f.wind
    if (f.stamina < cap) f.stamina = Math.min(cap, f.stamina + rest * f.attr.engine * (0.55 + 0.45 * f.wind) * dt); if (this.phase === 'fight') f.wind = clamp(f.wind - 0.00055 * dt * (1 + Math.hypot(f.vx, f.vz)), 0.35)
    f.stun = Math.max(0, f.stun - dt * (0.62 - 0.25 * f.trauma)); f.daze = Math.max(0, f.daze - dt * 0.055); f.recoil *= 1 - Math.min(1, dt * 6)
  }
  endRound() {
    const [a, b] = this.f, value = (f) => f.round.force / 1000 + f.round.landed * 0.7 + f.round.press * TUNE.press + f.round.thrown * TUNE.reply - f.round.downs * 0
    const da = value(a), db = value(b)
    for (const c of this.cards) { const bias = 1 + (this.rng() - 0.5) * 0.24, w = da * bias >= db ? 0 : 1, s = [9, 9]; s[w] = 10; const gap = Math.max(da, db) / (Math.min(da, db) + 3); s[0] -= a.round.downs; s[1] -= b.round.downs; if (gap > 3.2 && !a.round.downs && !b.round.downs) s[1 - w]--; const top = Math.max(...s); c.push(s.map((v) => Math.max(6, v + 10 - top))) }
    this.emit('bell', { round: this.round, start: false }); for (const f of this.f) { f.act = f.queue = null; f.clinch = 0 }
    if (this.round >= this.rounds) return this.decision()
    this.phase = 'rest'
  }
  // Corner work. seconds: { ice, enswell, vaseline, water } shared out of the break.
  corner(id, seconds) {
    const f = this.f[id], s = { ice: 0, enswell: 0, vaseline: 0, water: 0, ...seconds }, T = (v) => 1 - Math.exp(-v / 14)
    f.trauma = clamp(f.trauma - 0.07 * T(s.ice) - 0.015); f.daze *= 1 - 0.8 * T(s.ice); for (const k of ['L', 'R']) { f.swell[k] = clamp(f.swell[k] * (1 - 0.52 * T(s.enswell)) - 0.03 * T(s.ice)); f.cut[k] *= 1 - 0.72 * T(s.vaseline); f.sealed[k] = T(s.vaseline) }
    f.cut.nose *= 1 - 0.8 * T(s.vaseline); f.cut.lip *= 1 - 0.6 * T(s.vaseline); f.wind = clamp(f.wind + 0.09 * T(s.water)); f.stamina = clamp(f.stamina + 0.3 + 0.34 * T(s.water), 0, 0.3 + 0.7 * f.wind); return f
  }
  nextRound() { this.round++; this.startRound() }
  total() { return this.cards.map((c) => c.reduce((s, r) => [s[0] + r[0], s[1] + r[1]], [0, 0])) }
  decision() {
    const t = this.total(), w = t.map(([a, b]) => (a > b ? 0 : b > a ? 1 : -1)), a = w.filter((v) => v === 0).length, b = w.filter((v) => v === 1).length, win = a > b && a > 1 ? 0 : b > a && b > 1 ? 1 : -1
    this.finish(win, win < 0 ? 'Draw' : 'Decision', Math.max(a, b) === 3 ? 'Unanimous' : w.includes(-1) ? 'Majority' : 'Split')
  }
  finish(winner, method, detail) { this.phase = 'over'; this.result = { winner, method, detail, round: this.round, time: this.roundTime - Math.max(0, this.clock), cards: this.total() }; this.hype = 1; this.emit('over', this.result) }
}
