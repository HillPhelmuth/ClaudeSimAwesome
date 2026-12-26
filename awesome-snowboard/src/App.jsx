import { useEffect, useRef, useState } from 'react'
import { Game } from './game.js'
import { useStore } from './ui/store.js'
import { useNav } from './ui/nav.js'
import { Fault, Loading, Menu, Pause } from './ui/Menu.jsx'
import { MapView } from './ui/MapView.jsx'
import { Wardrobe } from './ui/Wardrobe.jsx'
import { Options } from './ui/Options.jsx'
import { Calls, Hud, Lesson, Perf } from './ui/Hud.jsx'
import { StudioPanel } from './ui/StudioPanel.jsx'

export default function App() {
  const canvas = useRef(null), [game, setGame] = useState(null), [fault, setFault] = useState(null)
  useEffect(() => { let g; try { g = new Game(canvas.current); window.game = g; setGame(g); g.load().catch((e) => { console.error(e); setFault(/WebGL/i.test(e.message) ? 'This browser could not start WebGL 2, which the mountain needs. Check that hardware acceleration is on.' : `The mountain did not load. ${e.message}`) }) } catch (e) { console.error(e) } return () => g?.dispose() }, [])
  return <><canvas ref={canvas} aria-label="The mountain" />{fault ? <Fault text={fault} /> : game && <Ui game={game} />}</>
}
function Ui({ game }) {
  const scr = useStore(game.ui, (s) => s.screen), page = useStore(game.ui, (s) => s.page); useNav(game)
  useEffect(() => { const f = (e) => { const s = game.ui.get(); if (s.screen === 'loading' || s.screen === 'replay' || game.input?.capture) return; if (e.code === 'Escape') { if (s.screen === 'ride') game.pause(); else if (performance.now() - (game.pausedAt ?? 0) > 250) game.back() } else if (s.screen === 'map' && e.code === game.opts.keys.map && !e.repeat) { e.preventDefault(); game.closeMap() } else if (s.screen === 'ride' && e.code === 'Enter') game.tutorial.skip() }; window.addEventListener('keydown', f, true); return () => window.removeEventListener('keydown', f, true) }, [game])
  if (scr === 'loading') return <Loading game={game} />; return <>{page === 'wardrobe' ? <Wardrobe game={game} /> : page === 'options' ? <Options game={game} /> : scr === 'menu' ? <Menu game={game} /> : scr === 'pause' ? <Pause game={game} /> : scr === 'map' ? <MapView game={game} /> : scr === 'replay' ? <StudioPanel game={game} /> : <><Hud game={game} /><Lesson game={game} /></>}<Calls game={game} /><Perf game={game} /></>
}
