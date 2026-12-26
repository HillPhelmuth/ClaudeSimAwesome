import { useMemo } from 'react'
import { useStore } from './store.js'
import { Btn, Paper, Pick, Screen } from './bits.jsx'
import { BOARDS, OUTFITS, boardArt } from '../render/looks.js'

const sheet = (b) => { const t = boardArt(b), c = document.createElement('canvas'); c.width = 512; c.height = 96; c.getContext('2d').drawImage(t.image, 0, 0, 1024, 192, 0, 0, 512, 96); t.dispose(); return c.toDataURL('image/webp', 0.85) }
export function Wardrobe({ game }) {
  const me = useStore(game.ui, (s) => s.me), art = useMemo(() => BOARDS.map(sheet), [])
  return <Screen className="side"><Paper /><h2>Wardrobe</h2><div className="scroll">
    <label className="field"><span>Name on the mountain</span><input type="text" maxLength={16} defaultValue={me.name} spellCheck="false" autoComplete="off" onBlur={(e) => game.outfit({ name: e.target.value.trim() || 'Rider' })} onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur() }} /></label>
    <h3>Outerwear</h3><div className="fits">{OUTFITS.map((o, i) => <button type="button" key={o.name} data-first={i === me.outfit || undefined} aria-pressed={i === me.outfit} onClick={() => { game.sfx('click'); game.outfit({ outfit: i }) }}><i style={{ background: `linear-gradient(180deg, ${o.pal[5]} 0 22%, ${o.pal[1]} 22% 40%, ${o.pal[0]} 40% 66%, ${o.pal[2]} 66%)` }} /><span>{o.name}</span></button>)}</div>
    <h3>Board</h3><div className="boards">{BOARDS.map((b, i) => <button type="button" key={b.brand} aria-pressed={i === me.board} onClick={() => { game.sfx('click'); game.outfit({ board: i }) }}><img src={art[i]} alt="" /><span>{b.brand} <small>{b.model}</small></span></button>)}</div>
    <Pick game={game} label="Stance" value={me.goofy ? 'goofy' : 'regular'} options={[['regular', 'Regular'], ['goofy', 'Goofy']]} onChange={(v) => game.outfit({ goofy: v === 'goofy' })} note="Regular rides left foot first, goofy right foot first." />
  </div><Btn game={game} className="done" onClick={() => game.page(null)}>Done</Btn></Screen>
}
