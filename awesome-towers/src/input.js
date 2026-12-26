// Keyboard, mouse (pointer lock, raw) and gamepad. Presses queue up until the sim takes them.
export const BINDS = {
  forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  jump: ['Space'], dash: ['ShiftLeft', 'ShiftRight'], slam: ['KeyC'], grapple: ['KeyF'], q: ['KeyQ'], r: ['KeyR'], use: ['KeyE'],
  fire: ['Mouse0'], alt: ['Mouse2'], sell: ['KeyX'], move: ['KeyV'], undo: ['KeyZ'], redo: ['KeyY'], keep: ['AltLeft'], turn: ['KeyT'],
  ready: ['KeyG'], map: ['Tab'], hero: ['KeyH'], build: ['KeyB'], pause: ['Escape', 'KeyP'], b1: ['Digit1'], b2: ['Digit2'], b3: ['Digit3'], b4: ['Digit4'], b5: ['Digit5'], b6: ['Digit6'],
}
const EAT = new Set(['Tab', 'Space', 'AltLeft', 'KeyW', 'KeyS', 'KeyZ', 'KeyY', 'KeyF', 'KeyG', 'KeyR'])

export class Input {
  constructor(el) {
    this.el = el; this.down = new Set(); this.queued = new Set(); this.look = [0, 0]; this.wheel = 0; this.enabled = false; this.noLock = false
    this.pad = {}; this.padEdge = {}; this.padPrev = {}; this.padLook = [0, 0]; this.padMove = [0, 0]; this.usingPad = false; this.lastMove = 0
    this.off = []
    const on = (t, n, f, o) => { t.addEventListener(n, f, o); this.off.push(() => t.removeEventListener(n, f, o)) }
    on(window, 'keydown', (e) => { if (!this.enabled) return; if ((EAT.has(e.code) || e.code.startsWith('Arrow')) && !(e.ctrlKey && e.code === 'KeyR')) e.preventDefault(); if (!e.repeat) { this.down.add(e.code); this.queued.add(e.code); this.usingPad = false } })
    on(window, 'keyup', (e) => { this.down.delete(e.code); if (this.enabled && e.code === 'AltLeft') e.preventDefault() })
    on(window, 'mousedown', (e) => { if (!this.enabled || !this.steering(e)) return; const c = 'Mouse' + e.button; this.down.add(c); this.queued.add(c); this.usingPad = false })
    on(window, 'mouseup', (e) => this.down.delete('Mouse' + e.button))
    on(window, 'mousemove', (e) => { if (this.enabled && this.steering(e)) { this.look[0] += e.movementX; this.look[1] += e.movementY } })
    on(window, 'wheel', (e) => { if (this.enabled) this.wheel += Math.sign(e.deltaY) }, { passive: true })
    on(window, 'blur', () => this.down.clear())
    on(window, 'contextmenu', (e) => { if (this.enabled) e.preventDefault() })
  }
  // Without pointer lock (some embedded browsers refuse it) the mouse still steers while it is over the game.
  steering(e) { return document.pointerLockElement === this.el || (this.noLock && e.target === this.el) }
  async lock() { try { let p; try { p = this.el.requestPointerLock({ unadjustedMovement: true }); await p } catch (e) { if (e?.name !== 'NotSupportedError') throw e; await this.el.requestPointerLock() } this.noLock = false } catch { this.noLock = true } }
  unlock() { if (document.pointerLockElement) document.exitPointerLock() }
  held(a) { return BINDS[a].some((c) => this.down.has(c)) || !!this.pad[a] }
  pressed(a) { return BINDS[a]?.some((c) => this.queued.has(c)) || !!this.padEdge[a] }
  take(a) { const p = this.pressed(a); for (const c of BINDS[a] ?? []) this.queued.delete(c); this.padEdge[a] = false; return p }
  clear() { this.queued.clear(); this.padEdge = {} }
  reset() { this.clear(); this.down.clear(); this.look = [0, 0]; this.wheel = 0 }
  takeLook() { const l = this.look; this.look = [0, 0]; return l }
  takeWheel() { const w = this.wheel; this.wheel = 0; return w }
  poll() {
    const gp = [...(navigator.getGamepads?.() ?? [])].find((g) => g?.connected), now = {}
    this.padLook = [0, 0]; this.padMove = [0, 0]
    if (gp) {
      const dz = (v = 0) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84), sq = (v) => Math.sign(v) * v * v, b = (i) => !!gp.buttons[i]?.pressed
      this.padMove = [dz(gp.axes[0]), dz(gp.axes[1])]; this.padLook = [sq(dz(gp.axes[2])), sq(dz(gp.axes[3]))]
      Object.assign(now, { jump: b(0), slam: b(1), use: b(2), move: b(3), grapple: b(4), dash: b(5), alt: b(6), fire: b(7), map: b(8), pause: b(9), q: b(10), r: b(11), ready: b(12), sell: b(13), bprev: b(14), bnext: b(15) })
      if (Object.values(now).some(Boolean) || Math.abs(this.padMove[0]) + Math.abs(this.padMove[1]) > 0.3) this.usingPad = true
    }
    for (const k in now) if (now[k] && !this.padPrev[k]) this.padEdge[k] = true
    this.pad = now; this.padPrev = now
  }
  dispose() { this.off.forEach((f) => f()) }
}
