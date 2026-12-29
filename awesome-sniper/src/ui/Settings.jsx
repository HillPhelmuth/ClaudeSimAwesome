import { useEffect, useState } from 'react'
import { ACTIONS, DEFAULT_BINDS, keyName } from '../input.js'

const pct = (v) => Math.round(v * 100) + ' %', TABS = { play: 'Play', picture: 'Picture', sound: 'Sound', keys: 'Controls' }
const HELP = [['spotter', 'Spotter', 'A partner reads the wind when asked and calls your misses. You carry a data card.'], ['guided', 'Guided', 'He also gives the finished correction, names your target and sets the focus.'], ['raw', 'Alone', 'No partner, no card, no place on the map.']]
export default function Settings({ game, back, inPlay }) {
  const [tab, setTab] = useState('play'), [o, setO] = useState(game.save.opt), [wait, setWait] = useState(null), [sure, setSure] = useState(false), put = (x) => { game.setOpt(x); setO({ ...game.save.opt }) }
  useEffect(() => () => game.input.listen(null), [game])
  const Slide = (k, label, min, max, step, show = pct) => <label key={k} className="row"><span>{label}</span><input type="range" min={min} max={max} step={step} value={o[k]} onChange={(e) => put({ [k]: +e.target.value })} /><output>{show(o[k])}</output></label>
  const Flip = (k, label, note) => <button key={k} className="flip" role="switch" aria-checked={o[k]} onClick={() => put({ [k]: !o[k] })}><span>{label}{note && <small>{note}</small>}</span></button>
  const Pick = (k, label, list) => <div key={k} className="row"><span>{label}</span><div className="pick">{list.map(([v, n]) => <button key={v} aria-pressed={o[k] === v} onClick={() => put({ [k]: v })}>{n}</button>)}</div></div>
  // the next key or button pressed becomes the binding; whatever used it before gives it up
  const bind = (a, slot) => { setWait(a + slot); game.input.listen((code) => { setWait(null); if (code === 'Escape') return; const b = Object.fromEntries(Object.entries(game.save.opt.binds).map(([k, l]) => [k, l.filter((c) => c !== code)])), l = [...game.save.opt.binds[a]]; l[slot] = code; b[a] = [...new Set(l.filter((c, i) => c && (i === slot || c !== code)))]; put({ binds: b }) }) }
  return (
    <main className="settings" data-screen="">
      <header><button className="back" data-back="" onClick={back}>Back</button><h2>Settings</h2><div className="tabs" role="tablist">{Object.entries(TABS).map(([k, n], i) => <button key={k} role="tab" autoFocus={!i} aria-selected={tab === k} onClick={() => setTab(k)}>{n}</button>)}</div></header>
      <div className="rows">
        {tab === 'play' && <>
          <h3>Help</h3><div className="cards">{HELP.map(([v, n, t]) => <button key={v} aria-pressed={o.help === v} onClick={() => put({ help: v })}><b>{n}</b><small>{t}</small></button>)}</div>{inPlay && <p className="note">Working alone, or taking the partner back, counts from the next contract.</p>}
          {Pick('bulletCam', 'Bullet camera', [['off', 'Off'], ['key', 'Key shots'], ['all', 'Every hit']])}
          {Flip('blood', 'Blood', 'Wounds and stains')}{Flip('hud', 'Readouts', 'Stance, pulse, rounds, compass and what the scope knobs say')}{Flip('captions', 'Enemy voices in writing', 'When they are close enough to hear')}{Flip('voices', 'Spoken calls', 'Your spotter speaks, in the voice your computer has')}
          {!inPlay && (sure ? <div className="row"><span>Erase every record, zero and setting?</span><div className="pick"><button onClick={() => game.erase()}>Erase</button><button onClick={() => setSure(false)}>Keep</button></div></div> : <button className="plain" onClick={() => setSure(true)}>Erase everything…</button>)}
        </>}
        {tab === 'picture' && <>{Pick('quality', 'Quality', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']])}{game.engine && game.engine.q.name !== o.quality && <p className="note">Quality changes when the page reloads. {!inPlay && <button className="plain" onClick={() => location.reload()}>Reload now</button>}</p>}{Flip('adaptive', 'Keep it smooth', 'Draws fewer pixels when frames take too long')}{Slide('fov', 'Field of view', 50, 85, 1, (v) => v + '°')}{Slide('shake', 'Camera shake', 0, 1.5, 0.1)}</>}
        {tab === 'sound' && <>{Slide('master', 'Everything', 0, 1, 0.05)}{Slide('sfx', 'Shots, steps and voices', 0, 1, 0.05)}{Slide('ambient', 'Wind, rain and river', 0, 1, 0.05)}<p className="note">Headphones help. Sound tells you where a shot came from and how far.</p></>}
        {tab === 'keys' && <>
          {Slide('sens', 'Mouse speed', 0.2, 3, 0.05)}{Slide('scopeSens', 'Mouse speed through the scope', 0.2, 3, 0.05)}{Slide('padSens', 'Stick speed', 0.4, 2, 0.05)}{Flip('invertY', 'Invert up and down')}{Flip('holdScope', 'Hold to look through the scope', 'Off: press once to look, again to stop')}{Flip('rumble', 'Rumble', 'Gamepad only')}
          {Object.entries(ACTIONS).map(([g, l]) => <div key={g} className="binds"><h3>{g}</h3>{Object.entries(l).map(([a, n]) => <div key={a}><span>{n}</span>{[0, 1].map((i) => <button key={i} aria-pressed={wait === a + i} aria-label={`${n}, ${i ? 'second' : 'first'} key`} onClick={() => bind(a, i)}>{wait === a + i ? 'Press…' : keyName(o.binds[a][i])}</button>)}</div>)}</div>)}
          <button className="plain" onClick={() => put({ binds: structuredClone(DEFAULT_BINDS) })}>Put all keys back</button>
        </>}
      </div>
    </main>
  )
}
