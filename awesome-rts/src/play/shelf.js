// The replays kept in this browser: the last few matches by themselves, plus whatever the player pinned.
import { FACTIONS } from '../content/factions.js'
import { openReplay, packReplay } from './codes.js'
import { drop, load, save } from './settings.js'

const AUTO = 6
export const listReplays = () => load('replays', [])
export async function keepReplay(rec, about = {}) {
  if (!rec || rec.end < 20 * 20) return null
  const id = `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`, code = await packReplay(rec), e = { id, at: Date.now(), map: rec.opts.map, mode: rec.opts.mode.k, secs: Math.round(rec.end / 20), teams: rec.opts.teams.map((t) => ({ f: t.f, name: t.name ?? FACTIONS[t.f].name, ally: t.ally })), pin: false, size: code.length, ...about }
  let l = [e, ...listReplays()]; const trim = () => { const auto = l.filter((x) => !x.pin); for (const x of auto.slice(AUTO)) drop('replay:' + x.id); l = l.filter((x) => x.pin || auto.indexOf(x) < AUTO) }; trim()
  while (!save('replay:' + id, code)) { const old = l.filter((x) => !x.pin && x.id !== id).at(-1); if (!old) return null; drop('replay:' + old.id); l = l.filter((x) => x !== old) } // storage is full: the oldest goes first
  save('replays', l); return id
}
export const replayCode = (id) => load('replay:' + id, null)
export const loadReplay = async (id) => openReplay(replayCode(id) ?? '')
export const pinReplay = (id, pin) => save('replays', listReplays().map((e) => (e.id === id ? { ...e, pin } : e)))
export function dropReplay(id) { drop('replay:' + id); save('replays', listReplays().filter((e) => e.id !== id)) }
