// Keyboard and Xbox-style controller. Keys ramp like hands on a wheel, and full lock shrinks with speed to what the front tyres can use.
import { clamp, damp, lerp, smooth } from '../sim/noise.js'
import { idleInput } from '../sim/car.js'
import { lane, levelOf, slow, warn } from './help.js'

export const DEFAULTS = { throttle: 'ArrowUp', brake: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', throttle2: 'KeyW', brake2: 'KeyS', left2: 'KeyA', right2: 'KeyD', hand: 'Space', up: 'KeyE', down: 'KeyQ', camera: 'KeyC', back: 'KeyV', lights: 'KeyL', recover: 'KeyR', pause: 'Escape', photo: 'KeyP', replay: 'KeyB', hud: 'KeyH', aid: 'KeyF' }
export const LABELS = { throttle: 'Throttle', brake: 'Brake / reverse', left: 'Steer left', right: 'Steer right', throttle2: 'Throttle (second key)', brake2: 'Brake (second key)', left2: 'Steer left (second key)', right2: 'Steer right (second key)', hand: 'Handbrake', up: 'Shift up', down: 'Shift down', camera: 'Change camera', back: 'Look back', lights: 'Headlights', recover: 'Back to the road', pause: 'Pause', photo: 'Photo mode', replay: 'Replay', hud: 'Hide display', aid: 'Brake help on / off' }
export const PAD = [['Steer', 'Left stick'], ['Throttle', 'Right trigger'], ['Brake / reverse', 'Left trigger'], ['Handbrake', 'A'], ['Shift up / down', 'RB / LB or B / X'], ['Change camera', 'Y'], ['Look around', 'Right stick'], ['Look back', 'Right stick click'], ['Headlights', 'D-pad right'], ['Brake help on / off', 'D-pad left'], ['Back to the road', 'View'], ['Photo / replay', 'D-pad up / down'], ['Pause', 'Menu']]
export const nice = (c) => ({ Space: 'Space', Escape: 'Esc', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', AltLeft: 'Alt', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Enter: 'Enter', Tab: 'Tab' })[c] ?? c.replace(/^Key|^Digit/, '')

const BITE = 0.118, LOOSE = 0.085 // front slip angle at full input, just inside the tyre's peak; rear slip angle that is still normal cornering
export class Input {
  constructor(opts) {
    this.o = opts; this.down = new Set(); this.hit = new Set(); this.I = idleInput(); this.steer = this.press = 0; this.thr = 0; this.brk = 0; this.active = false; this.pad = false; this.prev = []; this.look = [0, 0]; this.rumbleT = 0; this.stops = []; this.lights = 0
    const on = (t, k, f) => { t.addEventListener(k, f); this.stops.push(() => t.removeEventListener(k, f)) }
    on(window, 'keydown', (e) => { if (this.capture) { e.preventDefault(); const f = this.capture; this.capture = null; f(e.code === 'Escape' ? null : e.code); return } if (/INPUT|SELECT|TEXTAREA/.test(e.target?.tagName ?? '')) return; if (this.active && (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'Tab')) e.preventDefault(); if (!e.repeat) { this.down.add(e.code); for (const [a, k] of Object.entries(this.o.keys)) if (k === e.code) this.hit.add(a) } this.pad = false })
    on(window, 'keyup', (e) => this.down.delete(e.code)); on(window, 'blur', () => this.down.clear())
  }
  listen(f) { this.capture = f }
  is(a) { return this.down.has(this.o.keys[a]) || this.down.has(this.o.keys[`${a}2`]) }
  take(a) { const h = this.hit.has(a); this.hit.delete(a); return h }
  clear() { this.hit.clear(); this.down.clear(); this.steer = this.press = this.thr = this.brk = 0 }
  // Turns "how hard do I want to corner", -1 to 1, into an angle of the front wheels. Full input asks for all the grip there is and no more:
  // the wheels never point further from where the front axle is really heading than its tyres can use. If the rear steps out, they follow it.
  helm(x, car) {
    const S = car?.spec; if (!S || car.vz < 1) return x
    const aid = this.o.steerHelp ?? 1, v = car.vz, W = car.wheels, w = car.w, U = car.U, mu = (W[0].mu + W[1].mu) / 2, yaw = w[0] * U[0] + w[1] * U[1] + w[2] * U[2], a = S.hubs[0][2] - S.cgz, b = S.base - a
    const most = Math.min((mu * 9.81) / v, (v * Math.tan(S.lock)) / S.base), turn = most * x, axle = Math.atan((car.vx + yaw * a) / v), rear = Math.atan((car.vx - yaw * b) / v), out = rear - clamp(rear, -LOOSE, LOOSE), quick = Math.abs(yaw) > Math.abs(turn) || yaw * turn < 0 ? yaw - turn : 0
    const d = Math.atan((S.base * turn) / v) + BITE * x * smooth(2, 8, v) + (out * 1.3 - clamp(quick * 0.16, -0.12, 0.12)) * aid * smooth(5, 11, v), room = lerp(1, BITE * 1.15, smooth(3, 9, v))
    return clamp(clamp(d, axle - room, axle + room) / S.lock, -1, 1)
  }
  sample(dt, car) {
    const I = this.I, G = this.gamepad(), k = this.o.steerSpeed ?? 1, want = (this.is('left') ? 1 : 0) - (this.is('right') ? 1 : 0)
    if (G && !want) this.steer = damp(this.steer, -Math.sign(G.x) * Math.abs(G.x) ** ((this.o.padCurve ?? 1.5) + 0.3 * smooth(22, 55, car?.vz ?? 0)), 22, dt) // calmer round the middle at speed
    else { // a key is all or nothing, so time does the measuring: a tap nudges, holding for half a second asks for everything
      const fast = smooth(6, 45, Math.abs(car?.vz ?? 0)), back = !want || this.press * want < 0, rate = back ? 7 : lerp(2.2, 1.6, fast) * k; this.press += clamp((back && want ? 0 : want) - this.press, -rate * dt, rate * dt); this.steer = Math.sign(this.press) * Math.abs(this.press) ** 1.6
    }
    if (G && !want) this.press = this.steer
    const A = this.o.assist ?? {}; I.steer = this.helm(clamp(this.steer + (car && A.lane ? lane(car, this.steer, levelOf(A.help, car.track)) : 0), -1, 1), car)
    const ramp = (v, on, up, dn) => (on ? Math.min(1, v + up * dt) : Math.max(0, v - dn * dt)); this.thr = ramp(this.thr, this.is('throttle'), 5.5, 9); this.brk = ramp(this.brk, this.is('brake'), 4.6, 12); I.throttle = Math.max(this.thr, G?.rt ?? 0); I.brake = Math.max(this.brk, G?.lt ?? 0); I.hand = this.is('hand') || G?.a ? 1 : 0; I.up = this.take('up'); I.down = this.take('down'); I.lights = this.lights; if (car) { car.brakeWarn = !A.slow && warn(car, I, this.others); car.helpBrake = 0; if (A.slow) slow(car, I, this.others, levelOf(A.help, car.track)) }
    this.look[0] = damp(this.look[0], G ? -G.rx * 2.2 : 0, 8, dt); this.look[1] = damp(this.look[1], G ? -G.ry * 0.7 : 0, 8, dt); this.lookBack = this.is('back') || !!G?.rs; return I
  }
  gamepad() {
    const p = [...(navigator.getGamepads?.() ?? [])].find((g) => g?.connected && g.mapping === 'standard'); if (!p) return null; const dz = (v, d = 0.09) => { const a = Math.abs(v); return a < d ? 0 : Math.sign(v) * ((a - d) / (1 - d)) }, pull = (v, c) => clamp((v - 0.03) / 0.94) ** c, b = p.buttons.map((x) => x.value), fire = (i, a) => { if (b[i] > 0.5 && !(this.prev[i] > 0.5)) { this.hit.add(a); this.pad = true } }
    fire(5, 'up'); fire(1, 'up'); fire(4, 'down'); fire(2, 'down'); fire(3, 'camera'); fire(14, 'aid'); fire(15, 'lights'); fire(8, 'recover'); fire(9, 'pause'); fire(12, 'photo'); fire(13, 'replay'); fire(0, 'ok'); fire(1, 'cancel'); this.prev = b; const x = dz(p.axes[0]), G = { x, rx: dz(p.axes[2], 0.15), ry: dz(p.axes[3], 0.15), lt: pull(b[6], 1.4), rt: pull(b[7], 1.3), a: b[0] > 0.5, rs: b[11] > 0.5 }; if (Math.abs(G.x) + G.lt + G.rt > 0.03) this.pad = true; this.dev = p; return this.pad ? G : null
  }
  // Rumble says what the tyres are doing. Light motor: front tyres near their limit, kerbs. Heavy motor: rear sliding, rough ground, blows, gear changes.
  // Triggers pulse when the anti-lock brakes or traction control step in.
  rumble(car, dt) {
    this.rumbleT -= dt; if (!this.pad || this.o.rumble === 0 || this.rumbleT > 0 || !this.dev?.vibrationActuator) return; this.rumbleT = 0.05; this.beat = !this.beat
    const W = car.wheels, k = this.o.rumble ?? 1, go = smooth(1, 12, car.speed), down = W.filter((w) => w.Fz > 100), on = (a, b) => down.filter((w) => w.c.surface >= a && w.c.surface <= b).length / 4, pulse = this.beat ? 1 : 0.35
    const kerb = on(1, 1) * go, rough = on(2, 4) * go, front = smooth(0.8, 1.15, (W[0].slip + W[1].slip) / 2) * go, rear = smooth(1.15, 2.4, Math.max(W[2].slip, W[3].slip)) * go, hit = this.blow ?? 0, kick = this.gear !== undefined && car.gear !== this.gear && car.gear > 0 ? 0.28 : 0; this.blow = 0; this.gear = car.gear
    const e = { duration: 90, startDelay: 0, strongMagnitude: clamp((hit + kick + rear * 0.4 + rough * 0.7 * pulse + kerb * 0.45 * pulse) * k), weakMagnitude: clamp((front * 0.22 + rear * 0.2 + kerb * 0.6 + rough * 0.3 + hit * 0.6) * k) }
    const abs = Math.min(W[0].abs, W[1].abs) < 0.97 && car.speed > 3, tc = car.tcCut < 0.94 && car.input?.throttle > 0.1, T = { ...e, leftTrigger: clamp((abs ? 0.55 * pulse : 0) * k), rightTrigger: clamp((tc ? 0.4 * pulse : 0) * k) }
    try { const a = this.dev.vibrationActuator, kind = a.effects?.includes('trigger-rumble') ? 'trigger-rumble' : 'dual-rumble'; a.playEffect(kind, kind === 'trigger-rumble' ? T : e)?.catch?.(() => {}) } catch { /* this pad has no motors */ }
  }
  dispose() { for (const f of this.stops) f() }
}
