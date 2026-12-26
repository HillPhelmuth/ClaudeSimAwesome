import { useEffect, useMemo, useRef, useState } from 'react'
import { Game } from './game.js'
import { Card, Menu, Options, Pause, Result, Title } from './ui/menus.jsx'
import { Select } from './ui/select.jsx'
import { Btn, useUi } from './ui/parts.jsx'
import { NetActs, NetBar, NetWait, OnlineHome } from './ui/online.jsx'
import { Online } from './modes/online.js'
import { cleanCode } from './net/protocol.js'
import { LessonList, LessonPanel, ReplayBar, ReplayList, TrainBar, TrainMenu, TrialList } from './ui/learn.jsx'
import { Lesson, Training, Trial } from './modes/training.js'
import { LESSONS } from './data/lessons.js'
import { TRIALS } from './data/trials.js'
import { STAGE_IDS } from './render/stages/index.js'
import { useNav } from './ui/nav.js'
import { shelf } from './modes/tape.js'
import { quote } from './data/story.js'
import { Arcade, Crowd, Survival } from './modes/ladder.js'
import { Bonus } from './modes/bonus.js'
import { BonusDone, Cleared, CrowdNext, CrowdSetup, Fallen, Ladder, Scene } from './ui/offline.jsx'
import { Touch, useTouch } from './ui/touch.jsx'
import { load } from './ui/store.js'
import { F, FB, G, PH, RULE } from './sim/state.js'

