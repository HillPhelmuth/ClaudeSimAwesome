// Keyboard is the board, mouse is the body. Keys ramp like a foot rolling onto an edge; the mouse moves a weighted stick.
import { clamp, damp } from '../sim/noise.js'
import { idle } from '../sim/rider.js'

export const DEFAULTS = { left: 'KeyA', right: 'KeyD', point: 'KeyW', brake: 'KeyS', pop: 'Space', grabF: 'Mouse0', grabB: 'Mouse2', interact: 'KeyF', camera: 'KeyV', retry: 'KeyR', mark: 'KeyT', replay: 'KeyB', map: 'Tab', look: 'KeyQ', wave: 'KeyG', horn: 'KeyH' }
export const LABELS = { left: 'Edge left', right: 'Edge right', point: 'Point it / nose down', brake: 'Brake / nose up', pop: 'Crouch, release to pop', grabF: 'Front hand', grabB: 'Back hand', interact: 'Interact', camera: 'Change camera', retry: 'Retry from marker', mark: 'Set marker', replay: 'Replay', map: 'Map', look: 'Look around (hold)', wave: 'Wave', horn: 'Lights' }
export const nice = (c) => ({ Mouse0: 'Left mouse', Mouse1: 'Middle mouse', Mouse2: 'Right mouse', Space: 'Space', Tab: 'Tab', ShiftLeft: 'Shift', ControlLeft: 'Ctrl', AltLeft: 'Alt', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' })[c] ?? c.replace(/^Key|^Digit/, '')

export class Input {
  constructor(el, opts) {
    this.el = el; this.o = opts; this.down = new Set(); this.hit = new Set(); this.out = idle(); this.stick = [0, 0]; this.edge = 0; this.point = 0; this.brake = 0; this.lookX = 0; this.lookY = 0; this.active = false; this.pad = false; this.padPrev = []; this.still = 0; this.listeners = []
    const on = (t, k, f, o) => { t.addEventListener(k, f, o); this.listeners.push(() => t.removeEventListener(k, f, o)) }
    on(window, 'keydown', (e) => { if (this.capture) { e.preventDefault(); this.capture(e.code === 'Escape' ? null : e.code); return } if (!this.active || /INPUT|SELECT|TEXTAREA/.test(e.target?.tagName ?? '')) return; if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'AltLeft'].includes(e.code)) e.preventDefault(); if (!e.repeat) this.press(e.code) })
    on(window, 'keyup', (e) => this.down.delete(e.code)); on(window, 'blur', () => this.down.clear())
    on(el, 'mousedown', (e) => { if (this.capture) { e.preventDefault(); this.capture(`Mouse${e.button}`); return } if (!this.active) return; if (!this.locked && this.o.lock !== false) { this.lock(); return } this.press(`Mouse${e.button}`) }); on(window, 'mouseup', (e) => this.down.delete(`Mouse${e.button}`)); on(el, 'contextmenu', (e) => e.preventDefault())
    on(window, 'mousemove', (e) => { if (!this.active || !this.locked) return; const mx = clamp(e.movementX, -160, 160), my = clamp(e.movementY, -160, 160); if (this.is('look')) { this.lookX -= mx * 0.0035; this.lookY = clamp(this.lookY - my * 0.003, -1.1, 1.1); return } const k = 0.0042 * this.o.mouse; this.stick[0] += mx * k; this.stick[1] -= my * k * (this.o.invertY ? -1 : 1); const l = Math.hypot(...this.stick); if (l > 1) { this.stick[0] /= l; this.stick[1] /= l } this.still = 0; this.pad = false })
    on(document, 'pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === el; if (was && !this.locked && this.active) this.onUnlock?.() })
  }
  lock() { try { this.el.requestPointerLock({ unadjustedMovement: true })?.catch?.(() => { try { this.el.requestPointerLock()?.catch?.(() => {}) } catch { /* the browser may refuse just after Escape; the next click works */ } }) } catch { /* not available here */ } }
  // hand the next key or mouse button to f; Escape hands over null
  listen(f) { this.capture = (c) => { this.capture = null; f(c) } }
  release() { if (document.pointerLockElement) document.exitPointerLock() }
  press(c) { this.down.add(c); for (const [a, k] of Object.entries(this.o.keys)) if (k === c) this.hit.add(a) }
  is(a) { return this.down.has(this.o.keys[a]) }
  // edge-triggered actions, read once
  take(a) { const h = this.hit.has(a); this.hit.delete(a); return h }
  sample(dt, airborne) {
    const o = this.o, I = this.out, ramp = 2.1 + 5.5 * o.edge, tgt = (this.is('right') ? 1 : 0) - (this.is('left') ? 1 : 0); const G = this.gamepad()
    if (tgt) this.edge += clamp(tgt - this.edge, -ramp * dt * (this.edge * tgt < 0 ? 2.2 : 1), ramp * dt * (this.edge * tgt < 0 ? 2.2 : 1)); else this.edge = damp(this.edge, 0, 7.5, dt)
    this.point = damp(this.point, this.is('point') ? 1 : 0, 12, dt); this.brake = damp(this.brake, this.is('brake') ? 1 : 0, this.is('brake') ? 7 : 14, dt)
    // the stick drifts home when the hand rests, quickly on snow and slowly in the air where a spin should hold
    this.still += dt; const back = this.still > 0.05 ? (airborne ? 1.1 : 3.4) * o.recentre : 0; this.stick[0] *= Math.exp(-back * dt); this.stick[1] *= Math.exp(-back * dt); if (!this.is('look')) { this.lookX = damp(this.lookX, 0, 4, dt); this.lookY = damp(this.lookY, 0, 4, dt) }
    I.edge = Math.abs(this.edge) < 0.004 ? 0 : this.edge; I.point = this.point < 0.01 ? 0 : this.point; I.brake = this.brake < 0.01 ? 0 : this.brake; I.bx = this.stick[0]; I.by = this.stick[1]; I.crouch = this.is('pop') ? 1 : 0; I.grabF = this.is('grabF') ? 1 : 0; I.grabB = this.is('grabB') ? 1 : 0
    if (G) { if (G.x) I.edge = G.x; if (G.y < 0) I.point = Math.max(I.point, -G.y); if (G.y > 0) I.brake = Math.max(I.brake, G.y); if (G.rx || G.ry) { I.bx = G.rx; I.by = -G.ry } I.crouch = Math.max(I.crouch, G.pop); I.grabF = Math.max(I.grabF, G.gf); I.grabB = Math.max(I.grabB, G.gb) }
    return I
  }
  gamepad() {
    const p = [...(navigator.getGamepads?.() ?? [])].find((g) => g?.connected && g.mapping === 'standard'); if (!p || !this.active) return null; const dz = (v) => { const a = Math.abs(v); return a < 0.14 ? 0 : Math.sign(v) * ((a - 0.14) / 0.86) ** 1.4 }, b = p.buttons.map((x) => x.value), fire = (i, a) => { if (b[i] > 0.5 && !(this.padPrev[i] > 0.5)) { this.hit.add(a); this.pad = true } }
    fire(0, 'interact'); fire(3, 'camera'); fire(1, 'retry'); fire(2, 'mark'); fire(8, 'map'); fire(9, 'pause'); fire(12, 'wave'); fire(13, 'replay'); fire(15, 'horn'); this.padPrev = b; const G = { x: dz(p.axes[0]), y: dz(p.axes[1]), rx: dz(p.axes[2]), ry: dz(p.axes[3]), pop: b[7] > 0.3 ? 1 : 0, gf: b[4] > 0.5 ? 1 : 0, gb: b[5] > 0.5 ? 1 : 0 }; if (Math.abs(G.x) + Math.abs(G.y) + Math.abs(G.rx) + Math.abs(G.ry) + G.pop > 0.2) this.pad = true; if (b[6] > 0.4) { this.lookX -= G.rx * 0.05; this.lookY = clamp(this.lookY - G.ry * 0.04, -1.1, 1.1); G.rx = G.ry = 0 } return G
  }
  dispose() { for (const f of this.listeners) f() }
}
