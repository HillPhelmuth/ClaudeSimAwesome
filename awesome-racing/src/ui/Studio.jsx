// The replay desk and the photo panel.
import { useEffect } from 'react'
import { INSIDE, SHOTS } from '../replay/cameras.js'
import { LOOKS, SHAPES, SIZES } from '../replay/studio.js'
import { Choice, Slide, Toggle } from './fields.jsx'
import { clock } from './nav.js'

const mmss = (t) => `${t < 0 ? '-' : ''}${Math.floor(Math.abs(t) / 60)}:${(Math.abs(t) % 60).toFixed(1).padStart(4, '0')}`
const STOPS = [1.2, 1.4, 1.8, 2, 2.8, 4, 5.6, 8, 11, 16, 22], SHUTTERS = [1 / 8, 1 / 15, 1 / 30, 1 / 60, 1 / 125, 1 / 250, 1 / 500, 1 / 1000, 1 / 4000], near = (l, v) => l.reduce((b, x, i) => (Math.abs(Math.log(x / v)) < Math.abs(Math.log(l[b] / v)) ? i : b), 0)

function Line({ r, s }) {
  const at = (t) => `${((t - s.t0) / (s.t1 - s.t0)) * 100}%`
  return (<div className="line" role="slider" tabIndex={0} aria-label="Moment" aria-valuemin={s.t0} aria-valuemax={s.t1} aria-valuenow={s.t} aria-valuetext={mmss(s.t)} onPointerDown={(e) => r.grab(e)} onPointerMove={(e) => r.drag(e)} onPointerUp={() => r.drop()}>
    <i className="cut" style={{ left: at(s.in), right: `calc(100% - ${at(s.out)})` }} />{s.marks.map((m, i) => <b key={i} className={m.k} style={{ left: at(m.t) }} title={m.k === 'lap' ? 'Lap' : 'Impact'} />)}
    <button className="trim in" aria-label="Start of the clip" style={{ left: at(s.in) }} data-grab="in" /><button className="trim out" aria-label="End of the clip" style={{ left: at(s.out) }} data-grab="out" /><u style={{ left: at(s.t) }} /></div>)
}

export function Replay({ game }) {
  const r = game.studio, s = game.state.studio; useEffect(() => game.onBack(() => r.leave()), [game, r]); if (!s) return null; const busy = s.job
  if (busy) return (<div className="desk saving"><p>Recording the clip as it plays. Keep this window in front.</p><div className="meter"><i style={{ transform: `scaleX(${busy.k})` }} /></div><button className="plain" onClick={() => r.cancel()}>Cancel</button></div>)
  if (game.state.bare) return null
  return (<div className="desk">
    <div className="row"><div className="seg" role="radiogroup" aria-label="Camera">{Object.entries(SHOTS).map(([k, n]) => <button key={k} data-nav role="radio" aria-checked={s.opts.cam === k} disabled={INSIDE.includes(k) && !s.own} className={s.opts.cam === k ? 'on' : ''} onClick={() => r.set({ cam: k })}>{n}</button>)}</div>
      {s.names.length > 1 && <label className="who">Follow <select data-nav value={s.who} onChange={(e) => r.follow(+e.target.value)}>{s.names.map((n, i) => <option key={i} value={i}>{n}</option>)}</select></label>}</div>
    <Line r={r} s={s} />
    <div className="row"><button data-nav="first" className="play" onClick={() => r.toggle()}>{s.playing ? 'Pause' : 'Play'}</button><span className="time">{mmss(s.t)} <em>of {mmss(s.t1)}</em></span>
      <div className="seg" role="radiogroup" aria-label="Speed">{[[0.1, '10%'], [0.25, '25%'], [0.5, '50%'], [1, '100%'], [2, '200%']].map(([v, n]) => <button key={v} data-nav role="radio" aria-checked={s.speed === v} className={s.speed === v ? 'on' : ''} onClick={() => r.setSpeed(v)}>{n}</button>)}</div>
      <span className="fill" /><label className="who">Video <select data-nav value={s.opts.size} onChange={(e) => r.set({ size: e.target.value })}>{Object.keys(SIZES).map((k) => <option key={k}>{k}</option>)}</select></label><button data-nav className="act" onClick={() => r.record()}>Save clip</button><button data-nav className="act" onClick={() => r.toPhoto()}>Photo</button><button data-nav className="act" onClick={() => r.leave()}>Close</button></div>
    <p className="hint">{s.say ?? 'Space plays. Left and right step. Drag, scroll or press W A S D to fly the camera. H hides this.'}</p></div>)
}

