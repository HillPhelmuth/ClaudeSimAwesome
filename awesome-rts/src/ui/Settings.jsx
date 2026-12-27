import { useEffect, useState } from 'react'
import { KEYS, KEY_NAMES, keyLabel } from '../play/settings.js'
import { useStore } from './store.js'
import { Seg } from './bits.jsx'

const Slide = ({ n, v, on }) => <label className="slide"><span>{n}</span><input type="range" min="0" max="1" step="0.05" value={v} onChange={(e) => on(+e.target.value)} /><b>{Math.round(v * 100)}</b></label>
const Check = ({ n, d, v, on }) => <label className="tick"><input type="checkbox" checked={v} onChange={(e) => on(e.target.checked)} /><i /><span><b>{n}</b>{d && <small>{d}</small>}</span></label>
export function Settings({ g }) {
  const s = useStore(g.store, (x) => x.set), [wait, setWait] = useState(null), put = (p) => g.settings(p)
  useEffect(() => {
    if (!wait) return; g.rebind(true)
    const f = (e) => { e.preventDefault(); e.stopPropagation(); if (e.code !== 'Escape' && !/^(Digit|Control|Alt|Meta|Shift)/.test(e.code)) { const k = { ...s.keys, cards: [...s.keys.cards] }, all = Object.keys(KEY_NAMES), old = wait.i !== undefined ? k.cards[wait.i] : k[wait.k]; for (const n of all) if (k[n] === e.code) k[n] = old; k.cards = k.cards.map((c) => (c === e.code ? old : c)); if (wait.i !== undefined) k.cards[wait.i] = e.code; else k[wait.k] = e.code; g.settings({ keys: k }) } setWait(null) }
    addEventListener('keydown', f, true); return () => { removeEventListener('keydown', f, true); g.rebind(false) }
  }, [wait, g, s.keys])
  return <div className="settings">
    <fieldset><legend>Picture</legend><Seg label="Detail" v={s.quality} on={(quality) => put({ quality })} list={[['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]} /><small>Low also turns off the battle behind the menu. The picture gets coarser by itself when frames take too long.</small>
      <Check n="Calm picture" d="No screen shake, no flashes, thinner blizzards" v={s.calm} on={(calm) => put({ calm })} /><div className="row"><span>Health bars</span><Seg label="Health bars" v={s.bars} on={(bars) => put({ bars })} list={[['auto', 'When hurt'], ['all', 'Always'], ['min', 'Selected only']]} /></div><div className="row"><span>Size of the panels</span><Seg label="Size" v={s.size} on={(size) => put({ size })} list={[[0.9, 'Small'], [1, 'Normal'], [1.15, 'Large']]} /></div></fieldset>
    <fieldset><legend>Sound</legend><Slide n="Everything" v={s.master} on={(master) => put({ master })} /><Slide n="Music" v={s.music} on={(music) => put({ music })} /><Slide n="Effects" v={s.effects} on={(effects) => put({ effects })} /><Slide n="Answers from units" v={s.voices} on={(voices) => put({ voices })} /></fieldset>
    <fieldset><legend>Camera and help</legend><Check n="Move the camera at the edge of the screen" v={s.edge} on={(edge) => put({ edge })} /><div className="row"><span>Camera speed</span><Seg label="Camera speed" v={s.scroll} on={(scroll) => put({ scroll })} list={[[0.6, 'Slow'], [1, 'Normal'], [1.6, 'Fast']]} /></div><Check n="Advice during a match" d="Short hints when something needs attention" v={s.tips} on={(tips) => put({ tips })} /></fieldset>
    <fieldset className="keys"><legend>Keys</legend><small>Click one, then press the new key. The numbers 0 to 9 are always groups: Ctrl and a number sets one.</small>
      <div className="grid5">{s.keys.cards.map((k, i) => <button key={i} className={wait?.i === i ? 'hot' : ''} onClick={() => setWait({ i })} aria-label={`Command ${i + 1}`}>{wait?.i === i ? '…' : keyLabel(k)}</button>)}</div>
      <div className="keylist">{Object.entries(KEY_NAMES).map(([k, n]) => <button key={k} className={wait?.k === k ? 'hot' : ''} onClick={() => setWait({ k })}><span>{n}</span><kbd>{wait?.k === k ? '…' : keyLabel(s.keys[k])}</kbd></button>)}</div>
      <button onClick={() => put({ keys: KEYS })}>Back to the original keys</button></fieldset>
  </div>
}
