// The race display. Plain elements updated in place, because it changes every frame.
import { clamp, smooth } from '../sim/noise.js'
import { lapText } from '../sim/race.js'

const el = (tag, cls, parent, html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; parent?.append(e); return e }
const arc = (r, a0, a1) => { const p = (a) => [100 + r * Math.cos(a), 100 + r * Math.sin(a)], [x0, y0] = p(a0), [x1, y1] = p(a1); return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}` }
const A0 = Math.PI * 0.78, A1 = Math.PI * 2.02
const heat = (t, best) => { const k = (t - best) / 45; return k < 0 ? `color-mix(in oklab, #57b6ff ${Math.round(clamp(-k * 1.3) * 100)}%, #7fe08a)` : `color-mix(in oklab, #ff4a2b ${Math.round(clamp(k * 1.2) * 100)}%, #7fe08a)` }

export class Hud {
  constructor(root) {
    this.root = el('div', 'hud', root); const R = this.root, q = (s) => R.querySelector(s); R.innerHTML = `
      <div class="h-tl"><div class="h-pos"><b>1</b><i></i></div><div class="h-lap"></div></div>
      <div class="h-times"><div><span>Lap</span><b class="now"></b><em class="delta"></em></div><div><span>Last</span><b class="last"></b></div><div><span>Best</span><b class="best"></b></div></div>
      <ol class="h-board"></ol>
      <canvas class="h-map" width="360" height="360"></canvas>
      <div class="h-brake">BRAKE</div><div class="h-msg"></div><div class="h-lights">${'<i></i>'.repeat(5)}</div>
      <div class="h-near"><i class="l"></i><i class="r"></i></div>
      <div class="h-dash"><svg viewBox="0 0 200 150"><path class="ring" d="${arc(84, A0, A1)}"/><path class="hot"/><path class="rev" d="${arc(84, A0, A1)}"/><g class="nums"></g><text class="gear" x="100" y="112">N</text><text class="speed" x="100" y="141">0</text></svg>
        <div class="h-side"><div class="bar thr"><i></i></div><div class="bar brk"><i></i></div></div>
        <div class="h-tyres">${[0, 1, 2, 3].map(() => '<div><i></i><span></span></div>').join('')}</div><div class="h-tags"></div></div>`
    this.e = { pos: q('.h-pos b'), of: q('.h-pos i'), lap: q('.h-lap'), now: q('.now'), last: q('.last'), best: q('.best'), delta: q('.delta'), board: q('.h-board'), map: q('.h-map'), msg: q('.h-msg'), brake: q('.h-brake'), lights: q('.h-lights'), near: q('.h-near'), rev: q('.rev'), hot: q('.hot'), nums: q('.nums'), gear: q('.gear'), speed: q('.speed'), thr: q('.thr i'), brk: q('.brk i'), tyres: [...R.querySelectorAll('.h-tyres div')], tags: q('.h-tags'), times: q('.h-times'), tl: q('.h-tl'), dash: q('.h-dash') }
    this.len = this.e.rev.getTotalLength?.() || 300; this.text = new Map(); this.t = 0; this.show(false)
  }
  show(on) { this.root.hidden = !on }
  set(e, v) { if (this.text.get(e) !== v) { this.text.set(e, v); e.textContent = v } }
  begin(race, units) {
    this.race = race; this.units = units; this.ref = null; this.trace = []; const S = race.player.spec, red = S.engine.red, top = Math.ceil((red + 600) / 1000) * 1000; this.top = top; const a = (r) => A0 + (A1 - A0) * (r / top); this.e.hot.setAttribute('d', arc(84, a(red * 0.955), A1)); this.e.nums.innerHTML = Array.from({ length: top / 1000 + 1 }, (_, i) => `<text x="${(100 + 69 * Math.cos(a(i * 1000))).toFixed(1)}" y="${(103 + 69 * Math.sin(a(i * 1000))).toFixed(1)}">${i}</text>`).join('')
    this.e.board.innerHTML = ''; this.rows = race.cars.length > 1 ? race.cars.map(() => el('li', '', this.e.board, '<b></b><span></span><em></em>')) : []; this.e.pos.parentElement.hidden = race.cars.length < 2; this.e.msg.textContent = ''; this.due = false; this.dueT = -9; this.plan(race.track)
  }
  // the circuit outline, drawn once
  plan(T) {
    const c = document.createElement('canvas'), L = T.a.line; c.width = c.height = 360; const g = c.getContext('2d'); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < T.n; i += 5) { x0 = Math.min(x0, L[i * 4]); x1 = Math.max(x1, L[i * 4]); z0 = Math.min(z0, L[i * 4 + 1]); z1 = Math.max(z1, L[i * 4 + 1]) }
    const k = 300 / Math.max(x1 - x0, z1 - z0), ox = 180 - ((x0 + x1) / 2) * k, oz = 180 - ((z0 + z1) / 2) * k; this.at = (x, z) => [ox + x * k, oz + z * k]; g.lineJoin = g.lineCap = 'round'; const path = (w, s) => { g.beginPath(); for (let i = 0; i <= T.n; i += 4) { const j = Math.min(i, T.n - 1) * 4, [a, b] = this.at(L[j], L[j + 1]); if (i) g.lineTo(a, b); else g.moveTo(a, b) } if (T.loop) g.closePath(); g.lineWidth = w; g.strokeStyle = s; g.stroke() }; path(13, 'rgba(6,8,11,.55)'); path(5, '#ece7da')
    const p = T.point(T.loop ? T.start : T.n - 130, 0), f = T.frame(T.loop ? T.start : T.n - 130), [a, b] = this.at(p[0], p[2]); g.strokeStyle = '#ff5a2c'; g.lineWidth = 5; g.beginPath(); g.moveTo(a - f.nx * 11, b - f.nz * 11); g.lineTo(a + f.nx * 11, b + f.nz * 11); g.stroke(); this.base = c
  }
  say(text, sec = 2.6, kind = '') { this.e.msg.textContent = text; this.e.msg.className = `h-msg on ${kind}`; this.msgT = sec }
  event(e, race) {
    const p = race.player; if (e.k === 'lap') { const l = p.laps.at(-1); if (l.ok && (!this.ref || e.best)) this.ref = this.trace; this.trace = []; this.say(l.ok ? `${lapText(l.t)}${e.best && p.laps.length > 1 ? '  best lap' : ''}` : `${lapText(l.t)}  not counted`, 3.2, e.best ? 'good' : '') } else if (e.k === 'finish') this.say(`P${p.rank}`, 5, 'big'); else if (e.k === 'puncture') this.say('Puncture', 3, 'bad'); else if (e.k === 'blow') this.say('Engine gone', 5, 'bad'); else if (e.k === 'turbo') this.say('Turbo damaged', 3, 'bad'); else if (e.k === 'panel') this.say(`Lost ${{ hood: 'the bonnet', rear: 'the engine cover', doorL: 'the left door', doorR: 'the right door' }[e.name]}`, 3, 'bad'); else if (e.k === 'wheel') this.say('Wheel lost', 4, 'bad'); else if (e.k === 'refuse') this.say('Too fast for that gear', 1.2)
  }
  update(dt, S = {}) {
    const race = this.race, E = this.e; if (!race) return; const c = race.player, sp = c.spec, mph = this.units === 'mph'; this.t += dt; if (this.msgT > 0 && (this.msgT -= dt) <= 0) E.msg.className = 'h-msg'
    const k = clamp(c.rpm / this.top); E.rev.style.strokeDasharray = `${(k * this.len).toFixed(1)} 999`; E.rev.classList.toggle('red', c.rpm > sp.engine.red * 0.955 && this.t % 0.12 < 0.07); this.set(E.gear, c.gear === 0 ? 'N' : c.gear < 0 ? 'R' : String(c.gear)); this.set(E.speed, `${Math.round(c.speed * (mph ? 2.23694 : 3.6))} ${mph ? 'mph' : 'km/h'}`); E.thr.style.transform = `scaleY(${c.input.throttle.toFixed(2)})`; E.brk.style.transform = `scaleY(${c.input.brake.toFixed(2)})`
    // the sign that stands in for brake help: at least 0.4 s so it can be read, dimmed while the pedal is already down
    const due = !!c.brakeWarn && !c.auto && !c.finish; if (due && !this.due) this.dueT = this.t; this.due = due; const sign = due || this.t - (this.dueT ?? -9) < 0.4 ? (c.input.brake > 0.3 ? 'h-brake on held' : 'h-brake on') : 'h-brake'; if (sign !== this.sign) E.brake.className = this.sign = sign
    // countdown lamps: five on, then out
    const n = race.countdown > 0 ? clamp(Math.floor(5.6 - race.countdown), 0, 5) : 0; if (n !== this.ln) { this.ln = n;[...E.lights.children].forEach((d, i) => d.classList.toggle('on', i < n)); E.lights.classList.toggle('show', race.countdown > 0) }
    const now = c.begun ? race.time - c.lapAt : 0; this.set(E.now, c.begun ? lapText(now) : '–:––.–––'); E.now.classList.toggle('void', !c.valid && race.track.loop)
    // gap to the best lap so far, by distance
    const L = race.track.loop ? race.track.n : race.end(), at = Math.floor((c.run - c.lap * L) / 10); if (c.begun && at >= 0 && this.trace[at] === undefined) { this.trace[at] = now; if (this.ref?.[at] !== undefined) { const d = now - this.ref[at]; this.set(E.delta, `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(2)}`); E.delta.className = `delta ${d > 0 ? 'slow' : 'fast'}` } }
    if ((this.slow = (this.slow ?? 0) - dt) > 0) return; this.slow = 0.1
    this.set(E.pos, `${c.rank}`); this.set(E.of, `/${race.cars.length}`); this.set(E.lap, race.track.loop ? (race.mode === 'race' ? `Lap ${Math.min(race.laps, c.lap + 1)} of ${race.laps}` : `Lap ${c.lap + 1}`) : `${(clamp(c.run / L) * 100).toFixed(0)}% of ${(L / 1000).toFixed(1)} km`); this.set(E.last, lapText(c.last)); this.set(E.best, lapText(c.best)); E.last.classList.toggle('void', c.lastOk === false)
    race.order.forEach((o, i) => { const r = this.rows[i]; if (!r) return; this.set(r.children[0], String(i + 1)); this.set(r.children[1], o.name); this.set(r.children[2], o.out ? 'out' : i === 0 ? '' : `+${Math.min(99, o.toLead).toFixed(1)}`); r.className = o === c ? 'me' : o.out ? 'out' : '' })
    c.wheels.forEach((w, i) => { const d = E.tyres[i], T = w.temp * 0.5 + w.core * 0.5; d.style.setProperty('--c', w.press < 0.7 ? '#ff2d2d' : heat(T, sp.tyre.best)); d.firstChild.style.transform = `scaleY(${(1 - w.wear).toFixed(2)})`; this.set(d.lastChild, String(Math.round(T))) })
    const D = c.damage, tags = []; if (c.assist.tc && c.tcCut < 0.93 && c.input.throttle > 0.3) tags.push(['TC', 'a']); if (c.wheels.some((w) => w.abs < 0.97) && c.input.brake > 0.1) tags.push(['ABS', 'a']); if (c.escOn) tags.push(['ESC', 'a']); if (c.helpBrake > 0.12) tags.push([`Brake help${S.aid ? ` (${S.aid})` : ''}`, 'a']); if (S.lights) tags.push(['Lights', '']); if (D.temp > 108) tags.push([`Water ${Math.round(D.temp)}°`, 'b']); if (D.engine > 0.3) tags.push(['Engine', 'b']); if (D.gearbox > 0.4) tags.push(['Gearbox', 'b']); if (D.toe.some((t) => Math.abs(t) > 0.03)) tags.push(['Steering bent', 'b']); if (D.turbo < 0.8) tags.push(['Turbo', 'b']); if (c.wheels.some((w) => w.plane > 0.4)) tags.push(['Aquaplaning', 'w']); const html = tags.map(([t, k]) => `<span class="${k}">${t}</span>`).join(''); if (html !== this.tagHtml) { this.tagHtml = html; E.tags.innerHTML = html }
    // a car alongside
    let l = 0, r = 0; for (const o of race.cars) { if (o === c) continue; const g = race.gap(o.s, c.s), d = o.d - c.d; if (Math.abs(g) < 6.5 && Math.abs(d) < 4.5) { const v = 1 - smooth(4, 6.5, Math.abs(g)); if (d > 0) l = Math.max(l, v); else r = Math.max(r, v) } } E.near.children[0].style.opacity = l; E.near.children[1].style.opacity = r
    const g = E.map.getContext('2d'); g.clearRect(0, 0, 360, 360); g.drawImage(this.base, 0, 0); for (const o of [...race.order].reverse()) { const [x, z] = this.at(o.p[0], o.p[2]); g.beginPath(); g.arc(x, z, o === c ? 10 : 7, 0, 7); g.fillStyle = o === c ? '#ff5a2c' : o.out ? '#5b626c' : '#9fc6ff'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#0a0d11'; g.stroke() }
  }
}
