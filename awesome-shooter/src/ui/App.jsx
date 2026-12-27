import { useEffect, useState, useSyncExternalStore } from 'react'
import Hud from './Hud.jsx'
import MapView from './MapView.jsx'
import Menu from './Menu.jsx'
import Results from './Results.jsx'
import Settings from './Settings.jsx'

function Pause({ game, name }) {
  const [set, setSet] = useState(false)
  if (set) return <Settings game={game} back={() => setSet(false)} />
  return (
    <main className="screen dim pause"><h2>Paused</h2><p>{name}</p>
      <nav><button autoFocus data-first="" data-back="" onClick={() => game.resume()}>Continue</button><button onClick={() => game.lastCheck()}>Back to checkpoint</button><button onClick={() => game.restart()}>Restart level</button><button onClick={() => setSet(true)}>Settings</button><button onClick={() => game.menu()}>Leave to title</button></nav>
    </main>
  )
}

export default function App({ game }) {
  const s = useSyncExternalStore(game.subscribe, game.snapshot)
  useEffect(() => { document.body.dataset.mode = s.mode }, [s.mode])
  if (s.mode === 'fail') return <main className="screen load"><h1>Cinder Psalm</h1><p>The picture could not start. {s.why}</p><button onClick={() => location.reload()}>Reload</button></main>
  if (s.mode === 'load') return <main className="screen load">{s.number > 0 && <small>Level {s.number}</small>}<h2>{s.name}</h2><p>{s.blurb}</p></main>
  if (s.mode === 'menu') return <Menu game={game} />
  return (
    <>
      <Hud game={game} hud={s.hud} />
      {s.mode === 'play' && s.map && <MapView game={game} />}
      {s.mode === 'pause' && <Pause game={game} name={s.name} />}
      {s.mode === 'won' && <Results game={game} s={s} />}
    </>
  )
}
