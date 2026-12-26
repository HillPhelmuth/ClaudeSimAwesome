// Keyboard, gamepads and touch for two players, turned into the simulation's input bits.
import { I } from './sim/input.js'
import { load, save } from './ui/store.js'

export const ACTIONS = { up: ['Jump', I.U], down: ['Crouch', I.D], left: ['Left', I.L], right: ['Right', I.R], light: ['Light', I.LT], medium: ['Medium', I.MD], heavy: ['Heavy', I.HV], special: ['Special', I.SP], flash: ['Flash', I.FL], throw: ['Throw', I.TH], dash: ['Dash', I.DA] }
export const KEYS = [{ up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', light: 'KeyU', medium: 'KeyI', heavy: 'KeyO', special: 'KeyJ', flash: 'KeyK', throw: 'KeyL', dash: 'Space' }, { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', light: 'Numpad4', medium: 'Numpad5', heavy: 'Numpad6', special: 'Numpad1', flash: 'Numpad2', throw: 'Numpad3', dash: 'Numpad0' }]
export const PADS = { light: 2, medium: 3, heavy: 5, special: 0, flash: 1, throw: 4, dash: 7 }
const NICE = { Space: 'Space', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: 'Shift', ShiftRight: 'R Shift', ControlLeft: 'Ctrl', Semicolon: ';', Comma: ',', Period: '.', Slash: '/', Enter: 'Enter', Backquote: '`' }
export const nice = (c) => NICE[c] ?? (c ?? '').replace(/^Key|^Digit/, '').replace('Numpad', 'Num ')
export const PADNAME = ['A / ✕', 'B / ○', 'X / □', 'Y / △', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3']
const typing = (t) => t && (t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || (t.tagName === 'INPUT' && !['range', 'checkbox', 'button'].includes(t.type)))

export class Input {
  constructor() {
    this.down = new Set(); this.tapped = new Set(); this.active = false; this.capture = null; this.touch = 0; this.solo = true; this.keys = [load('keys1', KEYS[0]), load('keys2', KEYS[1])]; this.pads = load('pads', PADS); this.hooks = new Set(); this.lastDevice = 'keys'; this.off = []
    const on = (t, k, f, o) => { t.addEventListener(k, f, o); this.off.push(() => t.removeEventListener(k, f, o)) }
    on(window, 'keydown', (e) => { if (this.capture) { e.preventDefault(); e.stopPropagation(); const f = this.capture; this.capture = null; f(e.code === 'Escape' ? null : e.code); return } if (typing(e.target)) return; this.lastDevice = 'keys'; if (this.active && (this.uses(e.code) || e.code === 'Tab')) e.preventDefault(); if (!e.repeat) { this.down.add(e.code); this.tapped.add(e.code); for (const h of this.hooks) h(e.code) } })
    on(window, 'keyup', (e) => this.down.delete(e.code)); on(window, 'blur', () => this.down.clear())
  }
  uses(c) { return this.keys.some((k) => Object.values(k).includes(c)) }
  bind(p, a, code) { const k = this.keys[p]; for (const n in k) if (k[n] === code) k[n] = k[a]; k[a] = code; save(`keys${p + 1}`, k) }
  bindPad(a, b) { for (const n in this.pads) if (this.pads[n] === b) this.pads[n] = this.pads[a]; this.pads[a] = b; save('pads', this.pads) }
  reset() { this.keys = [{ ...KEYS[0] }, { ...KEYS[1] }]; this.pads = { ...PADS }; save('keys1', this.keys[0]); save('keys2', this.keys[1]); save('pads', this.pads) }
  padList() { return [...(navigator.getGamepads?.() ?? [])].filter((p) => p?.connected) }
  kb(p) { let v = 0; for (const a in ACTIONS) if (this.down.has(this.keys[p][a]) || this.tapped.has(this.keys[p][a])) v |= ACTIONS[a][1]; return v }
  // a tap that came and went between two frames still counts once
  endFrame() { this.tapped.clear() }
  pad(g) { if (!g) return 0; let v = 0; const b = (i) => g.buttons[i]?.pressed || g.buttons[i]?.value > 0.4, [x, y] = g.axes; if (x < -0.45 || b(14)) v |= I.L; if (x > 0.45 || b(15)) v |= I.R; if (y < -0.5 || b(12)) v |= I.U; if (y > 0.5 || b(13)) v |= I.D; for (const a in this.pads) if (b(this.pads[a])) v |= ACTIONS[a][1]; if (v) this.lastDevice = 'pad'; return v }
  // alone, one player may use any device; together, each has their own
  read(p) { if (!this.active) return 0; const G = this.padList(); if (this.solo) { if (p) return 0; let v = this.kb(0) | this.touch; for (const g of G) v |= this.pad(g); return v } return this.kb(p) | (p === 0 ? this.touch : 0) | this.pad(G.length === 1 ? (p === (this.padSide ?? 0) ? G[0] : null) : G[p]) }
  start() { const s = this.padList().some((g) => g.buttons[9]?.pressed), hit = s && !this.was; this.was = s; return hit }
  dispose() { for (const f of this.off) f() }
}
