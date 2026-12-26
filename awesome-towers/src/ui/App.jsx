import { useCallback, useEffect, useRef, useState } from 'react'
import { play, resume } from '../audio/audio.js'
import { Game } from '../game.js'
import { loadSave, wipeSave, writeSave } from '../save.js'
import { Hud } from './Hud.jsx'
import { Overlay } from './overlay.js'
import { EndPanel, HeroPanel, LootPanel, MapPanel, Menu, PausePanel } from './Panels.jsx'
import { makeThumbs } from './thumbs.js'

export default function App() {
  const canvas = useRef(null), over = useRef(null)
  const [save, setSave] = useState(loadSave), [game, setGame] = useState(null), [thumbs, setThumbs] = useState(null), [mode, setMode] = useState('menu'), [s, setS] = useState(null), [fail, setFail] = useState('')
  useEffect(() => {
    let g = null
    try {
      const ov = new Overlay(over.current)
      g = new Game(canvas.current, loadSave(), { mode: setMode, hud: setS, frame: (x) => ov.frame(x), save: (x) => { writeSave(x); setSave({ ...x }) } })
      // The game, and everything it draws with, only exists once the canvas does.
      setGame(g); setThumbs(makeThumbs())
      if (import.meta.env.DEV) import('../dev/stage.js').then((m) => { window.__game = g; window.__stage = m.stage(g) })
    } catch (e) { console.error(e); setFail(String(e?.message ?? e)) }
    return () => g?.dispose()
  }, [])
  const store = useCallback((x) => { game.useSave(x); writeSave(x); setSave(x) }, [game])
  const tip = useCallback((id) => { store({ ...game.save, tips: { ...game.save.tips, [id]: true } }) }, [game, store])
  const quit = () => { setMode('menu'); setS(null); game.showcase(game.run.id) }
  const inGame = s && mode !== 'menu'
  return <div className="app" onClickCapture={(e) => { if (e.target.closest('button')) { resume(); play('click') } }} onContextMenu={(e) => e.preventDefault()}>
    <canvas ref={canvas} className="view" />
    <div ref={over} className={'over' + (inGame ? '' : ' hide')} />
    {fail && <div className="panel slim"><h1>The game could not start</h1><p>It needs WebGL 2. {fail}</p></div>}
    {game && thumbs && <>
      {inGame && <Hud s={s} thumbs={thumbs} game={game} tips={save.opt.tips} seen={save.tips} onTip={tip} />}
      {mode === 'menu' && <Menu game={game} save={save} thumbs={thumbs} onSave={store} onWipe={() => { wipeSave(); store(loadSave()) }} />}
      {inGame && mode === 'pause' && <PausePanel game={game} thumbs={thumbs} opt={save.opt} onOpt={(opt) => store({ ...save, opt })} onQuit={quit} />}
      {inGame && mode === 'hero' && <HeroPanel s={s} game={game} thumbs={thumbs} onClose={() => game.play()} />}
      {inGame && mode === 'map' && <MapPanel s={s} game={game} thumbs={thumbs} onClose={() => game.play()} />}
      {inGame && mode === 'loot' && <LootPanel s={s} game={game} thumbs={thumbs} />}
      {inGame && mode === 'end' && <EndPanel s={s} game={game} thumbs={thumbs} onQuit={quit} />}
    </>}
  </div>
}
