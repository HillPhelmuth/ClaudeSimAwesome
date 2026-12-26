// What you see while riding: a trail sign with your speed, a body gauge, and words only when something happens.
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useStore } from './store.js'
import { Disc, Key } from './bits.jsx'
import { SNOW, zoneGrade } from './runs.js'

const deg = 180 / Math.PI
// the ring is how loaded your legs are, the line is the board's edge angle, the dot is your weight
function Body({ h }) {
  const off = Math.max(Math.abs(h.bal), Math.abs(h.balF)), bad = off > 0.55, C = 2 * Math.PI * 41, wx = Math.max(-1, Math.min(1, h.stick[0] * 0.55 + h.bal * 0.7)), wy = Math.max(-1, Math.min(1, h.stick[1] * 0.55 + h.balF * 0.7)); return <svg className={`body ${bad ? 'bad' : ''}`} viewBox="-50 -50 100 100" aria-hidden="true"><circle r="46" className="back" /><circle r="41" className="ring" /><circle r="41" className="load" strokeDasharray={`${C * Math.min(1, h.charge)} ${C}`} transform="rotate(-90)" /><g style={{ transform: `rotate(${h.edge * deg}deg)` }} className="edge"><path d="M-27 0H27" /></g><g style={{ transform: `translate(${wx * 26}px, ${-wy * 26}px)` }} className="dot"><circle r="6.5" /></g></svg>
}
export function Hud({ game }) {
  const h = useStore(game.ui, (s) => s.hud), zone = useStore(game.ui, (s) => s.zone), prompt = useStore(game.ui, (s) => s.prompt), run = useStore(game.ui, (s) => s.run), o = useStore(game.ui, (s) => s.opts), g = zoneGrade(zone); if (h.kmh === undefined) return null
  return <div className="hud"><Tags game={game} />{h.slide > 0 && <p className="alarm" role="alert">Avalanche, {h.slide} m away</p>}
    {o.hud && <><div className="sign"><Disc grade={g} size={92}>{h.kmh}</Disc><div><strong>{zone}</strong><span>{h.alt.toLocaleString('en')} m</span><span>{h.mode === 'air' ? `${h.air.toFixed(1)} s in the air` : h.mode === 'rail' ? 'On the rail' : h.mode === 'seat' ? 'Taking a ride' : h.snow ? `${SNOW[h.snow] ?? h.snow}${h.snow === 'powder' && h.depth > 8 ? `, ${h.depth} cm` : ''}` : ''}</span></div></div>{h.mode !== 'seat' && <Body h={h} />}
    <div className="corner"><b>{h.clock}</b><span>{h.sky}</span>{run?.score > 0 && <span>{Math.round(run.score).toLocaleString('en')} style, best line {Math.round(run.best).toLocaleString('en')}</span>}</div></>}
    {prompt && <p className="prompt"><Key game={game} a={prompt.key} pad={h.pad} />{prompt.text}</p>}</div>
}
export function Calls({ game }) {
  const c = useStore(game.ui, (s) => s.call), t = useStore(game.ui, (s) => s.toast), title = useStore(game.ui, (s) => s.title), scr = useStore(game.ui, (s) => s.screen)
  return <><div className="toasts" role="status">{t && <p key={t.id}>{t.text}</p>}</div>{scr === 'ride' && title && <div className="title" key={title.name}><h2>{title.name}</h2><p>{title.note}</p></div>}{scr === 'ride' && c && <div className={`call ${c.kind}`} key={c.id}>{c.grade && <em>{c.grade}</em>}<strong>{c.name}</strong>{(c.sub || c.score || c.lost > 0) && <span>{c.sub}{c.lost > 0 && <i>{c.lost} km/h lost</i>}{c.score ? <b>{Math.round(c.score).toLocaleString('en')}</b> : null}</span>}</div>}</>
}
export function Lesson({ game }) {
  const t = useStore(game.ui, (s) => s.tut), pad = useStore(game.ui, (s) => s.hud.pad); if (!t) return null
  return <div className={`lesson ${t.ok ? 'ok' : ''}`} role="status"><p className="keys">{t.keys.map((k) => <Key key={k} game={game} a={k} pad={pad} />)}</p><p>{t.text}</p><div className="bar"><i style={{ width: `${t.k * 100}%` }} /></div><small>{t.ok ? 'Got it' : `${t.i + 1} of ${t.n}. Enter skips this step.`}</small></div>
}
// names over friends, and flags where markers stand; placed each frame straight from the camera
function Tags({ game }) {
  const box = useRef(null)
  useEffect(() => {
    let raf; const E = new Map(), v = new THREE.Vector3(), root = box.current, put = (key, text, x, y, z, far) => { const c = game.e.cam; v.set(x, y, z); const d = v.distanceTo(c.position); v.applyMatrix4(c.matrixWorldInverse); let e = E.get(key); if (!e) { e = document.createElement('span'); root.append(e); E.set(key, e) } e.live = true; const show = v.z < -0.5 && d < far; e.style.display = show ? '' : 'none'; if (!show) return; v.applyMatrix4(c.projectionMatrix); const s = d > 40 ? `${text} ${Math.round(d / 10) * 10} m` : text; if (e.textContent !== s) e.textContent = s; e.style.transform = `translate(${((v.x + 1) / 2) * root.clientWidth}px, ${((1 - v.y) / 2) * root.clientHeight}px) translate(-50%, -100%)`; e.style.opacity = d > far * 0.7 ? 0.5 : 1 }
    const loop = () => { raf = requestAnimationFrame(loop); for (const e of E.values()) e.live = false; const T = game.world.terrain, flag = (k, m, n) => put(k, n, m.x, T.height(m.x, m.z) + 2, m.z, 1500); for (const [id, r] of game.net.people) { const q = game.views.get(r); if (q && !r.hidden) put(`p${id}`, r.info.name, q.headPos.x, q.headPos.y + 0.4, q.headPos.z, 500); if (r.marker) flag(`f${id}`, r.marker, `⚑ ${r.info.name}`) } if (game.marker) flag('me', game.marker, '⚑ Marker'); for (const [k, e] of E) if (!e.live) { e.remove(); E.delete(k) } }
    raf = requestAnimationFrame(loop); return () => { cancelAnimationFrame(raf); for (const e of E.values()) e.remove() }
  }, [game])
  return <div className="tags" ref={box} />
}
export function Perf({ game }) { const p = useStore(game.ui, (s) => s.perf); return p ? <p className="perf">{p.fps} fps, cpu {p.cpu} ms, gpu {p.gpu} ms, {p.px} at {p.scale}%, {p.tris}k triangles, {p.calls} draws</p> : null }
