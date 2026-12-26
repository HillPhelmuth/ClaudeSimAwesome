// Every menu screen. The game itself keeps running behind them.
import { useEffect, useState } from 'react'
import { DEFAULTS, LABELS, PAD, nice } from '../input/input.js'
import { VIEWS, VIEW_NAMES } from '../camera/camera.js'
import { WEATHERS } from '../sim/weather.js'
import { lapText } from '../sim/race.js'
import { CARS, TYRES } from '../cars/specs.js'
import { TRACKS } from '../world/places.js'
import { Choice, Slide, Toggle } from './fields.jsx'
import { clock } from './nav.js'

const LEVELS = [[0.86, 'Relaxed'], [0.915, 'Club'], [0.955, 'Pro'], [0.99, 'Ace']]
const Head = ({ title, back }) => <header><h2>{title}</h2>{back && <button data-nav className="back" onClick={back}>Back</button>}</header>

export function Main({ go }) {
  return (<nav className="main"><h1>Awesome<br />Racing</h1>
    <button data-nav="first" onClick={() => go('race')}>Race</button><button data-nav onClick={() => go('trial')}>Time trial</button><button data-nav onClick={() => go('garage')}>Garage</button><button data-nav onClick={() => go('settings')}>Settings</button></nav>)
}

export function Event({ game, kind, go }) {
  const o = game.o, e = o.event, race = kind === 'race', T = TRACKS[e.track], set = (p) => game.setEvent(p), best = o.best[`${e.track}.${o.car}`]
  return (<section className="panel"><Head title={race ? 'Race' : 'Time trial'} back={() => go('main')} /><div className="body">
    <Choice label="Place" value={e.track} options={Object.entries(TRACKS).map(([k, t]) => [k, t.name])} note={`${T.km} km, ${T.loop ? 'circuit' : 'one way'}`} onChange={(track) => set({ track })} />
    {race && T.loop && <Slide label="Laps" value={e.laps} min={1} max={20} step={1} onChange={(laps) => set({ laps })} />}
    {race && <Slide label="Rivals" value={Math.min(e.rivals, T.rivals)} min={1} max={T.rivals} step={1} onChange={(rivals) => set({ rivals })} />}
    {race && <Choice label="Rivals drive" value={e.rivalCars} options={[['same', 'The same car as you'], ['both', 'Either car']]} note={CARS[o.car].name} onChange={(rivalCars) => set({ rivalCars })} />}
    {race && <Choice label="Rival pace" value={e.level} options={LEVELS} onChange={(level) => set({ level })} />}
    {race && <Slide label="Your place on the grid" value={Math.min(e.grid, T.rivals + 1)} min={1} max={Math.min(e.rivals, T.rivals) + 1} step={1} onChange={(grid) => set({ grid })} />}
    <Choice label="Weather" value={e.weather} options={Object.entries(WEATHERS).map(([k, w]) => [k, w.name])} note={WEATHERS[e.weather].note} onChange={(weather) => set({ weather })} />
    <Slide label="Time of day" value={e.hour} min={0} max={23.75} step={0.25} show={clock} onChange={(hour) => set({ hour })} />
    <Choice label="Clock" value={e.clock} options={[[1, 'Real time'], [12, '12 times'], [60, '60 times']]} note={e.clock > 1 ? 'The sun moves while you race' : ''} onChange={(v) => set({ clock: v })} />
    <Choice label="Tyres" value={e.tyre} options={[['auto', 'Suit the weather'], ...Object.entries(TYRES).map(([k, t]) => [k, t.name])]} onChange={(tyre) => set({ tyre })} />
    <Choice label="Damage" value={o.damage} options={[[1, 'Full'], [0.4, 'Reduced'], [0, 'Off']]} onChange={(damage) => game.set({ damage })} />
  </div><footer>{!race && <span className="note">{best ? `Your best: ${lapText(best)}` : 'No time set yet'}</span>}<button data-nav="first" className="go" disabled={!!game.state.busy} onClick={() => game.start(kind)}>Start</button></footer></section>)
}

