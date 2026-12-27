import { useState } from 'react'
import { FACTIONS } from '../content/factions.js'
import { mapById } from '../maps/index.js'
import { openReplay } from '../play/codes.js'
import { dropReplay, listReplays, loadReplay, pinReplay, replayCode } from '../play/shelf.js'
import { clock } from './util.js'

const MODES = { skirmish: 'Skirmish', survival: 'Survival', raid: 'Raid' }
export function Replays({ g }) {
  const [list, setList] = useState(listReplays), [text, setText] = useState(''), [msg, setMsg] = useState(''), again = () => setList(listReplays())
  const open = async (p) => { try { g.watch(await p) } catch (e) { setMsg(e.message) } }, copy = async (id) => { try { await navigator.clipboard.writeText(replayCode(id)); setMsg('Copied. Anyone can paste it here to watch.') } catch { setMsg('The browser did not allow copying') } }
  return <section className="page"><h2>Replays</h2><p className="lead">The last six matches are kept here. Pin the ones worth keeping.</p>
    <ul className="list">{list.map((r) => <li key={r.id}><div><b>{mapById(r.map).name}</b><small>{MODES[r.mode] ?? r.mode}, {clock(r.secs)}, {new Date(r.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</small></div><span className="who">{r.teams.filter((t) => t.f !== 'rime').map((t, i) => <i key={i} className={'f-' + t.f}>{FACTIONS[t.f].short}</i>)}</span><em className={r.win ? 'won' : 'lost'}>{r.win ? 'Won' : 'Lost'}</em><button onClick={() => open(loadReplay(r.id))}>Watch</button><button onClick={() => copy(r.id)}>Copy code</button><button aria-pressed={r.pin} onClick={() => { pinReplay(r.id, !r.pin); again() }}>{r.pin ? 'Unpin' : 'Pin'}</button><button onClick={() => { dropReplay(r.id); again() }}>Delete</button></li>)}{!list.length && <li className="none">Nothing yet. Every match you finish shows up here.</li>}</ul>
    <fieldset className="pick"><legend>Watch a code from someone else</legend><textarea rows="3" value={text} onChange={(e) => setText(e.target.value)} placeholder="CFR1…" aria-label="Replay code" /><button disabled={!text.trim()} onClick={() => open(openReplay(text))}>Watch</button></fieldset>{msg && <p className="msg" role="status">{msg}</p>}</section>
}
