import { beforeEach, describe, expect, it, vi } from 'vitest'
import { onFlat } from './helpers.js'

// a pretend window, storage and Xbox pad, so the real input code can be driven by numbers
const on = {}, store = {}, pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ value: 0 })), sent: [], vibrationActuator: { effects: ['dual-rumble', 'trigger-rumble'], playEffect: (kind, e) => { pad.sent.push({ kind, ...e }); return Promise.resolve() } } }
let plugged = true
vi.stubGlobal('window', { addEventListener: (k, f) => { (on[k] ??= []).push(f) }, removeEventListener() {} }); vi.stubGlobal('navigator', { getGamepads: () => (plugged ? [pad] : []) }); vi.stubGlobal('localStorage', { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v } })
const { Input } = await import('../src/input/input.js'), { BASE_OPTIONS, loadOptions, saveOptions } = await import('../src/options.js')
const key = (code, down) => on[down ? 'keydown' : 'keyup'].forEach((f) => f({ code, repeat: false, preventDefault() {} })), KEYS = [['ArrowRight', (x) => x > 0.3], ['ArrowLeft', (x) => x < -0.3], ['ArrowUp', (x, t) => t > 0.3], ['ArrowDown', (x, t, b) => b > 0.3]]
beforeEach(() => { for (const k in on) on[k].length = 0; pad.axes.fill(0); pad.buttons.forEach((b) => { b.value = 0 }); pad.sent.length = 0; plugged = true })

// f(t) gives [stick, throttle, brake]; returns the worst angle between where the car points and where it goes
function drive(c, f, { dev = 'pad', secs = 3.5, fps = 60, each } = {}) {
  plugged = dev === 'pad'; const I = new Input(structuredClone(BASE_OPTIONS)), held = {}; let worst = 0, acc = 0
  for (let i = 0; i < secs * fps; i++) {
    const [x, t, b] = f(i / fps); if (plugged) { pad.axes[0] = x; pad.buttons[7].value = t; pad.buttons[6].value = b } else for (const [k, is] of KEYS) { const d = is(x, t, b); if (d !== !!held[k]) { held[k] = d; key(k, d) } }
    const u = I.sample(1 / fps, c); for (acc += 240 / fps; acc >= 1; acc--) c.step(u); c.events.length = 0; if (c.speed > 4) worst = Math.max(worst, Math.abs(Math.atan2(c.vx, c.vz)) * 57.3); each?.(i / fps, I)
  }
  return worst
}
const rolling = (v, id, wet, esc = true) => { const c = onFlat({ tyre: wet ? 'wet' : 'sport' }, wet ? { wetness: () => 0.8, depth: () => 0.3 } : {}, id); c.assist = { ...BASE_OPTIONS.assist, esc }; c.place(0, 0, 0, v); for (const w of c.wheels) w.temp = w.core = 62; return c } // tyres as cold as at the start of a race
const CLUMSY = { 'holds full steering and full throttle': () => [1, 1, 0], 'brakes hard in a bend': (t) => [1, 0, t < 1.2 ? 1 : 0], 'lifts off in a bend': (t) => [1, t < 1 ? 0.8 : 0, 0], 'flicks left and right': (t) => [t < 0.7 ? 1 : t < 1.6 ? -1 : 0, 0.5, 0] }

describe('does not spin when somebody', () => {
  for (const [name, f] of Object.entries(CLUMSY)) it(name, () => { for (const id of ['supercar', 'coupe']) for (const wet of [false, true]) for (const dev of ['pad', 'keys']) for (const v of [14, 24, 45]) expect(drive(rolling(v, id, wet), f, { dev }), `${id} ${wet ? 'wet' : 'dry'} ${dev} ${v} m/s`).toBeLessThan(35) })
})
describe('steering', () => {
  it('stays catchable with stability control off', () => { for (const id of ['supercar', 'coupe']) for (const dev of ['pad', 'keys']) for (const v of [24, 45]) for (const k of ['holds full steering and full throttle', 'flicks left and right']) expect(drive(rolling(v, id, false, false), CLUMSY[k], { dev }), `${id} ${dev} ${v} ${k}`).toBeLessThan(45) })
  it('full stick uses the grip there is without pushing the front tyres past it', () => { for (const v of [20, 40]) { const c = rolling(v, 'supercar'); let g = 0, slip = 0; drive(c, () => [1, 0.5, 0], { secs: 2, each: (t) => { if (t > 1) { g = Math.max(g, Math.abs(c.g[0])); slip = Math.max(slip, c.wheels[0].slip, c.wheels[1].slip) } } }); expect(g).toBeGreaterThan(1.1); expect(slip).toBeLessThan(1.5) } })
  it('answers the stick in order: more stick, more cornering', () => { let last = 0; for (const x of [0.2, 0.35, 0.5, 0.65]) { const c = rolling(35, 'coupe'); let g = 0; drive(c, () => [x, 0.4, 0], { secs: 1.6, each: (t) => { if (t > 1.2) g = Math.abs(c.g[0]) } }); expect(g).toBeGreaterThan(last + 0.05); last = g } })
  it('straightens within half a second of letting go', () => { const c = rolling(35, 'supercar'); let yaw = 9; drive(c, (t) => [t < 1 ? 0.7 : 0, 0.4, 0], { secs: 1.5, each: () => { yaw = Math.abs(c.w[1]) } }); expect(yaw).toBeLessThan(0.05) })
  it('behaves the same at 30 and 144 pictures a second', () => { for (const fps of [30, 144]) expect(drive(rolling(40, 'supercar'), CLUMSY['flicks left and right'], { fps })).toBeLessThan(35) })
  it('gives full lock for parking', () => { const c = onFlat(); c.place(0, 0, 0, 0.5); const I = new Input(structuredClone(BASE_OPTIONS)); pad.axes[0] = -1; let u; for (let i = 0; i < 60; i++) u = I.sample(1 / 60, c); expect(u.steer).toBeGreaterThan(0.98) })
})
describe('pedals and rumble', () => {
  it('feels the first light touch of a trigger', () => { const I = new Input(structuredClone(BASE_OPTIONS)); pad.buttons[6].value = 0.15; expect(I.sample(1 / 60, null).brake).toBeGreaterThan(0.03); pad.buttons[6].value = 1; expect(I.sample(1 / 60, null).brake).toBeCloseTo(1, 2) })
  it('pulses the brake trigger when the anti-lock brakes work, and is quiet on a straight', () => {
    const run = (b) => { pad.sent.length = 0; const c = rolling(40, 'supercar'); drive(c, () => [0, b ? 0 : 0.35, b], { secs: 1.2, each: (t, I) => I.rumble(c, 1 / 60) }); return pad.sent.slice(6) }
    const calm = run(0), hard = run(1); expect(Math.max(...calm.map((e) => Math.max(e.leftTrigger, e.weakMagnitude)))).toBeLessThan(0.05); const l = hard.map((e) => e.leftTrigger); expect(Math.max(...l)).toBeGreaterThan(0.4); expect(Math.min(...l.slice(0, 8))).toBeLessThan(0.3)
  })
})
it('switches stability control on once for settings saved before it was the default, then keeps the choice', () => {
  store['awesome-racing'] = JSON.stringify({ volume: 0.3, assist: { abs: true, tc: false, esc: false, auto: true } }); const o = loadOptions(); expect([o.assist.esc, o.assist.tc, o.volume, o.assist.help]).toEqual([true, false, 0.3, 'light']); o.assist.esc = false; saveOptions(o); expect(loadOptions().assist.esc).toBe(false)
})
