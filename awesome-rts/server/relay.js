// Rooms for up to four people. The server never plays the match: it collects everybody's orders, puts them in one order
// ten times a second and sends that list to all, and every browser works out the same match from it. It also compares
// fingerprints, moves saved states to whoever needs one, and lets a computer player sit in for people who dropped out.
// No accounts, nothing written to disk, nothing kept once a room is empty.
import { randomBytes, randomInt } from 'node:crypto'
import { WebSocketServer } from 'ws'
import { CODE, CODELEN, LIMITS, TURN, clean, cleanSetup, optsFor, seatsOf } from '../src/net/protocol.js'

const STANDIN = 2
// NET_TURN, NET_AUTO and NET_AWAY exist for tools/netplay.mjs: faster turns, computers in every seat, quicker stand-ins.
export function attach(server, { path = '/net', turn = Number(process.env.NET_TURN) || TURN, auto = Number(process.env.NET_AUTO) || 0, away = Number(process.env.NET_AWAY) || 7000, empty = 90000, wait = 12000, origins = (process.env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean), log = () => {} } = {}) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: LIMITS.payload, perMessageDeflate: false }), P = new Set(), rooms = new Map(), keys = new Map(); let closed = false
  const send = (p, m) => { if (p?.ws?.readyState === 1) { if (p.ws.bufferedAmount > 8e6) { p.ws.close(1013, 'too slow'); return } p.ws.send(typeof m === 'string' ? m : JSON.stringify(m)) } }
  const people = (r) => r.seats.filter((s) => s.p), here = (r) => people(r).filter((s) => s.p.on), all = (r, m) => { const t = JSON.stringify(m); for (const s of here(r)) send(s.p, t) }
  const code = () => { let c; do c = Array.from({ length: CODELEN }, () => CODE[randomInt(CODE.length)]).join(''); while (rooms.has(c)); return c }
  const seatFor = (p) => p.room?.seats.find((s) => s.p === p)
  const tell = (r) => { const seats = r.seats.map((s) => (s.p ? { name: s.p.name, f: s.f, hero: s.hero, ready: s.ready, on: s.p.on ? 1 : 0 } : null)); r.seats.forEach((s, i) => { if (s.p) send(s.p, { t: 'state', code: r.code, me: i, host: r.seats.findIndex((q) => q.p === r.host), set: r.set, seats, playing: r.on ? 1 : 0 }) }) }
  const inject = (r, team, c) => { if (r.on && team >= 0) r.cmds.push({ ...c, p: team }) }

  function sit(p, r, i) { const s = r.seats[i]; Object.assign(s, { p, f: 'foundry', hero: 'voss', ready: 0, team: -1 }); p.room = r; p.on = true; p.key = randomBytes(18).toString('base64url'); keys.set(p.key, p); send(p, { t: 'room', code: r.code, key: p.key }) }
  function unsit(p, meant) { // out of the room for good
    const r = p.room; if (!r) return; const s = seatFor(p); clearTimeout(p.away); keys.delete(p.key); p.room = null; p.key = null; if (s) { if (r.on && s.team >= 0) { const alone = r.set.mode === 'skirmish' && !people(r).some((q) => q !== s && q.team >= 0 && q.team % 2 === s.team % 2); inject(r, s.team, alone && meant ? { k: 'resign' } : { k: 'bot', lv: STANDIN }) } s.p = null; s.ready = 0; s.team = -1 }
    if (!people(r).length) return shut(r); ended(r); if (r.host === p) r.host = (here(r)[0] ?? people(r)[0]).p; tell(r)
  }
  function shut(r) { stop(r); clearTimeout(r.empty); for (const s of people(r)) { keys.delete(s.p.key); clearTimeout(s.p.away); s.p.room = null; s.p.key = null; send(s.p, { t: 'gone', why: 'closed' }) } rooms.delete(r.code); log(`room ${r.code} closed`) }

  // ---------------------------------------------------------------- a match
  function begin(r, base) {
    const seed = randomInt(1, 2 ** 31 - 1), L = r.set.load && base ? r.set.load : null; for (const s of r.seats) s.team = -1
    Object.assign(r, { on: true, n: 0, cmds: [], log: [], size: 0, marks: new Map(), base: base ?? null, jobs: [], opts: L ? { load: 1 } : optsFor(r.set, r.seats, seed), going: false })
    if (L) { const free = L.teams.map((_, i) => i), take = (s, i) => { s.team = i; free.splice(free.indexOf(i), 1) }; take(r.seats.find((s) => s.p === r.host), L.me); const rest = people(r).filter((s) => s.team < 0); for (const s of rest) { const i = free.find((k) => L.teams[k].name === s.p.name); if (i !== undefined) take(s, i) } for (const s of rest) if (s.team < 0 && free.length) take(s, free[0]); L.teams.forEach((_, i) => inject(r, i, { k: 'bot', lv: free.includes(i) ? STANDIN : 0 })) }
    if (auto) for (const s of r.seats) inject(r, s.team, { k: 'bot', lv: auto })
    for (const s of people(r)) { s.p.live = true; s.p.up = false; greet(r, s, { at: 0 }) } tell(r); r.late = setTimeout(() => go(r), wait); log(`room ${r.code} started`)
  }
  const greet = (r, s, more) => { send(s.p, { t: 'go', opts: r.opts, team: s.team, n: r.n, ...more, of: r.base?.length ?? 0 }); if (r.base && more.at === 0) r.base.forEach((d, i) => send(s.p, { t: 'snap', n: 0, i, of: r.base.length, d })) }
  function go(r) { if (!r.on || r.going) return; clearTimeout(r.late); r.going = true; r.next = Date.now() + turn; r.clock = setInterval(() => { let k = 0; while (r.on && Date.now() >= r.next && k++ < 8) { beat(r); r.next += turn } if (Date.now() > r.next + turn * 20) r.next = Date.now() + turn }, Math.max(1, turn / 4)) }
  function stop(r) { clearInterval(r.clock); clearTimeout(r.late); for (const j of r.jobs ?? []) clearTimeout(j.timer); r.on = r.going = false; r.log = []; r.base = null; r.jobs = [] }
  function beat(r) { const c = r.cmds.splice(0); r.n++; if (c.length) { r.log.push([r.n, c]); r.size += JSON.stringify(c).length; if (r.size > LIMITS.log) { all(r, { t: 'gone', why: 'long' }); shut(r); return } } const t = JSON.stringify({ t: 'u', n: r.n, c }); for (const s of here(r)) if (s.p.live && s.team >= 0) send(s.p, t) }
  // everything after turn `at`, so somebody can catch up
  const missed = (r, p, at) => { const l = r.log.filter((e) => e[0] > at); let part = [], size = 0; for (const e of l) { part.push(e); size += JSON.stringify(e).length; if (size > 3e5) { send(p, { t: 'log', l: part }); part = []; size = 0 } } send(p, { t: 'log', l: part, to: r.n }); p.live = true }
  function rescue(r, s, at) { // somebody needs the state of the match
    if (at > 0) { greet(r, s, { at }); return missed(r, s.p, at) }
    s.p.live = false; const from = here(r).find((q) => q !== s && q.p.live && q.p.up && !r.jobs.some((j) => j.to === s.p && j.tried.includes(q.p))); if (!from) { greet(r, s, { at: 0 }); return missed(r, s.p, 0) }
    greet(r, s, { at: -1 }); const old = r.jobs.find((j) => j.to === s.p), j = old ?? { to: s.p, tried: [] }; if (!old) r.jobs.push(j); clearTimeout(j.timer); j.from = from.p; j.tried.push(from.p); j.got = 0; j.timer = setTimeout(() => { if (r.on && j.to.on && j.to.room === r) rescue(r, s, -1) }, wait); send(from.p, { t: 'need' })
  }
  function compare(r, s, m) { // the majority is right; with two people, the host is
    if (!s.p.live || m.n > r.n) return; let k = r.marks.get(m.n); if (!k) { r.marks.set(m.n, (k = new Map())); if (r.marks.size > 6) r.marks.delete(r.marks.keys().next().value) } k.set(s, m.v); const who = here(r).filter((q) => q.p.live && q.team >= 0); if (!who.every((q) => k.has(q))) return
    const votes = new Map(); for (const v of k.values()) votes.set(v, (votes.get(v) ?? 0) + 1); if (votes.size < 2) return; const host = k.get(r.seats.find((q) => q.p === r.host)), best = [...votes].sort((a, b) => b[1] - a[1] || (b[0] === host) - (a[0] === host))[0][0]; r.marks.clear(); log(`room ${r.code}: states differ at turn ${m.n}`)
    const wrong = who.filter((q) => k.get(q) !== best); for (const q of wrong) { q.p.up = false; r.fixed = (r.fixed ?? 0) + 1; send(q.p, { t: 'drift' }) } for (const q of wrong) rescue(r, q, -1)
  }

  function ended(r) { // everybody has seen the end: back to the room
    const h = here(r); if (!r.on || !h.some((q) => q.p.done) || !h.every((q) => q.p.done || q.team < 0)) return
    stop(r); for (const q of people(r)) { q.p.done = q.p.sat = false; q.ready = 0; q.team = -1 } for (const q of people(r)) if (!q.p.on) unsit(q.p); if (rooms.has(r.code)) tell(r)
  }

  // ---------------------------------------------------------------- talking to one person
  function join(ws) {
    let me = { ws, name: '', v: '', room: null, on: true, tokens: LIMITS.burst, at: Date.now(), bad: 0, tries: 0, live: false, up: false }; P.add(me)
    const drop = (why) => { log(`dropped: ${why}`); ws.close(1008, why) }, fault = () => { if (++me.bad > 12) drop('bad messages') }
    ws.on('message', (data, bin) => {
      const p = me, now = Date.now(); p.tokens = Math.min(LIMITS.burst, p.tokens + ((now - p.at) / 1000) * LIMITS.perSecond); p.at = now; let m; try { m = bin ? null : clean(JSON.parse(data.toString())) } catch { m = null }
      const r = p.room, s = r && seatFor(p), job = m?.t === 'snap' && r ? r.jobs?.find((j) => j.from === p) : null, load = m?.t === 'snap' && r?.loading?.from === p ? r.loading : null
      if (!job && !load && --p.tokens < 0) { if (p.tokens < -300) drop('too many messages'); return } if (!m) return fault()
      switch (m.t) {
        case 'ping': return send(p, { t: 'pong', a: m.a })
        case 'hello': p.name = m.name; p.v = m.v; return send(p, { t: 'welcome' })
        // a dropped connection, or a page that was loaded again, comes back to its seat
        case 'resume': { const old = keys.get(m.key); if (!old || old === p) return send(p, { t: 'lost' }); if (old.ws.readyState === 1) old.ws.close(4001, 'moved'); clearTimeout(old.away); P.delete(p); Object.assign(old, { ws, on: true, at: now, tokens: LIMITS.burst, live: false, up: false }); P.add(old); me = old; const q = old.room, t = seatFor(old); clearTimeout(q.empty); send(old, { t: 'room', code: q.code, key: old.key }); if (q.on && t.team >= 0) rescue(q, t, m.at); tell(q); return }
        default:
      }
      if (!p.v) return fault()
      switch (m.t) {
        case 'host': { unsit(p, true); if (rooms.size >= LIMITS.rooms) return send(p, { t: 'no', why: 'busy' }); const q = { code: code(), host: p, seats: [0, 1, 2, 3].map(() => ({ p: null, f: 'foundry', hero: 'voss', ready: 0, team: -1 })), set: cleanSetup({}), on: false, jobs: [] }; rooms.set(q.code, q); sit(p, q, 0); tell(q); return }
        case 'join': { if (++p.tries > LIMITS.tries) return drop('too many tries'); const q = rooms.get(m.code); if (!q) return send(p, { t: 'no', why: 'missing' }); if (q === r) return; if (q.host.v !== p.v) return send(p, { t: 'no', why: 'version' }); if (q.on) return send(p, { t: 'no', why: 'playing' }); const i = q.seats.findIndex((e, k) => !e.p && k < seatsOf(q.set)); if (i < 0) return send(p, { t: 'no', why: 'full' }); unsit(p, true); p.tries = 0; sit(p, q, i); tell(q); return }
        case 'leave': return unsit(p, true)
        default:
      }
      if (!r || !s) return
      if (!r.on) switch (m.t) {
        case 'me': s.f = m.f; s.hero = m.hero; s.ready = m.ready; return tell(r)
        case 'move': if (m.to < seatsOf(r.set) && !r.seats[m.to].p) { Object.assign(r.seats[m.to], { p, f: s.f, hero: s.hero, ready: 0 }); s.p = null; s.ready = 0; tell(r) } return
        case 'setup': { if (r.host !== p) return; const room = m.set.load ? m.set.load.teams.length : seatsOf(m.set); if (people(r).length > room) { send(p, { t: 'no', why: 'people' }); return } r.set = m.set; const over = r.seats.slice(seatsOf(r.set)).filter((e) => e.p); for (const e of over) { const f = r.seats.find((q) => !q.p); Object.assign(f, { p: e.p, f: e.f, hero: e.hero, ready: 0 }); e.p = null } for (const e of r.seats) if (e.p !== p) e.ready = 0; return tell(r) }
        case 'start': { if (r.host !== p || people(r).some((e) => e !== s && (!e.ready || !e.p.on))) return; if (r.set.load) { if (m.of) r.loading = { from: p, of: m.of, d: [] }; return } return begin(r) }
        case 'snap': if (load && m.i === load.d.length && m.of === load.of) { load.d.push(m.d); if (load.d.length === load.of) { r.loading = null; begin(r, load.d) } } return
        default: return
      }
      switch (m.t) {
        case 'c': if (p.live && s.team >= 0 && r.cmds.length < 400) for (const c of m.c) r.cmds.push({ ...c, p: s.team }); return
        case 'up': if (!p.up) { p.up = true; if (p.sat) { p.sat = false; inject(r, s.team, { k: 'bot', lv: 0 }) } } if (!r.going && here(r).every((q) => q.p.up || q.team < 0)) go(r); return
        case 'h': return compare(r, s, m)
        case 'at': return rescue(r, s, -1) // too far behind to catch up by itself
        case 'snap': if (job && m.i === job.got) { job.got++; send(job.to, { t: 'snap', n: m.n, i: m.i, of: m.of, d: m.d }); if (job.got === m.of) { clearTimeout(job.timer); r.jobs = r.jobs.filter((j) => j !== job); missed(r, job.to, m.n) } } return
        case 'done': if (p.live) { p.done = true; ended(r) } return
        default:
      }
    })
    ws.on('close', () => {
      const p = me; if (p.ws !== ws) return; P.delete(p); p.on = false; p.live = p.up = false; const r = p.room; if (!r || closed) return; if (!r.on) { p.away = setTimeout(() => unsit(p), away * 3); tell(r) } else { tell(r); p.away = setTimeout(() => { const s = seatFor(p); if (r.on && s) { p.sat = true; inject(r, s.team, { k: 'bot', lv: STANDIN }) } }, away); if (!r.going && here(r).length && here(r).every((q) => q.p.up)) go(r); ended(r) }
      p.away.unref?.(); if (!here(r).length) { r.empty = setTimeout(() => { if (!here(r).length) shut(r) }, empty); r.empty.unref?.() }
    }); ws.on('error', () => ws.terminate())
  }
  const upgrade = (req, sock, head) => {
    let u; try { u = new URL(req.url, 'http://x') } catch { return } if (u.pathname !== path) return
    // only pages served from this same address may connect, plus any listed in ALLOWED_ORIGINS
    let ok = true; if (req.headers.origin) try { ok = new URL(req.headers.origin).host === req.headers.host || origins.includes(req.headers.origin) } catch { ok = false }
    if (!ok || P.size >= LIMITS.sockets || closed) { sock.write(`HTTP/1.1 ${ok ? '503 Full' : '403 Forbidden'}\r\nConnection: close\r\n\r\n`); sock.destroy(); return } wss.handleUpgrade(req, sock, head, join)
  }
  const sweep = setInterval(() => { for (const p of P) if (Date.now() - p.at > LIMITS.idle) p.ws.terminate() }, 5000); sweep.unref?.(); server.on('upgrade', upgrade)
  return { people: P, rooms, close() { closed = true; clearInterval(sweep); server.off('upgrade', upgrade); for (const r of rooms.values()) stop(r); for (const p of P) p.ws.terminate(); wss.close() } }
}
