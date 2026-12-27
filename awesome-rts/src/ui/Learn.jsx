import { FACTIONS } from '../content/factions.js'
import { LESSONS } from '../play/lessons.js'
import { useStore } from './store.js'

export function Learn({ g }) {
  const done = useStore(g.store, (s) => s.set.learnt) ?? [], next = LESSONS.find((l) => !done.includes(l.id))
  return <section className="page"><h2>Learn</h2><p className="lead">Three minutes each. Nothing can be lost here, and every step can be skipped.</p>
    <ol className="list lessons">{LESSONS.map((l, i) => <li key={l.id}><em>{i + 1}</em><div><b>{l.name}</b><small>{l.desc}</small></div>{done.includes(l.id) && <span className="won">Done</span>}<button className={next === l ? 'main small' : ''} onClick={() => g.lesson(l.id)}>{done.includes(l.id) ? 'Again' : 'Start'}</button></li>)}</ol>
    <div className="three">{['foundry', 'drift', 'bloom'].map((f) => <div key={f}><h3 className={'f-' + f}>{FACTIONS[f].name}</h3><ul>{FACTIONS[f].how.map((t) => <li key={t}>{t}</li>)}</ul></div>)}</div></section>
}
