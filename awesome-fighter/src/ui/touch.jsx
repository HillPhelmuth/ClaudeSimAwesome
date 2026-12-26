// On-screen controls: a stick that starts wherever your thumb lands, and buttons under the other one.
import { useEffect, useRef, useState } from 'react'
import { I } from '../sim/input.js'
import { useUi } from './parts.jsx'

const BTN = [['L', I.LT, 'Light', 3, 0], ['M', I.MD, 'Medium', 2, -0.35], ['H', I.HV, 'Heavy', 1, 0], ['S', I.SP, 'Special', 2.6, 1], ['F', I.FL, 'Flash', 1.6, 0.8], ['T', I.TH, 'Throw', 0.5, 1.15], ['D', I.DA, 'Dash', 3.6, 1.25]]
export function useTouch(game) {
  const o = useUi(game, (s) => s.opt?.touch), seen = useUi(game, (s) => s.touch); useEffect(() => { const f = (e) => { if (e.pointerType === 'touch') game.ui.set({ touch: true }) }, k = () => game.ui.set({ touch: false }); window.addEventListener('pointerdown', f, true); window.addEventListener('keydown', k, true); return () => { window.removeEventListener('pointerdown', f, true); window.removeEventListener('keydown', k, true) } }, [game])
  const on = o === 'on' || (o !== 'off' && seen); useEffect(() => { document.documentElement.classList.toggle('touching', on) }, [on]); return on
}
export function Touch({ game }) {
  const st = useRef({ dir: 0, b: new Map() }), [knob, setKnob] = useState(null), [down, setDown] = useState(0), zone = useRef()
  const push = () => { let v = st.current.dir; for (const x of st.current.b.values()) v |= x; game.input.touch = v; setDown(v & ~15) }; useEffect(() => { const s = st.current; return () => { game.input.touch = 0; s.b.clear(); s.dir = 0 } }, [game])
  const move = (e) => { const s = st.current; if (e.pointerId !== s.id) return; let dx = e.clientX - s.x, dy = e.clientY - s.y; const d = Math.hypot(dx, dy), R = 46; if (d > R * 1.5) { s.x += dx * (1 - (R * 1.5) / d); s.y += dy * (1 - (R * 1.5) / d); dx = e.clientX - s.x; dy = e.clientY - s.y } let v = 0; if (d > 15) { const a = Math.atan2(-dy, dx), q = Math.round(a / (Math.PI / 4)); v = [I.R, I.R | I.U, I.U, I.U | I.L, I.L, I.L | I.D, I.D, I.D | I.R][(q + 8) % 8] } if (v !== s.dir) { s.dir = v; push(); if (v) navigator.vibrate?.(6) } setKnob([s.x, s.y, dx, dy]) }
  const lift = (e) => { const s = st.current; if (e.pointerId === s.id) { s.id = null; s.dir = 0; setKnob(null); push() } }
  // sliding from one button onto another presses both, so chords and quick strings work with one thumb
  const at = (e) => { const t = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-bit]'); return t ? +t.dataset.bit : 0 }, press = (e) => { const b = at(e); if (st.current.b.get(e.pointerId) !== b) { st.current.b.set(e.pointerId, b); push(); if (b) navigator.vibrate?.(8) } }, off = (e) => { st.current.b.delete(e.pointerId); push() }
  return <div className="touch"><div ref={zone} className="stickzone" onPointerDown={(e) => { const s = st.current; if (s.id != null) return; s.id = e.pointerId; s.x = e.clientX; s.y = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); setKnob([s.x, s.y, 0, 0]); e.preventDefault() }} onPointerMove={move} onPointerUp={lift} onPointerCancel={lift}>{knob ? <i className="ring" style={{ left: knob[0], top: knob[1] }}><b style={{ transform: `translate(${Math.max(-40, Math.min(40, knob[2]))}px, ${Math.max(-40, Math.min(40, knob[3]))}px)` }} /></i> : <i className="ring rest"><b /></i>}</div>
    <div className="padzone" onPointerDown={(e) => { e.currentTarget.releasePointerCapture?.(e.pointerId); press(e); e.preventDefault() }} onPointerMove={(e) => { if (st.current.b.has(e.pointerId)) press(e) }} onPointerUp={off} onPointerCancel={off}>{BTN.map(([k, bit, t, x, y]) => <i key={k} data-bit={bit} role="button" aria-label={t} className={`tb k${k} ${down & bit ? 'on' : ''}`} style={{ '--x': x, '--y': y }}>{k}<small>{t}</small></i>)}</div>
    <button type="button" className="tpause" aria-label="Pause" onPointerDown={(e) => { e.preventDefault(); game.pause() }}>II</button></div>
}
