// Puts other people on the mountain. Your own rider is always yours: it is simulated here and everyone else sees a
// slightly delayed copy. Whoever has been here longest also runs the locals for everybody.
import { Link } from './link.js'
import { BOT_ID, MAX_BOTS, packTracks } from './protocol.js'
import { MODES, N, pack } from '../sim/state.js'
import { STRIDE } from '../sim/tracks.js'
import { surface } from '../sim/snow.js'
import { Crew, LOCALS } from '../sim/crew.js'
import { smooth } from '../sim/noise.js'

export class Net {
  constructor(game) { this.g = game; this.people = new Map(); this.bots = new Map(); this.mine = new Float32Array(N); this.tick = 0; this.listT = 0; this.clockT = 0; this.tries = 0; this.status('offline') }
  get ready() { return !!this.link?.ready }
  get live() { return this.ready && this.people.size > 0 }
  get host() { return this.ready && this.link.host === this.link.id }
  status(s) { this.g.ui.set({ net: s }) }
  connect(o) {
    const g = this.g, L = (this.link = new Link(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/net`, o ?? this.o)), on = L.on; this.o = o ?? this.o
    on.welcome = (m) => { this.tries = 0; this.status('online'); g.weather.seed = m.seed; if (this.host) this.world(); else { this.locals(0); this.adopt(m.world); this.sync(0, true) } for (const p of m.players) { const r = this.join(p, true); if (p.marker) this.flag(r, p.marker); if (p.seat) this.sit(r, { ...p.seat, on: true }) } if (m.players.length) g.toast(`${m.players.map((p) => p.name).join(', ')} ${m.players.length > 1 ? 'are' : 'is'} riding here.`) }
    on.join = (m) => { this.join(m); g.paused = false; g.toast(`${m.name} joined the mountain.`); if (this.host) { this.world(); this.share(m.id) } }
    on.look = (m) => { const r = this.people.get(m.id); if (r) { r.info = m; r.goofy = m.goofy; g.dropView(r) } }; on.leave = (m) => { const r = this.people.get(m.id); if (!r) return; this.drop(this.people, m.id); g.toast(`${r.info.name} left.`) }
    on.host = () => { if (this.host) this.inherit() }; on.world = (m) => this.adopt(m); on.wave = (m) => { const r = this.people.get(m.id); if (r) { r.waveT = 1.6; r.events.push({ type: 'whoop', x: r.p[0], y: r.p[1], z: r.p[2], net: 1 }) } }; on.marker = (m) => { const r = this.people.get(m.id); if (r) { this.flag(r, m); g.toast(`${r.info.name} set a marker. Find it on the map.`) } }
    on.seat = (m) => { const r = m.bot ? this.bots.get(m.bot) : this.people.get(m.id); if (r) this.sit(r, m) }; on.slide = (m) => { g.haz.release(m.x, m.z, m.seed, m.power, -1); const e = g.haz.events.at(-1); if (e) e.net = true }
    on.event = (m) => { const r = m.bot ? this.bots.get(m.bot) : this.people.get(m.id); if (r) setTimeout(() => r.events.push({ ...m, type: m.e, net: 1 }), (L.tracks.get(m.bot ?? m.id)?.delay ?? 0.15) * 1000) } // sound and spray arrive with the picture
    on.tracks = (list) => { const T = g.world.tracks; for (const s of list) T.add(...s.slice(0, 8), g.world.time, s[8], s[9], s[10]) }
    on.close = (was) => { if (was) { for (const id of [...this.people.keys()]) this.drop(this.people, id); for (const id of [...this.bots.keys()]) this.drop(this.bots, id); g.shared = null; g.applyOptions(); if (!g.crew.list.length) this.locals(g.opts.crew); g.toast('Lost the connection. Riding on alone.') } this.status('offline'); this.link = null; if (g.alive && this.tries++ < 20) this.again = setTimeout(() => g.alive && !this.link && this.connect(), 8000) }
    L.open(this.me())
  }
  me() { const m = this.g.me; return { name: m.name, outfit: m.outfit, board: m.board, goofy: !!m.goofy } }
  hello() { if (this.ready) this.link.msg({ t: 'hello', ...this.me() }) }
  marker(m) { if (this.ready) this.link.msg({ t: 'marker', x: m.x, z: m.z, yaw: m.yaw }) }
  wave() { if (this.ready) this.link.msg({ t: 'wave' }) }
  world() { if (this.host) this.link.msg({ t: 'world', sky: this.g.opts.sky, day: this.g.opts.day }) }
  slide(x) { if (this.ready) this.link.msg({ t: 'slide', x: x.x, z: x.z, seed: x.seed, power: x.power }) }
  adopt(w) { if (this.host) return; this.g.shared = { sky: w.sky, day: w.day }; this.g.applyOptions() }

  // ------------------------------------------------------------ who is here
  rider(id, info) { const w = this.g.world, r = w.add({ id: 1000 + id, x: 0, z: 0 }); r.remote = true; r.netId = id; r.info = info; r.goofy = !!info.goofy; r.hidden = true; r.buf = new Float32Array(N); r.sample = (b) => b.set(r.buf); return r }
  join(p) { const r = this.rider(p.id, p); this.people.set(p.id, r); this.listT = 0; return r }
  drop(map, id) { const r = map.get(id); map.delete(id); this.link?.tracks.delete(id); if (r) this.g.world.remove(r); this.listT = 0 }
  flag(r, m) { r.marker = { x: m.x, z: m.z, yaw: m.yaw, ux: Math.sin(m.yaw), uz: Math.cos(m.yaw) }; if (this.host) this.g.crew.session(r.marker) }
  sit(r, m) { if (r.seat?.lift === m.lift) { r.seat.chair = m.chair; r.seat.slot = m.slot; return } r.seat = { lift: m.lift, chair: m.chair, slot: m.slot, wait: !m.on, from: [...r.p], t: m.on ? 2 : 0 }; r.setMode('seat'); r.hidden = false }
  // run n locals here; zero when someone else does it
  locals(n) { const g = this.g, w = g.world; if (n > 0 && this.ready && !this.host) return; for (const c of g.crew.list) w.remove(c.r); g.crew.list = []; if (n > 0) g.crew = new Crew(w, n, 3 + Math.floor(w.clock)) }
  inherit() { const was = new Map([...this.bots].map(([id, r]) => [id - BOT_ID, r])), g = this.g; for (const id of [...this.bots.keys()]) this.drop(this.bots, id); g.shared = null; g.applyOptions(); this.locals(g.opts.crew); g.crew.list.forEach((c, i) => { const o = was.get(i); if (!o || o.hidden) return; const L = c.r.brain.plan.line; if (L.some((q) => Math.hypot(q[0] - o.p[0], q[1] - o.p[2]) < 60)) { c.r.spawn(o.p[0], o.p[2], o.yaw, Math.hypot(...o.v)); c.r.brain.set(c.r.brain.plan) } }); this.world() }
  // a newcomer gets the freshest marks in the snow
  share(to) { const T = this.g.world.tracks, n = Math.min(T.n, 6400), all = []; for (let i = n; i > 0; i--) { const k = (T.head - i + T.cap) % T.cap; if (T.d[k * STRIDE + 8] >= 0) all.push(k) } // everyone already has the tracks from before play
    for (let k = 0; k < all.length; k += 1600) this.link.put(packTracks(to, T.d, all.slice(k, k + 1600), STRIDE)) }
  // tell the others about things that make noise or snow fly
  event(x, r) {
    if (!this.live || x.net) return; const i = r.me ? -1 : this.host && r.bot ? this.g.crew.list.findIndex((c) => c.r === r) : -2; if (i === -2 || i >= MAX_BOTS) return; const b = i >= 0 ? { bot: BOT_ID + i } : {}
    if (x.type === 'queue' || x.type === 'skip') { if (r.seat?.lift) this.link.msg({ t: 'seat', lift: r.seat.lift, chair: r.seat.chair, slot: r.seat.slot, on: x.type === 'skip', ...b }); return } if (!['land', 'crash', 'thud', 'rail', 'takeoff', 'hit', 'trick', 'grab'].includes(x.type) || (i >= 0 && !['land', 'crash', 'rail', 'hit'].includes(x.type)) || (x.type === 'land' && x.k < 0.8)) return
    this.link.msg({ t: 'event', e: x.type, x: x.x, y: x.y, z: x.z, k: Math.min(99, Math.max(0, x.k ?? 0)), clean: x.clean ?? 1, soft: Math.min(3, x.soft ?? 0), kind: x.kind ?? '', name: x.name ?? '', ...b })
  }

  // ------------------------------------------------------------ each frame
  update(dt) {
    const L = this.link, g = this.g, w = g.world; if (!L?.ready) return; this.tick++
    if (this.people.size) this.sync(dt); else if ((this.clockT -= dt) < 0) { this.clockT = 1; const c = w.time + w.offset; L.msg({ t: 'clock', c }); L.epoch = L.server - c * 1000 } // alone: the mountain keeps my time, pauses included
    pack(g.player, this.mine); L.beat(dt, this.mine, this.host && this.live ? g.crew.list.slice(0, MAX_BOTS).map((c, i) => [BOT_ID + i, pack(c.r)]) : null)
    if (!this.host) for (const id of L.tracks.keys()) if (id >= BOT_ID && !this.bots.has(id)) this.bots.set(id, this.rider(id, LOCALS[(id - BOT_ID) % LOCALS.length])); for (const m of [this.people, this.bots]) for (const [id, r] of m) this.follow(id, r, dt)
    if ((this.listT -= dt) < 0) { this.listT = 1; g.ui.set({ players: [...this.people].map(([id, r]) => ({ id, name: r.info.name, x: r.p[0], z: r.p[2], host: id === L.host, lift: !!r.seat })), ping: Math.round(L.rtt ?? 0) }) }
  }
  follow(id, r, dt) {
    if (r.waveT > 0) r.waveT -= dt; if (r.seat) { r.hidden = false; r.sat = 1; return } if (!this.link.sample(id, r.buf)) return; const b = r.buf, w = this.g.world; if (b[15] === 5 && r.sat > 0) { r.sat -= dt; b[15] = 0 } r.hidden = false; for (let i = 0; i < 3; i++) { r.p[i] = b[i]; r.v[i] = b[7 + i] } r.mode = MODES[b[15]] ?? 'ground'; const x = b[3], y = b[4], z = b[5], q = b[6]; r.yaw = Math.atan2(2 * (x * z + q * y), 1 - 2 * (x * x + y * y)); r.phi = b[10]; r.sink = b[14]; r.load = b[19]; r.dir = b[24] || 1; r.slipAmt = b[25]; r.ef.E = smooth(0.06, 0.42, Math.abs(r.phi)); r.contact = r.mode === 'crash'; if ((this.tick + id) % 4 === 0) surface(w.terrain, r.p[0], r.p[2], r.p[1], w.env, 0, r.snow); w.mark(r)
  }
  // everyone reads the same clock, so chairs, sun and storms line up
  sync(dt, jump) { const w = this.g.world, L = this.link, want = (L.server - L.epoch) / 1000 - w.time, e = want - w.offset; if (!jump && Math.abs(e) < 0.4) { w.offset += e * Math.min(1, dt * 3); return } const s = this.g.player.seat, l = s?.lift && w.lifts.get(s.lift), at = l && !s.wait ? l.chairS(s.chair, w.time + w.offset) : null; w.offset = want; if (at != null) { let b = 1e9; for (let i = 0; i < l.count; i++) { const d = Math.abs(l.chairS(i, w.time + want) - at); if (d < b) { b = d; s.chair = i } } } }
  close() { clearTimeout(this.again); const l = this.link; this.link = null; l?.close() }
}
