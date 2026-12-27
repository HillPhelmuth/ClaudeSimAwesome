// Real sockets on this computer, with a server that runs its turns ten times faster than normal.
import http from 'node:http'
import WebSocket from 'ws'
import { afterEach, describe, expect, it } from 'vitest'
import { attach } from '../server/relay.js'
import { Line } from '../src/net/line.js'
import { NetMatch } from '../src/net/netmatch.js'
import { ORDERS, clean, cleanCode, cleanOrder, optsFor, cleanSetup } from '../src/net/protocol.js'
import { pack } from '../src/net/pack.js'
import { squeeze } from '../src/play/codes.js'
import { COMMANDS } from '../src/sim/commands.js'
import { World } from '../src/sim/world.js'
import { verify } from '../src/play/match.js'

const open = []; afterEach(() => { for (const c of open.splice(0)) c() })
const until = async (f, ms = 9000, what = '') => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error('waited too long: ' + (what || f)); await new Promise((r) => setTimeout(r, 5)) } }
async function host(o = {}) { const s = http.createServer(); await new Promise((r) => s.listen(0, '127.0.0.1', r)); const hub = attach(s, { turn: 10, away: 150, empty: 400, wait: 1500, ...o }); open.push(() => { hub.close(); s.close() }); return { hub, url: `ws://127.0.0.1:${s.address().port}/net` } }
// somebody with a browser, but without the browser
function person(url, name, o = {}) {
  const c = { state: null, no: null, m: null, drift: 0 }, wire = (l) => { c.l = l; l.at = () => (c.m?.w && !c.m.wait ? c.m.n : null); Object.assign(l.on, { state: (m) => { c.state = m }, no: (m) => { c.no = m.why }, gone: (m) => { c.gone = m.why }, go: (m) => { if (c.m) c.m.begin(m); else c.m = new NetMatch(l, m) }, u: (m) => c.m?.turn(m.n, m.c), log: (m) => c.m?.missed(m), snap: (m) => c.m?.piece(m), need: () => c.m?.need(), drift: () => { c.drift++ } }) }
  wire(new Line(url, { name, v: 't', Socket: WebSocket, ...o })); c.go = setInterval(() => { if (c.frozen) return; c.m?.advance(0.06); if (c.m?.w) { c.m.w.ev.length = 0; c.play?.(c.m) } }, 6); open.push(() => { clearInterval(c.go); c.l.close() }); c.wire = wire; return c
}
let k = 0; const busy = (m) => { if (++k % 7) return; const w = m.w, U = w.s.units.filter((u) => u.team === m.me); if (!U.length) return; const u = U[k % U.length]; m.send({ k: k % 3 ? 'amove' : 'move', ids: U.filter((_, i) => i % 3 === k % 3).map((e) => e.id), x: 40 + ((k * 37) % 200), z: 40 + ((k * 53) % 200) }); if (k % 5 === 0) m.send({ k: 'ping', x: u.x, z: u.z }) }
async function meet(url, n = 2, set = { mode: 'skirmish', map: n > 2 ? 'hearths' : 'fords', bots: [1, 1, 1, 1].map((lv) => ({ lv, f: 'drift' })) }, o = {}) {
  const A = person(url, 'Ada', o); await until(() => A.l.ready); A.l.tell({ t: 'host' }); await until(() => A.state); A.l.tell({ t: 'setup', set }); const l = [A]
  for (let i = 1; i < n; i++) { const B = person(url, 'Ben' + i, o); l.push(B); await until(() => B.l.ready); B.l.tell({ t: 'join', code: A.state.code }); await until(() => B.state); B.l.tell({ t: 'me', f: ['drift', 'bloom', 'foundry'][i % 3], hero: ['sarnai', 'matron', 'voss'][i % 3], ready: 1 }) }
  await until(() => A.state.seats.filter((s) => s?.ready).length === n - 1); return l
}
const start = async (l) => { l[0].l.tell({ t: 'start', of: 0 }); await until(() => l.every((c) => c.m?.n > 10)) }
// both stopped at the same turn must hold the same state
const same = async (l) => { for (const c of l) { c.play = null; c.frozen = true } const n = Math.max(...l.map((c) => c.m.n + (c.m.half ? 1 : 0))); await until(() => l.every((c) => { while (c.m.n < n || c.m.half) if (!c.m.one()) return false; return true }), 4000, 'the same turn'); return new Set(l.map((c) => c.m.w.hash())).size === 1 }

