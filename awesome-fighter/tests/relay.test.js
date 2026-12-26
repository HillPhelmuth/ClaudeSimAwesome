// The real server with real sockets: meeting, playing through it, dropping out and coming back, and people behaving badly.
import http from 'node:http'
import WebSocket from 'ws'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { attach } from '../server/relay.js'
import { Lobby } from '../src/net/lobby.js'
import { Rollback } from '../src/net/rollback.js'
import { make, mash } from './helpers.js'

let server, relay, url, open = []; const wait = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (f, ms = 4000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error(`timed out: ${f}`); await wait(5) } }
beforeEach(async () => { server = http.createServer(); relay = attach(server, { hold: 700, ice: [] }); await new Promise((r) => server.listen(0, '127.0.0.1', r)); url = `ws://127.0.0.1:${server.address().port}/net`; open = [] })
afterEach(async () => { open.forEach((l) => l.close()); relay.close(); await new Promise((r) => server.close(r)) })
const lobby = async (name, o = {}) => { const l = new Lobby(url, { name, v: 'test', Socket: WebSocket, RTC: null, ...o }); l.log = []; for (const k of ['room', 'peer', 'gone', 'no', 'queued', 'away', 'back', 'say', 'resumed', 'down']) l.on[k] = (m) => l.log.push([k, m]); open.push(l); l.open(); await until(() => l.ready); return l }
const has = (l, k) => l.log.some((e) => e[0] === k)
const meet = async (oa, ob) => { const a = await lobby('Ann', oa), b = await lobby('Bo', ob); a.tell({ t: 'host', rounds: 2, time: 99 }); await until(() => a.code); b.tell({ t: 'join', code: a.code }); await until(() => a.peer && b.peer); return [a, b] }

test('a room code brings two players together and carries a fight', async () => {
  const [a, b] = await meet({ lag: 30, loss: 0.04 }, { lag: 30, loss: 0.04 }); expect([a.side, b.side, a.peer.name, b.peer.name]).toEqual([0, 1, 'Bo', 'Ann']); a.say({ k: 'pick', id: 'mako', pal: 1 }); await until(() => has(b, 'say')); expect(b.log.find((e) => e[0] === 'say')[1]).toEqual({ k: 'pick', id: 'mako', pal: 1 })
  const bad = [], E = [a, b].map((l, i) => { const r = new Rollback(make('mako', 'tock', { seed: 3 }), i, { delay: 2, send: (d) => l.send(d), onDesync: (f) => bad.push(f) }); l.on.packet = (d) => r.receive(d); return r }), keys = [mash(3), mash(8)]; const t0 = performance.now(); let n = 0; while (Math.min(E[0].cf, E[1].cf) < 300 && performance.now() - t0 < 12000) { while (n * 16.667 < performance.now() - t0) { n++; E.forEach((e, i) => e.advance(keys[i]())) } await wait(2) }
  expect(bad).toEqual([]); expect(Math.min(E[0].cf, E[1].cf)).toBeGreaterThanOrEqual(300); const both = [...E[0].hashes].filter(([k]) => E[1].hashes.has(k)); expect(both.length).toBeGreaterThan(5); for (const [k, v] of both) expect(E[1].hashes.get(k)).toBe(v)
}, 20000)
test('quick match pairs strangers on the same version only', async () => { const a = await lobby('A'), old = await lobby('Old', { v: 'older' }), b = await lobby('B'); a.tell({ t: 'quick' }); await until(() => has(a, 'queued')); old.tell({ t: 'quick' }); await until(() => has(old, 'queued')); b.tell({ t: 'quick' }); await until(() => a.peer && b.peer); expect(old.peer).toBe(null) })
test('wrong, full and out of date rooms say so', async () => { const [a] = await meet(), c = await lobby('C'), d = await lobby('D', { v: 'older' }), h = await lobby('H'); c.tell({ t: 'join', code: 'BBBBB' }); await until(() => has(c, 'no')); expect(c.log.at(-1)[1].why).toBe('missing'); c.tell({ t: 'join', code: a.code }); await until(() => c.log.length > 1); expect(c.log.at(-1)[1].why).toBe('full'); h.tell({ t: 'host', rounds: 1, time: 60 }); await until(() => h.code); d.tell({ t: 'join', code: h.code }); await until(() => has(d, 'no')); expect(d.log.at(-1)[1].why).toBe('version') })
test('a dropped player gets their seat back; one who stays away does not', async () => { const [a, b] = await meet(); b.s.terminate(); await until(() => has(a, 'away')); await until(() => has(b, 'resumed') && has(a, 'back')); a.say({ k: 'again' }); await until(() => has(b, 'say')); b.closed = true; b.s.terminate(); await until(() => has(a, 'gone'), 3000); expect(relay.rooms.size).toBe(0) })
test('leaving ends the room for both', async () => { const [a, b] = await meet(); b.leave(); await until(() => has(a, 'gone')); expect(relay.rooms.size).toBe(0); a.tell({ t: 'host', rounds: 2, time: 99 }); await until(() => a.log.filter((e) => e[0] === 'room').length === 2) })
test('other sites, junk, floods and code guessing are turned away', async () => {
  const code = (ws) => new Promise((r) => { ws.on('close', (c) => r(c)); ws.on('error', () => {}); ws.on('unexpected-response', (_, res) => r(res.statusCode)) }), raw = async (o) => { const w = new WebSocket(url, o); return w }
  expect(await code(await raw({ origin: 'https://evil.example' }))).toBe(403); const up = async () => { const w = await raw(); await new Promise((r) => w.on('open', r)); return w }
  const j = await up(); for (let i = 0; i < 20; i++) j.send('{"t":"nope"}'); expect(await code(j)).toBe(1008); const big = await up(); big.send('x'.repeat(20000)); expect(await code(big)).toBe(1009); const f = await up(); for (let i = 0; i < 1200; i++) f.send('{"t":"ping","a":1}'); expect(await code(f)).toBe(1008); const g = await up(); g.send('{"t":"hello","v":"test","name":"g"}'); for (let i = 0; i < 14; i++) g.send('{"t":"join","code":"BCDFG"}'); expect(await code(g)).toBe(1008); const s = await up(); for (let i = 0; i < 20; i++) s.send(new Uint8Array(60)); expect(await code(s)).toBe(1008)
  const [a, b] = await meet(); let got = 0; b.on.packet = () => got++; a.s.send(new Uint8Array([9, 9, 9])); await wait(80); expect(got).toBe(0)
})
