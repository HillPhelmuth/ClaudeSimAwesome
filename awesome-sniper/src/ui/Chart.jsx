import { useEffect, useRef, useState } from 'react'
import { draw, print } from './chart.js'

// Drag to move, wheel to zoom, click to pick. onPick gets map metres and the nearest layer under the pointer, if any.
export default function Chart({ game, at, span = 1900, layers, onPick, label }) {
  const cv = useRef(null), hold = useRef(null), [v, setV] = useState({ x: at[0], z: at[1], span }), key = `${at[0]},${at[1]},${span}`, [last, setLast] = useState(key); if (key !== last) { setLast(key); setV({ x: at[0], z: at[1], span }) }
  useEffect(() => { const c = cv.current, go = () => draw(c, print(game.T, game.plots), game.T, v, layers); go(); const o = new ResizeObserver(go); o.observe(c); return () => o.disconnect() }, [game, v, layers])
  useEffect(() => { const c = cv.current, w = (e) => { e.preventDefault(); setV((q) => ({ ...q, span: Math.max(350, Math.min(4000, q.span * (e.deltaY > 0 ? 1.18 : 1 / 1.18))) })) }; c.addEventListener('wheel', w, { passive: false }); return () => c.removeEventListener('wheel', w) }, [])
  const scale = () => v.span / Math.min(cv.current.clientWidth, cv.current.clientHeight), point = (e) => { const r = cv.current.getBoundingClientRect(), s = scale(); return [v.x + (e.clientX - r.left - r.width / 2) * s, v.z + (e.clientY - r.top - r.height / 2) * s] }
  return <canvas ref={cv} className="chart" role="img" aria-label={label} onPointerDown={(e) => { hold.current = { x: e.clientX, y: e.clientY, v, far: 0 }; try { cv.current.setPointerCapture(e.pointerId) } catch { /* synthetic pointer */ } }}
    onPointerMove={(e) => { const h = hold.current; if (!h) return; const dx = e.clientX - h.x, dy = e.clientY - h.y, s = scale(); h.far = Math.max(h.far, Math.hypot(dx, dy)); if (h.far > 5) setV({ ...h.v, x: Math.max(-2000, Math.min(2000, h.v.x - dx * s)), z: Math.max(-2000, Math.min(2000, h.v.z - dy * s)) }) }}
    onPointerUp={(e) => { const h = hold.current; hold.current = null; if (!h || h.far > 5 || !onPick) return; const p = point(e), s = scale(); let best = null; for (const L of layers) { if (!L.id) continue; const d = Math.hypot(L.p[0] - p[0], L.p[1] - p[1]) / s; if (d < 20 && (!best || d < best.d)) best = { d, L } } onPick(p, best?.L ?? null) }} />
}
