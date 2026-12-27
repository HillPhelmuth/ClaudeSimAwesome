import { useState } from 'react'
import { LEVELS } from '../ai/ai.js'
import { FACTIONS } from '../content/factions.js'
import { MAP_IDS, mapById } from '../maps/index.js'
import { Match } from '../play/match.js'
import { load, save } from '../play/settings.js'
import { FactionPick, HeroPick, MapPic, Seg } from './bits.jsx'
import { anyFaction, heroOf, newSeed } from './util.js'

const LV = [1, 2, 3, 4].map((k) => [k, LEVELS[k].name, LEVELS[k].desc])
const Rival = ({ name, v, on }) => <div className="rival"><b>{name}</b><Seg label={`${name}: side`} v={v.f} on={(f) => on({ ...v, f })} list={[['any', 'Any'], ...['foundry', 'drift', 'bloom'].map((f) => [f, FACTIONS[f].short])]} /><Seg label={`${name}: strength`} v={v.lv} on={(lv) => on({ ...v, lv })} list={LV} /></div>
export function Skirmish({ g }) {
  const [o, setO] = useState(() => load('skirmish', { f: 'foundry', hero: '', map: 'fords', foe: { f: 'any', lv: 1 }, foe2: { f: 'any', lv: 1 }, pal: { f: 'any', lv: 2 } })), put = (p) => { const n = { ...o, ...p }; setO(n); save('skirmish', n) }, m = mapById(o.map), four = m.players > 2
  const go = () => {
    const side = (r, ally) => { const f = anyFaction(r.f); return { f, ai: r.lv, ally, hero: FACTIONS[f].heroes[Math.floor(Math.random() * 2)], name: `${LEVELS[r.lv].name} computer` } }
    const me = { f: o.f, ally: 0, hero: heroOf(o.f, o.hero), name: g.set.name || 'You' }, a = side(o.foe, 1), teams = four ? [me, a, side(o.pal, 0), side(o.foe2, 1)] : [me, a]
    g.onceMore(() => g.start(new Match({ map: o.map, seed: newSeed(), teams, mode: { k: 'skirmish' } })))
  }
  return <section className="page"><h2>Skirmish</h2><p className="lead">Break every main building of the other side, or hold more heat vents until their resolve runs out. From minute 15 the Long Night speeds that up.</p>
    <FactionPick v={o.f} on={(f) => put({ f })} /><p className="pitch">{FACTIONS[o.f].pitch}</p><HeroPick f={o.f} v={o.hero} on={(hero) => put({ hero })} />
    <fieldset className="pick"><legend>Map</legend><div className="maps">{MAP_IDS.map((id) => <button key={id} type="button" className={o.map === id ? 'on' : ''} aria-pressed={o.map === id} onClick={() => put({ map: id })}><MapPic id={id} s={96} /><b>{mapById(id).name}</b><small>{mapById(id).players > 2 ? '2 v 2' : '1 v 1'}</small></button>)}</div><p className="pitch">{m.desc}</p></fieldset>
    <fieldset className="pick"><legend>{four ? 'Everyone else' : 'Opponent'}</legend><Rival name={four ? 'Enemy 1' : 'Enemy'} v={o.foe} on={(foe) => put({ foe })} />{four && <><Rival name="Enemy 2" v={o.foe2} on={(foe2) => put({ foe2 })} /><Rival name="Partner" v={o.pal} on={(pal) => put({ pal })} /></>}<small>{LEVELS[o.foe.lv].desc}</small></fieldset>
    <div className="go"><button className="main" onClick={go}>Start the match</button></div></section>
}
