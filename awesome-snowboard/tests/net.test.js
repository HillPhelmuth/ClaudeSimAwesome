// The shared mountain: two riders on a bad connection must agree, and rubbish must be turned away.
import http from 'node:http'
import { afterEach, expect, test } from 'vitest'
import WebSocket from 'ws'
import { attach } from '../server/relay.js'
import { Link } from '../src/net/link.js'
import { LIMITS, clean, cleanName, packState, packTracks, readBinary, validState } from '../src/net/protocol.js'
import { N } from '../src/sim/state.js'

const open = []; afterEach(async () => { for (const f of open.splice(0).reverse()) await f() })
const serve = async (o) => { const s = http.createServer(), r = attach(s, o); await new Promise((k) => s.listen(0, '127.0.0.1', k)); open.push(() => new Promise((k) => { r.close(); s.close(k); s.closeAllConnections() })); return { url: `ws://127.0.0.1:${s.address().port}/net`, r } }
const wait = (ms) => new Promise((k) => setTimeout(k, ms)), until = async (f, ms = 3000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error('timed out'); await wait(10) } }
const link = async (url, name, o) => { const l = new Link(url, { Socket: WebSocket, ...o }); l.seen = []; for (const t of ['join', 'leave', 'host', 'marker', 'seat', 'slide', 'event']) l.on[t] = (m) => l.seen.push(m); l.open({ name, outfit: 1, board: 2, goofy: false }); open.push(() => l.close()); await until(() => l.ready); return l }
// a carving rider as a pure function of time, so truth is known at every instant
const at = (ms) => { const t = ms / 1000, s = new Float32Array(N), w = 1.1; s[0] = Math.sin(t * w) * 14; s[1] = 900; s[2] = (t % 400) * 12 - 2000; s[6] = 1; s[7] = Math.cos(t * w) * 14 * w; s[9] = 12; s[10] = Math.sin(t * w); s[24] = 1; return s }

