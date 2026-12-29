import { useMemo, useState } from 'react'
import { RIFLES } from '../sim/arms.js'
import { RESTS } from '../sim/shooter.js'
import { clock } from './words.js'

const ZONE = { head: 'head', neck: 'neck', chest: 'chest', belly: 'belly', pelvis: 'hip', arm: 'arm', leg: 'leg', plate: 'plate' }, one = (v) => (Math.round(v * 10) / 10).toFixed(1)
function outcome(s) { const h = s.hits.find((q) => q.who), p = s.hits.find((q) => q.part || q.solid), v = s.hits.find((q) => q.vehicle); if (h) return h.armour ? 'Stopped by armour' : `${h.out === 'dead' ? 'Killed' : 'Hit'}, ${ZONE[h.zone] ?? h.zone}`; if (p) return p.part === 'paper' ? 'Paper' : 'Steel'; if (v) return 'Hit the vehicle'; return s.miss ? 'Miss' : 'Nothing there' }
const off = (m) => { const a = []; if (Math.abs(m.up) > 0.05) a.push(`${one(Math.abs(m.up))} ${m.up > 0 ? 'high' : 'low'}`); if (Math.abs(m.right) > 0.05) a.push(`${one(Math.abs(m.right))} ${m.right > 0 ? 'right' : 'left'}`); return a.length ? a.join(', ') : 'centre' }
const windy = (x) => (Math.abs(x) < 0.3 ? 'none' : `${one(Math.abs(x))} m/s from the ${x > 0 ? 'left' : 'right'}`)

