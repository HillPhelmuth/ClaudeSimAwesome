// Online play from "find someone" to "again?": the lobby, both players choosing, the fight itself, rematches and people leaving.
import { KEY, Session } from './session.js'
import { Lobby } from '../net/lobby.js'
import { RING, Rollback, autoDelay } from '../net/rollback.js'
import { byId } from '../data/roster.js'
import { build } from '../data/version.js'
import { STAGE_IDS } from '../render/stages/index.js'
import { RULE } from '../sim/state.js'

export class NetSession extends Session {
  constructor(game, cfg) {
    super(game, cfg); const L = (this.net = cfg.lobby); this.side = L.side; this.t = 0; const o = game.o.delay
    this.rb = new Rollback(this.w, this.side, { id: cfg.n, delay: o === 'auto' ? autoDelay(L.rtt || 60) : o, send: (b) => L.send(b), onDesync: () => { this.broken = true; game.net?.broke() }, onSure: (k, ev, a, b) => { if (k % KEY === 0) this.tape.keys[k / KEY] = this.rb.states[k % RING].slice(); this.tape.push(a, b); this.count(ev) } }); this.rb.rtt = L.rtt || 0; L.on.packet = (b) => this.rb.receive(b); L.say({ k: 'go', n: cfg.n })
  }
  tick() {
    this.t++; if (this.broken) return null; if (!this.go) { if (this.t % 6 === 0) this.rb.packet(); return [] } const r = this.rb.advance(this.g.input.read(0)), S = this.rb; if (this.t % 30 === 0) this.g.ui.set({ link: { rtt: Math.round(S.rtt), delay: S.delay, back: S.stats.back - (this.b0 ?? 0), direct: this.net.direct } }); if (this.t % 60 === 0) this.b0 = S.stats.back
    if (S.stall === 50) this.g.toast(`Waiting for ${this.net.peer?.name ?? 'the other player'}`, 20000); else if (S.stall === 0 && this.held) this.g.toast(null, 1); this.held = S.stall > 50; if (!this.done && r.ev.some((e) => e.type === 'done')) { this.done = true; setTimeout(() => this.finish(), 0) } return r.ev
  }
  dispose() { if (this.net.on) this.net.on.packet = () => {} }
}
const WHY = { missing: 'No room has that code. Check it with your friend.', full: 'That room already has two players.', version: 'You are on different versions of the game. Reload the page on both sides.' }
export class Online {
  constructor(game, test = {}) { this.g = game; this.test = test; this.n = 0; this.set({ st: 'home', msg: '', code: '', peer: null, theirs: false, again: [false, false] }) }
  set(p) { this.g.ui.set({ net: { ...this.g.ui.get().net, ...p } }) }
  connect(then) {
    if (this.L?.ready) return then(); this.L?.close(); const g = this.g, u = new URL('/net', location.href); u.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'; const L = (this.L = new Lobby(u.href, { name: g.o.name, v: build(), relay: !!g.o.relay, ...this.test })); this.set({ st: 'connecting', msg: '' }); const on = L.on
    on.ready = then; on.down = () => { if (this.live) return this.over('lost'); this.L = null; this.set({ st: 'home', msg: 'Could not reach the server. Is the game being served by its own server?' }) }; on.room = (m) => { if (m.side === 0 && !this.fast) this.set({ st: 'hosting', code: m.code }) }; on.queued = () => this.set({ st: 'queued' }); on.no = (m) => this.set({ st: 'home', msg: WHY[m.why] ?? 'That did not work.' })
    on.peer = (p) => { this.set({ st: 'picking', peer: p.name, theirs: false }); this.picks = [null, null]; this.live = true; g.sound.ui('lock'); g.quit('netselect', true); }; on.gone = (why) => this.over(why); on.away = () => this.set({ away: true }); on.back = () => this.set({ away: false }); on.hiccup = () => this.set({ away: true }); on.resumed = () => this.set({ away: false }); on.link = (d) => this.set({ direct: d }); on.say = (d) => this.hear(d)
    L.open()
  }
  host() { this.fast = false; this.connect(() => this.L.tell({ t: 'host', rounds: this.g.o.rounds, time: this.g.o.time })) }
  join(code) { this.fast = false; this.connect(() => this.L.tell({ t: 'join', code })) }
  quick() { this.fast = true; this.connect(() => this.L.tell({ t: 'quick' })) }
  cancel() { this.L?.tell({ t: 'leave' }); this.set({ st: 'home', msg: '', code: '' }) }
  // ---------------------------------------------------------------- choosing
  pick(p) { const L = this.L; if (!L) return; this.picks[L.side] = { id: p.ids[0], pal: p.pals[0] }; L.say({ k: 'pick', ...this.picks[L.side] }); this.set({ st: 'waiting' }); this.g.go('netwait'); this.maybe() }
  maybe() { const L = this.L, [a, b] = this.picks; if (!a || !b || L.side !== 0) return; this.launch(true) }
  launch(card) { const L = this.L, [a, b] = this.picks, m = { k: 'start', ids: [a.id, b.id], pals: [a.pal, a.id === b.id && a.pal === b.pal ? (b.pal + 1) % 4 : b.pal], seed: 1 + Math.floor(Math.random() * 2e9), n: (this.n = (this.n + 1) % 250), stage: STAGE_IDS[Math.floor(Math.random() * STAGE_IDS.length)], rounds: L.rules.rounds, time: L.rules.time, card }; L.say(m); this.begin(m) }
  hear(d) {
    const L = this.L, me = L.side, them = 1 - me; switch (d.k) {
      case 'pick': if (!byId[d.id]) return; this.picks[them] = { id: d.id, pal: d.pal }; this.set({ theirs: true }); this.maybe(); break
      case 'start': if (me === 1 && d.ids.every((i) => byId[i])) this.begin(d); break
      case 'go': { const S = this.g.session; if (S?.net && S.cfg.n === d.n) S.go = true; else this.early = d.n; break }
      case 'again': { const a = [...this.g.ui.get().net.again]; a[them] = true; this.set({ again: a }); this.maybeAgain(a); break }
      case 'reselect': this.choose(); break
      default: break
    }
  }
  begin(m) {
    const g = this.g, L = this.L, names = [0, 1].map((i) => (i === L.side ? L.o.name : L.peer.name)); this.n = m.n; this.set({ st: 'fight', again: [false, false] })
    g.start({ ids: m.ids, pals: m.pals, stage: STAGE_IDS.includes(m.stage) ? m.stage : STAGE_IDS[0], seed: m.seed, rounds: m.rounds, time: m.time || 99, rules: m.time === 0 ? RULE.NOTIME : 0, names, solo: true, mode: 'online', n: m.n, lobby: L, card: m.card ? undefined : false, onDone: (w, S) => this.done(w, S) }, (c) => { const S = new NetSession(g, c); if (this.early === m.n) S.go = true; this.early = null; return S })
  }
  done(w, S) { this.wins ??= [0, 0]; this.wins[w]++; this.g.ui.set({ screen: 'result', paused: false, result: { w, ids: S.cfg.ids, pals: S.cfg.pals, names: S.cfg.names, stats: S.stats, quote: byId[S.cfg.ids[w]].quotes?.[S.cfg.ids[1 - w]] ?? byId[S.cfg.ids[w]].tag, tape: S.tape, net: true, kicker: `${this.wins[0]} : ${this.wins[1]}` } }) }
  // ---------------------------------------------------------------- afterwards
  again() { const a = [...this.g.ui.get().net.again]; if (a[this.L.side]) return; a[this.L.side] = true; this.set({ again: a }); this.L.say({ k: 'again' }); this.maybeAgain(a) }
  maybeAgain(a) { if (a[0] && a[1] && this.L.side === 0) this.launch(false) }
  reselect() { this.L.say({ k: 'reselect' }); this.choose() }
  choose() { this.picks = [null, null]; this.set({ st: 'picking', theirs: false, again: [false, false] }); this.g.quit('netselect', true) }
  over(why) {
    if (!this.live) return; this.live = false; const g = this.g, S = g.session, who = this.g.ui.get().net.peer ?? 'The other player', left = why === 'left' ? `${who} left` : `Lost touch with ${who}`; this.wins = null; g.toast(null, 1)
    if (S?.net && !S.done && S.go) { S.done = true; S.broken = true; const w = S.side; g.ui.set({ screen: 'result', paused: false, result: { w, ids: S.cfg.ids, pals: S.cfg.pals, names: S.cfg.names, stats: S.stats, quote: `${left}, so the match is yours.`, kicker: 'Win by default', net: true, solo: true } }) } else if (g.ui.get().screen !== 'result') g.quit('online', true); else g.ui.set({ result: { ...g.ui.get().result, solo: true } }); this.set({ st: 'home', msg: `${left}.`, code: '', peer: null, away: false })
  }
  broke() { this.live = false; this.L?.leave(); this.g.quit('online', true); this.set({ st: 'home', msg: 'The two games stopped agreeing, so the match was called off. Reload the page on both sides and try again.', code: '', peer: null }) }
  close() { this.live = false; this.L?.close(); this.L = null; this.g.ui.set({ net: null, link: null }) }
}