export function Settings({ game, back }) {
  const o = game.o, [tab, setTab] = useState('Driving'), [wait, setWait] = useState(null), set = (p) => game.set(p), assist = (k) => (v) => set({ assist: { ...o.assist, [k]: v } })
  const A = o.assist, safe = A.abs && A.tc && A.esc, level = safe && A.slow && A.lane && o.line ? A.help : safe && !A.slow && !A.lane && o.line ? 'some' : !A.abs && !A.tc && !A.esc && !A.slow && !A.lane && !o.line ? 'off' : 'own'
  const listen = (k) => { setWait(k); game.input.listen((c) => { if (c) { const keys = { ...o.keys }; for (const [a, v] of Object.entries(keys)) if (v === c && a !== k) keys[a] = keys[k]; keys[k] = c; set({ keys }) } setWait(null) }) }
  return (<section className="panel wide"><Head title="Settings" back={back} /><div className="tabs">{['Driving', 'Controls', 'Picture', 'Sound'].map((t) => <button key={t} data-nav className={t === tab ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}</div><div className="body">
    {tab === 'Driving' && <>
      <Choice label="Driving help" note={{ full: 'Brakes early and steers half of each bend', light: 'Steps in only when you are about to run off', some: 'Shows and warns where to brake; you do the rest', off: 'Only the BRAKE sign stays on', own: 'Your own mix' }[level]} value={level} options={[['full', 'Full'], ['light', 'Light'], ['some', 'Some'], ['off', 'Off']]} onChange={(v) => { const f = v === 'full' || v === 'light', s = v !== 'off'; set({ line: s, assist: { ...o.assist, help: f ? v : A.help, slow: f, lane: f, esc: s, tc: s, abs: s } }) }} />
      <Toggle label="Brake help" note={o.assist.slow ? `Brakes if you are about to miss a corner. ${nice(o.keys.aid)} switches it while driving` : `Off: a BRAKE sign warns you instead. ${nice(o.keys.aid)} switches it while driving`} value={o.assist.slow} onChange={assist('slow')} /><Toggle label="Steering help" note="Keeps you off the edge. On Big Sur it also follows bends" value={o.assist.lane} onChange={assist('lane')} /><Toggle label="Braking line" note="Marks on the road turn red where you are too fast" value={o.line} onChange={(line) => set({ line })} />
      <Toggle label="Automatic gearbox" value={o.assist.auto} onChange={assist('auto')} /><Toggle label="Anti-lock brakes" value={o.assist.abs} onChange={assist('abs')} /><Toggle label="Traction control" value={o.assist.tc} onChange={assist('tc')} /><Toggle label="Stability control" note="Brakes single wheels to stop a spin" value={o.assist.esc} onChange={assist('esc')} />
      <Slide label="Help catching slides" value={o.steerHelp} min={0} max={1.5} step={0.05} show={(v) => (v ? `${Math.round(v * 100)}%` : 'Off')} onChange={(steerHelp) => set({ steerHelp })} /><Slide label="Keyboard steering speed" value={o.steerSpeed} min={0.5} max={1.8} step={0.05} show={(v) => `${Math.round(v * 100)}%`} onChange={(steerSpeed) => set({ steerSpeed })} />
      <Choice label="Starting camera" value={o.view} options={VIEWS.map((v) => [v, VIEW_NAMES[v]])} onChange={(view) => set({ view })} /><Choice label="Speed" value={o.units} options={[['km/h', 'km/h'], ['mph', 'mph']]} onChange={(units) => set({ units })} /></>}
    {tab === 'Controls' && <><div className="keys">{Object.keys(LABELS).map((k) => <button data-nav key={k} onClick={() => listen(k)}><span>{LABELS[k]}</span><kbd>{wait === k ? 'Press a key' : nice(o.keys[k])}</kbd></button>)}</div><button data-nav className="plain" onClick={() => set({ keys: { ...DEFAULTS } })}>Restore default keys</button>
      <h3>Controller</h3><dl className="pad">{PAD.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl><Slide label="Stick curve" value={o.padCurve} min={1} max={2.6} step={0.1} show={(v) => (v < 1.25 ? 'Direct' : v < 1.8 ? 'Gentle' : 'Very gentle')} onChange={(padCurve) => set({ padCurve })} /><Slide label="Rumble" value={o.rumble} min={0} max={1.5} step={0.1} show={(v) => (v ? `${Math.round(v * 100)}%` : 'Off')} onChange={(rumble) => set({ rumble })} /></>}
    {tab === 'Picture' && <><Choice label="Quality" value={o.quality} options={[['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]} note="Restarts the picture" onChange={(quality) => { set({ quality }); location.reload() }} /><Slide label="Motion blur" value={o.blur} min={0} max={1.4} step={0.1} show={(v) => (v ? `${Math.round(v * 100)}%` : 'Off')} onChange={(blur) => set({ blur })} /><Slide label="Head movement in the cockpit" value={o.headMove} min={0} max={1.5} step={0.1} show={(v) => (v ? `${Math.round(v * 100)}%` : 'Off')} onChange={(headMove) => set({ headMove })} /><Toggle label="Race display" value={o.hud} onChange={(hud) => set({ hud })} /></>}
    {tab === 'Sound' && <Slide label="Volume" value={o.volume} min={0} max={1} step={0.05} show={(v) => `${Math.round(v * 100)}%`} onChange={(volume) => set({ volume })} />}
  </div></section>)
}

export function Pause({ game }) {
  const [sub, setSub] = useState(false); useEffect(() => game.onBack(sub ? () => setSub(false) : () => game.resume()), [game, sub]); if (sub) return <Settings game={game} back={() => setSub(false)} />
  return (<nav className="main small"><h2>Paused</h2><button data-nav="first" onClick={() => game.resume()}>Continue</button><button data-nav onClick={() => game.restart()}>Restart</button><button data-nav onClick={() => game.watch()}>Replay</button><button data-nav onClick={() => game.photo()}>Photo mode</button><button data-nav onClick={() => game.brakeHelp()}>Brake help: {game.o.assist.slow ? 'on' : 'off'}</button><button data-nav onClick={() => setSub(true)}>Settings</button><button data-nav onClick={() => game.menu()}>Leave</button></nav>)
}

export function Results({ game }) {
  const r = game.state.results; return (<section className="panel wide results"><Head title={r.title} /><div className="body"><table><thead><tr><th /><th>Driver</th><th>Time</th><th>Best lap</th></tr></thead><tbody>{r.rows.map((c) => <tr key={c.name} className={c.me ? 'me' : ''}><td>{c.pos}</td><td>{c.name}</td><td>{c.time}</td><td className={c.fast ? 'fast' : ''}>{c.best}</td></tr>)}</tbody></table></div>
    <footer><button data-nav onClick={() => game.watch()}>Replay</button><button data-nav onClick={() => game.menu()}>Menu</button><button data-nav="first" className="go" onClick={() => game.restart()}>Again</button></footer></section>)
}
