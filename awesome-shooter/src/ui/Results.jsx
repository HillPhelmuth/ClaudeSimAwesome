import { time } from './names.js'

export default function Results({ game, s }) {
  const r = s.result, rows = [
    ['Time', time(r.time), r.best?.time ? 'New best' : r.par ? `Par ${time(r.par)}` : ''], ['Kills', `${r.kills} / ${r.total}`, r.kills >= r.total ? 'All of them' : ''], ['Secrets', `${r.secrets} / ${r.of}`, r.secrets >= r.of && r.of ? 'Nothing left hidden' : ''],
    ['Finishers', r.stats.execs, ''], ['Killed by each other', r.stats.infight, ''], ['Deaths', r.deaths, r.deaths ? '' : 'Not once'],
  ]
  return (
    <main className="screen dim results">
      <h2>{s.next || !r.of ? s.name : 'The engine is quiet'}</h2>
      {!s.next && r.of > 0 && <p>The bells have stopped. Above you, for the first time in a long while, it is only weather.</p>}
      <table><tbody>{rows.map(([a, b, c]) => <tr key={a}><th>{a}</th><td>{b}</td><td>{c}</td></tr>)}</tbody></table>
      <div className="line">{s.next ? <button autoFocus data-first="" onClick={() => game.start(s.next)}>Next level</button> : <button autoFocus data-first="" onClick={() => game.menu()}>To the title</button>}<button onClick={() => game.restart()}>Play again</button>{s.next && <button data-back="" onClick={() => game.menu()}>Leave</button>}</div>
    </main>
  )
}
