// The one description of what may cross the wire. The server checks every message against it before anybody else sees it.
import { FACTIONS, PLAYABLE } from '../content/factions.js'
import { mapById } from '../maps/index.js'

export const LIMITS = { sockets: 400, rooms: 120, payload: 24000, perSecond: 60, burst: 240, idle: 25000, tries: 15, chunk: 16000, chunks: 160, cmds: 40, log: 6e6 }
export const TURN = 100, TICKS = 2, CHECK = 50 // a turn is a tenth of a second and two steps of the rules; every 50 turns everybody compares
export const CODE = 'BCDFGHJKLMNPQRSTVWXZ', CODELEN = 5 // no vowels, so no accidental words
const int = (v, a, b) => (Number.isInteger(v) && v >= a && v <= b ? v : undefined), word = (s, n) => (typeof s === 'string' && s.length <= n && /^[\w-]*$/.test(s) ? s : undefined)
export const cleanName = (s) => (typeof s === 'string' ? s : '').normalize('NFKC').replace(/[^\p{L}\p{N} ._'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'Stranger'
export const cleanCode = (s) => { const c = (typeof s === 'string' ? s : '').toUpperCase().replace(/[^A-Z]/g, ''); return c.length === CODELEN && [...c].every((x) => CODE.includes(x)) ? c : undefined }

// ---- orders. Who gives them is decided by the server, never by the sender.
export const ORDERS = ['move', 'amove', 'patrol', 'atk', 'ground', 'stop', 'hold', 'unhold', 'gather', 'haul', 'trade', 'graze', 'salv', 'repair', 'span', 'perch', 'enter', 'cast', 'place', 'wall', 'module', 'train', 'cancel', 'repeat', 'strain', 'rally', 'sell', 'pack', 'deploy', 'auto', 'want', 'ratio', 'learn', 'pivot', 'ping', 'wish', 'resign']
const NUM = ['id', 'x', 'z', 'q', 'face', 'wide', 'town', 'to', 'slot', 'cx', 'cz', 'rot', 'x0', 'z0', 'x1', 'z1', 'n', 'i', 'node', 'v'], WORD = ['shape', 't', 'mod', 'key'], FLAG = ['pace', 'on']
export function cleanOrder(c) {
  if (!c || typeof c !== 'object' || !ORDERS.includes(c.k)) return null; const o = { k: c.k }
  if (c.ids !== undefined) { if (!Array.isArray(c.ids) || c.ids.length > 220 || !c.ids.every((i) => Number.isInteger(i) && i > 0)) return null; o.ids = [...c.ids] }
  for (const k of NUM) if (c[k] !== undefined) { if (typeof c[k] !== 'number' || !Number.isFinite(c[k])) return null; o[k] = c[k] }
  for (const k of WORD) if (c[k] !== undefined) { if (word(c[k], 16) === undefined) return null; o[k] = c[k] }
  for (const k of FLAG) if (c[k] !== undefined) o[k] = c[k] ? 1 : 0
  return o
}

// ---- what a room is set to
export const MAPS = ['fords', 'kettle', 'bridge', 'hearths']
export const seatsOf = (set) => (set.mode === 'survival' ? 4 : mapById(set.map).players)
export function cleanSetup(m) {
  const mode = m.mode === 'survival' ? 'survival' : 'skirmish', map = MAPS.includes(m.map) ? m.map : 'fords', hard = int(m.hard, 1, 3) ?? 1, bots = Array.isArray(m.bots) ? [0, 1, 2, 3].map((i) => ({ lv: int(m.bots[i]?.lv, 0, 4) ?? 0, f: PLAYABLE.includes(m.bots[i]?.f) ? m.bots[i].f : 'foundry' })) : [0, 1, 2, 3].map(() => ({ lv: 1, f: 'foundry' }))
  const L = m.load, load = mode === 'survival' && L && Array.isArray(L.teams) && L.teams.length <= 4 && L.teams.length > 0 && L.teams.every((t) => PLAYABLE.includes(t?.f)) ? { me: int(L.me, 0, L.teams.length - 1) ?? 0, day: int(L.day, 1, 9999) ?? 1, teams: L.teams.map((t) => ({ f: t.f, name: cleanName(t.name) })) } : null
  return { mode, map, hard: load ? int(L.hard, 1, 3) ?? hard : hard, bots, load }
}
// What new World() gets, worked out from the seats. The server and nobody else decides this.
export function optsFor(set, seats, seed) {
  const n = seatsOf(set), teams = []
  for (let i = 0; i < n; i++) { const p = seats[i]?.p, b = set.bots[i], lv = p ? 0 : set.mode === 'survival' ? b.lv : Math.max(1, b.lv); if (!p && !lv) continue; const f = p ? seats[i].f : b.f; if (p) seats[i].team = teams.length; teams.push({ f, ally: set.mode === 'survival' ? 0 : i % 2, hero: p ? seats[i].hero : FACTIONS[f].heroes[seed % 2], name: p ? p.name : `Computer ${i + 1}`, ...(lv ? { ai: lv } : {}) }) }
  if (set.mode === 'survival') teams.push({ f: 'rime', ally: 1, empty: 1, hero: null, name: 'The Rime' })
  return { map: set.mode === 'survival' ? 'valley' : set.map, seed, teams, mode: set.mode === 'survival' ? { k: 'survival', hard: set.hard } : { k: 'skirmish' } }
}
// returns a fresh object holding only known fields, or null
export function clean(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return null
  switch (m.t) {
    case 'hello': { const v = word(m.v, 24); return v ? { t: 'hello', name: cleanName(m.name), v } : null }
    case 'join': return { t: 'join', code: cleanCode(m.code) ?? '' }
    case 'host': case 'leave': case 'up': return { t: m.t }
    case 'done': case 'at': { const n = int(m.n, 0, 1e7); return n === undefined ? null : { t: m.t, n } }
    case 'resume': { const key = word(m.key, 40), at = m.at === null || m.at === undefined ? -1 : int(m.at, 0, 1e7); return key && at !== undefined ? { t: 'resume', key, at } : null }
    case 'ping': return typeof m.a === 'number' && m.a >= 0 && m.a < 1e13 ? { t: 'ping', a: m.a } : null
    case 'me': { const f = PLAYABLE.includes(m.f) ? m.f : undefined; return f && FACTIONS[f].heroes.includes(m.hero) ? { t: 'me', f, hero: m.hero, ready: m.ready ? 1 : 0 } : null }
    case 'move': { const to = int(m.to, 0, 3); return to === undefined ? null : { t: 'move', to } }
    case 'setup': return { t: 'setup', set: cleanSetup(m.set ?? {}) }
    case 'start': return { t: 'start', of: int(m.of, 1, LIMITS.chunks) ?? 0 }
    case 'c': { if (!Array.isArray(m.c) || !m.c.length || m.c.length > LIMITS.cmds) return null; const c = m.c.map(cleanOrder); return c.includes(null) ? null : { t: 'c', c } }
    case 'h': { const n = int(m.n, 0, 1e7), v = int(m.v, 0, 0xffffffff); return n === undefined || v === undefined ? null : { t: 'h', n, v } }
    case 'snap': { const n = int(m.n, 0, 1e7), i = int(m.i, 0, LIMITS.chunks - 1), of = int(m.of, 1, LIMITS.chunks); return n === undefined || i === undefined || of === undefined || i >= of || word(m.d, LIMITS.chunk) === undefined ? null : { t: 'snap', n, i, of, d: m.d } }
    default: return null
  }
}
