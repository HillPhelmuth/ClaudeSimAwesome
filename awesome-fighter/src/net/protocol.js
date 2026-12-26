// The one description of what may cross the wire. The server checks every message against it, and so does every client.
export const LIMITS = { sockets: 400, json: 6000, binary: 128, perSecond: 170, burst: 400, idle: 25000, tries: 12, hold: 20000 }
export const CODE = 'BCDFGHJKLMNPQRSTVWXZ', CODELEN = 5 // no vowels, so no accidental words
export const INPUTS = 1, MAXSEND = 40, HEAD = 28
const int = (v, a, b) => (Number.isInteger(v) && v >= a && v <= b ? v : undefined), has = (...v) => v.every((x) => x !== undefined), word = (s, n) => (typeof s === 'string' && s.length <= n && /^[\w-]+$/.test(s) ? s : undefined)
// letters, digits, spaces and simple marks only; never markup or invisible characters
export const cleanName = (s) => (typeof s === 'string' ? s : '').normalize('NFKC').replace(/[^\p{L}\p{N} ._'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14) || 'Challenger'
export const cleanCode = (s) => { const c = (typeof s === 'string' ? s : '').toUpperCase().replace(/[^A-Z]/g, ''); return c.length === CODELEN && [...c].every((x) => CODE.includes(x)) ? c : undefined }
// connection details for WebRTC, passed between the two players untouched but bounded
const signal = (d) => { if (!d || typeof d !== 'object') return undefined; if (d.sdp) return (d.type === 'offer' || d.type === 'answer') && typeof d.sdp === 'string' && d.sdp.length < 5000 ? { type: d.type, sdp: d.sdp } : undefined; if (typeof d.candidate === 'string' && d.candidate.length < 600) return { candidate: d.candidate, sdpMid: typeof d.sdpMid === 'string' ? d.sdpMid.slice(0, 16) : null, sdpMLineIndex: int(d.sdpMLineIndex, 0, 8) ?? 0 }; return undefined }
// what the two players say to each other between fights
function talk(m) {
  switch (m?.k) {
    case 'pick': { const id = word(m.id, 12), pal = int(m.pal, 0, 3); return has(id, pal) ? { k: 'pick', id, pal } : undefined }
    case 'start': { const ids = Array.isArray(m.ids) && m.ids.length === 2 ? m.ids.map((x) => word(x, 12)) : [undefined], pals = Array.isArray(m.pals) && m.pals.length === 2 ? m.pals.map((x) => int(x, 0, 3)) : [undefined], seed = int(m.seed, 1, 2147483647), n = int(m.n, 0, 255), stage = word(m.stage, 16), rounds = int(m.rounds, 1, 3), time = int(m.time, 0, 99); return has(...ids, ...pals, seed, n, stage, rounds, time) ? { k: 'start', ids, pals, seed, n, stage, rounds, time, card: m.card === true } : undefined }
    case 'go': { const n = int(m.n, 0, 255); return has(n) ? { k: 'go', n } : undefined }
    case 'again': case 'reselect': case 'relay': return { k: m.k }
    default: return undefined
  }
}
// returns a fresh object holding only known fields, or null
export function clean(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return null; switch (m.t) {
    case 'hello': { const v = word(m.v, 24); return has(v) ? { t: 'hello', name: cleanName(m.name), v, relay: m.relay === true } : null }
    case 'host': { const r = int(m.rounds, 1, 3), s = int(m.time, 0, 99); return has(r, s) ? { t: 'host', rounds: r, time: s } : null }
    case 'join': { const code = cleanCode(m.code); return { t: 'join', code: code ?? '' } }
    case 'quick': return { t: 'quick' }
    case 'leave': return { t: 'leave' }
    case 'resume': { const k = word(m.key, 40); return has(k) ? { t: 'resume', key: k } : null }
    case 'ping': { const a = typeof m.a === 'number' && m.a >= 0 && m.a < 1e13 ? m.a : undefined; return has(a) ? { t: 'ping', a } : null }
    case 'sig': { const d = signal(m.d); return d ? { t: 'sig', d } : null }
    case 'say': { const d = talk(m.d); return d ? { t: 'say', d } : null }
    default: return null
  }
}
// one packet carries every input the other side has not confirmed yet, so losing a few costs nothing
export function packInputs(p) {
  const n = Math.min(p.inputs.length, MAXSEND), b = new ArrayBuffer(HEAD + n * 2), v = new DataView(b); v.setUint8(0, INPUTS); v.setUint8(1, p.id); v.setUint8(2, n); v.setInt8(3, Math.max(-127, Math.min(127, Math.round(p.adv * 4)))); v.setUint32(4, p.f, true); v.setUint32(8, p.ack, true); v.setUint32(12, p.first, true); v.setUint32(16, p.hf, true); v.setUint32(20, p.hash >>> 0, true); v.setUint16(24, p.ts & 0xffff, true); v.setUint16(26, p.echo & 0xffff, true); for (let i = 0; i < n; i++) v.setUint16(HEAD + i * 2, p.inputs[i], true); return b
}
export function readInputs(d) {
  const v = d instanceof ArrayBuffer ? new DataView(d) : new DataView(d.buffer, d.byteOffset, d.byteLength); if (v.byteLength < HEAD || v.getUint8(0) !== INPUTS) return null; const n = v.getUint8(2); if (n > MAXSEND || v.byteLength !== HEAD + n * 2) return null; const inputs = []; for (let i = 0; i < n; i++) { const x = v.getUint16(HEAD + i * 2, true); if (x > 2047) return null; inputs.push(x) }
  const p = { id: v.getUint8(1), adv: v.getInt8(3) / 4, f: v.getUint32(4, true), ack: v.getUint32(8, true), first: v.getUint32(12, true), hf: v.getUint32(16, true), hash: v.getUint32(20, true), ts: v.getUint16(24, true), echo: v.getUint16(26, true), inputs }; return p.f < 1e7 && p.ack < 1e7 && p.first < 1e7 ? p : null
}
