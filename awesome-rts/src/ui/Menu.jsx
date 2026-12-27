import { useState } from 'react'
import { useStore } from './store.js'
import { Learn } from './Learn.jsx'
import { Online } from './Online.jsx'
import { Raids } from './Raids.jsx'
import { Replays } from './Replays.jsx'
import { Settings } from './Settings.jsx'
import { Skirmish } from './Skirmish.jsx'
import { Survival } from './Survival.jsx'

const PAGES = [['learn', 'Learn', 'Six short lessons', Learn], ['skirmish', 'Skirmish', 'One match, 15 to 20 minutes', Skirmish], ['survival', 'The Long Winter', 'Hold a valley, alone or together', Survival], ['raids', 'Raids', 'Three minutes against a built base', Raids], ['online', 'Online', 'Together or against each other', Online], ['replays', 'Replays', 'Watch earlier matches', Replays], ['settings', 'Settings', 'Picture, sound and keys', ({ g }) => <section className="page"><h2>Settings</h2><Settings g={g} /></section>]]
export function Menu({ g }) {
  const at = useStore(g.store, (s) => s.page), [seen, setSeen] = useState(at ?? (g.set.learnt?.length ? 'skirmish' : 'learn')), page = at ?? seen, P = PAGES.find((p) => p[0] === page)?.[3] ?? Skirmish, go = (k) => { setSeen(k); g.store.set({ page: k }) }
  return <div className="menu"><nav aria-label="Main menu"><h1>Coldfront</h1><p>The winter picks no sides.</p>{PAGES.map(([k, n, d]) => <button key={k} className={page === k ? 'on' : ''} aria-current={page === k ? 'page' : undefined} onClick={() => go(k)}><b>{n}</b><small>{d}</small></button>)}</nav><main key={page}><P g={g} go={go} /></main></div>
}
