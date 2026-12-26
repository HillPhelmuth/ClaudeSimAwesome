// Everything around the single-player and couch modes: comic pages, the ladder, the queue, the tallies.
import { useState } from 'react'
import { Btn, Full, Head, useUi } from './parts.jsx'
import { useBack } from './nav.js'
import { IDS, byId } from '../data/roster.js'
import { load, save } from './store.js'
import { cleanName } from '../net/protocol.js'

// head and shoulders at the same height in every panel, however tall they are
const box = (id) => { const y = byId[id].stats.push[1] + 54; return [-110, y - 230, 120, y] }
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, num = (n) => n.toLocaleString('en')
const BOX = Object.fromEntries(IDS.map((id) => [id, box(id)]))
export function Scene({ game }) {
  const arc = useUi(game, (s) => s.arc), P = arc.panels, [page, setPage] = useState(P), [n, setN] = useState(1); if (page !== P) { setPage(P); setN(1) } const more = n < P.length, next = () => { if (more) { setN(n + 1); game.sound.ui('move') } else game.arc.next() }; useBack(() => game.arc.next())
  return <main className="screen scene nav"><div className={`page p${P.length}`}>{P.map((q, i) => <figure key={i} className={`bg-${q.bg} ${i < n ? 'on' : ''}`} aria-hidden={i >= n}>{q.art.map(([id, pose, o = {}], j) => <Full key={j} id={id} pose={pose} pal={o.pal ?? (id === arc.id ? arc.pal : 0)} t={pose === 'win' ? 30 : 0} flip={!!o.flip} ghost={!!o.ghost} e={o.e ?? null} w={620} h={620} box={BOX[id]} className={`a${j}${o.flip ? ' r' : ''}`} />)}{q.cap && <figcaption>{q.cap}</figcaption>}{q.say && <blockquote className={q.art.find((a) => a[0] === q.say[0])?.[2]?.flip ? 'r' : ''}>{q.say[1]}</blockquote>}</figure>)}</div><footer><Btn game={game} first key={P[0].cap ?? P[0].say} snd={null} on={next}>{more ? 'Next' : 'Go on'}</Btn>{more && <Btn game={game} on={() => game.arc.next()}>Skip</Btn>}</footer></main>
}
export function Ladder({ game }) {
  const a = useUi(game, (s) => s.arc), r = a.rungs[a.at], leave = () => game.quit('menu'); useBack(leave)
  return <main className="screen ladder nav"><section><h2>{byId[a.id].name}</h2><p className="score">{num(a.score)}<small> points{a.falls ? `, ${a.falls} ${a.falls === 1 ? 'fall' : 'falls'}` : ''}</small></p><p className="nextup">{r.k === 'bonus' ? 'A quick breather: break things.' : r.k === 'boss' ? 'One more. Nobody will say who.' : r.k === 'rival' ? `${byId[r.id].full} has been waiting for you.` : `Next: ${byId[r.id].full}, ${byId[r.id].type.toLowerCase()}.`}</p><Btn game={game} first className="big" on={() => game.arc.go()}>{r.k === 'bonus' ? 'Break it all' : 'Fight'}</Btn><Btn game={game} snd="back" on={leave}>Leave the ladder</Btn></section>
    <ol>{a.rungs.map((q, i) => <li key={i} className={`${i < a.at ? 'done' : i === a.at ? 'now' : ''} ${q.k}`}>{q.k === 'bonus' ? <b className="sq">!</b> : q.k === 'boss' ? <b className="sq">?</b> : <Head id={q.id} e={i < a.at ? 'out' : null} />}<span>{q.k === 'bonus' ? 'Bonus stage' : q.k === 'boss' ? 'The last one' : byId[q.id].name}{q.k === 'rival' && <small> Rival</small>}</span></li>)}</ol></main>
}
export function Fallen({ game }) {
  const a = useUi(game, (s) => s.arc), leave = () => game.quit('menu'); useBack(leave)
  return <main className="screen result fallen nav"><div className="hero v1"><Full id={a.by} pal={a.ghost ? a.pal : 0} pose="win" t={40} ghost={!!a.ghost} flip /></div><section><small>{a.ghost ? 'Your shadow' : byId[a.by].name} wins</small><h2>Get up?</h2><blockquote>{a.line}</blockquote><div className="acts"><Btn game={game} first className="big" on={() => game.arc.retry()}>Try again</Btn><Btn game={game} on={() => game.arc.retry(true)}>Try again, a little easier</Btn><Btn game={game} snd="back" on={leave}>Leave the ladder</Btn></div></section></main>
}
export function Cleared({ game, again }) {
  const a = useUi(game, (s) => s.arc), leave = () => game.quit('menu'); useBack(leave)
  return <main className="screen result nav"><div className="hero v0"><Full id={a.id} pal={a.pal} pose="win" t={40} /></div><section><small>Champion</small><h2>{byId[a.id].name}</h2><table className="tally"><tbody><tr><th>Score</th><td>{num(a.score)}{a.best ? ' (your best)' : ''}</td></tr>{!a.best && <tr><th>Your best</th><td>{num(a.was)}</td></tr>}<tr><th>Falls</th><td>{a.falls || 'None'}</td></tr><tr><th>Time</th><td>{clock(a.secs)}</td></tr><tr><th>Level</th><td>{a.level}</td></tr></tbody></table><div className="acts"><Btn game={game} first className="big" on={again}>Another fighter</Btn><Btn game={game} on={leave}>Main menu</Btn></div></section></main>
}
export function BonusDone({ game }) {
  const b = useUi(game, (s) => s.bonus), leave = () => game.quit('menu'); useBack(leave)
  return <main className="screen result nav"><div className="hero v0"><Full id={b.id} pal={b.pal} pose={b.broken > 3 ? 'win' : 'idle'} t={40} /></div><section><small>{b.record ? 'New record' : `Record: ${num(b.best)}`}</small><h2>{num(b.points)}</h2><blockquote>{b.broken === 8 ? 'Everything. Even the good bell.' : b.broken > 4 ? 'The insurance people would like a word.' : 'Some of it is still standing.'}</blockquote><table className="tally"><tbody><tr><th>Broken</th><td>{b.broken} of 8</td></tr></tbody></table><div className="acts"><Btn game={game} first className="big" on={() => game.again()}>Again</Btn><Btn game={game} on={leave}>Main menu</Btn></div></section></main>
}
// ---------------------------------------------------------------- winner stays on
const Look = ({ game, p, on }) => { const i = IDS.indexOf(p.id), go = (d) => on({ ...p, id: IDS[(i + d + IDS.length) % IDS.length] }); return <div className="look"><Btn game={game} snd="move" aria-label="Previous fighter" on={() => go(-1)}>◂</Btn><button type="button" title="Change colours" onClick={() => { game.sound.ui('move'); on({ ...p, pal: (p.pal + 1) % 4 }) }}><Head id={p.id} pal={p.pal} /></button><Btn game={game} snd="move" aria-label="Next fighter" on={() => go(1)}>▸</Btn><b>{byId[p.id].name}</b></div> }
export function CrowdSetup({ game, back, go }) {
  const [l, setL] = useState(() => load('people', []).filter((p) => byId[p?.id]).slice(0, 8).concat([0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ name: '', id: IDS[i % IDS.length], pal: i > 5 ? 1 : 0 }))).slice(0, Math.max(3, Math.min(8, load('people', []).length)))); useBack(back); const set = (i, p) => setL(l.map((x, k) => (k === i ? p : x))), start = () => { const P = l.map((p, i) => ({ ...p, name: p.name.trim() ? cleanName(p.name) : `Player ${i + 1}` })); save('people', l.map((p) => ({ ...p, name: p.name.trim() ? cleanName(p.name) : '' }))); go(P) }
  return <main className="screen crowd nav"><h2>Winner stays on</h2><p>Two play, the rest wait. Whoever wins keeps their controls; the loser hands theirs to the next in line.</p><div className="rows">{l.map((p, i) => <div key={i} className="who"><i>{i + 1}</i><input type="text" aria-label={`Name of player ${i + 1}`} maxLength={14} placeholder={`Player ${i + 1}`} value={p.name} onChange={(e) => set(i, { ...p, name: e.target.value })} /><Look game={game} p={p} on={(q) => set(i, q)} /></div>)}</div><div className="acts"><Btn game={game} first className="big" on={start}>Start</Btn>{l.length < 8 && <Btn game={game} on={() => setL([...l, { name: '', id: IDS[l.length % IDS.length], pal: l.length > 5 ? 1 : 0 }])}>Add a player</Btn>}{l.length > 2 && <Btn game={game} on={() => setL(l.slice(0, -1))}>Remove one</Btn>}<Btn game={game} snd="back" on={back}>Back</Btn></div></main>
}
export function CrowdNext({ game }) {
  const c = useUi(game, (s) => s.crowd), leave = () => game.quit('menu'), who = (n) => c.people[n], T = [...c.people].sort((a, b) => b.wins - a.wins || b.best - a.best || a.n - b.n); useBack(leave)
  return <main className="screen crowd nav"><h2>{c.last?.draw ? 'A draw. Again!' : c.last ? `${who(c.last.win).name} stays${c.streak > 1 ? `, ${c.streak} in a row` : ''}` : 'First up'}</h2><div className="bout">{c.seat.map((n, i) => { const p = who(n); return <section key={i} className={`v${i}`}><small>{i ? 'Right side' : 'Left side'}</small><h3>{p.name}</h3><Look game={game} p={p} on={(q) => game.arc.dress(n, q.id, q.pal)} /></section> })}<strong>VS</strong></div><Btn game={game} first key={c.played} className="big" on={() => game.arc.play()}>Fight</Btn>
    <div className="standings">{c.q.length > 0 && <p><b>Next:</b> {c.q.map((n) => who(n).name).join(', ')}</p>}<table><thead><tr><th>Player</th><th>Wins</th><th>Played</th><th>Best run</th></tr></thead><tbody>{T.map((p) => <tr key={p.n}><th>{p.name}</th><td>{p.wins}</td><td>{p.played}</td><td>{p.best}</td></tr>)}</tbody></table></div><Btn game={game} snd="back" on={leave}>Finish</Btn></main>
}
