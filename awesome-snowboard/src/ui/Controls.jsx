// The controls, drawn where they are under your hands, following whatever keys are set in Options.
import { LABELS, nice } from '../input/input.js'
import { padName } from './runs.js'

const SHORT = { left: 'Edge left', right: 'Edge right', point: 'Point it', brake: 'Brake', pop: 'Hold to crouch, let go to pop', grabF: 'Front hand', grabB: 'Back hand', interact: 'Use', camera: 'Camera', retry: 'Retry', mark: 'Marker', replay: 'Replay', map: 'Map', look: 'Look round', wave: 'Wave', horn: 'Lights' }, BOARD = ['left', 'right', 'point', 'brake', 'pop']
const ROWS = [[['Tab', 1.35], 'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT'], [['CapsLock', 1.65], 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH'], [['ShiftLeft', 2.1], 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB'], [['ControlLeft', 1.35], ['AltLeft', 1.35], ['Space', 4.65]]]
const flat = ROWS.flat().map((k) => (Array.isArray(k) ? k[0] : k))
export function Controls({ game, pad }) {
  const K = game.opts.keys, who = Object.fromEntries(Object.entries(K).map(([a, c]) => [c, a])), extra = Object.entries(K).filter(([, c]) => !flat.includes(c) && c !== 'Mouse0' && c !== 'Mouse2')
  if (pad) return <dl className="pads">{['body', ...Object.keys(SHORT)].map((a) => <div key={a}><dt>{padName(a)}</dt><dd>{a === 'body' ? 'Your weight, and spins in the air' : LABELS[a]}</dd></div>)}</dl>
  return <div className="board"><div className="keys">{ROWS.map((r, j) => <div key={j}>{r.map((k) => { const [c, w] = Array.isArray(k) ? k : [k, 1], a = who[c]; return <span key={c} className={a ? (BOARD.includes(a) ? 'key ride' : 'key set') : 'key'} style={{ '--w': w }}>{a && <><b>{nice(c)}</b>{SHORT[a]}</>}</span> })}</div>)}</div>
    <div className="mouse"><svg viewBox="0 0 120 150" aria-hidden="true"><path className={who.Mouse0 ? 'hot' : ''} d="M57 6V66H14V46C14 22 32 7 57 6Z" /><path className={who.Mouse2 ? 'hot' : ''} d="M63 6V66H106V46C106 22 88 7 63 6Z" /><path d="M14 72H106V98C106 126 86 144 60 144S14 126 14 98Z" /><path className="arrows" d="M60 88V128M40 108H80M53 94L60 87L67 94M53 122L60 129L67 122M46 101L39 108L46 115M74 101L81 108L74 115" /></svg><p><b>{who.Mouse0 ? SHORT[who.Mouse0] : 'Left'}</b><b>{who.Mouse2 ? SHORT[who.Mouse2] : 'Right'}</b><span>Move it to shift your weight, or to spin in the air</span></p></div>
    {extra.length > 0 && <p className="extra">{extra.map(([a, c]) => <span key={a}><b>{nice(c)}</b> {SHORT[a]}</span>)}</p>}</div>
}
