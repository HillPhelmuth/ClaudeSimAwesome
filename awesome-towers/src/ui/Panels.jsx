import { useEffect, useRef, useState } from 'react'
import { CLASSES, CLASS_IDS } from '../content/classes.js'
import { ENEMIES } from '../content/enemies.js'
import { ITEMS, ITEM_IDS } from '../content/items.js'
import { RECIPES, TOWERS, towerStats, towersFor } from '../content/towers.js'
import { MAPS } from '../maps/index.js'
import { DIFFS } from '../sim/world.js'
import { num } from './format.js'
import { Key } from './Hud.jsx'
import { drawMini } from './minimap.js'
import { ITEM_ART } from './thumbs.js'

const Tile = ({ id, thumbs, on, onClick, big, locked }) => { const it = ITEMS[id]; return <button className={'gear ' + it.slot + (on ? ' on' : '') + (big ? ' big' : '') + (locked ? ' locked' : '')} onClick={onClick} disabled={locked}><img src={thumbs[ITEM_ART[id]]} alt="" /><div><h4>{locked ? 'Not found yet' : it.name}</h4>{!locked && <p>{it.text}</p>}<small>{locked ? '' : it.for ? CLASSES[it.for].name + ' only' : it.slot === 'tower' ? 'Towers' : 'Any class'}</small></div></button> }

