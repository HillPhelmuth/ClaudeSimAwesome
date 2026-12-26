// Small shared pieces.
import { useEffect, useRef } from 'react'
import { nice } from '../input/input.js'
import { padName } from './runs.js'

export function Disc({ grade = 'blue', size = 28, children }) { return <span className={`disc ${grade}`} style={{ '--d': `${size}px` }}><i /><b>{children}</b></span> }
// a sheet of trail map with contour lines traced from this mountain; its cut edge leans like the lettering
export function Paper({ full }) { return <div className={`paper ${full ? 'full' : ''}`} aria-hidden="true"><i /></div> }
export function Btn({ game, onClick, className = '', children, ...p }) { return <button type="button" className={`btn ${className}`} onClick={(e) => { game.sfx('click'); onClick?.(e) }} {...p}>{children}</button> }
export function Key({ game, a, pad }) { const c = game.opts.keys[a]; return <kbd>{pad ? padName(a) : a === 'body' ? 'Mouse' : nice(c ?? a)}</kbd> }
export function Slider({ label, value, min = 0, max = 1, step = 0.05, show, onChange, note }) {
  return <label className="slider"><span className="row"><span>{label}</span><output>{show ? show(value) : `${Math.round(value * 100)}%`}</output></span><input type="range" min={min} max={max} step={step} value={value} style={{ '--k': `${((value - min) / (max - min)) * 100}%` }} onChange={(e) => onChange(+e.target.value)} />{note && <small>{note}</small>}</label>
}
export function Toggle({ game, label, value, onChange, note }) { return <button type="button" role="switch" aria-checked={value} className="toggle" onClick={() => { game.sfx('click'); onChange(!value) }}><span>{label}{note && <small>{note}</small>}</span><i /></button> }
export function Pick({ game, label, value, options, onChange, disabled, note }) { return <div className="pick" role="group" aria-label={label}><span>{label}</span><div className="seg">{options.map(([id, name]) => <button type="button" key={id} disabled={disabled} aria-pressed={id === value} onClick={() => { game.sfx('click'); onChange(id) }}>{name}</button>)}</div>{note && <small>{note}</small>}</div> }
// puts focus on the first control of a screen so keys and a gamepad work at once
export function Screen({ className = '', children, ...p }) { const r = useRef(null); useEffect(() => { r.current?.querySelector('[data-first], button')?.focus({ preventScroll: true }) }, []); return <div ref={r} className={`screen ${className}`} {...p}>{children}</div> }
