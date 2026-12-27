import { useState } from 'react'
import { LEVELS } from '../levels/index.js'
import { DIFFS } from '../sim/world.js'
import { time } from './names.js'
import { silhouette } from './plan.js'
import Settings from './Settings.jsx'

const ABOUT = {
  easy: 'Half the damage, more drops, and they take turns.',
  normal: 'Fast and rough. Keep moving forward and you will be fed.',
  hard: 'They hit hard, shoot sooner and come at you from behind.',
}
const SHAPES = LEVELS.map(silhouette)

export function Difficulty({ value, onPick }) {
  return <div className="diffs">{Object.entries(DIFFS).map(([k, d]) => <button key={k} className={'card' + (k === value ? ' on' : '')} data-first={k === value ? '' : undefined} onClick={() => onPick(k)}><b>{d.name}</b><span>{ABOUT[k] ?? 'Everything at once, and no mercy at the door.'}</span></button>)}</div>
}

function Levels({ game, back }) {
  const s = game.save
  return (
    <main className="screen page">
      <header><h2>Levels</h2><button data-back="" onClick={back}>Back</button></header>
      <div className="levels">{LEVELS.map((l, i) => {
        const b = s.best[l.id], open = i <= s.reached
        return (
          <button key={l.id} className="card level" disabled={!open} data-first={i === Math.min(s.reached, LEVELS.length - 1) ? '' : undefined} onClick={() => game.start(l.id)}>
            <svg viewBox={SHAPES[i].box} aria-hidden="true"><path d={SHAPES[i].d} /></svg>
            <b>{i + 1}. {open ? l.name : 'Not reached yet'}</b>
            <span>{!open ? 'Finish the level before it.' : b ? `${time(b.time)} · ${b.kills}/${b.total} kills · ${b.secrets}/${b.of} secrets` : 'Not finished yet'}</span>
          </button>
        )
      })}</div>
      <button className="plain" onClick={() => game.start('yard')}>Proving yard: one room, endless monsters</button>
    </main>
  )
}

export default function Menu({ game }) {
  const [page, setPage] = useState('title'), s = game.save, home = () => setPage('title'), run = LEVELS.find((l) => l.id === s.run)
  if (page === 'levels') return <Levels game={game} back={home} />
  if (page === 'settings') return <Settings game={game} back={home} />
  if (page === 'new') return (
    <main className="screen page"><header><h2>How rough?</h2><button data-back="" onClick={home}>Back</button></header>
      <Difficulty value={s.difficulty} onPick={(d) => { game.setDifficulty(d); game.start(LEVELS[0].id, { fresh: true }) }} />
      <p>You can change this later in the settings.</p></main>
  )
  return (
    <main className="screen title">
      <h1>Cinder<br />Psalm</h1>
      <nav>
        {run && <button data-first="" autoFocus onClick={() => game.start(run.id)}>Continue <small>{run.name}</small></button>}
        <button data-first={run ? undefined : ''} autoFocus={!run} onClick={() => setPage('new')}>New game</button>
        <button onClick={() => setPage('levels')}>Levels</button>
        <button onClick={() => setPage('settings')}>Settings</button>
      </nav>
      <p>Mouse and keyboard, or a gamepad.</p>
    </main>
  )
}
