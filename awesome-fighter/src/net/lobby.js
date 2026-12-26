// Our end of the line to the server and, once two players have met, to each other. No drawing in here, so tests can use it.
import { clean, cleanName, packInputs, readInputs } from './protocol.js'

const now = () => performance.now()
export class Lobby {
  // lag, jitter and loss pretend the network is worse than it is, for testing
  constructor(url, { name = '', v = 'dev', relay = false, lag = 0, jitter = 0, loss = 0, Socket = globalThis.WebSocket, RTC = globalThis.RTCPeerConnection } = {}) { this.url = url; this.o = { name: cleanName(name), v, relay, lag, jitter, loss, Socket, RTC }; this.on = {}; this.side = -1; this.code = ''; this.key = null; this.ready = false; this.closed = false; this.direct = false; this.rtt = 0; this.peer = null; this.queue = []; this.tries = 0 }
  open() {
    const s = (this.s = new this.o.Socket(this.url)); s.binaryType = 'arraybuffer'; s.onopen = () => { if (this.key) s.send(JSON.stringify({ t: 'resume', key: this.key })); else this.tell({ t: 'hello', name: this.o.name, v: this.o.v, relay: this.o.relay }); this.ping() }; s.onerror = () => {}
    s.onclose = () => { if (this.closed || this.s !== s) return; this.ready = false; if (this.key && this.tries++ < 12) { this.on.hiccup?.(); this.rt = setTimeout(() => this.open(), this.tries === 1 ? 120 : this.tries * 300) } else this.on.down?.() }; s.onmessage = (e) => this.take(e.data); clearInterval(this.pt); let n = 0; this.pt = setInterval(() => { this.probe(); if (n++ % 8 === 0) this.ping() }, 250); this.pt.unref?.(); return this
  }
  ping() { this.tell({ t: 'ping', a: now() }) }
  tell(m) { if (this.s?.readyState === 1) this.s.send(JSON.stringify(m)); else if (m.t === 'say') this.queue.push(m) }
  say(d) { this.tell({ t: 'say', d }) }
  take(d) {
    if (typeof d !== 'string') { this.packet(d); return } let m; try { m = JSON.parse(d) } catch { return } if (!m || typeof m !== 'object') return
    switch (m.t) {
      case 'pong': { const r = now() - m.a; if (r >= 0 && r < 1e4) this.srvRtt = this.srvRtt ? Math.min(r, this.srvRtt * 0.7 + r * 0.3) : r; break }
      case 'welcome': this.ice = Array.isArray(m.ice) ? m.ice : []; this.ready = true; this.on.ready?.(); break
      case 'resumed': this.ready = true; this.tries = 0; for (const q of this.queue.splice(0)) this.tell(q); this.on.resumed?.(); break
      case 'lost': this.key = null; this.on.gone?.('lost'); break
      case 'room': this.code = m.code; this.side = m.side === 1 ? 1 : 0; this.key = m.key; this.rules = { rounds: m.rounds, time: m.time }; this.on.room?.(m); break
      case 'peer': this.peer = { name: cleanName(m.name) }; this.relayOnly = m.relay === true || this.o.relay || !this.o.RTC; if (!this.relayOnly) this.dial(); this.on.peer?.(this.peer); break
      case 'gone': this.hang(); this.key = null; this.peer = null; this.on.gone?.(m.why); break
      case 'sig': case 'say': { const c = clean(m); if (c?.t === 'sig') this.signal(c.d); else if (c) this.on.say?.(c.d); break }
      case 'queued': case 'no': case 'away': case 'back': this.on[m.t]?.(m); break
      default: break
    }
  }
  // ---------------------------------------------------------------- straight to the other player
  dial() {
    const pc = (this.pc = new this.o.RTC({ iceServers: this.ice ?? [] })), ch = (this.ch = pc.createDataChannel('fight', { ordered: false, maxRetransmits: 0, negotiated: true, id: 7 })); ch.binaryType = 'arraybuffer'; this.held = []
    ch.onopen = () => { if (this.ch !== ch) return; this.direct = true; this.on.link?.(true) }; ch.onclose = () => { if (this.ch === ch) { this.direct = false; this.on.link?.(false) } }; ch.onmessage = (e) => { if (typeof e.data !== 'string') this.packet(e.data) }
    pc.onicecandidate = (e) => { if (e.candidate?.candidate) this.tell({ t: 'sig', d: { candidate: e.candidate.candidate, sdpMid: e.candidate.sdpMid, sdpMLineIndex: e.candidate.sdpMLineIndex } }) }; pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') { this.direct = false; this.on.link?.(false) } }
    if (this.side === 0) pc.createOffer().then((o) => pc.setLocalDescription(o)).then(() => this.tell({ t: 'sig', d: { type: 'offer', sdp: pc.localDescription.sdp } })).catch(() => {})
  }
  async signal(d) { const pc = this.pc; if (!pc) return; try { if (d.sdp) { await pc.setRemoteDescription(d); for (const c of this.held.splice(0)) await pc.addIceCandidate(c); if (d.type === 'offer') { await pc.setLocalDescription(await pc.createAnswer()); this.tell({ t: 'sig', d: { type: 'answer', sdp: pc.localDescription.sdp } }) } } else if (pc.remoteDescription) await pc.addIceCandidate(d); else this.held.push(d) } catch { /* a candidate we cannot use */ } }
  // fight packets: direct when we can, through the server when we cannot
  send(b) { const { lag, jitter, loss } = this.o; if (loss && Math.random() < loss) return; const go = () => { if (this.direct && this.ch?.readyState === 'open') { try { this.ch.send(b); return } catch { /* fall through to the server */ } } if (this.s?.readyState === 1 && this.s.bufferedAmount < 5e4) this.s.send(b) }; if (lag || jitter) setTimeout(go, lag / 2 + Math.random() * jitter); else go() }
  // before and between fights, small empty packets measure the trip along the same route the fight will take
  probe() { if (!this.peer) return; const t = Math.round(now()); this.send(packInputs({ id: 255, f: 0, ack: 0, first: 0, inputs: [], adv: 0, hf: 0, hash: 0, ts: (t & 0xffff) || 1, echo: this.pseen ? (this.pseen + t - this.pat) & 0xffff || 1 : 0 })) }
  packet(b) { const u = b instanceof ArrayBuffer ? new Uint8Array(b) : b; if (u[1] !== 255) { this.on.packet?.(b); return } const p = readInputs(b); if (!p) return; const t = Math.round(now()); this.pseen = p.ts; this.pat = t; if (p.echo) { const r = ((t & 0xffff) - p.echo) & 0xffff; if (r < 4000) this.rtt = this.rtt ? this.rtt * 0.7 + r * 0.3 : r } }
  hang() { this.direct = false; const { ch, pc } = this; this.ch = this.pc = null; ch?.close(); pc?.close() }
  leave() { this.tell({ t: 'leave' }); this.hang(); this.key = null; this.peer = null; this.code = ''; this.side = -1 }
  close() { this.closed = true; clearInterval(this.pt); clearTimeout(this.rt); if (this.s?.readyState === 1) this.tell({ t: 'leave' }); this.hang(); this.on = {}; this.s?.close() }
}
