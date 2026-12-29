import { useEffect, useMemo, useRef, useState } from 'react'
import { keyName, PAD } from '../input.js'
import { RESTS } from '../sim/shooter.js'
import { SCOPES } from '../sim/arms.js'
import Chart from './Chart.jsx'
import { Orders } from './Briefing.jsx'
import { lessonOf } from './lessons.js'

const STANCE = { prone: 'Lying down', sit: 'Sitting', kneel: 'Kneeling', stand: 'Standing' }, DOING = { drone: 'Unpacking the quadcopter', tripod: 'Setting up the tripod', plants: 'Tying in plants', dress: 'Dressing the wound' }, WAY = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
// an instruction with its keys: "Press {prone} to lie down"
export function Keys({ game, text }) { const pad = game.input.usingPad; return text.split(/\{(\w+)\}/).map((t, i) => (i % 2 ? <kbd key={i}>{pad ? (PAD[t] ?? keyName(game.input.binds[t]?.[0])) : keyName(game.input.binds[t]?.[0])}</kbd> : t)) }
const far = (m) => { const k = m < 100 ? 5 : m < 400 ? 25 : m < 1000 ? 50 : 100; return m > 1900 ? '∞' : String(Math.round(m / k) * k) }

export default function Hud({ game, panel, quiet }) {
  const root = useRef(null), [lesson, setLesson] = useState(null)
  useEffect(() => { const E = {}; for (const n of root.current.querySelectorAll('[data-k]')) E[n.dataset.k] = n; return game.attach((g) => {
    const w = g.w, P = w?.player, o = g.save.opt; if (!P) return; const S = P.S, G = P.G, show = (n, on) => { if (n && n.hidden === !!on) n.hidden = !on }, put = (n, t) => { if (n && n._t !== t) n.textContent = n._t = t }
    const busy = g.cine.on || P.dead, optic = g.optic, hud = o.hud && !busy; show(E.left, hud); show(E.right, hud && P.tool === 'rifle' && !g.over); show(E.eye, hud && optic)
    // body
    if (hud) { put(E.stance, STANCE[P.stance]); put(E.rest, P.stance === 'stand' && S.rest === 'none' ? '' : RESTS[S.rest].name); put(E.hr, String(Math.round(S.hr))); E.beat.style.opacity = S.beat < 0.18 ? 1 : 0.35; const air = S.holding || S.o2 < 0.97; show(E.air, air); if (air) E.breath.style.transform = `scaleX(${S.o2.toFixed(3)})`; put(E.bleed, P.bleed > 0 ? 'Bleeding' : '') }
    if (hud) { put(E.rounds, `${G.rounds}`); put(E.spare, `${G.spare}`); put(E.load, G.busy > G.R.cycle ? 'Loading' : G.load.name) }
    // what is written on the knobs
    if (hud && optic) { const rifle = optic.kind === 'rifle', d = G.dial(), u = d.unit === 'mil' ? 1 : 2; show(E.knobs, rifle); if (rifle) { put(E.k1, `${G.power.toFixed(G.power < 10 ? 1 : 0)}×`); put(E.k2, `${d.up.toFixed(u)}`); put(E.k3, Math.abs(d.side) < 0.01 ? '0' : `${Math.abs(d.side).toFixed(u)} ${d.side > 0 ? 'R' : 'L'}`); put(E.k4, far(G.focus)); for (let i = 1; i < 5; i++) { const n = E['b' + i], on = g.knob === i; if (n._on !== on) { n._on = on; n.dataset.on = on } } } show(E.laser, optic.kind === 'laser'); if (optic.kind === 'laser') put(E.read, g.reading?.text ?? '– – –'); show(E.power, optic.kind === 'glass'); if (optic.kind === 'glass') put(E.power, `${P.zoomTool.toFixed(0)}×`) }
    const fly = P.tool === 'drone' && g.drone; show(E.drone, fly && !busy); if (fly) { put(E.bat, `${Math.max(0, Math.round(g.drone.charge * 100))} %`); put(E.alt, `${Math.max(0, Math.round(g.drone.p[1] - w.T.height(g.drone.p[0], g.drone.p[2])))} m up`) }
    const job = P.busy > 0 && DOING[P.doing]; show(E.job, !!job); if (job) { E.max = E.jobOf === P.doing ? Math.max(E.max, P.busy) : P.busy; E.jobOf = P.doing; put(E.jobT, job); E.jobB.style.transform = `scaleX(${(1 - P.busy / E.max).toFixed(3)})` } else E.jobOf = null
    // compass, with the way to the hide and later the ways out
    const cv = E.compass, seen = hud && !optic && !fly && !g.over && panel !== 'map'; show(cv, seen); if (seen) strip(cv, S.yaw, g, w)
    // spoken words
    const now = w.t, L = g.lines.filter((l) => now - l.t < 3.2 + l.text.length * 0.06).slice(-4), sig = L.map((l) => l.id).join(); if (E.said._s !== sig) { E.said._s = sig; E.said.replaceChildren(...L.map((l) => { const p = document.createElement('p'); p.className = `${l.who ?? 'own'}${l.urgent ? ' urgent' : ''}`; p.textContent = l.text; return p })) }
    const les = lessonOf(g); if (les?.text !== E.les) { E.les = les?.text; setLesson(les) }
  }) }, [game, panel])
  return (
    <div className="hud" ref={root} data-quiet={quiet || undefined}>
      <canvas className="compass" data-k="compass" width="840" height="88" hidden aria-hidden="true" />
      <div className="body" data-k="left" hidden><p><b data-k="stance" /><span data-k="rest" /></p><p className="heart"><i data-k="beat" /><b data-k="hr" /><span className="air" data-k="air" hidden><u data-k="breath" /></span><em data-k="bleed" /></p></div>
      <div className="gun" data-k="right" hidden><p><b data-k="rounds" /><span data-k="spare" /></p><p data-k="load" /></div>
      <div className="eye" data-k="eye" hidden>
        <dl className="knobs" data-k="knobs">{[['Power', 1], ['Elevation', 2], ['Windage', 3], ['Focus', 4]].map(([n, i]) => <div key={n} data-k={'b' + i}><dt>{n}</dt><dd data-k={'k' + i} /></div>)}</dl>
        <p className="laser" data-k="laser" hidden><b data-k="read" /></p><p className="laser" data-k="power" hidden />
      </div>
      <p className="flying" data-k="drone" hidden><b data-k="bat" /> <span data-k="alt" /></p>
      <div className="job" data-k="job" hidden><span data-k="jobT" /><i><u data-k="jobB" /></i></div>
      {lesson && !panel && <aside className="lesson"><b>{lesson.i + 1} of {lesson.n}</b><p><Keys game={game} text={lesson.text} /></p></aside>}
      {panel === 'card' && <Card game={game} />}{panel === 'map' && <Paper game={game} />}{panel === 'dossier' && <Papers game={game} />}
      <div className="said" data-k="said" data-off={panel === 'map' || undefined} aria-live="polite" />
    </div>
  )
}
function strip(cv, yaw, g, w) {
  const c = cv.getContext('2d'), W = 840, H = 88, k = W / 2.2; c.clearRect(0, 0, W, H); c.shadowColor = '#000'; c.shadowBlur = 5; c.textAlign = 'center'; c.lineWidth = 2; const X = (a) => { let d = a - yaw; while (d > Math.PI) d -= 6.28319; while (d < -Math.PI) d += 6.28319; return W / 2 + d * k }, fade = (x) => Math.min(1, Math.max(0, 1 - Math.abs(x / W - 0.5) * 2.05) * 1.8)
  for (let i = 0; i < 72; i++) { const x = X((i * Math.PI) / 36); if (x < 0 || x > W) continue; c.globalAlpha = fade(x); c.fillStyle = '#efe9da'; c.fillRect(x - 1.5, 34, 3, i % 9 === 0 ? 17 : i % 3 === 0 ? 12 : 7); if (i % 9 === 0) { c.font = '600 24px Bahnschrift, "DIN Alternate", sans-serif'; c.fillText(WAY[i / 9], x, 26) } }
  const P = w.player, M = g.mission, tag = (p, t) => { const dx = p[0] - P.p[0], dz = p[1] - P.p[2], d = Math.hypot(dx, dz), x = Math.max(30, Math.min(W - 30, X(Math.atan2(dx, -dz)))); c.globalAlpha = 1; c.fillStyle = '#ff5a40'; c.beginPath(); c.moveTo(x, 52); c.lineTo(x + 7, 64); c.lineTo(x - 7, 64); c.fill(); c.font = '600 20px Bahnschrift, "DIN Alternate", sans-serif'; c.lineWidth = 4; c.strokeStyle = '#0009'; const s = `${t} ${Math.round(d / 10) * 10} m`; c.strokeText(s, x, 82); c.fillText(s, x, 82) }
  if (w.help !== 'raw' && M) { if (M.state === 'exfil') { const e = [...M.exits].sort((a, b) => Math.hypot(a.p[0] - P.p[0], a.p[2] - P.p[2]) - Math.hypot(b.p[0] - P.p[0], b.p[2] - P.p[2]))[0]; if (e) tag([e.p[0], e.p[2]], 'Way out') } else if (g.hide && !g.arrived) { if (Math.hypot(g.hide.at[0] - P.p[0], g.hide.at[1] - P.p[2]) < 9) g.arrived = true; else tag(g.hide.at, g.hide.name) } } c.globalAlpha = 1
}
const Rows = ({ list, U }) => <table><thead><tr><th>Metres</th><th>Up</th><th>Wind, 1 m/s</th><th>Seconds</th></tr></thead><tbody>{list.map((r) => <tr key={r.range}><td>{r.range}</td><td>{(r.up * U).toFixed(1)}</td><td>{Math.abs(r.wind * U).toFixed(2)}</td><td>{r.t.toFixed(2)}</td></tr>)}</tbody></table>
// what this rifle and load do in today's air, worked out before you left
function Card({ game }) {
  const w = game.w, P = w.player, G = P.G, mil = SCOPES[G.scope.id].unit === 'mil', U = mil ? 1 : 3.43775, rows = useMemo(() => (w.help === 'raw' ? [] : G.card(w.env, P.p[1], 1250)), [w, G, P]).filter((r) => r.range >= 100 && (r.range % 50 === 0 || G.load.quiet))
  if (w.help === 'raw') return <section className="paper card"><h3>No card</h3><p>You chose to do without one.</p></section>
  const half = Math.ceil(rows.length / 2);
  return <section className="paper card"><h3>{G.R.name}, {G.load.name}</h3><p>{mil ? 'Mils' : 'Minutes of angle'} from your zero. {Math.round(w.env.tempC)} °C. Multiply the wind column by the wind you read. Hold into it.</p><div className="two"><Rows list={rows.slice(0, half)} U={U} /><Rows list={rows.slice(half)} U={U} /></div><p>A man standing is 1.8 m, head to belt 0.9 m, a helmet 0.25 m. {mil ? 'Metres away = height in metres × 1000 ÷ mils.' : 'Metres away = height in metres × 3438 ÷ minutes.'}</p></section>
}
function Paper({ game }) {
  const w = game.w, P = w.player, m = game.mission, plan = game.plan(m.id), [, tick] = useState(0), raw = w.help === 'raw'; useEffect(() => { const i = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(i) }, [])
  const x = Math.round(P.p[0]), z = Math.round(P.p[2]), n = game.marks.length, layers = useMemo(() => [...plan.exits.map((e) => ({ k: 'exit', p: [e.p[0], e.p[2]], text: e.name.split(',')[0] })), ...(plan.at ? [{ k: 'aim', p: plan.at, text: m.info.place }] : []), ...game.marks.map((q, i) => ({ k: 'mark', id: `m${i}`, i, p: q.p, text: q.text })), ...(raw ? [] : [{ k: 'me', p: [x, z], yaw: P.S.yaw }])], [plan, m, game, raw, x, z, n]) // eslint-disable-line react-hooks/exhaustive-deps
  const [start] = useState([x, z]); return <section className="paper mapped"><Chart game={game} at={start} span={1700} layers={layers} label="Map" onPick={(p, L) => { if (L?.k === 'mark') game.marks.splice(L.i, 1); else if (!L) game.marks.push({ p, text: String(game.marks.length + 1) }); (game.savedMarks ??= {})[m.id] = [...game.marks]; tick((q) => q + 1) }} /><p><Keys game={game} text="Click to pencil in a mark, click it again to rub it out. {map} folds the map away." /></p></section>
}
function Papers({ game }) { const m = game.mission; return <section className="paper file2"><h3>{m.info.name}</h3><ul className="goals">{m.goals.map((g) => <li key={g.id} className={g.done ? 'done' : ''}>{g.text}</li>)}</ul>{m.info.dossier && <Orders c={m.info} />}</section> }
