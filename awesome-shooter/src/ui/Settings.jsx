import { useEffect, useState } from 'react'
import { ACTIONS, DEFAULT_BINDS, keyName } from '../input.js'
import { Difficulty } from './Menu.jsx'

const pct = (v) => Math.round(v * 100) + '%'
const TABS = { play: 'Play', picture: 'Picture', sound: 'Sound', keys: 'Controls' }

export default function Settings({ game, back }) {
  const [tab, setTab] = useState('play'), [o, setO] = useState(game.save.opt), [diff, setDiff] = useState(game.save.difficulty), [wait, setWait] = useState(null), [sure, setSure] = useState(false)
  const put = (x) => { game.setOpt(x); setO({ ...game.save.opt }) }
  useEffect(() => () => game.input.listen(null), [game])
  const Slide = (k, label, min, max, step, show = pct) => <label key={k} className="row"><span>{label}</span><input type="range" min={min} max={max} step={step} value={o[k]} onChange={(e) => put({ [k]: +e.target.value })} /><output>{show(o[k])}</output></label>
  const Flip = (k, label, note) => <button key={k} className="row flip" role="switch" aria-checked={o[k]} onClick={() => put({ [k]: !o[k] })}><span>{label}{note && <small>{note}</small>}</span><i>{o[k] ? 'On' : 'Off'}</i></button>
  const Pick = (k, label, list) => <div key={k} className="row"><span>{label}</span><div className="pick">{list.map(([v, n]) => <button key={v} className={o[k] === v ? 'on' : ''} onClick={() => put({ [k]: v })}>{n}</button>)}</div></div>
  // The next key or button pressed becomes the binding. Whatever used it before gives it up.
  const bind = (a, slot) => {
    setWait(a + slot)
    game.input.listen((code) => {
      setWait(null)
      if (code === 'Escape') return
      const b = Object.fromEntries(Object.entries(game.save.opt.binds).map(([k, l]) => [k, l.filter((c) => c !== code)])), l = [...game.save.opt.binds[a]]
      l[slot] = code; b[a] = [...new Set(l.filter((c, i) => c && (i === slot || c !== code)))]; put({ binds: b })
    })
  }
  return (
    <main className="screen page">
      <header><h2>Settings</h2><div className="tabs" role="tablist">{Object.entries(TABS).map(([k, n]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{n}</button>)}</div><button data-back="" onClick={back}>Back</button></header>
      <div className="rows">
        {tab === 'play' && <>
          <Difficulty value={diff} onPick={(d) => { game.setDifficulty(d); setDiff(d) }} />
          {Flip('hints', 'Hints', 'Short tips the first time something matters')}
          {Flip('stop', 'Hit-stop', 'The world catches for a moment on a heavy blow')}
          {Flip('blood', 'Blood')}
          {sure ? <div className="row"><span>Erase every level, record and setting?</span><div className="pick"><button onClick={() => game.erase()}>Erase</button><button onClick={() => setSure(false)}>Keep</button></div></div> : <button className="row flip" onClick={() => setSure(true)}><span>Erase progress</span><i>…</i></button>}
        </>}
        {tab === 'picture' && <>
          {Pick('quality', 'Quality', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']])}
          {Flip('adaptive', 'Keep it smooth', 'Lowers the resolution when frames take too long')}
          {Slide('fov', 'Field of view', 80, 120, 1, (v) => v + '°')}
          {Slide('shake', 'Screen shake', 0, 1.5, 0.1)}
          {Flip('flashes', 'Reduced flashes', 'Softer muzzle flashes and no black-and-white impact frames')}
        </>}
        {tab === 'sound' && <>{Slide('master', 'Everything', 0, 1, 0.05)}{Slide('sfx', 'Effects', 0, 1, 0.05)}{Slide('music', 'Music', 0, 1, 0.05)}</>}
        {tab === 'keys' && <>
          {Slide('sens', 'Mouse speed', 0.2, 3, 0.05)}{Slide('padSens', 'Stick speed', 0.4, 2, 0.05)}{Flip('invertY', 'Invert up and down')}{Flip('assist', 'Aim assist', 'Gamepad only')}{Flip('rumble', 'Rumble', 'Gamepad only')}
          <div className="binds">{Object.entries(ACTIONS).map(([a, n]) => <div key={a}><span>{n}</span>{[0, 1].map((i) => <button key={i} className={wait === a + i ? 'on' : ''} aria-label={`${n}, ${i ? 'second' : 'first'} key`} onClick={() => bind(a, i)}>{wait === a + i ? 'Press…' : keyName(o.binds[a][i])}</button>)}</div>)}</div>
          <button className="row flip" onClick={() => put({ binds: structuredClone(DEFAULT_BINDS) })}><span>Put all keys back</span><i>Reset</i></button>
        </>}
      </div>
    </main>
  )
}
