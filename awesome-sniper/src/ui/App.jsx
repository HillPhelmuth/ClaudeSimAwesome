import { useEffect, useState, useSyncExternalStore } from 'react'
import Briefing from './Briefing.jsx'
import Debrief from './Debrief.jsx'
import Hud from './Hud.jsx'
import { Pause, Title } from './Menu.jsx'
import Settings from './Settings.jsx'
import { menuKeys } from './focus.js'

export default function App({ game }) {
  const s = useSyncExternalStore(game.subscribe, game.snapshot), [page, setPage] = useState({ at: 'title' })
  useEffect(() => menuKeys(game), [game]); useEffect(() => { document.body.dataset.mode = s.mode === 'play' && s.panel !== 'map' ? 'play' : 'menu' }, [s.mode, s.panel])
  if (s.mode === 'fail') return <main className="load" role="alert"><h1>Cold Bore stopped</h1><p>{s.why}</p><button onClick={() => location.reload()}>Reload</button></main>
  if (s.mode === 'load') return <main className="load" aria-busy="true"><h1>{s.id ? s.what : 'Cold Bore'}</h1><p>{s.id ? s.sub : `${s.what}…`}</p>{!s.id && <div className="ruler" style={{ '--k': s.k ?? 0 }}><i /></div>}</main>
  if (s.mode === 'menu') {
    if (page.at === 'settings') return <Settings game={game} back={() => setPage({ at: 'title' })} />
    if (page.at === 'brief') return <Briefing key={page.id} game={game} id={page.id} back={() => setPage({ at: 'title', from: page.id })} />
    return <Title game={game} from={page.from} open={(id) => setPage({ at: 'brief', id })} settings={() => setPage({ at: 'settings' })} />
  }
  if (s.mode === 'debrief') return <Debrief game={game} r={s.result} go={(id) => { setPage(id ? { at: 'brief', id } : { at: 'title' }); game.menu() }} />
  return <><Hud key={s.run} game={game} panel={s.panel} quiet={s.mode === 'pause'} />{s.mode === 'pause' && <Pause game={game} leave={() => { setPage({ at: 'title' }); game.leave() }} />}</>
}
