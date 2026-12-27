import { useEffect, useRef } from 'react'
import { BUILDINGS } from '../content/buildings.js'
import { FACTIONS, PLAYABLE, TEAM_COLORS } from '../content/factions.js'
import { UNITS } from '../content/units.js'
import { mapById } from '../maps/index.js'
import { Pic } from './icons.jsx'
import { HQ } from './util.js'

const TONE = [[118, 128, 122], [150, 156, 152], [186, 190, 188]]
const ground = (id) => {
  const m = mapById(id), t = document.createElement('canvas'), x = t.getContext('2d'); t.width = m.W; t.height = m.H; const im = x.createImageData(m.W, m.H)
  for (let i = 0; i < m.kind.length; i++) { const k = m.kind[i], q = k === 4 ? [16, 23, 35] : k === 1 ? [52, 58, 76] : k === 2 ? [38, 94, 140] : k === 3 ? [92, 150, 176] : m.tree[i] ? [38, 82, 62] : m.grass[i] > 55 ? TONE[m.lvl[i]].map((v, j) => v - [34, -4, 52][j]) : TONE[m.lvl[i]]; im.data.set([...q, 255], i * 4) }
  x.putImageData(im, 0, 0); return [m, t]
}
// A map seen from above, drawn once per size.
export function MapPic({ id, s = 150 }) {
  const ref = useRef(null)
  useEffect(() => {
    const [m, t] = ground(id), c = ref.current, x = c.getContext('2d'), K = c.width / m.W; x.drawImage(t, 0, 0, c.width, (c.width * m.H) / m.W)
    x.fillStyle = '#b08050'; for (const b of m.bridges) for (const e of b.cells) x.fillRect((e % m.W) * K, Math.floor(e / m.W) * K, K + 0.5, K + 0.5)
    const dot = (p, r, f, st) => { x.beginPath(); x.arc((p.x / 2) * K, (p.z / 2) * K, r, 0, 7); x.fillStyle = f; x.fill(); if (st) { x.strokeStyle = st; x.lineWidth = 2; x.stroke() } }
    for (const n of m.nodes) dot(n, 2.6, n.k === 'iron' ? '#ff9a55' : '#0a0c10'); for (const v of m.vents) dot(v, 4, '#3a1a10', '#ff7a35'); for (const v of m.towns) dot(v, 3.4, '#ffe08a'); m.starts.forEach((p, i) => dot(p, 6, TEAM_COLORS[i], '#fff'))
  }, [id])
  return <canvas ref={ref} width={s * 2} height={s * 2} style={{ width: s, height: s }} className="mappic" aria-hidden="true" />
}
// A raid base on its plot. Traps stay out of it unless it is your own.
const OWN = { foundry: '#ff8a2b', drift: '#3fb6e8', bloom: '#c04fd0' }
export function BasePic({ base, s = 90, traps }) {
  const ref = useRef(null), { plot, items, f } = base
  useEffect(() => {
    const [m, t] = ground(plot), c = ref.current, x = c.getContext('2d'), K = c.width / m.W; x.drawImage(t, 0, 0, c.width, m.H * K)
    for (const e of items) { const d = BUILDINGS[e.t]; if (!d) { x.fillStyle = '#fff'; x.fillRect(e.cx * K + K * 0.2, e.cz * K + K * 0.2, K * 0.7, K * 0.7); continue } if (d.trap && !traps) continue; const w = e.rot ? d.h : d.w, h = e.rot ? d.w : d.h; x.fillStyle = d.trap ? '#ff5a48' : d.wall ? '#e8edf4' : '#131a26'; x.fillRect(e.cx * K, e.cz * K, w * K, h * K); if (!d.wall && !d.trap) { x.fillStyle = d.hq ? '#ffd75e' : d.atk ? '#ff6a55' : OWN[f]; const q = Math.max(1, K * 0.22); x.fillRect(e.cx * K + q, e.cz * K + q, w * K - q * 2, h * K - q * 2) } }
  }, [plot, items, f, traps])
  return <canvas ref={ref} width={s * 2} height={Math.round((s * 2 * 84) / 72)} style={{ width: s, height: (s * 84) / 72 }} className="mappic" aria-hidden="true" />
}
export function FactionPick({ v, on, label = 'Your side', any }) {
  return <fieldset className="pick"><legend>{label}</legend><div className="cards">{PLAYABLE.map((f) => <button key={f} type="button" className={'fac f-' + f + (v === f ? ' on' : '')} aria-pressed={v === f} onClick={() => on(f)}><Pic id={HQ[f]} s={52} /><b>{FACTIONS[f].short}</b><small>{FACTIONS[f].tag}</small></button>)}{any && <button type="button" className={'fac any' + (v === 'any' ? ' on' : '')} aria-pressed={v === 'any'} onClick={() => on('any')}><b>Any</b><small>Surprise me</small></button>}</div></fieldset>
}
export function HeroPick({ f, v, on }) {
  const l = FACTIONS[f].heroes, cur = l.includes(v) ? v : l[0]
  return <fieldset className="pick"><legend>Commander</legend><div className="cards two">{l.map((h) => <button key={h} type="button" className={'her' + (cur === h ? ' on' : '')} aria-pressed={cur === h} onClick={() => on(h)}><Pic id={'u:' + h} s={46} /><span><b>{UNITS[h].name}</b><small>{UNITS[h].desc}</small></span></button>)}</div></fieldset>
}
export const Seg = ({ v, on, list, label }) => <div className="seg" role="group" aria-label={label}>{list.map(([k, n, t]) => <button key={k} type="button" title={t} className={v === k ? 'on' : ''} aria-pressed={v === k} onClick={() => on(k)}>{n}</button>)}</div>
