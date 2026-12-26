// Replays are just the buttons both sides pressed plus how the match was set up, so a whole set fits in a few kilobytes.
import { Tape } from './session.js'
import { byId } from '../data/roster.js'
import { build } from '../data/version.js'
import { cleanName } from '../net/protocol.js'
import { load, save } from '../ui/store.js'

// runs of the same input: value, length
export function squash(a, n) { const o = []; for (let i = 0; i < n; ) { let k = 1; while (i + k < n && a[i + k] === a[i] && k < 65535) k++; o.push(a[i], k); i += k } const b = new Uint8Array(new Uint16Array(o).buffer); let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s) }
export function expand(str, max = 200000) { const s = atob(str), b = new Uint8Array(s.length & ~3); for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i); const r = new Uint16Array(b.buffer); let n = 0; for (let i = 1; i < r.length; i += 2) n += r[i]; if (n > max) throw new Error('too long'); const o = new Uint16Array(n); let k = 0; for (let i = 0; i < r.length; i += 2) { if (r[i] > 2047) throw new Error('bad input'); o.fill(r[i], k, k + r[i + 1]); k += r[i + 1] } return o }
export function pack(S, extra = {}) { const c = S.cfg, t = S.tape; return { v: build(), at: Date.now(), cfg: { ids: c.ids, pals: c.pals, stage: c.stage, rounds: c.rounds, time: c.time, rules: c.rules, hp: c.hp, meter: c.meter, seed: c.seed, names: c.names ?? null, ghost: !!c.ghost }, n: t.n, a: squash(t.a, t.n), b: squash(t.b, t.n), w: S.w.s ? S.winner ?? null : null, ...extra } }
const int = (v, a, b) => { if (!Number.isInteger(v) || v < a || v > b) throw new Error('bad number'); return v }, two = (l, f) => { if (!Array.isArray(l) || l.length !== 2) throw new Error('bad pair'); return l.map(f) }
// files come from anywhere, so nothing is trusted: a fresh object holding only checked fields
export function check(o) {
  const c = o?.cfg; if (!c || typeof o.a !== 'string' || typeof o.b !== 'string' || o.a.length > 4e5 || o.b.length > 4e5) throw new Error('not a replay'); const cfg = { ids: two(c.ids, (i) => { if (!Object.hasOwn(byId, i)) throw new Error('unknown fighter'); return i }), pals: two(c.pals, (p) => int(p, 0, 3)), stage: typeof c.stage === 'string' && /^[a-z]{2,16}$/.test(c.stage) ? c.stage : 'harbour', rounds: int(c.rounds, 1, 9), time: int(c.time, 0, 99), rules: int(c.rules, 0, 511), hp: two(c.hp, (h) => int(h, 1, 200)), meter: two(c.meter, (m) => int(m, 0, 300)), seed: int(c.seed, 1, 4294967295), names: c.names ? two(c.names, (n) => cleanName(n)) : null, ghost: c.ghost === true }
  return { v: String(o.v).slice(0, 24), at: Number.isFinite(o.at) ? o.at : 0, cfg, n: int(o.n, 1, 200000), a: o.a, b: o.b, w: o.w === 0 || o.w === 1 ? o.w : null, keep: o.keep === true, id: typeof o.id === 'string' ? o.id.slice(0, 20) : '' }
}
export function unpack(o) { const p = check(o); if (p.v !== build()) throw new Error('version'); const t = new Tape({ ...p.cfg, names: p.cfg.names ?? undefined }), a = expand(p.a), b = expand(p.b); if (a.length !== p.n || b.length !== p.n) throw new Error('damaged'); t.a = a; t.b = b; t.n = p.n; return t }
// the last couple of dozen matches are kept in this browser; anything marked "keep" stays until deleted
const MAX = 24
export const shelf = () => { const l = load('replays', []); return Array.isArray(l) ? l : [] }
export function store(o) { let l = [{ ...o, id: `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}` }, ...shelf()]; const loose = l.filter((r) => !r.keep); if (loose.length > MAX) { const drop = new Set(loose.slice(MAX)); l = l.filter((r) => !drop.has(r)) } while (!save('replays', l)) { const k = l.findLastIndex((r, i) => i > 0 && !r.keep); if (k < 0) return false; l.splice(k, 1) } return true }
export const edit = (id, f) => { const l = shelf().map((r) => (r.id === id ? f(r) : r)).filter(Boolean); save('replays', l); return l }
