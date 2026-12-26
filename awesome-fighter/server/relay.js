// Introduces two players to each other: room codes, a quick-match queue, and the messages WebRTC needs to connect directly.
// When a direct link is impossible (or a player asked to hide their address) it passes the fight itself along too.
// No accounts, nothing written to disk, nothing kept after both players leave.
import { randomBytes, randomInt } from 'node:crypto'
import { WebSocketServer } from 'ws'
import { CODE, CODELEN, LIMITS, clean, readInputs } from '../src/net/protocol.js'

// addresses of STUN and TURN servers come from the environment; with none set the game contacts nobody but this server
export function iceFrom(env = process.env) { const L = (s) => (s ?? '').split(',').map((x) => x.trim()).filter(Boolean), ice = []; if (L(env.STUN_URLS).length) ice.push({ urls: L(env.STUN_URLS) }); if (L(env.TURN_URLS).length) ice.push({ urls: L(env.TURN_URLS), username: env.TURN_USER ?? '', credential: env.TURN_PASS ?? '' }); return ice }
export function attach(server, { path = '/net', max = LIMITS.sockets, hold = LIMITS.hold, ice = iceFrom(), origins = (process.env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean), log = () => {} } = {}) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: LIMITS.json + 64, perMessageDeflate: false }), P = new Set(), rooms = new Map(), seats = new Map(); let queue = [], closed = false
  const send = (p, m) => { if (p?.ws?.readyState === 1 && p.ws.bufferedAmount < 2e5) p.ws.send(m instanceof Uint8Array ? m : JSON.stringify(m)) }, other = (p) => p.room?.seats[1 - p.side]
  const code = () => { let c; do c = Array.from({ length: CODELEN }, () => CODE[randomInt(CODE.length)]).join(''); while (rooms.has(c)); return c }
  const upgrade = (req, sock, head) => {
    let u; try { u = new URL(req.url, 'http://x') } catch { return } if (u.pathname !== path) return
    // only pages served from this same address may connect, plus any listed in ALLOWED_ORIGINS
    let ok = true; if (req.headers.origin) try { ok = new URL(req.headers.origin).host === req.headers.host || origins.includes(req.headers.origin) } catch { ok = false } if (!ok || P.size >= max || closed) { sock.write(`HTTP/1.1 ${ok ? '503 Full' : '403 Forbidden'}\r\nConnection: close\r\n\r\n`); sock.destroy(); return } wss.handleUpgrade(req, sock, head, join)
  }
  const seat = (p, room, side) => { p.room = room; p.side = side; p.key = randomBytes(18).toString('base64url'); room.seats[side] = p; seats.set(p.key, p); send(p, { t: 'room', code: room.code, side, key: p.key, rounds: room.rounds, time: room.time }) }
  const pair = (room) => { const [a, b] = room.seats; room.full = true; const relay = a.info.relay || b.info.relay; send(a, { t: 'peer', name: b.info.name, relay }); send(b, { t: 'peer', name: a.info.name, relay }); log(`room ${room.code} is full`) }
  const unseat = (p, why) => { queue = queue.filter((q) => q !== p); const r = p.room; if (!r) return; const o = other(p); clearTimeout(p.away); seats.delete(p.key); p.room = null; p.key = null; r.seats[p.side] = null; if (o) { send(o, { t: 'gone', why }); clearTimeout(o.away); seats.delete(o.key); r.seats[o.side] = null; o.room = null; o.key = null } rooms.delete(r.code); log(`room ${r.code} closed`) }
  function join(ws) {
    const p = { ws, info: null, room: null, side: 0, tokens: LIMITS.burst, at: Date.now(), bad: 0, tries: 0 }; P.add(p); const drop = (why) => { log(`dropped: ${why}`); ws.close(1008, why) }, fault = () => { if (++p.bad > 12) drop('bad messages') }; let me = p
    ws.on('message', (data, bin) => {
      const p = me, now = Date.now(); p.tokens = Math.min(LIMITS.burst, p.tokens + ((now - p.at) / 1000) * LIMITS.perSecond); p.at = now; if (--p.tokens < 0) { if (p.tokens < -300) drop('too many messages'); return }
      if (bin) { if (!p.room?.full || data.length > LIMITS.binary || !readInputs(data)) return fault(); send(other(p), new Uint8Array(data)); return }
      let m; try { m = clean(JSON.parse(data.toString())) } catch { return fault() } if (!m) return fault()
      if (m.t === 'ping') return send(p, { t: 'pong', a: m.a })
      // a dropped connection has a little while to come back to its seat
      if (m.t === 'resume') { const old = seats.get(m.key); if (!old || old === p || old.ws.readyState === 1) { if (old && old !== p) { old.ws.close(4001, 'moved') } else return send(p, { t: 'lost' }) } clearTimeout(old.away); P.delete(p); old.ws = ws; old.at = now; old.tokens = LIMITS.burst; P.add(old); me = old; send(old, { t: 'resumed' }); send(other(old), { t: 'back' }); return }
      if (m.t === 'hello') { p.info = { name: m.name, v: m.v, relay: m.relay }; return send(p, { t: 'welcome', ice }) } if (!p.info) return fault()
      if (m.t === 'leave') return unseat(p, 'left')
      if (m.t === 'host') { unseat(p, 'left'); const r = { code: code(), seats: [null, null], full: false, rounds: m.rounds, time: m.time }; rooms.set(r.code, r); seat(p, r, 0); return }
      if (m.t === 'join') { if (++p.tries > LIMITS.tries) return drop('too many tries'); const r = rooms.get(m.code); if (!r || r.full || r.seats[0] === p) return send(p, { t: 'no', why: r?.full ? 'full' : 'missing' }); if (r.seats[0].info.v !== p.info.v) return send(p, { t: 'no', why: 'version' }); unseat(p, 'left'); p.tries = 0; seat(p, r, 1); pair(r); return }
      if (m.t === 'quick') { unseat(p, 'left'); const q = queue.find((o) => o.info.v === p.info.v && o.ws.readyState === 1); if (!q) { queue.push(p); return send(p, { t: 'queued' }) } queue = queue.filter((o) => o !== q); const r = { code: code(), seats: [null, null], full: false, rounds: 2, time: 99 }; rooms.set(r.code, r); seat(q, r, 0); seat(p, r, 1); pair(r); return }
      if (!p.room?.full) return; if (m.t === 'sig') send(other(p), { t: 'sig', d: m.d }); else if (m.t === 'say') send(other(p), { t: 'say', d: m.d })
    })
    ws.on('close', () => { const p = me; if (p.ws !== ws) return; P.delete(p); queue = queue.filter((q) => q !== p); if (!p.room) return; if (!p.room.full || closed) return unseat(p, 'left'); send(other(p), { t: 'away' }); p.away = setTimeout(() => unseat(p, 'lost'), hold); p.away.unref?.() }); ws.on('error', () => ws.terminate())
  }
  const beat = setInterval(() => { for (const p of P) if (Date.now() - p.at > LIMITS.idle) p.ws.terminate() }, 5000); beat.unref?.(); server.on('upgrade', upgrade)
  return { people: P, rooms, close() { closed = true; clearInterval(beat); server.off('upgrade', upgrade); for (const p of P) p.ws.terminate(); wss.close() } }
}
