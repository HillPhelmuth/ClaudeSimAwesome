// One end of the wire: keeps time with the server and turns sparse snapshots into smooth motion. No drawing here, so tests can use it.
import { BOTS, HZ, STATE, TRACKS, clean, packBots, packState, readBinary } from './protocol.js'
import { N, arc } from '../sim/state.js'
import { clamp, damp } from '../sim/noise.js'

const now = () => performance.now()
export class Link {
  // lag and loss pretend the network is worse than it is, for testing
  constructor(url, { lag = 0, jitter = 0, loss = 0, Socket = globalThis.WebSocket } = {}) { this.url = url; this.o = { lag, jitter, loss, Socket }; this.on = {}; this.tracks = new Map(); this.id = 0; this.host = 0; this.skew = 0; this.rtts = []; this.due = 0; this.pingT = 0; this.ready = false; this.delay = 0.14 }
  get server() { return now() + this.skew } // server clock, ms
  open(me) { this.me = me; const s = (this.s = new this.o.Socket(this.url)); s.binaryType = 'arraybuffer'; s.onopen = () => { this.ping(); this.msg({ t: 'hello', ...me }) }; s.onclose = () => { const was = this.ready; this.ready = false; this.on.close?.(was) }; s.onerror = () => {}; s.onmessage = (e) => { const f = () => this.take(e.data), { lag, jitter, loss } = this.o; if (typeof e.data !== 'string' && Math.random() < loss) return; if (lag || jitter) setTimeout(f, lag / 2 + Math.random() * jitter); else f() } }
  put(d, solid = true) { if (this.s?.readyState !== 1 || this.s.bufferedAmount > 2e5) return; const { lag, loss } = this.o; if (!solid && Math.random() < loss) return; if (lag) setTimeout(() => this.s?.readyState === 1 && this.s.send(d), lag / 2); else this.s.send(d) }
  msg(o) { this.put(JSON.stringify(o)) }
  ping() { this.msg({ t: 'ping', a: now() }) }
  take(d) {
    if (typeof d !== 'string') { const id = new Uint8Array(d, 0, 1)[0], m = readBinary(d, 1); if (!m) return; if (m.type === STATE) this.snap(id, m.t, m.s); else if (m.type === BOTS) { if (id === this.host) for (const [b, s] of m.list) this.snap(b, m.t, s) } else if (m.type === TRACKS) this.on.tracks?.(m.list); return }
    let m; try { m = JSON.parse(d) } catch { return } if (m.t === 'pong') { const r = now() - m.a; this.rtts.push([r, m.s + r / 2 - now()]); if (this.rtts.length > 9) this.rtts.shift(); const b = this.rtts.reduce((a, q) => (q[0] < a[0] ? q : a)); this.rtt = b[0]; this.skew = b[1]; return } // the quickest round trip gives the truest clock
    if (m.t === 'welcome') { this.id = m.id; this.host = m.host; this.epoch = m.epoch; if (!this.rtts.length) this.skew = m.now - now(); this.ready = true } else if (m.t === 'host') this.host = m.id; else if (m.t === 'leave') this.tracks.delete(m.id); else if (!['join', 'look'].includes(m.t)) { const c = clean(m); if (!c) return; c.id = m.id; m = c } this.on[m.t]?.(m)
  }
  snap(id, t, s) {
    let q = this.tracks.get(id); if (!q) this.tracks.set(id, (q = { L: [], late: 0.03 })); const L = q.L; let i = L.length; while (i && L[i - 1].t >= t) i--; if (L[i]?.t === t) return; L.splice(i, 0, { t, s }); if (L.length > 40) L.shift(); const age = (this.server - t) / 1000; q.late = age > q.late ? damp(q.late, age, 3, 1 / HZ) : damp(q.late, age, 0.4, 1 / HZ)
  }
  // send this rider (and, as host, the locals) at a steady 15 a second
  beat(dt, state, bots = null) { if (!this.ready) return; if ((this.pingT -= dt) < 0) { this.pingT = this.rtts.length < 5 ? 0.25 : 2.5; this.ping() } if ((this.due -= dt) > 0) return; this.due = Math.max(0, this.due + 1 / HZ); const t = this.server; this.put(packState(t, state), false); if (bots?.length) this.put(packBots(t, bots), false) }
  // where that rider was a moment ago; past the newest snapshot they coast briefly on their last velocity
  sample(id, o, at = this.server) {
    const q = this.tracks.get(id); if (!q?.L.length) return false; q.delay = q.delay ? damp(q.delay, clamp(q.late + 1.9 / HZ, 0.1, 0.6), 1.2, 1 / 60) : 0.18; const t = at - q.delay * 1000, L = q.L; let i = L.length - 1; while (i > 0 && L[i].t > t) i--; const a = L[i], b = L[i + 1]; if (b && t >= a.t) { const dt = (b.t - a.t) / 1000, d = Math.hypot(a.s[0] - b.s[0], a.s[2] - b.s[2]); if (d > 12 + dt * 60) o.set(t - a.t < b.t - t ? a.s : b.s); else arc(a.s, 0, b.s, 0, clamp((t - a.t) / (b.t - a.t)), dt, o); return true }
    const s = a.s; for (let k = 0; k < N; k++) o[k] = s[k]; const e = clamp((t - a.t) / 1000, 0, 0.35); for (let k = 0; k < 3; k++) o[k] += s[7 + k] * e; return true
  }
  close() { this.ready = false; this.on = {}; this.s?.close() }
}
