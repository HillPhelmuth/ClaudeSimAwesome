import { useEffect, useMemo, useRef } from 'react'
import { draw, headshot } from '../render/portrait.js'
import { useStore } from './store.js'

export const useUi = (game, f) => useStore(game.ui, f)
// a button that makes the right noises
export function Btn({ game, on, children, className = '', snd = 'ok', first, ...p }) {
  const r = useRef(); useEffect(() => { if (first) r.current?.focus({ preventScroll: true }) }, [first])
  return <button ref={r} type="button" className={`btn ${className}`} data-first={first ? '' : undefined} onFocus={() => game.sound.ui('move')} onMouseEnter={(e) => { if (document.activeElement !== e.currentTarget && !e.currentTarget.disabled) e.currentTarget.focus({ preventScroll: true }) }} onClick={(e) => { game.sound.start(); if (snd) game.sound.ui(snd); on?.(e) }} {...p}>{children}</button>
}
export const Head = ({ id, pal = 0, e = null, ghost = false }) => { const s = useMemo(() => headshot(id, pal, e, ghost), [id, pal, e, ghost]); return <img className="headshot" src={s} alt="" draggable={false} /> }
export function Full({ id, pal = 0, pose = 'idle', t = 0, flip = false, w = 560, h = 640, box, ghost = false, e = null, className = '' }) { const s = useMemo(() => draw(id, { pal, pose, t, w, h, box: box ?? [-120, -8, 130, 232], ghost, e }), [id, pal, pose, t, w, h, box, ghost, e]); return <img className={`full ${className}`} style={flip ? { transform: 'scaleX(-1)' } : null} src={s} alt="" draggable={false} /> }
export const Range = ({ label, value, min, max, step = 1, on, show }) => <label className="row"><span>{label}</span><input type="range" min={min} max={max} step={step} value={value} onInput={(e) => on(+e.target.value)} onChange={() => {}} /><b>{show ? show(value) : value}</b></label>
export const Toggle = ({ game, label, value, on, hint }) => <button type="button" className={`row tog ${value ? 'on' : ''}`} aria-pressed={!!value} onFocus={() => game.sound.ui('move')} onClick={() => { game.sound.ui('ok'); on(!value) }}><span>{label}{hint && <small>{hint}</small>}</span><i>{value ? 'On' : 'Off'}</i></button>
export const Choice = ({ game, label, value, options, on }) => <div className="row choice" role="group" aria-label={label}><span>{label}</span><div>{options.map(([v, t]) => <button type="button" key={v} aria-pressed={v === value} className={v === value ? 'on' : ''} onFocus={() => game.sound.ui('move')} onClick={() => { game.sound.ui('ok'); on(v) }}>{t}</button>)}</div></div>
