import { expect, test } from 'vitest'
import { clean } from '../src/render/grain.js'

const W = 64, H = 48
const make = (f) => { const d = new Float32Array(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = f(x, y), i = (y * W + x) * 4; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 1 } return d }
const at = (d, x, y) => d[(y * W + x) * 4]
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const spread = (d, x0, x1) => { const v = []; for (let y = 8; y < H - 8; y++) for (let x = x0; x < x1; x++) v.push(at(d, x, y)); const m = v.reduce((a, b) => a + b) / v.length; return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length) / m }

// rare bright hits averaged over 120 samples, which is what the tracer hands over
test('smooths heavy grain', () => { const f = () => { let v = 0.02; for (let i = 0; i < 120; i++) if (rnd() < 0.015) v += 2 / 120; return v }, before = make(f), was = spread(before, 8, 56); expect(spread(clean(before, W, H), 8, 56)).toBeLessThan(was * 0.35) })
test('leaves a clean edge sharp', () => { const d = clean(make((x) => (x < 32 ? 0.05 : 0.6)), W, H); expect(at(d, 31, 24)).toBeLessThan(0.07); expect(at(d, 32, 24)).toBeGreaterThan(0.55) })
test('repairs a pixel that is not a number', () => { const d = make(() => 0.2); d[(20 * W + 20) * 4] = NaN; d[(30 * W + 11) * 4 + 1] = Infinity; clean(d, W, H); expect([...d].every((v) => Number.isFinite(v))).toBe(true); expect(at(d, 20, 20)).toBeCloseTo(0.2, 2) })
