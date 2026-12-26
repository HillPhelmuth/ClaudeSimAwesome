// A fingerprint of everything that decides how a match plays out. Two players only meet, and a replay only plays, if it matches.
import { ROSTER } from './roster.js'
import raw from './boxes.gen.json' with { type: 'json' }
export const VERSION = 1
let mark = ''; export const build = () => { if (mark) return mark; let h = 0x811c9dc5; for (const c of JSON.stringify([VERSION, ROSTER.map((d) => [d.stats, d.moves, d.shots, d.auto, d.autoT]), raw])) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193); return (mark = `v${VERSION}-${(h >>> 0).toString(36)}`) }