describe('messages', () => {
  it('knows exactly the orders that players may give', () => { expect([...ORDERS].sort()).toEqual(COMMANDS.filter((c) => c !== 'bot').sort()) })
  it('refuses nonsense and keeps only what it knows', () => { for (const c of [null, 5, { k: 'bot', lv: 4 }, { k: 'spawn' }, { k: 'move', x: 'a' }, { k: 'move', ids: ['x'] }, { k: 'move', x: Infinity }, { k: 'place', t: '<b>' }]) expect(cleanOrder(c)).toBe(null); expect(cleanOrder({ k: 'move', ids: [3], x: 1.5, z: 2, p: 1, evil: 1 })).toEqual({ k: 'move', ids: [3], x: 1.5, z: 2 }); for (const m of [null, [], { t: 'x' }, { t: 'c', c: [] }, { t: 'snap', n: 0, i: 5, of: 2, d: '' }, { t: 'hello' }]) expect(clean(m)).toBe(null); expect(cleanCode('bcd fg')).toBe('BCDFG'); expect(cleanCode('AAAAA')).toBe(undefined) })
  it('fills empty seats with computers', () => { const o = optsFor(cleanSetup({ mode: 'skirmish', map: 'hearths' }), [{ p: { name: 'A' }, f: 'bloom', hero: 'echo' }, {}, {}, {}], 5); expect(o.teams.map((t) => [t.ally, t.ai ?? 0])).toEqual([[0, 0], [1, 1], [0, 1], [1, 1]]); expect(() => new World(o)).not.toThrow() })
})
describe('online', () => {
  it('keeps two people on the same match while both give orders, and the record replays', async () => {
    const { url } = await host(), l = await meet(url); for (const c of l) c.play = busy; await start(l); await until(() => l[0].m.n > 300); expect(await same(l)).toBe(true); expect(l[0].m.log.length).toBeGreaterThan(5); expect(l[0].drift + l[1].drift).toBe(0)
    expect(verify(JSON.parse(JSON.stringify(l[1].m.record()))).ok).toBe(true)
  })
  it('survives a slow, uneven connection with four people', async () => { const { url } = await host({ turn: 20 }), l = await meet(url, 4, undefined, { lag: 60, jitter: 40 }); for (const c of l) c.play = busy; await start(l); await until(() => l[0].m.n > 150); expect(await same(l)).toBe(true) })
  it('lets nobody give orders for somebody else', async () => { const { url } = await host(), l = await meet(url); await start(l); const u = l[0].m.w.s.units.find((e) => e.team === 0); l[1].l.tell({ t: 'c', c: [{ k: 'move', ids: [u.id], x: 200, z: 200, p: 0 }, { k: 'resign', p: 0 }] }); await until(() => l[0].m.w.s.teams[1].quit); expect(l[0].m.w.s.teams[0].quit).toBeFalsy(); expect(l[0].m.w.ent(u.id).o?.k).not.toBe('move') })
  it('hands the seat back after a cut that was long enough for the stand-in', async () => { const { url } = await host({ away: 30 }), l = await meet(url); await start(l); l[1].l.s.close(); await until(() => l[0].m.w.s.teams[1].bot === 2, 4000, 'the stand-in'); await until(() => l[0].m.w.s.teams[1].bot === 0, 4000, 'handing back'); expect(await same(l)).toBe(true) })
  it('picks up after the line was cut for a moment', async () => { const { url } = await host(), l = await meet(url); for (const c of l) c.play = busy; await start(l); const at = l[1].m.n; l[1].l.s.close(); await until(() => l[1].m.n > at + 120); expect(await same(l)).toBe(true); expect(l[1].m.whole).toBe(1) })
  it('brings somebody back whose page is gone, with a computer in the seat meanwhile', async () => {
    const { url } = await host(), l = await meet(url), B = l[1]; l[0].play = busy; await start(l); const key = B.l.key; B.l.close(); B.m = null; await until(() => l[0].m.w.s.teams[1].bot === 2, 5000, 'the stand-in')
    B.wire(new Line(url, { name: 'Ben1', v: 't', key, Socket: WebSocket })); await until(() => B.m?.w && !B.m.wait && B.m.n > 100 && l[0].m.w.s.teams[1].bot === 0, 6000, 'coming back'); expect(await same(l)).toBe(true)
  })
  it('notices when two states differ and repairs the wrong one', async () => { const { url } = await host(), l = await meet(url); await start(l); l[1].m.w.s.teams[1].res[0] += 100; await until(() => l[1].drift === 1 && l[1].m.fixed === 1 && !l[1].m.wait, 6000, 'the repair'); const n = l[1].m.n; await until(() => l[1].m.n > n + 110); expect(l[1].drift).toBe(1); expect(await same(l)).toBe(true) })
  it('starts over from the first turn when nobody hands over their state', async () => { const { url } = await host({ wait: 200 }), l = await meet(url); for (const c of l) c.play = busy; await start(l); l[0].l.on.need = () => {}; l[1].l.tell({ t: 'at', n: 0 }); await until(() => l[1].m.wait, 3000, 'the request'); await until(() => !l[1].m.wait && l[1].m.fixed === 1 && l[1].m.behind < 5, 6000, 'catching up'); expect(await same(l)).toBe(true) })
  it('hands a large state over a slow line in the right order', async () => { const { url } = await host(), l = await meet(url, 2, undefined, { lag: 50, jitter: 20 }); await start(l); l[1].l.tell({ t: 'at', n: 0 }); await until(() => l[1].m.fixed === 1 && !l[1].m.wait, 5000, 'the state'); expect(await same(l)).toBe(true) })
  it('asks again when a state arrives damaged', async () => { const { url } = await host(), l = await meet(url); await start(l); const B = l[1], good = B.l.on.snap; let hurt = 1; B.l.on.snap = (m) => good(hurt-- > 0 ? { ...m, d: 'zz' + m.d.slice(2) } : m); B.l.tell({ t: 'at', n: 0 }); await until(() => B.m.fixed === 1 && !B.m.wait, 5000, 'the second try'); expect(await same(l)).toBe(true) })
  it('gives the win to whoever stays when the other leaves, then opens the room again', async () => { const { url } = await host(), l = await meet(url); await start(l); l[1].l.leave(); await until(() => l[0].m.w.s.over); expect(l[0].m.w.s.winner).toBe(0); l[0].l.tell({ t: 'done', n: l[0].m.n }); await until(() => l[0].state.playing === 0) })
  it('starts a saved settlement for everybody in the room', async () => {
    const { url } = await host(), w = new World({ map: 'valley', seed: 3, mode: { k: 'survival', hard: 1 }, teams: [{ f: 'foundry', name: 'Ben1' }, { f: 'drift', name: 'Ada' }, { f: 'rime', ally: 1, empty: 1, hero: null }] }); for (let i = 0; i < 600; i++) w.step()
    const l = await meet(url, 2, { mode: 'survival', hard: 1, load: { me: 1, day: 1, hard: 1, teams: [{ f: 'foundry', name: 'Ben1' }, { f: 'drift', name: 'Ada' }] } }), t = await squeeze(pack(w.save())); l[0].l.tell({ t: 'start', of: Math.ceil(t.length / 16000) }); l[0].l.pieces(t, { n: 0 }); await until(() => l.every((c) => c.m?.n > 60)); expect([l[0].m.me, l[1].m.me]).toEqual([1, 0]); expect(l[0].m.w.s.tick).toBeGreaterThan(700); expect(await same(l)).toBe(true)
  })
  it('says why somebody cannot come in, and clears empty rooms', async () => { const { hub, url } = await host(), l = await meet(url), C = person(url, 'Cy'); await until(() => C.l.ready); C.l.tell({ t: 'join', code: 'ZZZZZ' }); await until(() => C.no === 'missing'); C.l.tell({ t: 'join', code: l[0].state.code }); await until(() => C.no === 'full'); for (const c of l) c.l.close(); await until(() => hub.rooms.size === 0, 4000, 'the empty room') })
  it('turns away pages from elsewhere and people who flood it', async () => {
    const { url } = await host(), bad = new WebSocket(url, { origin: 'http://elsewhere.example' }); let no = false; bad.on('error', () => { no = true }); await until(() => no)
    const s = new WebSocket(url); let shut = false; s.on('close', () => { shut = true }); await new Promise((r) => s.on('open', r)); for (let i = 0; i < 900; i++) s.send('{"t":"ping","a":1}'); await until(() => shut)
  })
})
