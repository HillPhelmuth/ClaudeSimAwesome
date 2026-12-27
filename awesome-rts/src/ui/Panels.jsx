import { useState } from 'react'
import { FACTIONS, TEAM_COLORS } from '../content/factions.js'
import { packReplay } from '../play/codes.js'
import { LESSONS } from '../play/lessons.js'
import { keyLabel } from '../play/settings.js'
import { clock, copyText } from './util.js'
import { Settings } from './Settings.jsx'
import { useStore } from './store.js'

function Pause({ g, kind }) {
  const [sure, setSure] = useState(false), w = g.w, live = kind !== 'replay' && w && !w.s.over && !g.T?.out && !['yard', 'plan'].includes(w.s.mode.k)
  return <div className="veil"><section className="panel box-menu" role="dialog" aria-label="Menu"><h2>{kind === 'net' ? 'Menu' : 'Paused'}</h2>{kind === 'net' && <small>The match goes on while this is open.</small>}
    <button className="main" autoFocus onClick={() => g.pause(false)}>Carry on</button><button onClick={() => g.store.set({ panel: 'settings' })}>Settings</button>
    {live && !sure && <button onClick={() => setSure(true)}>Give up</button>}{sure && <button className="bad" onClick={() => g.giveUp()}>Yes, give up this match</button>}
    <button onClick={() => g.leave()}>{kind === 'net' ? (live ? 'Leave the match and the room' : 'Back to the room') : live && w.s.mode.k !== 'survival' ? 'Leave without a result' : 'Leave'}</button>{live && kind !== 'net' && w.s.mode.k === 'survival' && <small>{w.s.mode.day > 1 ? `You can carry on from the dawn of day ${w.s.mode.day}.` : 'The first save is at the first dawn.'}</small>}</section></div>
}
const TITLES = { quit: ['The other side gave up.', 'You gave this one up.'], razed: ['The enemy has no main building left.', 'Your last main building has fallen.'], resolve: ['Their resolve ran out. The vents are yours.', 'Your resolve ran out. They held more vents.'] }
function Result({ g, o }) {
  const [msg, setMsg] = useState(''), [hide, setHide] = useState(false); if (hide) return <button className="float" onClick={() => setHide(false)}>Show the result</button>
  const raid = o.mode === 'raid', surv = o.mode === 'survival', title = raid ? `${o.stars} of 3 stars` : surv ? `You held for ${o.day - 1} ${o.day === 2 ? 'night' : 'nights'}` : o.draw ? 'Draw' : o.win ? 'Victory' : 'Defeat', why = raid ? `${Math.floor(o.pct)} % of the base destroyed.` : surv ? 'The winter took the last fire.' : TITLES[o.why]?.[o.win ? 0 : 1]
  const copy = async () => setMsg((await copyText(await packReplay(g.last1))) ? raid ? 'Copied. Send it to whoever built the base' : 'Replay code copied' : 'The browser did not allow copying')
  return <div className="veil"><section className={'panel result ' + (raid ? (o.stars ? 'won' : 'lost') : o.win || surv ? 'won' : 'lost')} role="dialog" aria-label="Result"><h2>{title}</h2><p>{why} <span className="dim">{clock(o.time)}</span></p>
    {!raid && <table><thead><tr><th>Side</th><th>Earned</th><th>By road</th><th>Units made</th><th>Lost</th><th>Destroyed</th><th>Buildings lost</th><th>Commander</th></tr></thead><tbody>{o.teams.map((t) => <tr key={t.id}><td><i style={{ background: TEAM_COLORS[t.color] }} />{t.name}<small>{FACTIONS[t.f].short}</small></td><td>{t.got}</td><td>{Math.round(t.supply)}</td><td>{t.made}</td><td>{t.lost}</td><td>{Math.round(t.value)}</td><td>{t.razed}</td><td>{t.lv || ''}</td></tr>)}</tbody></table>}
    <div className="go">{g.last1 && <><button onClick={() => g.watch(g.last1)}>Watch the replay</button><button onClick={copy}>{raid ? 'Copy attack code' : 'Copy replay code'}</button></>}{g.again && <button onClick={() => g.again()}>{raid ? 'Try again' : 'Play again'}</button>}<button onClick={() => setHide(true)}>Look around</button><button className="main" autoFocus onClick={() => g.leave()}>{o.kind === 'net' ? 'Back to the room' : 'Back to the menu'}</button></div>{msg && <p className="msg" role="status">{msg}</p>}</section></div>
}
function PlanBar({ g }) {
  const [name, setName] = useState(g.base?.name ?? ''), [msg, setMsg] = useState(''), [sure, setSure] = useState(false), say = (t) => { setMsg(t); setTimeout(() => setMsg(''), 5000) }
  const keep = (then) => { const r = g.keepPlan(name); if (r.error) return say(r.error); then?.(r.code); return r }
  return <div className="planbar panel"><input type="text" value={name} maxLength={22} placeholder="Name of the base" aria-label="Name of the base" onChange={(e) => setName(e.target.value)} /><button className="main small" onClick={() => keep(() => say('Saved'))}>Save</button><button onClick={() => keep(async (c) => say((await copyText(c)) ? `Copied, ${c.length} characters` : 'The browser did not allow copying'))}>Copy code</button><button onClick={() => keep((c) => g.tryBase(c))}>Attack it yourself</button><button onClick={() => g.send({ k: 'clear' })}>Clear</button><button onClick={() => { if (sure || !g.unsaved(name)) g.leave(); else { setSure(true); say('Not saved yet. Press Leave again to leave anyway') } }}>Leave</button>{msg && <span className="msg" role="status">{msg}</span>}</div>
}
function ReplayBar({ g }) {
  const h = useStore(g.store, (s) => s.hud), m = g.match, [, poke] = useState(0); if (!h || !m.rec) return null
  const did = (f) => () => { f(); poke((n) => n + 1) }
  return <div className="replaybar panel"><button onClick={did(() => g.tempo({ paused: !m.paused }))}>{m.paused ? 'Play' : 'Pause'}</button><b>{clock(h.time)}</b><input type="range" min="0" max={m.rec.end} value={Math.round(h.time * 20)} onChange={(e) => g.seek(+e.target.value)} aria-label="Position" /><b>{clock(m.rec.end / 20)}</b>
    <span className="seg" role="group" aria-label="Speed">{[1, 2, 4, 8].map((k) => <button key={k} className={m.speed === k ? 'on' : ''} onClick={did(() => g.tempo({ speed: k }))}>{k}×</button>)}</span>
    <span className="seg" role="group" aria-label="Seen by">{g.w.s.teams.filter((T) => T.f !== 'rime').map((T) => <button key={T.id} className={!g.view.all && g.view.team === T.id ? 'on' : ''} onClick={did(() => g.eyes(T))}>{T.name}</button>)}<button className={g.view.all ? 'on' : ''} onClick={did(() => g.eyes(null))}>Everything</button></span><button onClick={() => g.leave()}>Leave</button></div>
}
// What to do next in a lesson. [name] in a text turns into the key that is set for it.
function LessonBar({ g, L, keys }) {
  const next = LESSONS[LESSONS.findIndex((l) => l.id === L.id) + 1]
  return <section className={'lesson panel' + (L.over ? ' done' : '')} aria-live="polite"><header><b>{L.name}</b><span className="dots" aria-label={`Step ${Math.min(L.i + 1, L.n)} of ${L.n}`}>{Array.from({ length: L.n }, (_, i) => <i key={i} className={i < L.i ? 'on' : i === L.i ? 'now' : ''} />)}</span></header>
    <p key={L.i}>{L.say.split(/(\[\w+\])/).map((t, i) => (/^\[\w+\]$/.test(t) ? <kbd key={i}>{keys[t.slice(1, -1)] ? keyLabel(keys[t.slice(1, -1)]) : t.slice(1, -1)}</kbd> : t))}</p>
    <div className="row">{L.over ? <>{next && <button className="main small" onClick={() => g.lesson(next.id)}>Next: {next.name}</button>}<button onClick={() => g.leave()}>Back to the menu</button></> : <>{L.at && <button onClick={() => g.showStep()}>Show me the mark</button>}<button onClick={() => g.skipStep()}>Skip this step</button></>}</div></section>
}
export function Overlays({ g }) {
  const s = useStore(g.store, (x) => x); if (s.screen !== 'play') return null
  return <>{s.kind === 'net' && s.net?.msg && <div className="netmsg panel" role="status">{s.net.msg}</div>}{s.lesson && <LessonBar g={g} L={s.lesson} keys={s.set.keys} />}{s.kind === 'replay' && <ReplayBar g={g} />}{s.hud?.plan && <PlanBar g={g} />}{s.over && s.kind !== 'replay' && !s.panel && <Result g={g} o={s.over} />}{s.panel === 'pause' && <Pause g={g} kind={s.kind} />}
    {s.panel === 'settings' && <div className="veil"><section className="panel sheet" role="dialog" aria-label="Settings"><header><h2>Settings</h2><button onClick={() => g.store.set({ panel: 'pause' })}>Back</button></header><Settings g={g} /></section></div>}</>
}
