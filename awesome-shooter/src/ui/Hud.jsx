import { useEffect, useRef } from 'react'
import { WEAPONS } from '../sim/weapons.js'
import { GunIcon, KeyIcon } from './icons.jsx'
import { bindName } from './names.js'
import { overlay } from './overlay.js'

// Hints name the control you are really using: "{jump}" becomes "Space" or "A".
const fill = (game, s) => s.split(/(\{\w+\})/).map((x, i) => (x[0] === '{' ? <kbd key={i}>{bindName(game, x.slice(1, -1))}</kbd> : x))

export default function Hud({ game, hud }) {
  const box = useRef(null)
  useEffect(() => game.attach(overlay(box.current)), [game])
  if (!hud) return <div className="hud"><div ref={box} className="aim" /></div>
  const low = hud.hp <= 30, cur = hud.owned.indexOf(hud.cur)
  return (
    <div className="hud">
      <div ref={box} className="aim" />
      <div className={'plate vit' + (low ? ' low' : '')}>
        <div className="stat hp"><b>{hud.hp}</b><i><u style={{ width: Math.min(100, hud.hp / hud.maxHp * 100) + '%' }} />{hud.hp > hud.maxHp && <s style={{ width: Math.min(100, (hud.hp - hud.maxHp) / hud.maxHp * 100) + '%' }} />}</i></div>
        <div className="stat ar"><b>{hud.armor}</b><i><u style={{ width: Math.min(100, hud.armor) + '%' }} /></i></div>
      </div>
      {hud.keys.length > 0 && <div className="keys">{hud.keys.map((k) => <KeyIcon key={k} k={k} />)}</div>}
      <div className="arms">
        <ol>{hud.owned.map((i, n) => <li key={i} className={(i === hud.cur ? 'on' : '') + (hud.ammo[n] === 0 ? ' dry' : '')}><small>{i}</small><GunIcon i={i} /></li>)}</ol>
        <div className={'plate ammo' + (hud.low ? ' low' : '')}><b>{hud.ammo[cur]}</b><span>{WEAPONS[hud.cur].name}</span></div>
      </div>
      <div className="notes">{hud.notes.filter((n) => n.kind !== 'hint').map((n) => <p key={n.id} className={n.kind}>{n.text}</p>)}</div>
      {!hud.dead && hud.notes.filter((n) => n.kind === 'hint').slice(-1).map((n) => <div key={n.id} className="hint">{fill(game, n.text)}</div>)}
      {hud.boss !== null && <div className="boss"><span>{hud.bossName}</span><i><u style={{ width: hud.boss * 100 + '%' }} /></i></div>}
      {hud.dead && <div className="fallen"><h2>Snuffed out</h2><p>{fill(game, '{fire} to rise again')}</p></div>}
    </div>
  )
}
