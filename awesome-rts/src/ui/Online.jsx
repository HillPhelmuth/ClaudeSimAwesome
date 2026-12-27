import { useState } from 'react'
import { LEVELS } from '../ai/ai.js'
import { FACTIONS } from '../content/factions.js'
import { mapById } from '../maps/index.js'
import { HARD } from '../modes/survival.js'
import { MAPS, seatsOf } from '../net/protocol.js'
import { listWinters } from '../play/winter.js'
import { FactionPick, HeroPick, MapPic, Seg } from './bits.jsx'
import { useStore } from './store.js'
import { copyText, heroOf } from './util.js'

function Door({ g, net }) {
  const [code, setCode] = useState(''), name = useStore(g.store, (s) => s.set.name)
  return <><p className="lead">Two to four people, with or without computers. One person opens a room and passes the code or the link on.</p>
    <label className="slide"><span>Your name</span><input type="text" value={name} maxLength={16} placeholder="Stranger" onChange={(e) => g.settings({ name: e.target.value })} /></label>
    <div className="doors"><div><h3>Open a room</h3><p className="dim">You choose the map and who fights.</p><button className="main" disabled={net?.st === 'wait'} onClick={() => g.net.host()}>Open a room</button></div><form onSubmit={(e) => { e.preventDefault(); g.net.join(code) }}><h3>Join a room</h3><input type="text" className="code" value={code} maxLength={7} placeholder="ABCDE" aria-label="Room code" autoComplete="off" onChange={(e) => setCode(e.target.value.toUpperCase())} /><button disabled={code.trim().length < 5 || net?.st === 'wait'}>Join</button></form></div>
    <small>Everybody has to open the game from the same address. On a home network, start it with “npm run start:lan” and open the address it prints.</small></>
}
function Seat({ g, room, i, host }) {
  const s = room.seats[i], set = room.set, b = set.bots[i], L = set.load, side = set.mode === 'survival' ? '' : i % 2 ? 'Blue side' : 'Orange side', bot = (p) => g.net.setup({ ...set, bots: set.bots.map((q, k) => (k === i ? { ...q, ...p } : q)) }, g.net.winterId)
  if (s) return <li><div><b>{s.name}{i === room.me && ' (you)'}{i === room.host && <small> host</small>}</b><small>{side}</small></div>{!L && <span className="who"><i className={'f-' + s.f}>{FACTIONS[s.f].short}</i></span>}<em className={!s.on ? 'lost' : i === room.host || s.ready ? 'won' : ''}>{!s.on ? 'Away' : i === room.host ? 'Here' : s.ready ? 'Ready' : 'Choosing'}</em></li>
  return <li className="free"><div><b>{L ? 'Free' : set.mode === 'survival' ? (b.lv ? 'Computer neighbour' : 'Free') : 'Computer'}</b><small>{side}</small></div>{!L && host && <><Seg label="Side" v={b.f} on={(f) => bot({ f })} list={['foundry', 'drift', 'bloom'].map((f) => [f, FACTIONS[f].short])} /><Seg label="Strength" v={b.lv} on={(lv) => bot({ lv })} list={[...(set.mode === 'survival' ? [[0, 'None']] : []), ...[1, 2, 3, 4].map((k) => [k, LEVELS[k].name])]} /></>}{!L && !host && b.lv > 0 && <span className="dim">{LEVELS[b.lv].name} {FACTIONS[b.f].short}</span>}<button onClick={() => g.net.move(i)}>Sit here</button></li>
}
function Room({ g, room }) {
  const [msg, setMsg] = useState(''), host = room.me === room.host, me = room.seats[room.me], set = room.set, n = set.load ? set.load.teams.length : seatsOf(set), link = `${location.origin}${location.pathname}?room=${room.code}`, wait = room.seats.filter((s, i) => s && i !== room.host && !s.ready).length, saves = host ? listWinters() : [], put = (p, id = null) => g.net.setup({ ...set, ...p }, id)
  return <><div className="codebar"><span>Room</span><b>{room.code}</b><button onClick={async () => setMsg((await copyText(link)) ? 'Link copied' : link)}>Copy the link</button><button onClick={() => g.net.leave()}>Leave the room</button>{msg && <span className="msg">{msg}</span>}</div>
    <ul className="list">{Array.from({ length: n }, (_, i) => <Seat key={i} g={g} room={room} i={i} host={host} />)}</ul>
    {host ? <fieldset className="pick"><legend>What you play</legend><Seg label="Mode" v={set.mode} on={(mode) => put({ mode, load: null })} list={[['skirmish', 'Skirmish'], ['survival', 'The Long Winter']]} />
      {set.mode === 'skirmish' ? <div className="maps">{MAPS.map((id) => <button key={id} className={set.map === id ? 'on' : ''} aria-pressed={set.map === id} onClick={() => put({ map: id })}><MapPic id={id} s={84} /><b>{mapById(id).name}</b><small>{mapById(id).players > 2 ? '2 v 2' : '1 v 1'}</small></button>)}</div>
        : <><Seg label="Winter" v={set.hard} on={(hard) => put({ hard, load: null })} list={[1, 2, 3].map((k) => [k, HARD[k].name, HARD[k].desc])} />{saves.length > 0 && <Seg label="Settlement" v={set.load ? (g.net.winterId ?? '') : ''} on={(id) => { const e = saves.find((q) => q.id === id); put({ hard: e ? e.hard : set.hard, load: e ? { me: e.me, day: e.day, hard: e.hard, teams: e.teams } : null }, id || null) }} list={[['', 'New settlement'], ...saves.map((e) => [e.id, `Day ${e.day}, ${e.teams.map((t) => FACTIONS[t.f].short).join(' and ')}`])]} />}</>}</fieldset>
      : <p className="pitch">{set.mode === 'survival' ? `The Long Winter, ${HARD[set.hard].name}${set.load ? `, carrying on from day ${set.load.day}` : ''}` : `Skirmish on ${mapById(set.map).name}`}</p>}
    {!set.load && <><FactionPick v={me.f} on={(f) => g.net.me({ f, hero: heroOf(f, ''), ready: 0 })} /><HeroPick f={me.f} v={me.hero} on={(hero) => g.net.me({ f: me.f, hero, ready: me.ready })} /></>}
    <div className="go">{host ? <button className="main" disabled={wait > 0} onClick={() => g.net.start(set)}>{wait ? `Waiting for ${wait} ${wait > 1 ? 'people' : 'person'}` : 'Start the match'}</button> : <button className="main" aria-pressed={!!me.ready} onClick={() => g.net.me({ f: me.f, hero: me.hero, ready: me.ready ? 0 : 1 })}>{me.ready ? 'Ready. Wait for the host' : 'I am ready'}</button>}</div></>
}
export function Online({ g }) { const net = useStore(g.store, (s) => s.net); return <section className="page"><h2>Online</h2>{net?.room ? <Room g={g} room={net.room} /> : <Door g={g} net={net} />}{net?.msg && <p className="msg" role="status">{net.msg}</p>}</section> }
