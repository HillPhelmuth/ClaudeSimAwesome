// Keyboard, mouse (pointer lock, raw) and gamepad. Presses queue up until the game takes them, so none is lost.
export const DEFAULT_BINDS = {
  forward: ['KeyW'], back: ['KeyS'], left: ['KeyA'], right: ['KeyD'], run: ['ShiftLeft', 'ShiftRight'], slow: ['KeyX'],
  fire: ['Mouse0'], scope: ['Mouse2'], reload: ['KeyR'], swap: ['KeyF'], lower: ['KeyC'], raise: ['Space'], prone: ['KeyZ'], leanL: ['KeyQ'], leanR: ['KeyE'],
  up: ['ArrowUp'], down: ['ArrowDown'], wleft: ['ArrowLeft'], wright: ['ArrowRight'], knob: ['Mouse1'], knob1: ['Digit1'], knob2: ['Digit2'], knob3: ['Digit3'], knob4: ['Digit4'], zero: ['KeyK'], light: ['KeyL'],
  ask: ['KeyV'], card: ['Tab'], laser: ['KeyH'], glass: ['KeyN'], drone: ['KeyO'], tripod: ['KeyT'], plants: ['KeyG'], dress: ['KeyB'], map: ['KeyM'], dossier: ['KeyJ'],
}
export const ACTIONS = {
  Moving: { forward: 'Forward', back: 'Back', left: 'Left', right: 'Right', run: 'Run, or hold breath when aiming', slow: 'Move quietly', raise: 'Rise', lower: 'Get lower', prone: 'Lie down or stand up', leanL: 'Lean left', leanR: 'Lean right' },
  Rifle: { fire: 'Fire, or use the tool in hand', scope: 'Look through the scope', reload: 'Reload', swap: 'Change cartridge', tripod: 'Tripod' },
  Scope: { knob: 'Next knob for the wheel', knob1: 'Wheel turns power', knob2: 'Wheel turns elevation', knob3: 'Wheel turns windage', knob4: 'Wheel turns focus', up: 'Elevation up', down: 'Elevation down', wleft: 'Windage left', wright: 'Windage right', zero: 'Set this as zero', light: 'Lit reticle' },
  Fieldcraft: { ask: 'Ask your spotter', card: 'Data card', laser: 'Laser rangefinder', glass: 'Spotting scope', drone: 'Quadcopter', plants: 'Add local plants', dress: 'Dress a wound', map: 'Map', dossier: 'Orders' },
}
const NAMES = { Mouse0: 'Left mouse', Mouse1: 'Middle mouse', Mouse2: 'Right mouse', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5', Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Left Alt', AltRight: 'Right Alt', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: 'Enter', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\' }
export const keyName = (c) => NAMES[c] ?? c?.replace(/^(Key|Digit)/, '').replace('Numpad', 'Num ') ?? '–'
// gamepad: the d-pad works the knobs; holding the left bumper turns the face buttons into tools
export const PAD = { fire: 'RT', scope: 'LT', run: 'L3', raise: 'Y', lower: 'B', reload: 'X', ask: 'A', leanL: 'LB', leanR: 'RB', up: 'D-pad up', down: 'D-pad down', wleft: 'D-pad left', wright: 'D-pad right', card: 'View', knob: 'R3', prone: 'B', map: 'View' }

export class Input {
  constructor(el, binds) {
    this.el = el; this.binds = binds ?? DEFAULT_BINDS; this.down = new Set(); this.queued = new Set(); this.look = [0, 0]; this.wheel = 0; this.enabled = false; this.noLock = false; this.capture = null
    this.pad = {}; this.padEdge = {}; this.padLook = [0, 0]; this.padMove = [0, 0]; this.usingPad = false; this.off = []; this.rumbleOn = true
    const on = (t, n, f, o) => { t.addEventListener(n, f, o); this.off.push(() => t.removeEventListener(n, f, o)) }
    const press = (c, e) => { if (this.capture) { e.preventDefault(); e.stopPropagation(); const f = this.capture; this.capture = null; f(c); return true } if (!this.enabled) return false; this.down.add(c); this.queued.add(c); this.usingPad = false; return true }
    on(window, 'keydown', (e) => { if (e.repeat) { if (this.enabled && this.eats(e)) e.preventDefault(); return } if (this.enabled && this.eats(e)) e.preventDefault(); press(e.code, e) }, true)
    on(window, 'keyup', (e) => { this.down.delete(e.code); if (this.enabled && e.code.startsWith('Alt')) e.preventDefault() })
    on(window, 'mousedown', (e) => { if (this.enabled && !this.frozen && document.pointerLockElement !== this.el && e.target === this.el) this.lock() })
    on(window, 'mousedown', (e) => { if (this.capture || (this.enabled && this.steering(e))) { if (e.button > 0) e.preventDefault(); press('Mouse' + e.button, e) } }, true)
    on(window, 'mouseup', (e) => { this.down.delete('Mouse' + e.button); if (this.enabled && e.button > 2) e.preventDefault() })
    on(window, 'mousemove', (e) => { if (this.enabled && this.steering(e)) { this.look[0] += e.movementX; this.look[1] += e.movementY } })
    on(window, 'wheel', (e) => { if (this.enabled) this.wheel -= Math.sign(e.deltaY) }, { passive: true })
    on(window, 'blur', () => this.down.clear())
    on(window, 'contextmenu', (e) => { if (this.enabled || this.capture) e.preventDefault() })
  }
  // keep the page from scrolling, searching or moving focus on keys the game uses; leave reload and devtools alone
  eats(e) { return !e.ctrlKey && !e.metaKey && !/^F\d/.test(e.code) && (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow') || e.code.startsWith('Alt') || Object.values(this.binds).some((l) => l.includes(e.code))) }
  // without pointer lock (some embedded browsers refuse it) the mouse still steers while it is over the game
  steering(e) { return document.pointerLockElement === this.el || (this.noLock && e.target === this.el) }
  async lock() { try { try { await this.el.requestPointerLock({ unadjustedMovement: true }) } catch (e) { if (e?.name !== 'NotSupportedError') throw e; await this.el.requestPointerLock() } this.noLock = false } catch { this.noLock = document.pointerLockElement !== this.el } }
  unlock() { if (document.pointerLockElement) document.exitPointerLock() }
  // the next key or button goes to f instead of the game. Used for changing the controls.
  listen(f) { this.capture = f }
  held(a) { return this.binds[a]?.some((c) => this.down.has(c)) || !!this.pad[a] }
  take(a) { let hit = !!this.padEdge[a]; this.padEdge[a] = false; for (const c of this.binds[a] ?? []) if (this.queued.delete(c)) hit = true; return hit }
  // leave nothing waiting that this state of the game has no use for
  flush() { this.queued.clear(); this.padEdge = {} }
  reset() { this.queued.clear(); this.padEdge = {}; this.down.clear(); this.look = [0, 0]; this.wheel = 0 }
  takeLook() { const l = this.look; this.look = [0, 0]; return l }
  takeWheel() { const w = this.wheel; this.wheel = 0; return w }
  poll() {
    const gp = [...(navigator.getGamepads?.() ?? [])].find((g) => g?.connected), now = {}; this.padLook = [0, 0]; this.padMove = [0, 0]; this.gp = gp
    if (gp) {
      const stick = (x = 0, y = 0, dz) => { const l = Math.hypot(x, y); if (l < dz) return [0, 0]; const k = Math.min(1, (l - dz) / (0.96 - dz)) / l; return [x * k, y * k] }, b = (i) => (gp.buttons[i]?.value ?? 0) > 0.35 || !!gp.buttons[i]?.pressed
      this.padMove = stick(gp.axes[0], gp.axes[1], 0.16); const l = stick(gp.axes[2], gp.axes[3], 0.1), m = Math.hypot(...l) ** 1.3; this.padLook = [l[0] * m, l[1] * m]; const alt = b(4)
      Object.assign(now, { fire: b(7), scope: b(6), run: b(10), knob: b(11), leanR: b(5) && !alt, pause: b(9), card: b(8) && !alt, map: b(8) && alt, ok: b(0), no: b(1), up: b(12), down: b(13), wleft: b(14), wright: b(15), mu: b(12) || gp.axes[1] < -0.6, md: b(13) || gp.axes[1] > 0.6, ml: b(14) || gp.axes[0] < -0.6, mr: b(15) || gp.axes[0] > 0.6 }, alt ? { laser: b(0), glass: b(3), plants: b(1), swap: b(2), tripod: b(5) } : { ask: b(0), lower: b(1), reload: b(2), raise: b(3) })
      if (Object.values(now).some(Boolean) || Math.hypot(...this.padMove) > 0.3 || Math.hypot(...this.padLook) > 0.3) this.usingPad = true
    }
    for (const k in now) if (now[k] && !this.pad[k]) this.padEdge[k] = true
    this.pad = now
  }
  rumble(strong, weak, ms) { if (!this.usingPad || !this.rumbleOn) return; this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {}) }
  dispose() { this.off.forEach((f) => f()) }
}
