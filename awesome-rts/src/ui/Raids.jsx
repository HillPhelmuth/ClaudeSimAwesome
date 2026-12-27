import { useState } from 'react'
import { FACTIONS } from '../content/factions.js'
import { UNITS } from '../content/units.js'
import { mapById } from '../maps/index.js'
import { ARMY, BUDGET, FORCE, PLOTS, decodeBase, okForce, points, total } from '../modes/basecode.js'
import { load, save } from '../play/settings.js'
import { builtIn, checkAttack, dropBase, myBases, starsOf, todays } from '../play/raids.js'
import { BasePic, FactionPick, HeroPick, Seg } from './bits.jsx'
import { Pic } from './icons.jsx'
import { copyText, heroOf } from './util.js'

const Stars = ({ n }) => <span className="stars" aria-label={`${n} of 3 stars`}>{[1, 2, 3].map((i) => <i key={i} className={i <= n ? 'on' : ''}>★</i>)}</span>
const START = { foundry: { rifles: 10, shield: 4, mortar: 4, engineer: 2 }, drift: { axe: 14, bowsled: 7, skier: 6 }, bloom: { nibblers: 24, spitter: 15, thornback: 5, leech: 1 } }
function Army({ f, v, on }) {
  const used = Object.entries(v).reduce((n, [k, c]) => n + points(k) * c, 0), add = (k, n) => { const q = { ...v, [k]: Math.max(0, (v[k] ?? 0) + n) }; if (!q[k]) delete q[k]; on(q) }
  return <fieldset className="pick"><legend>Your force <em className={used > FORCE ? 'lost' : ''}>{FORCE - used} points left</em></legend><div className="army">{ARMY[f].map((k) => <div key={k} title={UNITS[k].desc}><Pic id={'u:' + k} s={44} /><span><b>{UNITS[k].name}</b><small>{points(k)} points</small></span><button onClick={() => add(k, -1)} disabled={!v[k]} aria-label={`One ${UNITS[k].name} less`}>−</button><b className="num">{v[k] ?? 0}</b><button onClick={() => add(k, 1)} disabled={used + points(k) > FORCE} aria-label={`One ${UNITS[k].name} more`}>+</button></div>)}</div></fieldset>
}
function Attack({ g, given }) {
  const [list] = useState(builtIn), [day] = useState(todays), [at, setAt] = useState(given ?? list.find((e) => starsOf(e.code) < 1)?.code ?? list[0].code), [text, setText] = useState(''), [msg, setMsg] = useState('')
  const [o, setO] = useState(() => load('raid', { f: 'foundry', hero: '', force: START })), put = (p) => { const n = { ...o, ...p }; setO(n); save('raid', n) }, force = o.force[o.f], b = decodeBase(at)
  const card = (e, label) => <button key={e.code} className={'target' + (at === e.code ? ' on' : '')} aria-pressed={at === e.code} onClick={() => setAt(e.code)}><BasePic base={e} s={84} /><b>{e.name}</b><small>{label}</small><Stars n={starsOf(e.code)} /></button>
  const paste = () => { try { const e = decodeBase(text); setAt(text.trim()); setMsg(`${e.name} is ready to attack`) } catch (e) { setMsg(e.message) } }
  return <><p className="lead">Three minutes, a limited force, a base somebody else thought about. One star for half the base, one for the main building, one for everything. The clock starts with your first order.</p>
    <div className="targets">{card(day, 'Base of the day')}{list.map((e) => card(e, `${e.n}. ${FACTIONS[e.f].short}`))}</div>
    <div className="paste"><input type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder="Or paste a base code: CFB1…" aria-label="Base code" /><button disabled={!text.trim()} onClick={paste}>Use this code</button>{msg && <span className="msg">{msg}</span>}</div>
    <div className="split"><div className="page"><FactionPick v={o.f} on={(f) => put({ f })} label="Attack with" /><HeroPick f={o.f} v={o.hero} on={(hero) => put({ hero })} /><Army f={o.f} v={force} on={(q) => put({ force: { ...o.force, [o.f]: q } })} /></div><div className="aim"><BasePic base={b} s={210} /><b>{b.name}</b><small>{FACTIONS[b.f].name}, {mapById(b.plot).name}. You come from the south. Traps are not on this map.</small></div></div>
    <div className="go"><button className="main" disabled={!okForce(o.f, force)} onClick={() => g.raid({ base: at, f: o.f, hero: heroOf(o.f, o.hero), force })}>Attack {b.name}</button></div></>
}
function Build({ g, attack }) {
  const [list, setList] = useState(myBases), [o, setO] = useState({ f: 'foundry', plot: 'plotHill' }), [msg, setMsg] = useState(''), copy = async (c) => setMsg((await copyText(c)) ? 'Copied. Send it to anybody who wants to try.' : 'The browser did not allow copying')
  return <><p className="lead">Place buildings, walls, traps and a garrison for {BUDGET} points. The base becomes a short code that you can send to anybody. They attack it whenever they like, and send you back a code of how it went.</p>
    <ul className="list bases">{list.map((e) => { const b = decodeBase(e.code); return <li key={e.id}><BasePic base={b} s={56} traps /><div><b>{b.name}</b><small>{FACTIONS[b.f].short}, {mapById(b.plot).name}, {total(b.items)} points</small></div><button onClick={() => g.plan({ ...b, code: e.code, id: e.id })}>Change</button><button onClick={() => copy(e.code)}>Copy code</button><button onClick={() => attack(e.code)}>Attack it</button><button onClick={() => { dropBase(e.id); setList(myBases()) }}>Delete</button></li> })}{!list.length && <li className="none">You have not built a base yet.</li>}</ul>{msg && <p className="msg" role="status">{msg}</p>}
    <FactionPick v={o.f} on={(f) => setO({ ...o, f })} label="New base for" /><fieldset className="pick"><legend>Ground</legend><div className="maps">{PLOTS.map((id) => <button key={id} className={o.plot === id ? 'on' : ''} aria-pressed={o.plot === id} onClick={() => setO({ ...o, plot: id })}><BasePic base={{ plot: id, items: [] }} s={110} /><b>{mapById(id).name}</b><small>{mapById(id).desc}</small></button>)}</div></fieldset>
    <div className="go"><button className="main" onClick={() => g.plan(o)}>Start building</button></div></>
}
function Check({ g }) {
  const [text, setText] = useState(''), [r, setR] = useState(null), [msg, setMsg] = useState(''), run = async () => { setR(null); setMsg('Playing the attack through…'); await new Promise((ok) => setTimeout(ok, 40)); try { setR(await checkAttack(text)); setMsg('') } catch (e) { setMsg(e.message) } }
  return <><p className="lead">Somebody attacked your base and sent you a code? Paste it here. The game plays the whole attack through again, so nobody can claim stars they did not earn.</p>
    <textarea rows="4" value={text} onChange={(e) => setText(e.target.value)} placeholder="CFR1…" aria-label="Attack code" /><button className="self" disabled={!text.trim()} onClick={run}>Check it</button>{msg && <p className="msg" role="status">{msg}</p>}
    {r && <div className="report"><BasePic base={r.base} s={150} traps /><div><h3>{r.stars ? `${r.by} took ${r.stars} of 3 stars` : `${r.base.name} held`}</h3><Stars n={r.stars} /><p>{Math.floor(r.pct)} % destroyed{r.mine ? ', and this is one of your bases' : ''}. The attack is genuine.</p><p className="dim">{FACTIONS[r.f].name}: {Object.entries(r.force).map(([k, n]) => `${n} ${UNITS[k].name}`).join(', ')}</p><button onClick={() => g.watch(r.rec)}>Watch it</button></div></div>}</>
}
export function Raids({ g }) {
  const [tab, setTab] = useState(() => g.raidTab ?? 'attack'), [given, setGiven] = useState(null)
  return <section className="page"><h2>Raids</h2><Seg label="Raids" v={tab} on={(t) => { setGiven(null); setTab(t); g.keepTab(t) }} list={[['attack', 'Attack a base'], ['build', 'Build a base'], ['check', 'Check an attack']]} />{tab === 'attack' ? <Attack g={g} given={given} /> : tab === 'build' ? <Build g={g} attack={(c) => { setGiven(c); setTab('attack') }} /> : <Check g={g} />}</section>
}
