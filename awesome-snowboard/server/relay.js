// A relay for one shared mountain. It checks every message, keeps the common clock, and passes things on.
// No accounts, nothing written to disk, nothing kept after a rider leaves.
import { WebSocketServer } from 'ws'
import { BOTS, LIMITS, STATE, TRACKS, clean, readBinary } from '../src/net/protocol.js'

export function attach(server, { path = '/net', max = LIMITS.players, log = () => {} } = {}) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: LIMITS.binary + 64, perMessageDeflate: false }), P = new Map(), seed = 1 + Math.floor(Math.random() * 1e6); let epoch = Date.now(), world = { sky: 'auto', day: 'auto' }, closed = false, hostId = 0, last = 0
  const host = () => hostId, send = (p, m) => { if (p.ws.readyState === 1 && p.ws.bufferedAmount < 4e5) p.ws.send(typeof m === 'object' && !(m instanceof Uint8Array) ? JSON.stringify(m) : m) }, others = (id, m) => { for (const [k, p] of P) if (k !== id && p.info) send(p, m) }, tag = (id, b) => { const o = new Uint8Array(b.length + 1); o[0] = id; o.set(b, 1); return o }
  const upgrade = (req, sock, head) => {
    let u; try { u = new URL(req.url, 'http://x') } catch { return } if (u.pathname !== path) return
    // only pages served from this same address may connect
    let ok = true; if (req.headers.origin) try { ok = new URL(req.headers.origin).host === req.headers.host } catch { ok = false } if (!ok || P.size >= max || closed) { sock.write(`HTTP/1.1 ${ok ? '503 Full' : '403 Forbidden'}\r\nConnection: close\r\n\r\n`); sock.destroy(); return } wss.handleUpgrade(req, sock, head, join)
  }
  function join(ws) {
    do last = (last % 199) + 1; while (P.has(last)); const id = last; const p = { ws, id, info: null, tokens: LIMITS.burst, at: Date.now(), bad: 0, seat: null, marker: null }; P.set(id, p); const drop = (why) => { log(`rider ${id} dropped: ${why}`); ws.close(1008, why) }, fault = () => { if (++p.bad > 12) drop('bad messages') }
    ws.on('message', (data, bin) => {
      const now = Date.now(); p.tokens = Math.min(LIMITS.burst, p.tokens + ((now - p.at) / 1000) * LIMITS.perSecond); p.at = now; if (--p.tokens < 0) { if (p.tokens < -200) drop('too many messages'); return }
      if (bin) { if (!p.info) return fault(); const m = readBinary(data); if (!m) return fault(); if (m.type === STATE) others(id, tag(id, data)); else if (m.type === BOTS) { if (id === host()) others(id, tag(id, data)) } else if (m.type === TRACKS && id === host() && P.get(m.to)?.info) send(P.get(m.to), tag(id, data)); return }
      if (data.length > LIMITS.json) return fault(); let m; try { m = clean(JSON.parse(data.toString())) } catch { return fault() } if (!m) return fault()
      if (m.t === 'ping') return send(p, { t: 'pong', a: m.a, s: now }); if (m.t === 'hello') { const first = !p.info; if (!hostId) hostId = id; p.info = { name: m.name, outfit: m.outfit, board: m.board, goofy: m.goofy }; if (first) { send(p, { t: 'welcome', id, host: host(), epoch, now, seed, world, players: [...P.values()].filter((q) => q !== p && q.info).map((q) => ({ id: q.id, ...q.info, seat: q.seat, marker: q.marker })) }); log(`rider ${id} joined`) } others(id, { t: first ? 'join' : 'look', id, ...p.info }); return } if (!p.info) return fault()
      if (m.t === 'clock') { if (id === host() && [...P.values()].filter((q) => q.info).length === 1) epoch = now - m.c * 1000; return } if (m.t === 'world') { if (id !== host()) return; world = { sky: m.sky, day: m.day } } if (m.bot && id !== host()) return fault(); if (m.t === 'seat' && !m.bot) p.seat = { lift: m.lift, chair: m.chair, slot: m.slot }; if (m.t === 'marker') p.marker = { x: m.x, z: m.z, yaw: m.yaw }; others(id, { ...m, id })
    })
    // the rider who has been here longest looks after the locals
    ws.on('close', () => { P.delete(id); if (p.info) others(id, { t: 'leave', id }); log(`rider ${id} left`); if (id === hostId) { hostId = [...P.values()].find((q) => q.info)?.id ?? 0; others(0, { t: 'host', id: hostId }) } }); ws.on('error', () => ws.terminate())
  }
  const beat = setInterval(() => { for (const p of P.values()) if (Date.now() - p.at > LIMITS.idle) p.ws.terminate() }, 5000); beat.unref?.(); server.on('upgrade', upgrade)
  return { players: P, close() { closed = true; clearInterval(beat); server.off('upgrade', upgrade); for (const p of P.values()) p.ws.terminate(); wss.close() } }
}
