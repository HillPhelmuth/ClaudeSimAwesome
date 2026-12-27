// Keyboard, mouse (pointer lock, raw) and gamepad. Presses queue up until the rules take them, so none is lost.
export const DEFAULT_BINDS = {
  forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], jump: ['Space'], dash: ['ShiftLeft', 'ShiftRight'],
  fire: ['Mouse0'], alt: ['Mouse2'], hook: ['KeyE', 'Mouse4'], kick: ['KeyF', 'Mouse3'], last: ['KeyQ'],
  w1: ['Digit1'], w2: ['Digit2'], w3: ['Digit3'], w4: ['Digit4'], w5: ['Digit5'], w6: ['Digit6'], map: ['Tab', 'KeyM'],
}
export const ACTIONS = { forward: 'Forward', back: 'Back', left: 'Left', right: 'Right', jump: 'Jump', dash: 'Dash', fire: 'Fire', alt: 'Alt-fire', hook: 'Chain hook', kick: 'Kick', last: 'Last weapon', w1: 'Rivet Gun', w2: 'The Confessor', w3: 'Rosary', w4: 'Thurible', w5: 'Halo', w6: 'The Organ', map: 'Map' }
const NAMES = { Mouse0: 'Left mouse', Mouse1: 'Middle mouse', Mouse2: 'Right mouse', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5', Space: 'Space', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Left Alt', AltRight: 'Right Alt', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Enter: 'Enter', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\' }
export const keyName = (c) => NAMES[c] ?? c?.replace(/^(Key|Digit)/, '').replace('Numpad', 'Num ') ?? '–'
export const PAD = { forward: 'Left stick', jump: 'A', dash: 'LB', hook: 'RB', kick: 'B', fire: 'RT', alt: 'LT', last: 'Y', map: 'View' }

export class Input {
  constructor(el, binds) {
    this.el = el; this.binds = binds ?? DEFAULT_BINDS; this.down = new Set(); this.queued = new Set(); this.look = [0, 0]; this.wheel = 0; this.enabled = false; this.noLock = false; this.capture = null
    this.pad = {}; this.padEdge = {}; this.padLook = [0, 0]; this.padMove = [0, 0]; this.usingPad = false; this.off = []; this.rumbleOn = true
    const on = (t, n, f, o) => { t.addEventListener(n, f, o); this.off.push(() => t.removeEventListener(n, f, o)) }
    const press = (c, e) => { if (this.capture) { e.preventDefault(); e.stopPropagation(); const f = this.capture; this.capture = null; f(c); return true } if (!this.enabled) return false; this.down.add(c); this.queued.add(c); this.usingPad = false; return true }
    on(window, 'keydown', (e) => { if (e.repeat) { if (this.enabled && this.eats(e)) e.preventDefault(); return } if (this.enabled && this.eats(e)) e.preventDefault(); press(e.code, e) }, true)
    on(window, 'keyup', (e) => { this.down.delete(e.code); if (this.enabled && e.code.startsWith('Alt')) e.preventDefault() })
    // A lock refused right after Escape is asked for again on the next click.
    on(window, 'mousedown', (e) => { if (this.enabled && this.noLock && e.target === this.el) this.lock() })
    on(window, 'mousedown', (e) => { if (this.capture || (this.enabled && this.steering(e))) { if (e.button > 2) e.preventDefault(); press('Mouse' + e.button, e) } }, true)
    on(window, 'mouseup', (e) => { this.down.delete('Mouse' + e.button); if (this.enabled && e.button > 2) e.preventDefault() })
    on(window, 'mousemove', (e) => { if (this.enabled && this.steering(e)) { this.look[0] += e.movementX; this.look[1] += e.movementY } })
    on(window, 'wheel', (e) => { if (this.enabled) this.wheel += Math.sign(e.deltaY) }, { passive: true })
    on(window, 'blur', () => this.down.clear())
    on(window, 'contextmenu', (e) => { if (this.enabled || this.capture) e.preventDefault() })
  }
  // Keep the page from scrolling, searching or moving focus on keys the game uses; leave reload and devtools alone.
  eats(e) { return !e.ctrlKey && !e.metaKey && !/^F\d/.test(e.code) && (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow') || e.code.startsWith('Alt') || Object.values(this.binds).some((l) => l.includes(e.code))) }
  // Without pointer lock (some embedded browsers refuse it) the mouse still steers while it is over the game.
  steering(e) { return document.pointerLockElement === this.el || (this.noLock && e.target === this.el) }
  async lock() { try { try { await this.el.requestPointerLock({ unadjustedMovement: true }) } catch (e) { if (e?.name !== 'NotSupportedError') throw e; await this.el.requestPointerLock() } this.noLock = false } catch { this.noLock = document.pointerLockElement !== this.el } }
  unlock() { if (document.pointerLockElement) document.exitPointerLock() }
  // The next key or button goes to f instead of the game. Used for changing the controls.
  listen(f) { this.capture = f }
  held(a) { return this.binds[a].some((c) => this.down.has(c)) || !!this.pad[a] }
  take(a) { let hit = !!this.padEdge[a]; this.padEdge[a] = false; for (const c of this.binds[a] ?? []) if (this.queued.delete(c)) hit = true; return hit }
  reset() { this.queued.clear(); this.padEdge = {}; this.down.clear(); this.look = [0, 0]; this.wheel = 0 }
  takeLook() { const l = this.look; this.look = [0, 0]; return l }
  takeWheel() { const w = this.wheel; this.wheel = 0; return w }
  poll() {
    const gp = [...(navigator.getGamepads?.() ?? [])].find((g) => g?.connected), now = {}
    this.padLook = [0, 0]; this.padMove = [0, 0]; this.gp = gp
    if (gp) {
      const stick = (x = 0, y = 0, dz) => { const l = Math.hypot(x, y); if (l < dz) return [0, 0]; const k = Math.min(1, (l - dz) / (0.96 - dz)) / l; return [x * k, y * k] }, b = (i) => (gp.buttons[i]?.value ?? 0) > 0.35 || !!gp.buttons[i]?.pressed
      this.padMove = stick(gp.axes[0], gp.axes[1], 0.16); const l = stick(gp.axes[2], gp.axes[3], 0.11), m = Math.hypot(...l) ** 1.1; this.padLook = [l[0] * m, l[1] * m]
      Object.assign(now, { jump: b(0), kick: b(1) || b(11), next: b(2), last: b(3), dash: b(4) || b(10), hook: b(5), alt: b(6), fire: b(7), map: b(8), pause: b(9), w3: b(12), w4: b(15), w5: b(13), w6: b(14), ok: b(0), no: b(1), up: b(12) || gp.axes[1] < -0.6, dn: b(13) || gp.axes[1] > 0.6, lt: b(14) || gp.axes[0] < -0.6, rt: b(15) || gp.axes[0] > 0.6 })
      if (Object.values(now).some(Boolean) || Math.hypot(...this.padMove) > 0.3 || Math.hypot(...this.padLook) > 0.3) this.usingPad = true
    }
    for (const k in now) if (now[k] && !this.pad[k]) this.padEdge[k] = true
    this.pad = now
  }
  rumble(strong, weak, ms) { if (!this.usingPad || !this.rumbleOn) return; this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {}) }
  dispose() { this.off.forEach((f) => f()) }
}
