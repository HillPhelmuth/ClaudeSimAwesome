// Holds everything together: the 60 Hz clock, the current session, the picture, the sound and what the menus need to know.
import { Engine } from './render/engine.js'
import { FightView } from './render/view.js'
import { headshot } from './render/portrait.js'
import { Sound } from './audio/sound.js'
import { Input } from './input.js'
import { Hud } from './ui/hud.js'
import { TrainHud } from './ui/trainhud.js'
import { pack, store, unpack } from './modes/tape.js'
import { load, makeStore, save } from './ui/store.js'
import { Replay, Session } from './modes/session.js'
import { Brain } from './sim/ai.js'
import { hitBoxes, hurtBoxes } from './sim/hit.js'
import { F, FB, G, PH } from './sim/state.js'
import { IDS, byId } from './data/roster.js'
import { STAGES, STAGE_IDS } from './render/stages/index.js'

const TICK = 1000 / 60, STAGE = (id) => STAGES[id] ?? STAGES[STAGE_IDS[0]]
export const DEFAULTS = { quality: 'high', blood: true, calm: false, rumble: true, safe: false, master: 0.8, sfx: 0.9, music: 0.55, voice: 0.95, crowd: 0.6, name: '', rounds: 2, time: 99, level: 4, touch: 'auto', delay: 'auto', relay: false, showFrames: false }
const pick = (l) => l[Math.floor(Math.random() * l.length)]
export class Game {
  constructor(canvas, hudRoot) {
    this.o = load('options', DEFAULTS); this.ui = makeStore({ screen: 'title', back: null, paused: false, toast: null, net: null, frames: null, touch: false }); this.engine = new Engine(canvas); this.engine.quality(this.o.quality); this.sound = new Sound(); this.input = new Input(); this.hud = new Hud(hudRoot); this.th = new TrainHud(hudRoot); this.input.hooks.add((c) => { const u = this.ui.get(); if (u.screen === 'fight' && !u.paused && !this.session?.paused | !!this.session?.seek) this.session?.key?.(c) }); this.view = new FightView(this.engine, this.sound, this.o); this.view.boxFns = { hurtBoxes, hitBoxes }; this.view.hud = (t, d) => this.call(t, d); this.view.rumble = (k) => this.rumble(k); this.session = null; this.last = 0; this.acc = 0; this.edge = [0, 0]; this.rep = [0, 0]; this.onPad = null; this.perf = { n: 0, ms: 0, worst: 0, fps: 60 }; this.speed = 1
    this.net = null; document.addEventListener('visibilitychange', this.hidden); this.setOptions({}); this.attract(); this.raf = requestAnimationFrame(this.loop)
  }
  setOptions(p) { const q = p.quality && p.quality !== this.o.quality; Object.assign(this.o, p); save('options', this.o); this.sound.levels({ master: this.o.master, sfx: this.o.sfx, music: this.o.music, voice: this.o.voice, crowd: this.o.crowd }); if (q) this.engine.quality(this.o.quality); this.view.options(); document.documentElement.classList.toggle('calm', !!this.o.calm); document.documentElement.classList.toggle('safe', !!this.o.safe); this.ui.set({ opt: { ...this.o } }) }
  // ---------------------------------------------------------------- the clock
  loop = (now) => { this.raf = requestAnimationFrame(this.loop); this.beat(now) }
  // an online fight must keep going when the tab is hidden, and browsers stop the picture clock there
  hidden = () => { const on = document.hidden && this.session?.net; if (on && !this.wk) { this.wk = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),8)'], { type: 'text/javascript' }))); this.wk.onmessage = () => this.beat(performance.now(), true) } else if (!on && this.wk) { this.wk.terminate(); this.wk = null } }
  beat(now, blind = false) {
    const dt = Math.min(120, now - (this.last || now)); this.last = now
    // a display near 60 Hz gets exactly one step per picture; anything else is paced by the clock
    this.acc += Math.abs(dt - TICK) < 2.2 ? TICK : dt; let n = 0; const t0 = performance.now(); while (this.acc >= TICK - 0.01 && n < 6) { this.acc -= TICK; n++; this.frame(); this.input.endFrame() } if (n === 6) this.acc = 0; if (n && !blind) { this.view.draw(now / 1000); const ms = performance.now() - t0, p = this.perf; p.n++; p.ms += (ms - p.ms) * 0.05; p.worst = Math.max(p.worst * 0.995, ms); p.fps += (1000 / Math.max(1, dt) - p.fps) * 0.05 }
  }
  frame() {
    this.pads(); const S = this.session; if (!S) return; this.gate?.(); const ev = S.tick(); if (!ev) return; this.view.tick(S.w, ev); if (!S.quiet) { this.hud.update(S.w); this.heat(S.w); if (S.train) this.th.update(S, !!this.o.safe) }
  }
  heat(w) { const s = w.s, m = this.sound.music; if (s[G.phase] === PH.FIGHT) { const low = Math.min(s[FB(0) + F.hp] / w.c[0].stats.hp, s[FB(1) + F.hp] / w.c[1].stats.hp), last = s[G.w0] === s[G.need] - 1 && s[G.w1] === s[G.need] - 1; m.heat += ((low < 0.3 ? 1 : low < 0.55 ? 0.65 : 0) * 0.85 + (last ? 0.15 : 0) - m.heat) * 0.02 } this.sound.crowd(0.1 + (this.view.stage?.mood ?? 0) * 0.4) }
  jumped() { this.view.fx.clear(); this.view.cut = null; for (const a of this.view.actors) { a.cut = true; a.sw = null } this.view.tick(this.session.w, []); this.hud.cache.clear(); this.hud.update(this.session.w) }
  // menus and the pause key listen here; fights read the devices directly
  pads() {
    const live = this.input.active; if (this.input.start() && live) this.pause(); if (!this.onPad) { this.edge = [2047, 2047]; return } this.input.active = true; for (let p = 0; p < 2; p++) { const v = this.input.read(p), d = v & 15; let hit = v & ~this.edge[p]; if (d && d === (this.edge[p] & 15)) { if (++this.rep[p] > 18) { this.rep[p] = 13; hit |= d } } else this.rep[p] = 0; this.edge[p] = v; if (hit) this.onPad(p, hit) } this.input.active = live
  }
  // ---------------------------------------------------------------- starting and stopping
  // two computers spar behind the menus
  attract() { const a = pick(IDS), b = pick(IDS), seed = 1 + Math.floor(Math.random() * 1e6), c = { ids: [a, b], pals: [0, a === b ? 1 : 0], rounds: 9, time: 99, seed, rules: 32 }; c.ctl = [this.cpu(6, a, seed), this.cpu(6, b, seed + 7)]; const S = new Session(this, { ...c, onDone: () => this.attract() }); S.quiet = true; this.sound.quiet = true; this.view.quiet = true; this.session = S; this.input.active = false; this.hud.show(false); this.view.setup(S.w, c.ids, c.pals, pick(STAGE_IDS)); this.sound.crowd(0) }
  human(p) { return () => this.input.read(p) }
  cpu(level, id, seed) { const b = new Brain(level, seed, byId[id].ai); return (w, i) => b.act(w, i) }
  // cfg: ids, pals, stage, ctl, and whatever Session needs. Shows the versus card first unless told not to.
  start(cfg, make = (c) => new Session(this, c)) {
    this.lastCfg = cfg; this.lastMake = make; const go = () => { const c = { ...cfg, seed: cfg.seed ?? 1 + Math.floor(Math.random() * 1e9) }; if (cfg.build) c.ctl = cfg.build(c); this.sound.quiet = false; this.view.quiet = false; const S = make(c); this.session?.dispose(); this.session = S; this.acc = 0; this.input.solo = cfg.solo ?? true; this.input.active = true; this.view.setup(S.w, c.ids, c.pals, cfg.stage); this.hud.setup({ ...c, rounds: S.train ? 0 : c.rounds ?? 2 }, (id, pal, i) => headshot(id, pal, null, !!c.ghost && i === 1)); this.hud.show(true); this.ui.set({ screen: 'fight', paused: false, card: null, mode: cfg.mode ?? 'versus' }); if (!S.train) { this.th.hide(); this.view.boxes = false } S.ready?.(); this.sound.music.heat = 0; this.sound.music.play(cfg.song ?? STAGE(cfg.stage).theme); if (document.activeElement instanceof HTMLElement) document.activeElement.blur() }
    clearTimeout(this.ct); if (cfg.card === false) go(); else { this.hud.show(false); this.input.active = false; this.ui.set({ screen: 'card', card: cfg }); this.sound.music.stop(0.4); this.sound.ui('lock'); const d = this.sound.say(`name_${cfg.ids[0]}`, { at: 0.25 }); this.sound.say('versus', { cut: false, at: 0.3 + d }); this.sound.say(`name_${cfg.ids[1]}`, { cut: false, at: 0.8 + d }); this.ct = setTimeout(go, 2300); this.skip = () => { clearTimeout(this.ct); this.skip = null; go() } }
  }
  again() { this.start({ ...this.lastCfg, seed: undefined, card: false }, this.lastMake) }
  saveTape(S) { try { store(pack(S)) } catch (e) { console.warn('Could not save the replay', e) } }
  watch(r) { let t; try { t = unpack(r) } catch { this.toast('That replay cannot be played'); return } const c = t.cfg; this.start({ ...c, stage: STAGES[c.stage] ? c.stage : STAGE_IDS[0], card: false, mode: 'replay', names: c.names ?? undefined, label: 'Replay' }, () => new Replay(this, t)) }
  pause(on = !this.ui.get().paused) { const S = this.session; if (S?.leave) { S.leave(); return } if (!S || S.quiet || this.ui.get().screen !== 'fight') return; if (S.net) { this.ui.set({ paused: on }); this.input.active = !on; return } S.paused = on; this.input.active = !on; this.ui.set({ paused: on }); this.sound.ui(on ? 'back' : 'ok') }
  quit(screen = 'menu', keep = false) { clearTimeout(this.ct); if (this.net && !keep) { this.net.close(); this.net = null } this.session?.dispose(); this.session = null; if (/^(menu|select)$/.test(screen)) this.arc = null; this.th.hide(); this.view.boxes = false; this.input.active = false; this.ui.set({ screen, paused: false, card: null, frames: null, link: null }); this.attract(); this.sound.music.heat = 0; this.sound.music.play(/select$/.test(screen) ? 'select' : 'title') }
  go(screen, extra = {}) { this.ui.set({ screen, ...extra }) }
  toast(text, ms = 2600) { this.ui.set({ toast: text }); clearTimeout(this.tt); this.tt = setTimeout(() => this.ui.set({ toast: null }), ms) }
  rumble(k) { if (!this.o.rumble) return; for (const g of this.input.padList()) g.vibrationActuator?.playEffect?.('dual-rumble', { duration: 60 + k * 110, strongMagnitude: Math.min(1, k * 0.8), weakMagnitude: Math.min(1, 0.3 + k * 0.5) }).catch(() => {}) }
  // ---------------------------------------------------------------- calls: what the announcer and the big letters say
  call(type, d) {
    const S = this.session, h = this.hud, s = this.sound; if (!S || S.quiet) return; S.on?.(type, d); const id = (i) => S.cfg.ids[i]
    switch (type) {
      case 'counter': h.call(d.who, 'Counter hit', 'hot'); s.say('counter', { gain: 0.7 }); break
      case 'punish': h.call(d.who, 'Punish', 'warm'); break
      case 'armor': h.call(d.who, 'Armour', 'warm'); break
      case 'parry': h.call(d.who, d.perfect ? 'Perfect parry' : 'Parry', d.perfect ? 'gold' : 'cool'); if (d.perfect) s.say('parry', { gain: 0.85 }); break
      case 'reversal': h.call(d.who, 'Countered', 'gold'); break
      case 'tech': h.call(d.who, 'Throw escape', 'cool'); break
      case 'wall': h.call(1 - d.who, 'Wall bounce', 'warm'); break
      case 'cancel': h.call(d.who, 'Flash Cancel', 'gold'); break
      case 'break': h.call(d.who, 'Flash Break', 'pink'); s.say('break', { gain: 0.9 }); break
      case 'super': h.call(d.who, d.name, d.big ? 'gold big' : 'hot big'); if (d.big) s.say('super', { gain: 0.8, at: 0.45 }); break
      case 'ready': if (S.cfg.rules & 1) break; if (S.cfg.rounds === 1) { h.shout(S.cfg.opener ?? 'Ready', 'round', 1000); break } { const n = d.final ? 'Final round' : `Round ${d.round + 1}`; h.shout(n, 'round', 1000); s.say(d.final ? 'final' : `round${Math.min(5, d.round + 1)}`) } break
      case 'fight': if (S.cfg.rules & 1) break; h.shout('Fight!', 'fight', 700); s.say('fight'); s.bell(); break
      case 'ko': if (d.perfect && !d.double) s.say('perfect', { cut: false, at: 1.25 }); h.shout(d.double ? 'Double K.O.' : 'K.O.', 'ko', 1900, d.perfect ? 'Perfect' : ''); s.say(d.double ? 'double' : 'ko', { at: 0.15 }); break
      case 'timeup': h.shout('Time', 'round', 1500); s.say('time'); break
      case 'win': if (d.w === 2) { h.shout('Draw', 'round', 1500); s.say('draw'); break } h.shout(`${S.cfg.names?.[d.w] ?? byId[id(d.w)].name} wins`, 'win', 2100); s.say(`name_${id(d.w)}`); s.say('wins', { cut: false, at: 0.62 }); if (s.live) s.cheer(1.2); break
      default: break
    }
  }
  dispose() { cancelAnimationFrame(this.raf); document.removeEventListener('visibilitychange', this.hidden); this.wk?.terminate(); this.net?.close(); clearTimeout(this.ct); this.session?.dispose(); this.input.dispose(); this.sound.dispose(); this.view.dispose(); this.engine.dispose() }
}
export { STAGES, STAGE_IDS }
