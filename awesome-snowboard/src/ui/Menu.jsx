// The way in and the pause sheet. Both are a folded trail map lying over the live mountain.
import { useEffect, useMemo, useState } from 'react'
import { useStore } from './store.js'
import { Btn, Disc, Paper, Screen } from './bits.jsx'
import { Mark } from './Mark.jsx'
import { Controls } from './Controls.jsx'
import { SPOT_GRADE } from './runs.js'
import { SPOTS, lineFacts } from '../world/spots.js'

const n0 = (v) => Math.round(v).toLocaleString('en'), km = (m) => `${(m / 1000).toFixed(1)} km`
export function Loading({ game }) { const k = useStore(game.ui, (s) => s.progress), stage = useStore(game.ui, (s) => s.stage); return <div className="loading" role="status"><Paper full /><Mark k={k} /><p><b>{n0(175 + 1942 * k)} m</b>{stage}</p></div> }
export function Fault({ text }) { return <div className="loading"><Paper full /><Mark /><p>{text}</p><button type="button" className="btn done" onClick={() => location.reload()}>Try again</button></div> }

// a line on the map legend; the one you are on turns into a signpost pointing at the picture
function Row({ game, on, grade, name, note, className = '', first, onPick, onShow }) {
  return <Btn game={game} className={`row ${on ? 'on' : ''} ${className}`} data-first={first || undefined} onPointerEnter={onShow} onFocus={onShow} onClick={onPick}>{grade && <Disc grade={grade} size={34} />}<span>{name}{note && <small>{note}</small>}</span></Btn>
}
const FOLDERS = {
  back: { name: 'Backcountry', grade: 'free', ids: ['corvane', 'westface', 'eastspine', 'hush'], show: 'eastspine', note: 'Four lines, no groomers' },
  piste: { name: 'Pistes', grade: 'blue', ids: ['top', 'longway', 'mid', 'base'], show: 'mid', note: 'Three groomed runs, two chairs' },
}
const TITLES = { top: 'Backbone', mid: 'Lantern Run' }, spotOf = (id) => SPOTS.find((s) => s.id === id)
export function Menu({ game }) {
  const players = useStore(game.ui, (s) => s.players), net = useStore(game.ui, (s) => s.net), [open, setOpen] = useState(null), [sel, setSel] = useState(null), [, beat] = useState(0), last = spotOf(game.lastSpot) ?? SPOTS[0], fresh = !game.tutorial.done, first = game.firstLook(), W = game.report()
  useEffect(() => { const t = setInterval(() => beat((n) => n + 1), 1000); return () => clearInterval(t) }, [])
  const facts = useMemo(() => Object.fromEntries(SPOTS.filter((s) => s.line).map((s) => [s.id, lineFacts(game.world, s.line)])), [game])
  const show = (id, see = id) => () => { setSel(id); game.peek(see) }, enter = (f) => { setOpen(f); setSel(f ? FOLDERS[f].ids[0] : open); game.peek(f ? FOLDERS[f].ids[0] : FOLDERS[open]?.show) }
  useEffect(() => { const f = (e) => { if (open && (e.code === 'Escape' || e.code === 'Backspace')) { e.stopPropagation(); enter(null) } }; window.addEventListener('keydown', f, true); return () => window.removeEventListener('keydown', f, true) })
  const place = (id, i) => { const s = spotOf(id), f = facts[id]; return <Row key={id} game={game} on={sel === id} first={open && i === 0} grade={SPOT_GRADE[id]} name={TITLES[id] ?? s.name} note={f ? `${n0(f.drop)} m down, ${s.kind === 'heli' ? 'by helicopter' : `${f.steep}° at its steepest`}` : s.note} onShow={show(id)} onPick={() => game.travel(id)} /> }
  return <Screen className={`menu ${first ? 'unfold' : ''}`}><Paper /><Mark />
    <nav key={open ?? 'root'}>{open ? <><Btn game={game} className="up" onClick={() => enter(null)}>All of the mountain</Btn>{FOLDERS[open].ids.map(place)}</> : <>
      {fresh && <Row game={game} className="go" on={sel === 'lesson'} first name="First lesson" note="Two minutes on Lantern Run" onShow={show('lesson', null)} onPick={() => game.tutorial.start()} />}
      <Row game={game} className={fresh ? '' : 'go'} grade={fresh ? SPOT_GRADE[last.id] : undefined} on={sel === 'go'} first={!fresh} name="Drop in" note={TITLES[last.id] ?? last.name} onShow={show('go', null)} onPick={() => game.travel(last.id)} />
      {Object.entries(FOLDERS).map(([k, f]) => <Row key={k} game={game} grade={f.grade} on={sel === k} name={f.name} note={f.note} onShow={show(k, f.show)} onPick={() => enter(k)} />)}{['park', 'village'].map(place)}</>}
    </nav>
    <div className="foot"><ul className="also"><li><Btn game={game} onClick={() => game.map()}>Map</Btn></li><li><Btn game={game} onClick={() => game.page('wardrobe')}>Wardrobe</Btn></li><li><Btn game={game} onClick={() => game.page('options')}>Options</Btn></li>{!fresh && <li><Btn game={game} onClick={() => game.tutorial.start()}>Lesson</Btn></li>}</ul>
      <p><b>{W.clock}</b> {W.sky}. Wind {W.wind} km/h, {W.fresh > 0 ? `${W.fresh} cm of new snow` : 'no new snow'}.<br />{net === 'online' ? (players.length ? `${players.map((p) => p.name).join(', ')} ${players.length > 1 ? 'are' : 'is'} out riding.` : 'Friends who open this address ride here too.') : 'Riding offline.'}</p></div>
    <Facts id={sel} facts={facts} /></Screen>
}
// what the line you are looking at is made of, with its true side view
function Facts({ id, facts }) {
  const s = spotOf(id), f = facts[id]; if (!s) return null; const P = f?.profile.map(([x, y]) => `${(x * 300).toFixed(1)} ${(74 - y * 68).toFixed(1)}`)
  return <aside className="facts" key={id}><h2>{TITLES[id] ?? s.name}</h2><p>{s.note}</p>{f && <><svg viewBox="0 0 300 80" aria-hidden="true"><path className="hill" d={`M${P.join('L')}L300 80L0 80Z`} /><path className="way" d={`M${P.join('L')}`} pathLength="1" /></svg><dl><div><dt>Drop</dt><dd>{n0(f.drop)} m</dd></div><div><dt>Length</dt><dd>{km(f.length)}</dd></div><div><dt>Steepest</dt><dd>{f.steep}°</dd></div></dl></>}</aside>
}
export function Pause({ game }) {
  const pad = useStore(game.ui, (s) => s.hud.pad), live = useStore(game.ui, (s) => s.players.length > 0), zone = useStore(game.ui, (s) => s.zone), h = useStore(game.ui, (s) => s.hud), [sel, setSel] = useState('ride'), d = game.sheet()
  const row = (id, name, pick, note, className) => <Row key={id} game={game} className={className} first={id === 'ride'} on={sel === id} name={name} note={note} onShow={() => setSel(id)} onPick={pick} />
  return <Screen className="menu paused"><Paper /><header><h2>{live ? 'Taking a breather' : 'Paused'}</h2><p>{[zone, h.alt && `${n0(h.alt)} m`, h.clock].filter(Boolean).join(', ')}{live && <><br />Friends are riding, so the mountain keeps moving.</>}</p></header>
    <nav>{row('ride', 'Keep riding', () => game.resume(), null, 'go')}{row('retry', game.marker ? 'Back to your marker' : 'Back to the drop-in', () => { game.resume(); game.retry() })}{row('map', 'Go somewhere else', () => game.map())}{row('replay', 'Watch the replay', () => game.replay.open())}{row('wardrobe', 'Wardrobe', () => game.page('wardrobe'))}{row('options', 'Options', () => game.page('options'))}{row('menu', 'Main menu', () => game.menu())}</nav>
    <aside className="slip"><dl className="today"><div><dt>Ridden down</dt><dd>{n0(d.drop)}<small>m</small></dd></div><div><dt>Top speed</dt><dd>{n0(d.top)}<small>km/h</small></dd></div><div><dt>Longest air</dt><dd>{d.air.toFixed(1)}<small>s</small></dd></div><div><dt>Best line</dt><dd>{n0(d.best)}</dd></div><div><dt>Crashes</dt><dd>{d.crashes}</dd></div></dl><Controls game={game} pad={pad} /></aside></Screen>
}