test('two riders agree at 150 ms latency with 5% loss', async () => {
  const { url } = await serve(), bad = { lag: 150, jitter: 15, loss: 0.05 }, a = await link(url, 'Ada', bad), b = await link(url, 'Bo', bad); await until(() => a.seen.some((m) => m.t === 'join' && m.name === 'Bo')); await until(() => a.rtts.length > 3 && b.rtts.length > 3, 6000).catch(() => {})
  const o = new Float32Array(N); let worst = 0, sum = 0, n = 0, jump = 0, prev = null; for (let i = 0, last = performance.now(); i < 320; i++) { await wait(8); const t = performance.now(), dt = (t - last) / 1000; last = t; a.beat(dt, at(a.server)); b.beat(dt, at(b.server)); if (i < 110) { b.sample(a.id, o); continue } const now = b.server; if (!b.sample(a.id, o, now)) continue; const d = b.tracks.get(a.id).delay, tr = at(now - d * 1000), e = Math.hypot(o[0] - tr[0], o[2] - tr[2]); worst = Math.max(worst, e); sum += e; n++; if (prev) jump = Math.max(jump, Math.hypot(o[0] - prev[0], o[2] - prev[1]) / Math.max(dt, 0.004)); prev = [o[0], o[2]] }
  expect(Math.abs(a.server - b.server)).toBeLessThan(25); expect(n).toBeGreaterThan(150); expect(sum / n).toBeLessThan(0.3); expect(worst).toBeLessThan(2.2); expect(b.tracks.get(a.id).delay).toBeLessThan(0.45); expect(jump).toBeLessThan(90)
})
test('events, seats and slides reach the others, and the locals change hands', async () => {
  const { url } = await serve(), a = await link(url, 'Ada'), b = await link(url, 'Bo'); expect(a.host).toBe(a.id); expect(b.host).toBe(a.id); a.msg({ t: 'marker', x: 1, z: 2, yaw: 0.5 }); a.msg({ t: 'seat', lift: 'corvane', chair: 4, slot: 1 }); a.msg({ t: 'slide', x: 5, z: 6, seed: 77, power: 1 }); a.msg({ t: 'event', e: 'land', x: 1, y: 2, z: 3, k: 4, clean: 0.9 }); await until(() => b.seen.length >= 4); expect(b.seen.map((m) => m.t)).toEqual(['marker', 'seat', 'slide', 'event']); expect(b.seen[2]).toMatchObject({ id: a.id, seed: 77 })
  const c = await link(url, 'Cy'); expect(c.id).toBe(3); a.close(); await until(() => b.host === b.id); expect(b.seen.some((m) => m.t === 'leave' && m.id === a.id)).toBe(true)
})
test('malformed, oversized and flooding clients are turned away', async () => {
  const { url, r } = await serve(), good = await link(url, 'Ada'), raw = () => new Promise((k, no) => { const w = new WebSocket(url); w.on('open', () => k(w)); w.on('error', no) }); let got = 0; good.on.event = good.on.marker = () => got++
  const hello = JSON.stringify({ t: 'hello', name: 'x', outfit: 0, board: 0 }), closed = (w) => new Promise((k) => w.on('close', (c) => k(c))); const w = await raw(); w.send('{nope'); w.send('[]'); w.send(JSON.stringify({ t: 'marker', x: 1, z: 1, yaw: 0 })); w.send(hello); for (const m of [{ t: 'marker', x: 1e9, z: 0, yaw: 0 }, { t: 'marker', x: '1', z: 0, yaw: 0 }, { t: 'event', e: 'rm', x: 0, y: 0, z: 0 }, { t: 'seat', lift: '__proto__', chair: 0, slot: 0 }]) w.send(JSON.stringify(m)); const s = at(1000); s[4] = NaN; w.send(Buffer.from(packState(1, s))); await wait(80); expect(got).toBe(0); expect(good.tracks.size).toBe(0); const end = closed(w); for (let i = 0; i < 12; i++) w.send('junk'); expect(await end).toBe(1008)
  const big = await raw(), e2 = closed(big); big.on('error', () => {}); big.send(Buffer.alloc(200000)); expect([1006, 1009]).toContain(await e2); const f = await raw(), e3 = closed(f); f.send(hello); for (let i = 0; i < 500; i++) f.send(JSON.stringify({ t: 'ping', a: 1 })); expect(await e3).toBe(1008); await wait(30); expect(good.s.readyState).toBe(1); expect(r.players.size).toBe(1)
})
test('other websites cannot connect, and the mountain has a limit', async () => {
  const { url } = await serve({ max: 1 }), code = (o) => new Promise((k) => { const w = new WebSocket(url, o); w.on('open', () => k(200)); w.on('unexpected-response', (_, r) => { k(r.statusCode); w.terminate() }); w.on('error', () => {}) }); expect(await code({ origin: 'https://elsewhere.example' })).toBe(403); await link(url, 'Ada'); expect(await code({ origin: url.replace('ws', 'http').replace('/net', '') })).toBe(503)
})
test('the protocol keeps only what it knows', () => {
  expect(cleanName('<b>Zoë</b>\u202e  K.')).toBe('bZoëb K.'); expect(cleanName('')).toBe('Rider'); expect(cleanName('a'.repeat(99)).length).toBe(16); expect(clean({ t: 'wave', evil: 1 })).toEqual({ t: 'wave' }); expect(clean(null)).toBeNull(); expect(validState(at(500))).toBe(true); const s = at(500); s[15] = 9; expect(validState(s)).toBe(false)
  const d = new Float32Array([1, 2, 1.5, 2.5, 0.3, 0.2, -0.5, 0.4, 9, 0, 0.6, 0.8]), m = readBinary(packTracks(3, d, [0], 12)); expect(m.to).toBe(3); expect(m.list[0][4]).toBeCloseTo(0.3, 1); expect(m.list[0][6]).toBeCloseTo(-0.5, 1); expect(readBinary(new ArrayBuffer(3))).toBeNull(); expect(LIMITS.players).toBeGreaterThan(1)
})
