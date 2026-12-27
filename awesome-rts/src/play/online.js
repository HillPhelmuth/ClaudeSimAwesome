// The room and the online match, as the menus and the game see them.
import { Line } from '../net/line.js'
import { NetMatch } from '../net/netmatch.js'
import { pack, unpack } from '../net/pack.js'
import { VERSION } from '../sim/world.js'
import { winterCode } from './winter.js'

const SEAT = 'coldfront:seat', STATE = 'coldfront:state', WHY = { missing: 'There is no room with this code', full: 'This room is full', playing: 'A match is already running in this room', version: 'The other side has a different version of the game. Reload the page', busy: 'The server is full. Try again later', people: 'There are more people here than places on that map', closed: 'The room was closed', long: 'The match took too long for the server' }
const box = { get: (k) => { try { return sessionStorage.getItem(k) } catch { return null } }, set: (k, v) => { try { if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v) } catch { /* no room: the server helps out instead */ } } }
export class Online {
  constructor(g) { this.g = g; this.line = null; this.m = null; addEventListener('pagehide', () => this.stash()); const p = new URLSearchParams(location.search).get('room'), key = box.get(SEAT); if (p) { history.replaceState(null, '', location.pathname); this.open((l) => l.tell({ t: 'join', code: p })); g.store.set({ page: 'online' }) } else if (key) { g.store.set({ page: 'online' }); this.open(null, key) } }
  put(p) { const s = this.g.store; s.set({ net: { st: 'off', msg: '', room: null, ...s.get().net, ...p } }) }
  open(then, key = null) {
    this.shut(); const g = this.g, l = (this.line = new Line(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/net`, { name: g.set.name, v: 'r' + VERSION, key, lag: +(window.netlag ?? 0), jitter: +(window.netjitter ?? 0) })); let met = !!key; this.put({ st: 'wait', msg: key ? 'Going back to the match…' : 'Connecting…', room: null })
    l.at = () => { if (this.m?.w && !this.m.wait) return this.m.n; const s = this.kept(); return s ? s.n : null }
    Object.assign(l.on, {
      welcome: () => { met = true; this.put({ st: 'on', msg: '' }); then?.(l); then = null },
      room: (m) => { box.set(SEAT, m.key); this.put({ msg: '' }) },
      state: (m) => { this.put({ st: 'room', room: m, msg: '' }); if (!m.playing) box.set(STATE, null) },
      no: (m) => this.put({ msg: WHY[m.why] ?? 'That did not work' }), lost: () => { box.set(SEAT, null); box.set(STATE, null); this.shut(); this.put({ st: 'off', room: null, msg: 'That match is over' }) },
      gone: (m) => { box.set(SEAT, null); this.put({ st: 'on', room: null, msg: WHY[m.why] ?? '' }); if (this.m) { this.m = null; g.leave() } },
      hiccup: (n) => { if (!met && n > 2) { this.shut(); this.put({ st: 'off', msg: 'No connection. Online play needs the game’s own server: start it with “npm start”.' }) } else this.put({ msg: 'Connection lost. Trying again…' }) }, down: () => { this.shut(); this.put({ st: 'off', room: null, msg: 'The connection is gone' }); if (g.match?.kind === 'net') g.leave() },
      go: (m) => this.go(m), u: (m) => { const q = this.m; if (!q) return; q.turn(m.n, m.c); if (document.hidden && q.w) { q.advance(0.1, 60); q.trim() } },
      log: (m) => { this.m?.missed(m); this.put({ msg: '' }) }, snap: (m) => this.m?.piece(m), need: () => this.m?.need(), drift: () => g.note('The matches drifted apart: fetching the right state'),
    })
  }
  kept() { try { return JSON.parse(box.get(STATE)) } catch { return null } }
  stash() { const m = this.m; if (!m?.w || m.wait || m.w.s.over) return; while (m.half) if (!m.one()) return; box.set(STATE, JSON.stringify({ n: m.n, s: pack(m.w.save()) })) }
  go(m) {
    const g = this.g; if (this.m && !this.fresh) { this.m.begin(m); return } this.fresh = false
    const k = m.at > 0 ? this.kept() : null, q = (this.m = new NetMatch(this.line, m, k ? { n: k.n, s: unpack(k.s) } : null)); box.set(STATE, null)
    const show = () => { if (this.m !== q) return; if (g.match === q) { g.scene.load(q.w); g.map.setup(q.w); g.view.team = q.me; g.view.ally = q.w.s.teams[q.me].ally; g.sel.clear(); return } const S = q.w.s; this.put({ msg: '' }); g.start(q, { me: q.me }); if (S.mode.k === 'survival') g.homestead(this.winterId ?? `r${this.g.store.get().net?.room?.code ?? ''}${S.seed.toString(36)}`) }
    q.onWorld = show; if (q.w) show(); else g.store.set({ busy: '' }); this.told = false
  }
  // once a frame
  frame() { const m = this.m; if (!m || this.g.match !== m) return; if (m.w.s.over && !this.told) { this.told = true; this.fresh = true; this.line?.tell({ t: 'done', n: m.n }) } const n = this.g.store.get().net, msg = !this.line?.ready ? 'Connection lost. Trying again…' : m.wait ? 'Fetching the match…' : m.behind > 60 ? `Catching up: ${Math.round(m.behind / 10)} s` : m.stall > 1.2 && !m.w.s.over ? 'Waiting for the server…' : ''; if (n && n.msg !== msg) this.put({ msg }) }
  // ---- what the room page asks for
  host() { const f = (l) => l.tell({ t: 'host' }); if (this.line?.ready) f(this.line); else this.open(f) }
  join(code) { const f = (l) => l.tell({ t: 'join', code }); if (this.line?.ready) f(this.line); else this.open(f) }
  me(p) { this.line?.tell({ t: 'me', ...p }) }
  move(to) { this.line?.tell({ t: 'move', to }) }
  setup(set, id = null) { this.winterId = id; this.line?.tell({ t: 'setup', set }) }
  start(set) { const l = this.line; if (!set.load || !this.winterId) { this.winterId = null; return l.tell({ t: 'start', of: 0 }) } const t = winterCode(this.winterId); l.tell({ t: 'start', of: Math.ceil(t.length / 16000) }); l.pieces(t, { n: 0 }) }
  // out of the match: for good while it runs, only back to the room once it is decided
  quit(over) { this.m = null; this.fresh = false; if (!over) { this.line?.leave(); box.set(SEAT, null); box.set(STATE, null); this.put({ st: this.line?.ready ? 'on' : 'off', room: null, msg: '' }) } }
  leave() { this.quit(false) }
  shut() { this.line?.close(); this.line = null }
}
