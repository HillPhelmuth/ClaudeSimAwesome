// The one description of what may cross the wire. The server checks every message against it, and so does every client.
import { N } from '../sim/state.js'

export const LIMITS = { players: 12, json: 1024, binary: 40000, perSecond: 70, burst: 160, idle: 20000 }
export const STATE = 1, BOTS = 2, TRACKS = 3, STATE_BYTES = 9 + N * 4, BOT_BYTES = 1 + N * 4, STROKE = 24, BOT_ID = 200, MAX_BOTS = 10, HZ = 15
export const SKIES = ['auto', 'clear', 'inversion', 'flurries', 'storm', 'whiteout', 'spring'], DAYS = ['auto', 'dawn', 'noon', 'golden', 'dusk', 'night'], LIFTS = ['lantern', 'corvane'], EVENTS = ['land', 'crash', 'thud', 'rail', 'takeoff', 'hit', 'trick', 'grab']
const num = (v, a, b) => (typeof v === 'number' && v >= a && v <= b ? v : undefined), int = (v, a, b) => (Number.isInteger(v) && v >= a && v <= b ? v : undefined), has = (...v) => v.every((x) => x !== undefined), XZ = 4096, bot = (m) => (int(m.bot, BOT_ID, BOT_ID + MAX_BOTS - 1) ? { bot: m.bot } : {}) // the host speaks for the locals too
// letters, digits, spaces and simple marks only; never markup or invisible characters
export const cleanName = (s) => (typeof s === 'string' ? s : '').normalize('NFKC').replace(/[^\p{L}\p{N} ._'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'Rider'
// 32 floats that could really be a rider
export function validState(d, k = 0) { for (let i = 0; i < N; i++) if (!Number.isFinite(d[k + i]) || Math.abs(d[k + i]) > 7000) return false; const q = Math.hypot(d[k + 3], d[k + 4], d[k + 5], d[k + 6]); return Math.abs(d[k]) <= XZ && Math.abs(d[k + 2]) <= XZ && d[k + 1] > -100 && Math.hypot(d[k + 7], d[k + 8], d[k + 9]) < 120 && q > 0.9 && q < 1.1 && Number.isInteger(d[k + 15]) && d[k + 15] >= 0 && d[k + 15] <= 5 }
// returns a fresh object holding only known fields, or null
export function clean(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return null; const x = num(m.x, -XZ, XZ), z = num(m.z, -XZ, XZ); switch (m.t) {
    case 'hello': { const o = int(m.outfit, 0, 31), b = int(m.board, 0, 31); return has(o, b) ? { t: 'hello', name: cleanName(m.name), outfit: o, board: b, goofy: m.goofy === true } : null }
    case 'ping': { const a = num(m.a, 0, 1e13); return has(a) ? { t: 'ping', a } : null }
    case 'clock': { const c = num(m.c, 0, 1e8); return has(c) ? { t: 'clock', c } : null }
    case 'world': return SKIES.includes(m.sky) && DAYS.includes(m.day) ? { t: 'world', sky: m.sky, day: m.day } : null
    case 'marker': { const yaw = num(m.yaw, -7, 7); return has(x, z, yaw) ? { t: 'marker', x, z, yaw } : null }
    case 'wave': return { t: 'wave' }
    case 'seat': { const c = int(m.chair, 0, 400), s = int(m.slot, 0, 1); return LIFTS.includes(m.lift) && has(c, s) ? { t: 'seat', lift: m.lift, chair: c, slot: s, on: m.on === true, ...bot(m) } : null }
    case 'slide': { const seed = int(m.seed, 0, 4294967295), p = num(m.power, 0.2, 2); return has(x, z, seed, p) ? { t: 'slide', x, z, seed, power: p } : null }
    case 'event': { const y = num(m.y, -100, 7000), k = num(m.k ?? 0, 0, 100); if (!EVENTS.includes(m.e) || !has(x, y, z, k)) return null; return { t: 'event', e: m.e, x, y, z, k, clean: num(m.clean, 0, 1) ?? 1, soft: num(m.soft, 0, 3) ?? 0, kind: ['round', 'flat', 'box', 'tree', 'rock', 'wall', 'pole'].includes(m.kind) ? m.kind : '', name: typeof m.name === 'string' ? m.name.replace(/[^\w +-]/g, '').slice(0, 40) : '', ...bot(m) } }
    default: return null
  }
}
export const packState = (t, s) => { const b = new ArrayBuffer(STATE_BYTES), v = new DataView(b); v.setUint8(0, STATE); v.setFloat64(1, t, true); for (let i = 0; i < N; i++) v.setFloat32(9 + i * 4, s[i], true); return b }
export const packBots = (t, L) => { const b = new ArrayBuffer(10 + L.length * BOT_BYTES), v = new DataView(b); v.setUint8(0, BOTS); v.setFloat64(1, t, true); v.setUint8(9, L.length); L.forEach(([id, s], j) => { const o = 10 + j * BOT_BYTES; v.setUint8(o, id); for (let i = 0; i < N; i++) v.setFloat32(o + 1 + i * 4, s[i], true) }); return b }
const floats = (v, o) => { const f = new Float32Array(N); for (let i = 0; i < N; i++) f[i] = v.getFloat32(o + i * 4, true); return f }
// decode and check in one go; null means drop it
export function readBinary(b, off = 0) {
  const v = b instanceof ArrayBuffer ? new DataView(b, off) : new DataView(b.buffer, b.byteOffset + off, b.byteLength - off), n = v.byteLength; if (n < 2) return null; const type = v.getUint8(0)
  if (type === STATE) { if (n !== STATE_BYTES) return null; const t = v.getFloat64(1, true), s = floats(v, 9); return Number.isFinite(t) && validState(s) ? { type, t, s } : null }
  if (type === BOTS) { if (n < 10) return null; const t = v.getFloat64(1, true), c = v.getUint8(9); if (!Number.isFinite(t) || c > MAX_BOTS || n !== 10 + c * BOT_BYTES) return null; const list = []; for (let j = 0; j < c; j++) { const o = 10 + j * BOT_BYTES, id = v.getUint8(o), s = floats(v, o + 1); if (id < BOT_ID || !validState(s)) return null; list.push([id, s]) } return { type, t, list } }
  if (type === TRACKS) { const m = n - 2; if (m % STROKE || m > LIMITS.binary) return null; const to = v.getUint8(1), list = []; for (let o = 2; o < n; o += STROKE) { const q = [0, 4, 8, 12].map((i) => v.getFloat32(o + i, true)); if (q.some((p) => !Number.isFinite(p) || Math.abs(p) > XZ) || Math.hypot(q[2] - q[0], q[3] - q[1]) > 30) return null; list.push([...q, v.getUint8(o + 16) / 25, v.getUint8(o + 17) / 150, v.getInt8(o + 18) / 127, v.getUint8(o + 19) / 127, v.getUint8(o + 20), v.getInt8(o + 21) / 127, v.getInt8(o + 22) / 127]) } return { type, to, list } }
  return null
}
export function packTracks(to, d, idx, S) { const b = new ArrayBuffer(2 + idx.length * STROKE), v = new DataView(b), u = (x, k) => Math.max(0, Math.min(255, Math.round(x * k))), i8 = (x) => Math.max(-127, Math.min(127, Math.round(x * 127))); v.setUint8(0, TRACKS); v.setUint8(1, to); idx.forEach((i, j) => { const o = 2 + j * STROKE, a = i * S; for (let q = 0; q < 4; q++) v.setFloat32(o + q * 4, d[a + q], true); v.setUint8(o + 16, u(d[a + 4], 25)); v.setUint8(o + 17, u(d[a + 5], 150)); v.setInt8(o + 18, i8(d[a + 6])); v.setUint8(o + 19, u(d[a + 7], 127)); v.setUint8(o + 20, u(d[a + 9], 1)); v.setInt8(o + 21, i8(d[a + 10])); v.setInt8(o + 22, i8(d[a + 11])) }); return b }
