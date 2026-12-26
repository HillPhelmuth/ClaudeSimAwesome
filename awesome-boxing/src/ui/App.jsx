import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { Game, REST_TIME, TOOLS } from '../game/game.js'
import { ACTIONS, keyName } from '../game/input.js'
import { LEVELS } from '../sim/ai.js'
import { LOOKS } from '../render/looks.js'
import './ui.css'

const F = [LOOKS.drazen, LOOKS.vale], mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
const TOOL = { enswell: ['Enswell', 'Cold steel presses the swelling down so the eye opens.'], ice: ['Ice', 'Clears the head and slows new swelling.'], vaseline: ['Vaseline', 'Seals cuts and helps gloves slide off.'], water: ['Water', 'Brings the breathing back and restores stamina.'] }

function Options({ game, ui, close }) {
  const s = ui.settings, [cap, setCap] = useState(null), k = game.input.keys, set = (o) => game.save(o)
  const slider = (key, label) => <label className="opt"><span>{label}</span><input type="range" min="0" max="1" step="0.05" value={s[key]} onChange={(e) => set({ [key]: +e.target.value })} /></label>
  return <div className="sheet" role="dialog" aria-label="Options"><h2>Options</h2><div className="cols"><div>
    <Pick label="Picture quality" value={s.quality} set={(v) => set({ quality: v })} items={[['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]} />
    <Pick label="Camera" value={s.camera} set={(v) => { set({ camera: v }); game.dir.clearVision(); game.dir.snap() }} items={[['tv', 'Broadcast'], ['fp', 'First person']]} />
    {slider('master', 'Volume')}{slider('crowd', 'Crowd')}{slider('effects', 'Punches and movement')}
    <Pick label="Show how each punch landed" value={s.calls} set={(v) => set({ calls: v })} items={[[true, 'On'], [false, 'Off']]} /><Pick label="Announcer and referee voice" value={s.voice} set={(v) => set({ voice: v })} items={[[true, 'On'], [false, 'Off']]} /></div>
    <div><h3>Keys</h3><div className="keys">{Object.entries(ACTIONS).map(([a, n]) => <button key={a} className={cap === a ? 'key on' : 'key'} onClick={() => { setCap(a); game.input.capture = (c) => { game.input.bind(a, c); setCap(null) } }}><span>{n}</span><kbd>{cap === a ? 'Press a key' : keyName(k[a])}</kbd></button>)}</div>
      <button className="link" onClick={() => { game.input.resetKeys(); setCap(null); game.put({ keysReset: Date.now() }) }}>Restore default keys</button></div></div>
    <button className="go" autoFocus onClick={close}>Done</button></div>
}
function Pick({ label, value, items, set }) { return <fieldset className="pick"><legend>{label}</legend>{items.map(([v, n]) => <button key={String(v)} aria-pressed={v === value} onClick={() => set(v)}>{n}</button>)}</fieldset> }

function Title({ game, ui }) {
  const s = ui.settings, [opt, setOpt] = useState(false), set = (o) => game.save(o), k = game.input.keys
  if (opt) return <Options game={game} ui={ui} close={() => setOpt(false)} />
  return <div className="title"><header><h1>The Long Count</h1><p>Drazen and Vale, live from Kingsway Arena</p></header>
    <section className="card"><Pick label="Your corner" value={s.side} set={(v) => set({ side: v })} items={[[0, 'Marko Drazen'], [1, 'Desmond Vale']]} /><Pick label="Opponent" value={s.level} set={(v) => set({ level: v })} items={Object.entries(LEVELS).map(([a, b]) => [a, b.name])} />
      <Pick label="Rounds" value={s.rounds} set={(v) => set({ rounds: v })} items={[3, 6, 8, 10, 12].map((n) => [n, String(n)])} /><Pick label="Round length" value={s.roundTime} set={(v) => set({ roundTime: v })} items={[[60, '1:00'], [90, '1:30'], [120, '2:00'], [180, '3:00']]} /><Pick label="Camera" value={s.camera} set={(v) => set({ camera: v })} items={[['tv', 'Broadcast'], ['fp', 'First person']]} />
      <div className="row"><button className="go" autoFocus onClick={() => game.begin()}>Start the fight</button><button className="link" onClick={() => { game.begin(); game.skip(); game.intro(); game.startFight() }}>Go straight to round one</button><button className="link" onClick={() => setOpt(true)}>Options and keys</button></div></section>
    <p className="help"><kbd>{keyName(k.jab)}</kbd> jab <kbd>{keyName(k.cross)}</kbd> cross <kbd>{keyName(k.leadHook)}</kbd> <kbd>{keyName(k.rearHook)}</kbd> hooks <kbd>{keyName(k.leadUpper)}</kbd> <kbd>{keyName(k.rearUpper)}</kbd> uppercuts <kbd>{keyName(k.body)}</kbd> to the body <kbd>{keyName(k.guard)}</kbd> guard <kbd>{keyName(k.slipL)}</kbd> <kbd>{keyName(k.slipR)}</kbd> slip <kbd>{keyName(k.duck)}</kbd> roll <kbd>{keyName(k.clinch)}</kbd> clinch <kbd>{keyName(k.camera)}</kbd> camera</p></div>
}
function Tape() { const rows = [['Record', 'record'], ['Age', 'age'], ['Weight', 'weight', ' kg'], ['Reach', 'reach', ' cm'], ['Stance', 'stance'], ['From', 'from']]
  return <div className="tape">{F.map((f, i) => <h2 key={f.last} className={`n${i}`} style={{ '--c': f.color }}><small>{f.first}</small>{f.last}<em>{f.nick}</em></h2>)}<table><tbody>{rows.map(([l, k, u = '']) => <tr key={k}><td>{F[0][k]}{u}</td><th scope="row">{l}</th><td>{F[1][k]}{u}</td></tr>)}</tbody></table></div> }
function Lower({ i }) { const f = F[i]; return <div className="lower" style={{ '--c': f.color }} key={i}><strong>{f.first} {f.last}</strong><span>{f.nick}. {f.record}. {f.from}</span></div> }
function Bug({ ui }) { const st = ui.stam?.split(',') ?? [1, 1], he = ui.health?.split(',') ?? [1, 1], now = ui.state?.split(',') ?? ['', '']
  return <div className="bug" role="status" aria-label={`Round ${ui.round}, ${mmss(ui.clock ?? 0)} left`}>{F.map((f, i) => <div key={f.last} className={`who w${i}`} style={{ '--c': f.color }}><b>{f.last}{ui.me === i ? <i>You</i> : null}{now[i] ? <em className={now[i] === 'Counter' ? 'chip good' : 'chip'}>{now[i]}</em> : null}</b><div className={he[i] < 0.35 ? 'meter health low' : 'meter health'}><small>Health</small><div className="bar"><span style={{ transform: `scaleX(${he[i]})` }} /></div></div><div className={st[i] < 0.3 ? 'meter wind low' : 'meter wind'}><small>Stamina</small><div className="bar"><span style={{ transform: `scaleX(${st[i]})` }} /></div></div></div>)}<div className={ui.final ? 'clock final' : 'clock'}><b>{mmss(ui.clock ?? 0)}</b><small>Round {ui.round} of {ui.rounds}</small></div></div> }
function Stats({ s }) { const R = [['Landed', (x) => `${x.landed} of ${x.thrown}`], ['Blocked', (x) => x.blocked], ['Glancing', (x) => x.glanced], ['Missed', (x) => Math.max(0, x.thrown - x.landed - x.blocked - x.glanced)], ['Power punches', (x) => x.power], ['Body punches', (x) => x.body], ['Knockdowns', (x, y) => y.downs], ['Hardest punch', (x) => `${(x.best / 1000).toFixed(1)} kN`]]
  return <table className="stats"><thead><tr><th scope="col">{F[0].last}</th><td /><th scope="col">{F[1].last}</th></tr></thead><tbody>{R.map(([l, f]) => <tr key={l}><td>{f(s[0], s[1])}</td><th scope="row">{l}</th><td>{f(s[1], s[0])}</td></tr>)}</tbody></table> }
function Rest({ game, ui }) {
  useEffect(() => { const k = (e) => { const i = '1234'.indexOf(e.key); if (e.key && i >= 0) game.put({ tool: TOOLS[i] }) }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [game])
  const share = (ui.budget / REST_TIME) * 100
  return <div className="rest"><div className="tools" role="radiogroup" aria-label="Treatment">{TOOLS.map((t, i) => <button key={t} role="radio" aria-checked={ui.tool === t} onClick={() => game.put({ tool: t })}><kbd>{i + 1}</kbd><b>{TOOL[t][0]}</b><small>{TOOL[t][1]}</small><output>{ui.used[t]} s</output></button>)}</div>
    <div className="budget"><p>Hold the mouse on your boxer’s face to treat it.</p><div className="bar"><span style={{ transform: `scaleX(${share / 100})` }} /></div><p><b>{ui.budget} s</b> of work left. Bell in {ui.left ?? 60} s.</p><button className="go" onClick={() => game.nextRound()}>Seconds out</button></div><div className="after"><Stats s={ui.stats} /></div></div>
}
function Over({ game, ui }) { const r = ui.result, w = r.winner < 0 ? null : F[r.winner], T = r.cards
  return <div className="over"><div className="verdict" style={{ '--c': w?.color ?? '#888' }}><h2>{w ? `${w.first} ${w.last}` : 'A draw'}</h2><p>{r.method === 'KO' ? `wins by knockout in round ${r.round}, ${mmss(Math.round(r.time))}` : r.method === 'TKO' ? `wins by stoppage in round ${r.round}, ${mmss(Math.round(r.time))}. ${r.detail}` : w ? `wins by ${r.detail.toLowerCase()} decision` : `${r.detail} decision`}</p></div>
    {ui.showCards && <section className="sheet cards">{ui.cards[0].length > 0 && <table className="judges"><thead><tr><th scope="col">Judge</th>{ui.cards[0].map((_, i) => <th key={i} scope="col">{i + 1}</th>)}<th scope="col">Total</th></tr></thead><tbody>{ui.cards.map((c, j) => <tr key={j}><th scope="row">{['A. Whitlock', 'R. Okafor', 'M. Lindqvist'][j]}</th>{c.map((x, i) => <td key={i}>{x[0]}–{x[1]}</td>)}<td><b>{T[j][0]}–{T[j][1]}</b></td></tr>)}</tbody></table>}<Stats s={ui.stats} /><div className="row"><button className="go" autoFocus onClick={() => { game.begin(); game.intro(); game.startFight() }}>Rematch</button><button className="link" onClick={() => game.title()}>Back to title</button></div></section>}</div> }

function App() {
  const host = useRef(null), [game, setGame] = useState(null)
  useEffect(() => { const g = new Game(host.current); window.game = g; setGame(g); g.load().catch((e) => { console.error(e); g.put({ error: String(e.message ?? e) }) }); return () => { g.dispose(); setGame(null) } }, [])
  return <><div ref={host} className="host" onPointerDown={(e) => { if (game) game.pointer = { x: e.clientX / innerWidth, y: e.clientY / innerHeight, down: true } }} onPointerMove={(e) => { if (game) game.pointer = { x: e.clientX / innerWidth, y: e.clientY / innerHeight, down: e.buttons > 0 } }} onPointerUp={() => { if (game?.pointer) game.pointer.down = false }} />{game && <Screens game={game} />}</>
}
function Screens({ game }) {
  const ui = useSyncExternalStore(game.subscribe, game.snapshot), [opt, setOpt] = useState(false)
  if (ui.error) return <div className="load"><h1>The Long Count</h1><p>The game could not start: {ui.error}. It needs a browser with WebGL 2; try updating your browser or graphics driver, then reload.</p></div>
  if (ui.scene === 'loading') return <div className="load"><h1>The Long Count</h1><div className="bar"><span style={{ transform: `scaleX(${ui.progress})` }} /></div><p>Opening the doors at Kingsway Arena</p></div>
  if (ui.paused) return opt ? <Options game={game} ui={ui} close={() => setOpt(false)} /> : <div className="sheet pause" role="dialog" aria-label="Paused"><h2>Paused</h2><button className="go" autoFocus onClick={() => game.pause(false)}>Resume</button><button className="link" onClick={() => setOpt(true)}>Options and keys</button><button className="link" onClick={() => { game.put({ paused: false }); game.title() }}>Leave the fight</button></div>
  return <>{ui.scene === 'title' && <Title game={game} ui={ui} />}{ui.scene === 'tape' && <Tape />}{['walk', 'intro'].includes(ui.scene) && ui.lower >= 0 && <Lower i={ui.lower} />}{ui.scene === 'fight' && <Bug ui={ui} />}{ui.scene === 'rest' && <Rest game={game} ui={ui} />}{ui.scene === 'over' && <Over game={game} ui={ui} />}
    {ui.scene === 'fight' && ui.call && <div className={`call ${ui.call.tone}`} key={ui.call.id}>{ui.call.text}</div>}{ui.scene === 'fight' && ui.debug && <pre className="dev">{ui.debug}</pre>}{ui.scene === 'replay' && <div className="tag">Replay</div>}{ui.scene === 'fight' && ui.count > 0 && <div className="count" key={ui.count}>{ui.count}</div>}{ui.banner && ui.scene === 'fight' && !ui.count && <div className="banner">{ui.banner}</div>}{(ui.skip || ui.scene === 'tape') && <button className="skip" onClick={() => game.skip()}>Skip</button>}</>
}
export function mount(root) { createRoot(root).render(<App />) }
