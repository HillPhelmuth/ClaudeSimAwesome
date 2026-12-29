import { useState } from 'react'
import { CONTRACTS, RANGE_INFO } from '../sim/contracts.js'
import Settings from './Settings.jsx'
import { clock, plural } from './words.js'


// The menu hangs on the scope's own scale: every contract sits on a mark, and the lit dot shows where you are.
export function Title({ game, open, settings, from }) {
  const best = game.save.best, next = CONTRACTS.find((c) => !best[c.id])?.id, first = from ?? (!game.save.taught && !Object.keys(best).length ? 'range' : (next ?? 'range'))
  const rec = (c) => { const b = best[c.id]; return b ? `Done in ${clock(b.time)}, ${plural(b.shots, 'shot')}${b.ghost ? ', never heard' : ''}` : c.id === next ? 'Next' : null }
  return (
    <main className="title" data-screen="">
      <h1>Cold Bore</h1>
      <nav aria-label="Contracts">
        {[RANGE_INFO, ...CONTRACTS].map((c) => <button key={c.id} autoFocus={c.id === first} data-first={c.id === first ? '' : undefined} onClick={() => open(c.id)}>
          <b>{c.n || '0'}</b><span>{c.name}<small>{c.place}{c.n ? `, ${c.time.split(',')[0]}` : ''}</small></span>{rec(c) && <em>{rec(c)}</em>}
        </button>)}
        <button className="last" onClick={settings}><b /><span>Settings</span></button>
      </nav>
    </main>
  )
}
export function Pause({ game, leave }) {
  const [set, setSet] = useState(false), m = game.mission; if (set) return <Settings game={game} back={() => setSet(false)} inPlay />
  return (
    <main className="pause" data-screen="">
      <h2>{m?.info.name}</h2>
      <ul className="goals">{m?.goals.map((g) => <li key={g.id} className={g.done ? 'done' : g.fail ? 'fail' : ''}>{g.text}</li>)}</ul>
      <nav aria-label="Paused"><button autoFocus data-first="" data-back="" onClick={() => game.resume()}><span>Continue</span></button><button onClick={() => game.restart()}><span>Start again</span></button><button onClick={() => setSet(true)}><span>Settings</span></button><button onClick={leave}><span>{m?.id === 'range' ? 'Leave the range' : 'Abandon the contract'}</span></button></nav>
    </main>
  )
}
