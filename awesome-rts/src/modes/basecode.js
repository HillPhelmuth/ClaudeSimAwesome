// A raid base as a short code. Three bytes for a building, trap or squad, two more for a whole run of wall, and a check
// at the end, so a typical base fits in a chat message. Anything that does not add up is refused.
import { BUILDINGS, MODULES } from '../content/buildings.js'
import { UNITS } from '../content/units.js'

export const PLOTS = ['plotHill', 'plotBend', 'plotMarsh'], SIDES3 = ['foundry', 'drift', 'bloom'], LINE = 54 // no building south of this row
// The place in these lists is what the code stores: only ever add at the end.
export const PARTS = {
  foundry: ['furnace', 'relay', 'bunkhouse', 'barracks', 'depot', 'motorworks', 'arsenal', 'brazier', 'guntower', 'howitzer', 'steelwall', 'mine', 'oilline', 'rifles', 'shield', 'flamer', 'halftrack', 'mortar', 'crawler'],
  drift: ['hearth', 'yurt', 'fold', 'lodge', 'tradesled', 'pole', 'pen', 'watchsled', 'bonfire', 'snowwall', 'snare', 'pit', 'skier', 'axe', 'lancer', 'bowsled', 'shaman', 'mammoth'],
  bloom: ['heart', 'node', 'pod', 'pit2', 'digester', 'spire', 'ember', 'gland', 'mouth', 'thornwall', 'sporemine', 'grasproot', 'nibblers', 'spitter', 'thornback', 'burrower', 'leech', 'sporecaster', 'elder'],
}
const MODS = ['', 'gate', 'step', 'spikes', 'pipe', 'glaze']
export const BUDGET = 3200, FORCE = 2600, RUNS = 30, MOST = 240
export const raw = (d) => d.cost[0] + d.cost[1]
// What a thing costs in points. Buildings that only fill space are cheap, so a base looks like a base.
export function points(id) {
  if (MODULES[id]) return Math.round(raw(MODULES[id])); if (UNITS[id]) return Math.round(raw(UNITS[id])); const d = BUILDINGS[id]
  return d.hq ? 0 : Math.round(raw(d) * (d.atk || d.wall || d.trap || d.heat || d.near ? 1 : 0.4))
}
export const total = (items) => items.reduce((n, e) => n + points(e.t) + (e.mod ? points(e.mod) : 0), 0)

