import { useEffect, useRef, useState } from 'react'
import { Game } from './game.js'
import { Event, Main, Pause, Results, Settings } from './ui/Screens.jsx'
import { Garage } from './ui/Garage.jsx'
import { Photo, Replay } from './ui/Studio.jsx'

export default function App() {
  const canvas = useRef(null), ui = useRef(null), [game, setGame] = useState(null), [page, go] = useState('main'), [, tick] = useState(0)
  useEffect(() => {
    if (window.game) return
    const g = (window.game = new Game(canvas.current, ui.current)); g.subscribe(() => tick((n) => n + 1)); setGame(g)
    g.load().catch((e) => { console.error(e); g.put({ mode: 'fail', why: String(e.message ?? e) }) })
    const loop = (t) => { g.frame(t); requestAnimationFrame(loop) }; requestAnimationFrame(loop)
  }, [])
  const s = game?.state ?? { mode: 'load', load: 0 }, menu = s.mode === 'menu'
  useEffect(() => { if (!game || !menu) return; return game.onBack(page === 'main' ? null : () => go('main')) }, [game, menu, page])
  useEffect(() => { if (['menu', 'pause', 'results', 'replay', 'photo'].includes(s.mode)) document.querySelector('[data-nav="first"]')?.focus({ preventScroll: true }) }, [s.mode, page])
  return (<><canvas ref={canvas} className="view" /><div ref={ui} />
    {['menu', 'pause', 'results'].includes(s.mode) && <div className={`scrim ${s.mode}`} />}
    {menu && (page === 'main' ? <Main go={go} /> : page === 'settings' ? <Settings game={game} back={() => go('main')} /> : page === 'garage' ? <Garage game={game} go={go} /> : <Event key={page} game={game} kind={page} go={go} />)}
    {s.busy && <p className="busy" role="status">Loading {s.busy}</p>}
    {s.mode === 'pause' && <Pause game={game} />}{s.mode === 'results' && <Results game={game} />}{s.mode === 'replay' && <Replay game={game} />}{s.mode === 'photo' && <Photo game={game} />}
    {s.mode === 'load' && <div className="load"><h1>Awesome<br />Racing</h1><div className="meter"><i style={{ transform: `scaleX(${s.load})` }} /></div></div>}
    {s.mode === 'fail' && <div className="load"><h1>Could not start</h1><p>{s.why}</p></div>}</>)
}
