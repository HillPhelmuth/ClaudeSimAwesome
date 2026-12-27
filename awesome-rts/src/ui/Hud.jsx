import { useEffect, useRef, useState } from 'react'
import { DOCTRINES, TEAM_COLORS } from '../content/factions.js'
import { UNITS } from '../content/units.js'
import { PIVOT } from '../sim/heroes.js'
import { keyLabel } from '../play/settings.js'
import { Icon, Pic, RES_ICON, SKY_ICON } from './icons.jsx'
import { useStore } from './store.js'

const clock = (t) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`
const Bar = ({ v, c, className = '' }) => <span className={'bar ' + className}><i style={{ transform: `scaleX(${Math.max(0, Math.min(1, v))})`, background: c }} /></span>
const Cost = ({ cost, names, poor }) => <span className={'cost' + (poor ? ' poor' : '')}>{cost[0] > 0 && <b><Icon n={RES_ICON[names[0]]} s={13} />{cost[0]}</b>}{cost[1] > 0 && <b><Icon n={RES_ICON[names[1]]} s={13} />{cost[1]}</b>}</span>

function Forecast({ h }) {
  const W = 90, next = h.wx.next, now = h.wx
  return <div className={'sky k-' + now.k} title={now.desc}>
    <div className="sky-now"><Icon n={SKY_ICON[now.k]} s={20} /><div><b>{now.name}{now.left > 0 && <em> {clock(now.left)}</em>}</b><small>{now.temp}°</small></div></div>
    <div className="sky-line" aria-label="Weather in the next 90 seconds">{[30, 60].map((t) => <u key={t} style={{ left: `${(t / W) * 100}%` }} />)}{next.map((e) => <span key={e.k + Math.round((e.in + h.time) / 5)} className={'k-' + e.k} style={{ left: `${(e.in / W) * 100}%` }} title={e.desc}><Icon n={SKY_ICON[e.k]} s={15} />{e.name} {Math.ceil(e.in)}s</span>)}{!next.length && <small>Nothing on the horizon</small>}</div>
  </div>
}
function Top({ g, h }) {
  const R = h.resolve
  if (h.plan) return <header className="top"><div className="res"><div className={h.plan.left < 40 ? 'warn' : ''} title="What you can still spend"><Icon n="coins" s={18} /><b>{h.plan.left}</b><small>points left</small></div><div><Icon n="house" s={18} /><b>{h.plan.blds}</b><small>pieces</small></div><div><Icon n="pop" s={18} /><b>{h.plan.men}</b><small>squads</small></div></div><span /><div className="score"><button className="flat" onClick={() => g.pause(true)} title="Menu (Esc)" aria-label="Menu"><Icon n="menu" s={20} /></button></div></header>
  return <header className="top">
    {h.mode === 'raid' ? <div className="res"><div title="Squads you still have"><Icon n="pop" s={18} /><b>{h.squads}</b><small>squads</small></div></div> : <div className="res">{h.names.map((n, i) => <div key={n} className={i === 1 && h.cold ? 'warn' : ''} title={`${n}: about ${h.rate[i]} a minute`}><Icon n={RES_ICON[n]} s={19} /><b>{h.res[i]}</b><small>{h.rate[i] >= 0 ? '+' : ''}{h.rate[i]}</small></div>)}
      <div className={h.cap > 0 && h.pop >= h.cap ? 'warn' : ''} title="People and beasts, and the room there is for them"><Icon n="pop" s={18} /><b>{h.cap > 0 ? `${h.pop}/${h.cap}` : h.pop}</b></div>
      {h.wish && <button className="flat" onClick={() => g.send({ k: 'wish' })} title="Automatic training waits until this is paid for. Click to stop saving"><small>Saving for {h.wish} ×</small></button>}
      {h.faction === 'foundry' && h.stock > 5 && <div title="Coal and iron waiting in depots for a truck"><Icon n="goods" s={17} /><b>{h.stock}</b><small>in depots</small></div>}
      {h.faction === 'bloom' && <div title="Ground your growth covers. More ground, more biomass"><Icon n="root" s={17} /><b>{h.cover}</b><small>ground</small></div>}</div>}
    <Forecast h={h} />
    <div className="score">
      {R && <><div className="resolve" title="Hold more heat vents than the other side and their resolve runs out"><Bar v={R[0]} c="#7dff9a" /><span className="vents">{h.vents.map((v, i) => <i key={i} className={v < 0 ? '' : v ? 'us' : 'them'} />)}</span><Bar v={R[1]} c="#ff6a55" className="flip" /></div></>}
      {h.extra && <div className="extra">{h.extra.icon && <Icon n={h.extra.icon} s={17} />}<b>{h.extra.a}</b><small>{h.extra.b}</small></div>}
      <div className={'time' + (h.night?.on ? ' night' : '')} title={h.night && !h.night.on ? `The Long Night begins at 15:00 and drains resolve much faster` : ''}>{clock(h.time)}</div>
      <button className="flat" onClick={() => g.pause(true)} title="Menu (Esc)" aria-label="Menu"><Icon n="menu" s={20} /></button>
    </div>
  </header>
}
function Hero({ g, h, keys }) {
  const H = h.hero; if (!H) return null
  return <div className="hero">
    <button className={'face' + (H.sel ? ' on' : '') + (H.back ? ' down' : '')} onClick={() => g.selectHero()} title={`${H.name} (${keyLabel(keys.hero)})`}><Pic id={'u:' + H.t} s={54} /><b>{H.lv}</b>{H.back > 0 && <em>{H.back}</em>}</button>
    <div><span>{H.name}</span><Bar v={H.hp} c="#7dff9a" /><Bar v={H.lv >= 10 ? 1 : H.xp} c="#ffc75a" />
      <button className={'flat doc' + (H.pts ? ' hot' : '')} onClick={() => g.store.set({ panel: g.store.get().panel === 'doctrine' ? '' : 'doctrine' })}><Icon n="book" s={15} />Doctrines{H.pts > 0 && <b>{H.pts}</b>}<kbd>{keyLabel(keys.doctrine)}</kbd></button></div>
  </div>
}
const AUTO = [['work', 'people', 'Work share', 'Idle workers go to the mines by themselves'], ['queue', 'repeat', 'Train workers', 'Workers are ordered until there are enough'], ['repair', 'wrench', 'Repair', 'Idle builders mend what is damaged'], ['shelter', 'house', 'Take shelter', 'Workers and herds go to the nearest fire before they freeze'], ['salvage', 'wreck', 'Salvage', 'Idle workers strip wrecks close to home']]
function Economy({ g, h }) {
  const f = h.faction, list = AUTO.filter(([k]) => (f === 'bloom' ? false : f === 'drift' ? !['work', 'salvage'].includes(k) : true)), W = h.work
  return <section className="side panel eco"><h3>Economy</h3>
    {f === 'foundry' && <><p className="row"><span>Iron <b>{W.iron}</b></span><input type="range" min="0" max="1" step="0.05" value={h.ratio} onChange={(e) => g.send({ k: 'ratio', v: +e.target.value })} aria-label="Share of workers on coal" /><span>Coal <b>{W.coal}</b></span></p><small>The share of workers sent to coal. Idle: {W.idle}, building: {W.builds}.</small></>}
    {f !== 'bloom' && <p className="row"><span>{f === 'drift' ? 'Herders' : 'Workers'} wanted</span><button onClick={() => g.send({ k: 'want', n: h.want - 1 })} disabled={h.want <= 0}>−</button><b className="num">{W.all} / {h.want}</b><button onClick={() => g.send({ k: 'want', n: h.want + 1 })} disabled={h.want >= 40}>+</button></p>}
    {f === 'bloom' && <p>Your income is the ground you cover: <b>{h.cover}</b> cells. Grow Root Nodes at the edge, and send Creepers past them. Digesters turn the dead, wrecks and nearby trees into Essence.</p>}
    {list.map(([k, i, n, d]) => <label key={k} className="tick"><input type="checkbox" checked={!!h.auto[k]} onChange={(e) => g.send({ k: 'auto', key: k, on: e.target.checked })} /><Icon n={i} s={17} /><span><b>{n}</b><small>{d}</small></span></label>)}
    {list.length > 0 && <small>None of these ever moves your fighting units.</small>}</section>
}
function Doctrine({ g, h }) {
  const D = DOCTRINES[h.faction], H = h.hero, n = h.doc[0] + h.doc[1] + h.doc[2]; if (!H) return null
  return <section className="side panel doctrine"><h3>Doctrines <em>{H.pts} {H.pts === 1 ? 'point' : 'points'}</em></h3>
    <div className="trees">{D.map((b, i) => <div key={b.id}><h4>{b.name}<small>{b.tag}</small></h4>{b.tiers.map((t, k) => { const got = h.doc[i] > k, next = h.doc[i] === k; return <button key={t.name} className={'tier' + (got ? ' got' : next && H.pts ? ' next' : '')} disabled={!next || !H.pts} onClick={() => g.send({ k: 'learn', i })}><b>{t.name}</b><small>{t.desc}</small></button> })}</div>)}</div>
    <footer><button className="pivot" disabled={!n || h.pivot > 0} onClick={() => g.send({ k: 'pivot' })}>Pivot{h.pivot > 0 ? ` in ${h.pivot} s` : ''}</button><Cost cost={PIVOT.cost} names={h.names} poor={h.res[0] < PIVOT.cost[0] || h.res[1] < PIVOT.cost[1]} /><small>Take back all {n || ''} points and choose again. Needs a main building; then one minute before the next.</small></footer></section>
}
function Queue({ q, on }) { return <div className="queue">{q.map((e, i) => <button key={i} onClick={() => on?.(i)} title="Click to cancel">{e.pic ? <Pic id={e.pic} s={34} /> : <Icon n="up" s={24} />}{i === 0 && <Bar v={e.k} c="#ffc75a" />}</button>)}</div> }
function Selection({ g, h }) {
  const s = h.sel
  if (!s && h.plan) return <div className="sel panel empty"><p>Pick something on the right and click where it should stand; the right button puts it away. Attackers come from the south, across the dotted line.</p></div>
  if (!s && h.mode === 'raid') return <div className="sel panel empty"><p>Drag a box around your squads, or press {keyLabel(g.set.keys.army)} for all of them. Walls and guns are in the north; watch the ground for traps.</p></div>
  if (!s) return <div className="sel panel empty"><p>{h.faction === 'bloom' ? 'Nothing selected. Everything you can grow is on the right.' : h.faction === 'drift' ? 'Nothing selected. Pick the Hearth to build sleds.' : 'Nothing selected. Everything you can build is on the right; the nearest workers will do it.'}</p></div>
  if (s.kind === 'many') return <div className="sel panel many"><h3>{s.n} selected</h3><div className="groups">{s.groups.map((q) => <button key={q.t} className={q.t === s.sub ? 'on' : ''} title={`${q.name}. Click to give this kind its orders, double-click to select only them.`} onClick={() => g.lead(q.t)} onDoubleClick={() => g.select([...g.sel].filter((id) => g.w.ent(id)?.t === q.t))}><Pic id={(q.b ? 'b:' : 'u:') + q.t} s={44} /><b>{q.n}</b><Bar v={q.hp} c={q.hp > 0.5 ? '#7dff9a' : '#ff8a55'} /></button>)}</div>{s.queue?.length > 0 && <Queue q={s.queue} />}</div>
  const rime = s.t && UNITS[s.t]?.f === 'rime' && !s.b
  return <div className={'sel panel one' + (s.mine ? '' : ' foe')}>
    <div className="big">{rime ? <Icon n="skull" s={64} /> : <Pic id={(s.b ? 'b:' : 'u:') + s.t} s={84} />}</div>
    <div className="info"><h3>{s.name}{s.rank > 0 && <em>{'★'.repeat(s.rank)}</em>}{!s.mine && <small style={{ color: rime ? '#bfe9ff' : TEAM_COLORS[s.tint] }}>{s.owner}</small>}</h3>
      <div className="hp"><Bar v={s.hp / s.mhp} c={s.hp > s.mhp * 0.4 ? '#7dff9a' : '#ff8a55'} /><span>{s.hp} / {s.mhp}</span></div>
      {s.prog !== null && s.prog !== undefined && <div className="hp"><Bar v={s.prog} c="#ffc75a" /><span>{Math.floor(s.prog * 100)}% built</span></div>}
      {s.warm !== undefined && <div className="hp"><Bar v={s.warm} c={s.warm > 0.35 ? '#ffb066' : '#6fc4ff'} /><span>Warmth</span></div>}{s.fuel !== undefined && <div className="hp"><Bar v={s.fuel} c={s.fuel > 0.3 ? '#ffc75a' : '#ff6a55'} /><span>Fuel</span></div>}
      <div className="stats">{s.stats.map(([k, v]) => <span key={k}><small>{k}</small>{v}</span>)}</div>{(s.status || s.weak) && <p className="status">{s.weak || s.status}</p>}</div>
    {s.b && s.mine ? <div className="make">{s.hatch && <div className="hatch"><Pic id={'u:' + s.hatch.t} s={40} /><span>Hatching {UNITS[s.hatch.t].name}<Bar v={s.hatch.k} c="#ffc75a" /></span></div>}{s.queue?.length > 0 && <Queue q={s.queue} on={(i) => g.send({ k: 'cancel', id: s.id, i })} />}{!s.queue?.length && !s.hatch && <p className="desc">{s.desc}</p>}</div> : <p className="desc make">{s.desc}</p>}
  </div>
}
function Card({ g, h, keys }) {
  const [over, setOver] = useState(-1), c = h.card[over]
  return <div className="card panel" onPointerLeave={() => setOver(-1)}>
    {h.card.map((b, i) => (b ? <button key={i} className={['slot', b.poor && 'poor', b.why && 'locked', b.on && 'on', b.done && 'done', b.big && 'ult'].filter(Boolean).join(' ')} onPointerEnter={() => setOver(i)} onClick={(e) => g.act(i, { shift: e.shiftKey })} aria-label={b.name}>{b.pic ? <Pic id={b.pic} s={46} /> : <Icon n={b.icon} s={26} />}<kbd>{keyLabel(keys.cards[i])}</kbd>{b.cool > 0 && <><i className="cool" style={{ height: `${b.cool * 100}%` }} /><em>{b.secs}</em></>}</button> : <span key={i} className="slot none" />))}
    {c && <div className="tip panel"><h4>{c.name}<kbd>{keyLabel(keys.cards[over])}</kbd></h4>{c.cost && <p><Cost cost={c.cost} names={h.names} poor={c.poor} />{c.pop > 0 && <span className="pop"><Icon n="pop" s={13} />{c.pop}</span>}{c.secs2 && <span className="pop">{c.secs2} s</span>}</p>}<p>{c.desc}</p>{c.note && <p className="dim">{c.note}</p>}{c.why && <p className="why">{c.why}</p>}</div>}
  </div>
}
function Alerts({ g }) {
  const A = useStore(g.store, (s) => s.alerts); return <ol className="alerts" aria-live="polite">{A.map((a) => <li key={a.id} className={a.kind}>{a.x !== undefined ? <button onClick={() => g.scene.look(a.x, a.z + 3)}>{a.text}</button> : a.text}</li>)}</ol>
}
export function Hud({ g }) {
  const h = useStore(g.store, (s) => s.hud), panel = useStore(g.store, (s) => s.panel), note = useStore(g.store, (s) => s.note), hint = useStore(g.store, (s) => s.hint), set = useStore(g.store, (s) => s.set), kind = useStore(g.store, (s) => s.kind), box = useRef(null)
  useEffect(() => { g.onBox((a, b, c, d) => { const e = box.current; if (!e) return; if (a === undefined) { e.style.display = 'none'; return } Object.assign(e.style, { display: 'block', left: `${Math.min(a, c)}px`, top: `${Math.min(b, d)}px`, width: `${Math.abs(a - c)}px`, height: `${Math.abs(b - d)}px` }) }); return () => g.onBox(null) }, [g])
  if (!h) return null
  return <div className={'hud f-' + h.faction + (kind === 'replay' ? ' replay' : '')} style={{ '--team': TEAM_COLORS[h.tint] }}>
    <div ref={box} className="box" /><Top g={g} h={h} /><Alerts g={g} />
    {(hint || note) && <div className={'note ' + (hint ? '' : note.kind)} key={hint || note.n}>{hint || note.text}</div>}
    {!h.plan && <div className="left"><Hero g={g} h={h} keys={set.keys} />{h.mode !== 'raid' && <button className={'flat ecob' + (h.work.idle > 0 && h.faction === 'foundry' ? ' hot' : '')} onClick={() => g.store.set({ panel: panel === 'economy' ? '' : 'economy' })}><Icon n="coins" s={15} />Economy{h.work.idle > 0 && h.faction === 'foundry' && <b>{h.work.idle} idle</b>}<kbd>{keyLabel(set.keys.economy)}</kbd></button>}</div>}
    {panel === 'economy' && <Economy g={g} h={h} />}{panel === 'doctrine' && <Doctrine g={g} h={h} />}
    <Selection g={g} h={h} /><Card g={g} h={h} keys={set.keys} />
  </div>
}
export { Bar, Cost }
