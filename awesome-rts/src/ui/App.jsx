import { Hud } from './Hud.jsx'
import { useStore } from './store.js'
import { Menu } from './Menu.jsx'
import { Overlays } from './Panels.jsx'

export function App({ g }) {
  const screen = useStore(g.store, (s) => s.screen), ready = useStore(g.store, (s) => s.ready), busy = useStore(g.store, (s) => s.busy)
  if (!ready) return <div className="load"><h1>Coldfront</h1><p>{busy || 'Stoking the furnace'}</p></div>
  return <>{screen === 'menu' ? <Menu g={g} /> : <Hud g={g} />}<Overlays g={g} />{busy && <div className="load"><p>{busy}</p></div>}</>
}
