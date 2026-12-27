// Matches and bases as text that can be copied, sent and kept.
import { FACTIONS, PLAYABLE } from '../content/factions.js'
import { UNITS } from '../content/units.js'
import { ALL_MAPS } from '../maps/index.js'
import { MODE } from '../modes/index.js'

export const toText = (b) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '') }
export const toBytes = (t) => Uint8Array.from(atob(t.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))
export async function squeeze(text) { return toText(new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer())) }
export async function expand(code, most = 48e6) {
  const r = new Blob([toBytes(code)]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), out = []; let n = 0
  for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > most) { r.cancel(); throw new Error('That is far too big to be real') } out.push(value) }
  return new Blob(out).text()
}
// Anything pasted in is checked before the rules ever see it.
export function okRecord(r) {
  const o = r?.opts, int = Number.isInteger
  return !!(r && int(r.v) && int(r.end) && r.end > 0 && r.end < 20 * 3600 * 3 && int(r.hash) && Array.isArray(r.log) && r.log.length < 4e5 && r.log.every((e) => Array.isArray(e) && int(e[0]) && Array.isArray(e[1]) && e[1].length < 200 && e[1].every((c) => c && typeof c === 'object' && int(c.p) && typeof c.k === 'string'))
    && o && ALL_MAPS.includes(o.map) && int(o.seed) && MODE[o.mode?.k] && Array.isArray(o.teams) && o.teams.length > 0 && o.teams.length <= 5 && o.teams.every((t) => FACTIONS[t.f] && (t.hero === undefined || t.hero === null || UNITS[t.hero]?.hero) && (t.f === 'rime' || PLAYABLE.includes(t.f)) && String(t.name ?? '').length < 40))
}
export const packReplay = async (rec) => 'CFR1.' + (await squeeze(JSON.stringify(rec)))
export async function openReplay(text) {
  const t = String(text).trim(); if (!t.startsWith('CFR1.')) throw new Error('This is not a replay code')
  let r; try { r = JSON.parse(await expand(t.slice(5))) } catch { throw new Error('This code is damaged or incomplete') }
  if (!okRecord(r)) throw new Error('This code does not hold a proper replay'); return r
}