export default function App() {
  const cv = useRef(), hud = useRef(), [game, setGame] = useState(null)
  useEffect(() => { const g = new Game(cv.current, hud.current); setGame(g); if (import.meta.env.DEV || new URLSearchParams(location.search).has('test')) { window.game = g; window.SIM = { F, FB, G, PH } } /* for the test tools */ return () => g.dispose() }, [])
  return <><canvas ref={cv} className="stage" /><div ref={hud} />{game && <Screens game={game} />}</>
}
const timeRule = (o) => (o.time === 0 ? RULE.NOTIME : 0)
function Screens({ game }) {
  useNav(game); const touch = useTouch(game), { screen, paused, toast, mode } = useUi(game, (s) => s), [sel, setSel] = useState(null)
  const flows = useMemo(() => {
    const show = (r) => game.ui.set({ screen: 'result', result: r }), base = (p) => ({ ids: p.ids, pals: p.pals, stage: p.stage, rounds: game.o.rounds, time: game.o.time || 99, rules: (p.rules ?? 0) | timeRule(game.o), hp: p.hp ?? [100, 100] }), over = (extra) => (w, S) => show({ w, ids: S.cfg.ids, pals: S.cfg.pals, stats: S.stats, quote: quote(S.cfg.ids[w], S.cfg.ids[1 - w]), tape: S.tape, ...extra })
    const pickThen = (s) => { setSel(s); game.quit('select') }
    const solo = (title, f) => () => pickThen({ kind: 'one', stage: false, title, onDone: (p) => { game.arc = null; f(p) } })
    return { arcade: solo('Who climbs the tower?', (p) => { game.arc = new Arcade(game, p) }), survival: solo('Who holds out longest?', (p) => { game.arc = new Survival(game, p) }), crowd: () => game.go('crowdsetup'), bonus: solo('Who is breaking things?', (p) => game.start({ ids: [p.ids[0], 'mako'], pals: [p.pals[0], 0], stage: 'harbour', card: false, mode: 'bonus', rounds: 0, label: 'Bonus stage', song: 'title', onDone: (S) => game.ui.set({ screen: 'bonusdone', bonus: { id: p.ids[0], pal: p.pals[0], points: S.points, broken: S.broken, record: S.record, best: load('bonus', 0) } }) }, (c) => new Bonus(game, c))), cpu: () => pickThen({ kind: 'cpu', title: 'Choose your fighter', onDone: (p) => game.start({ ...base(p), solo: true, tags: ['', `Level ${game.o.level}`], build: (c) => [game.human(0), game.cpu(game.o.level, c.ids[1], c.seed)], onDone: over({}) }) }), two: () => pickThen({ kind: 'two', title: 'Choose your fighters', onDone: (p) => game.start({ ...base(p), solo: false, tags: ['Player 1', 'Player 2'], build: () => [game.human(0), game.human(1)], onDone: over({}) }) }), online: () => { game.net ??= new Online(game, window.netTest); game.go('online') }, train: () => pickThen({ kind: 'train', title: 'Training', onDone: (p) => game.start({ ids: p.ids, pals: p.pals, stage: p.stage, card: false, mode: 'train', label: 'Training' }, (c) => new Training(game, c)) }), lessons: () => game.go('lessons'), trials: () => game.go('trials'), replays: () => game.go('replays'), options: () => game.go('options') }
  }, [game])
  // a link with a room code in it goes straight there
  useEffect(() => { if (screen !== 'menu') return; const c = cleanCode(new URLSearchParams(location.search).get('room')); if (!c) return; history.replaceState(null, '', location.pathname); game.net ??= new Online(game, window.netTest); game.go('online'); game.net.join(c) }, [screen, game])
  const home = () => game.quit('menu'), spot = () => STAGE_IDS[Math.floor(Math.random() * STAGE_IDS.length)]
  const teach = (l) => { const foe = l.foe ?? 'mako'; game.start({ ids: ['mako', foe], pals: [0, foe === 'mako' ? 1 : 0], stage: 'harbour', card: false, mode: 'lesson', label: 'Lesson', lesson: l }, (c) => new Lesson(game, c)) }, trial = (id, k) => game.start({ ids: [id, 'mako'], pals: [0, 1], stage: spot(), card: false, mode: 'trial', label: 'Trial', trials: TRIALS[id], k }, (c) => new Trial(game, c)), taught = (on) => { const i = LESSONS.findIndex((x) => x.id === game.ui.get().les?.id); if (on && LESSONS[i + 1]) teach(LESSONS[i + 1]); else game.quit('lessons') }
  return <>
    {screen === 'title' && <Title game={game} />}{screen === 'menu' && <Menu game={game} modes={flows} />}{screen === 'options' && <Options game={game} back={() => game.go('menu')} />}{screen === 'select' && sel && <Select key={sel.title} game={game} {...sel} onBack={home} />}{screen === 'online' && <OnlineHome game={game} back={home} />}{screen === 'netselect' && <Select game={game} kind="one" title={`You against ${game.ui.get().net?.peer ?? ''}`} stage={false} onDone={(p) => game.net?.pick(p)} onBack={home} />}{screen === 'netwait' && <NetWait game={game} />}{screen === 'card' && <Card game={game} />}{screen === 'fight' && <NetBar game={game} />}{screen === 'fight' && !paused && mode === 'train' && <TrainBar game={game} />}{screen === 'fight' && !paused && (mode === 'lesson' || mode === 'trial') && <LessonPanel game={game} onDone={taught} />}{screen === 'fight' && mode === 'replay' && <ReplayBar key={mode} game={game} />}{screen === 'fight' && paused && <Pause game={game} mode={mode} extra={mode === 'train' ? <TrainMenu game={game} /> : null} />}{screen === 'fight' && !paused && touch && mode !== 'replay' && <Touch game={game} />}{screen === 'scene' && <Scene game={game} />}{screen === 'ladder' && <Ladder game={game} />}{screen === 'fallen' && <Fallen game={game} />}{screen === 'cleared' && <Cleared game={game} again={flows.arcade} />}{screen === 'bonusdone' && <BonusDone game={game} />}{screen === 'crowdsetup' && <CrowdSetup game={game} back={home} go={(l) => { game.arc = new Crowd(game, l) }} />}{screen === 'crowd' && <CrowdNext game={game} />}{screen === 'lessons' && <LessonList game={game} back={home} go={teach} />}{screen === 'trials' && <TrialList game={game} back={home} go={trial} />}{screen === 'replays' && <ReplayList game={game} back={home} watch={(r) => game.watch(r)} />}
    {screen === 'result' && <Result game={game} actions={(r) => r.net ? <NetActs game={game} r={r} /> : r.solo === 'survival' ? <><Btn game={game} first className="big" on={() => { const a = game.arc; game.arc = new Survival(game, { ids: [a.id], pals: [a.pal] }) }}>Again</Btn><Btn game={game} on={flows.survival}>Another fighter</Btn><Btn game={game} on={home}>Main menu</Btn></> : <><Btn game={game} first className="big" on={() => game.again()}>Rematch</Btn><Btn game={game} on={() => { const l = shelf(); if (l[0]) game.watch(l[0]) }}>Watch replay</Btn><Btn game={game} on={() => game.quit('select')}>Change fighters</Btn><Btn game={game} on={home}>Main menu</Btn></>} />}
    {toast && <div className="toast" role="status">{toast}</div>}
  </>
}

