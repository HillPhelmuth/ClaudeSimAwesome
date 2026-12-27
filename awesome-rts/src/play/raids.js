// Everything around a raid that is not the raid itself: the bases on file, stars won, and checking somebody's attack.
import { BASES } from '../content/bases.js'
import { daily } from '../modes/architect.js'
import { decodeBase, okForce } from '../modes/basecode.js'
import { openReplay } from './codes.js'
import { verify } from './match.js'
import { load, save } from './settings.js'

// One raid always starts from exactly these settings, so an attack can be checked by building them again.
export const raidOpts = ({ base, f, hero, force, seed, name }) => { const b = decodeBase(base); return { map: b.plot, seed, mode: { k: 'raid', base, force: { ...force } }, teams: [{ f, hero, start: 1, ally: 0, empty: 1, name }, { f: b.f, hero: null, start: 0, ally: 1, empty: 1, name: b.name }] } }
export const builtIn = () => BASES.map((e, i) => ({ code: e.code, n: i + 1, ...decodeBase(e.code) }))
export const today = () => { const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5) }
let day = null; export const todays = () => (day?.n === today() ? day : (day = { n: today(), ...daily(today()) }))
const key = (code) => code.slice(-14)
export const starsOf = (code) => load('raidstars', {})[key(code)] ?? 0
export function keepStars(code, n) { const l = load('raidstars', {}); if (n > (l[key(code)] ?? 0)) save('raidstars', { ...l, [key(code)]: n }) }
// ---- your own bases
export const myBases = () => load('bases', []).filter((e) => { try { decodeBase(e.code); return true } catch { return false } })
export function keepBase(id, code) { const l = load('bases', []), e = { id: id ?? Date.now().toString(36), code, at: Date.now() }; save('bases', [e, ...l.filter((x) => x.id !== e.id)].slice(0, 20)); return e.id }
export const dropBase = (id) => save('bases', load('bases', []).filter((e) => e.id !== id))
// Plays the attack through again and reports what really happened.
export async function checkAttack(text) {
  const rec = await openReplay(text), o = rec.opts; if (o.mode.k !== 'raid') throw new Error('This replay is not a raid')
  const A = o.teams[0], honest = raidOpts({ base: o.mode.base, f: A.f, hero: A.hero, force: o.mode.force, seed: o.seed, name: A.name }), flat = (v) => JSON.stringify(v, (_, e) => (e && typeof e === 'object' && !Array.isArray(e) ? Object.fromEntries(Object.entries(e).sort(([a], [b]) => (a < b ? -1 : 1))) : e))
  if (flat(honest) !== flat(o) || !okForce(A.f, o.mode.force) || rec.log.some(([, c]) => c.some((e) => e.p !== 0))) throw new Error('Somebody changed this attack: it does not follow the rules')
  const r = verify(rec, 20 * 300); if (!r) throw new Error('This attack was made with a different version of the rules'); if (!r.ok || !r.w.s.over) throw new Error('This attack does not end the way it claims')
  const M = r.w.s.mode; return { rec, stars: M.stars, pct: M.pct, base: decodeBase(o.mode.base), mine: myBases().some((e) => e.code === o.mode.base), f: A.f, force: o.mode.force, by: A.name, left: M.left }
}