const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
function text(b) { let s = ''; for (let i = 0; i < b.length; i += 3) { const v = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0), n = Math.min(4, b.length - i + 1); for (let k = 0; k < n; k++) s += AZ[(v >> (18 - 6 * k)) & 63] } return s }
function bytes(s) { const out = []; let v = 0, n = 0; for (const c of s) { const k = AZ.indexOf(c); if (k < 0) return null; v = ((v << 6) | k) & 0xffffff; n += 6; if (n >= 8) { n -= 8; out.push((v >> n) & 255) } } return out }
function check(b) { let x = 7, y = 3; for (const v of b) { x = (x * 31 + v) % 251; y = (y + x * 7) % 253 } return [x, y] }
export const cleanName = (s) => String(s ?? '').replace(/[^\p{L}\p{N} '’.,!?&-]/gu, '').trim().slice(0, 22)

const order = (a, b) => a.k - b.k || a.m - b.m || a.rot - b.rot || a.cz - b.cz || a.cx - b.cx
export function encodeBase({ f, plot, name = '', items }) {
  const P = PARTS[f], n = [...new TextEncoder().encode(cleanName(name))].slice(0, 60), out = [16 | (SIDES3.indexOf(f) << 2) | PLOTS.indexOf(plot), n.length, ...n]
  const l = items.map((e) => ({ k: P.indexOf(e.t), m: MODS.indexOf(e.mod ?? ''), rot: e.rot ? 1 : 0, cx: e.cx, cz: e.cz })).filter((e) => e.k >= 0 && e.m >= 0).sort(order), left = new Set(l), at = new Map(l.map((e) => [e.k * 8 + e.m + ':' + e.cx + ':' + e.cz, e]))
  for (const e of l) {
    if (!left.has(e)) continue; left.delete(e); out.push((e.k << 3) | e.m, (e.cx << 1) | e.rot, e.cz)
    if (!BUILDINGS[P[e.k]]?.wall) continue
    let best = 0, dir = 0; const next = (d, i) => { const q = at.get(e.k * 8 + e.m + ':' + (e.cx + (d ? 0 : i)) + ':' + (e.cz + (d ? i : 0))); return q && left.has(q) ? q : null }
    for (const d of [0, 1]) { let i = 1; while (i < 200 && next(d, i)) i++; if (i - 1 > best) { best = i - 1; dir = d } }
    if (best > 0) { for (let i = 1; i <= best; i++) left.delete(next(dir, i)); out.push((RUNS << 3) | dir, best) }
  }
  return 'CFB1.' + text([...out, ...check(out)])
}
// { f, plot, name, items } or an error that says what is wrong
export function decodeBase(code) {
  const t = String(code ?? '').trim(); if (!t.startsWith('CFB1.')) throw new Error('This is not a base code'); if (t.length > 1600) throw new Error('This code is too long')
  const b = bytes(t.slice(5)); if (!b || b.length < 7) throw new Error('This code is damaged or incomplete'); const end = b.splice(-2), c = check(b); if (c[0] !== end[0] || c[1] !== end[1]) throw new Error('This code is damaged or incomplete')
  const bad = () => new Error('This code does not hold a proper base'), f = SIDES3[(b[0] >> 2) & 3], plot = PLOTS[b[0] & 3], P = PARTS[f]; if (b[0] >> 4 !== 1 || !f || !plot || b[1] > 60) throw bad()
  const name = cleanName(new TextDecoder().decode(Uint8Array.from(b.slice(2, 2 + b[1])))), items = []; let i = 2 + b[1], last = null
  while (i < b.length) {
    const k = b[i] >> 3, m = b[i] & 7; if (k === RUNS) { if (!last || !BUILDINGS[last.t]?.wall || m > 1 || i + 1 >= b.length) throw bad(); for (let n = 1; n <= b[i + 1]; n++) items.push({ ...last, cx: last.cx + (m ? 0 : n), cz: last.cz + (m ? n : 0) }); last = null; i += 2 }
    else { const id = P[k], mod = MODS[m]; if (!id || mod === undefined || i + 2 >= b.length || (mod && !BUILDINGS[id]?.mods?.includes(mod))) throw bad(); last = { t: id, mod, rot: b[i + 1] & 1, cx: b[i + 1] >> 1, cz: b[i + 2] }; items.push(last); i += 3 }
    if (items.length > MOST) throw new Error('This base is too large')
  }
  if (items.filter((e) => BUILDINGS[e.t]?.hq).length !== 1) throw new Error('A base needs exactly one main building'); if (total(items) > BUDGET) throw new Error('This base costs more than the rules allow')
  return { f, plot, name: name || 'Unnamed base', items }
}
// An attacking force: { rifles: 6, … } checked against the budget.
export const ARMY = { foundry: ['rifles', 'shield', 'flamer', 'halftrack', 'mortar', 'crawler', 'engineer'], drift: ['skier', 'axe', 'lancer', 'bowsled', 'shaman', 'mammoth', 'trapper'], bloom: ['nibblers', 'spitter', 'thornback', 'burrower', 'leech', 'sporecaster', 'rootwalker', 'elder'] }
export function okForce(f, force) { let n = 0; if (!force || typeof force !== 'object') return false; for (const k in force) { if (!ARMY[f]?.includes(k) || !Number.isInteger(force[k]) || force[k] < 0 || force[k] > 80) return false; n += points(k) * force[k] } return n > 0 && n <= FORCE }
