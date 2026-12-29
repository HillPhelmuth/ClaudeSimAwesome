import { useMemo, useState } from 'react'
import { RIFLES, SCOPES } from '../sim/arms.js'
import { find } from '../sim/contracts.js'
import { fixPack, FREE, ITEMS, LIMIT, weigh } from '../sim/kit.js'
import { SUITS } from '../sim/sight.js'
import Chart from './Chart.jsx'

const kg = (v) => v.toFixed(1) + ' kg'
export const Face = ({ id }) => { const [ok, set] = useState(true); return ok ? <img className="face" src={`${import.meta.env.BASE_URL}assets/faces/${id}.webp`} alt="" onError={() => set(false)} /> : null }

export default function Briefing({ game, id, back }) {
  const c = find(id), plan = useMemo(() => game.plan(id), [game, id]), [hide, setHide] = useState(c.from ?? 0), [pack, setPack] = useState(() => game.packFor(id)), [tab, setTab] = useState(c.site ? 'orders' : 'kit'), h = plan.hides[hide], w = weigh(pack), over = w > LIMIT, R = RIFLES[pack.rifle], key = `${pack.rifle}/${pack.scope}`, zeroed = !!game.save.zeros[key], rounds = Object.values(pack.loads).reduce((s, n) => s + n, 0)
  const layers = useMemo(() => [...(h ? [{ k: 'sight', p: h.at, to: plan.at }, { k: 'way', p: h.entry, to: h.at }] : []), ...plan.exits.map((e) => ({ k: 'exit', p: [e.p[0], e.p[2]], text: e.name.split(',')[0] })), ...plan.hides.map((q, i) => ({ k: 'hide', id: q.id, i, p: q.at, n: q.n, on: i === hide })), ...(plan.at ? [{ k: 'aim', p: plan.at, text: c.place }] : [])], [plan, h, hide, c])
  const go = () => { if (!over && rounds) game.start(id, { pack, hide }) }
  return (
    <main className="brief" data-screen="">
      <header><button className="back" data-back="" onClick={back}>Back</button><h2>{c.name}</h2><p>{c.place}. {c.time}.</p></header>
      <section className="sheet">
        <div className="tabs" role="tablist">{[...(c.site ? [['orders', 'Orders']] : []), ['kit', 'Pack']].map(([k, n]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{n}</button>)}</div>
        {tab === 'orders' ? <Orders c={c} /> : <Kit pack={pack} put={(p) => setPack(fixPack({ ...pack, ...p }))} />}
      </section>
      <section className="side">
        {c.site ? <><Chart game={game} at={[(plan.at[0] + (h?.at[0] ?? plan.at[0])) / 2, (plan.at[1] + (h?.at[1] ?? plan.at[1])) / 2]} span={c.site === 'battery' || c.site === 'bridge' ? 2500 : 1900} layers={layers} onPick={(p, L) => L?.k === 'hide' && setHide(L.i)} label={`Map of ${c.place} with ${plan.hides.length} positions and ${plan.exits.length} ways out`} />
          <div className="spots" role="radiogroup" aria-label="Firing position">{plan.hides.map((q, i) => <button key={q.id} role="radio" aria-checked={i === hide} onClick={() => setHide(i)}><b>{q.n}</b>{q.name}<small>about {Math.round(q.d / 50) * 50} m</small></button>)}</div></>
          : <div className="drill"><h3>What the range is for</h3><ol><li>Fire three at the paper man, 100 metres out. Move the knobs until they land on the red dot.</li><li>Measure a target with the marks in the scope and work out how far it is.</li><li>Hit the men who move. The orange ones walk, run or pop up.</li><li>Read the wind from the grass and the shimmer.</li><li>Fire while a quarry blast rolls past.</li></ol><p>Each rifle and scope keeps the zero you give it here.</p></div>}
      </section>
      <footer>
        <p className={over ? 'bad' : ''}>{R.name}{pack.can && R.suppressor ? ', suppressed' : ''}. {SUITS[pack.suit].name}. {rounds} rounds. {kg(w)}{over ? `, over the ${LIMIT} kg limit` : w > FREE + 6 ? ': heavy, it will cost you breath' : ''}.</p>
        {!zeroed && c.site && <p className="bad">This rifle and scope are not zeroed. Expect to miss by about a hand at 100 metres, more further out.</p>}
        <button className="go" autoFocus data-first="" disabled={over || !rounds} onClick={go}>{c.site ? 'Go in' : 'To the firing line'}</button>
      </footer>
    </main>
  )
}
export function Orders({ c }) {
  return <div className="orders"><p className="task">{c.task}</p>{c.brief.map((t) => <p key={t}>{t}</p>)}<div className="file"><Face id={c.id} /><div><h3>{c.dossier.name}</h3><ul>{c.dossier.lines.map((l) => <li key={l}>{l}</li>)}</ul></div></div><p className="mask"><b>What can hide a shot</b> {c.mask}.</p></div>
}
function Kit({ pack, put }) {
  const R = RIFLES[pack.rifle]
  return (
    <div className="kit">
      <h3>Rifle</h3><div className="cards">{Object.values(RIFLES).map((r) => <button key={r.id} aria-pressed={r.id === pack.rifle} onClick={() => put({ rifle: r.id, loads: r.id === pack.rifle ? pack.loads : Object.fromEntries(Object.keys(r.loads).map((k, i) => [k, i ? 0 : 30])) })}><b>{r.name}</b><span>{r.cal}, {kg(r.mass)}</span><small>{r.blurb}</small></button>)}</div>
      <h3>Cartridges</h3>{Object.values(R.loads).map((l) => <div className="count" key={l.id}><span>{l.name}<small>{l.v0} m/s{l.quiet ? ', below the speed of sound' : ''}</small></span><button aria-label={`Fewer ${l.name}`} disabled={!pack.loads[l.id]} onClick={() => put({ loads: { ...pack.loads, [l.id]: pack.loads[l.id] - 5 } })}>−</button><output>{pack.loads[l.id]}</output><button aria-label={`More ${l.name}`} disabled={pack.loads[l.id] >= 120} onClick={() => put({ loads: { ...pack.loads, [l.id]: pack.loads[l.id] + 5 } })}>+</button></div>)}
      <h3>Scope</h3><div className="pick">{Object.values(SCOPES).map((s) => <button key={s.id} aria-pressed={s.id === pack.scope} onClick={() => put({ scope: s.id })}>{s.name}</button>)}</div>
      {R.suppressor === true && <button className="flip" role="switch" aria-checked={!!pack.can} onClick={() => put({ can: !pack.can })}><span>Suppressor<small>Quieter report and no flash. 0.55 kg.</small></span></button>}
      <h3>Clothing</h3><div className="pick">{Object.entries(SUITS).map(([k, s]) => <button key={k} aria-pressed={k === pack.suit} onClick={() => put({ suit: k })}>{s.name}<small>{kg(s.mass)}</small></button>)}</div>
      <h3>In the pack</h3>{Object.entries(ITEMS).map(([k, i]) => { const on = pack.items.includes(k); return <button key={k} className="flip" role="switch" aria-checked={on} onClick={() => put({ items: on ? pack.items.filter((q) => q !== k) : [...pack.items, k] })}><span>{i.name}<small>{i.text} {kg(i.mass)}.</small></span></button> })}
    </div>
  )
}
