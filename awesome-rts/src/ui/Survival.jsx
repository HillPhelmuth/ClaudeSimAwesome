import { useState } from 'react'
import { LEVELS } from '../ai/ai.js'
import { FACTIONS } from '../content/factions.js'
import { HARD } from '../modes/survival.js'
import { load, save } from '../play/settings.js'
import { dropWinter, listWinters } from '../play/winter.js'
import { FactionPick, HeroPick, MapPic, Seg } from './bits.jsx'
import { heroOf } from './util.js'

export function Survival({ g }) {
  const [o, setO] = useState(() => load('survival', { f: 'foundry', hero: '', hard: 1, pals: [] })), put = (p) => { const n = { ...o, ...p }; setO(n); save('survival', n) }, [list, setList] = useState(listWinters), [msg, setMsg] = useState('')
  const pal = (i, p) => put({ pals: o.pals.map((q, k) => (k === i ? { ...q, ...p } : q)) }), go = async (f) => { try { await f() } catch (e) { setMsg(e.message) } }
  return <section className="page"><h2>The Long Winter</h2><p className="lead">One settlement in the middle of a valley. Build and explore by day, hold the walls by night. Every fifth night something large comes along. The settlement is saved at every dawn, so you can stop and come back.</p>
    {list.length > 0 && <fieldset className="pick"><legend>Your settlements</legend><ul className="list">{list.map((e) => <li key={e.id}><div><b>Day {e.day}</b><small>{HARD[e.hard].name}, saved {new Date(e.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</small></div><span className="who">{e.teams.map((t, i) => <i key={i} className={'f-' + t.f}>{FACTIONS[t.f].short}</i>)}</span><button onClick={() => go(() => g.carryOn(e))}>Carry on</button><button onClick={() => { dropWinter(e.id); setList(listWinters()) }}>Delete</button></li>)}</ul></fieldset>}
    <div className="split"><div className="page"><FactionPick v={o.f} on={(f) => put({ f })} /><HeroPick f={o.f} v={o.hero} on={(hero) => put({ hero })} /></div><MapPic id="valley" s={210} /></div>
    <fieldset className="pick"><legend>Winter</legend><Seg label="Winter" v={o.hard} on={(hard) => put({ hard })} list={[1, 2, 3].map((k) => [k, HARD[k].name, HARD[k].desc])} /><small>{HARD[o.hard].desc}</small></fieldset>
    <fieldset className="pick"><legend>Neighbours</legend>{o.pals.map((p, i) => <div key={i} className="rival"><b>Computer {i + 1}</b><Seg label={`Computer ${i + 1}: side`} v={p.f} on={(f) => pal(i, { f })} list={['foundry', 'drift', 'bloom'].map((f) => [f, FACTIONS[f].short])} /><Seg label={`Computer ${i + 1}: strength`} v={p.lv} on={(lv) => pal(i, { lv })} list={[1, 2, 3].map((k) => [k, LEVELS[k].name])} /><button onClick={() => put({ pals: o.pals.filter((_, k) => k !== i) })}>Remove</button></div>)}
      {o.pals.length < 3 && <button className="self" onClick={() => put({ pals: [...o.pals, { f: 'bloom', lv: 2 }] })}>Add a computer neighbour</button>}<small>More neighbours, more creatures. To hold the valley with other people, open an online room.</small></fieldset>
    <div className="go"><button className="main" onClick={() => g.winter({ ...o, hero: heroOf(o.f, o.hero) })}>Found the settlement</button>{msg && <span className="msg">{msg}</span>}</div></section>
}