export function ClassCards({ cls, thumbs, onPick, why }) {
  return <div className="classes">{CLASS_IDS.map((id) => { const c = CLASSES[id]; return <button key={id} style={{ '--cls': c.color }} className={cls === id ? 'on' : ''} disabled={!!why && cls !== id} onClick={() => onPick(id)}>
    <img src={thumbs[id]} alt="" /><h3>{c.who}<em>{c.name}</em></h3><p>{c.blurb}</p>
    <dl><dt>Left</dt><dd>{c.kit.lmb}</dd><dt>Right</dt><dd>{c.kit.rmb}</dd><dt>Q</dt><dd>{c.kit.q}</dd><dt>R</dt><dd>{c.kit.r}</dd></dl>
    <div className="own">{c.towers.map((t) => <span key={t}><img src={thumbs[t]} alt="" />{TOWERS[t].name}</span>)}</div>
  </button> })}</div>
}
export function Gear({ owned, equip, onEquip, thumbs }) {
  const flip = (id) => onEquip(equip.includes(id) ? equip.filter((x) => x !== id) : equip.length < 4 ? [...equip, id] : equip)
  return <div className="stash"><h3>Gear <em>{equip.length} of 4 worn</em></h3>{!owned.length && <p className="muted">Nothing yet. Milestone waves and bosses offer one of three.</p>}<div className="gears">{ITEM_IDS.filter((i) => owned.includes(i)).map((id) => <Tile key={id} id={id} thumbs={thumbs} on={equip.includes(id)} onClick={() => flip(id)} />)}</div></div>
}
export function HeroPanel({ s, game, thumbs, onClose }) {
  const [owned] = useState(() => [...new Set([...game.save.owned, ...s.owned])]), busy = s.phase === 'combat', why = busy && !s.core7 ? 'Swap at the core during a wave' : busy && s.hero.swapCd > 0 ? `Swap ready in ${Math.ceil(s.hero.swapCd)}s` : ''
  return <div className="panel wide"><header><h1>Class and gear</h1><button className="x" onClick={onClose}>Back to the hall</button></header>{why && <p className="warn">{why}</p>}<ClassCards cls={s.hero.cls} thumbs={thumbs} why={why} onPick={(c) => game.swap(c)} />{busy ? <p className="muted">Gear changes between waves.</p> : <Gear owned={owned} equip={s.hero.items} thumbs={thumbs} onEquip={(i) => game.equip(i)} />}</div>
}
export function LootPanel({ s, game, thumbs }) {
  useEffect(() => { const f = (e) => { const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code); if (i >= 0 && s.offer?.[i]) game.loot(i) }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f) }, [s.offer, game])
  return <div className="panel loot"><header><h1>Choose one</h1></header><p className="muted">{s.hero.items.length < 4 ? 'You put it on right away, and it stays in your stash for good.' : 'It goes to your stash. All four gear slots are full.'}</p><div className="offer">{(s.offer ?? []).map((id) => <Tile key={id} id={id} thumbs={thumbs} big onClick={() => game.loot(s.offer.indexOf(id))} />)}</div></div>
}
export function MapPanel({ s, game, thumbs, onClose }) {
  const ref = useRef(null)
  useEffect(() => { if (ref.current) drawMini(ref.current, game) }, [s, game])
  const seen = [...game.w.seen, ...(s.next ?? []).map((n) => n.type)].filter((v, i, a) => a.indexOf(v) === i)
  return <div className="panel wide mapp"><header><h1>{s.map}</h1><button className="x" onClick={onClose}>Close</button></header><div className="cols"><canvas ref={ref} width="460" height="460" /><div>
    <h3>{s.layout}</h3><p>{s.layoutDesc}</p><h3>Set these off</h3><ul className="plain">{s.hazards.map((z) => <li key={z.id}><b>{z.name}</b> {z.tip}</li>)}</ul><h3>Enemies</h3><ul className="foes">{seen.map((t) => <li key={t}><img src={thumbs[t]} alt="" /><div><b>{ENEMIES[t].name}</b> {ENEMIES[t].tip}</div></li>)}</ul></div></div></div>
}
export const Fusions = ({ thumbs }) => <div className="fusions">{RECIPES.map((r) => <div key={r.to}><img src={thumbs[r.a]} alt="" /><span>+</span><img src={thumbs[r.b]} alt="" /><span>=</span><img className="to" src={thumbs[r.to]} alt="" /><div><b>{TOWERS[r.to].name}</b><small>{TOWERS[r.a].name} and {TOWERS[r.b].name}</small><p>{TOWERS[r.to].tip} {TOWERS[r.to].act}</p></div></div>)}</div>
const Towers = ({ thumbs }) => <table className="towers"><thead><tr><th>Tower</th><th>Cost</th><th>Damage</th><th>Fire rate</th><th>Range</th><th>DPS</th><th>Hits</th></tr></thead><tbody>{Object.keys(TOWERS).map((id) => {
  const t = TOWERS[id], v = towerStats(id)
  return <tr key={id} className={t.hybrid ? 'hy' : ''}><th><img src={thumbs[id]} alt="" />{t.name}</th><td>{t.cost}</td>{v.none ? <><td>–</td><td>–</td><td>–</td><td>–</td><td>{v.none}</td></> : <><td>{num(v.dmg)}</td><td>{v.perSec ? num(v.perSec) + '/s' : v.when}</td><td>{v.range ? v.range + ' m' : 'Contact'}</td><td>{v.dps ? num(v.dps) : '–'}</td><td>{v.hits}</td></>}</tr>
})}</tbody></table>
const KEYS = [['W A S D', 'Move'], ['Space', 'Jump, again in the air, hold to glide'], ['Shift', 'Dash'], ['C', 'Slam'], ['F', 'Grapple'], ['Mouse', 'Weapon and second attack'], ['Q  R', 'Abilities'], ['E', 'Repair, levers, build faster'], ['1 to 6', 'Pick a tower'], ['Wheel  T', 'Turn it'], ['Alt', 'Place without fusing'], ['V', 'Move a tower between waves'], ['X', 'Sell'], ['Z  Y', 'Undo, redo'], ['G', 'Start the wave'], ['H', 'Class and gear'], ['Tab', 'Map'], ['Esc', 'Pause']]
export const Controls = () => <dl className="keys">{KEYS.map(([k, t]) => <div key={k}><dt>{k.split('  ').map((x) => <Key key={x}>{x}</Key>)}</dt><dd>{t}</dd></div>)}</dl>
const Combos = [['Oil, then fire', 'Sustained burn that spreads along the floor'], ['Water, then cold', 'Freezes at once'], ['Frozen, then slam', 'Shatters and hurts everything around'], ['Water, then lightning', 'Conducts to everyone who is wet'], ['Burning, then water', 'Steam that blinds'], ['Frozen, then fire', 'Cracks armor']]
export const Guide = ({ thumbs }) => <><h3>Controls</h3><Controls /><h3>Elements</h3><dl className="combos">{Combos.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl><h3>Towers</h3><p className="muted">DPS is damage per second to one enemy that takes every hit. Extra targets and burning come on top. A fusion costs what its two towers cost.</p><Towers thumbs={thumbs} /><h3>Fusions</h3><p className="muted">Place the two towers next to each other.</p><Fusions thumbs={thumbs} /></>

export function Options({ opt, onChange, onWipe }) {
  const [sure, setSure] = useState(false), set = (k) => (v) => onChange({ ...opt, [k]: v })
  const Slide = (k, label, min, max, step, show = (v) => Math.round(v * 100) + '%') => <label key={k}><span>{label}</span><input type="range" min={min} max={max} step={step} value={opt[k]} onChange={(e) => set(k)(+e.target.value)} /><b>{show(opt[k])}</b></label>
  const Tick = (k, label) => <label key={k} className="tick"><input type="checkbox" checked={opt[k]} onChange={(e) => set(k)(e.target.checked)} /><span>{label}</span></label>
  return <div className="options">{Slide('sens', 'Mouse speed', 0.2, 3, 0.05)}{Slide('fov', 'Field of view', 55, 95, 1, (v) => v + '°')}{Slide('shake', 'Camera shake', 0, 1, 0.1)}{Slide('master', 'Volume', 0, 1, 0.05)}{Slide('sfx', 'Effects', 0, 1, 0.05)}{Slide('music', 'Music', 0, 1, 0.05)}
    <label><span>Graphics</span><select value={opt.quality} onChange={(e) => set('quality')(e.target.value)}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label>
    {Tick('adaptive', 'Lower the resolution when frames run slow')}{Tick('invertY', 'Invert vertical look')}{Tick('numbers', 'Damage numbers')}{Tick('tips', 'Tips while playing')}
    {onWipe && <button className="quiet" onClick={() => (sure ? onWipe() : setSure(true))}>{sure ? 'Click again to erase gear and progress' : 'Erase progress'}</button>}</div>
}
export function PausePanel({ game, thumbs, opt, onOpt, onQuit }) {
  const [tab, setTab] = useState('')
  return <div className={'panel ' + (tab ? 'wide' : 'slim')}><header><h1>Paused</h1></header><nav className="row"><button className="go" onClick={() => game.play()}>Resume</button><button onClick={() => setTab(tab === 'o' ? '' : 'o')}>Options</button><button onClick={() => setTab(tab === 'g' ? '' : 'g')}>Guide</button><button onClick={() => game.start(game.run.id, game.run)}>Restart map</button><button onClick={onQuit}>Leave map</button></nav>{tab === 'o' && <Options opt={opt} onChange={onOpt} />}{tab === 'g' && <Guide thumbs={thumbs} />}</div>
}
export function EndPanel({ s, game, thumbs, onQuit }) {
  const won = s.phase === 'won', st = s.stats, i = MAPS.findIndex((m) => m.id === s.mapId), next = won && !s.endless && MAPS[i + 1], syn = Object.values(st.syn).reduce((a, b) => a + b, 0), re = Object.values(st.reactions).reduce((a, b) => a + b, 0)
  return <div className="panel slim end"><header><h1>{won ? `${s.map} holds` : s.endless ? `You reached wave ${s.wave}` : 'The core is gone'}</h1></header>{!won && !s.endless && <p>You made it to wave {s.wave} of {s.waves}.</p>}{won && <p>Endless is open on this map.</p>}
    <dl className="stats">{[['Enemies defeated', st.kills], ['Tower synergies', syn], ['Element reactions', re], ['Towers fused', st.merges], ['Weak points hit', st.weak], ['Knocked into pits', st.pits], ['Hazards set off', st.hazards], ['Perfect repairs', st.perfect]].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    {s.gained.length > 0 && <div className="gears">{s.gained.map((id) => <Tile key={id} id={id} thumbs={thumbs} />)}</div>}
    <nav className="row">{next ? <button className="go" onClick={() => game.start(next.id, { difficulty: game.run.difficulty })}>On to {next.name}</button> : null}<button className={next ? '' : 'go'} onClick={() => game.start(game.run.id, game.run)}>{won ? 'Play again' : 'Try again'}</button><button onClick={onQuit}>Main menu</button></nav></div>
}

export function Menu({ game, save, thumbs, onSave, onWipe }) {
  const [tab, setTab] = useState('play'), [map, setMap] = useState(() => MAPS.find((m) => !save.cleared[m.id])?.id ?? 'gate'), [endless, setEndless] = useState(false), m = MAPS.find((x) => x.id === map), can = !!save.cleared[map]
  useEffect(() => { game.showcase(map) }, [game, map])
  const set = (p) => onSave({ ...save, ...p })
  return <div className="menu"><div className="title"><h1>Hollowspire</h1><p>Build it, fuse it, then jump in and swing.</p></div>
    <nav className="tabs">{[['play', 'Play'], ['hero', 'Class and gear'], ['guide', 'Guide'], ['options', 'Options']].map(([k, t]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t}</button>)}</nav>
    {tab === 'play' && <section className="playtab"><div className="maps">{MAPS.map((x) => <button key={x.id} className={x.id === map ? 'on' : ''} style={{ '--a': x.theme.sky[1], '--b': x.theme.sky[2] }} onClick={() => { setMap(x.id); setEndless(false) }}><h3>{x.name}</h3><p>{x.blurb}</p><small>{x.waves.length} waves{save.cleared[x.id] ? `, held on ${DIFFS[save.cleared[x.id]].name}` : ''}{save.best[x.id] ? `, endless wave ${save.best[x.id]}` : ''}</small></button>)}</div>
      <div className="row diff">{Object.entries(DIFFS).map(([k, d]) => <button key={k} className={save.opt.difficulty === k ? 'on' : ''} onClick={() => set({ opt: { ...save.opt, difficulty: k } })}>{d.name}<small>{{ easy: 'Relaxed', normal: 'Intended', hard: 'Harsh' }[k]}</small></button>)}<button className={endless ? 'on' : ''} disabled={!can} onClick={() => setEndless(!endless)}>Endless<small>{can ? 'As long as you can' : 'Hold the map first'}</small></button></div>
      <div className="row start"><button className="go" onClick={() => game.start(map, { endless, difficulty: save.opt.difficulty })}>Defend {m.name}</button><span className="as"><img src={thumbs[save.cls]} alt="" />as {CLASSES[save.cls].who} the {CLASSES[save.cls].name}<button className="quiet" onClick={() => setTab('hero')}>Change</button></span></div></section>}
    {tab === 'hero' && <section className="scroll"><ClassCards cls={save.cls} thumbs={thumbs} onPick={(cls) => set({ cls })} /><p className="muted">All classes build {towersFor('ranger', CLASSES).slice(0, 4).map((t) => TOWERS[t].name).join(', ')}. You can swap class between waves.</p><Gear owned={save.owned} equip={save.equip} thumbs={thumbs} onEquip={(equip) => set({ equip })} /></section>}
    {tab === 'guide' && <section className="scroll"><Guide thumbs={thumbs} /></section>}
    {tab === 'options' && <section className="scroll"><Options opt={save.opt} onChange={(opt) => set({ opt })} onWipe={onWipe} /></section>}
  </div>
}
