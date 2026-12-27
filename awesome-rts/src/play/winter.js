// Settlements of the Long Winter, written down at every dawn. Everything stays in this browser.
import { VERSION } from '../sim/world.js'
import { pack, unpack } from '../net/pack.js'
import { expand, squeeze } from './codes.js'
import { drop, load, save } from './settings.js'

const MOST = 4
export const listWinters = () => load('winters', []).filter((e) => e.v === VERSION)
export async function keepWinter(w, id, me = 0) {
  const s = w.s, M = s.mode, code = await squeeze(pack(w.save())), e = { id, v: VERSION, at: Date.now(), day: M.day, hard: M.hard, me, teams: s.teams.filter((T) => T.f !== 'rime').map((T) => ({ f: T.f, name: T.name, bot: T.bot, out: T.out ? 1 : 0 })), size: code.length }
  let l = [e, ...load('winters', []).filter((x) => x.id !== id)]; for (const x of l.slice(MOST)) drop('winter:' + x.id); l = l.slice(0, MOST)
  while (!save('winter:' + id, code)) { const old = l.at(-1); if (old === e) return false; drop('winter:' + old.id); l.pop() }
  save('winters', l); return true
}
export const winterCode = (id) => load('winter:' + id, '')
export async function openWinter(id) { try { return unpack(await expand(winterCode(id))) } catch { throw new Error('This settlement could not be read') } }
export function dropWinter(id) { drop('winter:' + id); save('winters', load('winters', []).filter((e) => e.id !== id)) }