export function Photo({ game }) {
  const r = game.studio, s = game.state.studio; useEffect(() => game.onBack(() => r.leave()), [game, r]); if (!s) return null; const q = s.shot, set = (p) => r.setShot(p), stop = near(STOPS, q.stop), sh = near(SHUTTERS, q.shutter), shape = game.state.shape
  const frame = shape ? <div className="frame" style={{ aspectRatio: shape, ...(shape > innerWidth / innerHeight ? { width: '100%' } : { height: '100%' }) }} /> : null
  if (s.job?.still) return (<>{frame}<div className="desk saving"><p>{s.job.what}</p><div className="meter"><i style={{ transform: `scaleX(${s.job.k})` }} /></div><button className="plain" onClick={() => r.cancel()}>Cancel</button></div></>)
  if (game.state.bare) return frame
  return (<>{frame}<section className="panel lens"><header><h2>Photo</h2><button data-nav className="back" onClick={() => r.leave()}>Back</button></header><div className="body">
    <Slide label="Focal length" value={Math.round(Math.log2(q.mm / 12) * 100) / 100} min={0} max={5.06} step={0.01} show={() => `${Math.round(q.mm)} mm`} onChange={(v) => set({ mm: 12 * 2 ** v })} />
    <Slide label="Aperture" value={stop} min={0} max={STOPS.length - 1} step={1} show={() => `f/${q.stop}`} onChange={(i) => set({ stop: STOPS[i] })} />
    <Slide label="Shutter" value={sh} min={0} max={SHUTTERS.length - 1} step={1} show={() => `1/${Math.round(1 / q.shutter)} s`} onChange={(i) => set({ shutter: SHUTTERS[i] })} />
    <Slide label="Focus" value={Math.round(Math.log2(q.focus) * 100) / 100} min={-1} max={9} step={0.01} show={() => `${q.focus < 10 ? q.focus.toFixed(1) : Math.round(q.focus)} m`} onChange={(v) => set({ focus: 2 ** v })} /><Toggle label="Focus on the car" note="Or click anything in the picture" value={q.auto} onChange={(auto) => set({ auto })} />
    <Toggle label="Pan with the car" note="Keeps it sharp while the road blurs" value={q.pan} onChange={(pan) => set({ pan })} />
    <Slide label="Exposure" value={q.ev} min={-3} max={3} step={0.1} show={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} EV`} onChange={(ev) => set({ ev })} /><Slide label="Warmth" value={q.warm} min={-1} max={1} step={0.05} show={(v) => (v ? `${v > 0 ? '+' : ''}${Math.round(v * 100)}` : 'Neutral')} onChange={(warm) => set({ warm })} />
    <Slide label="Tilt" value={q.roll} min={-30} max={30} step={0.5} show={(v) => `${v}°`} onChange={(roll) => set({ roll })} /><Slide label="Time of day" value={s.hour} min={0} max={23.9} step={0.05} show={clock} onChange={(h) => r.setHour(h)} />
    <Choice label="Film" value={q.look} options={LOOKS.map((n, i) => [i, n])} onChange={(look) => set({ look })} /><Choice label="Shape" value={q.shape} options={Object.keys(SHAPES).map((k) => [k, k])} onChange={(k) => set({ shape: k })} />
  </div><footer><span className="note">{s.say ?? (s.n >= 96 ? 'Preview is finished' : 'Drag to turn, W A S D to move')}</span>{'gpu' in navigator && <button data-nav title="Traces every light path on the cars. Takes a minute or more." onClick={() => r.save(1920, true)}>Path trace</button>}<button data-nav onClick={() => r.save(3840)}>4K</button><button data-nav="first" className="go" onClick={() => r.save()}>Take photo</button></footer></section></>)
}