export default function Debrief({ game, r, go }) {
  const S = game.w.shots, m = game.mission, id = m.id, next = game.next(), range = id === 'range', [at, setAt] = useState(Math.max(0, S.findIndex((s) => s.hits.some((h) => h.who)))), s = S[at]
  return (
    <main className="debrief" data-screen="">
      <header><h2>{range ? 'Range day' : r.won ? 'You got out' : m.why === 'You were killed.' ? 'You were killed' : 'It is over'}</h2><p>{range ? '' : r.won ? `${r.exit ? `${r.exit}. ` : ''}${r.ghost ? 'They never raised the alarm.' : 'They know somebody was there.'}` : m.why === 'You were killed.' ? '' : m.why}</p></header>
      <section className="sum"><ul className="goals">{r.goals.map((g) => <li key={g.id} className={g.done ? 'done' : 'fail'}>{g.text}</li>)}</ul>
        <dl><div><dt>Time</dt><dd>{clock(r.time)}</dd></div><div><dt>Shots</dt><dd>{r.shots}</dd></div><div><dt>Hits</dt><dd>{r.hits}</dd></div>{r.far > 0 && <div><dt>Longest hit</dt><dd>{Math.round(r.far)} m</dd></div>}{r.civil > 0 && <div className="bad"><dt>Civilians</dt><dd>{r.civil}</dd></div>}</dl>
        <nav><button autoFocus data-first="" onClick={() => (r.won && next ? go(next) : range ? go('cold') : game.restart())}><span>{r.won && next ? 'Next contract' : range ? 'First contract' : 'Try again'}</span></button>{(r.won || range) && <button onClick={() => game.restart()}><span>{range ? 'Shoot more' : 'Again'}</span></button>}<button data-back="" onClick={() => go(null)}><span>All contracts</span></button></nav></section>
      <section className="shots">{!S.length ? <p>You never fired.</p> : <><div className="list" role="tablist" aria-label="Your shots">{S.map((q, i) => <button key={q.id} role="tab" aria-selected={i === at} onClick={() => setAt(i)}><b>{i + 1}</b><span>{outcome(q)}</span><small>{q.target ? `${Math.round(q.target.d)} m` : ''}</small></button>)}</div>{s && <Shot s={s} w={game.w} />}</>}</section>
    </main>
  )
}
// one bullet, drawn from what truly happened: from the side, from above, and where it crossed the target
function Shot({ s, w }) {
  const D = s.target?.d ?? s.path.at(-1)?.p.map((v, i) => v - s.eye[i]).reduce((a, v, i) => a + v * s.look[i], 0) ?? 100
  const g = useMemo(() => { const P = []; for (const k of s.path) { const d = k.p.map((v, i) => v - s.eye[i]), dot = (a) => d[0] * a[0] + d[1] * a[1] + d[2] * a[2], z = dot(s.look); if (z > D - 0.05) break; P.push([z, dot(s.upv), dot(s.rightv), k.t]) } const o = [0, 0, 0], W = []; for (let i = 1; i < 8; i++) { const z = (D * i) / 8, p = s.eye.map((v, j) => v + s.look[j] * z); p[1] += 1.5; w.wind.at(p, s.t, o); W.push([z, o[0] * s.rightv[0] + o[2] * s.rightv[2]]) } const top = Math.max(0.1, ...P.map((q) => Math.abs(q[1]))), wide = Math.max(0.1, ...P.map((q) => Math.abs(q[2]))); return { P, W, top, wide, mach: s.path.find((k) => k.mach < 1), tof: P.at(-1)?.[3] ?? 0 } }, [s, w, D])
  const X = (z) => 20 + (z / D) * 520, line = (i, max, y0, h) => g.P.map((q, n) => `${n ? 'L' : 'M'}${X(q[0]).toFixed(1)} ${(y0 - (q[i] / max) * h).toFixed(1)}`).join(''), miss = s.miss, R = RIFLES[s.rifle], man = s.target?.who || !s.target?.plate, k = 88
  return (
    <article className="shot">
      <svg viewBox="0 0 560 250" role="img" aria-label={`Flight of the bullet over ${Math.round(D)} metres`}>
        <text x="20" y="16">From the side</text><path className="ax" d="M20 72H540" /><path className="fly" d={line(1, g.top, 72, 44)} /><text className="n" x="540" y="108" textAnchor="end">{one(g.top)} m above the line of sight</text>
        <text x="20" y="138">From above</text><path className="ax" d="M20 194H540" /><path className="fly" d={line(2, -g.wide, 194, 34)} />
        {g.W.map(([z, x]) => <g key={z} transform={`translate(${X(z)} 194)`}><path className="wind" d={`M0 ${-x * 3.4}V${x * 3.4}m-4 ${-Math.sign(x) * 5}l4 ${Math.sign(x) * 5}l4 ${-Math.sign(x) * 5}`} opacity={Math.abs(x) < 0.3 ? 0 : 1} /></g>)}
        <text className="n" x="540" y="244" textAnchor="end">{g.wide < 0.1 ? 'Under 10 cm' : `${one(g.wide)} m`} of sideways drift. Arrows: the wind it met</text>
      </svg>
      <svg viewBox="-130 -130 260 260" role="img" aria-label={miss ? `It passed ${off(miss)} of the aiming point` : 'No target'}>
        {man ? <g className="man" transform={`scale(${k})`}><circle cy="-0.42" r="0.12" /><path d="M-0.24 -0.26q0.24 -0.08 0.48 0l0.05 0.62h-0.12l-0.03 -0.4v0.62l-0.03 0.6h-0.13l-0.02 -0.55l-0.02 0.55h-0.13l-0.03 -0.6v-0.62l-0.03 0.4h-0.12z" /></g> : <rect className="man" x="-20" y="-33" width="40" height="66" />}
        <path className="ax" d="M-125 0H125M0 -125V125" />{miss && (() => { let x = miss.right * D * 0.001 * k, y = -miss.up * D * 0.001 * k; const r = Math.hypot(x, y), out = r > 118; if (out) { x *= 118 / r; y *= 118 / r } return out ? <path className="hole" d={`M${x} ${y}m-7 0h14m-7 -7v14`} transform={`rotate(45 ${x} ${y})`} /> : <circle className="hole" cx={x} cy={y} r="5" /> })()}
      </svg>
      <dl><div><dt>True distance</dt><dd>{Math.round(D)} m</dd></div><div><dt>True wind</dt><dd>{windy(s.wind)}</dd></div>{miss && <div><dt>Off the aiming point, mils</dt><dd>{off(miss)}</dd></div>}<div><dt>Knobs</dt><dd>{one(s.dial.up)} up{Math.abs(s.dial.side) > 0.04 ? `, ${one(Math.abs(s.dial.side))} ${s.dial.side > 0 ? 'right' : 'left'}` : ''}</dd></div><div><dt>In the air</dt><dd>{g.tof.toFixed(2)} s</dd></div><div><dt>Position</dt><dd>{RESTS[s.rest]?.name}, pulse {Math.round(s.hr)}</dd></div><div><dt>Load</dt><dd>{R.loads[s.load].name}</dd></div></dl>
    </article>
  )
}
