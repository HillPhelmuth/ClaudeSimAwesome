// Keyboard and gamepad -> boxer intentions. Bindings are rebindable and saved. (Adapted from the awesome-fighter project.)
const KEY = 'longcount.controls'
export const ACTIONS = { up: 'Move up / forward', down: 'Move down / back', left: 'Move left', right: 'Move right', jab: 'Jab', cross: 'Cross', leadHook: 'Lead hook', rearHook: 'Rear hook', leadUpper: 'Lead uppercut', rearUpper: 'Rear uppercut', body: 'Aim at body (hold)', guard: 'Guard (hold)', slipL: 'Slip left', slipR: 'Slip right', duck: 'Roll under', clinch: 'Clinch', camera: 'Switch camera', pause: 'Pause', debug: 'Developer view' }
export const DEFAULT_KEYS = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', jab: 'KeyJ', cross: 'KeyK', leadHook: 'KeyU', rearHook: 'KeyI', leadUpper: 'KeyO', rearUpper: 'KeyL', body: 'ShiftLeft', guard: 'Space', slipL: 'KeyQ', slipR: 'KeyE', duck: 'KeyC', clinch: 'KeyF', camera: 'KeyV', pause: 'Escape', debug: 'Backquote' }
export const PAD = { jab: 2, cross: 3, leadHook: 0, rearHook: 1, leadUpper: 4, rearUpper: 5, body: 6, guard: 7, camera: 8, pause: 9, clinch: 10 }
export const PUNCH_KEYS = ['jab', 'cross', 'leadHook', 'rearHook', 'leadUpper', 'rearUpper']
const NAMES = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R Shift', Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ControlLeft: 'Ctrl', Semicolon: ';', Comma: ',', Period: '.', Backquote: '`' }
export const keyName = (c) => NAMES[c] ?? c.replace(/^Key|^Digit/, '').replace('Numpad', 'Num ')
const typing = (t) => t && (t.tagName === 'TEXTAREA' || t.isContentEditable || (t.tagName === 'INPUT' && !['range', 'checkbox', 'button'].includes(t.type)))

export class Input {
  constructor() {
    this.down = new Set(); this.hit = new Set(); this.prev = {}; this.capture = null
    try { this.keys = { ...DEFAULT_KEYS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { this.keys = { ...DEFAULT_KEYS } }
    this.kd = (e) => { if (this.capture) { e.preventDefault(); const c = this.capture; this.capture = null; c(e.code); return } if (typing(e.target)) return; if (this.active && Object.values(this.keys).includes(e.code)) e.preventDefault(); if (!e.repeat) { this.down.add(e.code); this.hit.add(e.code) } }
    this.ku = (e) => this.down.delete(e.code); this.bl = () => this.down.clear(); addEventListener('keydown', this.kd); addEventListener('keyup', this.ku); addEventListener('blur', this.bl)
  }
  bind(a, code) { for (const k in this.keys) if (this.keys[k] === code) this.keys[k] = this.keys[a]; this.keys[a] = code; localStorage.setItem(KEY, JSON.stringify(this.keys)) }
  resetKeys() { this.keys = { ...DEFAULT_KEYS }; localStorage.removeItem(KEY) }
  // one reading per frame: held state plus the presses since the last read
  read() {
    const o = { held: {}, pressed: {}, x: 0, y: 0, slip: 0, duck: false }, gp = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected && p.mapping === 'standard')
    for (const [a, c] of Object.entries(this.keys)) { o.held[a] = this.down.has(c); o.pressed[a] = this.hit.has(c) } o.enter = this.hit.has('Enter') || this.hit.has('Space'); this.hit.clear()
    o.x = (o.held.right ? 1 : 0) - (o.held.left ? 1 : 0); o.y = (o.held.up ? 1 : 0) - (o.held.down ? 1 : 0); o.slip = (o.held.slipL ? 1 : 0) - (o.held.slipR ? 1 : 0); o.duck = o.held.duck
    if (gp) {
      const dz = (v) => (Math.abs(v) < 0.18 ? 0 : v); for (const [a, b] of Object.entries(PAD)) { const d = gp.buttons[b]?.pressed || gp.buttons[b]?.value > 0.4; if (d) o.held[a] = true; if (d && !this.prev[b]) o.pressed[a] = true; this.prev[b] = d }
      const d = (b) => (gp.buttons[b]?.pressed ? 1 : 0); o.x += dz(gp.axes[0]) + d(15) - d(14); o.y -= dz(gp.axes[1]) + d(13) - d(12); o.slip -= dz(gp.axes[2] ?? 0); if ((gp.axes[3] ?? 0) > 0.5) o.duck = true; if (o.pressed.leadHook) o.enter = true; o.pad = true
    }
    o.x = Math.max(-1, Math.min(1, o.x)); o.y = Math.max(-1, Math.min(1, o.y)); return o
  }
  dispose() { removeEventListener('keydown', this.kd); removeEventListener('keyup', this.ku); removeEventListener('blur', this.bl) }
}
