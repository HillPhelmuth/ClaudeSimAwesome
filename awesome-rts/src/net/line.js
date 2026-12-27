// Our end of the connection. It reconnects by itself and can pretend the network is worse than it is, for testing.
import { LIMITS } from './protocol.js'

const now = () => performance.now()
export class Line {
  constructor(url, { name = '', v = 'dev', key = null, lag = 0, jitter = 0, Socket = globalThis.WebSocket } = {}) { this.url = url; this.o = { name, v, lag, jitter, Socket }; this.on = {}; this.key = key; this.at = null; this.rtt = 0; this.tries = 0; this.closed = false; this.due = [0, 0]; this.held = [[], []]; this.open() }
  open() {
    const s = (this.s = new this.o.Socket(this.url)); s.onopen = () => { if (this.s !== s) return; if (this.key) this.raw({ t: 'resume', key: this.key, at: this.at?.() ?? null }); else this.raw({ t: 'hello', name: this.o.name, v: this.o.v }); this.ping() }; s.onerror = () => {}
    s.onmessage = (e) => this.later(1, () => { if (this.s === s && !this.closed) this.take(e.data) })
    s.onclose = () => { if (this.closed || this.s !== s) return; this.ready = false; if (this.tries++ < 40) { this.on.hiccup?.(this.tries); this.rt = setTimeout(() => this.open(), Math.min(4000, 150 * this.tries)) } else this.on.down?.() }
    clearInterval(this.pt); this.pt = setInterval(() => this.ping(), 3000)
  }
  // messages stay in order, whatever the pretended delay
  later(way, f) { const { lag, jitter } = this.o; if (!lag && !jitter) return f(); const t = Math.max(this.due[way], now() + lag / 2 + Math.random() * jitter); this.due[way] = t; const q = this.held[way]; q.push(f); setTimeout(() => q.shift()(), t - now()) }
  raw(m) { const s = this.s, t = JSON.stringify(m); this.later(0, () => { if (s.readyState === 1) s.send(t) }) }
  tell(m) { if (this.s?.readyState === 1) this.raw(m) }
  ping() { this.tell({ t: 'ping', a: Math.round(now()) }) }
  take(d) {
    let m; try { m = JSON.parse(d) } catch { return } if (!m || typeof m !== 'object') return; this.tries = 0
    if (m.t === 'pong') { const r = now() - m.a; if (r >= 0 && r < 2e4) this.rtt = this.rtt ? this.rtt * 0.7 + r * 0.3 : r; return }
    if (m.t === 'welcome') this.ready = true; if (m.t === 'room') { this.key = m.key; this.ready = true } if (m.t === 'lost' || m.t === 'gone') this.key = null
    this.on[m.t]?.(m); this.on.any?.(m)
  }
  // a long text in pieces the server lets through
  pieces(text, more) { const of = Math.ceil(text.length / LIMITS.chunk); for (let i = 0; i < of; i++) this.tell({ t: 'snap', ...more, i, of, d: text.slice(i * LIMITS.chunk, (i + 1) * LIMITS.chunk) }); return of }
  leave() { this.tell({ t: 'leave' }); this.key = null }
  close() { this.closed = true; clearInterval(this.pt); clearTimeout(this.rt); this.on = {}; const s = this.s; if (s?.readyState === 1) setTimeout(() => s.close(), 60 + this.o.lag); else s?.close?.() }
}
